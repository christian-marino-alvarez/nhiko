# Navigation UCA (`@nhiko/uca-navigation`)

- **Kind**: UCA (`EngineNavigationUca` / `OffscreenNavigationUca`, Deterministic 0-LLM Executor / UCA-como-Capability)
- **ID**: `engine-navigation` (Service Worker) / `offscreen-navigation` (Offscreen)
- **Package**: `@nhiko/uca-navigation`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/engine/index.mts`, `src/engine/offscreen.mts`
- **Scopes**: Engine / Offscreen (`./engine`, `./engine/offscreen`, `./constants`, `./schema`, `./types`)
- **Catalogs**:
  - `EngineNavigationUca`: `Communication`, `EngineTabs`, `EngineWindows`
  - `OffscreenNavigationUca`: `Communication`, `OffscreenStorage`
- **AIM**: Deterministic **0-LLM** browser navigation (both **tabs** and **windows**), internal active-tab viewport capture (`capture_visible` via `EngineTabs` `tabs.capture-visible`), and `NavigationSession` persistence (`currentWindowId`, `currentTabId`, `currentUrl`, `currentTitle`, `openTabs[]`, `history[]`) over `Storage`. Zero search-engine heuristics, zero LLM interpretations, and zero `helpers.mts`.

## Self-Description Contract (`uca-core` Native)
- **Intra-domain**: `DispositionSignal.GET` -> `DispositionSignal.PROVIDE` exposes `purpose` and typed `disposition.inputs` ports directly (`15` browser ports in `EngineNavigationUca` for `navigation.{navigate,search,go-back,go-forward,reload,open-tab,close-tab,focus-tab,get-tabs,get-active-tab,open-window,close-window,focus-window,get-windows,get-current-window}`, and `3` session ports in `OffscreenNavigationUca` for `navigation.{get-session,set-session,delete-session}`).
- **Cross-domain (`navigation.tools`)**: On `ready = true` (`@onDispositionEqual('ready', true)`), `EngineNavigationUca` projects its 15 `disposition.inputs` Zod schemas directly via `z.toJSONSchema(...)` into `{ id, aim, domain, executor, resource, tools[] }` (including declarative `dedupeInPlan` flag) and publishes over `Communication` with zero manual schema maps.

## Canonical Primitives (`NAVIGATION_TOOL_NAMES` — 19 Pure Tools)
1. **Navigation (`5`)**: `navigate` (solo reutiliza `currentTabId` si `isNavigableHttpUrl(currentUrl)` o si se pasó `tabId` explícito; en otro caso abre `NEW_TAB`), `search` (`chrome.search.query` via default browser search engine; automatically reuses `currentTabId` when an `http(s)` tab is active unless `NEW_TAB` or explicit `tabId` is requested, and forces `NEW_TAB` whenever `targetTabId === null` so `CURRENT_TAB` never navigates an extension/Document-PiP host tab), `go_back`, `go_forward`, `reload`
2. **Tabs (`6`)**: `open_tab`, `close_tab`, `focus_tab` (activates tab + focuses hosting window), `get_tabs`, `get_active_tab`, `capture_visible` (internal primitive omitted from LLM-facing `navigation.tools`; delegates to `EngineTabs` `tabs.capture-visible` -> `tabs.captured-visible` returning resized JPEG `imageDataUrl`)
3. **Windows (`5`)**: `open_window`, `close_window`, `focus_window`, `get_windows`, `get_current_window`
4. **Session (`3`)**: `get_session`, `set_session`, `delete_session`

## Signal Contract (`SignalType` — Offscreen)
- **Inputs**: `navigation.{execute,cancel,get-session,set-session,delete-session,sync-browser-state}` (`sync-browser-state` en `EngineNavigationUca` para unificar arranque / `install` / `update`), `storage.{got,set-completed,error}`, `communication.changed` (`navigation.result` and `navigation.event` including `session-sync` con `openTabs[]`)
- **Outputs**: `navigation.completed`, `navigation.page-changed`, `navigation.session-updated`, `navigation.cancelled`, `navigation.failed`, `storage.{get,set}`, `communication.{get,set}` (`navigation.call`, `navigation.event`)

## Invariants
- **0-LLM SSRF / local-host & startup reconciliation**: `navigate` and `open_tab` enforce `isSafePublicHttpUrl`, rejecting `localhost`, `127.*`, `::1`, `0.0.0.0`, `10.*`, `192.168.*`, `169.254.*`, `172.16-31.*`, `fc/fd/fe80:*`, and `.local`/`.localhost` hosts. Both `EngineNavigationUca.onReady()` (`trigger: 'startup'`) and `navigation.sync-browser-state` (`trigger: 'install' | 'update' | 'manual'`) enter the same reactive `windows.get-all` flow to publish live navigable `openTabs[]` (capped at `NAVIGATION_MAX_OPEN_TABS = 20`, focused window / active tab first) into `NavigationSession`, while `OffscreenNavigationUca` reconciles `openTabs[]` across `session-sync`, `page-changed`, `focus-changed`, `tab-removed`, `window-removed`, and `get_tabs` results without polluting live pointers on cold `storage.got`.
- Semantic native `uca-core` decorators (`@onDispositionPresent`, `@onDispositionEqual`, `@onStorageChanged`) with **0** synthetic `*EventId` counters, `syncCatalog`-safe empty `disposition.aim.body: {}`, `1 Handler = 1 Pulso` (`NO_MIX_UPDATE_AND_PULSE`), `Single Return`, `MAX_BRANCH_DEPTH <= 1`, zero class fields (`UCA_NO_INSTANCE_FIELDS`), zero `async`/`await`/`timers`, and 100% static `constants.mts` (`CONSTANTS_NO_LOGIC`), `schema.mts` (`SCHEMA_NO_LOGIC`), and `types.mts` (`TYPES_NO_LOGIC`).
