import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStartingGameSnapshot, useGameStore } from '@/game/core/stores';
import { isGameSnapshot } from '@/game/core/state';
import { calculateLoanSearchEstimate, LENDER_TYPES } from '@/game/finance';

const criteria = { lenderTypes: ['quickloan'] as const, amountMin: 50, amountMax: 100, durationMinPeriods: 5, durationMaxPeriods: 10, offerCount: 3 };

afterEach(() => vi.useRealTimers());

describe('loan application flow', () => {
  it('searches, applies, restores progress, and pays proceeds exactly once', () => {
    vi.useFakeTimers(); vi.setSystemTime(0);
    useGameStore.getState().restoreSnapshot(createStartingGameSnapshot(0));
    const state = useGameStore.getState();
    expect(state.startLoanSearch(criteria).success).toBe(true);
    state.advanceGameTime(calculateLoanSearchEstimate(criteria, LENDER_TYPES.length).workRequiredMs);
    const offer = useGameStore.getState().finance.getLoanSearchOffers().find((item) => item.isAvailable)!;
    expect(offer).toBeDefined();
    const balance = useGameStore.getState().finance.getBalance();
    const adjustedPrincipal = offer.principal + 1;
    expect(useGameStore.getState().acceptLoanOffer(offer, adjustedPrincipal, offer.durationPeriods)).toBe(true);
    expect(useGameStore.getState().startLoanSearch(criteria).success).toBe(false);
    expect(useGameStore.getState().removeLoanOffer(offer.id)).toBe(false);
    const application = useGameStore.getState().finance.getActiveLoanApplication()!;
    expect(useGameStore.getState().finance.getBalance()).toBe(balance);
    useGameStore.getState().advanceGameTime(application.workRequiredMs - 1);
    const saved = useGameStore.getState().createSnapshot();
    expect(isGameSnapshot(saved)).toBe(true);
    expect(isGameSnapshot({ ...saved, formatVersion: saved.formatVersion - 1 })).toBe(false);
    useGameStore.getState().restoreSnapshot(saved);
    useGameStore.getState().advanceGameTime(1);
    const finance = useGameStore.getState().finance;
    expect(finance.getActiveLoanApplication()).toBeNull();
    expect(finance.getLoans()).toHaveLength(1);
    expect(finance.getLoans()[0].principal).toBe(adjustedPrincipal);
    expect(finance.getBalance()).toBeCloseTo(balance + adjustedPrincipal - application.offer.originationFee);
    useGameStore.getState().advanceGameTime(1);
    expect(useGameStore.getState().finance.getLoans()).toHaveLength(1);
  });

  it('rejects stale lender eligibility at completion without paying proceeds', () => {
    vi.useFakeTimers(); vi.setSystemTime(0);
    useGameStore.getState().restoreSnapshot(createStartingGameSnapshot(0));
    const state = useGameStore.getState();
    expect(state.startLoanSearch(criteria).success).toBe(true);
    state.advanceGameTime(calculateLoanSearchEstimate(criteria, LENDER_TYPES.length).workRequiredMs);
    const offer = useGameStore.getState().finance.getLoanSearchOffers().find((item) => item.isAvailable)!;
    expect(useGameStore.getState().acceptLoanOffer(offer, offer.principal, offer.durationPeriods)).toBe(true);
    const app = useGameStore.getState().finance.getActiveLoanApplication()!;
    const snapshot = useGameStore.getState().createSnapshot();
    snapshot.finance.lenders.find((lender) => lender.id === offer.lenderId)!.blacklisted = true;
    useGameStore.getState().restoreSnapshot(snapshot);
    useGameStore.getState().advanceGameTime(app.workRequiredMs);
    expect(useGameStore.getState().finance.getLoans()).toHaveLength(0);
    expect(useGameStore.getState().finance.getLastLoanApplicationResult()).toEqual({ lenderName: offer.lenderName, success: false });
  });
});
