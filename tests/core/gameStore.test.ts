import { describe, expect, it } from 'vitest';
import { createStartingGameSnapshot, useGameStore } from '@/game/core/stores';
import { isGameSnapshot } from '@/game/core/state';
import { FACILITIES, FacilityType } from '@/game/facilities';
import { calculateAssets } from '@/game/finance';
import { RecipeName } from '@/game/recipes';
import { FIRST_FACILITY_RECIPE_RESEARCH_WORK_SPEED_MULTIPLIER } from '@/game/grants';
import { calculateCompanyAssetsPrestige, PRESTIGE_COMPANY_ASSETS_SOURCE_ID } from '@/game/prestige';
import { getRecipeResearchProjectId, getResearchProject } from '@/game/research';
import { ResourceType } from '@/game/resources';

describe('market autobuy', () => {
  it('buys from the configured threshold to the configured inventory target', () => {
    const state = useGameStore.getState();
    state.restoreSnapshot(createStartingGameSnapshot(0));
    state.setAdminBalance(1_000_000);
    state.setInventoryAmount(ResourceType.Grain, 0);
    state.setMarketAutomation(ResourceType.Grain, {
      autoBuyEnabled: true,
      autoBuyMaxUnitPrice: 1.25,
      autoBuyAtInventory: 10,
      autoBuyToInventory: 500,
    });

    state.advanceGameTime(5_000);

    expect(useGameStore.getState().inventory.getAmount(ResourceType.Grain)).toBeCloseTo(360);
    expect(useGameStore.getState().market.getLocalPrice(ResourceType.Grain)).toBeLessThanOrEqual(1.25);
    expect(useGameStore.getState().resourceFlow.getSummary(ResourceType.Grain, 5_000, 15_000)).toMatchObject({ market: 360, netChange: 360 });
  });

  it('does not create an autobuy finance transaction while above the buy-at threshold', () => {
    const state = useGameStore.getState();
    const snapshot = createStartingGameSnapshot(0);
    snapshot.inventory.entries[ResourceType.Grain].quantity = 11;
    state.restoreSnapshot(snapshot);
    state.setAdminBalance(1_000_000);
    state.setMarketAutomation(ResourceType.Grain, {
      autoBuyEnabled: true,
      autoBuyAtInventory: 10,
      autoBuyToInventory: 20,
    });

    state.advanceGameTime(5_000);

    expect(useGameStore.getState().inventory.getAmount(ResourceType.Grain)).toBe(11);
    expect(useGameStore.getState().finance.getTransactions().filter((transaction) => transaction.source === 'market-purchase')).toHaveLength(0);
  });

  it('allows Any as the autobuy threshold', () => {
    const state = useGameStore.getState();
    const snapshot = createStartingGameSnapshot(0);
    snapshot.inventory.entries[ResourceType.Grain].quantity = 11;
    state.restoreSnapshot(snapshot);
    state.setAdminBalance(1_000_000);
    state.setMarketAutomation(ResourceType.Grain, {
      autoBuyEnabled: true,
      autoBuyAtInventory: 'any',
      autoBuyToInventory: 20,
    });

    state.advanceGameTime(5_000);

    expect(useGameStore.getState().inventory.getAmount(ResourceType.Grain)).toBeGreaterThan(11);
  });

  it('buys the largest affordable amount when cash cannot reach the buy-to target', () => {
    const state = useGameStore.getState();
    state.restoreSnapshot(createStartingGameSnapshot(0));
    state.setAdminBalance(100);
    state.setMarketAutomation(ResourceType.Grain, {
      autoBuyEnabled: true,
      autoBuyAtInventory: 0,
      autoBuyToInventory: 500,
    });

    state.advanceGameTime(5_000);

    const currentState = useGameStore.getState();
    expect(currentState.inventory.getAmount(ResourceType.Grain)).toBeGreaterThan(0);
    expect(currentState.inventory.getAmount(ResourceType.Grain)).toBeLessThan(500);
    expect(currentState.finance.getBalance()).toBeGreaterThanOrEqual(0);
    expect(currentState.finance.getTransactions().filter((transaction) => transaction.source === 'market-purchase')).toHaveLength(1);
  });
});

describe('market sales', () => {
  it('continues a no-input facility at zero cash without wage or household activity', () => {
    const state = useGameStore.getState();
    const definition = FACILITIES[FacilityType.SolarPlant];
    state.restoreSnapshot(createStartingGameSnapshot(0));
    state.setAdminBalance(10_000);
    state.setInventoryAmount(ResourceType.ConstructionMaterials, definition.constructionMaterialsCost);
    state.setInventoryAmount(ResourceType.IndustrialMachines, definition.industrialMachinesCost);
    expect(state.buildFacility(FacilityType.SolarPlant)).toBe(true);
    expect(useGameStore.getState().facilities.get('solar-plant-1')?.setActiveRecipe(RecipeName.SolarPower)).toBe(true);
    state.setAdminBalance(0);
    state.advanceGameTime(60_000);
    const current = useGameStore.getState();
    expect(current.facilities.get('solar-plant-1')?.getView().isActive).toBe(true);
    expect(current.facilities.get('solar-plant-1')?.getView().recipeProgress[RecipeName.SolarPower]).toBeGreaterThan(0);
    expect(current.finance.getBalance()).toBe(0);
  });

  it('rejects snapshots missing or carrying obsolete inventory/resource-flow fields', () => {
    const snapshot = createStartingGameSnapshot(0);
    expect(isGameSnapshot(snapshot)).toBe(true);
    const { highestFacilityOutputQuality: _highestFacilityOutputQuality, ...staleResourceFlow } = snapshot.resourceFlow;
    expect(isGameSnapshot({ ...snapshot, resourceFlow: staleResourceFlow })).toBe(false);
    expect(isGameSnapshot({ ...snapshot, formatVersion: 2 })).toBe(false);
    const { sourceCostPerUnit: _sourceCostPerUnit, ...staleInventoryEntry } = snapshot.inventory.entries[ResourceType.Grain];
    expect(isGameSnapshot({
      ...snapshot,
      inventory: { entries: { ...snapshot.inventory.entries, [ResourceType.Grain]: staleInventoryEntry } },
    })).toBe(false);
    expect(isGameSnapshot({
      ...snapshot,
      inventory: { entries: { ...snapshot.inventory.entries, 'premium-cake': { quantity: 1, quality: 1, sourceCostPerUnit: 0 } } },
    })).toBe(false);
  });

  it('rejects facility saves without Finance-owned historical accounting', () => {
    const state = useGameStore.getState();
    const definition = FACILITIES[FacilityType.Farm];
    state.restoreSnapshot(createStartingGameSnapshot(0));
    state.setAdminBalance(1_000);
    state.setInventoryAmount(ResourceType.ConstructionMaterials, definition.constructionMaterialsCost);
    state.setInventoryAmount(ResourceType.IndustrialMachines, definition.industrialMachinesCost);
    expect(state.buildFacility(FacilityType.Farm)).toBe(true);

    const snapshot = useGameStore.getState().createSnapshot();
    expect(isGameSnapshot(snapshot)).toBe(true);
    const staleTransactions = snapshot.finance.transactions.map(({ facilityAccounting: _facilityAccounting, ...transaction }) => transaction);

    expect(isGameSnapshot({ ...snapshot, finance: { ...snapshot.finance, transactions: staleTransactions } })).toBe(false);
    const obsoleteTransactions = snapshot.finance.transactions.map(({ occurrenceCount: _occurrenceCount, ...transaction }) => transaction);

    expect(isGameSnapshot({ ...snapshot, finance: { ...snapshot.finance, transactions: obsoleteTransactions } })).toBe(false);
  });

  it('pays a higher-quality inventory at its own quality-adjusted, slippage-aware price', () => {
    const state = useGameStore.getState();
    const snapshot = createStartingGameSnapshot(Date.now());
    snapshot.inventory.entries[ResourceType.Grain] = { quantity: 10, quality: 1.5, sourceCostPerUnit: 0 };
    state.restoreSnapshot(snapshot);
    const balanceBefore = useGameStore.getState().finance.getBalance();
    const market = useGameStore.getState().market;
    const initialUnitPrice = market.getLocalSalePrice(ResourceType.Grain, 1.5);
    const initialSupply = market.getLocalEntry(ResourceType.Grain).supply;
    const expectedUnitPrice = (initialUnitPrice + initialUnitPrice * initialSupply / (initialSupply + 10)) / 2;

    expect(state.sellMarketResource(ResourceType.Grain, 10)).toBe(true);
    expect(useGameStore.getState().finance.getBalance()).toBeCloseTo(balanceBefore + 10 * expectedUnitPrice);
  });

  it('sells all available inventory when the requested bulk amount is larger', () => {
    const state = useGameStore.getState();
    const snapshot = createStartingGameSnapshot(Date.now());
    snapshot.inventory.entries[ResourceType.Grain] = { quantity: 10, quality: 1, sourceCostPerUnit: 0 };
    state.restoreSnapshot(snapshot);

    expect(state.sellMarketResource(ResourceType.Grain, 1_000)).toBe(true);
    expect(useGameStore.getState().inventory.getAmount(ResourceType.Grain)).toBe(0);
  });

  it('allows autosell when its inventory-quality price meets the threshold', () => {
    const state = useGameStore.getState();
    const snapshot = createStartingGameSnapshot(Date.now());
    snapshot.inventory.entries[ResourceType.Grain] = { quantity: 100, quality: 2, sourceCostPerUnit: 0 };
    state.restoreSnapshot(snapshot);
    state.setMarketAutomation(ResourceType.Grain, {
      autoSellEnabled: true,
      autoSellMaxPerMinute: 60,
      autoSellMinUnitPrice: 1.5,
    });

    state.advanceGameTime(5_000);

    expect(useGameStore.getState().inventory.getAmount(ResourceType.Grain)).toBeLessThan(100);
  });

  it('does not autosell when slippage drops the executable quote below the threshold', () => {
    const state = useGameStore.getState();
    const snapshot = createStartingGameSnapshot(Date.now());
    snapshot.inventory.entries[ResourceType.Grain] = { quantity: 100, quality: 2, sourceCostPerUnit: 0 };
    state.restoreSnapshot(snapshot);
    const market = useGameStore.getState().market;
    const spotPrice = market.getLocalSalePrice(ResourceType.Grain, 2);
    const executionPrice = market.getLocalSellQuote(ResourceType.Grain, 5, 2).unitPrice;
    state.setMarketAutomation(ResourceType.Grain, {
      autoSellEnabled: true,
      autoSellMaxPerMinute: 60,
      autoSellMinUnitPrice: (spotPrice + executionPrice) / 2,
    });

    state.advanceGameTime(5_000);

    expect(useGameStore.getState().inventory.getAmount(ResourceType.Grain)).toBe(100);
  });
});

describe('local market network activation', () => {
  it('starts a persisted foreground market expansion when the research completes', () => {
    const state = useGameStore.getState();
    state.restoreSnapshot(createStartingGameSnapshot(0));
    state.setAdminBalance(1_000);

    expect(state.buildFacility(FacilityType.Farm)).toBe(true);
    expect(state.startResearch('local-market-network-1')).toBe(true);
    state.advanceGameTime(90_000);

    expect(useGameStore.getState().market.getLocalMarketNetworkActivations()).toMatchObject([
      { projectId: 'local-market-network-1', totalDepthIncrease: 0.2, appliedDepthIncrease: 0 },
    ]);

    state.advanceGameTime(60_000);
    const grainSupply = useGameStore.getState().market.getLocalEntry(ResourceType.Grain).supply;
    expect(grainSupply).toBeGreaterThan(1_049);
    expect(grainSupply).toBeLessThan(1_050);
  });
});

describe('sales order fulfilment', () => {
  it('recalculates company-assets prestige from the fulfilled order state', () => {
    const state = useGameStore.getState();
    state.restoreSnapshot(createStartingGameSnapshot(0));

    expect(state.createSalesOrderRequest(ResourceType.Gold, 1)).toBe(true);
    const order = useGameStore.getState().salesOrders.getOfferedOrders()[0];
    expect(order).toBeDefined();
    state.setInventoryAmount(ResourceType.Gold, order.lines[0].quantity);

    expect(state.fulfillSalesOrder(order.id)).toBe(true);

    const fulfilledState = useGameStore.getState();
    const assets = calculateAssets({
      finance: fulfilledState.finance,
      inventory: fulfilledState.inventory,
      market: fulfilledState.market,
      facilities: fulfilledState.facilities,
      research: fulfilledState.research,
    });
    const assetsEvent = fulfilledState.prestige.getEvents()
      .find((event) => event.sourceId === PRESTIGE_COMPANY_ASSETS_SOURCE_ID);

    expect(assetsEvent?.amountBase).toBe(calculateCompanyAssetsPrestige({
      assetBookValue: assets.totalAssets,
    }));
  });
});

describe('facility production cycles', () => {
  it('does not accept unresearched recipes in a facility cycle', () => {
    const state = useGameStore.getState();
    state.restoreSnapshot(createStartingGameSnapshot(0));
    const farm = FACILITIES[FacilityType.Farm];
    state.setAdminBalance(1_000_000);
    state.setInventoryAmount(ResourceType.ConstructionMaterials, farm.constructionMaterialsCost);
    state.setInventoryAmount(ResourceType.IndustrialMachines, farm.industrialMachinesCost);
    expect(state.buildFacility(FacilityType.Farm)).toBe(true);

    expect(state.setFacilityProductionCycle('farm-1', [RecipeName.GrowGrain])).toBe(false);
  });
});

describe('facility construction inputs', () => {
  it('creates the requested standard starting resources', () => {
    const snapshot = createStartingGameSnapshot(0);

    expect(snapshot.finance.balance).toBe(500);
    expect(snapshot.inventory.entries[ResourceType.ConstructionMaterials]?.quantity).toBe(10);
    expect(snapshot.inventory.entries[ResourceType.IndustrialMachines]?.quantity).toBe(3);
  });

  it('requires and consumes Industrial Machines alongside land and Construction Materials', () => {
    const state = useGameStore.getState();
    state.restoreSnapshot(createStartingGameSnapshot(0));
    const farm = FACILITIES[FacilityType.Farm];
    state.setInventoryAmount(ResourceType.IndustrialMachines, 0);

    expect(state.buildFacility(FacilityType.Farm)).toBe(false);

    state.setInventoryAmount(ResourceType.IndustrialMachines, farm.industrialMachinesCost);
    expect(state.buildFacility(FacilityType.Farm)).toBe(true);
    expect(useGameStore.getState().inventory.getAmount(ResourceType.ConstructionMaterials)).toBe(10 - farm.constructionMaterialsCost);
    expect(useGameStore.getState().inventory.getAmount(ResourceType.IndustrialMachines)).toBe(0);
    expect(useGameStore.getState().resourceFlow.getSummary(ResourceType.ConstructionMaterials, 0, null).facilitySpending).toBe(-farm.constructionMaterialsCost);
    expect(useGameStore.getState().resourceFlow.getSummary(ResourceType.IndustrialMachines, 0, null).facilitySpending).toBe(-farm.industrialMachinesCost);
  });

  it('requires and consumes Construction Materials and Industrial Machines for facility upgrades', () => {
    const state = useGameStore.getState();
    state.restoreSnapshot(createStartingGameSnapshot(0));
    const farm = FACILITIES[FacilityType.Farm];

    expect(state.buildFacility(FacilityType.Farm)).toBe(true);
    state.setAdminBalance(10_000);
    state.setInventoryAmount(ResourceType.ConstructionMaterials, 0);
    state.setInventoryAmount(ResourceType.IndustrialMachines, 0);
    state.setInventoryAmount(ResourceType.DisplayPanels, 10);
    state.setInventoryAmount(ResourceType.ElectricCircuits, 10);
    state.setInventoryAmount(ResourceType.Plastic, 10);
    state.setInventoryAmount(ResourceType.Furniture, 10);
    state.setInventoryAmount(ResourceType.Bricks, 10);
    state.setInventoryAmount(ResourceType.Cement, 10);
    state.setInventoryAmount(ResourceType.Steel, 10);
    state.setInventoryAmount(ResourceType.Timber, 10);
    state.setInventoryAmount(ResourceType.AdvancedComponents, 10);
    state.setInventoryAmount(ResourceType.Iron, 10);
    expect(state.upgradeFacility('farm-1', 'infrastructure')).toBe(true);
    expect(state.upgradeFacility('farm-1', 'machinery')).toBe(true);
    expect(state.upgradeFacility('farm-1', 'speed')).toBe(true);
    expect(useGameStore.getState().inventory.getAmount(ResourceType.DisplayPanels)).toBeLessThan(10);
    expect(useGameStore.getState().inventory.getAmount(ResourceType.ElectricCircuits)).toBeLessThan(10);
    expect(useGameStore.getState().inventory.getAmount(ResourceType.Plastic)).toBeLessThan(10);
  });

  it('automatically buys and consumes all three repair inputs', () => {
    const state = useGameStore.getState();
    state.restoreSnapshot(createStartingGameSnapshot(0));

    expect(state.buildFacility(FacilityType.Farm)).toBe(true);
    useGameStore.getState().facilities.get('farm-1')!.applyConditionLoss(0.5);
    state.setAdminBalance(10_000);
    state.setInventoryAmount(ResourceType.ConstructionMaterials, 0);
    state.setInventoryAmount(ResourceType.IndustrialMachines, 0);

    expect(state.repairFacility('farm-1')).toBe(true);
    expect(useGameStore.getState().facilities.get('farm-1')!.getView().pendingRepair).not.toBeNull();
    state.advanceGameTime(301_000);
    expect(useGameStore.getState().facilities.get('farm-1')!.getView().facilityCondition).toBeGreaterThan(0.99);
    expect(useGameStore.getState().facilities.get('farm-1')!.getView().pendingRepair).toBeNull();
    expect(useGameStore.getState().inventory.getAmount(ResourceType.ConstructionMaterials)).toBe(0);
    expect(useGameStore.getState().inventory.getAmount(ResourceType.IndustrialMachines)).toBe(0);
  });

  it('repairs only to the selected target condition', () => {
    const state = useGameStore.getState();
    state.restoreSnapshot(createStartingGameSnapshot(0));

    expect(state.buildFacility(FacilityType.Farm)).toBe(true);
    useGameStore.getState().facilities.get('farm-1')!.applyConditionLoss(0.5);
    state.setAdminBalance(10_000);

    expect(state.repairFacility('farm-1', 0.75)).toBe(true);
    expect(useGameStore.getState().facilities.get('farm-1')!.getView().pendingRepair).not.toBeNull();
    state.advanceGameTime(151_000);
    expect(useGameStore.getState().facilities.get('farm-1')!.getView().facilityCondition).toBeCloseTo(0.75, 2);
    expect(useGameStore.getState().facilities.get('farm-1')!.getView().pendingRepair).toBeNull();
    expect(useGameStore.getState().facilityMaintenance.getRepairedCondition()).toBeCloseTo(0.25);
  });

  it('gates auto-repair behind Repair Technician research and repairs eligible facilities during foreground time', () => {
    const state = useGameStore.getState();
    state.restoreSnapshot(createStartingGameSnapshot(0));
    state.setAdminBalance(10_000);

    expect(state.buildFacility(FacilityType.Farm)).toBe(true);
    const farm = useGameStore.getState().facilities.get('farm-1')!;
    farm.applyConditionLoss(0.5);
    state.setInventoryAmount(ResourceType.ConstructionMaterials, 0);
    state.setInventoryAmount(ResourceType.IndustrialMachines, 0);
    expect(state.setFacilityAutoRepair('farm-1', true, 0.7, 1)).toBe(false);

    const snapshot = state.createSnapshot();
    snapshot.research.completed.push({ projectId: 'repair-technician-1', completedAtGameTimeMs: 0 });
    state.restoreSnapshot(snapshot);
    expect(state.setFacilityAutoRepair('farm-1', true, 0.7, 1)).toBe(true);

    state.advanceGameTime(1_000);
    expect(useGameStore.getState().facilities.get('farm-1')!.getView().pendingRepair).not.toBeNull();
    state.advanceGameTime(301_000);

    expect(useGameStore.getState().facilities.get('farm-1')!.getView().facilityCondition).toBeGreaterThan(0.99);
    expect(useGameStore.getState().facilities.get('farm-1')!.getView().pendingRepair).toBeNull();
    expect(useGameStore.getState().facilityMaintenance.getRepairedCondition()).toBeGreaterThan(0.49);
    expect(useGameStore.getState().inventory.getAmount(ResourceType.ConstructionMaterials)).toBe(0);
    expect(useGameStore.getState().inventory.getAmount(ResourceType.IndustrialMachines)).toBe(0);
  });

  it('makes the first facility recipe research free and ten times faster', () => {
    const state = useGameStore.getState();
    state.restoreSnapshot(createStartingGameSnapshot(0));
    const projectId = getRecipeResearchProjectId(RecipeName.GrowGrain);
    const project = getResearchProject(projectId)!;

    expect(state.buildFacility(FacilityType.Farm)).toBe(true);
    expect(state.getResearchAvailability(projectId)).toMatchObject({
      cost: 0,
      durationMs: Math.ceil(project.durationMs / FIRST_FACILITY_RECIPE_RESEARCH_WORK_SPEED_MULTIPLIER),
      startable: true,
      usesFreeGrant: true,
    });

    expect(state.startResearch(projectId)).toBe(true);
    expect(useGameStore.getState().research.getActiveProject()?.durationMs).toBe(Math.ceil(project.durationMs / FIRST_FACILITY_RECIPE_RESEARCH_WORK_SPEED_MULTIPLIER));
  });
});
