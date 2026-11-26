# Assistant UCA (`@nhiko/uca-assistant`)

- **Kind**: UCA (`Uca<AssistantBody>`)
- **ID**: `assistant` (Engine / Pages) / `offscreen-assistant` (Offscreen)
- **Package**: `@nhiko/uca-assistant`
- **Source Files**: `src/engine/index.mts`, `src/engine/offscreen.mts`, `src/engine/transforms/*`, `src/pages/index.mts`, `src/constants.mts`, `src/schema.mts`, `src/types.mts`
- **Scopes**: Engine / Offscreen / Pages (`./engine`, `./engine/offscreen`, `./pages`, `./constants`, `./types`, `./schema`)
- **Catalogs**:
  - `Communication` (`@nhiko/capability-communication/engine` / `engine/offscreen` / `pages`)
  - `LlmUca` / `OffscreenLlmUca` (`@nhiko/uca-llm/engine` / `engine/offscreen`)
  - `OffscreenHearingUca` (`@nhiko/uca-hearing/engine/offscreen`, in Offscreen)
  - `OffscreenVoiceUca` (`@nhiko/uca-voice/engine/offscreen`, in Offscreen)
  - `OffscreenSessionMemory` (`@nhiko/capability-session-memory/engine/offscreen`, in Offscreen)
  - `OffscreenDispatcherUca` (`@nhiko/uca-dispatcher/engine/offscreen`, in Offscreen)
  - `OffscreenNavigationUca` (`@nhiko/uca-navigation/engine/offscreen`, in Offscreen)
- **AIM**: Sole owner of the single-state conversational session (`ConversationSession` with status `'active'`, `requirements`, `activePageTitle`, `hasNavigated`, `dialogs`) without multi-phase workflow machinery. Uses a strict `##`-delimited 2-block JSON `SystemPrompt` (`ASSISTANT_RULES` including abstract `continuity` repair/deferred-resolution rules and strict page-grounding `limits` + `RESPONSE_SCHEMA`, zero trailing free-text blocks, concise positive Gemini Nano directives in first person singular mirroring exact schema keys) with strict key-parity GBNF `responseConstraint` schemas (`{ speech }` during Setup; 3-key `{ speech, navigationAim, dispatcherAim }` on all Explore turns, with non-nullable `navigationAim` in `ASSISTANT_INITIAL_SEARCH_RESPONSE_JSON_SCHEMA` when `!hasNavigated && allRequirementsMet` so GBNF never blocks trailing commas against the 3-key `SystemPrompt`). Runs continuously on `activeSession` via incremental `llm.append`: while the user speaks, `createHearingLlmPromptTransform` appends `<context>` + `<user>` deltas live and closes immediately with `<directive>` (referencing `ASSISTANT_RULES.continuity` by key) at `t = 0 ms` (NEVER waiting on `Dispatcher`). Launches `OffscreenDispatcherUca` (`evaluate_user_turn`) **in parallel** on every Explore turn; async Dispatcher results (deduplicated `<requirements_updated>`, `[SAVED_USER_DATA]`, `[TOOL_EXECUTION_SUCCESS]`, `[TOOL_EXECUTION_ERROR]`) and sanitized Navigation updates are injected back into `activeSession` asynchronously via `llm.append` (`appendRequestId`), with `pendingToolReaction` draining read/page-inspection results (`DISPATCHER_PAGE_FAST_PATH_TOOLS`, `get_requirements`, `query_*`) cleanly after TTS ends while `deferredNavigationContext` holds ONLY `navigation.request` until an in-flight `Dispatcher` finishes saving requirements. Deduplicates trailing STT suffix echoes (`isTrailingSttEcho`) and repeated navigation queries against `lastDispatchedNavigationAim` + `navigationSession.history`, safely merges requirements via `mergeDefinedRequirements`, strips any raw URLs from `navigationAim` (`sanitizePlainTextNavigationAim`) and Navigation updates, and dispatches `navigationAim` -> `NavigationSignalType.REQUEST` and `dispatcherAim` -> `DispatcherSignalType.DISPATCH` in `handleOffscreenLlmIntent`. Enforces the 6 minimum requirements (`operation`, `building_type`, `min_square_meters`, `min_rooms`, `zone`, `max_price`).

## Signal Contract (`SignalType`)
### Inputs:
- `assistant.configure`, `assistant.check-suitability`, `assistant.download`, `assistant.prepare`, `assistant.speak`, `assistant.think`, `assistant.wait`, `assistant.type`, `assistant.listen`, `assistant.append`
- `llm.status`, `llm.progress`, `llm.session-created`, `llm.response`, `llm.streamed`, `llm.intent`, `llm.quota`, `llm.error`
- `hearing.stream`, `voice.speaking`, `voice.spoken`, `voice.stopped`, `voice.error`
- `session-memory.hydrated`, `session-memory.rotation-ready`, `session-memory.error`
- `dispatcher.completed`, `dispatcher.failed`
- `navigation.completed`, `navigation.page-changed`, `navigation.session-updated`, `navigation.sync-updated`, `navigation.cancelled`, `navigation.failed`
- `communication.changed`

### Outputs:
- `assistant.suitability`, `assistant.progress`, `assistant.available`, `assistant.ready`, `assistant.stream`, `assistant.transcript`, `assistant.response`, `assistant.downloaded`, `assistant.speaking`, `assistant.spoken`, `assistant.thinking`, `assistant.thought`, `assistant.waiting`, `assistant.typing`, `assistant.typed`, `assistant.listening`, `assistant.listened`, `assistant.error`
- `hearing.start`, `hearing.stop`, `hearing.feed-stream`, `hearing.feed-spoken`
- `llm.configure`, `llm.download`, `llm.available`, `llm.stream`, `llm.create-session`, `llm.append`, `llm.cancel`
- `voice.setup`, `voice.stream`, `voice.speak`, `voice.stop`
- `session-memory.hydrate`, `session-memory.persist`, `session-memory.rotate-quota`, `session-memory.confirm-rotated`, `session-memory.reset-rotation`
- `dispatcher.dispatch`, `dispatcher.cancel`
- `navigation.request`, `navigation.cancel`, `navigation.set-sync`
- `communication.set`

## Invariants
- Zero class fields (`UCA_NO_INSTANCE_FIELDS`), zero `async`/`await` inside UCA, `Single Return`, `1 Handler = 1 Pulso` (`NO_MIX_UPDATE_AND_PULSE`), `constants.mts` 100% free of functions (`CONSTANTS_NO_LOGIC`), and `types.mts` derived strictly via `z.infer` (`CODE_IN_ENGLISH`).
