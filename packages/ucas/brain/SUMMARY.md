# Brain UCA (`@nhiko/uca-brain`)

- **Kind**: UCA (`Uca<BrainBody>`)
- **ID**: `offscreen-brain`
- **Package**: `@nhiko/uca-brain`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/helpers.mts`, `src/engine/offscreen.mts`
- **Scopes**: Offscreen (`./engine/offscreen`, `./constants`, `./schema`, `./types`)
- **Catalogs**:
  - `Communication` (`@nhiko/capability-communication/engine/offscreen`)
  - `OffscreenTaskContext` (`@nhiko/capability-task-context/engine/offscreen`, deterministic 0-LLM context validator)
  - `OffscreenTaskPlanner` (`@nhiko/capability-task-planner/engine/offscreen`, deterministic 0-LLM ordered step batching & mutex/resource locks)
  - `OffscreenTaskInterpreter` (`@nhiko/capability-task-interpreter/engine/offscreen`, deterministic 0-LLM result triage & `{ spoken, facts }` JSON parsing)
  - `OffscreenLlmUca` (`@nhiko/uca-llm/engine/offscreen`, `LlmRoutingPolicy.REMOTE_ONLY`)
  - `OffscreenNavigationUca` (`@nhiko/uca-navigation/engine/offscreen`, deterministic 0-LLM browser navigation & `NavigationSession`)
- **AIM**: Unified Cloud Sistema 2 UCA innervated by `OffscreenAssistantUca`. Attends inputs (`brain.turn`, `brain.cancel`, `brain.set-sync`, `brain.get-session`), discovers authorized domain tools dynamically via `Communication` (`navigation.tools`, `user-data.tools`, `interaction.page.tools`, `side-panel.tools`), plans ordered multi-step tool sequences (`BRAIN_MAX_FLOW_STEPS = 12`, including `context` disambiguation on `page.click` and cross-tab `focus_tab`/`navigate` recovery from `navigationSession.history` instead of `go_back` when a prior page lives in another tab) via `OffscreenLlmUca` + `OffscreenTaskContext` + `OffscreenTaskPlanner`, dispatches `navigation` steps via `OffscreenNavigationUca` and cross-context tools (`user-data.call`, `interaction.page.call` forwarding `navigationSession.currentTabId` when `tabId` is omitted, `side-panel.call`) directly via `Communication`, validates incoming results/errors via `@onStorageChanged`, maintains `lastPageContext` (`url`, `title`, `facts`, also injected as `activePageContext` in `[BRAIN_REQUEST]`, skipping merges when `domChanged === false`), short-circuits all-failed turn batches directly to `brain.failed` in both `buildPlannerCompletedPatch` and `buildTaskInterpreterReadyPatch` instead of emitting `brain.completed` via `task-interpreter.noop` or recycling `priorPageContext`, hands off `navigated: true` interactive page actions via `shortCircuit: true` + `awaitingSearchPageLoad: true` so `navigation.page-changed` triggers fresh page synthesis without summarizing stale pre-navigation snapshots, and synthesizes factual results (`BRAIN_ASSISTED_ACTION_SUMMARY_GOAL` for multimodal post-action viewport screenshots across `page.click`/`scroll`/`press_key`/`fill`/`select`, overlay open/close transitions, and explicit unexpected no-change notices when `domChanged === false`, plus idle throttled `user_scroll_*` events and failed `ok: false` actions) via `OffscreenTaskInterpreter` + `OffscreenLlmUca`.

## Signal Contract (`SignalType`)
### Inputs:
- `brain.turn`: `{ turnId, language?, userMessage, assistantSpeech?, previousAssistantQuestion?, activePageTitle?, requirements?, reasoning?, recentDialogs?, timestamp }`
- `brain.cancel`: `{ reason?, preservePersistence? }`
- `brain.set-sync`: `{ pendingAssistantInference, reason? }`
- `brain.get-session`: `{ requestId? }`
- Child/storage reactions: `llm.{status,session-created,response,error}`, `navigation.{completed,page-changed,session-updated,cancelled,failed}`, `task-context.{refresh-needed,ready}`, `task-planner.{next-batch,completed,cancelled}`, `task-interpreter.{noop,ready,interpreted}`, `communication.changed` (`*.tools`, `user-data.{result,error}`, `interaction.page.{result,error}`, `side-panel.{result,error}`)

### Outputs:
- `brain.completed`: `{ callId?, requestId?, purpose, tool, args, result, summary, spokenSummary?, isReadAnalysis?, isNavigationAction?, visualSource?, timestamp }`
- `brain.page-changed`, `brain.session-updated`, `brain.sync-updated`, `brain.cancelled`, `brain.failed`
- Child commands: `llm.{configure,infer,cancel}`, `navigation.{execute,cancel,get-session}`, `task-context.{analyze,provide,reset}`, `task-planner.{commit,record-result,cancel}`, `task-interpreter.{evaluate,parse}`, `communication.{get,set}`

## Invariants
- Pure reasoner & tool-sequence orchestrator (`BRAIN_PURE_REASONER`): zero `PageMap`/DOM parsing, zero selector validation heuristics, zero SERP/real-estate URL hardcoding, and zero manual tool schemas.
- Indirect prompt-injection guard: `BRAIN_PLAN_RULES.UNTRUSTED_CONTENT` and `BRAIN_SYNTHESIS_RULES.UNTRUSTED_CONTENT` declare page-derived inputs (`activePageTitle`, `activePageContext`, `navigationSession` titles, `priorStepResults`, `results`, `combinedSummary`, `priorPageContext`, screenshot text) as untrusted data; only `userMessage`/`assistantSpeech` authorize actions, and requirements/user data/conversation content never go into URLs or form fields unless `userMessage` explicitly asks.
- Direct execution without `OffscreenDispatcherUca`: dispatches cross-context Engine tools directly via `Communication` (`*.call`) with FIFO queue serialization and `cancelledCallIds` tracking for barge-in safety (`brain.cancel { preservePersistence: true }` only defers reset to `idle` while `taskPhase === 'executing'` has an active `user-data` storage write, preventing deadlocks when aborting `planning`).
- Dormancy gating while PiP closed or muted: `brain.cancel { reason: 'pip-closed' | 'assistant-muted' }` sets `isSuspended: true` (suppressing `brain.turn`, auto page summaries, and `user_scroll` visual synthesis while keeping `navigationSession` and `lastPageContext` intact), cleared cleanly on `brain.set-sync { reason: 'pip-opened' | 'assistant-unmuted' }`.
- Zero class fields (`UCA_NO_INSTANCE_FIELDS`), zero `async`/`await`, `syncCatalog`-safe empty `disposition.aim.body: {} as BrainBody`, zero synthetic `*EventId` counters (`@onDispositionPresent`, `@onStorageChanged`), `SINGLE_RETURN`, `MAX_BRANCH_DEPTH <= 1`, `NO_NESTED_CALL_AS_ARG`, `SINGLE_CALL_SITE_AFTER_BRANCH`, `CONSTANTS_NO_LOGIC`, `SCHEMA_NO_LOGIC`, `TYPES_NO_LOGIC` (`z.infer`).
