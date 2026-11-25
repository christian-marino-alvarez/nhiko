# Navigation UCA (`@nhiko/uca-navigation`)

- **Kind**: UCA (`Uca<EngineNavigationBody>` / `Uca<OffscreenNavigationBody>`)
- **ID**: `engine-navigation` (Service Worker) / `offscreen-navigation` (Offscreen)
- **Package**: `@nhiko/uca-navigation`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/engine/index.mts`, `src/engine/offscreen.mts`
- **Scopes**: Engine / Offscreen (`./engine`, `./engine/offscreen`, `./constants`, `./schema`, `./types`)
- **Catalogs**:
  - `EngineNavigationUca` (Service Worker, 0 LLM): `Communication`, `EngineTabs` (`@nhiko/capability-tabs/engine`), `EngineWindows` (`@nhiko/capability-windows/engine`)
  - `OffscreenNavigationUca` (Offscreen): `Communication`, `OffscreenLlmUca` (`policy: 'remote-only'`, `intent: 'tooling'`, `useFreshClone: true`, Firebase AI Gemini Flash `fastModel` + `thinkingLevel: 'MINIMAL'` + native `FunctionCallingMode.ANY` tools), `OffscreenNavigationSessionUca` (`@nhiko/uca-navigation-session/engine/offscreen`)
- **AIM**: Reactively orchestrate browser navigation via discrete events (`navigation.request` / `navigation.cancel`) from `OffscreenAssistantUca`, maintaining ONLY active Chrome tab/window references (`currentTabId`, `currentWindowId` — zero cached tab/window arrays), delegating contextual visit history `{ url, title, query, context }` (`nhiko:navigation:session`) and Assistant sync flag (`nhiko:navigation:sync`) persistence to `@nhiko/uca-navigation-session` (which persists via `@nhiko/capability-storage`), and observing live assisted and manual browser navigation via `EngineTabs` / `EngineWindows` (ignoring `chrome-extension://`, `chrome://`, and PiP windows).

## Canonical Tools (`DEFAULT_NAVIGATION_TOOLS`)
1. **Live Inspection (`chrome.tabs` / `chrome.windows` / `NavigationSession`)**: `get_tabs`, `get_active_tab`, `get_windows`, `get_current_window`, `get_navigation_history`
2. **Navigation & Tab/Window Actions**: `search`, `navigate`, `open_tab`, `close_tab`, `focus_tab`, `back`, `forward`, `reload`, `duplicate_tab`, `group_tabs`, `open_window`, `focus_window`, `close_window`

## Signal Contract (`SignalType`)
### Inputs (`OffscreenNavigationUca`):
- `navigation.request`: `{ requestId?, language?, navigationContext, userMessage?, requirements?, workflowState?, initialSearch? }`
- `navigation.cancel`: `{ reason? }`
- `navigation.set-sync`: `{ pendingAssistantInference, reason? }`
- `navigation.get-session`: `{ requestId? }`
- Plus child reactions (`navigation-session.*`, `llm.*`, `communication.changed`)

### Outputs (`OffscreenNavigationUca`):
- `navigation.completed`, `navigation.page-changed`, `navigation.session-updated`, `navigation.sync-updated`, `navigation.cancelled`, `navigation.failed`

## Invariants
- Zero class fields (`UCA_NO_INSTANCE_FIELDS`), zero `async`/`await`, `Single Return`, `1 Handler = 1 Pulso`, zero functions in `constants.mts` (`CONSTANTS_NO_LOGIC`), 5-block Zod `SystemPrompt` (`PROMPT_KEY_VALUE_REFERENCES`, zero inline examples, `NAVIGATION_SESSION_SCHEMA` flat `key: describe value`), `types.mts` via `z.infer`, and 100% English source code (`CODE_IN_ENGLISH`).
