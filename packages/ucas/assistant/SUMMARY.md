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
  - `OffscreenWorkflow` (`@nhiko/capability-workflow/engine/offscreen`, in Offscreen)
  - `OffscreenDispatcherUca` (`@nhiko/uca-dispatcher/engine/offscreen`, in Offscreen)
  - `OffscreenNavigationUca` (`@nhiko/uca-navigation/engine/offscreen`, in Offscreen)
- **AIM**: Sole owner of the conversational session (`ConversationSession`, `workflowState`, `requirements`, `dialogs`) and direct controller of the 5-state gated workflow (`onboarding | navigate | interaction | analyze | results`; `[WORKFLOW_STATE]` omits `tools` and browser internals `activeTabId`/`activeWindowId`/`activePageUrl`/`activeQuery`, keys `input.saved` canonically by `MinimumRequirement`, and propagates `compactRepeat: true` across voice and reaction turns). Uses a 4-block UCA-aligned `SystemPrompt` (`ASSISTANT_RULES` `{ purpose, intention, aim, persona, language, limits }`, described `ENUMS`, `WORKFLOW_STATE_SCHEMA`, and `RESPONSE_SCHEMA`) with homogeneous Zod-derived GBNF response schema (`{ speech, stateUpdate: { nextState, navigationAim } }` with null-first `type: ["null", "string"]`, null-like normalization, zero duplicate greeting injection in `think` turns, and zero tools/output exposure), keeps incremental `session.append` with `[USER]: ` turn delimiter and atomic `llm.cancel({ appendAfterCancel })` on barge-in, dispatches `OffscreenDispatcherUca` (`save_requirements` / `UserData`) and discrete `OffscreenNavigationUca` (`navigation.request({ requestId?, language?, aim })` / `navigation.cancel` strictly when the model explicitly populates self-contained `stateUpdate.navigationAim` or `'cancel'`, waiting for `save_requirements` when criteria change without synthetic auto-navigation), and reacts transparently to sanitized assisted and manual `Navigation` updates (zero Chrome tab/window IDs or raw URLs) without ever interrupting active speech/thinking (direct inference when idle with `activeExpectIntent: false`; `llm.append` + persistent `nhiko:navigation:sync` `pendingAssistantInference` flag when busy, drained cleanly on `voice.spoken` and cleared on user turn/barge-in/cancel/PiP close; pre-Explore visits never mutate `workflowState`).

## Signal Contract (`SignalType`)
### Inputs:
- `assistant.configure`, `assistant.check-suitability`, `assistant.download`, `assistant.prepare`, `assistant.speak`, `assistant.think`, `assistant.wait`, `assistant.type`, `assistant.listen`, `assistant.append`
- `llm.status`, `llm.progress`, `llm.session-created`, `llm.response`, `llm.streamed`, `llm.intent`, `llm.quota`, `llm.error`
- `hearing.stream`, `voice.speaking`, `voice.spoken`, `voice.stopped`, `voice.error`
- `session-memory.hydrated`, `session-memory.rotation-ready`, `session-memory.error`
- `workflow.state`, `workflow.error`
- `dispatcher.completed`, `dispatcher.failed`
- `navigation.completed`, `navigation.page-changed`, `navigation.session-updated`, `navigation.sync-updated`, `navigation.cancelled`, `navigation.failed`
- `communication.changed`

### Outputs:
- `assistant.suitability`, `assistant.progress`, `assistant.available`, `assistant.ready`, `assistant.stream`, `assistant.transcript`, `assistant.response`, `assistant.downloaded`, `assistant.speaking`, `assistant.spoken`, `assistant.thinking`, `assistant.thought`, `assistant.waiting`, `assistant.typing`, `assistant.typed`, `assistant.listening`, `assistant.listened`, `assistant.error`
- `hearing.start`, `hearing.stop`, `hearing.feed-stream`, `hearing.feed-spoken`
- `llm.configure`, `llm.download`, `llm.available`, `llm.stream`, `llm.create-session`, `llm.append`, `llm.cancel`
- `voice.setup`, `voice.stream`, `voice.speak`, `voice.stop`
- `session-memory.hydrate`, `session-memory.persist`, `session-memory.rotate-quota`, `session-memory.confirm-rotated`, `session-memory.reset-rotation`
- `workflow.configure`, `workflow.transition`, `workflow.reset`
- `dispatcher.dispatch`, `dispatcher.cancel`
- `navigation.request`, `navigation.cancel`, `navigation.set-sync`
- `communication.set`

## Invariants
- Zero class fields (`UCA_NO_INSTANCE_FIELDS`), zero `async`/`await` inside UCA, `Single Return`, `1 Handler = 1 Pulso` (`NO_MIX_UPDATE_AND_PULSE`), `constants.mts` 100% free of functions (`CONSTANTS_NO_LOGIC`), and `types.mts` derived strictly via `z.infer` (`CODE_IN_ENGLISH`).
