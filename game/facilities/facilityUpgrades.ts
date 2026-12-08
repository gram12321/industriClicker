import { calculateAsymmetricalScaler01, calculateDiminishingBonus, scaleExponential } from '../core/math/scaling';
import { FACILITY_CONDITION_DECAY_MAX_REDUCTION, FACILITY_CONDITION_DECAY_REDUCTION_RATE, FACILITY_INFRASTRUCTURE_CONSTRUCTION_MATERIAL_COST_RATE, FACILITY_INFRASTRUCTURE_INDUSTRIAL_MACHINE_COST_RATE, FACILITY_MACHINERY_CONSTRUCTION_MATERIAL_COST_RATE, FACILITY_MACHINERY_INDUSTRIAL_MACHINE_COST_RATE, FACILITY_MACHINERY_POINTS_PER_LEVEL, FACILITY_OUTPUT_BONUS_RATE, FACILITY_OUTPUT_MAXIMUM_BONUS, FACILITY_REPAIR_MATERIAL_COST_RATE, FACILITY_SPECIALIZATION_RESOURCE_COST_RATE, FACILITY_SPEED_BONUS_RATE, FACILITY_SPEED_MAXIMUM_BONUS, FACILITY_UPGRADE_COST_GROWTH, FACILITY_UPGRADE_RESOURCE_COST_RATE, type FacilityDefinition } from './facilityConstants';
import { ResourceType } from '@/game/resources';

export type FacilityUpgradeKind = 'infrastructure' | 'machinery' | 'speed' | 'output' | 'condition' | 'quality';

const ADDITIONAL_UPGRADE_RESOURCES: Record<FacilityUpgradeKind, readonly ResourceType[]> = {
  infrastructure: [ResourceType.Furniture, ResourceType.Bricks, ResourceType.Cement, ResourceType.Steel, ResourceType.Timber],
  machinery: [ResourceType.AdvancedComponents, ResourceType.Iron, ResourceType.Steel],
  speed: [ResourceType.DisplayPanels, ResourceType.ElectricCircuits, ResourceType.Plastic],
  output: [ResourceType.Coal, ResourceType.AdvancedComponents, ResourceType.Chemicals],
  condition: [ResourceType.ReinforcedConcrete, ResourceType.Steel],
  quality: [ResourceType.Gold, ResourceType.Minerals, ResourceType.AdvancedComponents, ResourceType.ElectricCircuits],
};

export function getFacilityUpgradePoints(machineryLevel: number): number {
  return Math.max(0, Math.floor(machineryLevel)) * FACILITY_MACHINERY_POINTS_PER_LEVEL;
}

/** Cost of the next level; level 0 is the first upgrade. */
export function getFacilityUpgradeCost(constructionCost: number, currentLevel: number, sizeMultiplier = 1): number {
  return Math.ceil(scaleExponential(constructionCost * Math.max(1, sizeMultiplier), currentLevel, FACILITY_UPGRADE_COST_GROWTH));
}

/** Construction Materials or Industrial Machines required for the next upgrade level. */
export function getFacilityUpgradeResourceCost(constructionResourceCost: number, currentLevel: number, sizeMultiplier = 1, resourceCostRate = FACILITY_UPGRADE_RESOURCE_COST_RATE): number {
  return scaleExponential(Math.max(0, constructionResourceCost) * resourceCostRate * Math.max(1, sizeMultiplier), currentLevel, FACILITY_UPGRADE_COST_GROWTH);
}

export function getFacilityUpgradeResourceRequirements(definition: FacilityDefinition, upgradeKind: FacilityUpgradeKind, currentLevel: number, sizeMultiplier = 1) {
  const primaryRate = upgradeKind === 'infrastructure' ? FACILITY_INFRASTRUCTURE_CONSTRUCTION_MATERIAL_COST_RATE : upgradeKind === 'machinery' ? FACILITY_MACHINERY_CONSTRUCTION_MATERIAL_COST_RATE : FACILITY_SPECIALIZATION_RESOURCE_COST_RATE;
  const machineRate = upgradeKind === 'infrastructure' ? FACILITY_INFRASTRUCTURE_INDUSTRIAL_MACHINE_COST_RATE : upgradeKind === 'machinery' ? FACILITY_MACHINERY_INDUSTRIAL_MACHINE_COST_RATE : FACILITY_SPECIALIZATION_RESOURCE_COST_RATE;
  const combinedConstructionBaseline = definition.constructionMaterialsCost + definition.industrialMachinesCost;
  return [
    { resourceType: ResourceType.ConstructionMaterials, requiredUnits: getFacilityUpgradeResourceCost(definition.constructionMaterialsCost, currentLevel, sizeMultiplier, primaryRate) },
    { resourceType: ResourceType.IndustrialMachines, requiredUnits: getFacilityUpgradeResourceCost(definition.industrialMachinesCost, currentLevel, sizeMultiplier, machineRate) },
    ...ADDITIONAL_UPGRADE_RESOURCES[upgradeKind].map((resourceType) => ({ resourceType, requiredUnits: getFacilityUpgradeResourceCost(combinedConstructionBaseline, currentLevel, sizeMultiplier, FACILITY_SPECIALIZATION_RESOURCE_COST_RATE) })),
  ];
}

/** Total paid cost for all completed levels in one facility upgrade track. */
export function getFacilityUpgradeInvestmentCost(constructionCost: number, completedLevels: number, sizeMultiplier = 1): number {
  return Array.from(
    { length: Math.max(0, Math.floor(completedLevels)) },
    (_, currentLevel) => getFacilityUpgradeCost(constructionCost, currentLevel, sizeMultiplier),
  ).reduce((total, cost) => total + cost, 0);
}

/** Total construction resources committed to all completed levels in one upgrade track. */
export function getFacilityUpgradeResourceInvestmentCost(constructionResourceCost: number, completedLevels: number, sizeMultiplier = 1): number {
  return Array.from(
    { length: Math.max(0, Math.floor(completedLevels)) },
    (_, currentLevel) => getFacilityUpgradeResourceCost(constructionResourceCost, currentLevel, sizeMultiplier),
  ).reduce((total, cost) => total + cost, 0);
}

export function getSpeedUpgradeWorkSpeedMultiplier(level: number): number {
  return 1 + calculateDiminishingBonus(level, FACILITY_SPEED_MAXIMUM_BONUS, FACILITY_SPEED_BONUS_RATE);
}

export function getOutputUpgradeMultiplier(level: number): number {
  return 1 + calculateDiminishingBonus(level, FACILITY_OUTPUT_MAXIMUM_BONUS, FACILITY_OUTPUT_BONUS_RATE);
}

/** Returns the remaining wear multiplier after condition-decay upgrades. */
export function getConditionDecayMultiplier(level: number): number {
  return 1 - calculateDiminishingBonus(level, FACILITY_CONDITION_DECAY_MAX_REDUCTION, FACILITY_CONDITION_DECAY_REDUCTION_RATE);
}

/** Converts the current condition into the work multiplier for the facility. */
export function getFacilityConditionEfficiency(facilityCondition: number): number {
  const condition = Number.isFinite(facilityCondition) ? Math.min(1, Math.max(0, facilityCondition)) : 0;
  // Inverting the wear curve makes each lost point of condition increasingly costly.
  return 1 - calculateAsymmetricalScaler01(1 - condition);
}

/** Repair cost for one construction input, proportional to the restored condition. */
export function getFacilityRepairCost(constructionInputCost: number, facilityCondition: number, targetCondition = 1): number {
  const current = Number.isFinite(facilityCondition) ? Math.min(1, Math.max(0, facilityCondition)) : 0;
  const target = Number.isFinite(targetCondition) ? Math.min(1, Math.max(current, targetCondition)) : 1;
  return Math.max(0, constructionInputCost) * (target - current) * FACILITY_REPAIR_MATERIAL_COST_RATE;
}
