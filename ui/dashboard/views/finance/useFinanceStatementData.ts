import { useMemo } from 'react';
import { buildFinanceStatementData, type Finance } from '@/game/finance';
import type { FacilityCollection } from '@/game/facilities';
import type { Inventory } from '@/game/inventory';
import type { Market } from '@/game/market';
import type { ResearchLedger } from '@/game/research';

export function useFinanceStatementData(input: { cashFlowGroupDurationMs: number; companyStartedAtGameTimeMs: number; currentGameTimeMs: number; facilities: FacilityCollection; finance: Finance; inventory: Inventory; market: Market; period: Parameters<typeof buildFinanceStatementData>[0]['period']; research: ResearchLedger }) {
  const { cashFlowGroupDurationMs, companyStartedAtGameTimeMs, currentGameTimeMs, facilities, finance, inventory, market, period, research } = input;
  return useMemo(() => buildFinanceStatementData({ cashFlowGroupDurationMs, companyStartedAtGameTimeMs, currentGameTimeMs, facilities, finance, inventory, market, period, research }), [cashFlowGroupDurationMs, companyStartedAtGameTimeMs, currentGameTimeMs, facilities, finance, inventory, market, period, research]);
}
