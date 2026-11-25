# Dispatcher UCA (`@nhiko/uca-dispatcher`)

- **Kind**: UCA (`Uca<DispatcherBody>`)
- **ID**: `offscreen-dispatcher`
- **Package**: `@nhiko/uca-dispatcher`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/engine/offscreen.mts`
- **Scopes**: Offscreen (`./engine/offscreen`, `./constants`, `./types`, `./schema`)
- **Catalogs**:
  - `Communication` (`@nhiko/capability-communication/engine/offscreen`)
  - `OffscreenLlmUca` (`@nhiko/uca-llm/engine/offscreen`)
- **AIM**: Stateless closed-loop WebMCP executor innervated by `OffscreenAssistantUca` governing **UserData** (`user-data.call`). Applies **deterministic `< 1 ms` fast-paths** (zero LLM cost) for explicit read/RAG tools (`get_requirements`, `build_user_report`, `query_advisor_knowledge`, `query_properties`, `query_appointments`, `query_favorite_pages`), and uses its isolated stateless `OffscreenLlmUca` (`intent: 'tooling'`, `useFreshClone: true`, zero model parameters — delegated to `LlmUca`, 5-block Zod `SystemPrompt` under `PROMPT_KEY_VALUE_REFERENCES`) with a `'none'` no-op option on multi-tool turn evaluation (`evaluate_user_turn`) so pure conversational Q&A skips cleanly without side effects. Resolves short user replies cleanly using `{ previousAssistantQuestion, userMessage, assistantSpeech, missing }`, grounds `save_requirements` strictly against `userMessage` via `sanitizeGroundedSaveRequirementsArgs`, emits a clean skipped `dispatcher.completed` (`result: { skipped: true }`) when `'none'` or no grounded changes apply, and preserves in-flight/queued persistence calls (`save_*`) on vocal barge-in (`preservePersistence: true`).

## Signal Contract (`SignalType`)
### Inputs:
- `dispatcher.dispatch`: `{ requestId?, language?, purpose, context: { context, state?, tools } }`
- `dispatcher.cancel`: `{ reason?, preservePersistence? }`
- `llm.session-created`, `llm.response`, `llm.error`
- `communication.changed` (`dispatcher.user-turn`, `user-data.result`, `user-data.error`)

### Outputs:
- `dispatcher.completed`: `{ callId, requestId?, purpose, tool, targetEvent, args, state?, result, summary, timestamp }`
- `dispatcher.failed`: `{ callId?, requestId?, purpose?, tool?, state?, operation, message, timestamp }`
- `llm.infer`, `llm.cancel`, `communication.set`

## Invariants
- Zero class fields (`UCA_NO_INSTANCE_FIELDS`), zero `async`/`await`, `Single Return`, `1 Handler = 1 Pulso` (`llmCancelEventId` -> `llmInferEventId` -> `storeDispatchEventId` -> `completedEventId` -> `failedEventId`), `constants.mts` 100% free of functions (`CONSTANTS_NO_LOGIC`), `PROMPT_KEY_VALUE_REFERENCES` without inline examples, and `types.mts` derived strictly via `z.infer` (`CODE_IN_ENGLISH`).
