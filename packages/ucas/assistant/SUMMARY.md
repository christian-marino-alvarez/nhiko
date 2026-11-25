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
- **AIM**: Sole owner of the single-state conversational session (`ConversationSession` with status `'active'`, `requirements`, `activePageTitle`, `hasNavigated`, `dialogs`) without multi-phase workflow machinery. Uses a strict 2-block JSON `SystemPrompt` (`ASSISTANT_RULES` + `RESPONSE_SCHEMA`, zero trailing free-text blocks): during Setup (`!isExploring`) uses compact `{ persona, language, limits }` rules and `{ speech }` only (`expectIntent: false`), and during Explore uses `{ persona, language, context, style, limits }` rules and flat `{ speech, navigationAim }` (`string` always — never `null` in GBNF, eliminating KV-cache `null` contagion; `{ speech }` on non-intent reaction turns). Enforces the 6 minimum requirements (`operation`, `building_type`, `min_square_meters`, `min_rooms`, `zone`, `max_price`), gating `navigationAim` deterministically in `OffscreenAssistantUca` strictly by `allRequirementsMet` (`missing.length === 0`) before the first navigation (immediate or deferred via `AUTO_NAVIGATION_AIM_SENTINEL` + `buildDefaultNavigationAimFromRequirements` fallback) and deduplicating unchanged `lastDispatchedNavigationAim` after `hasNavigated === true`. Injects `[CONTEXT]: { hasNavigated, requirementsSaved, missingRequiredKeys, allRequirementsMet, activePageTitle? }`, keeps incremental `session.append` with `[USER]: ` turn delimiter and atomic `llm.cancel({ appendAfterCancel })` on barge-in, publishes every sealed user turn as an immutable storage event (`dispatcher.user-turn` via `CommunicationSignalType.SET`) so `OffscreenDispatcherUca` processes every turn/fragment sequentially without overwrite, tracks `dispatcherPendingCount` to coordinate deferred navigation with `mergedRequirements`, appends silent `[REQUIREMENTS_UPDATED]` deltas, and reacts transparently to sanitized `Navigation` updates.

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
