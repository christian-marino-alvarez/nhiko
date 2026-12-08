# Cingulate UCA (`@nhiko/uca-cingulate`)

- **Kind**: UCA (`Uca<CingulateBody>`)
- **ID**: `offscreen-cingulate`
- **Package**: `@nhiko/uca-cingulate`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/engine/offscreen.mts`
- **Scopes**: Offscreen (`./engine/offscreen`, `./constants`, `./schema`, `./types`)
- **Catalogs**: `OffscreenLlmUca` (dedicated `local-only` / `prompt-api` evaluator)
- **AIM**: Execute asynchronous background Gemini Nano metacognition over trusted internal execution episodes (`turn_completed`, `brain_completed`, `brain_failed`, `user_preference`) and consolidate durable learnings or errors into `Hippocampus`.

## Signal Contract (`SignalType`)
### Inputs:
- `cingulate.configure`: `{ sessionId?, language?, minConfidence? }` — initializes the dedicated `local-only` PromptApi evaluator.
- `cingulate.evaluate`: `{ event, sessionId?, language?, userMessage?, assistantSpeech?, toolName?, toolOk?, toolSummary?, errorMessage?, hostname?, recalledMemoryIds? }` — evaluates trusted turn/tool telemetry uniformly (uniform cooldown `2500 ms` when idle + single-slot `pendingEvalPayload` buffer while evaluating; stale `isEvaluating` lock recovers automatically after `CINGULATE_EVAL_STALE_MS = 25_000 ms` if local Nano hangs) using Gemini Nano without event-specific deterministic fallbacks.
- `cingulate.cancel`: `{ reason? }` — aborts any in-flight evaluation cleanly.

### Outputs:
- `cingulate.ready`: `{ llmAvailable, timestamp }`
- `cingulate.feedback`: `{ sessionId?, event, source: 'nano' | 'deterministic', items: MemoryFeedbackItem[], timestamp }` — filtered high-confidence (`>= minConfidence`) actions forwarded by `Assistant` to `hippocampus.consolidate`.
- `cingulate.error`: `{ operation, message, timestamp }`

## Invariants
- Indirect prompt injection guard: accepts ONLY trusted internal signals (turn utterances, tool name/ok/summary/errorMessage, hostname, `recalledMemoryIds`) — never raw scraped web DOM text.
- Zero `helpers.mts`, zero `async`/`await`/timers (`UCA_NO_ASYNC_OR_TIMER`), zero `console.*` (`NO_DIRECT_CONSOLE`), zero class instance fields (`UCA_NO_INSTANCE_FIELDS`), child `body: {} as CingulateBody` (`UCA_CHILD_NON_EMPTY_BODY`).
- Isolated from user-facing Firebase AI inference (`LlmRoutingPolicy.LOCAL_ONLY`, `isolatedBridge: true`), clearing stale `lastFeedback` across unrelated updates.
- Pure native decorators (`@onDispositionPresent` on semantic payloads, zero synthetic `*EventId` counters), `1 Handler = 1 Pulso`, `NO_MIX_UPDATE_AND_PULSE`, `SINGLE_RETURN`, `MAX_BRANCH_DEPTH <= 1`, `NO_NESTED_CALL_AS_ARG`, `SINGLE_CALL_SITE_AFTER_BRANCH`.
