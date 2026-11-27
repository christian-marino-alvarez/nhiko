# Dispatcher UCA (`@nhiko/uca-dispatcher`)

- **Kind**: UCA (`Uca<DispatcherBody>`)
- **ID**: `offscreen-dispatcher`
- **Package**: `@nhiko/uca-dispatcher`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/engine/offscreen.mts`
- **Scopes**: Offscreen (`./engine/offscreen`, `./constants`, `./types`, `./schema`)
- **Catalogs**:
  - `Communication` (`@nhiko/capability-communication/engine/offscreen`)
  - `OffscreenLlmUca` (`@nhiko/uca-llm/engine/offscreen`)
- **AIM**: Stateless closed-loop WebMCP executor innervated by `OffscreenAssistantUca` governing **UserData** (`user-data.call`) and **InteractionPage** (`interaction.page.call`). Applies **structural `< 1 ms` fast-paths** (zero LLM cost, zero hardcoded word lists) strictly when `purpose` is already an explicit read/RAG tool name (`get_requirements`, `build_user_report`, `query_advisor_knowledge`, `query_properties`, `query_appointments`, `query_favorite_pages`, `page_read_text`, `page_list_links`, `page_list_menu_items`, `page_list_form_items`). Dynamically scopes tools and `ENUMS` in `buildDispatcherSystemInstruction` purely by runtime state (language-agnostic): excludes `interaction.page` tools and `pageMap` before Explore navigation (`!activePageTitle`, ignoring stale pre-Explore tabs), projects a tightly capped URL-free/coordinate-free structural `pageMap` only when `interaction.page` tools and `activePageTitle` are active, and scopes explicit in-page `dispatcherAim` dispatches (`handleDispatch` with `aim` + `activePageTitle`) strictly to `interaction.page` tools (`page_read_text`, `page_list_links`, etc.). Evaluates post-stream `dispatcher.user-turn` payloads (enriched with `assistantSpeech` from `OffscreenAssistantUca` so tool selection aligns with Nhiko's spoken response) using its isolated stateless `OffscreenLlmUca` locked to `LlmRoutingPolicy.REMOTE_ONLY` (`intent: 'tooling'`, `useFreshClone: true`, zero model parameters — delegated to `LlmUca`, 5-block Zod `SystemPrompt` under `PROMPT_KEY_VALUE_REFERENCES`), orders `buildDispatcherTurnPrompt` statically-first (`purpose`, `activePageTitle`, structural `pageMap` stripping heavy `textExcerpt`, sorted static context) ahead of per-turn dynamic keys (`previousAssistantQuestion`, `userMessage`, `assistantSpeech`) to maximize Gemini implicit prompt caching, grounds `save_requirements` via `sanitizeGroundedSaveRequirementsArgs`, gates automatic `interaction.page.map` summarization (`page_loaded_summary`, preserving full `textExcerpt`) behind `autoSummarizeEnabled` (`assistant.listen`/`dispatcher.user-turn`/`dispatcher.dispatch`, reset on `pip-closed`) and `llmSessionReady` (`llm.status` `'ready'` + `llm.session-created`) so startup tabs never fire `firebase-ai.error`, hydrates `latestRequirements` (`user-data.snapshot`, `dispatcher.user-turn`, `user-data.result`) + `lastAssistantSpeech`/`lastUserMessage`, summarizes heavy `page_read_text` / `page_list_links` DOM outputs and `page_loaded_summary` via cloud `LlmIntent.FAST` (`maxTokens: 260`, structured JSON `{ spoken, facts }` via `DISPATCHER_PAGE_SUMMARY_RESPONSE_JSON_SCHEMA`, filtering by `userRequirements`, max 2–3 short natural TTS-first sentences with conversational rounding and zero code-switching/placeholders/URLs) emitting compact `summary` (`facts`) + direct voice-ready `spokenSummary` (`spoken`) on `dispatcher.completed`, and compacts `TOOLS` in `systemInstruction` to name/description pairs (avoiding duplicating native `functionDeclarations` parameter schemas) so `Assistant` receives clean presentation-ready facts without token bloat, emits a clean skipped `dispatcher.completed` (`result: { skipped: true }`) when `'none'` or no grounded changes apply, and preserves in-flight/queued persistence calls (`save_*`) on vocal barge-in (`preservePersistence: true`).

## Signal Contract (`SignalType`)
### Inputs:
- `dispatcher.dispatch`: `{ requestId?, language?, purpose, context: { context, state?, tools } }`
- `dispatcher.cancel`: `{ reason?, preservePersistence? }`
- `llm.status`, `llm.session-created`, `llm.response`, `llm.error`
- `communication.changed` (`assistant.listen`, `user-data.snapshot`, `dispatcher.user-turn`, `user-data.result`, `user-data.error`, `interaction.page.result`, `interaction.page.error`, `interaction.page.map`)

### Outputs:
- `dispatcher.completed`: `{ callId, requestId?, purpose, tool, targetEvent, args, state?, result, summary, spokenSummary?, timestamp }`
- `dispatcher.failed`: `{ callId?, requestId?, purpose?, tool?, state?, operation, message, timestamp }`
- `llm.configure`, `llm.infer`, `llm.cancel`, `communication.set`

## Invariants
- Zero class fields (`UCA_NO_INSTANCE_FIELDS`), zero `async`/`await`, `Single Return`, `1 Handler = 1 Pulso` (`llmCancelEventId` -> `llmInferEventId` -> `storeDispatchEventId` -> `completedEventId` -> `failedEventId`), `constants.mts` 100% free of functions (`CONSTANTS_NO_LOGIC`), `PROMPT_KEY_VALUE_REFERENCES` without inline examples, and `types.mts` derived strictly via `z.infer` (`CODE_IN_ENGLISH`).
