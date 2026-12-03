# Assistant UCA (`@nhiko/uca-assistant`)

- **Kind**: UCA (`Uca<AssistantBody>`)
- **ID**: `assistant` (Engine / Pages) / `offscreen-assistant` (Offscreen)
- **Package**: `@nhiko/uca-assistant`
- **Source Files**: `src/engine/index.mts`, `src/engine/offscreen.mts`, `src/engine/transforms/*`, `src/pages/index.mts`, `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/helpers.mts`
- **Scopes**: Engine / Offscreen / Pages (`./engine`, `./engine/offscreen`, `./pages`, `./constants`, `./types`, `./schema`)
- **Catalogs**:
  - `Communication` (`@nhiko/capability-communication/engine` / `engine/offscreen` / `pages`)
  - `LlmUca` / `OffscreenLlmUca` (`@nhiko/uca-llm/engine` / `engine/offscreen`)
  - `OffscreenHearingUca` (`@nhiko/uca-hearing/engine/offscreen`, in Offscreen)
  - `OffscreenVoiceUca` (`@nhiko/uca-voice/engine/offscreen`, in Offscreen)
  - `OffscreenSessionMemory` (`@nhiko/capability-session-memory/engine/offscreen`, in Offscreen)
  - `OffscreenBrainUca` (`@nhiko/uca-brain/engine/offscreen`, in Offscreen)
- **AIM**: Conversational voice orchestrator owning the single-state session (`ConversationSession` with status `'active'`, `requirements`, `activePageTitle`, `activeContext: { pageTitle?, pageFacts?, openQuestion? }` preserving up to `480` chars of `pageFacts`, `hasNavigated`, `dialogs`) without multi-phase workflow machinery or boolean navigation gates. Uses local Gemini Nano (`LOCAL_FIRST`) during private Setup (`{ speech }`) and automatically switches to **cloud-first Gemini Flash streaming (`LlmRoutingPolicy.REMOTE_FIRST`, `LlmIntent.CONVERSATIONAL`)** upon PiP Explore open (`{ reasoning, speech }`, reverting to `LOCAL_FIRST` on PiP close and falling back seamlessly to local Nano if offline). Uses a compact `##`-delimited 2-block JSON `SystemPrompt` (`ASSISTANT_RULES` with warm conversational 8–16 word advisor phrasing, ASR slip resilience, full `Facts` + `Links` grounding, and strict ban against fabricating unseen visual details of photos/floor plans/screens before Brain executes `capture_screen` in `limits` + `RESPONSE_SCHEMA`). Runs continuously via live incremental `llm.append` and single-turn `<context>` + `<user>` + `<directive>` fusion on `isFinal` at `t = 0 ms`, formatting `[PAGE_LOADED_SUMMARY]` in clean labeled plain-prose lines (`Page`, `Facts`, `Filters`, up to 8 `Links`). Stages Explore turns (with `recentDialogs`, `previousAssistantQuestion`, `activePageTitle`, `requirements`) in `stagedBrainTurnPayload` on `finalizeUserTurn` and pulses `brain.turn` directly inside `handleOffscreenLlmIntent` immediately upon stream JSON completion (enriched with `assistantSpeech` and `reasoning` while Piper VITS plays), delegating all UserData persistence/RAG, DOM interaction, browser navigation, page summarization, and deep reasoning to `OffscreenBrainUca` (Sistema 2), reading `completed.isReadAnalysis` and `completed.isNavigationAction` directly from `brain.completed` with zero tool-name helper coupling. Async Brain results (`<requirements_updated>`, `[SAVED_USER_DATA]`, `[TOOL_EXECUTION_SUCCESS]`, `[NAVIGATION_SESSION_UPDATE]`, `[PAGE_LOADED_SUMMARY]`, and `reasoning_analysis`) NEVER trigger vocal barge-in: background writes/navigation actions append silently via `llm.append`, while presentation-worthy results (`page_loaded_summary`, `reasoning_analysis`, `get_requirements`, and read/page-inspection tools) enqueue in `pendingBrainQueue` whenever Assistant is `speaking` or `thinking` and drain cleanly on `handleVoiceSpoken`: whenever Cloud `Brain` supplies `spokenSummary`, Assistant plays it directly via `voice.speak` + PiP `assistant.stream` (bypassing re-generation/loops), records the turn and `activeContext`, and silently appends compact `facts` + `[ASSISTANT_PRESENTED]` via `llm.append`, while `@onDispositionChanged('speakingTimestamp')` notifies `hearing.feed-spoken` (`isSpeaking: true`, `speechText`) on every physical Piper start so consecutive / `direct brain speech` utterances never self-echo into Web Speech. Enriches `>= 75%` quota rotation with `{ goal, requirements, activeContext }`, deduplicates `llm.quota` triggers while `pendingQuotaRotation` is staged, defers `cloneFromBase` cleanly to `handleVoiceSpoken`, deduplicates trailing/overlapping STT echoes (`isTrailingSttEcho`), cancels any stale in-flight TTS synthesis via reactive `voiceStopRequestId` → `voice.stop` when a rapid new `isFinal` turn supersedes an active `thinking`/`speaking` turn, recovers actively on `llm.error` (`handleOffscreenLlmError` speaking localized recovery prompt from `ASSISTANT_ERROR_RECOVERY_SPEECH_BY_LANGUAGE` or returning to `'listening'` instead of parking silently in `'waiting'`), recovers empty-speech `llm.intent` / `voice.error` back to `'listening'` during Explore, queues user-facing `brain.failed` action errors (`back`, `navigate`, `page_click`, etc.) in `pendingBrainQueue` for non-jargon post-TTS explanation while keeping active TTS uninterrupted (and keeping background `save_requirements`/`page_loaded_summary` failures silent), and safely merges requirements via `mergeDefinedRequirements`.

## Signal Contract (`SignalType`)
### Inputs:
- `assistant.configure`, `assistant.check-suitability`, `assistant.download`, `assistant.prepare`, `assistant.speak`, `assistant.think`, `assistant.wait`, `assistant.type`, `assistant.listen`, `assistant.append`
- `llm.status`, `llm.progress`, `llm.session-created`, `llm.response`, `llm.streamed`, `llm.intent`, `llm.quota`, `llm.error`
- `hearing.stream`, `voice.speaking`, `voice.spoken`, `voice.stopped`, `voice.error`
- `session-memory.hydrated`, `session-memory.rotation-ready`, `session-memory.error`
- `brain.completed`, `brain.page-changed`, `brain.session-updated`, `brain.sync-updated`, `brain.cancelled`, `brain.failed`
- `communication.changed`

### Outputs:
- `assistant.suitability`, `assistant.progress`, `assistant.available`, `assistant.ready`, `assistant.stream`, `assistant.transcript`, `assistant.response`, `assistant.downloaded`, `assistant.speaking`, `assistant.spoken`, `assistant.thinking`, `assistant.thought`, `assistant.waiting`, `assistant.typing`, `assistant.typed`, `assistant.listening`, `assistant.listened`, `assistant.error`
- `hearing.start`, `hearing.stop`, `hearing.feed-stream`, `hearing.feed-spoken`
- `llm.configure`, `llm.download`, `llm.available`, `llm.stream`, `llm.create-session`, `llm.append`, `llm.cancel`
- `voice.setup`, `voice.stream`, `voice.speak`, `voice.stop`
- `session-memory.hydrate`, `session-memory.persist`, `session-memory.rotate-quota`, `session-memory.confirm-rotated`, `session-memory.reset-rotation`
- `brain.turn`, `brain.cancel`, `brain.set-sync`
- `communication.set`

## Invariants
- Zero class fields (`UCA_NO_INSTANCE_FIELDS`), zero `async`/`await` inside UCA, `Single Return`, `1 Handler = 1 Pulso` (`NO_MIX_UPDATE_AND_PULSE`), `constants.mts` 100% free of functions (`CONSTANTS_NO_LOGIC`), `types.mts` derived strictly via `z.infer` (`CODE_IN_ENGLISH`), and deferred `pip_cerrado` streaming via `pendingThinkAfterSession` until `llm.session-created` confirms the reverted `LOCAL_FIRST` session is active.
