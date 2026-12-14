import assert from 'node:assert/strict';
import test from 'node:test';
import { env } from '@huggingface/transformers';
import {
  LEXICAL_RETRY_COOLDOWN_MS,
  configureOnnxWasmEnv,
  ensureModelInitialized,
  resetEmbeddingsWorkerForTests,
  type OnnxWasmEnv,
} from '../../../../app/offscreen/workers/embeddings.worker.mts';
import { EMBEDDINGS_WASM_MODEL } from '../src/constants.mts';
import { embeddingsReadyResultSchema } from '../src/schema.mts';

interface PostedWorkerMessage {
  type: string;
  payload: Record<string, unknown>;
}

function installWorkerGlobals(options: {
  customHost?: string;
  hasWebGpu?: boolean;
  wasmBytes?: Uint8Array;
}) {
  const posted: PostedWorkerMessage[] = [];
  const prevSelf = (globalThis as { self?: unknown }).self;
  const prevChrome = (globalThis as { chrome?: unknown }).chrome;
  const prevFetch = globalThis.fetch;
  const prevNavigator = (globalThis as { navigator?: unknown }).navigator;
  const prevModelsUrl = (globalThis as { __NHIKO_MODELS_BASE_URL__?: unknown })
    .__NHIKO_MODELS_BASE_URL__;
  const backends = env.backends as Record<string, unknown>;
  const hadOnnxBackend = Boolean((backends.onnx as { wasm?: unknown } | undefined)?.wasm);
  if (!hadOnnxBackend) {
    backends.onnx = { wasm: {} };
  }

  const wasmBuffer = (options.wasmBytes ?? new Uint8Array([0, 97, 115, 109])).buffer;

  (globalThis as { self?: unknown }).self = {
    location: { origin: 'chrome-extension://test-ext-id' },
    postMessage: (msg: PostedWorkerMessage) => {
      posted.push(msg);
    },
  };
  (globalThis as { chrome?: unknown }).chrome = {
    runtime: {
      getURL: (path: string) => `chrome-extension://test-ext-id/${path}`,
    },
  };
  (globalThis as { fetch: unknown }).fetch = async () => ({
    ok: true,
    status: 200,
    clone() {
      return this;
    },
    arrayBuffer: async () => wasmBuffer,
  });
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {
      gpu: options.hasWebGpu ? { requestAdapter: async () => ({ name: 'mock-gpu' }) } : undefined,
    },
  });
  if (options.customHost !== undefined) {
    (globalThis as { __NHIKO_MODELS_BASE_URL__?: unknown }).__NHIKO_MODELS_BASE_URL__ =
      options.customHost;
  } else {
    delete (globalThis as { __NHIKO_MODELS_BASE_URL__?: unknown }).__NHIKO_MODELS_BASE_URL__;
  }

  return {
    posted,
    restore: () => {
      if (prevSelf === undefined) {
        delete (globalThis as { self?: unknown }).self;
      } else {
        (globalThis as { self?: unknown }).self = prevSelf;
      }
      if (prevChrome === undefined) {
        delete (globalThis as { chrome?: unknown }).chrome;
      } else {
        (globalThis as { chrome?: unknown }).chrome = prevChrome;
      }
      globalThis.fetch = prevFetch;
      if (prevNavigator !== undefined) {
        Object.defineProperty(globalThis, 'navigator', {
          configurable: true,
          value: prevNavigator,
        });
      }
      if (!hadOnnxBackend) {
        delete backends.onnx;
      }
      if (prevModelsUrl === undefined) {
        delete (globalThis as { __NHIKO_MODELS_BASE_URL__?: unknown }).__NHIKO_MODELS_BASE_URL__;
      } else {
        (globalThis as { __NHIKO_MODELS_BASE_URL__?: unknown }).__NHIKO_MODELS_BASE_URL__ =
          prevModelsUrl;
      }
    },
  };
}

test('embeddingsReadyResultSchema validates optional fallbackReason', () => {
  const withoutReason = embeddingsReadyResultSchema.safeParse({
    backend: 'wasm',
    modelId: EMBEDDINGS_WASM_MODEL,
    dim: 384,
    timestamp: 1_700_000_000_000,
  });
  assert.equal(withoutReason.success, true);

  const withReason = embeddingsReadyResultSchema.safeParse({
    backend: 'lexical',
    modelId: 'lexical-bm25',
    dim: 0,
    fallbackReason: 'webgpu: adapter failed | wasm: 404 | hf-wasm: network error',
    timestamp: 1_700_000_000_001,
  });
  assert.equal(withReason.success, true);
  if (withReason.success) {
    assert.equal(
      withReason.data.fallbackReason,
      'webgpu: adapter failed | wasm: 404 | hf-wasm: network error',
    );
  }
});

test('configureOnnxWasmEnv sets numThreads=1, proxy=false, and remote wasm path when customHost is provided', async () => {
  const harness = installWorkerGlobals({});
  try {
    const wasmEnv: OnnxWasmEnv = {};
    await configureOnnxWasmEnv(wasmEnv, 'https://models.nhiko.com');

    assert.equal(wasmEnv.numThreads, 1);
    assert.equal(wasmEnv.proxy, false);
    assert.deepEqual(wasmEnv.wasmPaths, {
      mjs: 'chrome-extension://test-ext-id/vendor/ort-transformers/ort-wasm-simd-threaded.jsep.mjs',
      wasm: 'https://models.nhiko.com/runtime/ort-transformers/ort-wasm-simd-threaded.jsep.wasm',
    });
    assert.ok(wasmEnv.wasmBinary instanceof Uint8Array);

    const localOnlyEnv: OnnxWasmEnv = {};
    await configureOnnxWasmEnv(localOnlyEnv, '');
    assert.equal(localOnlyEnv.numThreads, 1);
    assert.equal(localOnlyEnv.proxy, false);
    assert.deepEqual(localOnlyEnv.wasmPaths, {
      mjs: 'chrome-extension://test-ext-id/vendor/ort-transformers/ort-wasm-simd-threaded.jsep.mjs',
      wasm: 'chrome-extension://test-ext-id/vendor/ort-transformers/ort-wasm-simd-threaded.jsep.wasm',
    });
  } finally {
    harness.restore();
  }
});

test('ensureModelInitialized falls back from customHost to huggingface.co while preserving cached wasmBinary', async () => {
  resetEmbeddingsWorkerForTests();
  const harness = installWorkerGlobals({
    customHost: 'https://models.nhiko.com',
    hasWebGpu: true,
    wasmBytes: new Uint8Array([1, 2, 3, 4]),
  });

  const wasmEnv = env.backends?.onnx?.wasm as OnnxWasmEnv | undefined;
  const origWasmEnvSnapshot = wasmEnv ? { ...wasmEnv } : undefined;
  const origRemoteHost = env.remoteHost;
  const attempts: Array<{ model: string; remoteHost: string; hasWasmBinary: boolean }> = [];

  const mockPipeline = (async (_task: string, model: string) => {
    const currentWasm = env.backends?.onnx?.wasm as OnnxWasmEnv | undefined;
    attempts.push({
      model,
      remoteHost: env.remoteHost,
      hasWasmBinary: Boolean(currentWasm?.wasmBinary),
    });
    if (env.remoteHost !== 'https://huggingface.co/') {
      throw new Error(`custom host failed for ${model}`);
    }
    return async () => ({ data: new Float32Array(384).fill(0.1) });
  }) as unknown as Parameters<typeof ensureModelInitialized>[1];

  try {
    if (wasmEnv) {
      delete wasmEnv.wasmBinary;
    }
    await ensureModelInitialized(true, mockPipeline);

    assert.equal(attempts.length, 3);
    assert.equal(attempts[0]?.remoteHost, 'https://models.nhiko.com/');
    assert.equal(attempts[1]?.remoteHost, 'https://models.nhiko.com/');
    assert.equal(attempts[2]?.remoteHost, 'https://huggingface.co/');
    assert.equal(attempts[2]?.model, EMBEDDINGS_WASM_MODEL);
    assert.equal(attempts[2]?.hasWasmBinary, true);

    assert.equal(harness.posted.length, 1);
    assert.equal(harness.posted[0]?.type, 'ready');
    assert.equal(harness.posted[0]?.payload.backend, 'wasm');
    assert.equal(harness.posted[0]?.payload.fallbackReason, undefined);
  } finally {
    resetEmbeddingsWorkerForTests();
    env.remoteHost = origRemoteHost;
    if (wasmEnv && origWasmEnvSnapshot) {
      Object.assign(wasmEnv, origWasmEnvSnapshot);
    }
    harness.restore();
  }
});

test('ensureModelInitialized emits bounded fallbackReason on lexical fallback and enforces 30s retry cooldown', async () => {
  resetEmbeddingsWorkerForTests();
  const harness = installWorkerGlobals({
    customHost: 'https://models.nhiko.com',
    hasWebGpu: true,
  });

  const origNow = Date.now;
  let now = 500_000;
  Date.now = () => now;
  const origRemoteHost = env.remoteHost;
  let pipelineCalls = 0;

  const alwaysFailPipeline = (async () => {
    pipelineCalls += 1;
    throw new Error('X'.repeat(180));
  }) as unknown as Parameters<typeof ensureModelInitialized>[1];

  try {
    await ensureModelInitialized(true, alwaysFailPipeline);
    assert.equal(pipelineCalls, 3);
    assert.equal(harness.posted.length, 1);

    const readyPayload = harness.posted[0]?.payload;
    const parsed = embeddingsReadyResultSchema.safeParse(readyPayload);
    assert.equal(parsed.success, true);
    assert.equal(readyPayload?.backend, 'lexical');
    assert.equal(typeof readyPayload?.fallbackReason, 'string');
    assert.ok(
      String(readyPayload?.fallbackReason).length > 0 &&
        String(readyPayload?.fallbackReason).length <= 240,
      'fallbackReason must be non-empty and <= 240 chars',
    );

    // Non-prepare operations during or after cooldown must not spam retries
    now += 5_000;
    await ensureModelInitialized(false, alwaysFailPipeline);
    assert.equal(pipelineCalls, 3);

    // Fresh prepare inside cooldown must not retry model loading
    await ensureModelInitialized(true, alwaysFailPipeline);
    assert.equal(pipelineCalls, 3);

    // Fresh prepare after LEXICAL_RETRY_COOLDOWN_MS retries model loading
    now += LEXICAL_RETRY_COOLDOWN_MS;
    await ensureModelInitialized(true, alwaysFailPipeline);
    assert.equal(pipelineCalls, 6);
  } finally {
    Date.now = origNow;
    resetEmbeddingsWorkerForTests();
    env.remoteHost = origRemoteHost;
    harness.restore();
  }
});
