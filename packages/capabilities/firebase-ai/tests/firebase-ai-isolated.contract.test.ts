import assert from 'node:assert/strict';
import test from 'node:test';
import {
  FIREBASE_HYBRID_STATUS_STORAGE_KEY,
  FirebaseAiAppCheckMode,
  FirebaseAiInferenceMode,
  SignalType,
} from '../src/constants.mts';
import { OffscreenFirebaseAi } from '../src/engine/offscreen.mts';
import { resolveFirebaseConfigFingerprint } from '../src/helpers.mts';
import {
  destroyFirebaseRuntime,
  ensureFirebaseInitialized,
  executeFirebaseInfer,
  executeFirebaseStream,
  getRuntimeState,
} from '../src/runtime.mts';
import {
  configurePayloadSchema,
  inferPayloadSchema,
  streamPayloadSchema,
} from '../src/schema.mts';
import type { FirebaseAiConfigurePayload } from '../src/types.mts';

function buildConfigurePayload(
  overrides?: Partial<FirebaseAiConfigurePayload>,
): FirebaseAiConfigurePayload {
  return configurePayloadSchema.parse({
    firebaseConfig: {
      apiKey: 'test-api-key',
      projectId: 'test-project-id',
      appId: '1:1234567890:web:abcdef123456',
    },
    appName: 'nhiko-test-isolated-app',
    appCheck: { mode: FirebaseAiAppCheckMode.NONE },
    auth: { anonymous: false },
    defaultMode: FirebaseAiInferenceMode.ONLY_IN_CLOUD,
    ...overrides,
  });
}

function installMockChromeStorage(): {
  writes: Array<Record<string, unknown>>;
  restore: () => void;
} {
  const prevChrome = (globalThis as { chrome?: unknown }).chrome;
  const writes: Array<Record<string, unknown>> = [];
  (globalThis as { chrome?: unknown }).chrome = {
    storage: {
      local: {
        set: async (record: Record<string, unknown>) => {
          writes.push(record);
        },
      },
    },
  };
  return {
    writes,
    restore: () => {
      if (prevChrome === undefined) {
        delete (globalThis as { chrome?: unknown }).chrome;
      } else {
        (globalThis as { chrome?: unknown }).chrome = prevChrome;
      }
    },
  };
}

function installMockGeminiFetch(): () => void {
  const prevFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const isStream = url.includes('streamGenerateContent');
    if (isStream) {
      const payload = JSON.stringify({
        candidates: [
          {
            content: { role: 'model', parts: [{ text: 'isolated-stream-ok' }] },
            finishReason: 'STOP',
          },
        ],
      });
      const sseBody = `data: ${payload}\n\n`;
      const encoder = new TextEncoder();
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(encoder.encode(sseBody));
          controller.close();
        },
      });
      return new Response(body, {
        status: 200,
        headers: { 'Content-Type': 'text/event-stream' },
      });
    }
    return new Response(
      JSON.stringify({
        candidates: [
          {
            content: { role: 'model', parts: [{ text: 'isolated-infer-ok' }] },
            finishReason: 'STOP',
          },
        ],
      }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      },
    );
  }) as typeof fetch;

  return () => {
    globalThis.fetch = prevFetch;
  };
}

async function consumeStream(stream: ReadableStream<string>): Promise<string> {
  const reader = stream.getReader();
  let output = '';
  while (true) {
    const next = await reader.read();
    if (next.done) {
      break;
    }
    output += next.value;
  }
  return output;
}

async function waitForCondition(predicate: () => boolean, timeoutMs = 1500): Promise<void> {
  const start = Date.now();
  while (!predicate() && Date.now() - start < timeoutMs) {
    await new Promise((resolve) => setTimeout(resolve, 15));
  }
  assert.equal(predicate(), true, `Condition not met within ${timeoutMs}ms`);
}

test('firebase-ai schemas accept isolatedBridge and exclude it from config fingerprint', () => {
  const baseConfig = buildConfigurePayload();
  const isolatedConfig = buildConfigurePayload({ isolatedBridge: true });

  assert.equal(baseConfig.isolatedBridge, undefined);
  assert.equal(isolatedConfig.isolatedBridge, true);
  assert.equal(
    resolveFirebaseConfigFingerprint(isolatedConfig),
    resolveFirebaseConfigFingerprint(baseConfig),
  );

  const parsedInfer = inferPayloadSchema.parse({
    prompt: 'Audit factual trace',
    isolatedBridge: true,
  });
  const parsedStream = streamPayloadSchema.parse({
    prompt: 'Stream background analysis',
    isolatedBridge: true,
  });

  assert.equal(parsedInfer.isolatedBridge, true);
  assert.equal(parsedStream.isolatedBridge, true);
});

test('OffscreenFirebaseAi updates state.config.isolatedBridge cleanly on matching configure', async () => {
  const bus = new EventTarget();
  const capability = new OffscreenFirebaseAi('offscreen-firebase-ai-isolated-test');
  let readyCount = 0;
  bus.addEventListener(SignalType.READY, () => {
    readyCount += 1;
  });

  try {
    capability.innervate(bus);
    const initialConfig = buildConfigurePayload({ isolatedBridge: false });
    bus.dispatchEvent(
      new CustomEvent(SignalType.CONFIGURE, {
        detail: {
          property: SignalType.CONFIGURE,
          source: 'test-harness',
          value: initialConfig,
          timestamp: Date.now(),
        },
        bubbles: true,
      }),
    );

    await waitForCondition(() => readyCount === 1);
    assert.equal(getRuntimeState(capability).config?.isolatedBridge, false);

    bus.dispatchEvent(
      new CustomEvent(SignalType.CONFIGURE, {
        detail: {
          property: SignalType.CONFIGURE,
          source: 'test-harness',
          value: buildConfigurePayload({ isolatedBridge: true }),
          timestamp: Date.now(),
        },
        bubbles: true,
      }),
    );

    assert.equal(readyCount, 1);
    assert.equal(getRuntimeState(capability).config?.isolatedBridge, true);
  } finally {
    await destroyFirebaseRuntime(capability);
    capability.denervate();
  }
});

test('executeFirebaseInfer and executeFirebaseStream suppress nhiko:hybrid:runtime-status when isolatedBridge is true', async () => {
  const storage = installMockChromeStorage();
  const restoreFetch = installMockGeminiFetch();
  const isolatedHost = {};
  const liveHost = {};

  try {
    await ensureFirebaseInitialized(
      isolatedHost,
      buildConfigurePayload({ isolatedBridge: true }),
    );
    await ensureFirebaseInitialized(
      liveHost,
      buildConfigurePayload({ isolatedBridge: false }),
    );

    assert.equal(getRuntimeState(isolatedHost).app, getRuntimeState(liveHost).app);

    const isolatedInfer = await executeFirebaseInfer(isolatedHost, {
      prompt: 'Background audit infer',
      mode: FirebaseAiInferenceMode.ONLY_IN_CLOUD,
    });
    assert.equal(isolatedInfer.text, 'isolated-infer-ok');
    assert.equal(storage.writes.length, 0);

    const isolatedStreamStarted = await executeFirebaseStream(isolatedHost, {
      prompt: 'Background audit stream',
      mode: FirebaseAiInferenceMode.ONLY_IN_CLOUD,
    });
    const isolatedStreamText = await consumeStream(isolatedStreamStarted.stream);
    assert.equal(isolatedStreamText, 'isolated-stream-ok');
    assert.equal(storage.writes.length, 0);

    const perCallIsolatedInfer = await executeFirebaseInfer(liveHost, {
      prompt: 'Per-call isolated infer on live host',
      mode: FirebaseAiInferenceMode.ONLY_IN_CLOUD,
      isolatedBridge: true,
    });
    assert.equal(perCallIsolatedInfer.text, 'isolated-infer-ok');
    assert.equal(storage.writes.length, 0);

    const perCallIsolatedStream = await executeFirebaseStream(liveHost, {
      prompt: 'Per-call isolated stream on live host',
      mode: FirebaseAiInferenceMode.ONLY_IN_CLOUD,
      isolatedBridge: true,
    });
    const perCallStreamText = await consumeStream(perCallIsolatedStream.stream);
    assert.equal(perCallStreamText, 'isolated-stream-ok');
    assert.equal(storage.writes.length, 0);

    const liveInfer = await executeFirebaseInfer(liveHost, {
      prompt: 'Foreground live infer',
      mode: FirebaseAiInferenceMode.ONLY_IN_CLOUD,
    });
    assert.equal(liveInfer.text, 'isolated-infer-ok');
    assert.equal(storage.writes.length, 1);
    assert.ok(FIREBASE_HYBRID_STATUS_STORAGE_KEY in storage.writes[0]);

    const liveStreamStarted = await executeFirebaseStream(liveHost, {
      prompt: 'Foreground live stream',
      mode: FirebaseAiInferenceMode.ONLY_IN_CLOUD,
    });
    const liveStreamText = await consumeStream(liveStreamStarted.stream);
    assert.equal(liveStreamText, 'isolated-stream-ok');
    assert.equal(storage.writes.length, 3);
  } finally {
    await destroyFirebaseRuntime(isolatedHost);
    await destroyFirebaseRuntime(liveHost);
    restoreFetch();
    storage.restore();
  }
});
