import { getRecipe, type RecipeInputEffects, type RecipeName } from '@/game/recipes';
import type { ResourceType } from '@/game/resources';
import { calculateAsymmetricalScaler01 } from '@/game/core/math/scaling';
import { calculateUpgradeMaxQ } from '@/game/quality';
import { FACILITY_REPAIR_EFFICIENCY_MULTIPLIER, getFacilityDefaultSize, getFacilityDefinition, getFacilitySizeMultiplier, isValidFacilitySize } from './facilityConstants';
import { FacilityType } from './facilityTypes';
import { getConditionDecayMultiplier, getFacilityConditionEfficiency, getFacilityUpgradePoints, getOutputUpgradeMultiplier, getSpeedUpgradeWorkSpeedMultiplier } from './facilityUpgrades';

/** Plain data used by the game snapshot and Expo SQLite adapter. */
export type FacilitySnapshot = {
  id: string;
  facilityType: FacilityType;
  sizeHectares: number;
  activeRecipeName: RecipeName | null;
  productionCycle: RecipeName[];
  productionCycleIndex: number;
  isActive: boolean;
  recipeProgress: Partial<Record<RecipeName, number>>;
  recipeOutputProgress: Partial<Record<RecipeName, Partial<Record<ResourceType, number>>>>;
  recipeInputQ: number | null;
  recipeInputSourceCost: number | null;
  recipeInputEffects: Required<RecipeInputEffects> | null;
  optionalInputSettings: Partial<Record<RecipeName, ResourceType[]>>;
  qualityUpgradeLevel: number;
  infrastructureLevel: number;
  machineryLevel: number;
  speedUpgradeLevel: number;
  outputUpgradeLevel: number;
  conditionDecayUpgradeLevel: number;
  pendingRepair?: { targetCondition: number; startedAtGameTimeMs: number; completesAtGameTimeMs: number } | null;
  facilityCondition: number;
  autoRepairEnabled: boolean;
  autoRepairThreshold: number;
  autoRepairTarget: number;
};

/** Immutable facility state and derived values for game rules and UI rendering. */
export type FacilityView = {
  id: string;
  facilityType: FacilityType;
  sizeHectares: number;
  sizeMultiplier: number;
  displayName: string;
  activeRecipeName: RecipeName | null;
  productionCycle: readonly RecipeName[];
  productionCycleIndex: number;
  isActive: boolean;
  recipeProgress: Readonly<Partial<Record<RecipeName, number>>>;
  recipeOutputProgress: Readonly<Partial<Record<RecipeName, Partial<Record<ResourceType, number>>>>>;
  recipeInputQ: number | null;
  recipeInputSourceCost: number | null;
  recipeInputEffects: Required<RecipeInputEffects> | null;
  optionalInputSettings: Partial<Record<RecipeName, ResourceType[]>>;
  qualityUpgradeLevel: number;
  infrastructureLevel: number;
  machineryLevel: number;
  upgradePoints: number;
  spentUpgradePoints: number;
  availableUpgradePoints: number;
  upgradeMaxQ: number;
  speedUpgradeLevel: number;
  outputUpgradeLevel: number;
  conditionDecayUpgradeLevel: number;
  conditionDecayMultiplier: number;
  pendingRepair: { targetCondition: number; startedAtGameTimeMs: number; completesAtGameTimeMs: number } | null;
  facilityCondition: number;
  conditionEfficiency: number;
  facilityEfficiency: number;
  autoRepairEnabled: boolean;
  autoRepairThreshold: number;
  autoRepairTarget: number;
  speedUpgradeWorkSpeedMultiplier: number;
  outputMultiplier: number;
};

/** Player-owned state for one constructed facility. */
export class Facility {
  private sizeHectares: number;
  private activeRecipeName: RecipeName | null = null;
  private productionCycle: RecipeName[] = [];
  private productionCycleIndex = 0;
  private active = false;
  private recipeProgress: Partial<Record<RecipeName, number>> = {};
  private recipeOutputProgress: Partial<Record<RecipeName, Partial<Record<ResourceType, number>>>> = {};
  private recipeInputQ: number | null = null;
  private recipeInputSourceCost: number | null = null;
  private recipeInputEffects: Required<RecipeInputEffects> | null = null;
  private optionalInputSettings: Partial<Record<RecipeName, ResourceType[]>> = {};
  private qualityUpgradeLevel = 1;
  private infrastructureLevel = 0;
  private machineryLevel = 0;
  private speedUpgradeLevel = 0;
  private outputUpgradeLevel = 0;
  private conditionDecayUpgradeLevel = 0;
  private pendingRepair: { targetCondition: number; startedAtGameTimeMs: number; completesAtGameTimeMs: number } | null = null;
  private facilityCondition = 1;
  private autoRepairEnabled = false;
  private autoRepairThreshold = 0.7;
  private autoRepairTarget = 1;

  constructor(
    public readonly id: string,
    public readonly facilityType: FacilityType,
    sizeHectaresOrSnapshot: number | FacilitySnapshot = getFacilityDefaultSize(facilityType),
    snapshot?: FacilitySnapshot,
  ) {
    const suppliedSnapshot = typeof sizeHectaresOrSnapshot === 'object' ? sizeHectaresOrSnapshot : snapshot;
    const suppliedSize = typeof sizeHectaresOrSnapshot === 'number' ? sizeHectaresOrSnapshot : suppliedSnapshot?.sizeHectares;
    this.sizeHectares = isValidFacilitySize(facilityType, suppliedSize)
      ? suppliedSize
      : getFacilityDefaultSize(facilityType);
    if (suppliedSnapshot) {
      this.restore(suppliedSnapshot);
    }
  }

  getView(): FacilityView {
    const upgradePoints = getFacilityUpgradePoints(this.machineryLevel);
    const spentUpgradePoints = this.calculateSpentUpgradePoints();
    const facilityEfficiency = getFacilityConditionEfficiency(this.facilityCondition) * (this.pendingRepair ? FACILITY_REPAIR_EFFICIENCY_MULTIPLIER : 1);
    return {
      id: this.id,
      facilityType: this.facilityType,
      sizeHectares: this.sizeHectares,
      sizeMultiplier: getFacilitySizeMultiplier(this.facilityType, this.sizeHectares),
      displayName: `${getFacilityDefinition(this.facilityType).name} #${this.id.split('-').at(-1)}`,
      activeRecipeName: this.activeRecipeName,
      productionCycle: [...this.productionCycle],
      productionCycleIndex: this.productionCycleIndex,
      isActive: this.active,
      recipeProgress: { ...this.recipeProgress },
      recipeOutputProgress: Object.fromEntries(Object.entries(this.recipeOutputProgress).map(([recipeName, outputs]) => [recipeName, { ...outputs }])),
      recipeInputQ: this.recipeInputQ,
      recipeInputSourceCost: this.recipeInputSourceCost,
      recipeInputEffects: this.recipeInputEffects ? { ...this.recipeInputEffects } : null,
      optionalInputSettings: Object.fromEntries(Object.entries(this.optionalInputSettings).map(([recipeName, resources]) => [recipeName, [...(resources ?? [])]])),
      qualityUpgradeLevel: this.qualityUpgradeLevel,
      infrastructureLevel: this.infrastructureLevel,
      machineryLevel: this.machineryLevel,
      upgradePoints,
      spentUpgradePoints,
      availableUpgradePoints: Math.max(0, upgradePoints - spentUpgradePoints),
      upgradeMaxQ: calculateUpgradeMaxQ(this.qualityUpgradeLevel),
      speedUpgradeLevel: this.speedUpgradeLevel,
      outputUpgradeLevel: this.outputUpgradeLevel,
      conditionDecayUpgradeLevel: this.conditionDecayUpgradeLevel,
      conditionDecayMultiplier: getConditionDecayMultiplier(this.conditionDecayUpgradeLevel),
      pendingRepair: this.pendingRepair ? { ...this.pendingRepair } : null,
      facilityCondition: this.facilityCondition,
      conditionEfficiency: getFacilityConditionEfficiency(this.facilityCondition) * (this.pendingRepair ? FACILITY_REPAIR_EFFICIENCY_MULTIPLIER : 1),
      facilityEfficiency,
      autoRepairEnabled: this.autoRepairEnabled,
      autoRepairThreshold: this.autoRepairThreshold,
      autoRepairTarget: this.autoRepairTarget,
      speedUpgradeWorkSpeedMultiplier: getSpeedUpgradeWorkSpeedMultiplier(this.speedUpgradeLevel),
      outputMultiplier: getOutputUpgradeMultiplier(this.outputUpgradeLevel),
    };
  }

  private calculateSpentUpgradePoints(): number {
    return this.speedUpgradeLevel + this.outputUpgradeLevel + this.conditionDecayUpgradeLevel + Math.max(0, this.qualityUpgradeLevel - 1);
  }

  upgradeSpeed(): void {
    this.speedUpgradeLevel += 1;
  }

  upgradeInfrastructure(): void {
    this.infrastructureLevel += 1;
  }

  upgradeMachinery(): void {
    this.machineryLevel += 1;
  }

  upgradeOutput(): void {
    this.outputUpgradeLevel += 1;
  }

  upgradeConditionDecay(): void {
    this.conditionDecayUpgradeLevel += 1;
  }

  setActiveRecipe(recipeName: RecipeName | null): boolean {
    if (recipeName === null) {
      this.activeRecipeName = null;
      this.productionCycle = [];
      this.productionCycleIndex = 0;
      this.active = false;
      this.recipeInputQ = null;
      this.recipeInputSourceCost = null;
      this.recipeInputEffects = null;
      return true;
    }

    return this.setProductionCycle([recipeName]);
  }

  scheduleRepair(targetCondition: number, startedAtGameTimeMs: number, completesAtGameTimeMs: number): boolean {
    if (this.pendingRepair || !Number.isFinite(targetCondition) || targetCondition <= this.facilityCondition || targetCondition > 1 || !Number.isFinite(startedAtGameTimeMs) || !Number.isFinite(completesAtGameTimeMs) || completesAtGameTimeMs <= startedAtGameTimeMs) return false;
    this.pendingRepair = { targetCondition, startedAtGameTimeMs, completesAtGameTimeMs };
    return true;
  }

  processRepair(currentGameTimeMs: number): boolean {
    if (!this.pendingRepair || currentGameTimeMs < this.pendingRepair.completesAtGameTimeMs) return false;
    this.facilityCondition = Math.max(this.facilityCondition, this.pendingRepair.targetCondition);
    this.pendingRepair = null;
    return true;
  }

  setAutoRepair(enabled: boolean, threshold: number, target: number): boolean {
    if (typeof enabled !== 'boolean' || !Number.isFinite(threshold) || !Number.isFinite(target)) return false;
    const normalizedThreshold = Math.min(1, Math.max(0, threshold));
    const normalizedTarget = Math.min(1, Math.max(0, target));
    if (normalizedTarget <= normalizedThreshold) return false;
    this.autoRepairEnabled = enabled;
    this.autoRepairThreshold = normalizedThreshold;
    this.autoRepairTarget = normalizedTarget;
    return true;
  }

  upgradeQuality(): void {
    this.qualityUpgradeLevel += 1;
  }

  setProductionCycle(recipeNames: readonly RecipeName[]): boolean {
    if (recipeNames.length === 0) return this.setActiveRecipe(null);
    if (!recipeNames.every((recipeName) => getFacilityDefinition(this.facilityType).recipes.some((recipe) => recipe.name === recipeName))) return false;

    this.productionCycle = [...recipeNames];
    this.productionCycleIndex = 0;
    this.activeRecipeName = this.productionCycle[0] ?? null;
    this.active = this.activeRecipeName !== null;
    this.recipeInputQ = null;
    this.recipeInputSourceCost = null;
    this.recipeInputEffects = null;
    return true;
  }

  /** Internal production-state command that selects the next recipe in the configured cycle. */
  advanceProductionCycle(): boolean {
    if (!this.activeRecipeName || this.productionCycle.length === 0) return false;
    this.productionCycleIndex = (this.productionCycleIndex + 1) % this.productionCycle.length;
    this.activeRecipeName = this.productionCycle[this.productionCycleIndex] ?? null;
    return this.activeRecipeName !== null;
  }

  setProductionActive(active: boolean): boolean {
    if (!this.activeRecipeName) return false;
    this.active = active;
    return true;
  }

  /** Applies condition-scaled wear while keeping the player-owned value in its 0–1 range. */
  applyConditionLoss(loss: number): boolean {
    if (!Number.isFinite(loss) || loss <= 0 || this.facilityCondition === 0) {
      return false;
    }

    const scaledLoss = loss
      * calculateAsymmetricalScaler01(this.facilityCondition)
      * getConditionDecayMultiplier(this.conditionDecayUpgradeLevel);
    this.facilityCondition = Math.max(0, this.facilityCondition - scaledLoss);
    return true;
  }

  repairCondition(targetCondition = 1): boolean {
    const target = Number.isFinite(targetCondition) ? Math.min(1, Math.max(0, targetCondition)) : 1;
    if (target <= this.facilityCondition) return false;
    this.facilityCondition = target;
    return true;
  }

  /** Internal production-state command used by the facility production engine. */
  setRecipeProgress(recipeName: RecipeName, progress: number): boolean {
    const recipe = getFacilityDefinition(this.facilityType).recipes.find((candidate) => candidate.name === recipeName);
    if (!recipe || !Number.isFinite(progress) || progress < 0 || progress >= recipe.requiredWork * getFacilitySizeMultiplier(this.facilityType, this.sizeHectares)) {
      return false;
    }

    this.recipeProgress[recipeName] = progress;
    return true;
  }

  /** Internal production-state command for independently progressing recipe outputs. */
  setRecipeOutputProgress(recipeName: RecipeName, resourceType: ResourceType, progress: number): boolean {
    const recipe = getFacilityDefinition(this.facilityType).recipes.find((candidate) => candidate.name === recipeName);
    const output = recipe?.outputs.find((candidate) => candidate.resourceType === resourceType);
    const requiredWork = (output?.requiredWork ?? recipe?.requiredWork ?? 0) * getFacilitySizeMultiplier(this.facilityType, this.sizeHectares);
    if (!output || !Number.isFinite(progress) || progress < 0 || progress >= requiredWork) return false;
    this.recipeOutputProgress[recipeName] = { ...this.recipeOutputProgress[recipeName], [resourceType]: progress };
    return true;
  }

  /** Records the weighted quality of inputs consumed for the in-progress cycle. */
  setRecipeInputQ(inputQ: number | null): void {
    this.recipeInputQ = inputQ !== null && Number.isFinite(inputQ) && inputQ > 0 ? inputQ : null;
  }

  /** Records direct-material source cost paid for the in-progress cycle. */
  setRecipeInputSourceCost(sourceCost: number | null): void {
    this.recipeInputSourceCost = sourceCost !== null && Number.isFinite(sourceCost) && sourceCost >= 0
      ? sourceCost
      : null;
  }

  setRecipeInputEffects(effects: Required<RecipeInputEffects> | null): void {
    this.recipeInputEffects = effects ? { ...effects } : null;
  }

  getOptionalInputEnabled(recipeName: RecipeName, resourceType: ResourceType): boolean {
    const configured = this.optionalInputSettings[recipeName];
    return configured === undefined || configured.includes(resourceType);
  }

  getOptionalInputSettings(recipeName: RecipeName): ResourceType[] | undefined {
    const configured = this.optionalInputSettings[recipeName];
    return configured ? [...configured] : undefined;
  }

  setOptionalInputEnabled(recipeName: RecipeName, resourceType: ResourceType, enabled: boolean): boolean {
    const recipe = getFacilityDefinition(this.facilityType).recipes.find((candidate) => candidate.name === recipeName);
    if (!recipe) return false;
    const input = getRecipe(recipeName).inputs.find((candidate) => candidate.resourceType === resourceType && candidate.optional);
    if (!input) return false;
    const configured = new Set(this.optionalInputSettings[recipeName] ?? recipe.inputs.filter((candidate) => candidate.optional).map((candidate) => candidate.resourceType));
    if (enabled) {
      if (input.optionalGroup) {
        for (const candidate of recipe.inputs) {
          if (candidate.optional && candidate.optionalGroup === input.optionalGroup) configured.delete(candidate.resourceType);
        }
      }
      configured.add(resourceType);
    } else configured.delete(resourceType);
    this.optionalInputSettings[recipeName] = [...configured];
    return true;
  }

  toSnapshot(): FacilitySnapshot {
    return {
      id: this.id,
      facilityType: this.facilityType,
      sizeHectares: this.sizeHectares,
      activeRecipeName: this.activeRecipeName,
      productionCycle: [...this.productionCycle],
      productionCycleIndex: this.productionCycleIndex,
      isActive: this.active,
      recipeProgress: { ...this.recipeProgress },
      recipeOutputProgress: Object.fromEntries(Object.entries(this.recipeOutputProgress).map(([recipeName, outputs]) => [recipeName, { ...outputs }])),
      recipeInputQ: this.recipeInputQ,
      recipeInputSourceCost: this.recipeInputSourceCost,
      recipeInputEffects: this.recipeInputEffects ? { ...this.recipeInputEffects } : null,
      optionalInputSettings: Object.fromEntries(Object.entries(this.optionalInputSettings).map(([recipeName, resources]) => [recipeName, [...(resources ?? [])]])),
      qualityUpgradeLevel: this.qualityUpgradeLevel,
      infrastructureLevel: this.infrastructureLevel,
      machineryLevel: this.machineryLevel,
      speedUpgradeLevel: this.speedUpgradeLevel,
      outputUpgradeLevel: this.outputUpgradeLevel,
      conditionDecayUpgradeLevel: this.conditionDecayUpgradeLevel,
      pendingRepair: this.pendingRepair ? { ...this.pendingRepair } : null,
      facilityCondition: this.facilityCondition,
      autoRepairEnabled: this.autoRepairEnabled,
      autoRepairThreshold: this.autoRepairThreshold,
      autoRepairTarget: this.autoRepairTarget,
    };
  }

  static fromSnapshot(snapshot: FacilitySnapshot): Facility {
    return new Facility(snapshot.id, snapshot.facilityType, snapshot.sizeHectares, snapshot);
  }

  private restore(snapshot: FacilitySnapshot): void {
    if (snapshot.facilityType !== this.facilityType) {
      return;
    }

    this.setProductionCycle(snapshot.productionCycle);
    this.productionCycleIndex = snapshot.productionCycleIndex;
    this.activeRecipeName = this.productionCycle[this.productionCycleIndex] ?? null;
    this.active = snapshot.isActive;

    this.recipeProgress = {};
    this.recipeOutputProgress = {};
    const recipeInputQ = snapshot.recipeInputQ;
    this.recipeInputQ = typeof recipeInputQ === 'number' && Number.isFinite(recipeInputQ) && recipeInputQ > 0
      ? recipeInputQ
      : null;
    const recipeInputSourceCost = snapshot.recipeInputSourceCost;
    this.recipeInputSourceCost = typeof recipeInputSourceCost === 'number' && Number.isFinite(recipeInputSourceCost) && recipeInputSourceCost >= 0
      ? recipeInputSourceCost
      : null;
    const recipeInputEffects = snapshot.recipeInputEffects;
    this.recipeInputEffects = recipeInputEffects && Number.isFinite(recipeInputEffects.qualityBoost) && recipeInputEffects.qualityBoost >= 0 && Number.isFinite(recipeInputEffects.outputMultiplier) && recipeInputEffects.outputMultiplier >= 0 && Number.isFinite(recipeInputEffects.inputMultiplier) && recipeInputEffects.inputMultiplier > 0 && recipeInputEffects.inputMultiplier <= 1
      ? { ...recipeInputEffects }
      : null;
    this.optionalInputSettings = {};
    for (const [recipeName, resources] of Object.entries(snapshot.optionalInputSettings)) {
      if (Array.isArray(resources)) this.optionalInputSettings[recipeName as RecipeName] = [...resources];
    }
    this.qualityUpgradeLevel = isValidUpgradeLevel(snapshot.qualityUpgradeLevel) ? Math.max(1, snapshot.qualityUpgradeLevel) : 1;
    this.infrastructureLevel = isValidUpgradeLevel(snapshot.infrastructureLevel) ? snapshot.infrastructureLevel : 0;
    this.machineryLevel = isValidUpgradeLevel(snapshot.machineryLevel) ? snapshot.machineryLevel : 0;
    this.speedUpgradeLevel = isValidUpgradeLevel(snapshot.speedUpgradeLevel) ? snapshot.speedUpgradeLevel : 0;
    this.outputUpgradeLevel = isValidUpgradeLevel(snapshot.outputUpgradeLevel) ? snapshot.outputUpgradeLevel : 0;
    this.conditionDecayUpgradeLevel = isValidUpgradeLevel(snapshot.conditionDecayUpgradeLevel) ? snapshot.conditionDecayUpgradeLevel : 0;
    this.facilityCondition = isValidFacilityCondition(snapshot.facilityCondition)
      ? snapshot.facilityCondition
      : 1;
    this.pendingRepair = snapshot.pendingRepair && Number.isFinite(snapshot.pendingRepair.targetCondition) && snapshot.pendingRepair.targetCondition > this.facilityCondition && snapshot.pendingRepair.targetCondition <= 1 && Number.isFinite(snapshot.pendingRepair.startedAtGameTimeMs) && Number.isFinite(snapshot.pendingRepair.completesAtGameTimeMs) && snapshot.pendingRepair.completesAtGameTimeMs > snapshot.pendingRepair.startedAtGameTimeMs ? { ...snapshot.pendingRepair } : null;
    this.autoRepairEnabled = snapshot.autoRepairEnabled;
    this.autoRepairThreshold = snapshot.autoRepairThreshold;
    this.autoRepairTarget = snapshot.autoRepairTarget;

    for (const recipe of getFacilityDefinition(this.facilityType).recipes) {
      const progress = snapshot.recipeProgress[recipe.name];

      if (Number.isFinite(progress) && progress !== undefined && progress >= 0 && progress < recipe.requiredWork * getFacilitySizeMultiplier(this.facilityType, this.sizeHectares)) {
        this.recipeProgress[recipe.name] = progress;
      }

      const savedOutputProgress = snapshot.recipeOutputProgress[recipe.name];
      if (!savedOutputProgress) continue;
      for (const output of recipe.outputs) {
        const outputProgress = savedOutputProgress[output.resourceType];
        const requiredWork = (output.requiredWork ?? recipe.requiredWork) * getFacilitySizeMultiplier(this.facilityType, this.sizeHectares);
        if (Number.isFinite(outputProgress) && outputProgress !== undefined && outputProgress >= 0 && outputProgress < requiredWork) {
          this.recipeOutputProgress[recipe.name] = { ...this.recipeOutputProgress[recipe.name], [output.resourceType]: outputProgress };
        }
      }
    }
  }
}

function isValidUpgradeLevel(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function isValidFacilityCondition(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1;
}
