/** Rolling foreground-time windows available in finance reports. */
export const FINANCE_REPORT_PERIODS = [
  { id: 'minute', label: '1 min', durationMs: 60_000 },
  { id: 'fifteen-minutes', label: '15 min', durationMs: 15 * 60_000 },
  { id: 'hour', label: '1 hour', durationMs: 60 * 60_000 },
  { id: 'ten-hours', label: '10 hours', durationMs: 10 * 60 * 60_000 },
  { id: 'day', label: '24 hours', durationMs: 24 * 60 * 60_000 },
  { id: 'all-time', label: 'All time', durationMs: null },
] as const;
export type FinanceReportPeriod = (typeof FINANCE_REPORT_PERIODS)[number]['id'];

/** Repetitive foreground automation is represented as one finance-ledger entry per minute. */
export const FINANCE_AUTOMATION_TRANSACTION_BUCKET_MS = 60_000;

export const FINANCE_TRANSACTION_SOURCES = [
  'admin-adjustment', 'market-purchase', 'market-sale', 'facility-construction', 'facility-upgrade', 'facility-repair', 'facility-production',
  'research-investment', 'research-refund', 'research-grant', 'order-sale', 'facility-sale',
] as const;
export type FinanceTransactionSource = (typeof FINANCE_TRANSACTION_SOURCES)[number];
export type FinanceTransactionKind = 'operating' | 'investing' | 'equity';

export const ECONOMY_PHASES = ['crash', 'recession', 'stable', 'expansion', 'boom'] as const;
export type EconomyPhase = (typeof ECONOMY_PHASES)[number];
/** Ordered, normalized presentation score for the named economy phases. */
export const ECONOMY_PHASE_SCORES: Readonly<Record<EconomyPhase, number>> = { crash: 0, recession: 0.25, stable: 0.5, expansion: 0.75, boom: 1 };
/** Ten-minute deterministic economy transitions favour returning to Stable. */
export const ECONOMY_TRANSITION = {
  periodMs: 10 * 60_000,
  openingProtectionMs: 30 * 60_000,
  edgeReturnProbability: 0.35,
  middleReturnProbability: 0.35,
  middleWorsenProbability: 0.1,
  stableShiftProbability: 0.15,
} as const;
