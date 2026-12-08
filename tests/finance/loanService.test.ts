import { describe, expect, it } from 'vitest';
import { Finance, LENDER_TYPES, LOAN_TERMS, type LoanOffer } from '@/game/finance';
import { calculate52CycleLoanCostRate, calculateCreditRating, calculateLoanApplicationWorkMs, calculateLoanLimitBreakdown, calculateLoanSearchEstimate, createInitialLenders, generateLoanOffers, quoteAdjustedLoanOffer } from '@/game/finance/loanService';

function offer(id: string): LoanOffer {
  return { id, lenderId: id, lenderName: id, lenderType: 'bank', principal: 100, durationPeriods: 5, annualInterestRate: 0.06, periodicInterestRate: 0.06 / 52, paymentAmount: 21, originationFee: 0, totalRepayment: 105, totalInterest: 5, totalCost: 5, isAvailable: true, unavailableReason: null, paymentIntervalMs: 60_000 };
}

describe('lender searches', () => {
  function searchFixture() {
    const lenders = createInitialLenders();
    const creditRating = calculateCreditRating({ cash: 100_000, totalAssets: 100_000, fixedAssets: 0, totalDebt: 0, companyAgeMs: 0, transactions: [], onTimePayments: 0, missedPayments: 0, paidOffLoans: 0, defaults: 0 });
    const limitBreakdown = calculateLoanLimitBreakdown(lenders, 100_000, creditRating.score, []);
    const criteria = { lenderTypes: [] as typeof LENDER_TYPES[number][], amountMin: 1_000, amountMax: 10_000, durationMinPeriods: 20, durationMaxPeriods: 100, offerCount: 3 };
    return { lenders, creditRating, limitBreakdown, criteria, economyPhase: 'stable' as const };
  }

  it('reproduces a seeded search while allowing subsequent searches to differ', () => {
    const input = searchFixture();
    const first = generateLoanOffers({ ...input, searchNumber: 1 });
    expect(first).toHaveLength(3);
    expect(generateLoanOffers({ ...input, searchNumber: 1 })).toEqual(first);
    expect(generateLoanOffers({ ...input, searchNumber: 2 })).not.toEqual(first);
  });

  it('requotes adjusted terms and requires more application work for adjustments', () => {
    const input = searchFixture();
    const original = generateLoanOffers({ ...input, searchNumber: 1 })[0];
    const lender = input.lenders.find((item) => item.id === original.lenderId)!;
    const limit = input.limitBreakdown.lenderBreakdowns.find((item) => item.lenderId === lender.id)!;
    const principal = Math.min(original.principal + 100, lender.maxLoanAmount, limit.availableLimit);
    const adjusted = quoteAdjustedLoanOffer({ offer: original, lender, limit, creditRating: input.creditRating, economyPhase: input.economyPhase, principal, durationPeriods: original.durationPeriods });
    expect(adjusted).not.toBeNull();
    expect(adjusted!.principal).toBe(principal);
    expect(adjusted!.paymentAmount).not.toBe(original.paymentAmount);
    expect(calculateLoanApplicationWorkMs(original, adjusted!)).toBeGreaterThan(calculateLoanApplicationWorkMs(original, original));
    expect(quoteAdjustedLoanOffer({ offer: original, lender, limit, creditRating: input.creditRating, economyPhase: input.economyPhase, principal: limit.availableLimit + 1, durationPeriods: original.durationPeriods })).toBeNull();
    expect(quoteAdjustedLoanOffer({ offer: original, lender, limit, creditRating: input.creditRating, economyPhase: input.economyPhase, principal: original.principal, durationPeriods: lender.maxDurationPeriods + 1 })).toBeNull();
  });

  it('persists in-flight application progress and completes only after the remaining work', () => {
    const finance = new Finance();
    const selected = offer('application');
    finance.completeLoanSearch([selected], 1, 0);
    expect(finance.startLoanApplication(selected, 10_000).success).toBe(true);
    expect(finance.advanceLoanApplication(4_000)).toBeNull();
    const restored = Finance.fromSnapshot(finance.toSnapshot());
    expect(restored.getActiveLoanApplication()).toEqual(finance.getActiveLoanApplication());
    expect(restored.advanceLoanApplication(5_999)).toBeNull();
    expect(restored.advanceLoanApplication(1)).toEqual(selected);
    expect(restored.advanceLoanApplication(1)).toBeNull();
  });
  it('normalizes fee-inclusive loan costs to 52 payment cycles', () => {
    const periodicRate = 0.06 / 52;
    const paymentAmount = 100 * periodicRate * (1 + periodicRate) ** 52 / ((1 + periodicRate) ** 52 - 1);

    expect(calculate52CycleLoanCostRate(100, paymentAmount, 52, 0)).toBeCloseTo((1 + periodicRate) ** 52 - 1, 8);
    expect(calculate52CycleLoanCostRate(100, paymentAmount, 52, 5)).toBeGreaterThan((1 + periodicRate) ** 52 - 1);
  });

  it('multiplies each narrowed non-quickloan criterion while leaving a quickloan-only search free', () => {
    const broad = calculateLoanSearchEstimate({ lenderTypes: [], amountMin: LOAN_TERMS.minimumAmount, amountMax: LOAN_TERMS.maximumAmount, durationMinPeriods: LOAN_TERMS.minimumDurationPeriods, durationMaxPeriods: LOAN_TERMS.maximumDurationPeriods, offerCount: 1 }, LENDER_TYPES.length);
    const narrow = calculateLoanSearchEstimate({ lenderTypes: ['bank'], amountMin: 50, amountMax: 50, durationMinPeriods: 5, durationMaxPeriods: 5, offerCount: 10 }, LENDER_TYPES.length);
    const quickloan = calculateLoanSearchEstimate({ lenderTypes: ['quickloan'], amountMin: 50, amountMax: 50, durationMinPeriods: 5, durationMaxPeriods: 5, offerCount: 10 }, LENDER_TYPES.length);

    expect(broad.cost).toBe(10);
    expect(narrow.cost).toBeGreaterThan(4_800);
    expect(narrow.workRequiredMs).toBeGreaterThan(broad.workRequiredMs * 20);
    expect(quickloan.cost).toBe(0);
  });

  it('adds a cost tier for each activated search parameter', () => {
    const typeOnly = calculateLoanSearchEstimate({ lenderTypes: ['bank'], amountMin: LOAN_TERMS.minimumAmount, amountMax: LOAN_TERMS.maximumAmount, durationMinPeriods: LOAN_TERMS.minimumDurationPeriods, durationMaxPeriods: LOAN_TERMS.maximumDurationPeriods, offerCount: 1 }, LENDER_TYPES.length);

    expect(typeOnly.cost).toBe(52);
  });

  it('consumes only the accepted search result', () => {
    const finance = new Finance();
    const accepted = offer('accepted');
    const remaining = offer('remaining');
    finance.completeLoanSearch([accepted, remaining], 2, 0);

    expect(finance.acceptLoan(accepted, 0)?.id).toBe('loan-1');
    expect(finance.getLoanSearchOffers()).toEqual([remaining]);
  });

  it('retains an explicit completed-search result when no lender can quote', () => {
    const finance = new Finance();

    finance.completeLoanSearch([], 3, 60_000);

    expect(finance.getLastLoanSearchResult()).toEqual({ requestedOfferCount: 3, foundOfferCount: 0, availableOfferCount: 0, completedAtGameTimeMs: 60_000 });
  });

  it('removes only unavailable search results when dismissed', () => {
    const finance = new Finance();
    const unavailable = { ...offer('unavailable'), isAvailable: false, unavailableReason: 'Lender limit reached.' };
    const available = offer('available');
    finance.completeLoanSearch([unavailable, available], 2, 0);

    expect(finance.removeUnavailableLoanSearchOffers()).toBe(1);
    expect(finance.getLoanSearchOffers()).toEqual([available]);
  });

  it('removes one selected search result', () => {
    const finance = new Finance();
    const first = offer('first');
    const second = offer('second');
    finance.completeLoanSearch([first, second], 2, 0);

    expect(finance.removeLoanSearchOffer(first.id)).toBe(true);
    expect(finance.getLoanSearchOffers()).toEqual([second]);
  });
});
