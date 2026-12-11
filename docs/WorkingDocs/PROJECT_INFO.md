# Project Information

Verified repository facts. Documentation ownership is defined in the root [readme.md](../../readme.md); product choices are in [design.md](design.md), mechanics in [gameflow.md](gameflow.md), and relationships in [VariableRelationshipMap.md](VariableRelationshipMap.md).

## Status

- Stage: pre-alpha foundation.
- Product: single-player, mobile-first native Android game.
- Implemented domains: local profile/company saves, tutorial onboarding, facilities and production (including selectable land footprints, independently progressing no-input recipe outputs, and production-maintenance allocation), inventory/markets/quality, Finance, customer orders, research, achievements, prestige, grants, repairs, and IndustriPedia.
- Interface source: the shell groups navigation into HQ, Production, Trade, and More; task-specific workspaces replace the prior six-tab dashboard. HQ shows an operating briefing and links to the game workspaces. The visual system uses paper surfaces, navy ink, and rust accents.
- Production: a virtualized sortable facility dispatch board opens a facility command view and focused production, condition, upgrade, and finance tasks. Research has portfolio, active queue, field, and project screens.
- Trade: Inventory provides a searchable resource directory and individual trade, market, flow, and automation workspaces. Sales has an order inbox, order detail, acquisition analysis, and quick research. Finance has an overview plus income statement, asset register, and cash-flow ledger.
- Reference and onboarding: More opens the searchable IndustriPedia index and other profile/device pages. Sales can deep-link to customer and customer-type references. Tutorial-specific direct navigation and measurement anchors remain in the UI source; runtime and device verification must be reported separately.
- Deferred: offline catch-up, cloud/accounts, iOS/web release, and workforce, population, and lending systems.

## Code Size

Measured 2026-08-23 from the working tree:

- Application (`app/`, `game/`, `ui/`, root helpers): 15,805 non-empty TypeScript lines in 124 files.
- Tests (`tests/`): 3,093 lines in 22 files.
- Total: 18,898 lines in 146 files; excludes docs, skills, lockfiles, and generated output.

## Stack and Shape

- Expo SDK 54, React Native, TypeScript, Expo Router, React Native Paper, Zustand, Expo SQLite, and Vitest.
- No cloud backend. Public barrels: `game/core/index.ts`, `game/index.ts`, `ui/index.ts`.

```text
app/                  Expo Router entry and providers
ui/dashboard/shell/   Game shell, task navigation, and presentation-only navigation history
ui/dashboard/         Game workspaces, components, dialogs, and presentation helpers
game/                 Rules, catalogues, state, time, and persistence
tests/                Domain and economy checks
tools/                Economy-report wrapper
.github/workflows/    Manual Android APK workflow
docs/WorkingDocs/     Canonical working documentation
theme.ts              Shared Paper theme/tokens
```

## Routes and Commands

- `/`: local player/company selection, then HQ, Production (Facilities and Research), Trade (Inventory, Orders, and Finance), and More. More opens Profile, Settings, Achievements, IndustriPedia, the Leaderboard placeholder, and development-only Admin; it also exposes logout. Tutorial progress limits the visible direct destinations until onboarding is complete.
- The shell owns transient screen and navigation history and passes commands and selected game state into views. Game state remains in Zustand and durable local snapshots in the existing SQLite adapters; workspace selections are presentation state, not a new save format.
- `npm run start`: Expo Go server. `npm run android`: optional emulator. `npm run web`: browser layout aid.
- `npm run typecheck`: TypeScript check. `npm test`: Vitest suite. `npm run economy:report`: generate economy evidence.

## Android Distribution

- `eas.json` `preview` creates a directly installable APK; the provisional application ID is `com.industriclicker.facilities`.
- `npx eas-cli@latest build --platform android --profile preview` runs the build. `.github/workflows/android-apk.yml` runs a manual local build with `EXPO_TOKEN` and uploads the APK.
