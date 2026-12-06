# EmbeddingSearch Capability (`@nhiko/capability-embedding-search`)

- **Kind**: Capability (`Capability<EmbeddingSearchBody>`)
- **ID**: `offscreen-embedding-search`
- **Package**: `@nhiko/capability-embedding-search`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/engine/offscreen.mts`
- **Scopes**: Offscreen (`./engine/offscreen`, `./offscreen`, `./constants`, `./schema`, `./types`)
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.5`, `@nhiko/capability-embeddings`, `zod`
- **AIM**: Deterministic vector and hybrid search over `IndexedDB` page embeddings (`nhiko_page_embeddings_v1`), strictly matching the exact storage embedding strategy (`modelId`, `backend`, `dim`) used by `@nhiko/capability-embeddings` with automatic lexical fallback.

## Signal Contract (`SignalType`)
### Inputs:
- `embedding-search.query`: `{ requestId?, query, queryVector?, strategy?, topK?, minScore?, filters?: { host?, urlContains?, sinceTimestamp? } }` — scans `IndexedDB`, filters records, computes hybrid cosine + lexical score for records matching `strategy.modelId` & `dim` (or lexical fallback), and emits top-K hits.
- `embedding-search.get-stats`: `{ requestId? }` — returns total indexed pages and breakdown by `modelId`.

### Outputs:
- `embedding-search.results`: `{ requestId?, query, strategy, totalScanned, strategyMatched, hits: [{ url, title, facts, score, semanticScore, lexicalScore, modelId, updatedAt }], timestamp }`
- `embedding-search.stats`: `{ requestId?, totalPages, strategies, timestamp }`
- `embedding-search.error`: `{ requestId?, operation, message, timestamp }`

## Invariants
- Pure deterministic search executor (`CAPABILITY_PURE_API_EXECUTOR`): zero LLM calls, zero duplicate ONNX models in RAM — receives `queryVector` + `strategy` encoded by `@nhiko/capability-embeddings` using the exact same asymmetric strategy (`EmbeddingGemma` `task: search result | query:` MRL 256-d, `multilingual-e5-small` `query:` 384-d, or `lexical-bm25`).
- Zero class instance fields (`CAPABILITY_NO_INSTANCE_FIELDS`), zero `console.*` (`NO_DIRECT_CONSOLE`), `1 Handler = 1 Pulso`, `NO_MIX_UPDATE_AND_PULSE`, `SINGLE_RETURN`, `MAX_BRANCH_DEPTH <= 1`, `NO_NESTED_CALL_AS_ARG`, `CONSTANTS_NO_LOGIC`, `SCHEMA_NO_LOGIC`, `TYPES_NO_LOGIC`.
