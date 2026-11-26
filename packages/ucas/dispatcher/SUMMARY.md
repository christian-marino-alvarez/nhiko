# Dispatcher UCA (`@nhiko/uca-dispatcher`)

- **Kind**: UCA (`Uca<DispatcherBody>`)
- **ID**: `offscreen-dispatcher`
- **Package**: `@nhiko/uca-dispatcher`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/engine/offscreen.mts`
- **Scopes**: Offscreen (`./engine/offscreen`, `./constants`, `./types`, `./schema`)
- **Catalogs**:
  - `Communication` (`@nhiko/capability-communication/engine/offscreen`)
  - `OffscreenLlmUca` (`@nhiko/uca-llm/engine/offscreen`)
- **AIM**: Stateless closed-loop WebMCP executor innervated by `OffscreenAssistantUca` governing **UserData** (`user-data.call`) and **InteractionPage** (`interaction.page.call`). Applies **deterministic `< 1 ms` fast-paths** (zero LLM cost) for explicit read/RAG tools (`get_requirements`, `build_user_report`, `query_advisor_knowledge`, `query_properties`, `query_appointments`, `query_favorite_pages`, `page_read_text`, `page_list_links`, `page_list_menu_items`, `page_list_form_items`) AND for pre-navigation `evaluate_user_turn` utterances (pure confirmations/start-search -> instant `'none'` no-op; unambiguous requirement replies for `minAreaM2`, `minRooms`, `minBathrooms`, `maxPrice`/`minPrice`, `operation`, `buildingType`, or bare numbers disambiguated by `previousAssistantQuestion`/`missing[0]` with zero unparsed residual tokens and verified by `sanitizeGroundedSaveRequirementsArgs` -> instant `save_requirements`). Dynamically scopes `evaluate_user_turn` tools and `ENUMS` in `buildDispatcherSystemInstruction`: during requirement collection (`!activePageTitle && missing.length > 0`) restricts tools to `save_requirements` + `get_requirements` (+ `save_user_data` only on contact hints) plus `'none'`, and pre-navigation (`!activePageTitle && !pageMap`) excludes `interaction.page` tools. Uses its isolated stateless `OffscreenLlmUca` (`intent: 'tooling'`, `useFreshClone: true`, zero model parameters — delegated to `LlmUca`, 5-block Zod `SystemPrompt` under `PROMPT_KEY_VALUE_REFERENCES`), emits a clean skipped `dispatcher.completed` (`result: { skipped: true }`) when `'none'` or no grounded changes apply, and preserves in-flight/queued persistence calls (`save_*`) on vocal barge-in (`preservePersistence: true`).

## Signal Contract (`SignalType`)
### Inputs:
- `dispatcher.dispatch`: `{ requestId?, language?, purpose, context: { context, state?, tools } }`
- `dispatcher.cancel`: `{ reason?, preservePersistence? }`
- `llm.session-created`, `llm.response`, `llm.error`
- `communication.changed` (`dispatcher.user-turn`, `user-data.result`, `user-data.error`, `interaction.page.result`, `interaction.page.error`, `interaction.page.map`)

### Outputs:
- `dispatcher.completed`: `{ callId, requestId?, purpose, tool, targetEvent, args, state?, result, summary, timestamp }`
- `dispatcher.failed`: `{ callId?, requestId?, purpose?, tool?, state?, operation, message, timestamp }`
- `llm.infer`, `llm.cancel`, `communication.set`

## Invariants
- Zero class fields (`UCA_NO_INSTANCE_FIELDS`), zero `async`/`await`, `Single Return`, `1 Handler = 1 Pulso` (`llmCancelEventId` -> `llmInferEventId` -> `storeDispatchEventId` -> `completedEventId` -> `failedEventId`), `constants.mts` 100% free of functions (`CONSTANTS_NO_LOGIC`), `PROMPT_KEY_VALUE_REFERENCES` without inline examples, and `types.mts` derived strictly via `z.infer` (`CODE_IN_ENGLISH`).
