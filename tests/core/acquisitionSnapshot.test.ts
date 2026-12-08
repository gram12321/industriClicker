import { describe, expect, it, vi } from 'vitest';
import { createStartingGameSnapshot, useGameStore } from '@/game/core/stores';

describe('acquisition game snapshot', () => {
  it('round-trips acquisition protection state through the game store snapshot', () => {
    const snapshot = createStartingGameSnapshot(0);
    Object.assign(snapshot.salesOrders.acquisition, {
      balance: -1.25, baselineProgress: 0.8, earlyEligibleMs: 234_000,
      generatedOffers: 1, poorEconomyEligibleMs: 123_000, poorEconomyOffers: 1,
    });
    useGameStore.getState().restoreSnapshot(snapshot);
    const saved = useGameStore.getState().createSnapshot();
    useGameStore.getState().restoreSnapshot(saved);
    expect(useGameStore.getState().salesOrders.getAcquisitionProgress()).toEqual(snapshot.salesOrders.acquisition);
  });

  it('uses the new economy phase within a batch crossing a transition', () => {
    const sin = vi.spyOn(Math, 'sin').mockReturnValue(0);
    try {
      const snapshot = createStartingGameSnapshot(0);
      snapshot.time.lastProcessedAtMs = 1_799_000;
      snapshot.finance.lastEconomyPhasePeriod = 2;
      Object.assign(snapshot.salesOrders.acquisition, { balance: -20, generatedOffers: 3 });
      useGameStore.getState().restoreSnapshot(snapshot);
      useGameStore.getState().advanceGameTime(2_000);
      const batched = useGameStore.getState().salesOrders.getAcquisitionProgress();
      expect(useGameStore.getState().finance.getEconomyPhase()).toBe('recession');
      expect(batched.poorEconomyEligibleMs).toBe(1_000);
      useGameStore.getState().restoreSnapshot(snapshot);
      useGameStore.getState().advanceGameTime(1_000);
      useGameStore.getState().advanceGameTime(1_000);
      expect(useGameStore.getState().salesOrders.getAcquisitionProgress()).toEqual(batched);
    } finally {
      sin.mockRestore();
    }
  });
});
