import assert from 'node:assert/strict';
import test from 'node:test';
import { SignalType as EmbeddingsSignalType } from '@nhiko/capability-embeddings/constants';
import { SignalType as EmbeddingSearchSignalType } from '@nhiko/capability-embedding-search/constants';
import { SignalType as FrameWindowSignalType } from '@nhiko/capability-frame-window/constants';
import { SignalType as StreamPipelineSignalType } from '@nhiko/capability-stream-pipeline/constants';
import { LlmDriver, SignalType as LlmSignalType } from '@nhiko/uca-llm/constants';
import { SignalType as PrefrontalSignalType } from '@nhiko/uca-prefrontal/constants';
import { SignalType as StorageSignalType } from '@nhiko/capability-storage/constants';
import { SignalType as ToolDispatcherSignalType } from '@nhiko/uca-tool-dispatcher/constants';
import { ASSISTANT_STORAGE_EVENTS } from '@nhiko/uca-assistant/constants';
import { OffscreenAssistantUca } from '@nhiko/uca-assistant/engine/offscreen';
import { SignalType as BrainSignalType } from '@nhiko/uca-brain/constants';
import { SignalType as HippocampusSignalType } from '../src/constants.mjs';
import { OffscreenHippocampusUca } from '../src/engine/offscreen.mjs';

interface UcaLike {
  id?: string;
  target?: EventTarget;
  body?: Record<string, unknown>;
  registry?: Map<
    string,
    UcaLike & { updateDisposition?: (patch: Record<string, unknown>) => void; denervate?: () => void }
  >;
  updateDisposition?: (patch: Record<string, unknown>) => void;
}

const TEST_STRATEGY = { backend: 'webgpu' as const, modelId: 'embeddinggemma', dim: 3 };

class MockWorker {
  public addEventListener(): void {}
  public removeEventListener(): void {}
  public postMessage(): void {}
  public terminate(): void {}
}

async function withMockWorker(run: () => Promise<void>): Promise<void> {
  const globalTarget = globalThis as { Worker?: unknown; indexedDB?: unknown; LanguageModel?: unknown };
  const previousWorker = globalTarget.Worker;
  const previousIndexedDb = globalTarget.indexedDB;
  const previousLanguageModel = globalTarget.LanguageModel;
  globalTarget.Worker = MockWorker;
  globalTarget.indexedDB = {
    open: () => ({
      onupgradeneeded: null,
      onsuccess: null,
      onerror: null,
      result: null,
      error: null,
    }),
  };
  try {
    await run();
  } finally {
    if (previousWorker === undefined) {
      delete globalTarget.Worker;
    } else {
      globalTarget.Worker = previousWorker;
    }
    if (previousIndexedDb === undefined) {
      delete globalTarget.indexedDB;
    } else {
      globalTarget.indexedDB = previousIndexedDb;
    }
    if (previousLanguageModel === undefined) {
      delete globalTarget.LanguageModel;
    } else {
      globalTarget.LanguageModel = previousLanguageModel;
    }
  }
}

async function flushPipeline(delayMs = 15): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, delayMs));
}

function emitSignal(
  uca: UcaLike,
  property: string,
  value: unknown,
  source = 'test',
): void {
  if (property === ToolDispatcherSignalType.TOOLS_UPDATED) {
    const toolsByName = (value as { toolsByName?: Record<string, unknown> } | undefined)?.toolsByName;
    const dispatcher = uca.registry?.get(source);
    if (dispatcher?.updateDisposition && toolsByName) {
      dispatcher.updateDisposition({ toolsByName });
    }
  }
  uca.target?.dispatchEvent(
    new CustomEvent(property, {
      detail: { source, property, value, timestamp: Date.now() },
      bubbles: true,
    }),
  );
}

function listenSignal<T = unknown>(
  uca: UcaLike,
  property: string,
  handler: (value: T) => void,
): void {
  uca.target?.addEventListener(property, (event) => {
    const detail = (event as CustomEvent<{ value?: T }>).detail;
    if (detail && 'value' in detail) {
      handler(detail.value as T);
    }
  });
}

test('OffscreenHippocampusUca recall -> embedded -> remember clears transient slots, emits embeddings.embed once per request, and emits memory-upsert', async () => {
  await withMockWorker(async () => {
    const hippo = new OffscreenHippocampusUca();
    hippo.innervate();

    const embedRequests: Array<{ requestId: string; text: string; role: string }> = [];
    const memoryRecalls: Array<{ requestId?: string; query: string }> = [];
    const memoryUpserts: Array<{ requestId?: string; content: string; canonicalName?: string }> = [];
    const recalledEvents: Array<{ requestId?: string; query: string }> = [];

    listenSignal<(typeof embedRequests)[number]>(hippo, EmbeddingsSignalType.EMBED, (v) =>
      embedRequests.push(v),
    );
    listenSignal<(typeof memoryRecalls)[number]>(hippo, EmbeddingSearchSignalType.MEMORY_RECALL, (v) =>
      memoryRecalls.push(v),
    );
    listenSignal<(typeof memoryUpserts)[number]>(hippo, EmbeddingSearchSignalType.MEMORY_UPSERT, (v) =>
      memoryUpserts.push(v),
    );
    listenSignal<(typeof recalledEvents)[number]>(hippo, HippocampusSignalType.RECALLED, (v) =>
      recalledEvents.push(v),
    );

    // 1) Recall enters StreamPipeline and dispatches embeddings.embed once
    emitSignal(hippo, HippocampusSignalType.RECALL, {
      requestId: 'recall_1',
      query: 'pisos en madrid',
    });
    await flushPipeline();
    assert.equal(embedRequests.length, 1);
    assert.equal(embedRequests[0].role, 'query');
    const activeRecallOp = hippo.body?.activePipelineOp as { requestId: string; activeEmbedRequestId: string };
    assert.equal(activeRecallOp.requestId, 'recall_1');
    assert.equal(activeRecallOp.activeEmbedRequestId, embedRequests[0].requestId);
    assert.ok(hippo.body?.pendingEmbedPayload);

    // 2) Embeddings returns vector -> clears pendingEmbedPayload and dispatches memory-recall
    emitSignal(
      hippo,
      EmbeddingsSignalType.EMBEDDED,
      {
        requestId: embedRequests[0].requestId,
        vector: [0.1, 0.2, 0.3],
        strategy: TEST_STRATEGY,
        timestamp: Date.now(),
      },
      'offscreen-hippocampus:offscreen-embeddings',
    );
    await flushPipeline();
    assert.equal(embedRequests.length, 1);
    assert.equal(hippo.body?.pendingEmbedPayload, null);
    assert.equal(memoryRecalls.length, 1);
    assert.equal(memoryRecalls[0].requestId, 'recall_1');

    // Complete recall_1 write stage
    emitSignal(
      hippo,
      EmbeddingSearchSignalType.MEMORY_RECALLED,
      {
        requestId: 'recall_1',
        query: 'pisos en madrid',
        tier1: [],
        tier2: [],
        tier3: [],
        estimatedTokens: 0,
        timestamp: Date.now(),
      },
      'offscreen-hippocampus:offscreen-embedding-search',
    );
    await flushPipeline();
    assert.equal(recalledEvents.length, 1);
    assert.equal(recalledEvents[0].requestId, 'recall_1');
    assert.equal(hippo.body?.activePipelineOp, null);

    // 3) Remember dispatches embeddings.embed once and clears pendingRecallDispatchPayload
    emitSignal(hippo, HippocampusSignalType.REMEMBER, {
      requestId: 'mem_1',
      content: 'url: portal.example/madrid | title: Madrid listings',
      topic: 'context',
      canonicalName: 'page:portal.example/madrid',
      tags: ['portal.example', 'page_knowledge'],
    });
    await flushPipeline();
    assert.equal(embedRequests.length, 2);
    assert.equal(embedRequests[1].role, 'document');
    assert.equal(hippo.body?.pendingRecallDispatchPayload, null);
    const activeMemOp = hippo.body?.activePipelineOp as { requestId: string; activeEmbedRequestId: string };
    assert.equal(activeMemOp.requestId, 'mem_1');
    assert.equal(activeMemOp.activeEmbedRequestId, embedRequests[1].requestId);

    // 4) Subsequent unrelated status update (syncCatalog burst / llm status) must NOT replay embeddings.embed
    emitSignal(
      hippo,
      LlmSignalType.STATUS,
      { status: 'ready', driver: LlmDriver.PROMPT_API },
      'offscreen-hippocampus:offscreen-llm',
    );
    assert.equal(embedRequests.length, 2);
    assert.equal(hippo.body?.pendingEmbedPayload, null);
    assert.ok(hippo.body?.lastReady);

    // 5) Embeddings completes for remember -> reliably emits embedding-search.memory-upsert
    emitSignal(
      hippo,
      EmbeddingsSignalType.EMBEDDED,
      {
        requestId: embedRequests[1].requestId,
        vector: [0.4, 0.5, 0.6],
        strategy: TEST_STRATEGY,
        timestamp: Date.now(),
      },
      'offscreen-hippocampus:offscreen-embeddings',
    );
    await flushPipeline();
    assert.equal(memoryUpserts.length, 1);
    assert.equal(memoryUpserts[0].requestId, 'mem_1');
    assert.equal(memoryUpserts[0].canonicalName, 'page:portal.example/madrid');

    emitSignal(
      hippo,
      EmbeddingSearchSignalType.MEMORY_STORED,
      {
        requestId: 'mem_1',
        deduplicated: false,
        record: {
          id: 'rec_mem_1',
          content: 'url: portal.example/madrid | title: Madrid listings',
          topic: 'context',
          importance: 0.75,
          confidence: 0.8,
          tags: ['portal.example', 'page_knowledge'],
          isNorm: false,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          accessCount: 1,
        },
        totalMemories: 1,
        timestamp: Date.now(),
      },
      'offscreen-hippocampus:offscreen-embedding-search',
    );
    await flushPipeline();
    assert.equal(hippo.body?.activePipelineOp, null);

    // 6) Next recall completion emits hippocampus.recalled without replaying memory-upsert
    emitSignal(hippo, HippocampusSignalType.RECALL, {
      requestId: 'recall_2',
      query: 'filtro terraza',
    });
    await flushPipeline();
    assert.equal(embedRequests.length, 3);
    emitSignal(
      hippo,
      EmbeddingsSignalType.EMBEDDED,
      {
        requestId: embedRequests[2].requestId,
        vector: [0.7, 0.8, 0.9],
        strategy: TEST_STRATEGY,
        timestamp: Date.now(),
      },
      'offscreen-hippocampus:offscreen-embeddings',
    );
    await flushPipeline();
    emitSignal(
      hippo,
      EmbeddingSearchSignalType.MEMORY_RECALLED,
      {
        requestId: 'recall_2',
        query: 'filtro terraza',
        tier1: [],
        tier2: [],
        tier3: [],
        estimatedTokens: 0,
        timestamp: Date.now(),
      },
      'offscreen-hippocampus:offscreen-embedding-search',
    );
    await flushPipeline();
    assert.equal(memoryUpserts.length, 1);
    assert.equal(recalledEvents.length, 2);
    assert.equal(recalledEvents[1].requestId, 'recall_2');

    hippo.denervate();
  });
});

test('OffscreenHippocampusUca serializes overlapping remember + multi-item consolidate batches + recall sequentially without queue corruption', async () => {
  await withMockWorker(async () => {
    const hippo = new OffscreenHippocampusUca();
    hippo.innervate();

    const embedRequests: Array<{ requestId: string; text: string; role: string }> = [];
    const feedbackDispatches: Array<{
      requestId?: string;
      items: Array<{ content?: string; vector?: number[] | null }>;
    }> = [];
    const memoryUpserts: Array<{ requestId?: string; content: string }> = [];
    const memoryRecalls: Array<{ requestId?: string; query: string }> = [];
    const consolidatedEvents: Array<{ requestId?: string; appliedCount: number }> = [];
    const recalledEvents: Array<{ requestId?: string }> = [];

    listenSignal<(typeof embedRequests)[number]>(hippo, EmbeddingsSignalType.EMBED, (v) =>
      embedRequests.push(v),
    );
    listenSignal<(typeof feedbackDispatches)[number]>(hippo, EmbeddingSearchSignalType.MEMORY_FEEDBACK, (v) =>
      feedbackDispatches.push(v),
    );
    listenSignal<(typeof memoryUpserts)[number]>(hippo, EmbeddingSearchSignalType.MEMORY_UPSERT, (v) =>
      memoryUpserts.push(v),
    );
    listenSignal<(typeof memoryRecalls)[number]>(hippo, EmbeddingSearchSignalType.MEMORY_RECALL, (v) =>
      memoryRecalls.push(v),
    );
    listenSignal<(typeof consolidatedEvents)[number]>(hippo, HippocampusSignalType.CONSOLIDATED, (v) =>
      consolidatedEvents.push(v),
    );
    listenSignal<(typeof recalledEvents)[number]>(hippo, HippocampusSignalType.RECALLED, (v) =>
      recalledEvents.push(v),
    );

    // Burst 4 operations synchronously: batch_1 -> mem_mid -> batch_2 -> recall_tail
    emitSignal(hippo, HippocampusSignalType.CONSOLIDATE, {
      requestId: 'batch_1',
      items: [
        { action: 'CREATE_MEMORY', content: 'Batch 1 learning A', topic: 'learning' },
        { action: 'CREATE_MEMORY', content: 'Batch 1 learning B', topic: 'lessons' },
      ],
    });
    emitSignal(hippo, HippocampusSignalType.REMEMBER, {
      requestId: 'mem_mid',
      content: 'Interleaved page fact',
      topic: 'context',
    });
    emitSignal(hippo, HippocampusSignalType.CONSOLIDATE, {
      requestId: 'batch_2',
      items: [
        { action: 'UPDATE_MEMORY', targetId: 't2', content: 'Batch 2 learning C', topic: 'error' },
      ],
    });
    emitSignal(hippo, HippocampusSignalType.RECALL, {
      requestId: 'recall_tail',
      query: 'aprendizajes previos',
    });

    // Only batch_1 item 0 starts embedding
    await flushPipeline();
    assert.equal(embedRequests.length, 1);
    assert.equal(embedRequests[0].text, 'Batch 1 learning A');
    assert.equal((hippo.body?.activePipelineOp as { requestId: string }).requestId, 'batch_1');

    // Complete batch_1 item 0 -> starts batch_1 item 1 (mem_mid still buffered!)
    emitSignal(
      hippo,
      EmbeddingsSignalType.EMBEDDED,
      { requestId: embedRequests[0].requestId, vector: [1, 0, 0], strategy: TEST_STRATEGY, timestamp: Date.now() },
      'offscreen-hippocampus:offscreen-embeddings',
    );
    assert.equal(embedRequests.length, 2);
    assert.equal(embedRequests[1].text, 'Batch 1 learning B');
    assert.equal(feedbackDispatches.length, 0);

    // Complete batch_1 item 1 -> dispatches memory-feedback for batch_1
    emitSignal(
      hippo,
      EmbeddingsSignalType.EMBEDDED,
      { requestId: embedRequests[1].requestId, vector: [0, 1, 0], strategy: TEST_STRATEGY, timestamp: Date.now() },
      'offscreen-hippocampus:offscreen-embeddings',
    );
    await flushPipeline();
    assert.equal(feedbackDispatches.length, 1);
    assert.equal(feedbackDispatches[0].requestId, 'batch_1');
    assert.deepEqual(feedbackDispatches[0].items[0].vector, [1, 0, 0]);
    assert.deepEqual(feedbackDispatches[0].items[1].vector, [0, 1, 0]);
    assert.equal(memoryUpserts.length, 0);

    // Complete batch_1 write -> emits consolidated and unlocks mem_mid
    emitSignal(
      hippo,
      EmbeddingSearchSignalType.MEMORY_CONSOLIDATED,
      {
        requestId: 'batch_1',
        appliedCount: 2,
        createdIds: ['c1', 'c2'],
        updatedIds: [],
        forgottenIds: [],
        totalMemories: 2,
        timestamp: Date.now(),
      },
      'offscreen-hippocampus:offscreen-embedding-search',
    );
    await flushPipeline();
    assert.equal(consolidatedEvents.length, 1);
    assert.equal(consolidatedEvents[0].requestId, 'batch_1');
    assert.equal(embedRequests.length, 3);
    assert.equal(embedRequests[2].text, 'Interleaved page fact');

    // Complete mem_mid -> unlocks batch_2
    emitSignal(
      hippo,
      EmbeddingsSignalType.EMBEDDED,
      { requestId: embedRequests[2].requestId, vector: [0, 0, 1], strategy: TEST_STRATEGY, timestamp: Date.now() },
      'offscreen-hippocampus:offscreen-embeddings',
    );
    await flushPipeline();
    assert.equal(memoryUpserts.length, 1);
    assert.equal(memoryUpserts[0].requestId, 'mem_mid');
    emitSignal(
      hippo,
      EmbeddingSearchSignalType.MEMORY_STORED,
      {
        requestId: 'mem_mid',
        deduplicated: false,
        record: {
          id: 'r_mid',
          content: 'Interleaved page fact',
          topic: 'context',
          importance: 0.75,
          confidence: 0.8,
          tags: [],
          isNorm: false,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          accessCount: 1,
        },
        totalMemories: 3,
        timestamp: Date.now(),
      },
      'offscreen-hippocampus:offscreen-embedding-search',
    );
    await flushPipeline();
    assert.equal(embedRequests.length, 4);
    assert.equal(embedRequests[3].text, 'Batch 2 learning C');

    // Complete batch_2 -> unlocks recall_tail
    emitSignal(
      hippo,
      EmbeddingsSignalType.EMBEDDED,
      { requestId: embedRequests[3].requestId, vector: [1, 1, 0], strategy: TEST_STRATEGY, timestamp: Date.now() },
      'offscreen-hippocampus:offscreen-embeddings',
    );
    await flushPipeline();
    assert.equal(feedbackDispatches.length, 2);
    assert.equal(feedbackDispatches[1].requestId, 'batch_2');
    assert.deepEqual(feedbackDispatches[1].items[0].vector, [1, 1, 0]);
    emitSignal(
      hippo,
      EmbeddingSearchSignalType.MEMORY_CONSOLIDATED,
      {
        requestId: 'batch_2',
        appliedCount: 1,
        createdIds: [],
        updatedIds: ['t2'],
        forgottenIds: [],
        totalMemories: 3,
        timestamp: Date.now(),
      },
      'offscreen-hippocampus:offscreen-embedding-search',
    );
    await flushPipeline();
    assert.equal(consolidatedEvents.length, 2);
    assert.equal(consolidatedEvents[1].requestId, 'batch_2');
    assert.equal(embedRequests.length, 5);
    assert.equal(embedRequests[4].text, 'aprendizajes previos');

    // Complete recall_tail
    emitSignal(
      hippo,
      EmbeddingsSignalType.EMBEDDED,
      { requestId: embedRequests[4].requestId, vector: [0.5, 0.5, 0.5], strategy: TEST_STRATEGY, timestamp: Date.now() },
      'offscreen-hippocampus:offscreen-embeddings',
    );
    await flushPipeline();
    assert.equal(memoryRecalls.length, 1);
    assert.equal(memoryRecalls[0].requestId, 'recall_tail');
    emitSignal(
      hippo,
      EmbeddingSearchSignalType.MEMORY_RECALLED,
      {
        requestId: 'recall_tail',
        query: 'aprendizajes previos',
        tier1: [],
        tier2: [],
        tier3: [],
        estimatedTokens: 0,
        timestamp: Date.now(),
      },
      'offscreen-hippocampus:offscreen-embedding-search',
    );
    await flushPipeline();
    assert.equal(recalledEvents.length, 1);
    assert.equal(recalledEvents[0].requestId, 'recall_tail');
    assert.equal(hippo.body?.activePipelineOp, null);

    hippo.denervate();
  });
});

test('OffscreenHippocampusUca hydrate uses skipEmbed fast path and survives embeddings.prepare errors', async () => {
  await withMockWorker(async () => {
    const hippo = new OffscreenHippocampusUca();
    hippo.innervate();

    const embedRequests: Array<{ requestId: string }> = [];
    const memoryRecalls: Array<{ requestId?: string; queryVector?: unknown; tier1Only?: boolean }> = [];
    const recalledEvents: Array<{ purpose?: string; query: string }> = [];
    const errors: Array<{ requestId?: string; operation: string }> = [];

    listenSignal<(typeof embedRequests)[number]>(hippo, EmbeddingsSignalType.EMBED, (v) =>
      embedRequests.push(v),
    );
    listenSignal<(typeof memoryRecalls)[number]>(hippo, EmbeddingSearchSignalType.MEMORY_RECALL, (v) =>
      memoryRecalls.push(v),
    );
    listenSignal<(typeof recalledEvents)[number]>(hippo, HippocampusSignalType.RECALLED, (v) =>
      recalledEvents.push(v),
    );
    listenSignal<(typeof errors)[number]>(hippo, HippocampusSignalType.ERROR, (v) => errors.push(v));

    emitSignal(hippo, HippocampusSignalType.HYDRATE, {
      sessionId: 'sess_boot',
      language: 'es',
    });
    await flushPipeline();

    // Hydrate skips embeddings.embed completely and dispatches memory-recall immediately
    assert.equal(embedRequests.length, 0);
    assert.equal(memoryRecalls.length, 1);
    assert.equal(memoryRecalls[0].queryVector, undefined);
    assert.equal(memoryRecalls[0].tier1Only, false);

    // An unmatched embeddings.prepare error surfaces hippocampus.error WITHOUT aborting the active hydrate recall
    emitSignal(
      hippo,
      EmbeddingsSignalType.ERROR,
      { operation: 'prepare', message: 'WASM download slow', timestamp: Date.now() },
      'offscreen-hippocampus:offscreen-embeddings',
    );
    assert.equal(errors.length, 1);
    assert.equal(errors[0].operation, 'embeddings.prepare');
    assert.ok(hippo.body?.activePipelineOp);

    emitSignal(
      hippo,
      EmbeddingSearchSignalType.MEMORY_RECALLED,
      {
        requestId: memoryRecalls[0].requestId,
        query: 'boot',
        tier1: [],
        tier2: [],
        tier3: [],
        estimatedTokens: 0,
        timestamp: Date.now(),
      },
      'offscreen-hippocampus:offscreen-embedding-search',
    );
    await flushPipeline();
    assert.equal(recalledEvents.length, 1);
    assert.equal(recalledEvents[0].purpose, 'hydrate');
    assert.equal(hippo.body?.activePipelineOp, null);

    hippo.denervate();
  });
});

test('OffscreenHippocampusUca decouples Tier-1 Nano personality synthesis from active remember/recall pipeline', async () => {
  await withMockWorker(async () => {
    let resolveNanoInfer: ((text: string) => void) | null = null;
    (globalThis as { LanguageModel?: unknown }).LanguageModel = {
      availability: async () => 'available',
      create: async () => ({
        inputUsage: 0,
        inputQuota: 4096,
        destroy: () => {},
        clone: async () => ({
          inputUsage: 0,
          inputQuota: 4096,
          destroy: () => {},
          prompt: () =>
            new Promise<string>((resolve) => {
              resolveNanoInfer = resolve;
            }),
        }),
        prompt: () =>
          new Promise<string>((resolve) => {
            resolveNanoInfer = resolve;
          }),
      }),
    };

    const hippo = new OffscreenHippocampusUca();
    hippo.innervate();

    const embedRequests: Array<{ requestId: string; text: string }> = [];
    const memoryRecalls: Array<{ requestId?: string; tier1Only?: boolean }> = [];
    const llmInfers: Array<{ prompt: string }> = [];
    const personalityUpdates: Array<{ source: string; directivesCount: number }> = [];
    const recalledEvents: Array<{ requestId?: string; purpose?: string }> = [];

    listenSignal<(typeof embedRequests)[number]>(hippo, EmbeddingsSignalType.EMBED, (v) =>
      embedRequests.push(v),
    );
    listenSignal<(typeof memoryRecalls)[number]>(hippo, EmbeddingSearchSignalType.MEMORY_RECALL, (v) =>
      memoryRecalls.push(v),
    );
    listenSignal<(typeof llmInfers)[number]>(hippo, LlmSignalType.INFER, (v) => llmInfers.push(v));
    listenSignal<(typeof personalityUpdates)[number]>(hippo, HippocampusSignalType.PERSONALITY_UPDATED, (v) =>
      personalityUpdates.push(v),
    );
    listenSignal<(typeof recalledEvents)[number]>(hippo, HippocampusSignalType.RECALLED, (v) =>
      recalledEvents.push(v),
    );

    // Hydrate so OffscreenLlmUca creates the real local-only PromptApi base session
    emitSignal(hippo, HippocampusSignalType.HYDRATE, { sessionId: 's_synth', language: 'es' });
    await flushPipeline(30);
    assert.equal(memoryRecalls.length, 1);
    emitSignal(
      hippo,
      EmbeddingSearchSignalType.MEMORY_RECALLED,
      {
        requestId: memoryRecalls[0].requestId,
        query: 'boot',
        tier1: [],
        tier2: [],
        tier3: [],
        estimatedTokens: 0,
        timestamp: Date.now(),
      },
      'offscreen-hippocampus:offscreen-embedding-search',
    );
    await flushPipeline(30);
    assert.equal(hippo.body?.llmAvailable, true);
    recalledEvents.length = 0;
    memoryRecalls.length = 0;

    // Store a Tier-1 identity memory
    emitSignal(hippo, HippocampusSignalType.REMEMBER, {
      requestId: 'mem_tier1',
      content: 'Speak with concise professional tone',
      topic: 'identity',
      isNorm: true,
    });
    await flushPipeline();
    assert.equal(embedRequests.length, 1);
    emitSignal(
      hippo,
      EmbeddingsSignalType.EMBEDDED,
      { requestId: embedRequests[0].requestId, vector: [0.2, 0.3, 0.4], strategy: TEST_STRATEGY, timestamp: Date.now() },
      'offscreen-hippocampus:offscreen-embeddings',
    );
    await flushPipeline();

    // memory-stored enqueues decoupled Tier-1 recall (skipEmbed: true) and acknowledges remember
    emitSignal(
      hippo,
      EmbeddingSearchSignalType.MEMORY_STORED,
      {
        requestId: 'mem_tier1',
        deduplicated: false,
        record: {
          id: 'id_tier1',
          content: 'Speak with concise professional tone',
          topic: 'identity',
          importance: 0.9,
          confidence: 0.9,
          tags: [],
          isNorm: true,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          accessCount: 1,
        },
        totalMemories: 1,
        timestamp: Date.now(),
      },
      'offscreen-hippocampus:offscreen-embedding-search',
    );
    await flushPipeline();

    // Tier-1 refresh ran with skipEmbed: true (no second embeddings.embed call!)
    assert.equal(embedRequests.length, 1);
    assert.equal(memoryRecalls.length, 1);
    assert.equal(memoryRecalls[0].tier1Only, true);

    const tier1Hit = {
      id: 'id_tier1',
      content: 'Speak with concise professional tone',
      topic: 'identity' as const,
      importance: 0.9,
      confidence: 0.9,
      tags: [],
      isNorm: true,
      createdAt: 100,
      updatedAt: 200,
      accessCount: 1,
      score: 0.95,
    };

    // Tier-1 recall finishes and launches out-of-band llm.infer (isSynthesizing = true)
    emitSignal(
      hippo,
      EmbeddingSearchSignalType.MEMORY_RECALLED,
      {
        requestId: memoryRecalls[0].requestId,
        query: 'personality',
        tier1: [tier1Hit],
        tier2: [],
        tier3: [],
        estimatedTokens: 20,
        timestamp: Date.now(),
      },
      'offscreen-hippocampus:offscreen-embedding-search',
    );
    await flushPipeline();
    assert.equal(llmInfers.length, 1);
    assert.equal(hippo.body?.isSynthesizing, true);
    assert.equal(hippo.body?.activePipelineOp, null);
    assert.equal(recalledEvents.length, 0);

    // While Nano synthesis is STILL in flight, a normal recall MUST NOT be blocked!
    emitSignal(hippo, HippocampusSignalType.RECALL, {
      requestId: 'turn_while_synth',
      query: 'pisos barcelona',
    });
    await flushPipeline();
    assert.equal(embedRequests.length, 2);
    emitSignal(
      hippo,
      EmbeddingsSignalType.EMBEDDED,
      { requestId: embedRequests[1].requestId, vector: [0.8, 0.1, 0.2], strategy: TEST_STRATEGY, timestamp: Date.now() },
      'offscreen-hippocampus:offscreen-embeddings',
    );
    await flushPipeline();
    emitSignal(
      hippo,
      EmbeddingSearchSignalType.MEMORY_RECALLED,
      {
        requestId: 'turn_while_synth',
        query: 'pisos barcelona',
        tier1: [tier1Hit],
        tier2: [],
        tier3: [],
        estimatedTokens: 0,
        timestamp: Date.now(),
      },
      'offscreen-hippocampus:offscreen-embedding-search',
    );
    await flushPipeline();
    assert.equal(recalledEvents.length, 1);
    assert.equal(recalledEvents[0].requestId, 'turn_while_synth');
    assert.equal(recalledEvents[0].purpose, 'turn');
    assert.equal(hippo.body?.isSynthesizing, true);

    // Now Nano synthesis resolves cleanly out-of-band
    assert.ok(resolveNanoInfer);
    (resolveNanoInfer as (text: string) => void)(
      JSON.stringify({
        overridePersonality: 'Concise assistant',
        overrideTone: 'Professional',
        overrideBehavior: 'Be brief',
        activeDirectives: ['Keep replies concise'],
      }),
    );
    await flushPipeline(30);
    assert.equal(personalityUpdates.length, 1);
    assert.equal(personalityUpdates[0].source, 'nano');
    assert.equal(personalityUpdates[0].directivesCount, 1);
    assert.equal(hippo.body?.isSynthesizing, false);

    hippo.denervate();
  });
});

test('OffscreenHippocampusUca isolates embeddings.error and embedding-search.error strictly to matching active pipeline ops', async () => {
  await withMockWorker(async () => {
    const hippo = new OffscreenHippocampusUca();
    hippo.innervate();

    const embedRequests: Array<{ requestId: string; text: string }> = [];
    const memoryRecalls: Array<{ requestId?: string }> = [];
    const errors: Array<{ requestId?: string; operation: string; message: string }> = [];

    listenSignal<(typeof embedRequests)[number]>(hippo, EmbeddingsSignalType.EMBED, (v) =>
      embedRequests.push(v),
    );
    listenSignal<(typeof memoryRecalls)[number]>(hippo, EmbeddingSearchSignalType.MEMORY_RECALL, (v) =>
      memoryRecalls.push(v),
    );
    listenSignal<(typeof errors)[number]>(hippo, HippocampusSignalType.ERROR, (v) => errors.push(v));

    // Queue op 1 (will fail transform) and op 2 (will fail write) and op 3 (unlocked after op 2)
    emitSignal(hippo, HippocampusSignalType.REMEMBER, {
      requestId: 'mem_fail_embed',
      content: 'Broken embed item',
      topic: 'context',
    });
    emitSignal(hippo, HippocampusSignalType.RECALL, {
      requestId: 'recall_fail_write',
      query: 'second op',
    });
    emitSignal(hippo, HippocampusSignalType.RECALL, {
      requestId: 'recall_ok_third',
      query: 'third op',
    });
    await flushPipeline();
    assert.equal(embedRequests.length, 1);

    // Matching embeddings.error fails op 1 ONCE preserving original requestId and unlocks op 2
    emitSignal(
      hippo,
      EmbeddingsSignalType.ERROR,
      { requestId: embedRequests[0].requestId, operation: 'embed', message: 'ONNX fault', timestamp: Date.now() },
      'offscreen-hippocampus:offscreen-embeddings',
    );
    await flushPipeline();
    assert.equal(errors.length, 1);
    assert.equal(errors[0].requestId, 'mem_fail_embed');
    assert.equal(errors[0].operation, 'transform');
    assert.equal(embedRequests.length, 2);
    assert.equal((hippo.body?.activePipelineOp as { requestId: string }).requestId, 'recall_fail_write');

    // Op 2 embeds and hits write stage
    emitSignal(
      hippo,
      EmbeddingsSignalType.EMBEDDED,
      { requestId: embedRequests[1].requestId, vector: [0.1, 0.2, 0.3], strategy: TEST_STRATEGY, timestamp: Date.now() },
      'offscreen-hippocampus:offscreen-embeddings',
    );
    await flushPipeline();
    assert.equal(memoryRecalls.length, 1);
    assert.equal(memoryRecalls[0].requestId, 'recall_fail_write');

    // Unrelated embedding-search.error for old requestId must NOT kill op 2
    emitSignal(
      hippo,
      EmbeddingSearchSignalType.ERROR,
      { requestId: 'unrelated_old', operation: 'memory-recall', message: 'Stale error', timestamp: Date.now() },
      'offscreen-hippocampus:offscreen-embedding-search',
    );
    assert.equal(errors.length, 2);
    assert.equal(errors[1].requestId, 'unrelated_old');
    assert.equal((hippo.body?.activePipelineOp as { requestId: string }).requestId, 'recall_fail_write');

    // Matching embedding-search.error fails op 2 ONCE preserving requestId and unlocks op 3
    emitSignal(
      hippo,
      EmbeddingSearchSignalType.ERROR,
      { requestId: 'recall_fail_write', operation: 'memory-recall', message: 'IDB error', timestamp: Date.now() },
      'offscreen-hippocampus:offscreen-embedding-search',
    );
    await flushPipeline();
    assert.equal(errors.length, 3);
    assert.equal(errors[2].requestId, 'recall_fail_write');
    assert.equal(errors[2].operation, 'write');
    assert.equal(embedRequests.length, 3);
    assert.equal((hippo.body?.activePipelineOp as { requestId: string }).requestId, 'recall_ok_third');

    hippo.denervate();
  });
});

test('OffscreenHippocampusUca watchdog timeout emits hippocampus.error with original requestId and unlocks next queued item', async () => {
  await withMockWorker(async () => {
    const hippo = new OffscreenHippocampusUca();
    hippo.innervate();

    const embedRequests: Array<{ requestId: string; text: string }> = [];
    const memoryRecalls: Array<{ requestId?: string }> = [];
    const recalledEvents: Array<{ requestId?: string }> = [];
    const errors: Array<{ requestId?: string; operation: string; message: string }> = [];

    listenSignal<(typeof embedRequests)[number]>(hippo, EmbeddingsSignalType.EMBED, (v) =>
      embedRequests.push(v),
    );
    listenSignal<(typeof memoryRecalls)[number]>(hippo, EmbeddingSearchSignalType.MEMORY_RECALL, (v) =>
      memoryRecalls.push(v),
    );
    listenSignal<(typeof recalledEvents)[number]>(hippo, HippocampusSignalType.RECALLED, (v) =>
      recalledEvents.push(v),
    );
    listenSignal<(typeof errors)[number]>(hippo, HippocampusSignalType.ERROR, (v) => errors.push(v));

    emitSignal(
      hippo,
      StreamPipelineSignalType.CONFIGURE,
      { transformTimeoutMs: 80, writeTimeoutMs: 80 },
      hippo.id,
    );
    emitSignal(hippo, HippocampusSignalType.REMEMBER, {
      requestId: 'req_hang',
      content: 'Hung embed op',
      topic: 'context',
    });
    emitSignal(hippo, HippocampusSignalType.RECALL, {
      requestId: 'req_next',
      query: 'next queued recall',
    });

    await flushPipeline();
    assert.equal(embedRequests.length, 1);
    assert.equal((hippo.body?.activePipelineOp as { requestId: string }).requestId, 'req_hang');

    // Do not reply to req_hang -> watchdog fires after 80ms while req_next is still well within its 80ms budget
    await flushPipeline(95);
    assert.equal(errors.length, 1);
    assert.equal(errors[0].requestId, 'req_hang');
    assert.equal(errors[0].operation, 'transform');

    // Pipeline automatically unlocked req_next
    assert.equal(embedRequests.length, 2);
    assert.equal((hippo.body?.activePipelineOp as { requestId: string }).requestId, 'req_next');

    // Late stale embedded response for req_hang is ignored
    emitSignal(
      hippo,
      EmbeddingsSignalType.EMBEDDED,
      { requestId: embedRequests[0].requestId, vector: [0.1, 0.2, 0.3], strategy: TEST_STRATEGY, timestamp: Date.now() },
      'offscreen-hippocampus:offscreen-embeddings',
    );
    assert.equal(memoryRecalls.length, 0);

    // Completing req_next succeeds normally
    emitSignal(
      hippo,
      EmbeddingsSignalType.EMBEDDED,
      { requestId: embedRequests[1].requestId, vector: [0.4, 0.5, 0.6], strategy: TEST_STRATEGY, timestamp: Date.now() },
      'offscreen-hippocampus:offscreen-embeddings',
    );
    await flushPipeline();
    assert.equal(memoryRecalls.length, 1);
    assert.equal(memoryRecalls[0].requestId, 'req_next');
    emitSignal(
      hippo,
      EmbeddingSearchSignalType.MEMORY_RECALLED,
      {
        requestId: 'req_next',
        query: 'next queued recall',
        tier1: [],
        tier2: [],
        tier3: [],
        estimatedTokens: 0,
        timestamp: Date.now(),
      },
      'offscreen-hippocampus:offscreen-embedding-search',
    );
    await flushPipeline();
    assert.equal(recalledEvents.length, 1);
    assert.equal(recalledEvents[0].requestId, 'req_next');
    assert.equal(hippo.body?.activePipelineOp, null);

    hippo.denervate();
  });
});

test('OffscreenHippocampusUca flushes transient slots on handleMemoryStored, handleLlmStatus, and handleLlmSessionCreated', async () => {
  await withMockWorker(async () => {
    const hippo = new OffscreenHippocampusUca();
    hippo.innervate();

    const embedRequests: Array<{ requestId: string }> = [];
    const recallDispatches: Array<{ requestId?: string }> = [];
    const readyEvents: Array<{ llmAvailable: boolean }> = [];
    listenSignal<(typeof embedRequests)[number]>(hippo, EmbeddingsSignalType.EMBED, (v) =>
      embedRequests.push(v),
    );
    listenSignal<(typeof recallDispatches)[number]>(
      hippo,
      EmbeddingSearchSignalType.MEMORY_RECALL,
      (v) => recallDispatches.push(v),
    );
    listenSignal<(typeof readyEvents)[number]>(hippo, HippocampusSignalType.READY, (v) =>
      readyEvents.push(v),
    );

    // 1) handleLlmStatus when llmAvailable is already true still flushes pendingEmbedPayload without re-emitting READY
    emitSignal(
      hippo,
      LlmSignalType.STATUS,
      { status: 'ready', driver: LlmDriver.PROMPT_API },
      'offscreen-hippocampus:offscreen-llm',
    );
    assert.equal(readyEvents.length, 1);
    assert.equal(hippo.body?.llmAvailable, true);
    assert.ok(hippo.body?.lastReady);

    emitSignal(hippo, HippocampusSignalType.REMEMBER, {
      requestId: 'mem_flush_1',
      content: 'Episodic fact 1',
      topic: 'episodic',
    });
    await flushPipeline();
    assert.equal(embedRequests.length, 1);
    assert.ok(hippo.body?.pendingEmbedPayload);

    emitSignal(
      hippo,
      LlmSignalType.STATUS,
      { status: 'ready', driver: LlmDriver.PROMPT_API },
      'offscreen-hippocampus:offscreen-llm',
    );
    assert.equal(readyEvents.length, 1);
    assert.equal(hippo.body?.pendingEmbedPayload, null);
    assert.equal(hippo.body?.lastReady, null);

    // Finish mem_flush_1 so pipeline can accept mem_flush_2
    emitSignal(
      hippo,
      EmbeddingsSignalType.EMBEDDED,
      { requestId: embedRequests[0].requestId, vector: [0.1, 0.2, 0.3], strategy: TEST_STRATEGY, timestamp: Date.now() },
      'offscreen-hippocampus:offscreen-embeddings',
    );
    await flushPipeline();
    emitSignal(
      hippo,
      EmbeddingSearchSignalType.MEMORY_STORED,
      {
        requestId: 'mem_flush_1',
        deduplicated: false,
        record: {
          id: 'rec_0',
          content: 'Episodic fact 1',
          topic: 'episodic',
          importance: 0.7,
          confidence: 0.8,
          tags: [],
          isNorm: false,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          accessCount: 1,
        },
        totalMemories: 1,
        timestamp: Date.now(),
      },
      'offscreen-hippocampus:offscreen-embedding-search',
    );
    await flushPipeline();

    // 2) handleLlmSessionCreated when llmAvailable is already true flushes pendingEmbedPayload without re-emitting READY
    emitSignal(hippo, HippocampusSignalType.REMEMBER, {
      requestId: 'mem_flush_2',
      content: 'Episodic fact 2',
      topic: 'episodic',
    });
    await flushPipeline();
    assert.equal(embedRequests.length, 2);
    assert.ok(hippo.body?.pendingEmbedPayload);

    emitSignal(
      hippo,
      LlmSignalType.SESSION_CREATED,
      { driver: LlmDriver.PROMPT_API, timestamp: Date.now() },
      'offscreen-hippocampus:offscreen-llm',
    );
    assert.equal(readyEvents.length, 1);
    assert.equal(hippo.body?.pendingEmbedPayload, null);

    // 3) handleMemoryStored for non-Tier-1 topic flushes pendingUpsertPayload / transient slots when present
    hippo.updateDisposition({
      pendingUpsertPayload: {
        requestId: 'mem_flush_2',
        content: 'Episodic fact 2',
        topic: 'episodic',
        importance: 0.7,
        confidence: 0.8,
        vector: [0.1, 0.2],
        strategy: TEST_STRATEGY,
        tags: [],
        isNorm: false,
      },
    });
    emitSignal(
      hippo,
      EmbeddingSearchSignalType.MEMORY_STORED,
      {
        deduplicated: false,
        record: {
          id: 'rec_1',
          content: 'Episodic fact 2',
          topic: 'episodic',
          importance: 0.7,
          confidence: 0.8,
          tags: [],
          isNorm: false,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          accessCount: 1,
        },
        timestamp: Date.now(),
      },
      'offscreen-hippocampus:offscreen-embedding-search',
    );
    assert.equal(hippo.body?.pendingUpsertPayload, null);
    assert.equal(recallDispatches.length, 0);

    hippo.denervate();
  });
});

test('End-to-end OffscreenAssistantUca burst (simultaneous brain.completed + brain.page-knowledge) emits embeddings.embed ONCE and completes memory-upsert', async () => {
  await withMockWorker(async () => {
    const assistant = new OffscreenAssistantUca();
    assistant.innervate();

    const brain = assistant.registry?.get('offscreen-assistant:offscreen-brain') as UcaLike | undefined;
    const hippo = assistant.registry?.get('offscreen-assistant:offscreen-hippocampus') as UcaLike | undefined;
    assert.ok(brain);
    assert.ok(hippo);
    const dispatcher = brain.registry?.get(
      'offscreen-assistant:offscreen-brain:offscreen-tool-dispatcher',
    ) as UcaLike | undefined;
    assert.ok(dispatcher);
    const grantedAt = Date.now();
    emitSignal(
      dispatcher,
      StorageSignalType.GOT,
      {
        key: 'nhiko:site-permissions',
        value: {
          'https://portal.example': {
            site_access: { granted: true, grantedAt },
            page_interaction: { granted: true, grantedAt },
          },
        },
        timestamp: grantedAt,
      },
      'offscreen-assistant:offscreen-brain:offscreen-tool-dispatcher:offscreenstorage',
    );

    const embedRequests: Array<{ requestId: string; text: string; role: string }> = [];
    const memoryUpserts: Array<{ requestId?: string; canonicalName?: string }> = [];
    const emissionOrder: string[] = [];

    listenSignal<(typeof embedRequests)[number]>(hippo, EmbeddingsSignalType.EMBED, (v) => {
      embedRequests.push(v);
      emissionOrder.push('embeddings.embed');
    });
    listenSignal<(typeof memoryUpserts)[number]>(hippo, EmbeddingSearchSignalType.MEMORY_UPSERT, (v) => {
      memoryUpserts.push(v);
      emissionOrder.push('embedding-search.memory-upsert');
    });
    listenSignal(brain, BrainSignalType.COMPLETED, () => emissionOrder.push('brain.completed'));
    listenSignal(brain, BrainSignalType.PAGE_KNOWLEDGE, () =>
      emissionOrder.push('brain.page-knowledge'),
    );

    // Open PiP + mark Prefrontal listening + mark Hippocampus ready
    emitSignal(assistant, 'communication.changed', {
      event: ASSISTANT_STORAGE_EVENTS.PIP_OPENED,
      value: { timestamp: Date.now() },
    });
    emitSignal(
      assistant,
      PrefrontalSignalType.STATUS_CHANGED,
      { status: 'listening', timestamp: Date.now() },
      'offscreen-assistant:offscreen-prefrontal',
    );
    emitSignal(
      assistant,
      HippocampusSignalType.READY,
      { embeddingsReady: true, llmAvailable: true, embeddingsBackend: 'webgpu', timestamp: Date.now() },
      'offscreen-assistant:offscreen-hippocampus',
    );

    // Set up real OffscreenBrainUca state with a tool + visible session + active turn + visual frame
    const toolsByName = {
      'page.click_at': {
        name: 'page.click_at',
        description: 'Click element',
        inputSchema: { type: 'object', properties: { eid: { type: 'string' } } },
        domain: 'interaction-page',
        executor: 'communication',
        resource: 'page',
        readOnly: false,
      },
    };
    dispatcher.updateDisposition?.({ toolsByName });
    emitSignal(
      brain,
      ToolDispatcherSignalType.TOOLS_UPDATED,
      {
        domainTools: {},
        toolsByName,
        timestamp: Date.now(),
      },
      'offscreen-assistant:offscreen-brain:offscreen-tool-dispatcher',
    );

    const url = 'https://portal.example/madrid/piso-123';
    const navSession = {
      currentWindowId: 1,
      currentTabId: 55,
      currentUrl: url,
      currentTitle: 'Piso en Madrid',
      isCurrentTabVisible: true,
      openTabs: [],
      history: [],
      updatedAt: Date.now(),
    };
    dispatcher.updateDisposition?.({ navigationSession: navSession });
    emitSignal(
      brain,
      ToolDispatcherSignalType.SESSION_UPDATED,
      {
        session: navSession,
        timestamp: Date.now(),
      },
      'offscreen-assistant:offscreen-brain:offscreen-tool-dispatcher',
    );

    const actionHash = 'ah_burst_e2e_1';
    emitSignal(
      brain,
      BrainSignalType.RESUME,
      { reason: 'pip-opened', timestamp: Date.now() },
      'offscreen-assistant',
    );
    emitSignal(
      brain,
      BrainSignalType.TURN,
      {
        turnId: 'turn_burst_1',
        language: 'es',
        userMessage: 'Abre los detalles del piso',
        aim: { description: 'Abrir detalles del piso' },
        actionHash,
        actionHashExpiresAt: Date.now() + 45_000,
        timestamp: Date.now(),
      },
      'offscreen-assistant',
    );
    const prePlanCallId = brain.body?.activePrePlanCaptureCallId as string | null;
    if (prePlanCallId) {
      emitSignal(
        brain,
        ToolDispatcherSignalType.VISUAL_CAPTURED,
        {
          callId: prePlanCallId,
          imageDataUrl: 'data:image/jpeg;base64,PREPLAN',
          url,
          title: 'Piso en Madrid',
          timestamp: Date.now(),
        },
        'offscreen-assistant:offscreen-brain:offscreen-tool-dispatcher',
      );
    }
    emitSignal(
      brain,
      LlmSignalType.ITEM,
      {
        key: 'actions',
        index: 0,
        item: { tool: 'page.click_at', argsJson: JSON.stringify({ eid: 'btn_details' }) },
        timestamp: Date.now(),
      },
      'offscreen-assistant:offscreen-brain:offscreen-llm',
    );
    emitSignal(
      brain,
      LlmSignalType.FIELDS,
      {
        actions: [{ tool: 'page.click_at', argsJson: JSON.stringify({ eid: 'btn_details' }) }],
        timestamp: Date.now(),
      },
      'offscreen-assistant:offscreen-brain:offscreen-llm',
    );
    emitSignal(
      brain,
      ToolDispatcherSignalType.TASK_COMPLETED,
      {
        taskId: 'turn_burst_1',
        goal: 'Abrir detalles del piso',
        status: 'completed',
        results: [
          {
            callId: 'c1',
            tool: 'page.click_at',
            ok: true,
            summary: 'Clicked details',
            readOnly: false,
            isNavigationAction: false,
          },
        ],
        isPureNonVisualData: false,
        allStepsFailed: false,
        timestamp: Date.now(),
      },
      'offscreen-assistant:offscreen-brain:offscreen-tool-dispatcher',
    );

    const clickEvt = {
      eventId: 'evt_burst_1',
      eventType: 'click' as const,
      actionHash,
      origin: 'assisted' as const,
      tabId: 55,
      url,
      title: 'Piso en Madrid',
      viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 0 },
      target: {
        eid: 'btn_details',
        tag: 'button',
        elementType: 'button',
        text: 'Ver detalles',
        rect: { x: 200, y: 200, left: 150, top: 180, width: 100, height: 40 },
      },
      timestamp: Date.now(),
    };
    emitSignal(
      brain,
      FrameWindowSignalType.FRAME_READY,
      {
        frameId: 'frame_burst_1',
        actionHash,
        origin: 'assisted',
        frameIndex: 1,
        maxFrames: 2,
        tabId: 55,
        url,
        title: 'Piso en Madrid',
        viewport: clickEvt.viewport,
        primaryEvent: clickEvt,
        events: [clickEvt],
        timestamp: Date.now(),
      },
      'offscreen-assistant:offscreen-brain:offscreen-frame-window',
    );
    emitSignal(
      brain,
      ToolDispatcherSignalType.VISUAL_CAPTURED,
      {
        callId: 'frame_burst_1',
        imageDataUrl: 'data:image/jpeg;base64,FRAME1',
        url,
        title: 'Piso en Madrid',
        timestamp: Date.now(),
      },
      'offscreen-assistant:offscreen-brain:offscreen-tool-dispatcher',
    );

    // Reset logs right before Brain visual completion patch fires both brain.completed + brain.page-knowledge synchronously
    embedRequests.length = 0;
    emissionOrder.length = 0;

    emitSignal(
      brain,
      LlmSignalType.FIELDS,
      {
        targetDescription: 'Property details panel',
        visualContext: 'Detalles del piso: 3 habitaciones, 95 m2, terraza.',
        goalStatus: 'achieved',
        observedControls: ['Ver detalles', 'Contactar'],
        appliedFilters: ['3 habitaciones'],
        elements: [],
        timestamp: Date.now(),
      },
      'offscreen-assistant:offscreen-brain:offscreen-llm',
    );
    await flushPipeline();

    // 1) brain.completed runs BEFORE brain.page-knowledge, and Hippocampus emits embeddings.embed ONCE (not twice!)
    assert.deepEqual(emissionOrder, [
      'brain.completed',
      'brain.page-knowledge',
      'embeddings.embed',
    ]);
    assert.equal(embedRequests.length, 1);

    // 2) Subsequent parent syncCatalog() burst + child LlmStatus must NOT replay embeddings.embed AND must preserve activePipelineOp
    emitSignal(
      hippo,
      LlmSignalType.STATUS,
      { status: 'ready', driver: LlmDriver.PROMPT_API },
      'offscreen-assistant:offscreen-hippocampus:offscreen-llm',
    );
    emitSignal(
      assistant,
      PrefrontalSignalType.STATUS_CHANGED,
      { status: 'speaking', timestamp: Date.now() },
      'offscreen-assistant:offscreen-prefrontal',
    );
    assert.equal(embedRequests.length, 1);
    const activeOp = hippo.body?.activePipelineOp as { requestId: string; activeEmbedRequestId?: string } | null;
    assert.ok(activeOp);
    assert.equal(activeOp.activeEmbedRequestId, embedRequests[0].requestId);

    // 3) embeddings.embedded triggers embedding-search.memory-upsert cleanly
    emitSignal(
      hippo,
      EmbeddingsSignalType.EMBEDDED,
      {
        requestId: embedRequests[0].requestId,
        vector: [0.25, 0.5, 0.75],
        strategy: TEST_STRATEGY,
        timestamp: Date.now(),
      },
      'offscreen-assistant:offscreen-hippocampus:offscreen-embeddings',
    );
    await flushPipeline();
    assert.equal(memoryUpserts.length, 1);
    assert.equal(memoryUpserts[0].requestId, activeOp.requestId);
    assert.equal(memoryUpserts[0].canonicalName, 'page:https://portal.example/madrid/piso-123');

    assistant.denervate();
  });
});
