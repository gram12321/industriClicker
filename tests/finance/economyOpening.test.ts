import { afterEach, describe, expect, it, vi } from 'vitest';
import { Finance } from '@/game/finance';

describe('opening economy protection', () => {
  afterEach(() => vi.restoreAllMocks());

  it('starts stable, blocks recession before 30 minutes, and allows it at 30 minutes', () => {
    // A zero roll normally moves Stable to Recession at every transition.
    vi.spyOn(Math, 'sin').mockReturnValue(0);
    const start = 1_700_000_123_456;
    const finance = new Finance();
    finance.advanceEconomy(start, start);
    expect(finance.getEconomyPhase()).toBe('stable');
    finance.advanceEconomy(start + 29 * 60_000, start);
    expect(finance.getEconomyPhase()).toBe('stable');
    finance.advanceEconomy(start + 30 * 60_000, start);
    expect(finance.getEconomyPhase()).toBe('recession');
  });

  it('allows expansion during the protected opening', () => {
    // A 0.2 roll moves Stable to Expansion.
    vi.spyOn(Math, 'sin').mockReturnValue(0.2 / 43_758.5453);
    const finance = new Finance();
    finance.advanceEconomy(10 * 60_000, 0);
    expect(finance.getEconomyPhase()).toBe('expansion');
  });

  it('preserves the economy cycle and cash ledger when restoring a snapshot', () => {
    vi.spyOn(Math, 'sin').mockReturnValue(0);
    const finance = new Finance();
    finance.applyTransaction({ amount: 25, description: 'Sale', detailLines: [], kind: 'operating', source: 'market-sale', occurredAtGameTimeMs: 1 });
    finance.advanceEconomy(30 * 60_000);

    const restored = Finance.fromSnapshot(finance.toSnapshot());
    expect(restored.getBalance()).toBe(finance.getBalance());
    expect(restored.getTransactions()).toEqual(finance.getTransactions());
    expect(restored.getEconomyPhase()).toBe('recession');
    expect(restored.advanceEconomy(30 * 60_000)).toBe(false);
  });
});
