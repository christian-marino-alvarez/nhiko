export const EMBEDDINGS_CAPABILITY_ID = 'offscreen-embeddings';

export const EMBEDDINGS_AIM =
  'Local semantic page-memory indexing and cosine retrieval in a dedicated Web Worker with WebGPU EmbeddingGemma, WASM CPU multilingual-e5-small fallback, lexical fallback, and IndexedDB persistence';

export const EMBEDDINGS_WORKER_PATH = 'app/offscreen/workers/embeddings.worker.js';

export const EMBEDDINGS_WEBGPU_MODEL = 'onnx-community/embeddinggemma-300m-ONNX';
export const EMBEDDINGS_WEBGPU_DIM = 256;

export const EMBEDDINGS_WASM_MODEL = 'Xenova/multilingual-e5-small';
export const EMBEDDINGS_WASM_DIM = 384;

export const EMBEDDINGS_LEXICAL_MODEL = 'lexical-bm25';

export const EMBEDDINGS_IDB_NAME = 'nhiko_page_embeddings_v1';
export const EMBEDDINGS_IDB_VERSION = 2;
export const EMBEDDINGS_IDB_STORE = 'pages';
export const EMBEDDINGS_MEMORIES_IDB_STORE = 'memories';
export const EMBEDDINGS_MEMORIES_BY_TOPIC_INDEX = 'by_topic';
export const EMBEDDINGS_MAX_STORED_PAGES = 300;
export const EMBEDDINGS_DEFAULT_TOP_K = 5;

export const EMBEDDINGS_BACKENDS = ['webgpu', 'wasm', 'lexical'] as const;
export const EMBEDDINGS_EMBED_ROLES = ['document', 'query'] as const;

export const SignalType = {
  PREPARE: 'embeddings.prepare',
  EMBED: 'embeddings.embed',
  INDEX: 'embeddings.index',
  SEARCH: 'embeddings.search',
  CLEAR: 'embeddings.clear',

  READY: 'embeddings.ready',
  EMBEDDED: 'embeddings.embedded',
  INDEXED: 'embeddings.indexed',
  RESULTS: 'embeddings.results',
  CLEARED: 'embeddings.cleared',
  ERROR: 'embeddings.error',
} as const;

export const DataType = {
  BODY: 'embeddings.body',
  PREPARE_PAYLOAD: 'embeddings.prepare.payload',
  EMBED_PAYLOAD: 'embeddings.embed.payload',
  INDEX_PAYLOAD: 'embeddings.index.payload',
  SEARCH_PAYLOAD: 'embeddings.search.payload',
  CLEAR_PAYLOAD: 'embeddings.clear.payload',

  READY_RESULT: 'embeddings.ready.result',
  EMBEDDED_RESULT: 'embeddings.embedded.result',
  INDEXED_RESULT: 'embeddings.indexed.result',
  RESULTS_PAYLOAD: 'embeddings.results.payload',
  CLEARED_RESULT: 'embeddings.cleared.result',
  ERROR_RESULT: 'embeddings.error.result',
} as const;

export const DEFAULT_EMBEDDINGS_BODY = {
  ready: false,
  backend: 'lexical' as const,
  modelId: EMBEDDINGS_LEXICAL_MODEL,
  lastReady: null,
  lastEmbedded: null,
  lastIndexed: null,
  lastResults: null,
  lastCleared: null,
  lastError: null,
} as const;
