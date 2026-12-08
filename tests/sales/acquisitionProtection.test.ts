import { describe, expect, it } from 'vitest';
import { getResource, ResourceType, RESOURCE_TYPES } from '@/game/resources';
import { SalesOrders, calculateSalesAcquisitionBalanceMultiplier, type SalesOrderGenerationInput } from '@/game/sales';

const values = (value: number) => Object.fromEntries(RESOURCE_TYPES.map((resource) => [resource, value])) as Record<ResourceType, number>;
const input: SalesOrderGenerationInput = {
  currentGameTimeMs: 1_000_000, elapsedMilliseconds: 1, maximumOpenOrders: 10,
  maximumOrderValue: 10_000, companyPrestige: 0, economyPhase: 'stable',
  inventoryReadinessMultiplier: 0.01, inventoryByResource: values(1_000), globalPrices: values(1),
  globalSupplies: Object.fromEntries(RESOURCE_TYPES.map((resource) => [resource, getResource(resource).market.globalBenchmarkSupply])) as Record<ResourceType, number>,
  candidateResourceTypes: [ResourceType.Water], getResourceWeight: () => 1, bidResearchMultiplier: 1,
};

describe('sales acquisition protection', () => {
  it('scales the random acquisition rate symmetrically around the baseline', () => {
    expect([-3, -2, -1, 0, 1, 2, 3].map(calculateSalesAcquisitionBalanceMultiplier)).toEqual([0.125, 0.25, 0.5, 1, 1.5, 1.75, 1.875]);
    expect(calculateSalesAcquisitionBalanceMultiplier(-0.5)).toBeCloseTo(Math.sqrt(0.5));
  });

  it('guarantees first offers by cumulative eligible deadlines and records their balance', () => {
    const snapshot = new SalesOrders().toSnapshot();
    snapshot.acquisition.balance = -20;
    const orders = new SalesOrders(snapshot);
    const before = orders.advanceTime({ ...input, elapsedMilliseconds: 199_999 });
    expect(before.ordersCreated).toBe(0);
    for (let index = 1; index <= 3; index++) {
      const result = orders.advanceTime({ ...input, currentGameTimeMs: 1_000_000 + index * 200_000, elapsedMilliseconds: index === 1 ? 1 : 200_000 });
      expect(result.ordersCreated).toBe(1);
      expect(orders.getAcquisitionProgress().generatedOffers).toBe(index);
    }
    const state = orders.getAcquisitionProgress();
    expect(state.balance).toBeCloseTo(-23 + 0.0001 * 10);
    expect(new SalesOrders(orders.toSnapshot()).getAcquisitionProgress()).toEqual(state);
  });

  it('pauses progress when ineligible and forces an offer at 150% baseline progress', () => {
    const snapshot = new SalesOrders().toSnapshot();
    Object.assign(snapshot.acquisition, { balance: -20, generatedOffers: 3, baselineProgress: 1.5 });
    const orders = new SalesOrders(snapshot);
    expect(orders.advanceTime({ ...input, maximumOpenOrders: 0, elapsedMilliseconds: 600_000 }).ordersCreated).toBe(0);
    expect(orders.getAcquisitionProgress()).toEqual(snapshot.acquisition);
    expect(orders.advanceTime(input).ordersCreated).toBe(1);
    expect(orders.getAcquisitionProgress().baselineProgress).toBe(0);
  });

  it('guarantees an offer after ten eligible minutes of a poor economy', () => {
    const snapshot = new SalesOrders().toSnapshot();
    Object.assign(snapshot.acquisition, { balance: -20, generatedOffers: 3 });
    const orders = new SalesOrders(snapshot);
    expect(orders.advanceTime({ ...input, economyPhase: 'recession', elapsedMilliseconds: 599_999 }).ordersCreated).toBe(0);
    expect(orders.advanceTime({ ...input, economyPhase: 'recession', elapsedMilliseconds: 1 }).ordersCreated).toBe(1);
  });

  it('starts a new poor-economy guarantee period after one was already satisfied', () => {
    const snapshot = new SalesOrders().toSnapshot();
    Object.assign(snapshot.acquisition, { balance: -20, generatedOffers: 3, poorEconomyEligibleMs: 599_999, poorEconomyOffers: 1 });
    const orders = new SalesOrders(snapshot);
    expect(orders.advanceTime({ ...input, economyPhase: 'recession', elapsedMilliseconds: 1 }).ordersCreated).toBe(0);
    expect(orders.advanceTime({ ...input, economyPhase: 'recession', elapsedMilliseconds: 600_000 }).ordersCreated).toBe(1);
  });

  it('clears a poor-economy period when the economy improves while capacity is full', () => {
    const snapshot = new SalesOrders().toSnapshot();
    Object.assign(snapshot.acquisition, { balance: -20, generatedOffers: 3, poorEconomyEligibleMs: 599_999, poorEconomyOffers: 0 });
    const orders = new SalesOrders(snapshot);
    orders.advanceTime({ ...input, economyPhase: 'stable', maximumOpenOrders: 0 });
    expect(orders.getAcquisitionProgress().poorEconomyEligibleMs).toBe(0);
    expect(orders.advanceTime({ ...input, economyPhase: 'recession', elapsedMilliseconds: 1 }).ordersCreated).toBe(0);
    expect(orders.getAcquisitionProgress().poorEconomyEligibleMs).toBe(1);
  });

  it('generates a guaranteed offer even when ordinary selection weights are zero', () => {
    const snapshot = new SalesOrders().toSnapshot();
    Object.assign(snapshot.acquisition, { balance: -20, generatedOffers: 3, baselineProgress: 1.5 });
    const orders = new SalesOrders(snapshot);
    expect(orders.advanceTime({ ...input, getResourceWeight: () => 0 }).ordersCreated).toBe(1);
  });

  it('accumulates balance in current-rate intervals when the acquisition rate changes', () => {
    const snapshot = new SalesOrders().toSnapshot();
    Object.assign(snapshot.acquisition, { balance: -20, generatedOffers: 3 });
    const orders = new SalesOrders(snapshot);
    const first = orders.advanceTime({ ...input, elapsedMilliseconds: 60_000, inventoryReadinessMultiplier: 0.01 });
    const second = orders.advanceTime({ ...input, currentGameTimeMs: input.currentGameTimeMs + 60_000, elapsedMilliseconds: 60_000, inventoryReadinessMultiplier: 0.5 });
    expect(orders.getAcquisitionProgress().balance).toBeCloseTo(-20 + first.acquisitionRate + second.acquisitionRate);
    expect(orders.getAcquisitionProgress().baselineProgress).toBeCloseTo(first.acquisitionRate + second.acquisitionRate);
  });
});
