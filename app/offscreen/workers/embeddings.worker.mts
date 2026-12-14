import { env, pipeline } from '@huggingface/transformers';
import {
  EMBEDDINGS_DEFAULT_TOP_K,
  EMBEDDINGS_IDB_NAME,
  EMBEDDINGS_IDB_STORE,
  EMBEDDINGS_IDB_VERSION,
  EMBEDDINGS_LEXICAL_MODEL,
  EMBEDDINGS_MAX_STORED_PAGES,
  EMBEDDINGS_MEMORIES_BY_TOPIC_INDEX,
  EMBEDDINGS_MEMORIES_IDB_STORE,
  EMBEDDINGS_WASM_DIM,
  EMBEDDINGS_WASM_MODEL,
  EMBEDDINGS_WEBGPU_DIM,
  EMBEDDINGS_WEBGPU_MODEL,
} from '@nhiko/capability-embeddings/constants';
import type {
  EmbeddingsBackend,
  EmbeddingsEmbedPayload,
  EmbeddingsIndexPayload,
  EmbeddingsSearchHit,
  EmbeddingsSearchPayload,
  EmbeddingsStrategy,
} from '@nhiko/capability-embeddings/types';

declare const __NHIKO_MODELS_BASE_URL__: string | undefined;

interface StoredPageRecord {
  url: string;
  title: string;
  facts: string;
  modelId: string;
  strategy?: EmbeddingsStrategy;
  vector: number[] | null;
  updatedAt: number;
}

type FeatureExtractorFn = (
  input: string,
  options?: { pooling?: string; normalize?: boolean },
) => Promise<{ data: Float32Array | number[] }>;

type WorkerInputMessage =
  | { type: 'prepare' }
  | { type: 'embed'; payload: EmbeddingsEmbedPayload }
  | { type: 'index'; payload: EmbeddingsIndexPayload }
  | { type: 'search'; payload: EmbeddingsSearchPayload }
  | { type: 'clear' };

export interface OnnxWasmEnv {
  numThreads?: number;
  proxy?: boolean;
  wasmPaths?: string | { mjs?: string; wasm?: string };
  wasmBinary?: Uint8Array;
}

export interface BackendLoadResult {
  loaded: boolean;
  error?: string;
}

export const LEXICAL_RETRY_COOLDOWN_MS = 30_000;
const FALLBACK_REASON_MAX_LENGTH = 240;
const HUGGINGFACE_REMOTE_HOST = 'https://huggingface.co/';

let activeBackend: EmbeddingsBackend = 'lexical';
let activeModelId: string = EMBEDDINGS_LEXICAL_MODEL;
let activeDim = 0;
let extractor: FeatureExtractorFn | null = null;
let initPromise: Promise<void> | null = null;
let lastFailureAt = 0;
let lastFallbackReason: string | undefined;

const MODELS_CACHE_NAME = 'nhiko-models-v1';

async function fetchUncachedBinary(url: string, cache: Cache | null): Promise<ArrayBuffer> {
  const resp = await fetch(url);
  if (!resp.ok) {
    throw new Error(`Model runtime fetch failed (${resp.status}): ${url}`);
  }
  if (cache) {
    await cache.put(url, resp.clone());
  }
  return await resp.arrayBuffer();
}

async function fetchCachedBinary(url: string): Promise<ArrayBuffer> {
  const cache = typeof caches !== 'undefined' ? await caches.open(MODELS_CACHE_NAME) : null;
  const cached = cache ? await cache.match(url) : undefined;
  let buffer: ArrayBuffer;
  if (cached && cached.ok) {
    buffer = await cached.arrayBuffer();
  } else {
    buffer = await fetchUncachedBinary(url, cache);
  }
  return buffer;
}

async function tryFetchWasmBuffer(url: string, useCache: boolean): Promise<ArrayBuffer | null> {
  let buffer: ArrayBuffer | null = null;
  try {
    if (useCache) {
      buffer = await fetchCachedBinary(url);
    } else {
      const resp = await fetch(url);
      buffer = resp.ok ? await resp.arrayBuffer() : null;
    }
  } catch {
    buffer = null;
  }
  return buffer;
}

async function resolveJsepWasmBinary(customHost: string, localWasmUrl: string): Promise<Uint8Array | null> {
  const remoteWasmUrl = customHost
    ? `${customHost}/runtime/ort-transformers/ort-wasm-simd-threaded.jsep.wasm`
    : '';
  let buffer: ArrayBuffer | null = null;
  if (remoteWasmUrl) {
    buffer = await tryFetchWasmBuffer(remoteWasmUrl, true);
  }
  if (!buffer && localWasmUrl) {
    buffer = await tryFetchWasmBuffer(localWasmUrl, false);
  }
  return buffer ? new Uint8Array(buffer) : null;
}

function resolveExtensionAssetUrl(relativePath: string): string {
  const runtimeApi = typeof chrome !== 'undefined' ? chrome.runtime : undefined;
  const normalized = relativePath.replace(/^\/+/, '');
  let resolved = '';
  if (runtimeApi?.getURL) {
    resolved = runtimeApi.getURL(normalized);
  } else if (typeof self !== 'undefined' && self.location?.origin && self.location.origin !== 'null') {
    resolved = new URL(normalized, `${self.location.origin}/`).href;
  }
  return resolved;
}

export async function configureOnnxWasmEnv(
  wasmEnv: OnnxWasmEnv,
  customHost: string,
): Promise<void> {
  wasmEnv.numThreads = 1;
  wasmEnv.proxy = false;
  const localMjsUrl = resolveExtensionAssetUrl('vendor/ort-transformers/ort-wasm-simd-threaded.jsep.mjs');
  const localWasmUrl = resolveExtensionAssetUrl('vendor/ort-transformers/ort-wasm-simd-threaded.jsep.wasm');
  const remoteWasmUrl = customHost
    ? `${customHost}/runtime/ort-transformers/ort-wasm-simd-threaded.jsep.wasm`
    : '';
  const wasmUrl = remoteWasmUrl || localWasmUrl;
  if (localMjsUrl || remoteWasmUrl || localWasmUrl) {
    wasmEnv.wasmPaths = { mjs: localMjsUrl, wasm: wasmUrl };
  }
  const wasmBinary = wasmEnv.wasmBinary ?? (await resolveJsepWasmBinary(customHost, localWasmUrl));
  if (wasmBinary) {
    wasmEnv.wasmBinary = wasmBinary;
  }
}

function resolveCustomModelsHost(): string {
  const globalHost = (globalThis as { __NHIKO_MODELS_BASE_URL__?: unknown }).__NHIKO_MODELS_BASE_URL__;
  const definedHost = typeof __NHIKO_MODELS_BASE_URL__ === 'string' ? __NHIKO_MODELS_BASE_URL__ : '';
  const rawHost = (definedHost || (typeof globalHost === 'string' ? globalHost : '')).trim();
  return rawHost.replace(/\/+$/, '');
}

async function configureTransformersEnv(): Promise<string> {
  env.allowLocalModels = false;
  env.useBrowserCache = true;
  env.useWasmCache = false;
  const customHost = resolveCustomModelsHost();
  if (customHost) {
    env.remoteHost = `${customHost}/`;
  }
  const wasmEnv = env.backends?.onnx?.wasm as OnnxWasmEnv | undefined;
  if (wasmEnv) {
    await configureOnnxWasmEnv(wasmEnv, customHost);
  }
  return customHost;
}

async function hasWebGpuAdapter(): Promise<boolean> {
  let available = false;
  try {
    const gpu = (navigator as unknown as { gpu?: { requestAdapter?: () => Promise<unknown> } }).gpu;
    const adapter = gpu?.requestAdapter ? await gpu.requestAdapter() : null;
    available = Boolean(adapter);
  } catch {
    available = false;
  }
  return available;
}

function formatErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  return raw.replace(/\s+/g, ' ').trim().slice(0, 120);
}

function buildFallbackReason(errors: string[]): string {
  const combined = errors.join(' | ').trim();
  const reason = combined || 'Neural embeddings unavailable';
  return reason.slice(0, FALLBACK_REASON_MAX_LENGTH);
}

async function tryLoadWebGpuModel(
  pipelineLoader: typeof pipeline = pipeline,
): Promise<BackendLoadResult> {
  let result: BackendLoadResult = { loaded: false };
  try {
    const fn = (await pipelineLoader('feature-extraction', EMBEDDINGS_WEBGPU_MODEL, {
      device: 'webgpu',
      dtype: 'q4',
    })) as unknown as FeatureExtractorFn;
    extractor = fn;
    activeBackend = 'webgpu';
    activeModelId = EMBEDDINGS_WEBGPU_MODEL;
    activeDim = EMBEDDINGS_WEBGPU_DIM;
    result = { loaded: true };
  } catch (err) {
    result = { loaded: false, error: formatErrorMessage(err) };
  }
  return result;
}

async function tryLoadWasmModel(
  pipelineLoader: typeof pipeline = pipeline,
): Promise<BackendLoadResult> {
  let result: BackendLoadResult = { loaded: false };
  try {
    const fn = (await pipelineLoader('feature-extraction', EMBEDDINGS_WASM_MODEL, {
      device: 'wasm',
      dtype: 'q8',
    })) as unknown as FeatureExtractorFn;
    extractor = fn;
    activeBackend = 'wasm';
    activeModelId = EMBEDDINGS_WASM_MODEL;
    activeDim = EMBEDDINGS_WASM_DIM;
    result = { loaded: true };
  } catch (err) {
    result = { loaded: false, error: formatErrorMessage(err) };
  }
  return result;
}

async function attemptModelLoad(
  label: string,
  loader: () => Promise<BackendLoadResult>,
  errors: string[],
): Promise<boolean> {
  const result = await loader();
  if (!result.loaded && result.error) {
    errors.push(`${label}: ${result.error}`);
  }
  return result.loaded;
}

function finalizeInitialization(loaded: boolean, errors: string[]): void {
  if (loaded) {
    lastFailureAt = 0;
    lastFallbackReason = undefined;
  } else {
    extractor = null;
    activeBackend = 'lexical';
    activeModelId = EMBEDDINGS_LEXICAL_MODEL;
    activeDim = 0;
    lastFailureAt = Date.now();
    initPromise = null;
    lastFallbackReason = buildFallbackReason(errors);
  }
}

function postReadyMessage(): void {
  const payload: Record<string, unknown> = {
    backend: activeBackend,
    modelId: activeModelId,
    dim: activeDim,
    timestamp: Date.now(),
  };
  if (activeBackend === 'lexical' && lastFallbackReason) {
    payload.fallbackReason = lastFallbackReason;
  }
  if (typeof self !== 'undefined' && typeof self.postMessage === 'function') {
    self.postMessage({ type: 'ready', payload });
  }
}

async function runModelInitialization(pipelineLoader: typeof pipeline): Promise<void> {
  const customHost = await configureTransformersEnv();
  const canUseWebGpu = await hasWebGpuAdapter();
  const errors: string[] = [];
  let loaded = false;

  if (canUseWebGpu) {
    loaded = await attemptModelLoad('webgpu', () => tryLoadWebGpuModel(pipelineLoader), errors);
  }
  if (!loaded) {
    loaded = await attemptModelLoad('wasm', () => tryLoadWasmModel(pipelineLoader), errors);
  }
  if (!loaded && customHost) {
    env.remoteHost = HUGGINGFACE_REMOTE_HOST;
    loaded = await attemptModelLoad('hf-wasm', () => tryLoadWasmModel(pipelineLoader), errors);
  }

  finalizeInitialization(loaded, errors);
  postReadyMessage();
}

export async function ensureModelInitialized(
  allowRetry = false,
  pipelineLoader: typeof pipeline = pipeline,
): Promise<void> {
  const now = Date.now();
  const canRetryLexical =
    allowRetry && lastFailureAt > 0 && now - lastFailureAt >= LEXICAL_RETRY_COOLDOWN_MS;
  const isInitialAttempt = !initPromise && lastFailureAt === 0;
  if (isInitialAttempt || canRetryLexical) {
    initPromise = runModelInitialization(pipelineLoader);
  }
  if (initPromise) {
    await initPromise;
  } else if (allowRetry) {
    postReadyMessage();
  }
}

export function resetEmbeddingsWorkerForTests(): void {
  activeBackend = 'lexical';
  activeModelId = EMBEDDINGS_LEXICAL_MODEL;
  activeDim = 0;
  extractor = null;
  initPromise = null;
  lastFailureAt = 0;
  lastFallbackReason = undefined;
}

function normalizeVector(raw: Float32Array | number[], targetDim: number): number[] {
  const sliced = Array.from(raw).slice(0, targetDim);
  let normSq = 0;
  for (const value of sliced) {
    normSq += value * value;
  }
  const norm = Math.sqrt(normSq);
  return norm > 0 ? sliced.map((value) => value / norm) : sliced;
}

function formatModelInput(text: string, isQuery: boolean, title?: string): string {
  const clean = text.trim().slice(0, 2_000);
  const cleanTitle = (title ?? '').trim().slice(0, 200);
  let formatted = clean;
  if (activeModelId === EMBEDDINGS_WEBGPU_MODEL) {
    formatted = isQuery
      ? `task: search result | query: ${clean}`
      : `title: ${cleanTitle || 'none'} | text: ${clean}`;
  } else if (activeModelId === EMBEDDINGS_WASM_MODEL) {
    formatted = isQuery ? `query: ${clean}` : `passage: ${clean}`;
  }
  return formatted;
}

function getActiveStrategy(): EmbeddingsStrategy {
  return {
    backend: activeBackend,
    modelId: activeModelId,
    dim: activeDim,
  };
}

async function computeEmbedding(
  text: string,
  isQuery: boolean,
  title?: string,
): Promise<number[] | null> {
  let vector: number[] | null = null;
  if (extractor && activeDim > 0) {
    try {
      const formatted = formatModelInput(text, isQuery, title);
      const output = await extractor(formatted, { pooling: 'mean', normalize: true });
      vector = normalizeVector(output.data, activeDim);
    } catch {
      vector = null;
    }
  }
  return vector;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(EMBEDDINGS_IDB_NAME, EMBEDDINGS_IDB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(EMBEDDINGS_IDB_STORE)) {
        db.createObjectStore(EMBEDDINGS_IDB_STORE, { keyPath: 'url' });
      }
      if (!db.objectStoreNames.contains(EMBEDDINGS_MEMORIES_IDB_STORE)) {
        const memoryStore = db.createObjectStore(EMBEDDINGS_MEMORIES_IDB_STORE, { keyPath: 'id' });
        memoryStore.createIndex(EMBEDDINGS_MEMORIES_BY_TOPIC_INDEX, 'topic', { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB open failed'));
  });
}

async function readAllRecords(): Promise<StoredPageRecord[]> {
  const db = await openDatabase();
  const records = await new Promise<StoredPageRecord[]>((resolve, reject) => {
    const tx = db.transaction(EMBEDDINGS_IDB_STORE, 'readonly');
    const store = tx.objectStore(EMBEDDINGS_IDB_STORE);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as StoredPageRecord[]) ?? []);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB read failed'));
  });
  db.close();
  return records;
}

async function putRecord(record: StoredPageRecord): Promise<number> {
  const db = await openDatabase();
  const total = await new Promise<number>((resolve, reject) => {
    const tx = db.transaction(EMBEDDINGS_IDB_STORE, 'readwrite');
    const store = tx.objectStore(EMBEDDINGS_IDB_STORE);
    store.put(record);
    const allReq = store.getAll();
    allReq.onsuccess = () => {
      const all = ((allReq.result as StoredPageRecord[]) ?? []).sort(
        (a, b) => b.updatedAt - a.updatedAt,
      );
      const excess = all.slice(EMBEDDINGS_MAX_STORED_PAGES);
      for (const stale of excess) {
        store.delete(stale.url);
      }
      resolve(Math.min(all.length, EMBEDDINGS_MAX_STORED_PAGES));
    };
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB write failed'));
  });
  db.close();
  return total;
}

async function clearRecords(): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(EMBEDDINGS_IDB_STORE, 'readwrite');
    tx.objectStore(EMBEDDINGS_IDB_STORE).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB clear failed'));
  });
  db.close();
}

function tokenizeNormalized(text: string): string[] {
  const cleaned = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ');
  return cleaned
    .split(/\s+/)
    .filter((token) => token.length >= 2);
}

function scoreLexicalOverlap(queryTokens: string[], record: StoredPageRecord): number {
  const docTokens = new Set(tokenizeNormalized(`${record.title} ${record.url} ${record.facts}`));
  let matched = 0;
  for (const token of queryTokens) {
    if (docTokens.has(token)) {
      matched += 1;
    }
  }
  return queryTokens.length > 0 ? matched / queryTokens.length : 0;
}

function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  let dot = 0;
  for (let i = 0; i < len; i += 1) {
    dot += (a[i] ?? 0) * (b[i] ?? 0);
  }
  return dot;
}

async function handleEmbedMessage(payload: EmbeddingsEmbedPayload): Promise<void> {
  const isQuery = payload.role !== 'document';
  const vector = await computeEmbedding(payload.text, isQuery, payload.title);
  const strategy = vector
    ? getActiveStrategy()
    : { backend: 'lexical' as const, modelId: EMBEDDINGS_LEXICAL_MODEL, dim: 0 };
  self.postMessage({
    type: 'embedded',
    payload: {
      ...(payload.requestId ? { requestId: payload.requestId } : {}),
      text: payload.text,
      role: payload.role ?? 'query',
      vector,
      strategy,
      timestamp: Date.now(),
    },
  });
}

async function handleIndexMessage(payload: EmbeddingsIndexPayload): Promise<void> {
  const canonicalUrl = payload.url.trim().split('#')[0] ?? payload.url.trim();
  const now = payload.timestamp ?? Date.now();
  const cleanTitle = payload.title.trim() || canonicalUrl;
  const documentText = `${cleanTitle}\n${canonicalUrl}\n${payload.facts}`;
  const vector = await computeEmbedding(documentText, false, cleanTitle);
  const strategy = vector
    ? getActiveStrategy()
    : { backend: 'lexical' as const, modelId: EMBEDDINGS_LEXICAL_MODEL, dim: 0 };
  const record: StoredPageRecord = {
    url: canonicalUrl,
    title: cleanTitle,
    facts: payload.facts.trim().slice(0, 1_500),
    modelId: strategy.modelId,
    strategy,
    vector,
    updatedAt: now,
  };
  const totalIndexed = await putRecord(record);
  self.postMessage({
    type: 'indexed',
    payload: {
      ...(payload.requestId ? { requestId: payload.requestId } : {}),
      url: record.url,
      title: record.title,
      backend: activeBackend,
      modelId: activeModelId,
      totalIndexed,
      timestamp: Date.now(),
    },
  });
}

async function handleSearchMessage(payload: EmbeddingsSearchPayload): Promise<void> {
  const topK = payload.topK ?? EMBEDDINGS_DEFAULT_TOP_K;
  const records = await readAllRecords();
  const queryVector = await computeEmbedding(payload.query, true);
  const queryTokens = tokenizeNormalized(payload.query);
  const scored: EmbeddingsSearchHit[] = records.map((record) => {
    const canUseCosine = Boolean(
      queryVector && record.vector && record.modelId === activeModelId,
    );
    const lexical = scoreLexicalOverlap(queryTokens, record);
    const semantic =
      canUseCosine && queryVector && record.vector
        ? cosineSimilarity(queryVector, record.vector)
        : 0;
    const score = canUseCosine ? Number((semantic * 0.85 + lexical * 0.15).toFixed(4)) : Number(lexical.toFixed(4));
    return {
      url: record.url,
      title: record.title,
      facts: record.facts,
      score,
      updatedAt: record.updatedAt,
    };
  });
  const hits = scored
    .filter((item) => item.score > 0.15)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
  self.postMessage({
    type: 'results',
    payload: {
      ...(payload.requestId ? { requestId: payload.requestId } : {}),
      query: payload.query,
      backend: activeBackend,
      modelId: activeModelId,
      hits,
      timestamp: Date.now(),
    },
  });
}

if (typeof self !== 'undefined') {
  self.onmessage = async (event: MessageEvent<WorkerInputMessage>) => {
    const msg = event.data;
    try {
      switch (msg?.type) {
        case 'prepare':
          await ensureModelInitialized(true);
          break;
        case 'embed':
          void ensureModelInitialized(false);
          await handleEmbedMessage(msg.payload);
          break;
        case 'index':
          void ensureModelInitialized(false);
          await handleIndexMessage(msg.payload);
          break;
        case 'search':
          void ensureModelInitialized(false);
          await handleSearchMessage(msg.payload);
          break;
        case 'clear':
          await clearRecords();
          self.postMessage({ type: 'cleared', payload: { cleared: true, timestamp: Date.now() } });
          break;
        default:
          break;
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const requestId =
        msg?.type === 'search' || msg?.type === 'embed' || msg?.type === 'index'
          ? msg.payload?.requestId
          : undefined;
      self.postMessage({
        type: 'error',
        payload: {
          ...(requestId ? { requestId } : {}),
          operation: msg?.type ?? 'worker',
          message,
          timestamp: Date.now(),
        },
      });
    }
  };
}
