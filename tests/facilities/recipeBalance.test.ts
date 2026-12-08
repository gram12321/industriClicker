import { describe, expect, it } from 'vitest';
import { getRecipe, RecipeName } from '@/game/recipes';
import { Facility } from '@/game/facilities/facility';
import { calculateFacilityEffectiveWork, getFacilityRecipeOutputRequiredWork } from '@/game/facilities/facilityProduction';
import { FacilityType } from '@/game/facilities/facilityTypes';
import { ResourceType } from '@/game/resources';

type RecipeTimingCase = {
  facilityType: FacilityType;
  recipeName: RecipeName;
};

const RECIPE_TIMING_CASES: readonly RecipeTimingCase[] = [
  { facilityType: FacilityType.Farm, recipeName: RecipeName.GrowGrain },
  { facilityType: FacilityType.Farm, recipeName: RecipeName.GrowSugar },
  { facilityType: FacilityType.Farm, recipeName: RecipeName.GrowFruit },
  { facilityType: FacilityType.AnimalFarm, recipeName: RecipeName.RaiseCattle },
  { facilityType: FacilityType.AnimalFarm, recipeName: RecipeName.RaiseSheep },
  { facilityType: FacilityType.AnimalFarm, recipeName: RecipeName.RaiseChicken },
  { facilityType: FacilityType.Bakery, recipeName: RecipeName.BakeBread },
  { facilityType: FacilityType.Bakery, recipeName: RecipeName.BakeCake },
  { facilityType: FacilityType.Bakery, recipeName: RecipeName.BakePremiumCake },
  { facilityType: FacilityType.Bakery, recipeName: RecipeName.BakeMeatPie },
  { facilityType: FacilityType.SmallUtilityWorks, recipeName: RecipeName.ProduceWater },
  { facilityType: FacilityType.SmallUtilityWorks, recipeName: RecipeName.ProduceElectricity },
  { facilityType: FacilityType.Mine, recipeName: RecipeName.MineCoal },
  { facilityType: FacilityType.Mine, recipeName: RecipeName.MineIron },
  { facilityType: FacilityType.Mine, recipeName: RecipeName.MineCopper },
  { facilityType: FacilityType.Mine, recipeName: RecipeName.MineGold },
  { facilityType: FacilityType.Quarry, recipeName: RecipeName.QuarrySand },
  { facilityType: FacilityType.Quarry, recipeName: RecipeName.QuarryClay },
  { facilityType: FacilityType.Quarry, recipeName: RecipeName.QuarryStone },
  { facilityType: FacilityType.Quarry, recipeName: RecipeName.QuarryMinerals },
  { facilityType: FacilityType.IndustrialProcessingFactory, recipeName: RecipeName.ProduceSteel },
  { facilityType: FacilityType.IndustrialProcessingFactory, recipeName: RecipeName.ProduceElectricCircuits },
  { facilityType: FacilityType.ChemicalPlant, recipeName: RecipeName.ProduceChemicals },
  { facilityType: FacilityType.ChemicalPlant, recipeName: RecipeName.SynthesizeFertilizer },
  { facilityType: FacilityType.ChemicalPlant, recipeName: RecipeName.ProducePlastic },
  { facilityType: FacilityType.ElectronicsFactory, recipeName: RecipeName.ProduceSilicon },
  { facilityType: FacilityType.ElectronicsFactory, recipeName: RecipeName.ProduceAdvancedComponents },
  { facilityType: FacilityType.AssemblyPlant, recipeName: RecipeName.AssembleIndustrialMachines },
  { facilityType: FacilityType.ConstructionFactory, recipeName: RecipeName.ProduceBricks },
  { facilityType: FacilityType.ConstructionFactory, recipeName: RecipeName.ProduceCement },
  { facilityType: FacilityType.ConstructionFactory, recipeName: RecipeName.ProduceReinforcedConcrete },
  { facilityType: FacilityType.ConstructionFactory, recipeName: RecipeName.ProduceConstructionMaterials },
  { facilityType: FacilityType.WaterWell, recipeName: RecipeName.ManualPumping },
  { facilityType: FacilityType.WaterWell, recipeName: RecipeName.ElectricPumping },
  { facilityType: FacilityType.CoalPowerPlant, recipeName: RecipeName.CoalPower },
  { facilityType: FacilityType.SolarPlant, recipeName: RecipeName.SolarPower },
];

function getBaselineWorkPerMinute(facilityType: FacilityType): number {
  const facility = new Facility('test-1', facilityType);
  facility.setAssignedWorkers(facility.getView().requiredWorkers);
  return calculateFacilityEffectiveWork(facility.getView(), 1);
}

describe('recipe balance', () => {
  it.each(RECIPE_TIMING_CASES)('$recipeName has a finite baseline completion time', ({ facilityType, recipeName }) => {
    const seconds = getRecipe(recipeName).requiredWork / getBaselineWorkPerMinute(facilityType) * 60;

    expect(Number.isFinite(seconds)).toBe(true);
    expect(seconds).toBeGreaterThan(0);
  });

  it('gives Forest Management independent meat and timber timings', () => {
    const facility = new Facility('forestry-1', FacilityType.Forestry);
    facility.setAssignedWorkers(facility.getView().requiredWorkers);
    const recipe = getRecipe(RecipeName.ForestManagement);
    const workPerMinute = calculateFacilityEffectiveWork(facility.getView(), 1);
    const meat = recipe.outputs.find((output) => output.resourceType === ResourceType.Meat)!;
    const timber = recipe.outputs.find((output) => output.resourceType === ResourceType.Timber)!;

    const meatSeconds = getFacilityRecipeOutputRequiredWork(recipe, meat) / workPerMinute * 60;
    const timberSeconds = getFacilityRecipeOutputRequiredWork(recipe, timber) / workPerMinute * 60;

    expect(timberSeconds).toBeGreaterThan(meatSeconds);
  });
});
