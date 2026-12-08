import { FINANCE_INITIAL_BALANCE } from '@/game/company/companyConstants';
import type { ResourceType } from '@/game/resources';
import { ECONOMY_PHASES, ECONOMY_TRANSITION, FINANCE_AUTOMATION_TRANSACTION_BUCKET_MS, FINANCE_REPORT_PERIODS, type EconomyPhase, type FinanceReportPeriod, type FinanceTransactionKind, type FinanceTransactionSource } from './financeConstants';

export type FacilityAccountingEntry = { facilityId: string; classification: 'construction' | 'upgrade' | 'maintenance'; historicalValue: number };
export type FacilityPerformanceEntry = { facilityId: string; outputValue: number; sourceCost: number };
export type FacilityPerformance = { outputValue: number; sourceCost: number; maintenanceExpense: number; capitalInvestment: number; operatingProfit: number; investmentAdjustedResult: number };
export type MarketTradeSummary = { resourceType: ResourceType; quantity: number; qualityQuantity: number; qualityAmount: number };
export type FinanceTransaction = { id: string; amount: number; description: string; detailLines: string[]; kind: FinanceTransactionKind; source: FinanceTransactionSource; balanceAfter: number; occurredAtGameTimeMs: number; occurrenceCount: number; aggregationKey?: string; marketTrade?: MarketTradeSummary; facilityAccounting?: FacilityAccountingEntry; facilityPerformance?: FacilityPerformanceEntry };
export type FinanceTransactionInput = Omit<FinanceTransaction, 'id' | 'balanceAfter' | 'occurrenceCount'>;
export type FinanceSnapshot = { balance: number; transactions: FinanceTransaction[]; economyPhase: EconomyPhase; lastEconomyPhasePeriod: number; nextTransactionNumber: number };

function nonNegative(value: number): boolean { return Number.isFinite(value) && value >= 0; }
function isValidFacilityAccountingEntry(entry: FacilityAccountingEntry | undefined, source: FinanceTransactionSource): boolean {
  if (!entry) return true;
  const expectedSource = entry.classification === 'construction' ? 'facility-construction' : entry.classification === 'upgrade' ? 'facility-upgrade' : 'facility-repair';
  return entry.facilityId.trim().length > 0 && Number.isFinite(entry.historicalValue) && entry.historicalValue > 0 && source === expectedSource;
}
function isValidFacilityPerformanceEntry(entry: FacilityPerformanceEntry | undefined, source: FinanceTransactionSource): boolean {
  if (!entry) return source !== 'facility-production';
  return source === 'facility-production'
    && entry.facilityId.trim().length > 0
    && Number.isFinite(entry.outputValue) && entry.outputValue >= 0
    && Number.isFinite(entry.sourceCost) && entry.sourceCost >= 0;
}
function transactionClone(transaction: FinanceTransaction): FinanceTransaction { return { ...transaction, detailLines: [...transaction.detailLines], ...(transaction.marketTrade ? { marketTrade: { ...transaction.marketTrade } } : {}), ...(transaction.facilityAccounting ? { facilityAccounting: { ...transaction.facilityAccounting } } : {}), ...(transaction.facilityPerformance ? { facilityPerformance: { ...transaction.facilityPerformance } } : {}) }; }
function phaseRoll(period: number): number { const value = Math.sin((period + 1) * 12_989.17) * 43_758.5453; return value - Math.floor(value); }

/**
 * Report-time normalization for aggregated finance transactions.
 * Aggregated records are attributed to their automation bucket start time.
 */
export function getFinanceTransactionReportTime(transaction: FinanceTransaction): number {
  return transaction.aggregationKey
    ? Math.floor(transaction.occurredAtGameTimeMs / FINANCE_AUTOMATION_TRANSACTION_BUCKET_MS)
      * FINANCE_AUTOMATION_TRANSACTION_BUCKET_MS
    : transaction.occurredAtGameTimeMs;
}

type FacilityPerformanceTotals = Omit<FacilityPerformance, 'operatingProfit' | 'investmentAdjustedResult'>;
type FacilityAccountingTotals = { constructionInvestment: number; upgradeInvestment: number; maintenanceExpense: number };

function createFacilityPerformanceTotals(): FacilityPerformanceTotals {
  return { outputValue: 0, sourceCost: 0, maintenanceExpense: 0, capitalInvestment: 0 };
}

function createFacilityAccountingTotals(): FacilityAccountingTotals {
  return { constructionInvestment: 0, upgradeInvestment: 0, maintenanceExpense: 0 };
}

function withFacilityPerformanceDerivedValues(totals: FacilityPerformanceTotals): FacilityPerformance {
  const operatingProfit = totals.outputValue - totals.sourceCost;
  return { ...totals, operatingProfit, investmentAdjustedResult: operatingProfit - totals.capitalInvestment };
}

function mergeMarketTrade(current: MarketTradeSummary | undefined, next: MarketTradeSummary | undefined): MarketTradeSummary | undefined {
  if (!current) return next ? { ...next } : undefined;
  if (!next || current.resourceType !== next.resourceType) return { ...current };
  return {
    resourceType: current.resourceType,
    quantity: current.quantity + next.quantity,
    qualityQuantity: current.qualityQuantity + next.qualityQuantity,
    qualityAmount: current.qualityAmount + next.qualityAmount,
  };
}

function aggregatedDetailLines(transaction: FinanceTransaction): string[] {
  if (transaction.facilityPerformance) {
    return [
      `Output market value: â‚¬${transaction.facilityPerformance.outputValue.toFixed(2)}`,
      `Input cost + production wear: â‚¬${transaction.facilityPerformance.sourceCost.toFixed(2)}`,
    ];
  }
  if (transaction.marketTrade) {
    const averageQuality = transaction.marketTrade.qualityQuantity > 0
      ? transaction.marketTrade.qualityAmount / transaction.marketTrade.qualityQuantity
      : 0;
    const averageUnitPrice = transaction.marketTrade.quantity > 0
      ? Math.abs(transaction.amount) / transaction.marketTrade.quantity
      : 0;
    return [
      `Total quantity: ${transaction.marketTrade.quantity}`,
      `Average unit price: â‚¬${averageUnitPrice.toFixed(2)}`,
      `Average quality: Q${averageQuality.toFixed(2)}`,
    ];
  }
  return transaction.detailLines;
}

/** Company-owned financial state. Its calculations remain in pure finance services. */
export class Finance {
  private balance = FINANCE_INITIAL_BALANCE;
  private transactions: FinanceTransaction[] = [];
  private economyPhase: EconomyPhase = 'stable';
  private lastEconomyPhasePeriod = -1;
  private nextTransactionNumber = 1;
  private facilityPerformanceTotals = new Map<string, FacilityPerformanceTotals>();
  private facilityAccountingTotals = new Map<string, FacilityAccountingTotals>();
  private aggregationIndexes = new Map<string, number>();

  constructor(snapshot?: FinanceSnapshot) { if (snapshot) this.restore(snapshot); }
  getBalance(): number { return this.balance; }
  canAfford(cost: number): boolean { return nonNegative(cost) && this.balance >= cost; }
  getTransactions(): FinanceTransaction[] { return this.transactions.map(transactionClone); }
  getFacilityAccounting(facilityId: string) {
    const totals = this.facilityAccountingTotals.get(facilityId) ?? createFacilityAccountingTotals();
    return { ...totals };
  }
  getFacilityPerformance(facilityId: string, period: FinanceReportPeriod, currentGameTimeMs: number): FacilityPerformance {
    const durationMs = FINANCE_REPORT_PERIODS.find((candidate) => candidate.id === period)?.durationMs ?? null;
    if (durationMs === null) return withFacilityPerformanceDerivedValues(this.facilityPerformanceTotals.get(facilityId) ?? createFacilityPerformanceTotals());
    const startGameTimeMs = durationMs === null ? Number.NEGATIVE_INFINITY : currentGameTimeMs - durationMs;
    const totals = this.transactions.reduce((current, transaction) => {
      const reportTime = getFinanceTransactionReportTime(transaction);
      if (reportTime < startGameTimeMs || reportTime > currentGameTimeMs) return current;
      const accounting = transaction.facilityAccounting;
      if (accounting?.facilityId === facilityId) {
        if (accounting.classification === 'maintenance') current.maintenanceExpense += accounting.historicalValue;
        if (accounting.classification === 'construction' || accounting.classification === 'upgrade') current.capitalInvestment += accounting.historicalValue;
      }
      const performance = transaction.facilityPerformance;
      if (performance?.facilityId === facilityId) {
        current.outputValue += performance.outputValue;
        current.sourceCost += performance.sourceCost;
      }
      return current;
    }, createFacilityPerformanceTotals());
    return withFacilityPerformanceDerivedValues(totals);
  }
  getEconomyPhase(): EconomyPhase { return this.economyPhase; }

  applyTransaction(input: FinanceTransactionInput): boolean {
    if (!Number.isFinite(input.amount) || input.description.trim().length === 0 || !Number.isFinite(input.occurredAtGameTimeMs) || input.detailLines.some((line) => line.trim().length === 0) || !isValidFacilityAccountingEntry(input.facilityAccounting, input.source) || !isValidFacilityPerformanceEntry(input.facilityPerformance, input.source)) return false;
    const balanceAfter = this.balance + input.amount;
    if (!nonNegative(balanceAfter)) return false;
    this.balance = balanceAfter;
    const aggregationIndexKey = input.aggregationKey
      ? `${Math.floor(input.occurredAtGameTimeMs / FINANCE_AUTOMATION_TRANSACTION_BUCKET_MS)}:${input.aggregationKey}`
      : null;
    const existingIndex = aggregationIndexKey === null ? undefined : this.aggregationIndexes.get(aggregationIndexKey);
    if (existingIndex !== undefined) {
      const existing = this.transactions[existingIndex];
      if (existing) {
        const facilityAccounting = existing.facilityAccounting && input.facilityAccounting
          ? { ...existing.facilityAccounting, historicalValue: existing.facilityAccounting.historicalValue + input.facilityAccounting.historicalValue }
          : existing.facilityAccounting;
        const facilityPerformance = existing.facilityPerformance && input.facilityPerformance
          ? { ...existing.facilityPerformance, outputValue: existing.facilityPerformance.outputValue + input.facilityPerformance.outputValue, sourceCost: existing.facilityPerformance.sourceCost + input.facilityPerformance.sourceCost }
          : existing.facilityPerformance;
        const transaction: FinanceTransaction = {
          ...existing,
          amount: existing.amount + input.amount,
          balanceAfter,
          occurredAtGameTimeMs: input.occurredAtGameTimeMs,
          occurrenceCount: existing.occurrenceCount + 1,
          marketTrade: mergeMarketTrade(existing.marketTrade, input.marketTrade),
          ...(facilityAccounting ? { facilityAccounting } : {}),
          ...(facilityPerformance ? { facilityPerformance } : {}),
        };
        transaction.detailLines = aggregatedDetailLines(transaction);
        this.transactions[existingIndex] = transaction;
        this.recordFacilityTotals(input);
        return true;
      }
    }
    const transaction: FinanceTransaction = {
      ...input,
      id: `finance-${this.nextTransactionNumber}`,
      balanceAfter,
      detailLines: [...input.detailLines],
      occurrenceCount: 1,
      ...(input.marketTrade ? { marketTrade: { ...input.marketTrade } } : {}),
      ...(input.facilityAccounting ? { facilityAccounting: { ...input.facilityAccounting } } : {}),
      ...(input.facilityPerformance ? { facilityPerformance: { ...input.facilityPerformance } } : {}),
    };
    this.transactions.push(transaction);
    if (aggregationIndexKey !== null) this.aggregationIndexes.set(aggregationIndexKey, this.transactions.length - 1);
    this.recordFacilityTotals(transaction);
    this.nextTransactionNumber += 1;
    return true;
  }

  private recordFacilityTotals(transaction: Pick<FinanceTransaction, 'facilityAccounting' | 'facilityPerformance'>): void {
    const accounting = transaction.facilityAccounting;
    if (accounting) {
      const accountingTotals = this.facilityAccountingTotals.get(accounting.facilityId) ?? createFacilityAccountingTotals();
      if (accounting.classification === 'construction') accountingTotals.constructionInvestment += accounting.historicalValue;
      if (accounting.classification === 'upgrade') accountingTotals.upgradeInvestment += accounting.historicalValue;
      if (accounting.classification === 'maintenance') accountingTotals.maintenanceExpense += accounting.historicalValue;
      this.facilityAccountingTotals.set(accounting.facilityId, accountingTotals);

      const performanceTotals = this.facilityPerformanceTotals.get(accounting.facilityId) ?? createFacilityPerformanceTotals();
      if (accounting.classification === 'maintenance') performanceTotals.maintenanceExpense += accounting.historicalValue;
      if (accounting.classification === 'construction' || accounting.classification === 'upgrade') performanceTotals.capitalInvestment += accounting.historicalValue;
      this.facilityPerformanceTotals.set(accounting.facilityId, performanceTotals);
    }

    const performance = transaction.facilityPerformance;
    if (performance) {
      const totals = this.facilityPerformanceTotals.get(performance.facilityId) ?? createFacilityPerformanceTotals();
      totals.outputValue += performance.outputValue;
      totals.sourceCost += performance.sourceCost;
      this.facilityPerformanceTotals.set(performance.facilityId, totals);
    }
  }

  private rebuildTransactionIndexes(): void {
    this.facilityPerformanceTotals.clear();
    this.facilityAccountingTotals.clear();
    this.aggregationIndexes.clear();
    this.transactions.forEach((transaction, index) => {
      this.recordFacilityTotals(transaction);
      if (transaction.aggregationKey) {
        const key = `${Math.floor(transaction.occurredAtGameTimeMs / FINANCE_AUTOMATION_TRANSACTION_BUCKET_MS)}:${transaction.aggregationKey}`;
        this.aggregationIndexes.set(key, index);
      }
    });
  }

  advanceEconomy(currentGameTimeMs: number, companyStartedAtGameTimeMs = 0): boolean {
    if (!Number.isFinite(currentGameTimeMs)) return false; let changed = false;
    const currentPeriod = Math.floor(Math.max(0, currentGameTimeMs - companyStartedAtGameTimeMs) / ECONOMY_TRANSITION.periodMs);
    while (this.lastEconomyPhasePeriod < currentPeriod) { this.lastEconomyPhasePeriod += 1; if (this.lastEconomyPhasePeriod <= 0) continue; const index = ECONOMY_PHASES.indexOf(this.economyPhase); const roll = phaseRoll(this.lastEconomyPhasePeriod); const stableIndex = ECONOMY_PHASES.indexOf('stable'); if (index === 0 && roll < ECONOMY_TRANSITION.edgeReturnProbability) this.economyPhase = ECONOMY_PHASES[index + 1]; else if (index === ECONOMY_PHASES.length - 1 && roll < ECONOMY_TRANSITION.edgeReturnProbability) this.economyPhase = ECONOMY_PHASES[index - 1]; else if (index < stableIndex && roll < ECONOMY_TRANSITION.middleReturnProbability) this.economyPhase = ECONOMY_PHASES[index + 1]; else if (index < stableIndex && roll < ECONOMY_TRANSITION.middleReturnProbability + ECONOMY_TRANSITION.middleWorsenProbability) this.economyPhase = ECONOMY_PHASES[index - 1]; else if (index > stableIndex && roll < ECONOMY_TRANSITION.middleReturnProbability) this.economyPhase = ECONOMY_PHASES[index - 1]; else if (index > stableIndex && roll < ECONOMY_TRANSITION.middleReturnProbability + ECONOMY_TRANSITION.middleWorsenProbability) this.economyPhase = ECONOMY_PHASES[index + 1]; else if (index === stableIndex && roll < ECONOMY_TRANSITION.stableShiftProbability && this.lastEconomyPhasePeriod * ECONOMY_TRANSITION.periodMs >= ECONOMY_TRANSITION.openingProtectionMs) this.economyPhase = ECONOMY_PHASES[index - 1]; else if (index === stableIndex && roll >= ECONOMY_TRANSITION.stableShiftProbability && roll < ECONOMY_TRANSITION.stableShiftProbability * 2) this.economyPhase = ECONOMY_PHASES[index + 1]; changed = true; }
    return changed;
  }

  clone(): Finance { return Finance.fromSnapshot(this.toSnapshot()); }

  toSnapshot(): FinanceSnapshot {
    return {
      balance: this.balance,
      transactions: this.getTransactions(),
      economyPhase: this.economyPhase,
      lastEconomyPhasePeriod: this.lastEconomyPhasePeriod,
      nextTransactionNumber: this.nextTransactionNumber,
    };
  }

  static fromSnapshot(snapshot: FinanceSnapshot): Finance { return new Finance(snapshot); }

  private restore(snapshot: FinanceSnapshot): void {
    this.balance = nonNegative(snapshot.balance) ? snapshot.balance : FINANCE_INITIAL_BALANCE;
    this.transactions = Array.isArray(snapshot.transactions)
      ? snapshot.transactions.filter((item) => Number.isFinite(item.amount) && typeof item.description === 'string' && Array.isArray(item.detailLines) && Number.isFinite(item.balanceAfter) && Number.isFinite(item.occurredAtGameTimeMs) && Number.isInteger(item.occurrenceCount) && item.occurrenceCount > 0).map(transactionClone)
      : [];
    this.economyPhase = ECONOMY_PHASES.includes(snapshot.economyPhase) ? snapshot.economyPhase : 'stable';
    this.lastEconomyPhasePeriod = Number.isInteger(snapshot.lastEconomyPhasePeriod) ? snapshot.lastEconomyPhasePeriod : -1;
    this.nextTransactionNumber = Number.isInteger(snapshot.nextTransactionNumber) && snapshot.nextTransactionNumber > 0 ? snapshot.nextTransactionNumber : this.transactions.length + 1;
    this.rebuildTransactionIndexes();
  }
}
