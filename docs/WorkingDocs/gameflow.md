# Industri Clicker Gameflow

Authority for mechanics, formulas, tick order, state ownership, and save lifecycle. Names are in [CONTEXT.md](CONTEXT.md); variable/dependency details are in [VariableRelationshipMap.md](VariableRelationshipMap.md).

## System Flow and Ownership

```text
Player/system event -> typed command -> pure rules -> Zustand state -> derived UI
Foreground elapsed time -> advanceGameTime -> one-second timed rules -> SQLite save boundary
```

| Concern | Owner | Durable form |
|---|---|---|
| Catalogues and balance | Typed `*Constants.ts` modules | Code only |
| Active gameplay | Zustand domain objects | Current `GameSnapshot` |
| Profile/company/session/tutorial metadata | Company/tutorial SQLite adapters | Dedicated local tables |
| Foreground observation anchor and UI data | Runtime helpers/selectors | None |
| Cloud state | None | None |

## Production and Facilities

- A recipe consumes required inputs at cycle start or stalls without banking work. Optional inputs are configured per facility and recipe; a checked optional input is autobought with the production cycle and consumed only when its full amount is available. Optional inputs sharing an alternative group are mutually exclusive, so at most one is consumed per cycle. Its deterministic effects are captured at cycle start with input quality and source cost, then retained through partial progress and save/load. Optional effects currently support a post-ceiling quality boost, an output multiplier, and a multiplier (`0 < m <= 1`) on other required inputs. Recipe outputs may also apply a positive quality multiplier after the normal ceiling and additive bonuses, allowing sub-Q1 outputs such as synthetic Leather.
- A no-input recipe may set required work on each output. Those outputs receive the facility's effective work concurrently, retain their own persisted progress, and complete with their own output-quality, maintenance allocation, flow, and Finance entry; ordinary recipes still complete all outputs together.
- Production-maintenance allocation is `productionConditionLoss × repairMaterialCostRate × (landCost + constructionMaterialsCost × localConstructionMaterialsPrice + industrialMachinesCost × localIndustrialMachinesPrice)`, where production loss uses recipe wear, the asymmetrical condition scaler, condition-decay upgrades.
- Completion applies output multipliers, records categorized input/output flow and lifetime output, and creates a zero-cash Finance performance entry at current local price. Contribution margin excludes maintenance and capital; operating profit subtracts output source cost; actual repair settlements remain visible as maintenance; investment-adjusted result also subtracts period construction/upgrades.
- Each facility is an independent numbered instance with a paused/resumable, ordered, repeating cycle of researched recipes. Missing inputs stall at cycle boundaries. Exact recipes and dependencies are in [VariableRelationshipMap.md](VariableRelationshipMap.md).
- Construction consumes land euros, Construction Materials, and Industrial Machines. Construction-input requirements are measured in Q1-equivalent units: a quantity of quality Q contributes `quantity × Q` units, so Q2 input supplies twice the construction credit of Q1. This applies generically to every resource used as a construction, upgrade, or repair input; required resource types remain separate. Farms and Forestry facilities are built at an immutable 5, 10, 25, or 50 ha footprint; 5 ha is the baseline and larger footprints scale construction, upgrade, repair, recipe inputs/outputs, and required work. The scaled work capacity includes the facility's baseline work contribution, preserving the production rate of the equivalent number of baseline land facilities. Missing construction/upgrade/repair inputs may be bought from the local market only when the full cash requirement is affordable.
- Chemical Plant consumer products are Household Cleaning Products, Paint & Home Coatings, and Garden Supplies. Paint & Home Coatings is also consumed by the Construction Factory when producing Construction Materials.
- Display Panels are an intermediate-only Electronics Factory output. Electronics Factory Personal Electronics consumes 0.5 panels per unit, while Assembly Plant Household Appliances consumes 0.1 panels per unit and also requires Advanced Components; this keeps display demand concentrated in Personal Electronics while leaving panels reusable for future display-based products.
- Upgrade cost is `ceil(baseUpgradeCost × 1.5^currentLevel)` euros plus each construction input at `baseRequirement × 0.2 × 1.5^currentLevel`; fractional resource costs are valid.
- Speed work multiplier: `1 + 0.8 × (1 - e^(-0.22 × speedLevel))`. Output multiplier: `1 + 1.5 × (1 - e^(-0.18 × outputLevel))`.
- Condition starts at 1. Passive loss is `1/1,200` per facility-minute. Each completed recipe loses `(requiredWork/1,200 + 0.05/1,200) × recipeWearMultiplier`; both losses use the asymmetrical condition scaler.
- Condition upgrades reduce wear by `1 - 0.75 ? (1 - e^(-0.18 ? conditionUpgradeLevel))`. Facility efficiency is condition efficiency.
- Repair to a selected higher target costs each construction input `constructionCost × 0.45 × (target - current)`; cash uses land cost. Auto-repair uses the same costs, Finance maintenance entry, statistics, and flow, but only during foreground steps and within the Repair Technician facility limit.
- Effective work is `baseWork ? footprintMultiplier ? conditionEfficiency ? speedMultiplier ? recipeResearchMultiplier`. Scaled land facilities receive scaled work capacity; recipe condition loss remains per scaled batch because the repair basis already scales with footprint.

### Economy Evidence

Run `npm run economy:report` for report-only recipe windows and connected-chain diagnostics. Read [handoffs/economy-balance.md](handoffs/economy-balance.md) before changing balance; the report is not runtime state and does not model every player system.

## Market


- Price is `benchmarkSupply / max(supply, 1) × marketQuality`. Catalogue entries also own logistics/value-density multipliers; local supply/benchmark begin at 1/100, 1/20, or 1/10 of regional values by price tier, while regional initial supply is the diffusion rate base.
- Adjacent pools diffuse every five foreground seconds from the higher `fillRatio = supply / benchmarkSupply` to the lower. Raw request is `rateBaseSupply / divisor × saturationGap × (1 + saturationGap)^curvature × logisticsMultiplier × valueDensityMultiplier × localRegionalResearchMultiplier`, where `saturationGap = max(lowerFillRatio / higherFillRatio, higherFillRatio / lowerFillRatio) - 1`; elapsed-time, benchmark-capacity equilibrium, and source-supply caps apply. Diffusion ignores quality; quality continues to affect local trade prices and mixes into receiving stock. Diffusion research changes only local↔regional raw rate and uses the configured 1.15×–4.00× tiers.
- Local Market Network tiers create persisted, concurrent foreground activations. Each tier adds `0.05 × original local supply` and matching benchmark capacity per foreground minute until its own increment is exhausted; activations stack and do not replace diffusion.
- Inventory and market additions mix quality and source cost by quantity. Market purchases use executed price; facility output uses captured input cost plus production-maintenance allocation. Selling uses inventory Q as a price multiplier and mixes Q into local stock; customer fulfilment adds goods to global stock.
- Each resource has a saved five-second-default autotrade interval. Autobuy respects access, cash, supply, inventory targets, and price caps; autosell respects rate, minimum keep, and minimum price. Resource Flow records market, order, construction/upgrade/repair spending, rewards, and production changes.

## Finance, Sales, and Progression

- Finance stores a balance, signed typed transactions, nested details, logical timestamps, and the economy phase. Automatic market trades and facility-production performance are coalesced into exact-total ledger entries per source/facility-or-resource/minute bucket. Reports use foreground windows of 1 minute, 15 minutes, 1 hour, 10 hours, 24 hours, or all time.
- Assets are derived: cash + inventory at current local prices + facilities at historical capital × `max(0.1, condition)` + completed research at configured cost. Replacement value and market revaluation are informational; repairs remain maintenance.
- Prestige is derived from a permanent balance event and foreground-time-decaying fulfilled-sales events. Achievements evaluate post-command state and create idempotent `achievement:<id>` prestige events.
- Customer acquisition's baseline rate per minute is `1 × prestige discovery × open-order penalty × inventory readiness × economy frequency`. While an offerable resource and an open slot exist, the persisted offer balance accumulates baseline expected offers and decreases by one per generated offer. The random rate is baseline multiplied by `0.5^(-balance)` when balance is negative, or `2 - 0.5^balance` otherwise. Baseline progress since the last offer forces an offer at 1.5 intervals. The first three offers have cumulative eligible-time deadlines at 200, 400, and 600 seconds. During continuous Crash or Recession, each ten-minute eligible period guarantees at least one offer; a natural offer satisfies that period. All acquisition progress pauses while ineligible. The UI shows baseline interval progress toward the cap and the adjusted random rate.
- The economy starts Stable and checks transitions every ten company-relative foreground minutes. Before 30 minutes a transition from Stable to Recession is denied; the normal transition rules apply at and after 30 minutes.
- An order is a locked atomic bundle. Quantity is `roundUp(lineTargetValue × globalSupplyVolumeMultiplier / bidUnitPrice, standardLot)`. Its target is scaled by `1 + 3 × prestige/(prestige + 250)` and `1 + 0.2 × relationship`, bounded by `max(€100, companyAssets × OrderScopeFraction)`, and adjusted by bounded global pressure (shortage ≤1.12×; oversupply ≤1.30×). Customer type/domain restrict resources; research controls capacity, targeting, bid, bundle maturity, and relationship effects. Fulfilment is all-or-nothing; orders may request currently unheld resources.
- Research starts only when all gates pass and charges its full cost. Active projects run independently up to capacity; cancellation refunds the recorded cost. Completion applies one effect once. Recipe unlock/work-speed research uses three times its base duration; the first-facility grant can make the first recipe free and ten times faster.
- Quality research is unlimited per resource. Level `n` costs `€100 × 1.12^(n - 1)` and takes `30 seconds × 1.08^(n - 1)`. Base output Q is `min(InputMaxQ, ResearchMaxQ, UpgradeMaxQ, ProductionMaxQ)`; recipe-specific bonuses are then added. Bake Premium Cake produces Cake and adds Q1 (the player-facing +100% quality bonus). Research/facility levels use `Q(progress) = min(99.999999, 1 + 98.999999 × (1 - e^(-ln(99/98) × progress^1.1)))`, and lifetime output uses `progress = (lifetimeOutput/100)^0.5`. The base ceiling never reaches 100.

## Foreground Time

1. `TimeManager` measures active wall time from `lastObservedAtMs`.
2. `advanceGameTime` splits it into one-second steps and advances logical time/pipeline.
3. Each step applies passive facility wear, market-network activation, autotrade, production, auto-repair, sales acquisition/expiry/relationships, market diffusion, and active research.
4. Production completion updates flow, Finance performance, lifetime output, and achievement checks in post-command order.
5. Completed foreground minutes process economy transitions; customer offers are attempted per step.
6. Fast-forward first processes real foreground time, then simulates 60 seconds through the same path.
7. Background processes the final active interval and saves; resume resets the observation anchor. Inactive time awards no work, offers, research, or prestige decay.

Offline catch-up is deferred.

## Save Lifecycle

| Event | Behavior |
|---|---|
| Normal change | Batch the current company snapshot for up to five seconds; ordinary saves serialize current state without advancing foreground simulation, and only one save may run at a time. |
| Checkpoint/background | Process final foreground time, then flush one snapshot. |
| Launch | Restore device session and valid active-company snapshot; apply no catch-up. |
| Switch/logout | Flush outgoing company; logout clears selected session only. |
| Invalid snapshot | Start that company fresh; preserve other company saves. |
| Delete company | Delete company, save, tutorial rows, and return to selection. |
| Clear local data | Delete all local profiles, companies, saves, tutorials, and session; retain empty schema. |

Snapshot version 3 deliberately invalidates earlier company gameplay saves. No save compatibility layer exists; incompatible snapshots start that company fresh.
