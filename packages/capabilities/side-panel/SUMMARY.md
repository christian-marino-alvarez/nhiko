# SidePanel Capability (`@nhiko/capability-side-panel`)

- **Kind**: Capability (`Capability<SidePanelBody>`)
- **ID**: `side-panel` (Base) / `engine-side-panel` (Engine) / `offscreen-side-panel` (Offscreen) / `pages-side-panel` (Pages)
- **Package**: `@nhiko/capability-side-panel`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/helpers.mts`, `src/scoring.mts`, `src/drawer-script.mts`, `src/renderer.mts`, `src/base.mts`, `src/engine/index.mts`, `src/engine/offscreen.mts`, `src/pages/index.mts`
- **Scopes**: Engine / Offscreen / Pages (`./engine`, `./engine/offscreen`, `./pages`, `./constants`, `./types`, `./schema`, `./scoring`, `./renderer`)
- **Native Chrome Side Panel Entry**: `app/sidepanel/index.mts` → `dist/app/sidepanel/index.html` (`manifest.side_panel.default_path`, `permissions: ['sidePanel']`)
- **AIM**: Render and manage the user's saved real-estate properties in a **hybrid side panel** (an auto-opening right-hand docked Shadow DOM drawer injected on active `http(s)://` tabs for zero-gesture voice triggers, synchronized with an optional native Chrome Side Panel opened from Document PiP's **★ Pisos** button). Computes deterministic (`< 1 ms`, 0-LLM) 0–100% requirement-match scores, automatic 1–5 ★ star ratings, and per-criterion chips (`price`, `zone`, `rooms`, `bathrooms`, `area`, `mustHave`, `dealBreakers`) against `nhiko:user-data:requirements`, while supporting interactive manual 1–5 ★ star overrides (with reset-to-auto `↺`), property removal, and automatic opening whenever `save_property` completes (`@onStorageChanged('user-data.result')`) or when the user asks/confirms via voice (`open_saved_properties` / `close_saved_properties`).

## Tool Ownership (`DEFAULT_SIDE_PANEL_TOOLS` / `SIDE_PANEL_TOOL_NAMES`)
Sole owner of the 2 saved-properties panel WebMCP tools invoked via `Communication` by `OffscreenBrainUca` (`side-panel.call` → `side-panel.result` / `side-panel.error`):
1. `open_saved_properties`: Open or refresh the docked saved properties side panel sorted by rating and requirement match (`highlightPropertyId?`, `statusFilter?`, `minRating?`).
2. `close_saved_properties`: Close the docked saved properties side panel.

## Signal Contract (`SignalType`)
### Inputs:
- `side-panel.open`: `{ callId?, tabId?, windowId?, language?, highlightPropertyId?, openNative?, reason? }`
- `side-panel.close`: `{ callId?, tabId?, reason? }`
- `side-panel.sync`: `{ callId?, tabId?, language?, highlightPropertyId?, openIfSaved? }`
- `side-panel.rate`: `{ propertyId, rating: 1..5 | null }`
- `side-panel.remove`: `{ propertyId }`
- `communication.changed`: `side-panel.call`, `user-data.result` (auto-opens on `operation === 'save_property'` unless already open/in-flight for the same `propertyId`), `user-data.snapshot` (dispatches `side-panel.sync` when open outside the post-open cooldown)

### Outputs:
- `side-panel.opened`, `side-panel.closed`, `side-panel.synced`, `side-panel.rated`, `side-panel.removed`, `side-panel.result`, `side-panel.error`
- `communication.set` (`side-panel.result`, `side-panel.error`, `side-panel.tools` published on `EngineSidePanel.onInnervated()` via `buildSidePanelToolsCatalog()`)

## Shared Source of Truth (`chrome.storage.local`)
- Reads/updates `nhiko:user-data:properties:index` and `nhiko:user-data:properties:detail:<id>` (owned by `@nhiko/uca-user-data`), reads `nhiko:user-data:requirements`, and persists UI state in `nhiko:side-panel:state`.

## Invariants
- Zero mutable class fields (`WeakMap` exclusively for `chrome.tabs`/`chrome.runtime.onMessage` listener teardown and synchronous `Communication`/auto-open deduplication in `EngineSidePanel`), `Single Return`, `1 Handler = 1 Pulso` (`NO_MIX_UPDATE_AND_PULSE`), `constants.mts` 100% free of functions (`CONSTANTS_NO_LOGIC`), `CODE_IN_ENGLISH`, and user-facing labels localized via `SIDE_PANEL_LABELS_BY_LANGUAGE` (`es`, `en`, `fr`, `de`, `ja`).
- **Auto-Open & Cross-Source Deduplication (`sidePanelDedupe`)**: Tracks `lastOpenedPropertyId`, `lastOpenedAt`, and `lastOpenDispatchedAt` per `EngineSidePanel` instance. `onUserDataResult` suppresses `side-panel.open` when the panel is already open with the same `highlightedPropertyId` (or within `SIDE_PANEL_OPEN_DEDUPE_MS` of an open for that property), converts overlapping saves during another in-flight open into `side-panel.sync`, and still allows opening after `executeClose` or for a genuinely different newly saved property. `onSidePanelCall` converts `open_saved_properties` calls arriving while already open (on the same/unspecified target) or within `SIDE_PANEL_OPEN_DEDUPE_MS` of an open dispatch into `side-panel.sync` with `openIfSaved: true` so `side-panel.result` still completes for `callId` without emitting duplicate `side-panel.open` signals; `executeClose` clears open-target tracking.
