# Embedding Search Capability (`@nhiko/capability-embedding-search`)

- **Kind**: Capability (`Capability<EmbeddingSearchBody>`)
- **ID**: `offscreen-embedding-search`
- **Package**: `@nhiko/capability-embedding-search`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/engine/offscreen.mts`
- **Scopes**: Offscreen (`./engine/offscreen`, `./offscreen`, `./constants`, `./schema`, `./types`)
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.5`, `@nhiko/capability-embeddings`, `zod`
- **AIM**: Deterministic `IndexedDB` v2 (`nhiko_page_embeddings_v1`) storage, cosine + lexical scoring, and 3-tier isolated activation competition over both persisted page embeddings (`pages`) and long-term cognitive memories (`memories` store with `by_topic` index).

## Signal Contract (`SignalType`)
### Inputs:
- `embedding-search.query`: `{ requestId?, query, queryVector?, strategy?, topK?, minScore?, filters? }` — rank persisted `pages` matching the exact storage strategy (`record.modelId === strategy.modelId`) with automatic lexical fallback.
- `embedding-search.get-stats`: `{ requestId? }` — inspect total indexed pages and breakdown by `modelId`.
- `embedding-search.memory-upsert`: `{ requestId?, id?, content, topic, importance?, confidence?, vector?, strategy?, tags?, isNorm?, canonicalName?, sessionId? }` — upsert a cognitive memory into `memories` with cosine deduplication (`>= 0.88`), symmetric Jaccard lexical deduplication (`>= 0.72` with `>= 4` unique normalized tokens on both sides when vectors cannot be compared), and per-topic eviction caps.
- `embedding-search.memory-feedback`: `{ requestId?, sessionId?, items: [{ action: 'CREATE_MEMORY' | 'UPDATE_MEMORY' | 'REINFORCE' | 'WEAKEN' | 'FORGET' | 'MERGE', ... }] }` — execute batch metacognitive memory consolidation operations atomically.
- `embedding-search.memory-recall`: `{ requestId?, query, queryVector?, strategy?, sessionId?, maxTokens?, tier1Only?, topKOverrides? }` — run isolated 3-tier activation competition (`tier1` quotas=6 minScore=0.15 `identity|self|preferences|constraint`; `tier2` quotas=4 minScore=0.25 `error|learning|lessons`; `tier3` quotas=6 minScore=0.35 `session|episodic|context`) with Tier-1 temporal superseding, semantic dedupe, and token budgeting.

### Outputs:
- `embedding-search.results`: `{ requestId?, query, strategy, totalScanned, strategyMatched, hits, timestamp }`
- `embedding-search.stats`: `{ requestId?, totalPages, strategies, timestamp }`
- `embedding-search.memory-stored`: `{ requestId?, record, deduplicated, totalMemories, timestamp }`
- `embedding-search.memory-consolidated`: `{ requestId?, appliedCount, createdIds, updatedIds, forgottenIds, totalMemories, timestamp }`
- `embedding-search.memory-recalled`: `{ requestId?, query, tier1, tier2, tier3, totalScanned, estimatedTokens, timestamp }`
- `embedding-search.error`: `{ requestId?, operation, message, timestamp }`

## Invariants
- Zero helper files (`helpers.mts` omitted); zero `console.*` (`NO_DIRECT_CONSOLE`); zero class instance fields (`CAPABILITY_NO_INSTANCE_FIELDS`).
- Strategy & vector space isolation: cosine similarity only fires when `record.modelId === strategy.modelId` and vector dimensions match; when vector comparison is unavailable within the same `topic`, symmetric Jaccard token overlap (`MEMORY_DEDUPE_LEXICAL_THRESHOLD = 0.72`, `MEMORY_DEDUPE_LEXICAL_MIN_TOKENS = 4`) deduplicates near-paraphrases without letting short texts overwrite richer memories.
- Tier-1 temporal superseding resolves conflicting `identity|self|preferences|constraint` memories without touching Tier 2 (`error|learning|lessons`) or Tier 3 (`session|episodic|context`).
- `1 Handler = 1 Pulso`, `NO_MIX_UPDATE_AND_PULSE`, `SINGLE_RETURN`, `MAX_BRANCH_DEPTH <= 1`, `NO_NESTED_CALL_AS_ARG`, `CONSTANTS_NO_LOGIC`, `SCHEMA_NO_LOGIC`, `TYPES_NO_LOGIC`.
