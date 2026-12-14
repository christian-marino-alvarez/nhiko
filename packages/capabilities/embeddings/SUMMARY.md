# Embeddings Capability (`@nhiko/capability-embeddings`)

- **Kind**: Capability (`Capability<EmbeddingsBody>`)
- **ID**: `offscreen-embeddings`
- **Package**: `@nhiko/capability-embeddings`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/engine/offscreen.mts` (+ worker `app/offscreen/workers/embeddings.worker.mts`)
- **Scopes**: Offscreen (`./engine/offscreen`, `./offscreen`, `./constants`, `./schema`, `./types`)
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.5`, `zod`, `@huggingface/transformers` (in worker)
- **AIM**: Local semantic page-memory indexing and cosine retrieval in a single shared dedicated Web Worker with automatic cascade (`WebGPU onnx-community/embeddinggemma-300m-ONNX q4 MRL 256-d` -> `WASM CPU Xenova/multilingual-e5-small q8 384-d` -> `lexical-bm25`), `IndexedDB` v2 persistence (`nhiko_page_embeddings_v1`, stores: `pages` max 300 pages + `memories` with `by_topic` index), and configurable `remoteHost` (`__NHIKO_MODELS_BASE_URL__` for Firebase Storage / Cloudflare R2 or default Hugging Face CDN).

## Signal Contract (`SignalType`)
### Inputs:
- `embeddings.prepare`: Lazily initialize the local embeddings Web Worker and resolve the best available backend (`webgpu`, `wasm`, or `lexical`).
- `embeddings.embed`: Encode `{ requestId?, text, title?, role: 'document' | 'query' }` using the exact asymmetric strategy (`EmbeddingGemma` `task: search result | query:` / `title: ... | text:`, `multilingual-e5-small` `query:` / `passage:`, or `lexical-bm25`) and emit `{ vector, strategy }`.
- `embeddings.index`: Persist `{ requestId?, url, title, facts, tabId?, timestamp? }` into `IndexedDB` with its `strategy` descriptor and local embedding vector.
- `embeddings.search`: Query `{ requestId?, query, topK? }` over indexed pages using hybrid cosine + lexical scoring (or immediate lexical fallback while the model is downloading).
- `embeddings.clear`: Clear all indexed pages from `IndexedDB`.

### Outputs:
- `embeddings.ready`: `{ backend, modelId, dim, fallbackReason?, timestamp }`
- `embeddings.embedded`: `{ requestId?, text, role, vector, strategy: { backend, modelId, dim }, timestamp }`
- `embeddings.indexed`: `{ requestId?, url, title, backend, modelId, totalIndexed, timestamp }`
- `embeddings.results`: `{ requestId?, query, backend, modelId, hits: [{ url, title, facts, score, updatedAt }], timestamp }`
- `embeddings.cleared`: `{ cleared, timestamp }`
- `embeddings.error`: `{ requestId?, operation, message, timestamp }`

## Invariants
- Shared singleton Worker across sibling UCAs (`Brain` & `Hippocampus`): `sharedWorker`, `ACTIVE_INSTANCES`, `cachedReadyResult` (short-circuiting only non-`lexical` cached results so retries after cooldown reach the worker), and `REQUEST_OWNERS` (instance-scoped wire `requestId` `<instanceId>::<requestId>` preventing cross-UCA collisions while restoring original `requestId` to callers) live at module scope, initialized via `onInnervated()` and terminated when `ACTIVE_INSTANCES` empties in `onDenervated()` (zero class instance fields, `CAPABILITY_NO_INSTANCE_FIELDS`).
- Vector space isolation: every `IndexedDB` record stores `modelId`; cosine similarity is only evaluated when `record.modelId === activeModelId`, with automatic lexical fallback otherwise.
- Remote CDN + local MV3 runtime split & resilience: keeps `ort-wasm-simd-threaded.jsep.mjs` local (`vendor/ort-transformers/`, resolved inside dedicated Web Workers via `chrome.runtime?.getURL` with `self.location.origin` fallback so ORT never falls back to `cdn.jsdelivr.net` under MV3 `script-src 'self'`), sets `wasmEnv.numThreads = 1`, `wasmEnv.proxy = false`, and `wasmEnv.wasmPaths = { mjs: localMjsUrl, wasm: remoteWasmUrl || localWasmUrl }` while fetching `ort-wasm-simd-threaded.jsep.wasm` (`runtime/ort-transformers/`) and ONNX model artifacts from `NHIKO_MODELS_BASE_URL` (Cloudflare R2 `https://models.nhiko.com`) with persistent browser `Cache API` (`nhiko-models-v1`) and local fallback when bundled. If WebGPU and `customHost` WASM both fail, falls back once to `https://huggingface.co/` keeping cached `wasmEnv.wasmBinary`; if all neural backends fail, emits `embeddings.ready` with `backend: 'lexical'`, bounded `fallbackReason` (`<= 240` chars), and `LEXICAL_RETRY_COOLDOWN_MS = 30_000` (retryable only via `embeddings.prepare`, never on `embed`/`index`/`search`).
- Zero `console.*` (`NO_DIRECT_CONSOLE`), `1 Handler = 1 Pulso`, `NO_MIX_UPDATE_AND_PULSE`, `SINGLE_RETURN`, `MAX_BRANCH_DEPTH <= 1`, `NO_NESTED_CALL_AS_ARG`, `CONSTANTS_NO_LOGIC`, `SCHEMA_NO_LOGIC`, `TYPES_NO_LOGIC`.
