# Navigation UCA (`@nhiko/uca-navigation`)

- **Kind**: UCA (`Uca<EngineNavigationBody>` / `Uca<OffscreenNavigationBody>`)
- **ID**: `engine-navigation` (Service Worker) / `offscreen-navigation` (Offscreen)
- **Package**: `@nhiko/uca-navigation`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/helpers.mts`, `src/engine/index.mts`, `src/engine/offscreen.mts`
- **Scopes**: Engine / Offscreen (`./engine`, `./engine/offscreen`, `./constants`, `./schema`, `./types`)
- **Catalogs**:
  - `EngineNavigationUca` (Service Worker, 0 LLM): `Communication`, `EngineTabs` (`@nhiko/capability-tabs/engine`), `EngineWindows` (`@nhiko/capability-windows/engine`)
  - `OffscreenNavigationUca` (Offscreen, 0 LLM): `Communication`, `OffscreenStorage` (`@nhiko/capability-storage/engine/offscreen`)
- **AIM**: Deterministic **0-LLM** browser navigation executor and `NavigationSession` manager innervated by `OffscreenBrainUca` (in Offscreen) and `AppUca` (in Engine). Executes explicit navigation tool calls (`navigation.execute({ requestId?, language?, tool, args?, visitContext? })`), maintains ONLY active Chrome tab/window references (`currentTabId` strictly from `tab.id`, `currentWindowId` strictly from `tab.windowId` on tabs or `win.id` on windows — zero cached tab/window arrays, plus `previousTabId`/`previousUrl` tracking and stale-window retry on `tabs.create` without `windowId`), attaches `resolvePreviousHistoryUrl(session)` (normalizing sub-view suffixes `/foto/\d+`, `/plano/\d+`, `/mapa`, `#...` via `normalizeNavigationHistoryUrl` so `back` from a floor-plan/photo viewer returns directly to the parent promotion/listing instead of bouncing on the same unit) as `fallbackUrl` on `back` so `EngineNavigationUca` transparently recovers from `chrome.tabs.goBack` `"Cannot find a next page in history."` errors (fresh tabs, `target="_blank"`, or SPA `replaceState`) via `tabs.update(fallbackUrl)` → `tabs.create(fallbackUrl)` → focusing `previousTabId` (`immediateComplete: true`), resolves `currentTabId === null` on `back` via `tabs.query({ active: true })`, clears `lastReportedUrl`/`lastReportedTitle` on `back`/`forward`/`reload`/`navigate`/`search`/`open_tab` (comparing exact fragmentless URLs on `navigate` so sub-view exits like `/foto/1/` → parent listing execute normally instead of skipping, focusing `currentTabId` + its hosting Chrome window when already on the exact URL, supporting `open_tab` with optional `url` (opening a clean new tab and completing immediately with `{ blankTab: true, immediateComplete: true }` when omitted), and falling back to `currentTabId` + window focus on `focus_tab`) so SPA `popstate` `tabs.onUpdated` always emits `page-changed`, persists canonical contextual visit history `{ url, title, query, context, interpretation?: { facts, actions[], updatedAt } }` (`nhiko:navigation:session`, via `appendOrUpdateNavigationVisit`, `recordNavigationHistoryInterpretation`, and `findNavigationHistoryInterpretation`, deduplicated in `formatCompactNavigationSessionForPrompt`) and Assistant sync flag (`nhiko:navigation:sync`) directly through reactive `@nhiko/capability-storage` signals (`storage.get` / `storage.set` with FIFO queue serialization), and observes live assisted and manual browser navigation via `EngineTabs` / `EngineWindows` (ignoring `chrome-extension://`, `chrome://`, and PiP windows, resetting pre-Explore `currentTabId`/`history` on `pip-opened` via `reset_explore_context` to anchor `currentWindowId` to the normal Chrome window hosting Nhiko's Explore page so Turn-1 `search` always opens a fresh tab via `tabs.create` without overwriting pre-existing tabs, and never hijacking inactive background tabs in `handleWindowGot`).

## Canonical Tools (`DEFAULT_NAVIGATION_TOOLS`)
1. **Live Inspection (`chrome.tabs` / `chrome.windows` / `NavigationSession`)**: `get_tabs`, `get_active_tab`, `get_windows`, `get_current_window`, `get_navigation_history`, `capture_screen` (captures visible tab JPEG via `EngineTabs.CAPTURE_VISIBLE` on the anchored normal Chrome window with stale-window `tabs.query` retry and `1200 ms` `auto` throttle, skipping `chrome.storage.local` writes)
2. **Navigation & Tab/Window Actions**: `search`, `navigate`, `open_tab`, `close_tab`, `focus_tab`, `back`, `forward`, `reload`, `duplicate_tab`, `group_tabs`, `open_window`, `focus_window`, `close_window`
3. **Dynamic Catalog Publication (`navigation.tools`)**: On `EngineNavigationUca.onReady()`, publishes `{ domain: 'navigation', executor: 'navigation', resource: 'page', tools }` via `communication.set` (`buildNavigationToolsCatalog()`) with per-tool `scopes` and `priority` (`NAVIGATION_TOOL_METADATA`) for dynamic consumption by `OffscreenBrainUca`.

## Signal Contract (`SignalType`)
### Inputs (`OffscreenNavigationUca`):
- `navigation.execute`: `{ requestId?, language?, tool, args?, visitContext? }`
- `navigation.cancel`: `{ reason? }`
- `navigation.set-sync`: `{ pendingAssistantInference, reason? }`
- `navigation.get-session`: `{ requestId? }`
- `navigation.record-interpretation`: `{ url, facts, actions[], updatedAt? }`
- Plus child reactions (`storage.got`, `storage.set-completed`, `storage.error`, `communication.changed`)

### Outputs (`OffscreenNavigationUca`):
- `navigation.completed`, `navigation.page-changed`, `navigation.session-updated`, `navigation.sync-updated`, `navigation.cancelled`, `navigation.failed`

## Invariants
- Zero LLM dependencies, `syncCatalog`-safe empty `disposition.aim.body: {}` in `OffscreenNavigationUca`, zero class fields (`UCA_NO_INSTANCE_FIELDS`), zero `async`/`await`, `Single Return`, `1 Handler = 1 Pulso`, zero functions in `constants.mts` (`CONSTANTS_NO_LOGIC`), `types.mts` via `z.infer`, and 100% English source code (`CODE_IN_ENGLISH`).
