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
- **AIM**: Sole owner of the single-state conversational session (`ConversationSession` with status `'active'`, `requirements`, `activePageTitle`, `hasNavigated`, `dialogs`) without multi-phase workflow machinery or minimum-requirement gates. Uses a compact `##`-delimited 2-block JSON `SystemPrompt` (`ASSISTANT_RULES` including concise `continuity`, TTS-native spoken `style`, and page-grounding `limits` + `RESPONSE_SCHEMA` `{ speech }`, zero trailing free-text blocks) so Gemini Nano focuses purely on natural spoken conversation without JSON intent/null bias. Runs continuously on `activeSession` via incremental `llm.append`: while the user speaks (`!isFinal`), `createHearingLlmPromptTransform` appends `<context>` (`hasNavigated`, `requirementsSaved`, `activePageTitle`) + `<user>` deltas live, and on `isFinal` fuses any remaining `<context>`/`<user>` delta directly with a concise `<directive>` into a single `promptStreaming` turn at `t = 0 ms` (NEVER waiting on `Dispatcher` or `Navigation`). Stages the Explore user turn in `stagedUserTurnPayload` on `finalizeUserTurn` and publishes `dispatcher.user-turn` (enriched with `assistantSpeech`, `userMessage`, `previousAssistantQuestion?`, `activePageTitle?`, `requirements?`) inside `recordConversationTurn('assistant', text)` immediately after Gemini Nano's speech stream finishes (while Piper VITS is still playing audio), so both `OffscreenDispatcherUca` (`evaluate_user_turn`) and `OffscreenNavigationUca` act in full alignment with what Nhiko actually replied, without colliding with clarifying questions or ASR noise; clears `stagedUserTurnPayload` only on vocal barge-in or PiP close. Async results (`<requirements_updated>`, `[SAVED_USER_DATA]`, `[TOOL_EXECUTION_SUCCESS]`, `[NAVIGATION_SESSION_UPDATE]`, `[PAGE_LOADED_SUMMARY]`) NEVER trigger vocal barge-in or cancel active Assistant speech/thinking: write/background updates append silently via `llm.append` (`appendRequestId`), while presentation-worthy Dispatcher results (`page_loaded_summary`, `get_requirements`, and read/page-inspection queries) are enqueued in `pendingDispatcherQueue` (coalescing newer `page_loaded_summary` updates) whenever Assistant is `speaking` or `thinking` and drained seamlessly on `handleVoiceSpoken`: when `spokenSummary` is provided by Cloud `Dispatcher` (`page_loaded_summary`, `page_read_text`, `page_list_links`), Assistant plays `spokenSummary` directly via `voice.speak` + PiP `assistant.stream` (bypassing Gemini Nano re-generation to eliminate repetition loops and latency), records the assistant turn/question, and silently appends compact `facts` + `[ASSISTANT_PRESENTED]` into `activeSession` via `llm.append`; non-`spokenSummary` query tools drain in a single continuation `thinkRequestId` turn, and if the user barges in or starts speaking first, pure factual `content` flushes silently via `appendAfterCancel` / `llm.append`. Deduplicates trailing STT suffix echoes (`isTrailingSttEcho`) and safely merges requirements via `mergeDefinedRequirements`.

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
