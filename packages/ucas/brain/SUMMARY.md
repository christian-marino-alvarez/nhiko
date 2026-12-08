# Brain UCA (`@nhiko/uca-brain`)

- **Kind**: UCA (`Uca<BrainBody>`)
- **ID**: `offscreen-brain`
- **Package**: `@nhiko/uca-brain`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/engine/offscreen.mts`
- **Scopes**: Offscreen (`./engine/offscreen`, `./constants`, `./schema`, `./types`)
- **Catalogs**:
  - `OffscreenTaskPlanner` (`@nhiko/capability-task-planner/engine/offscreen`, deterministic 0-LLM ordered step batching & mutex/resource locks)
  - `OffscreenFrameWindow` (`@nhiko/capability-frame-window/engine/offscreen`, deterministic 0-LLM action-bound 1-fps single-timer / max-2-frames event batching)
  - `OffscreenLlmUca` (`@nhiko/uca-llm/engine/offscreen`, `LlmRoutingPolicy.REMOTE_ONLY`)
  - `OffscreenToolDispatcherUca` (`@nhiko/uca-tool-dispatcher/engine/offscreen`, cross-context `*.tools` registry, FIFO tool dispatcher & `NavigationSession` bridge)
- **AIM**: Pure Sistema 2 cognitive action planner and closed-loop multimodal visual event validator (`BRAIN_PURE_REASONER`, 0 `helpers.mts`) innervated by `OffscreenAssistantUca`. Plans ordered multi-step Action sequences (`BRAIN_MAX_FLOW_STEPS = 12`) including `search`, navigation, `user-data`, and `interaction-page` tools, maintains an `activeGoal` (`maxAttempts = 3`, `BRAIN_GOAL_TTL_MS = 25 s`) for visual/navigation tasks, binds committed plans to `OffscreenFrameWindow` (`origin: 'assisted'`), ingests unified `tool-dispatcher.page-event` streams into `FrameWindow`, triggers `ToolDispatcher` `capture_visible` on `frame-window.frame-ready` (or fallback validation on `frame-window.action-closed` with `framesEmitted === 0`), runs multimodal inference (screenshot + event target schema + `activeGoal`) to validate `goalStatus` (`achieved | in_progress | blocked | none`), automatically chains corrective `nextActions` under derived `${rootActionHash}:try_${attempt}` tokens until the goal is achieved, caches `lastVisualContext` (`elements[]`), and emits validated `brain.completed` (`purpose: 'visual_event_analysis'`) to `Assistant` -> `Prefrontal`. On barge-in with `pauseFlow: true`, moves `activeGoal` into `pausedGoal` while preserving in-flight visual capture/inference (`lastVisualContext`) and emitting `brain.cancelled { pausedGoal }`.

## Signal Contract (`SignalType`)
### Inputs:
- `brain.turn`: `{ turnId, language?, userMessage, assistantSpeech?, previousAssistantQuestion?, activePageTitle?, requirements?, reasoning?, recentDialogs?, actionHash?, actionHashExpiresAt?, learnedMemories?, recalledMemoryIds?, queryEmbedding?, timestamp }`
- `brain.cancel`: `{ reason?, preservePersistence?, pauseFlow? }`
- `brain.set-sync`: `{ pendingAssistantInference, reason? }`
- `brain.memory-synced`: `{ tier2Formatted?, tier3Formatted?, recalledIds?, timestamp? }`
- `brain.get-session`: `{ requestId? }`
- Child reactions: `llm.{status,session-created,response,error}`, `task-planner.{next-batch,confirmation-required,completed,cancelled}`, `frame-window.{frame-ready,action-closed}`, `tool-dispatcher.{tools-updated,step-completed,visual-captured,visual-capture-failed,page-changed,page-event,session-updated,confirmation-response,failed}`

### Outputs:
- `brain.completed`: `{ callId?, requestId?, purpose, tool, args, result, summary, isReadAnalysis?, isNavigationAction?, timestamp }`
- `brain.page-changed`, `brain.session-updated`, `brain.sync-updated`, `brain.cancelled`, `brain.failed`
- Child commands: `llm.{configure,infer,cancel}`, `task-planner.{commit,record-result,cancel,confirm,reject}`, `frame-window.{register-action,ingest,cancel}`, `tool-dispatcher.{execute-batch,cancel,refresh-tools,capture-visible,get-session,publish-confirmation}`

## Invariants
- Pure reasoner (`BRAIN_PURE_REASONER`) with **0 `helpers.mts`**, zero hardcoded external tool names (`dedupeInPlan`, `persistOnCancel`, `requiresConfirmation`, `requiresConfirmationArg` all come declaratively from `toolsByName`), zero direct `Communication`/`Navigation`/`Embeddings` plumbing.
- **One-shot `actionHash` authorization + Event binding**: `activeActionHash` / `activeActionHashExpiresAt` are validated via `hasValidActionHash` and NEVER leak into `[BRAIN_REQUEST]` or `[PAGE_EVENT_FRAME]` LLM prompts. On commit, `activeActionHash` clears to `null` atomically while registering `{ actionHash, origin: 'assisted', tabId? }` in `OffscreenFrameWindow` ONLY when `hasVisualStep` (`interaction-page` / `navigation` / `side-panel`, skipping `FrameWindow` for pure `user-data` plans), and stamping `actionHash` onto `interaction-page` step args.
- **URL & same-tab freshness on visual events & `openTabs[]` routing**: `isVisualFrameFresh` ignores late `visual-captured` / `visual_event_analysis` responses only when switching tabs (`currentTabId !== frame.tabId`) or when `navigationSession.updatedAt > frame.timestamp` with a newer `currentUrl` (avoiding false drops when live same-tab frames arrive ahead of `NavigationSession` sync); injects `lastVisualContext` into `[BRAIN_REQUEST]` only when matching the current URL; prioritizes `navigationSession.openTabs[]` (`focus_tab`) over closed `history[]` (`open_tab`) and cancels `OffscreenFrameWindow` immediately (`all_steps_failed`) when all steps fail.
- **Closed-loop validation & barge-in flow pause**: `TaskPlanner.COMPLETED` without presentable text transitions interactive/navigation goals into `taskPhase: 'validating'` instead of premature completion; `[PAGE_EVENT_FRAME]` evaluates `goalStatus` and chains corrective retries within `maxAttempts = 3` and `BRAIN_GOAL_TTL_MS = 25 s` using derived `${rootActionHash}:try_${attempt}` tokens (using Gemini-compatible `nextActions[].argsJson` string instead of freeform `z.record` objects, and injecting `dateNow` + local `currentDateTime` into `[BRAIN_REQUEST]` / `[PAGE_EVENT_FRAME]`); `pauseFlow: true` preserves in-flight `visual_event` perception silently into `lastVisualContext` and surfaces `pausedGoal` to `Prefrontal` and the next `brain.turn`. Sibling patches (`buildActionClosedPatch`) explicitly clear unrelated `pending*` command fields to prevent `uca-core` `dispatchQueue` command resurrection.
- Zero class fields (`UCA_NO_INSTANCE_FIELDS`), zero `async`/`await`, `syncCatalog`-safe empty `disposition.aim.body: {} as BrainBody`, zero synthetic `*EventId` counters (`@onDispositionPresent`, `@onDispositionEqual`), `SINGLE_RETURN`, `MAX_BRANCH_DEPTH <= 1`, `NO_NESTED_CALL_AS_ARG`, `SINGLE_CALL_SITE_AFTER_BRANCH`, `CONSTANTS_NO_LOGIC`, `SCHEMA_NO_LOGIC`, `TYPES_NO_LOGIC` (`z.infer`).
