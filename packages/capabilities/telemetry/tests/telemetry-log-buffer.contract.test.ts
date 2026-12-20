import assert from 'node:assert/strict';
import test from 'node:test';
import { BaseTelemetry } from '../src/base.mts';
import { EngineTelemetry } from '../src/engine/index.mts';
import {
  TELEMETRY_LOG_CLEARED_AT_STORAGE_KEY,
  TELEMETRY_LOG_EVENT_PREFIX,
  TELEMETRY_LOG_FLUSH_DEBOUNCE_MS,
  TELEMETRY_LOG_MAX_ENTRIES_PER_SCOPE,
  TELEMETRY_LOG_MAX_LINE_CHARS,
  TELEMETRY_LOG_STORAGE_KEY_PREFIX,
} from '../src/constants.mts';
import {
  appendLogEntry,
  collectPlainTelemetryLogs,
  flushAndClearLogBuffer,
  formatPlainLogLine,
} from '../src/log-buffer.mts';
import {
  telemetryLogBucketSchema,
  telemetryLogEntrySchema,
} from '../src/schema.mts';
import type { TelemetryEvent, TelemetryLogBucket } from '../src/types.mts';

function makeEvent(overrides: Partial<TelemetryEvent> = {}): TelemetryEvent {
  return {
    type: 'activity',
    scope: 'offscreen',
    source: 'offscreen-brain',
    sourceKind: 'UCA',
    property: 'brain.completed',
    timestamp: new Date(2026, 11, 14, 9, 5, 7, 42).getTime(),
    ...overrides,
  };
}

class MemoryTelemetry extends BaseTelemetry {
  public readonly scopeValue: string;
  public readonly persistedCalls: Array<{ event: string; value: TelemetryLogBucket }> = [];
  public rejectPersist = false;

  public constructor(id: string, scopeValue: string = 'offscreen') {
    super(id);
    this.scopeValue = scopeValue;
  }

  protected override getRuntimeScope(): string {
    return this.scopeValue;
  }

  protected override async persistScopeLogs(event: string, value: unknown): Promise<void> {
    if (this.rejectPersist) {
      throw new Error('Simulated storage failure');
    }
    this.persistedCalls.push({
      event,
      value: telemetryLogBucketSchema.parse(value),
    });
  }
}

test('formatPlainLogLine formats HH:MM:SS.mmm prefix, collapses newlines, strips %c, redacts secrets, and caps length', () => {
  const event = makeEvent({
    scope: 'engine',
    source: 'engine-nav',
    sourceKind: 'CAPABILITY',
  });
  const header = [
    'navigation.completed → line1\nline2\r\nline3',
    'imageDataUrl="data:image/jpeg;base64,SECRET_B64"',
    'unquoted=imageDataUrl=data:image/png;base64,UNQUOTED_IMG_SECRET',
    'actionHash="hash_secret_123"',
    '{"img":"data:image/webp;base64,JSON_WEBP_SECRET","ok":true}',
    'extra=data:image/png;base64,INLINE_PNG_SECRET',
  ].join(' ');

  const formatted = formatPlainLogLine(event, '⚙️', header);

  assert.equal(formatted.startsWith('09:05:07.042  [engine] CAPABILITY: engine-nav ⚙️ '), true);
  assert.equal(formatted.includes('\n'), false);
  assert.equal(formatted.includes('\r'), false);
  assert.equal(formatted.includes('%c'), false);
  assert.equal(formatted.includes('SECRET_B64'), false);
  assert.equal(formatted.includes('UNQUOTED_IMG_SECRET'), false);
  assert.equal(formatted.includes('JSON_WEBP_SECRET'), false);
  assert.equal(formatted.includes('hash_secret_123'), false);
  assert.equal(formatted.includes('INLINE_PNG_SECRET'), false);
  assert.equal(formatted.includes('data:image/'), false);
  assert.equal(formatted.includes('"ok":true'), true);
  assert.equal(formatted.includes('line1 line2 line3'), true);

  const oversized = formatPlainLogLine(event, '🧠', 'X'.repeat(TELEMETRY_LOG_MAX_LINE_CHARS + 120));
  assert.equal(oversized.length, TELEMETRY_LOG_MAX_LINE_CHARS);
  assert.equal(oversized.endsWith('…'), true);
});

test('appendLogEntry enforces ring-buffer cap of 500 entries and debounces flush cleanly', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const owner = {};
  const persisted: Array<{ event: string; value: TelemetryLogBucket }> = [];
  const persist = async (event: string, value: unknown): Promise<void> => {
    persisted.push({ event, value: value as TelemetryLogBucket });
  };

  for (let i = 1; i <= TELEMETRY_LOG_MAX_ENTRIES_PER_SCOPE + 25; i += 1) {
    appendLogEntry(owner, 'engine', 1_000 + i, `entry-${i}`, persist);
  }

  assert.equal(persisted.length, 0);
  t.mock.timers.tick(TELEMETRY_LOG_FLUSH_DEBOUNCE_MS);
  await Promise.resolve();

  assert.equal(persisted.length, 1);
  assert.equal(persisted[0]?.event, `${TELEMETRY_LOG_EVENT_PREFIX}engine`);
  const parsedBucket = telemetryLogBucketSchema.parse(persisted[0]?.value);
  assert.equal(parsedBucket.scope, 'engine');
  assert.equal(parsedBucket.entries.length, TELEMETRY_LOG_MAX_ENTRIES_PER_SCOPE);
  assert.equal(parsedBucket.entries[0]?.line, 'entry-26');
  assert.equal(parsedBucket.entries[0]?.seq, 26);
  assert.equal(
    parsedBucket.entries[TELEMETRY_LOG_MAX_ENTRIES_PER_SCOPE - 1]?.line,
    `entry-${TELEMETRY_LOG_MAX_ENTRIES_PER_SCOPE + 25}`,
  );
  assert.equal(
    telemetryLogEntrySchema.safeParse(parsedBucket.entries[0]).success,
    true,
  );

  flushAndClearLogBuffer(owner, 'engine', persist);
  await Promise.resolve();
  assert.equal(persisted.length, 1);
});

test('flushAndClearLogBuffer skips clean/empty buffers, flushes dirty buffers, cancels timer, and swallows errors', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const cleanOwner = {};
  let cleanCalls = 0;
  flushAndClearLogBuffer(cleanOwner, 'page', async () => {
    cleanCalls += 1;
  });
  assert.equal(cleanCalls, 0);

  const dirtyOwner = {};
  const flushes: TelemetryLogBucket[] = [];
  let shouldFail = false;
  const persist = async (_event: string, value: unknown): Promise<void> => {
    if (shouldFail) {
      throw new Error('async write failed');
    }
    flushes.push(value as TelemetryLogBucket);
  };

  appendLogEntry(dirtyOwner, 'page', 2_000, 'page-line-1', persist);
  flushAndClearLogBuffer(dirtyOwner, 'page', persist);
  await Promise.resolve();
  assert.equal(flushes.length, 1);
  assert.equal(flushes[0]?.entries[0]?.line, 'page-line-1');

  t.mock.timers.tick(TELEMETRY_LOG_FLUSH_DEBOUNCE_MS * 2);
  await Promise.resolve();
  assert.equal(flushes.length, 1);

  shouldFail = true;
  appendLogEntry(dirtyOwner, 'page', 3_000, 'page-line-2', persist);
  flushAndClearLogBuffer(dirtyOwner, 'page', persist);
  await Promise.resolve();
  assert.equal(flushes.length, 1);
});

test('collectPlainTelemetryLogs unwraps StoredSignalEnvelope, filters clearedAt strictly, and sorts by (ts, seq, scope)', () => {
  const sessionEntries: Record<string, unknown> = {
    [TELEMETRY_LOG_CLEARED_AT_STORAGE_KEY]: 150,
    'signal::brain.tools': { value: ['not-a-log'] },
    [`${TELEMETRY_LOG_STORAGE_KEY_PREFIX}page`]: {
      event: `${TELEMETRY_LOG_EVENT_PREFIX}page`,
      key: `${TELEMETRY_LOG_EVENT_PREFIX}page`,
      writerId: 'pages-telemetry',
      timestamp: 500,
      value: {
        scope: 'page',
        updatedAt: 500,
        entries: [
          { ts: 150, seq: 1, scope: 'page', line: 'at-watermark-excluded' },
          { ts: 200, seq: 1, scope: 'page', line: 'page-200-seq1' },
          { ts: 300, seq: 2, scope: 'page', line: 'page-300-seq2' },
        ],
      },
    },
    [`${TELEMETRY_LOG_STORAGE_KEY_PREFIX}engine`]: {
      scope: 'engine',
      updatedAt: 500,
      entries: [
        { ts: 100, seq: 1, scope: 'engine', line: 'before-watermark-excluded' },
        { ts: 200, seq: 1, scope: 'engine', line: 'engine-200-seq1' },
        { ts: 300, seq: 1, scope: 'engine', line: 'engine-300-seq1' },
      ],
    },
    [`${TELEMETRY_LOG_STORAGE_KEY_PREFIX}offscreen`]: {
      event: `${TELEMETRY_LOG_EVENT_PREFIX}offscreen`,
      key: `${TELEMETRY_LOG_EVENT_PREFIX}offscreen`,
      timestamp: 500,
      value: {
        scope: 'offscreen',
        updatedAt: 500,
        entries: [
          { ts: 200, seq: 1, scope: 'offscreen', line: 'offscreen-200-seq1' },
          { ts: 250, seq: 1, scope: 'offscreen', line: 'offscreen-250-seq1' },
        ],
      },
    },
    [`${TELEMETRY_LOG_STORAGE_KEY_PREFIX}broken`]: { value: null },
  };

  const result = collectPlainTelemetryLogs(sessionEntries, 150);

  assert.equal(result.count, 6);
  assert.equal(
    result.text,
    [
      'engine-200-seq1',
      'offscreen-200-seq1',
      'page-200-seq1',
      'offscreen-250-seq1',
      'engine-300-seq1',
      'page-300-seq2',
    ].join('\n'),
  );
});

test('BaseTelemetry suppresses telemetry.logs.* communication signals even when filter overrides DEFAULT_FILTER, and denervate flushes and cleans timers', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const telemetry = new MemoryTelemetry('mem-telemetry', 'offscreen');
  const originalConsoleLog = console.log;
  console.log = () => {};

  try {
    telemetry.innervate();
    telemetry.updateDisposition({
      filter: ['*'],
      logToConsole: false,
    });

    assert.equal(telemetry.persistedCalls.length, 0);

    const dispatch = (property: string, value: unknown): void => {
      telemetry.target?.dispatchEvent(
        new CustomEvent('*', {
          detail: {
            source: 'communication',
            sourceKind: 'CAPABILITY',
            property,
            value,
            timestamp: 1_700_000_000_123,
          },
          bubbles: true,
        }),
      );
    };

    dispatch('communication.changed', {
      event: `${TELEMETRY_LOG_EVENT_PREFIX}offscreen`,
      key: `${TELEMETRY_LOG_EVENT_PREFIX}offscreen`,
      value: { scope: 'offscreen', entries: [], updatedAt: 1 },
    });
    dispatch('communication.set-completed', {
      event: `${TELEMETRY_LOG_EVENT_PREFIX}engine`,
      key: `${TELEMETRY_LOG_STORAGE_KEY_PREFIX}engine`,
      value: { scope: 'engine', entries: [], updatedAt: 2 },
    });
    dispatch('communication.changed', {
      event: 'brain.tools',
      key: 'brain.tools',
      value: { count: 4 },
    });

    telemetry.denervate();
    await Promise.resolve();

    assert.equal(telemetry.persistedCalls.length, 1);
    assert.equal(telemetry.persistedCalls[0]?.event, `${TELEMETRY_LOG_EVENT_PREFIX}offscreen`);
    const entries = telemetry.persistedCalls[0]?.value.entries ?? [];
    assert.equal(entries.length, 1);
    assert.equal(entries[0]?.line.includes('communication.changed'), true);
    assert.equal(entries[0]?.line.includes('telemetry.logs.'), false);

    t.mock.timers.tick(TELEMETRY_LOG_FLUSH_DEBOUNCE_MS * 2);
    await Promise.resolve();
    assert.equal(telemetry.persistedCalls.length, 1);

    telemetry.rejectPersist = true;
    telemetry.innervate();
    dispatch('brain.completed', { summary: 'Done' });
    telemetry.denervate();
    await Promise.resolve();
  } finally {
    console.log = originalConsoleLog;
    telemetry.denervate();
  }
});

test('EngineTelemetry and formatPlainLogLine record inline previews for embeddings.{ready,embedded} and hippocampus.{ready,recalled}', async () => {
  const sessionStore: Record<string, unknown> = {};
  const globalObj = globalThis as { chrome?: unknown };
  const originalChrome = globalObj.chrome;
  globalObj.chrome = {
    storage: {
      session: {
        set: async (entries: Record<string, unknown>): Promise<void> => {
          Object.assign(sessionStore, entries);
        },
      },
    },
  };

  const loggedHeaders: string[] = [];
  const originalConsoleLog = console.log;
  console.log = (...args: unknown[]) => {
    loggedHeaders.push(String(args[0] ?? ''));
  };

  const telemetry = new EngineTelemetry('test-engine-telemetry');

  try {
    const directPlainLine = formatPlainLogLine(
      makeEvent({
        scope: 'offscreen',
        source: 'offscreen-embeddings',
        sourceKind: 'CAPABILITY',
        property: 'embeddings.ready',
      }),
      '📡',
      'embeddings.ready → backend=webgpu model=embeddinggemma-300m dim=256',
    );
    assert.equal(
      directPlainLine.includes(
        '[offscreen] CAPABILITY: offscreen-embeddings 📡 embeddings.ready → backend=webgpu model=embeddinggemma-300m dim=256',
      ),
      true,
    );

    telemetry.innervate();
    const emit = (source: string, sourceKind: 'UCA' | 'CAPABILITY', property: string, value: unknown): void => {
      telemetry.target?.dispatchEvent(
        new CustomEvent('*', {
          detail: {
            source,
            sourceKind,
            property,
            value,
            timestamp: new Date(2026, 11, 14, 10, 15, 30, 50).getTime(),
          },
          bubbles: true,
        }),
      );
    };

    emit('offscreen-embeddings', 'CAPABILITY', 'embeddings.ready', {
      backend: 'webgpu',
      modelId: 'onnx-community/embeddinggemma-300m-ONNX',
      dim: 256,
      timestamp: 1_000,
    });
    emit('offscreen-embeddings', 'CAPABILITY', 'embeddings.ready', {
      backend: 'lexical',
      modelId: 'lexical-bm25',
      dim: 0,
      fallbackReason: 'WebGPU adapter unavailable',
      timestamp: 1_001,
    });
    emit('offscreen-embeddings', 'CAPABILITY', 'embeddings.embedded', {
      role: 'query',
      vector: [0.1, 0.2, 0.3, 0.4],
      strategy: {
        backend: 'webgpu',
        modelId: 'onnx-community/embeddinggemma-300m-ONNX',
        dim: 256,
      },
      timestamp: 1_002,
    });
    emit('offscreen-embeddings', 'CAPABILITY', 'embeddings.embedded', {
      role: 'document',
      vector: null,
      strategy: {
        backend: 'lexical',
        modelId: 'lexical-bm25',
        dim: 0,
      },
      timestamp: 1_003,
    });
    emit('offscreen-hippocampus', 'UCA', 'hippocampus.ready', {
      embeddingsReady: true,
      embeddingsBackend: 'wasm',
      llmAvailable: false,
      timestamp: 1_004,
    });
    emit('offscreen-hippocampus', 'UCA', 'hippocampus.recalled', {
      purpose: 'turn',
      query: 'SECRET_RAW_QUERY_SHOULD_NOT_APPEAR',
      tier1: [{ id: 'm1', content: 'SECRET_TIER1_MEMORY' }],
      tier2: [{ id: 'm2', content: 'SECRET_TIER2_MEMORY' }, { id: 'm3', content: 'SECRET_TIER2_B' }],
      tier3: [],
      tier2Formatted: 'SECRET_FORMATTED_TEXT',
      strategy: { backend: 'wasm', modelId: 'Xenova/multilingual-e5-small', dim: 384 },
      estimatedTokens: 148,
      timestamp: 1_005,
    });

    telemetry.denervate();
    await Promise.resolve();

    const collected = collectPlainTelemetryLogs(sessionStore, 0);
    const plainLines = collected.text.split('\n');

    const expectedPreviews = [
      'embeddings.ready → backend=webgpu model=onnx-community/embeddinggemma-300m-ONNX dim=256',
      'embeddings.ready → backend=lexical model=lexical-bm25 dim=0 fallback="WebGPU adapter unavailable"',
      'embeddings.embedded → backend=webgpu dim=256 role=query vec=4',
      'embeddings.embedded → backend=lexical dim=0 role=document vec=null',
      'hippocampus.ready → embeddingsReady=true backend=wasm llm=false',
      'hippocampus.recalled → purpose=turn t1=1 t2=2 t3=0 backend=wasm tok=148',
    ];

    for (const expected of expectedPreviews) {
      assert.equal(
        loggedHeaders.some((h) => h.includes(expected)),
        true,
        `Expected console header to include: ${expected}`,
      );
      assert.equal(
        plainLines.some((line) => line.includes(expected)),
        true,
        `Expected plain log line to include: ${expected}`,
      );
    }

    const webgpuHeader = loggedHeaders.find((h) => h.includes('backend=webgpu model=onnx-community'));
    assert.equal(webgpuHeader?.includes('fallback='), false);

    assert.equal(collected.text.includes('SECRET_RAW_QUERY_SHOULD_NOT_APPEAR'), false);
    assert.equal(collected.text.includes('SECRET_TIER1_MEMORY'), false);
    assert.equal(collected.text.includes('SECRET_TIER2_MEMORY'), false);
    assert.equal(collected.text.includes('SECRET_FORMATTED_TEXT'), false);
  } finally {
    console.log = originalConsoleLog;
    globalObj.chrome = originalChrome;
    telemetry.denervate();
  }
});
