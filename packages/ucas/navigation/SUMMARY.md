# Navigation UCA (`@nhiko/uca-navigation`)

- **Kind**: UCA (`Uca<EngineNavigationBody>` / `Uca<OffscreenNavigationBody>`)
- **ID**: `engine-navigation` (Service Worker) / `offscreen-navigation` (Offscreen)
- **Package**: `@nhiko/uca-navigation`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/engine/index.mts`, `src/engine/offscreen.mts`
- **Scopes**: Engine / Offscreen (`./engine`, `./engine/offscreen`, `./constants`, `./schema`, `./types`)
- **Catalogs**:
  - `EngineNavigationUca` (Service Worker, 0 LLM): `Communication`, `EngineTabs` (`@nhiko/capability-tabs/engine`), `EngineWindows` (`@nhiko/capability-windows/engine`)
  - `OffscreenNavigationUca` (Offscreen): `Communication`, `OffscreenLlmUca` (`policy: 'remote-only'`, `intent: 'tooling'`, `useFreshClone: true`, Firebase AI Gemini Flash `fastModel` + `thinkingLevel: 'MINIMAL'` + native `FunctionCallingMode.ANY` tools), `OffscreenStorage` (`@nhiko/capability-storage/engine/offscreen`)
- **AIM**: Reactively orchestrate browser navigation via both discrete events (`navigation.request` / `navigation.cancel`) and post-stream per-turn evaluation (`@onStorageChanged('dispatcher.user-turn')`, symmetric to `OffscreenDispatcherUca`, consuming structured `aim` without duplicating `aim` inside `context` and strictly selecting `none` whenever `assistantSpeech` asks a clarifying or confirmation question instead of launching a search/navigation now, plus duplicate active-search suppression when a search tab is already loading/active and plain `userMessage` extraction for clean `pendingVisitContext`), maintaining ONLY active Chrome tab/window references (`currentTabId` strictly from `tab.id`, `currentWindowId` strictly from `tab.windowId` on tabs or `win.id` on windows — zero cached tab/window arrays, plus stale-window retry on `tabs.create` without `windowId`), persisting contextual visit history `{ url, title, query, context }` (`nhiko:navigation:session`) and Assistant sync flag (`nhiko:navigation:sync`) directly through reactive `@nhiko/capability-storage` signals (`storage.get` / `storage.set` with FIFO queue serialization), and observing live assisted and manual browser navigation via `EngineTabs` / `EngineWindows` (ignoring `chrome-extension://`, `chrome://`, and PiP windows).

## Canonical Tools (`DEFAULT_NAVIGATION_TOOLS`)
1. **Live Inspection (`chrome.tabs` / `chrome.windows` / `NavigationSession`)**: `get_tabs`, `get_active_tab`, `get_windows`, `get_current_window`, `get_navigation_history`
2. **Navigation & Tab/Window Actions**: `search`, `navigate`, `open_tab`, `close_tab`, `focus_tab`, `back`, `forward`, `reload`, `duplicate_tab`, `group_tabs`, `open_window`, `focus_window`, `close_window`

## Signal Contract (`SignalType`)
### Inputs (`OffscreenNavigationUca`):
- `navigation.request`: `{ requestId?, language?, aim }`
- `navigation.cancel`: `{ reason? }`
- `navigation.set-sync`: `{ pendingAssistantInference, reason? }`
- `navigation.get-session`: `{ requestId? }`
- Plus child reactions (`storage.got`, `storage.set-completed`, `storage.error`, `llm.*`, `communication.changed`)

### Outputs (`OffscreenNavigationUca`):
- `navigation.completed`, `navigation.page-changed`, `navigation.session-updated`, `navigation.sync-updated`, `navigation.cancelled`, `navigation.failed`

## Invariants
- Zero class fields (`UCA_NO_INSTANCE_FIELDS`), zero `async`/`await`, `Single Return`, `1 Handler = 1 Pulso`, zero functions in `constants.mts` (`CONSTANTS_NO_LOGIC`), 4-block zero-duplication Zod `SystemPrompt` without `ENUMS` (`NAVIGATION_RULES` `{ purpose, intention, aim, limits }`, `SESSION_STATE` `{ id, aim, currentTabId, currentWindowId, history }`, `TOOLS` catalog, and `RESPONSE_SCHEMA` `{ sessionState: Partial<SESSION_STATE>, actions: [{ tool, args }] }` enforcing explicit assigned `aim` and sequential multi-action execution via `pendingActions` queue across page loads), pure UCA turn prompt strictly `{ purpose, context, aim }` (immutable `NAVIGATION_PURPOSE` and prefix-stable `SESSION_STATE` with append-only `history` placed ahead of dynamic per-turn `aim` without duplicating `aim` into `context`, maximizing Gemini implicit prompt caching with zero real-estate/workflow leakage), `types.mts` via `z.infer`, and 100% English source code (`CODE_IN_ENGLISH`).
