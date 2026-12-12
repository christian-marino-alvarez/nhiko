# SidePanel Capability (`@nhiko/capability-side-panel`)

- **Kind**: Capability (`Capability<SidePanelBody>`)
- **ID**: `side-panel` (Base) / `engine-side-panel` (Engine) / `offscreen-side-panel` (Offscreen) / `pages-side-panel-view` (Pages DOM view)
- **Package**: `@nhiko/capability-side-panel`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/helpers.mts`, `src/scoring.mts`, `src/drawer-script.mts`, `src/renderer.mts`, `src/base.mts`, `src/engine/index.mts`, `src/pages/index.mts`
- **Scopes**: Engine (`./engine`), Pages (`./pages`), Shared (`./constants`, `./types`, `./schema`, `./helpers`, `./scoring`, `./renderer`)
- **Native Chrome Side Panel Entry**: `app/sidepanel/index.mts` → `dist/app/sidepanel/index.html` (`manifest.side_panel.default_path`, `permissions: ['sidePanel']`)
- **AIM**: Render and manage the user's saved real-estate properties in a **hybrid side panel** (an auto-opening right-hand docked Shadow DOM drawer injected on active `http(s)://` tabs for zero-gesture voice triggers, synchronized with an optional native Chrome Side Panel opened from Document PiP's **★ Pisos** button). Computes deterministic (`< 1 ms`, 0-LLM) 0–100% requirement-match scores, automatic 1–5 ★ star ratings, per-criterion chips (`price`, `zone`, `rooms`, `bathrooms`, `area`, `mustHave`, `dealBreakers`), URL-derived portal metadata (`portal`, `portalHomeUrl` via `new URL(url)` without hardcoded portal lists), bookmark badges (`bookmarkId`), and normalized `noteItems[]` against `nhiko:user-data:requirements`, while supporting interactive manual 1–5 ★ overrides (with reset-to-auto `↺`), property removal, header/card CTA jumps to the full-tab Workspace (`workspace.open` over `Communication`), and automatic opening whenever `save_user_data` completes on `collection === 'properties'` (`@onStorageChanged('user-data.result')`) or when the user asks/confirms via voice (`open_saved_properties` / `close_saved_properties`).

## Tool Ownership (`DEFAULT_SIDE_PANEL_TOOLS` / `SIDE_PANEL_TOOL_NAMES`)
Sole owner of the 3 side-panel & workspace WebMCP tools invoked via `Communication` by `OffscreenBrainUca` (`side-panel.call` → `side-panel.result` / `side-panel.error`):
1. `open_saved_properties`: Open or refresh the docked saved properties side panel sorted by rating and requirement match (`highlightPropertyId?`, `reason?`).
2. `close_saved_properties`: Close the docked saved properties side panel (`reason?`).
3. `open_workspace`: Open or focus Nhiko's full-tab Workspace app at a specific section (`tab?: 'properties' | 'appointments' | 'history' | 'personal-data' | 'sensitive-data'`, `propertyId?`, `reason?`), emitting `workspace.open` (`SIDE_PANEL_WORKSPACE_OPEN_EVENT`) via `pendingWorkspaceOpen` strictly above `pendingStorePublish`.

## Signal Contract (`SignalType`)
### Inputs:
- `side-panel.open`: `{ callId?, tabId?, windowId?, highlightPropertyId?, language?, reason?, openNative? }`
- `side-panel.close`: `{ callId?, tabId?, reason? }`
- `side-panel.sync`: `{ callId?, tabId?, highlightPropertyId?, language?, openIfSaved? }`
- `side-panel.rate`: `{ callId?, propertyId, rating: 1..5 | null }`
- `side-panel.remove`: `{ callId?, propertyId }`
- `side-panel.open-workspace`: `{ callId?, tab?: 'properties' | 'appointments' | 'history' | 'personal-data' | 'sensitive-data', propertyId?, language?, reason? }`
- `side-panel.view.render` (`PagesSidePanelView` `./pages`): `{ items, requirements?, highlightedPropertyId?, language? }`
- `communication.changed`: `side-panel.call` (supports both public LLM tools and internal `rate_saved_property` / `remove_saved_property` calls from Chrome Side Panel UCA without exposing them in `side-panel.tools`), `user-data.result` (auto-opens on canonical `save_user_data` for `collection === 'properties'` with `id` unless already open/in-flight for the same `propertyId`, and syncs on `save_user_data` / `delete_user_data` for `properties` when open), `user-data.snapshot` (dispatches `side-panel.sync` when open outside the post-open cooldown)

### Outputs:
- `side-panel.opened`, `side-panel.closed`, `side-panel.synced`, `side-panel.rated`, `side-panel.removed`, `side-panel.result`, `side-panel.error`
- `side-panel.view.action` (`PagesSidePanelView` `./pages`): `{ action: 'rate' | 'remove' | 'open-workspace', propertyId?, rating?: 1..5 | null, tab? }`
- `communication.set` (`side-panel.result`, `side-panel.error`, `side-panel.tools` published on `EngineSidePanel.onInnervated()` via `buildSidePanelToolsCatalog()`, and `workspace.open` (`SIDE_PANEL_WORKSPACE_OPEN_EVENT`) published via `pendingWorkspaceOpen` from `side-panel.open-workspace` / `open_workspace` or docked drawer `open-workspace` actions without direct `chrome.tabs` page creation)

## Shared Source of Truth (`chrome.storage.local`)
- Reads/updates canonical `nhiko:user-data:properties` (owned by `@nhiko/uca-user-data`, with read-only migration fallback from legacy `nhiko:user-data:properties:index` + `nhiko:user-data:properties:detail:<id>`), reads `nhiko:user-data:requirements`, and persists UI state in `nhiko:side-panel:state`.

## Invariants
- Zero mutable class fields (`WeakMap` exclusively for `chrome.tabs`/`chrome.runtime.onMessage` listener teardown and synchronous `Communication`/auto-open deduplication in `EngineSidePanel`), zero synthetic `*EventId` counters (`@onDispositionPresent` on semantic `pending*` slots with sibling slot clearing), `Single Return`, `1 Handler = 1 Pulso` (`NO_MIX_UPDATE_AND_PULSE`), `constants.mts` 100% free of functions (`CONSTANTS_NO_LOGIC`), `CODE_IN_ENGLISH`, single click-listener binding per ShadowRoot in `drawer-script.mts`, and user-facing labels/number locales localized via `SIDE_PANEL_LABELS_BY_LANGUAGE` (`es`, `en`, `fr`, `de`, `ja`).
- **Auto-Open & Cross-Source Deduplication (`sidePanelDedupe`)**: Tracks `lastOpenedPropertyId`, `lastOpenedAt`, and `lastOpenDispatchedAt` per `EngineSidePanel` instance. `onUserDataResult` suppresses `side-panel.open` when the panel is already open with the same `highlightedPropertyId` (or within `SIDE_PANEL_OPEN_DEDUPE_MS` of an open for that property), converts overlapping saves during another in-flight open into `side-panel.sync`, and still allows opening after `executeClose` or for a genuinely different newly saved property. `onSidePanelCall` converts `open_saved_properties` calls arriving while already open (on the same/unspecified target) or within `SIDE_PANEL_OPEN_DEDUPE_MS` of an open dispatch into `side-panel.sync` with `openIfSaved: true` so `side-panel.result` still completes for `callId` without emitting duplicate `side-panel.open` signals; `executeClose` clears open-target tracking.
