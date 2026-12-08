# Industri Clicker Design

Durable player-facing direction only. Shared names are in [CONTEXT.md](CONTEXT.md); rules and formulas are in [gameflow.md](gameflow.md); relationships are in [VariableRelationshipMap.md](VariableRelationshipMap.md).

## Direction and Loop

Industri Clicker is a single-player, local-first industrial clicker for native Android. Portrait-phone play should make the next useful action clear, show readable feedback, and expose longer-term choices without desktop-density or bespoke artwork.

1. Choose an available action or production path.
2. Pay visible costs and receive visible progress.
3. Use the result to unlock, upgrade, sell, research, or expand.

## Durable Decisions

- **Native/local-first:** no account, cloud dependency, or online identity in the first release; multiple companies are independently saved on the device.
- **Deterministic economy:** production, markets, finance, customer orders, progression, and foreground time are explicit and reproducible. Exact balance belongs to code constants and [gameflow.md](gameflow.md).
- **Production:** facilities are numbered instances with ordered repeating recipe cycles, upgrades, condition wear, repairs, and local-market automation. Construction and upkeep consume the defined industrial inputs.
- **Land footprints:** a Farm or Forestry is built at a selected immutable 5, 10, 25, or 50 ha footprint, defaulting to 5 ha. Larger land facilities bundle the equivalent production batch into one upgradeable facility; their construction and operating basis scales with footprint.
- **Quality:** Q is visible to players, affects market sales, and constrains future production through input, research, facility, and lifetime-output limits. Exact ceilings belong to `game/quality/` and [gameflow.md](gameflow.md).
- **Markets and sales:** the local market is player-facing; regional/global pools are device-local. Customer orders are atomic bundles with deterministic local customers, company relationships, and research-controlled scale/targeting.
- **Opening protection:** customer acquisition limits unlucky waits and guarantees early opportunities; the opening economy cannot fall below Stable for the first 30 foreground minutes.
- **Finance and progression:** Finance reports company and facility economics, including output source cost, maintenance, and capital; research, achievements, prestige, and grants are progression systems, not hidden UI rules.
- **Onboarding:** the standard-start tutorial covers company orientation, first facility construction, recipe research, production, automation, economics, upgrades, and Inventory flow. It is replayable/dismissible and does not cover every later system.
- **Mobile UX:** use touch-sized controls, safe areas, accessible labels, readable contrast, non-color-only status, and explicit foreground/background behavior. Facilities use a compact sortable overview; opening one mounts its single detailed workspace rather than expanding every facility at once.

## Deferred Scope

| Topic | Decision |
|---|---|
| Offline catch-up | Needs an approved clock policy, cap, and resume feedback. |
| Cloud/accounts/sync | Deferred until a concrete server-owned need exists. |
| iOS/web release | Deferred; web remains a development preview. |
| Workforce and population | Staff, education, wages, population, and household consumption are not part of the current game. |
| Borrowing | Loans, lenders, and credit ratings are not part of the current game. |
| Monetization/additional progression | Needs a later product decision beyond the current research, achievement, prestige, and order foundation. |
| Save migration | Older incompatible saves may be discarded; no compatibility layer by default. |
