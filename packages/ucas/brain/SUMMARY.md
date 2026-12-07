# Brain UCA (`@nhiko/uca-brain`)

- **Kind**: UCA (`Uca<BrainBody>`)
- **ID**: `offscreen-brain`
- **Package**: `@nhiko/uca-brain`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/engine/offscreen.mts`
- **Scopes**: Offscreen (`./engine/offscreen`, `./constants`, `./schema`, `./types`)
- **Catalogs**:
  - `OffscreenTaskContext` (`@nhiko/capability-task-context/engine/offscreen`, deterministic 0-LLM context validator)
  - `OffscreenTaskPlanner` (`@nhiko/capability-task-planner/engine/offscreen`, deterministic 0-LLM ordered step batching & mutex/resource locks)
  - `OffscreenTaskInterpreter` (`@nhiko/capability-task-interpreter/engine/offscreen`, deterministic 0-LLM result triage & `{ facts, elements, needsFullText }` JSON parsing)
  - `OffscreenLlmUca` (`@nhiko/uca-llm/engine/offscreen`, `LlmRoutingPolicy.REMOTE_ONLY`)
  - `OffscreenToolDispatcherUca` (`@nhiko/uca-tool-dispatcher/engine/offscreen`, cross-context `*.tools` registry, FIFO tool dispatcher & `NavigationSession` bridge)
  - `OffscreenPageObserverUca` (`@nhiko/uca-page-observer/engine/offscreen`, page observation state machine, capture cooldowns/dedupe, `page.read_text` fallback & local visited-page semantic recall)
- **AIM**: Pure Sistema 2 cognitive reasoner (`BRAIN_PURE_REASONER`) innervated by `OffscreenAssistantUca`. Attends inputs (`brain.turn`, `brain.cancel`, `brain.set-sync`, `brain.memory-synced`, `brain.get-session`), plans ordered multi-step tool sequences (`BRAIN_MAX_FLOW_STEPS = 12`) over discovered `toolsByName` descriptors from `OffscreenToolDispatcherUca` using `OffscreenLlmUca` + `OffscreenTaskContext` + `OffscreenTaskPlanner`, resolves visual/full-text page syntheses requested by `OffscreenPageObserverUca` via `OffscreenLlmUca` + `OffscreenTaskInterpreter` (`0` tools, page-scoped context), triggers bounded `auto_filter_` continuation (`interaction-page`-only) when staged by an assisted interaction, persists merged visual elements via `tool-dispatcher.set-session { mergeVisualElements }`, emits `brain.completed` to `Assistant` -> `Prefrontal`, and drains `pendingTurnQueue`.

## Signal Contract (`SignalType`)
### Inputs:
- `brain.turn`: `{ turnId, language?, userMessage, assistantSpeech?, previousAssistantQuestion?, activePageTitle?, requirements?, reasoning?, recentDialogs?, actionHash?, actionHashExpiresAt?, timestamp }`
- `brain.cancel`: `{ reason?, preservePersistence? }`
- `brain.set-sync`: `{ pendingAssistantInference, reason? }`
- `brain.memory-synced`: `{ tier2Formatted?, tier3Formatted?, recalledIds?, timestamp? }` — injects Hippocampus recalled Tier-2 learnings and Tier-3 context into `[BRAIN_REQUEST]` (`learnedMemories`).
- `brain.get-session`: `{ requestId? }`
- Child reactions: `llm.{status,session-created,response,error}`, `task-context.{refresh-needed,ready}`, `task-planner.{next-batch,confirmation-required,completed,cancelled}`, `task-interpreter.{noop,ready,interpreted}`, `tool-dispatcher.{tools-updated,step-completed,visual-captured,visual-capture-failed,page-text-read,page-changed,session-updated,page-event,confirmation-response,failed}`, `page-observer.{observe-needed,capture-needed,read-text-needed,infer-needed,infer-cancel,settled,idle,pages-recalled}`

### Outputs:
- `brain.completed`: `{ callId?, requestId?, purpose, tool, args, result, summary, isReadAnalysis?, isNavigationAction?, visualSource?, timestamp }`
- `brain.page-changed`, `brain.session-updated`, `brain.sync-updated`, `brain.cancelled`, `brain.failed`
- Child commands: `llm.{configure,infer,cancel}`, `task-context.{analyze,provide,reset}`, `task-planner.{commit,record-result,cancel,confirm,reject}`, `task-interpreter.{evaluate,parse}`, `tool-dispatcher.{execute-batch,cancel,refresh-tools,observe-page,capture-visible,read-page-text,get-session,set-session,publish-confirmation}`, `page-observer.{sync,cancel,page-changed,page-event,capture-after-action,visual-captured,visual-capture-failed,page-text-read,analysis-parsed,infer-failed,recall-pages}`

## Invariants
- Pure reasoner (`BRAIN_PURE_REASONER`) with **0 `helpers.mts`**, zero `PageMap`/DOM/viewport math, zero hardcoded external tool names (`dedupeInPlan`, `visualPaced`, `persistOnCancel`, `triggersVisualCapture`, `triggersAssistedPageLoad`, `requiresConfirmation`, and `requiresConfirmationArg` all come declaratively from `toolsByName`), zero direct `Communication`/`Navigation`/`Embeddings` plumbing; augments planning prompts with Hippocampus recalled Tier-2/Tier-3 `learnedMemories` synced via `brain.memory-synced`.
- **One-shot `actionHash` authorization + strict `interaction-page`-only continuation**: `activeActionHash` / `activeActionHashExpiresAt` (created by `OffscreenAssistantUca`, never included in any LLM prompt) are validated via `hasValidActionHash` before offering tools (`buildStartPlanPatch`) and before committing tool steps (`buildNonEmptyPlanPatch`). On first tool commit, `activeActionHash` is atomically cleared (`null`); if that turn commits an assisted navigation or visual-paced page interaction while saved `requirements` exist, `pendingAssistedFilterContinuation` stages a bounded continuation (`remainingRounds <= 3`) within TTL so that on `page-observer.settled`, `OffscreenBrainUca` runs `auto_filter_` turns with `allowedDomains: ['interaction-page']`. Also self-heals stale `isSuspended` in `handleTurn` whenever a valid user-authorized `actionHash` arrives. Sensitive steps (`requiresConfirmation` or `requiresConfirmationArg === true`) are flagged for `TaskPlanner` + PiP confirmation UI.
- Indirect prompt-injection guard: `BRAIN_PLAN_RULES.UNTRUSTED_CONTENT` and `BRAIN_SYNTHESIS_RULES.UNTRUSTED_CONTENT` declare page-derived inputs as untrusted data; only `userMessage`/`assistantSpeech` authorize actions.
- Zero class fields (`UCA_NO_INSTANCE_FIELDS`), zero `async`/`await`, `syncCatalog`-safe empty `disposition.aim.body: {} as BrainBody`, zero synthetic `*EventId` counters (`@onDispositionPresent`, `@onDispositionEqual`), `SINGLE_RETURN`, `MAX_BRANCH_DEPTH <= 1`, `NO_NESTED_CALL_AS_ARG`, `SINGLE_CALL_SITE_AFTER_BRANCH`, `CONSTANTS_NO_LOGIC`, `SCHEMA_NO_LOGIC`, `TYPES_NO_LOGIC` (`z.infer`).
