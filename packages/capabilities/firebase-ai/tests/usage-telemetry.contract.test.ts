import assert from 'node:assert/strict';
import test from 'node:test';
import { FirebaseAiAppCheckMode, FirebaseAiInferenceMode, SignalType } from '../src/constants.mts';
import { OffscreenFirebaseAi } from '../src/engine/offscreen.mts';
import { destroyFirebaseRuntime } from '../src/runtime.mts';
import { configurePayloadSchema, firebaseAiUsageResultSchema, inferredResultSchema } from '../src/schema.mts';
import type { FirebaseAiInferredResult, FirebaseAiUsageResult } from '../src/types.mts';

function installMockGeminiUsageFetch(): () => void {
  const prevFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const isStream = url.includes('streamGenerateContent');
    const usageMetadata = {
      promptTokenCount: 120,
      cachedContentTokenCount: 40,
      thoughtsTokenCount: 15,
      candidatesTokenCount: 32,
    };

    if (isStream) {
      const payload = JSON.stringify({
        candidates: [
          {
            content: { role: 'model', parts: [{ text: 'stream-usage-ok' }] },
            finishReason: 'STOP',
          },
        ],
        usageMetadata,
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
            content: { role: 'model', parts: [{ text: 'infer-usage-ok' }] },
            finishReason: 'STOP',
          },
        ],
        usageMetadata,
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

test('firebase-ai schemas validate durationMs, vision, and firebaseAiUsageResultSchema', () => {
  const parsedInferred = inferredResultSchema.parse({
    text: 'ok',
    functionCalls: [],
    inferenceSource: 'in_cloud',
    model: 'gemini-3.5-flash',
    mode: FirebaseAiInferenceMode.ONLY_IN_CLOUD,
    durationMs: 42,
    vision: true,
    usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5 },
    timestamp: Date.now(),
  });
  assert.equal(parsedInferred.durationMs, 42);
  assert.equal(parsedInferred.vision, true);

  const parsedUsage = firebaseAiUsageResultSchema.parse({
    model: 'gemini-3.5-flash',
    mode: FirebaseAiInferenceMode.ONLY_IN_CLOUD,
    operation: 'stream',
    inferenceSource: 'in_cloud',
    durationMs: 185,
    vision: false,
    usageMetadata: { promptTokenCount: 120, candidatesTokenCount: 32 },
    requestId: 'req_usage_1',
    timestamp: Date.now(),
  });
  assert.equal(parsedUsage.operation, 'stream');
  assert.equal(parsedUsage.durationMs, 185);
});

test('OffscreenFirebaseAi emits durationMs/vision on firebase-ai.inferred and firebase-ai.usage after stream completion', async () => {
  const restoreFetch = installMockGeminiUsageFetch();
  const bus = new EventTarget();
  const capability = new OffscreenFirebaseAi('offscreen-firebase-ai-usage-test');

  let readyCount = 0;
  const inferredEvents: FirebaseAiInferredResult[] = [];
  const usageEvents: FirebaseAiUsageResult[] = [];
  let streamedStream: ReadableStream<string> | undefined;

  bus.addEventListener(SignalType.READY, () => {
    readyCount += 1;
  });
  bus.addEventListener(SignalType.INFERRED, (event: Event) => {
    const detail = (event as CustomEvent<{ value: FirebaseAiInferredResult }>).detail;
    inferredEvents.push(detail.value);
  });
  bus.addEventListener(SignalType.STREAMED, (event: Event) => {
    const detail = (event as CustomEvent<{ value: { stream: ReadableStream<string> } }>).detail;
    streamedStream = detail.value.stream;
  });
  bus.addEventListener(SignalType.USAGE, (event: Event) => {
    const detail = (event as CustomEvent<{ value: FirebaseAiUsageResult }>).detail;
    usageEvents.push(detail.value);
  });

  const dispatch = (property: string, value: unknown): void => {
    bus.dispatchEvent(
      new CustomEvent(property, {
        detail: {
          property,
          source: 'test-harness',
          value,
          timestamp: Date.now(),
        },
        bubbles: true,
      }),
    );
  };

  try {
    capability.innervate(bus);
    dispatch(
      SignalType.CONFIGURE,
      configurePayloadSchema.parse({
        firebaseConfig: {
          apiKey: 'test-api-key',
          projectId: 'test-project-id',
          appId: '1:1234567890:web:abcdef123456',
        },
        appName: 'nhiko-test-usage-app',
        appCheck: { mode: FirebaseAiAppCheckMode.NONE },
        auth: { anonymous: false },
        defaultMode: FirebaseAiInferenceMode.ONLY_IN_CLOUD,
        isolatedBridge: true,
      }),
    );

    await waitForCondition(() => readyCount === 1);

    dispatch(SignalType.INFER, {
      prompt: 'Check infer telemetry',
      mode: FirebaseAiInferenceMode.ONLY_IN_CLOUD,
      imageDataUrl: 'data:image/jpeg;base64,AAAA',
      requestId: 'req_infer_usage',
    });

    await waitForCondition(() => inferredEvents.length === 1);
    assert.equal(usageEvents.length, 0);
    assert.equal(inferredEvents[0].text, 'infer-usage-ok');
    assert.equal(inferredEvents[0].vision, true);
    assert.equal(typeof inferredEvents[0].durationMs, 'number');
    assert.ok((inferredEvents[0].durationMs ?? -1) >= 0);
    assert.equal(inferredEvents[0].inferenceSource, 'in_cloud');
    assert.equal(inferredEvents[0].usageMetadata?.promptTokenCount, 120);

    dispatch(SignalType.STREAM, {
      prompt: 'Check stream usage telemetry',
      mode: FirebaseAiInferenceMode.ONLY_IN_CLOUD,
      requestId: 'req_stream_usage',
    });

    await waitForCondition(() => Boolean(streamedStream));
    const streamedText = await consumeStream(streamedStream as ReadableStream<string>);
    assert.equal(streamedText, 'stream-usage-ok');

    await waitForCondition(() => usageEvents.length === 1);
    assert.equal(usageEvents[0].operation, 'stream');
    assert.equal(usageEvents[0].model, 'gemini-3.5-flash');
    assert.equal(usageEvents[0].mode, FirebaseAiInferenceMode.ONLY_IN_CLOUD);
    assert.equal(usageEvents[0].inferenceSource, 'in_cloud');
    assert.equal(usageEvents[0].vision, false);
    assert.equal(usageEvents[0].requestId, 'req_stream_usage');
    assert.ok(usageEvents[0].durationMs >= 0);
    assert.equal(usageEvents[0].usageMetadata?.promptTokenCount, 120);
    assert.equal(usageEvents[0].usageMetadata?.cachedContentTokenCount, 40);
    assert.equal(usageEvents[0].usageMetadata?.thoughtsTokenCount, 15);
    assert.equal(usageEvents[0].usageMetadata?.candidatesTokenCount, 32);
  } finally {
    await destroyFirebaseRuntime(capability);
    capability.denervate();
    restoreFetch();
  }
});
