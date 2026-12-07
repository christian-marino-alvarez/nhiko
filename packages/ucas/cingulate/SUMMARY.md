# Cingulate UCA (`@nhiko/uca-cingulate`)

- **Kind**: UCA (`Uca<CingulateBody>`)
- **ID**: `offscreen-cingulate`
- **Package**: `@nhiko/uca-cingulate`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/engine/offscreen.mts`
- **Scopes**: Offscreen (`./engine/offscreen`, `./constants`, `./schema`, `./types`)
- **Catalogs**: `OffscreenLlmUca` (dedicated `local-only` / `prompt-api` evaluator)
- **AIM**: Execute asynchronous background Gemini Nano metacognition over trusted internal execution episodes (`turn_completed`, `brain_completed`, `brain_failed`, `user_preference`) to detect recurring tool failures, record reusable navigation/task lessons, reinforce or weaken recalled memories, and capture durable user tone/personality preferences for `Hippocampus`.

## Signal Contract (`SignalType`)
### Inputs:
- `cingulate.configure`: `{ sessionId?, language?, minConfidence? }` — initializes the dedicated `local-only` PromptApi evaluator instance and confidence threshold (`0.65` default).
- `cingulate.evaluate`: `{ event, sessionId?, language?, userMessage?, assistantSpeech?, toolName?, toolOk?, toolSummary?, errorMessage?, hostname?, recalledMemoryIds? }` — evaluates trusted turn/tool telemetry (cooldown `2500 ms` bypassed on `brain_failed` and `user_preference`) using Gemini Nano or deterministic error fallback.
- `cingulate.cancel`: `{ reason? }` — aborts any in-flight evaluation cleanly.

### Outputs:
- `cingulate.ready`: `{ llmAvailable, timestamp }`
- `cingulate.feedback`: `{ sessionId?, event, source: 'nano' | 'deterministic', items: MemoryFeedbackItem[], timestamp }` — filtered high-confidence (`>= minConfidence`) actions forwarded by `Assistant` to `hippocampus.consolidate`.
- `cingulate.error`: `{ operation, message, timestamp }`

## Invariants
- Indirect prompt injection guard: accepts ONLY trusted internal signals (turn utterances, tool name/ok/summary/errorMessage, hostname, `recalledMemoryIds`) — never raw scraped web DOM text.
- Zero `helpers.mts`, zero `async`/`await`/timers (`UCA_NO_ASYNC_OR_TIMER`), zero `console.*` (`NO_DIRECT_CONSOLE`), zero class instance fields (`UCA_NO_INSTANCE_FIELDS`), child `body: {} as CingulateBody` (`UCA_CHILD_NON_EMPTY_BODY`).
- Isolated from user-facing Firebase AI inference (`LlmRoutingPolicy.LOCAL_ONLY`, `isolatedBridge: true` via atomic `llm.create-session` -> `prompt-api` only without altering `nhiko:hybrid:runtime-status`), marking `llmAvailable: true` on `llm.session-created` or `llm.status { status: 'ready' }` / `promptApiStatus === 'readily'`, normalizing Nano items individually (stripping `null` fields, coercing `UPDATE_MEMORY` without valid `targetId` to `CREATE_MEMORY`, falling back to `CINGULATE_DEFAULT_TOPIC_BY_EVENT` when `topic` is out-of-enum, and passing `ActiveMemoryIds: none (use CREATE_MEMORY only)` when empty), and falling back to `buildDeterministicFallbackItems` whenever `brain_failed` yields empty/low-confidence Nano items so execution errors always consolidate into `Hippocampus`.
- Pure native decorators (`@onDispositionPresent` on semantic payloads, zero synthetic `*EventId` counters), `1 Handler = 1 Pulso`, `NO_MIX_UPDATE_AND_PULSE`, `SINGLE_RETURN`, `MAX_BRANCH_DEPTH <= 1`, `NO_NESTED_CALL_AS_ARG`, `SINGLE_CALL_SITE_AFTER_BRANCH`.
