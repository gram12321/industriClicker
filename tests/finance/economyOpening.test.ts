import { afterEach, describe, expect, it, vi } from 'vitest';
import { Finance } from '@/game/finance';

describe('opening economy protection', () => {
  afterEach(() => vi.restoreAllMocks());

  it('starts stable, blocks recession before 30 minutes, and allows it at 30 minutes', () => {
    // A zero roll normally moves Stable to Recession at every transition.
    vi.spyOn(Math, 'sin').mockReturnValue(0);
    const start = 1_700_000_123_456;
    const finance = new Finance();
    finance.advanceLoanAndEconomy(start, start);
    expect(finance.getEconomyPhase()).toBe('stable');
    finance.advanceLoanAndEconomy(start + 29 * 60_000, start);
    expect(finance.getEconomyPhase()).toBe('stable');
    finance.advanceLoanAndEconomy(start + 30 * 60_000, start);
    expect(finance.getEconomyPhase()).toBe('recession');
  });

  it('allows expansion during the protected opening', () => {
    // A 0.2 roll moves Stable to Expansion.
    vi.spyOn(Math, 'sin').mockReturnValue(0.2 / 43_758.5453);
    const finance = new Finance();
    finance.advanceLoanAndEconomy(10 * 60_000, 0);
    expect(finance.getEconomyPhase()).toBe('expansion');
  });
});
