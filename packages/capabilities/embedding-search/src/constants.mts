import {
  EMBEDDINGS_DEFAULT_TOP_K,
  EMBEDDINGS_IDB_NAME,
  EMBEDDINGS_IDB_STORE,
  EMBEDDINGS_IDB_VERSION,
  EMBEDDINGS_LEXICAL_MODEL,
  EMBEDDINGS_MEMORIES_BY_TOPIC_INDEX,
  EMBEDDINGS_MEMORIES_IDB_STORE,
} from '@nhiko/capability-embeddings/constants';

export const EMBEDDING_SEARCH_CAPABILITY_ID = 'offscreen-embedding-search';

export const EMBEDDING_SEARCH_AIM =
  'Read and score persisted page embeddings and 3-tier cognitive memories from IndexedDB using exact strategy matching, lexical fallback, deduplication, and activation competition';

export const EMBEDDING_SEARCH_IDB_NAME = EMBEDDINGS_IDB_NAME;
export const EMBEDDING_SEARCH_IDB_VERSION = EMBEDDINGS_IDB_VERSION;
export const EMBEDDING_SEARCH_IDB_STORE = EMBEDDINGS_IDB_STORE;
export const EMBEDDING_SEARCH_MEMORIES_STORE = EMBEDDINGS_MEMORIES_IDB_STORE;
export const EMBEDDING_SEARCH_MEMORIES_BY_TOPIC = EMBEDDINGS_MEMORIES_BY_TOPIC_INDEX;
export const EMBEDDING_SEARCH_DEFAULT_TOP_K = EMBEDDINGS_DEFAULT_TOP_K;
export const EMBEDDING_SEARCH_DEFAULT_MIN_SCORE = 0.15;
export const EMBEDDING_SEARCH_SEMANTIC_WEIGHT = 0.85;
export const EMBEDDING_SEARCH_LEXICAL_WEIGHT = 0.15;
export const EMBEDDING_SEARCH_LEXICAL_MODEL = EMBEDDINGS_LEXICAL_MODEL;

export const MEMORY_DOMAINS = [
  'identity',
  'self',
  'preferences',
  'constraint',
  'error',
  'learning',
  'lessons',
  'session',
  'episodic',
  'context',
] as const;

export const MEMORY_TIER1_DOMAINS = ['identity', 'self', 'preferences', 'constraint'] as const;
export const MEMORY_TIER2_DOMAINS = ['error', 'learning', 'lessons'] as const;
export const MEMORY_TIER3_DOMAINS = ['session', 'episodic', 'context'] as const;

export const MEMORY_TIERS = ['tier1', 'tier2', 'tier3'] as const;

export const MEMORY_FEEDBACK_ACTIONS = [
  'CREATE_MEMORY',
  'UPDATE_MEMORY',
  'REINFORCE',
  'WEAKEN',
  'FORGET',
  'MERGE',
] as const;

export const MEMORY_TIER_QUOTAS = {
  tier1: 6,
  tier2: 4,
  tier3: 6,
} as const;

export const MEMORY_TIER_MIN_SCORES = {
  tier1: 0.15,
  tier2: 0.25,
  tier3: 0.35,
} as const;

export const MEMORY_TOPIC_CAPS = {
  identity: 60,
  self: 40,
  preferences: 60,
  constraint: 40,
  error: 80,
  learning: 80,
  lessons: 80,
  session: 80,
  episodic: 80,
  context: 80,
} as const;

export const MEMORY_DEDUPE_COSINE_THRESHOLD = 0.88;
export const MEMORY_DEDUPE_LEXICAL_THRESHOLD = 0.72;
export const MEMORY_DEDUPE_LEXICAL_MIN_TOKENS = 4;
export const MEMORY_MAX_TOKENS_DEFAULT = 700;
export const MEMORY_FORGET_MIN_IMPORTANCE = 0.08;
export const MEMORY_SUPERSEDE_OVERLAP_THRESHOLD = 0.4;
export const MEMORY_BUDGET_DEDUPE_THRESHOLD = 0.5;
export const MEMORY_TIER1_WINDOW_HOURS = 12;
export const MEMORY_OTHER_WINDOW_HOURS = 36;

export const SignalType = {
  QUERY: 'embedding-search.query',
  GET_STATS: 'embedding-search.get-stats',
  MEMORY_UPSERT: 'embedding-search.memory-upsert',
  MEMORY_FEEDBACK: 'embedding-search.memory-feedback',
  MEMORY_RECALL: 'embedding-search.memory-recall',

  RESULTS: 'embedding-search.results',
  STATS: 'embedding-search.stats',
  MEMORY_STORED: 'embedding-search.memory-stored',
  MEMORY_CONSOLIDATED: 'embedding-search.memory-consolidated',
  MEMORY_RECALLED: 'embedding-search.memory-recalled',
  ERROR: 'embedding-search.error',
} as const;

export const DataType = {
  BODY: 'embedding-search.body',
  QUERY_PAYLOAD: 'embedding-search.query.payload',
  GET_STATS_PAYLOAD: 'embedding-search.get-stats.payload',
  MEMORY_UPSERT_PAYLOAD: 'embedding-search.memory-upsert.payload',
  MEMORY_FEEDBACK_PAYLOAD: 'embedding-search.memory-feedback.payload',
  MEMORY_RECALL_PAYLOAD: 'embedding-search.memory-recall.payload',

  RESULTS_PAYLOAD: 'embedding-search.results.payload',
  STATS_PAYLOAD: 'embedding-search.stats.payload',
  MEMORY_STORED_RESULT: 'embedding-search.memory-stored.result',
  MEMORY_CONSOLIDATED_RESULT: 'embedding-search.memory-consolidated.result',
  MEMORY_RECALLED_RESULT: 'embedding-search.memory-recalled.result',
  ERROR_RESULT: 'embedding-search.error.result',
} as const;

export const DEFAULT_EMBEDDING_SEARCH_BODY = {
  ready: false,
  lastResults: null,
  lastStats: null,
  lastMemoryStored: null,
  lastMemoryConsolidated: null,
  lastMemoryRecalled: null,
  lastError: null,
};
