import { describe, expect, it } from 'vitest';
import { getFacilityUpgradeCost, getFacilityUpgradeResourceCost } from '@/game/facilities';
import { calculateUpgradeMaxQ } from '@/game/quality';

describe('getFacilityUpgradeResourceCost', () => {
  it('keeps upgrade resource costs proportional and fractional', () => {
    expect(getFacilityUpgradeResourceCost(1, 0)).toBeCloseTo(0.2);
    expect(getFacilityUpgradeResourceCost(4, 0)).toBeCloseTo(0.8);
    expect(getFacilityUpgradeResourceCost(4, 1)).toBeCloseTo(1.2);
  });

  it('scales upgrade cash and resource costs with the farm footprint', () => {
    expect(getFacilityUpgradeCost(40, 0, 5)).toBe(200);
    expect(getFacilityUpgradeResourceCost(5, 0, 5)).toBeCloseTo(5);
  });

  it('starts facility quality at Q1 and follows the diminishing research curve', () => {
    expect(calculateUpgradeMaxQ(1)).toBe(1);
    expect(calculateUpgradeMaxQ(2)).toBeCloseTo(2);
    expect(calculateUpgradeMaxQ(3)).toBeGreaterThan(2);
    expect(calculateUpgradeMaxQ(1_000)).toBeLessThan(100);
  });
});
