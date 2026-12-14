# Hippocampus UCA (`@nhiko/uca-hippocampus`)

- **Kind**: UCA (`Uca<HippocampusBody>`)
- **ID**: `offscreen-hippocampus`
- **Package**: `@nhiko/uca-hippocampus`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/helpers.mts`, `src/engine/offscreen.mts`
- **Scopes**: Offscreen (`./engine/offscreen`, `./constants`, `./schema`, `./types`)
- **Catalogs**: `OffscreenStreamPipeline` (`@nhiko/capability-stream-pipeline`), `OffscreenEmbeddings`, `OffscreenEmbeddingSearch`, `OffscreenLlmUca` (dedicated `local-only` / `prompt-api` synthesizer)
- **AIM**: Orchestrate 3-tier long-term cognitive memory (`tier1` identity/personality/preferences/constraints, `tier2` errors/learnings/lessons, `tier3` session/episodic context) sequentially over `@nhiko/capability-stream-pipeline` and shared IndexedDB embeddings, while maintaining an asynchronously synthesized Gemini Nano `PersonalityProfile` (`{ overridePersonality, overrideTone, overrideBehavior, activeDirectives }`) with deterministic fallback for 0ms turn injection into `Prefrontal`.

## Signal Contract (`SignalType`)
### Inputs:
- `hippocampus.hydrate`: `{ sessionId?, language?, query? }` — initializes shared embeddings worker, configures `OffscreenStreamPipeline` (`maxBuffered: 32`, `transformTimeoutMs: 20_000`, `writeTimeoutMs: 10_000`), configures `local-only` PromptApi synthesizer, and enqueues boot recall (`purpose: 'hydrate'`, `skipEmbed: true`) without waiting on ONNX/WASM model load.
- `hippocampus.remember`: `{ requestId?, id?, content, topic, importance?, confidence?, tags?, isNorm?, canonicalName?, sessionId? }` — pure stateless 1-to-1 relay that validates and enqueues a sequential `remember` op into `OffscreenStreamPipeline` (or emits `hippocampus.error` on invalid payload).
- `hippocampus.consolidate`: `{ requestId?, sessionId?, items: MemoryFeedbackItem[] }` — pure stateless 1-to-1 relay that validates and enqueues a sequential `consolidate` op into `OffscreenStreamPipeline` (`embeddings.embed` runs sequentially per text-bearing `CREATE_MEMORY`/`UPDATE_MEMORY`/`MERGE` item inside `TransformStream`).
- `hippocampus.recall`: `{ requestId?, query, sessionId?, maxTokens?, tier1Only? }` — pure stateless 1-to-1 relay that validates and enqueues a sequential `recall` op (`skipEmbed: true` when `tier1Only === true`) into `OffscreenStreamPipeline`.
- Internal `catalog()` inputs: `stream-pipeline.{process,write,drained,error}`, `embeddings.{ready,embedded,error}`, `embedding-search.{memory-stored,memory-consolidated,memory-recalled,error}`, `llm.{status,session-created,response,error}`.

### Outputs:
- `hippocampus.ready`: `{ embeddingsReady, llmAvailable, embeddingsBackend, timestamp }`
- `hippocampus.recalled`: `{ requestId?, purpose? ('hydrate' | 'turn' | 'personality'), query, tier1, tier2, tier3, tier2Formatted, tier3Formatted, queryVector?, strategy?, estimatedTokens, timestamp }` — includes computed query embedding vector/strategy (when embedded) and explicit `purpose` (`'hydrate'` on `hippocampus.hydrate`, `'turn'` on `hippocampus.recall`).
- `hippocampus.personality-updated`: `{ profile: PersonalityProfile, directivesCount, source: 'nano' | 'deterministic', timestamp }`
- `hippocampus.consolidated`: `{ requestId?, appliedCount, createdIds, updatedIds, forgottenIds, totalMemories, timestamp }`
- `hippocampus.error`: `{ requestId?, operation, message, timestamp }`
- Internal `catalog()` outputs: `stream-pipeline.{configure,enqueue,transformed,written,fail}`, `embeddings.{prepare,embed}`, `embedding-search.{memory-upsert,memory-feedback,memory-recall}`, `llm.{create-session,infer}`.

## Invariants
- **Sequential Web Streams Backpressure**: `OffscreenStreamPipeline` serializes `remember`, `consolidate`, and `recall` ops 1-in-flight via `activePipelineOp` (`TransformStream` embedding -> `WritableStream` IndexedDB dispatch). `handleRemember`, `handleConsolidate`, and `handleRecall` are pure stateless relays calling zero `updateDisposition()`, making queued operations immune to `syncCatalog()` bursts and simultaneous multi-signal emits.
- **Scoped Error Recovery & Request Isolation**: Every `embeddings.embed` call allocates a unique monotonic `activeEmbedRequestId` (`hippo_embed_*`). Only matching `activeEmbedRequestId` errors abort the active `TransformStream` stage (`stream-pipeline.fail`), and only matching `activePipelineOp.requestId` errors abort the `WritableStream` stage; unmatched `embeddings.prepare` errors emit `hippocampus.error` directly without killing unrelated active ops. Pipeline timeouts/failures clear `activePipelineOp: null`, emit `hippocampus.error` once preserving the caller's original `requestId`, and unlock the next buffered operation.
- **Decoupled Tier-1 Personality Synthesis**: Tier-1 updates from `remember`/`consolidate` enqueue a background `skipEmbed: true` (`tier1Only: true`, `purpose: 'personality'`) recall after acknowledging write completion; `memory-recalled` triggers out-of-band `llm.infer` (`LOCAL_ONLY`, `isolatedBridge: true`, `useFreshClone: true`) whenever `lastTier1Fingerprint` changes without blocking subsequent pipeline operations.
- **Anti-Replay Slot Flushing & Ordering**: `buildClearedPendingSlotsPatch()` resets all 17 transient `pending*` / `last*` slots (preserving `activePipelineOp`) at the base of every `updateDisposition()` across state-mutating handlers; `hasPendingTransientSlots(current)` flushes transient slots on `handlePipelineDrained`, `handleMemoryStored`, `handleLlmStatus`, `handleLlmSessionCreated`, and no-op completions. `@onDispositionPresent('pendingPipelineEnqueuePayload')` strictly precedes `@onDispositionPresent('pendingPipelineWrittenPayload')`, which strictly precedes `pendingSynthInferPayload` and external `last*` outputs.
- **Cascading Teardown (`denervate`)**: `public override denervate(): void` invokes `super.denervate()` before cascading `.denervate()` across `this.registry.values()` so `OffscreenStreamPipeline` timers/streams and sibling cataloged Capabilities tear down cleanly without lingering Node handles.
- Zero `async`/`await`/timers (`UCA_NO_ASYNC_OR_TIMER`), zero `console.*` (`NO_DIRECT_CONSOLE`), zero class instance fields (`UCA_NO_INSTANCE_FIELDS`), child `body: {} as HippocampusBody` (`UCA_CHILD_NON_EMPTY_BODY`), `1 Handler = 1 Pulso`, `NO_MIX_UPDATE_AND_PULSE`, `ON_DISPOSITION_UPDATE`, `SINGLE_RETURN`, `MAX_BRANCH_DEPTH <= 1`, `NO_NESTED_CALL_AS_ARG`, `SINGLE_CALL_SITE_AFTER_BRANCH`.
