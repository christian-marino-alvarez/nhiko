import {
  EMBEDDINGS_DEFAULT_TOP_K,
  EMBEDDINGS_IDB_NAME,
  EMBEDDINGS_IDB_STORE,
  EMBEDDINGS_LEXICAL_MODEL,
} from '@nhiko/capability-embeddings/constants';

export const EMBEDDING_SEARCH_CAPABILITY_ID = 'offscreen-embedding-search';

export const EMBEDDING_SEARCH_AIM =
  'Deterministic vector and hybrid search over IndexedDB page embeddings matching the exact storage embedding strategy (modelId, backend, dim) with lexical fallback';

export const EMBEDDING_SEARCH_IDB_NAME = EMBEDDINGS_IDB_NAME;
export const EMBEDDING_SEARCH_IDB_STORE = EMBEDDINGS_IDB_STORE;
export const EMBEDDING_SEARCH_DEFAULT_TOP_K = EMBEDDINGS_DEFAULT_TOP_K;
export const EMBEDDING_SEARCH_DEFAULT_MIN_SCORE = 0.15;
export const EMBEDDING_SEARCH_SEMANTIC_WEIGHT = 0.85;
export const EMBEDDING_SEARCH_LEXICAL_WEIGHT = 0.15;
export const EMBEDDING_SEARCH_LEXICAL_MODEL = EMBEDDINGS_LEXICAL_MODEL;

export const SignalType = {
  QUERY: 'embedding-search.query',
  GET_STATS: 'embedding-search.get-stats',

  RESULTS: 'embedding-search.results',
  STATS: 'embedding-search.stats',
  ERROR: 'embedding-search.error',
} as const;

export const DataType = {
  BODY: 'embedding-search.body',
  QUERY_PAYLOAD: 'embedding-search.query.payload',
  GET_STATS_PAYLOAD: 'embedding-search.get-stats.payload',

  RESULTS_PAYLOAD: 'embedding-search.results.payload',
  STATS_PAYLOAD: 'embedding-search.stats.payload',
  ERROR_RESULT: 'embedding-search.error.result',
} as const;

export const DEFAULT_EMBEDDING_SEARCH_BODY = {
  ready: true,
  lastResults: null,
  lastStats: null,
  lastError: null,
} as const;
