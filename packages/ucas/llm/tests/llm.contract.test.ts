import assert from 'node:assert/strict';
import test from 'node:test';
import { SignalType as CommunicationSignalType } from '@nhiko/capability-communication/engine';
import { SignalType as FirebaseAiSignalType } from '@nhiko/capability-firebase-ai/constants';
import { SignalType as PromptApiSignalType } from '@nhiko/capability-prompt-api/constants';
import { SignalType as StreamTransformerSignalType } from '@nhiko/capability-stream-transformer/constants';
import {
  LLM_INTENT_PARAMETER_PROFILES,
  LlmIntent,
  LlmRoutingPolicy,
  LlmStatus,
  SignalType as LlmSignalType,
} from '../src/constants.mjs';
import { OffscreenLlmUca } from '../src/engine/offscreen.mjs';

function emitSignal(
  uca: { target?: EventTarget },
  property: string,
  value: unknown,
  source = 'test',
): void {
  uca.target?.dispatchEvent(
    new CustomEvent(property, {
      detail: { source, property, value, timestamp: Date.now() },
      bubbles: true,
    }),
  );
}

function listenSignal<T = unknown>(
  uca: { target?: EventTarget },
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

test('LLM_INTENT_PARAMETER_PROFILES raises FAST maxTokens to 1024 for non-truncated visual JSON', () => {
  assert.equal(LLM_INTENT_PARAMETER_PROFILES[LlmIntent.FAST].maxTokens, 1024);
  assert.equal(LLM_INTENT_PARAMETER_PROFILES[LlmIntent.FAST].thinkingLevel, 'MINIMAL');
});

test('OffscreenLlmUca supersedes in-flight firebase-ai.infer with ABORT strictly before INFER and ignores stale fb_infer_* responses and errors', () => {
  const llm = new OffscreenLlmUca();
  llm.innervate();

  const orderedFirebaseOps: string[] = [];
  const inferRequests: Array<{ requestId?: string; prompt?: string }> = [];
  const responses: Array<{ text: string }> = [];
  const errors: Array<{ operation: string; message: string }> = [];

  listenSignal(llm, FirebaseAiSignalType.ABORT, () => {
    orderedFirebaseOps.push('abort');
  });
  listenSignal<{ requestId?: string; prompt?: string }>(llm, FirebaseAiSignalType.INFER, (val) => {
    orderedFirebaseOps.push(`infer:${val.requestId ?? ''}`);
    inferRequests.push(val);
  });
  listenSignal<{ text: string }>(llm, LlmSignalType.RESPONSE, (val) => responses.push(val));
  listenSignal<{ operation: string; message: string }>(llm, LlmSignalType.ERROR, (val) =>
    errors.push(val),
  );

  emitSignal(llm, LlmSignalType.CONFIGURE, {
    policy: LlmRoutingPolicy.REMOTE_ONLY,
    language: 'es',
  });
  emitSignal(
    llm,
    FirebaseAiSignalType.READY,
    {
      configured: true,
      backend: 'google-ai',
      appName: 'test',
      uid: 'uid-1',
      appCheckMode: 'none',
      defaultModel: 'gemini-3.5-flash',
      defaultMode: 'prefer_in_cloud',
      timestamp: Date.now(),
    },
    'offscreen-llm:offscreen-firebase-ai',
  );

  // 1st cloud infer launches fb_infer_1
  emitSignal(llm, LlmSignalType.INFER, {
    prompt: 'First prompt',
    intent: LlmIntent.FAST,
  });
  assert.deepEqual(orderedFirebaseOps, ['infer:fb_infer_1']);

  // 2nd cloud infer while 1st is in flight MUST pulse ABORT strictly before fb_infer_2
  emitSignal(llm, LlmSignalType.INFER, {
    prompt: 'Second superseding prompt',
    intent: LlmIntent.TOOLING,
  });
  assert.deepEqual(orderedFirebaseOps, ['infer:fb_infer_1', 'abort', 'infer:fb_infer_2']);
  assert.equal(inferRequests[1].requestId, 'fb_infer_2');

  // Late response and error for superseded fb_infer_1 MUST be ignored
  emitSignal(
    llm,
    FirebaseAiSignalType.INFERRED,
    {
      requestId: 'fb_infer_1',
      text: '{"stale":true}',
      functionCalls: [],
      model: 'gemini-3.5-flash-lite',
      mode: 'prefer_in_cloud',
      timestamp: Date.now(),
    },
    'offscreen-llm:offscreen-firebase-ai',
  );
  emitSignal(
    llm,
    FirebaseAiSignalType.ERROR,
    {
      requestId: 'fb_infer_1',
      operation: 'infer',
      message: 'Aborted stale infer',
      timestamp: Date.now(),
    },
    'offscreen-llm:offscreen-firebase-ai',
  );
  assert.equal(responses.length, 0);
  assert.equal(errors.length, 0);

  // Matching fb_infer_2 resolves cleanly
  emitSignal(
    llm,
    FirebaseAiSignalType.INFERRED,
    {
      requestId: 'fb_infer_2',
      text: '{"fresh":true}',
      functionCalls: [],
      model: 'gemini-3.5-flash',
      mode: 'only_in_cloud',
      timestamp: Date.now(),
    },
    'offscreen-llm:offscreen-firebase-ai',
  );
  assert.equal(responses.length, 1);
  assert.equal(responses[0].text, '{"fresh":true}');

  // Duplicate late fb_infer_2 after pendingFirebaseOperation cleared to null MUST also be ignored
  emitSignal(
    llm,
    FirebaseAiSignalType.INFERRED,
    {
      requestId: 'fb_infer_2',
      text: '{"duplicate":true}',
      functionCalls: [],
      model: 'gemini-3.5-flash',
      mode: 'only_in_cloud',
      timestamp: Date.now(),
    },
    'offscreen-llm:offscreen-firebase-ai',
  );
  assert.equal(responses.length, 1);

  llm.denervate();
});

test('OffscreenLlmUca deduplicates llm.status writes over Communication while preserving local LlmSignalType.STATUS', () => {
  const llm = new OffscreenLlmUca();
  llm.innervate();

  const localStatuses: Array<{ status: string }> = [];
  const commStatusWrites: Array<{ event?: string; value?: { status?: string; driver?: string; provider?: string } }> = [];

  listenSignal<{ status: string }>(llm, LlmSignalType.STATUS, (val) => localStatuses.push(val));
  listenSignal<(typeof commStatusWrites)[number]>(llm, CommunicationSignalType.SET, (val) => {
    if (val?.event === 'llm.status') {
      commStatusWrites.push(val);
    }
  });

  // Initial configure -> available|gemini|remote (published once)
  emitSignal(llm, LlmSignalType.CONFIGURE, {
    policy: LlmRoutingPolicy.REMOTE_ONLY,
    language: 'es',
  });
  assert.equal(commStatusWrites.length, 1);
  assert.equal(commStatusWrites[0].value?.status, LlmStatus.AVAILABLE);

  // Firebase ready -> ready|gemini|remote (published once)
  emitSignal(
    llm,
    FirebaseAiSignalType.READY,
    {
      configured: true,
      backend: 'google-ai',
      appName: 'test',
      uid: 'uid-2',
      appCheckMode: 'none',
      defaultModel: 'gemini-3.5-flash',
      defaultMode: 'prefer_in_cloud',
      timestamp: Date.now(),
    },
    'offscreen-llm:offscreen-firebase-ai',
  );
  assert.equal(commStatusWrites.length, 2);
  assert.equal(commStatusWrites[1].value?.status, LlmStatus.READY);
  const readyLocalBeforeInfer = localStatuses.filter((s) => s.status === LlmStatus.READY).length;
  assert.equal(readyLocalBeforeInfer, 1);

  // Inferring -> Ready cycle MUST NOT write redundant llm.status to Communication, while local STATUS fires on Ready
  emitSignal(llm, LlmSignalType.INFER, {
    prompt: 'Cycle 1',
    intent: LlmIntent.FAST,
  });
  assert.equal(commStatusWrites.length, 2);

  emitSignal(
    llm,
    FirebaseAiSignalType.INFERRED,
    {
      requestId: 'fb_infer_1',
      text: 'ok',
      functionCalls: [],
      model: 'gemini-3.5-flash-lite',
      mode: 'prefer_in_cloud',
      timestamp: Date.now(),
    },
    'offscreen-llm:offscreen-firebase-ai',
  );
  assert.equal(commStatusWrites.length, 2);
  assert.equal(
    localStatuses.filter((s) => s.status === LlmStatus.READY).length,
    readyLocalBeforeInfer + 1,
  );

  // Genuine error transition publishes once over Communication
  emitSignal(llm, LlmSignalType.INFER, {
    prompt: 'Cycle 2 error',
    intent: LlmIntent.FAST,
  });
  emitSignal(
    llm,
    FirebaseAiSignalType.ERROR,
    {
      requestId: 'fb_infer_2',
      operation: 'infer',
      message: 'Network failure',
      timestamp: Date.now(),
    },
    'offscreen-llm:offscreen-firebase-ai',
  );
  assert.equal(commStatusWrites.length, 3);
  assert.equal(commStatusWrites[2].value?.status, LlmStatus.ERROR);

  // Isolated bridge lane never publishes llm.status over Communication
  const isolatedLlm = new OffscreenLlmUca('isolated-llm');
  isolatedLlm.innervate();
  const isolatedCommWrites: unknown[] = [];
  listenSignal<{ event?: string }>(isolatedLlm, CommunicationSignalType.SET, (val) => {
    if (val?.event === 'llm.status') {
      isolatedCommWrites.push(val);
    }
  });
  emitSignal(isolatedLlm, LlmSignalType.CONFIGURE, {
    policy: LlmRoutingPolicy.LOCAL_ONLY,
    isolatedBridge: true,
    language: 'es',
  });
  assert.equal(isolatedCommWrites.length, 0);

  llm.denervate();
  isolatedLlm.denervate();
});

test('OffscreenLlmUca propagates isolatedBridge: true onto firebase-ai.configure, firebase-ai.infer, and firebase-ai.stream', async () => {
  const globalRecord = globalThis as Record<string, unknown>;
  const previousBuildConfig = globalRecord.__NHIKO_FIREBASE_BUILD_CONFIG__;
  globalRecord.__NHIKO_FIREBASE_BUILD_CONFIG__ = {
    firebaseConfig: {
      apiKey: 'test-key',
      projectId: 'test-project',
      appId: 'test-app',
    },
    backend: 'google-ai',
    appName: 'test-isolated',
    defaultModel: 'gemini-3.5-flash',
    fastModel: 'gemini-3.5-flash-lite',
  };

  const llm = new OffscreenLlmUca('isolated-cloud-llm');
  try {
    llm.innervate();

    const configurePayloads: Array<{ isolatedBridge?: boolean }> = [];
    const inferPayloads: Array<{ isolatedBridge?: boolean; requestId?: string }> = [];
    const streamPayloads: Array<{ isolatedBridge?: boolean; requestId?: string }> = [];

    listenSignal<{ isolatedBridge?: boolean }>(llm, FirebaseAiSignalType.CONFIGURE, (val) =>
      configurePayloads.push(val),
    );
    listenSignal<{ isolatedBridge?: boolean; requestId?: string }>(
      llm,
      FirebaseAiSignalType.INFER,
      (val) => inferPayloads.push(val),
    );
    listenSignal<{ isolatedBridge?: boolean; requestId?: string }>(
      llm,
      FirebaseAiSignalType.STREAM,
      (val) => streamPayloads.push(val),
    );

    emitSignal(llm, LlmSignalType.CONFIGURE, {
      policy: LlmRoutingPolicy.REMOTE_ONLY,
      isolatedBridge: true,
      language: 'es',
    });

    assert.equal(configurePayloads.length, 1);
    assert.equal(configurePayloads[0].isolatedBridge, true);

    emitSignal(
      llm,
      FirebaseAiSignalType.READY,
      {
        configured: true,
        backend: 'google-ai',
        appName: 'test-isolated',
        uid: 'uid-iso',
        appCheckMode: 'none',
        defaultModel: 'gemini-3.5-flash',
        defaultMode: 'prefer_in_cloud',
        timestamp: Date.now(),
      },
      'isolated-cloud-llm:offscreen-firebase-ai',
    );

    emitSignal(llm, LlmSignalType.INFER, {
      prompt: 'Background audit prompt',
      intent: LlmIntent.FAST,
    });
    assert.equal(inferPayloads.length, 1);
    assert.equal(inferPayloads[0].isolatedBridge, true);

    const inputStream = new ReadableStream({
      start(controller) {
        controller.enqueue({ isFinal: true, prompt: 'Background stream prompt' });
        controller.close();
      },
    });
    emitSignal(llm, LlmSignalType.STREAM, {
      stream: inputStream,
      intent: LlmIntent.FAST,
    });

    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(streamPayloads.length, 1);
    assert.equal(streamPayloads[0].isolatedBridge, true);

    // Also verify per-call isolatedBridge: true on infer when configure did not set it
    const nonIsolatedLlm = new OffscreenLlmUca('per-call-isolated-llm');
    nonIsolatedLlm.innervate();
    const perCallInfers: Array<{ isolatedBridge?: boolean }> = [];
    const perCallConfigures: Array<{ isolatedBridge?: boolean }> = [];
    listenSignal<{ isolatedBridge?: boolean }>(
      nonIsolatedLlm,
      FirebaseAiSignalType.CONFIGURE,
      (val) => perCallConfigures.push(val),
    );
    listenSignal<{ isolatedBridge?: boolean }>(
      nonIsolatedLlm,
      FirebaseAiSignalType.INFER,
      (val) => perCallInfers.push(val),
    );
    emitSignal(nonIsolatedLlm, LlmSignalType.CONFIGURE, {
      policy: LlmRoutingPolicy.REMOTE_ONLY,
      language: 'es',
    });
    assert.equal(perCallConfigures.length, 1);
    assert.equal('isolatedBridge' in perCallConfigures[0], false);
    emitSignal(nonIsolatedLlm, LlmSignalType.INFER, {
      prompt: 'One-off isolated infer',
      intent: LlmIntent.FAST,
      isolatedBridge: true,
    });
    assert.equal(perCallInfers.length, 1);
    assert.equal(perCallInfers[0].isolatedBridge, true);
    nonIsolatedLlm.denervate();
  } finally {
    llm.denervate();
    if (previousBuildConfig === undefined) {
      delete globalRecord.__NHIKO_FIREBASE_BUILD_CONFIG__;
    } else {
      globalRecord.__NHIKO_FIREBASE_BUILD_CONFIG__ = previousBuildConfig;
    }
  }
});

test('OffscreenLlmUca forwards schema responseConstraint and emitFields to stream-transformer.transform and emits domain-agnostic llm.fields from stream-transformer.fields', async () => {
  const globalRecord = globalThis as Record<string, unknown>;
  const previousBuildConfig = globalRecord.__NHIKO_FIREBASE_BUILD_CONFIG__;
  globalRecord.__NHIKO_FIREBASE_BUILD_CONFIG__ = {
    firebaseConfig: {
      apiKey: 'test-key',
      projectId: 'test-project',
      appId: 'test-app',
    },
    backend: 'google-ai',
    appName: 'test-schema-fields',
    defaultModel: 'gemini-3.5-flash',
    fastModel: 'gemini-3.5-flash-lite',
  };

  const llm = new OffscreenLlmUca('schema-driven-llm');
  try {
    llm.innervate();

    const transformPayloads: Array<{
      schema?: Record<string, unknown>;
      emitFields?: boolean;
      streamId?: string;
    }> = [];
    const fieldsPayloads: Array<Record<string, unknown>> = [];

    listenSignal<{
      schema?: Record<string, unknown>;
      emitFields?: boolean;
      streamId?: string;
    }>(llm, StreamTransformerSignalType.TRANSFORM, (val) => transformPayloads.push(val));
    listenSignal<Record<string, unknown>>(llm, LlmSignalType.FIELDS, (val) =>
      fieldsPayloads.push(val),
    );

    emitSignal(llm, LlmSignalType.CONFIGURE, {
      policy: LlmRoutingPolicy.REMOTE_ONLY,
      language: 'es',
    });
    emitSignal(
      llm,
      FirebaseAiSignalType.READY,
      {
        configured: true,
        backend: 'google-ai',
        appName: 'test-schema-fields',
        uid: 'uid-schema',
        appCheckMode: 'none',
        defaultModel: 'gemini-3.5-flash',
        defaultMode: 'prefer_in_cloud',
        timestamp: Date.now(),
      },
      'schema-driven-llm:offscreen-firebase-ai',
    );

    const customSchema = {
      type: 'object',
      properties: {
        reply: { type: 'string' },
        customFlag: { type: 'boolean' },
        customScore: { type: 'number' },
      },
    };
    const inputStream = new ReadableStream({
      start(controller) {
        controller.enqueue({
          isFinal: true,
          prompt: 'Evaluate arbitrary schema',
          responseConstraint: customSchema,
          emitFields: true,
        });
        controller.close();
      },
    });
    emitSignal(llm, LlmSignalType.STREAM, {
      stream: inputStream,
      intent: LlmIntent.CONVERSATIONAL,
      responseConstraint: customSchema,
      emitFields: true,
    });

    await new Promise((resolve) => setTimeout(resolve, 20));

    const cloudStream = new ReadableStream<string>({
      start(controller) {
        controller.enqueue('{"reply":"ok","customFlag":true,"customScore":42}');
        controller.close();
      },
    });
    emitSignal(
      llm,
      FirebaseAiSignalType.STREAMED,
      {
        requestId: 'fb_stream_1',
        stream: cloudStream,
        model: 'gemini-3.5-flash-lite',
        mode: 'prefer_in_cloud',
        timestamp: Date.now(),
      },
      'schema-driven-llm:offscreen-firebase-ai',
    );

    assert.equal(transformPayloads.length, 1);
    assert.deepEqual(transformPayloads[0].schema, customSchema);
    assert.equal(transformPayloads[0].emitFields, true);
    assert.equal(transformPayloads[0].streamId, 'fb_1');

    // Mismatched streamId MUST be ignored
    emitSignal(
      llm,
      StreamTransformerSignalType.FIELDS,
      {
        fields: { customFlag: false },
        streamId: 'fb_999',
        timestamp: Date.now(),
      },
      'schema-driven-llm:offscreen-stream-transformer',
    );
    assert.equal(fieldsPayloads.length, 0);

    // Matching activeTransformStreamId forwards flat fields verbatim onto llm.fields
    emitSignal(
      llm,
      StreamTransformerSignalType.FIELDS,
      {
        fields: { reply: 'ok', customFlag: true, customScore: 42 },
        streamId: 'fb_1',
        timestamp: Date.now(),
      },
      'schema-driven-llm:offscreen-stream-transformer',
    );
    assert.equal(fieldsPayloads.length, 1);
    assert.deepEqual(fieldsPayloads[0], {
      reply: 'ok',
      customFlag: true,
      customScore: 42,
    });
  } finally {
    llm.denervate();
    if (previousBuildConfig === undefined) {
      delete globalRecord.__NHIKO_FIREBASE_BUILD_CONFIG__;
    } else {
      globalRecord.__NHIKO_FIREBASE_BUILD_CONFIG__ = previousBuildConfig;
    }
  }
});

test('OffscreenLlmUca stateless llm.stream with imageDataUrl and useFreshClone omits history, preserves cloudHistory/pendingAppends, forwards empty {}, and clears activeTransformStreamId on cancel', async () => {
  const globalRecord = globalThis as Record<string, unknown>;
  const previousBuildConfig = globalRecord.__NHIKO_FIREBASE_BUILD_CONFIG__;
  globalRecord.__NHIKO_FIREBASE_BUILD_CONFIG__ = {
    backend: 'google-ai',
    appName: 'test-stateless-stream',
    uid: 'uid-stateless',
    appCheckMode: 'none',
    defaultModel: 'gemini-3.5-flash',
    fastModel: 'gemini-3.5-flash-lite',
    defaultMode: 'prefer_in_cloud',
  };

  const llm = new OffscreenLlmUca('stateless-stream');
  try {
    llm.innervate();

    const firebaseStreams: Array<{
      requestId?: string;
      history?: unknown[];
      imageDataUrl?: string;
      responseJsonSchema?: Record<string, unknown>;
    }> = [];
    const fieldsPayloads: Array<Record<string, unknown>> = [];

    listenSignal<{
      requestId?: string;
      history?: unknown[];
      imageDataUrl?: string;
      responseJsonSchema?: Record<string, unknown>;
    }>(llm, FirebaseAiSignalType.STREAM, (val) => firebaseStreams.push(val));
    listenSignal<Record<string, unknown>>(llm, LlmSignalType.FIELDS, (val) =>
      fieldsPayloads.push(val),
    );

    emitSignal(llm, LlmSignalType.CONFIGURE, {
      policy: LlmRoutingPolicy.REMOTE_ONLY,
      language: 'es',
      initialPrompts: [{ role: 'system', content: 'Base system history' }],
    });
    emitSignal(
      llm,
      FirebaseAiSignalType.READY,
      {
        configured: true,
        backend: 'google-ai',
        appName: 'test-stateless-stream',
        uid: 'uid-stateless',
        appCheckMode: 'none',
        defaultModel: 'gemini-3.5-flash',
        defaultMode: 'prefer_in_cloud',
        timestamp: Date.now(),
      },
      'stateless-stream:offscreen-firebase-ai',
    );

    // Seed pendingAppends before stateless visual stream
    emitSignal(llm, LlmSignalType.APPEND, {
      role: 'user',
      content: 'Queued user note',
    });

    const visualSchema = {
      type: 'object',
      properties: {
        visualContext: { type: 'string' },
      },
    };
    const sampleImage = 'data:image/jpeg;base64,AQID';
    emitSignal(llm, LlmSignalType.STREAM, {
      prompt: 'Validate page event',
      intent: LlmIntent.FAST,
      imageDataUrl: sampleImage,
      useFreshClone: true,
      responseConstraint: visualSchema,
      emitFields: true,
    });

    assert.equal(firebaseStreams.length, 1);
    assert.equal(firebaseStreams[0].imageDataUrl, sampleImage);
    assert.equal(firebaseStreams[0].history, undefined);
    assert.deepEqual(firebaseStreams[0].responseJsonSchema, visualSchema);
    assert.deepEqual(
      (llm.disposition.aim.body as { pendingAppends?: string[] }).pendingAppends,
      ['Queued user note'],
    );

    const cloudStream = new ReadableStream<string>({
      start(controller) {
        controller.enqueue('{}');
        controller.close();
      },
    });
    emitSignal(
      llm,
      FirebaseAiSignalType.STREAMED,
      {
        requestId: 'fb_stream_1',
        stream: cloudStream,
        model: 'gemini-3.5-flash-lite',
        mode: 'prefer_in_cloud',
        timestamp: Date.now(),
      },
      'stateless-stream:offscreen-firebase-ai',
    );

    await new Promise((resolve) => setTimeout(resolve, 20));

    // cloudHistory remains empty even after completion because useFreshClone was true
    assert.deepEqual(
      (llm.disposition.aim.body as { cloudHistory?: unknown[] }).cloudHistory ?? [],
      [],
    );

    // Empty {} fields from StreamTransformer must forward cleanly with timestamp
    const fieldsBeforeManualEmpty = fieldsPayloads.length;
    emitSignal(
      llm,
      StreamTransformerSignalType.FIELDS,
      {
        fields: {},
        streamId: 'fb_1',
        timestamp: Date.now(),
      },
      'stateless-stream:offscreen-stream-transformer',
    );
    assert.equal(fieldsPayloads.length, fieldsBeforeManualEmpty + 1);
    assert.deepEqual(fieldsPayloads[fieldsPayloads.length - 1], {});

    // Start a second stream and immediately cancel; stale stream-transformer.fields must be dropped
    emitSignal(llm, LlmSignalType.STREAM, {
      prompt: 'Second stateless validation',
      intent: LlmIntent.FAST,
      useFreshClone: true,
      emitFields: true,
    });
    assert.equal(
      (llm.disposition.aim.body as { activeTransformStreamId?: string | null })
        .activeTransformStreamId,
      'fb_2',
    );

    emitSignal(llm, LlmSignalType.CANCEL, { reason: 'superseded_by_turn' });
    assert.equal(
      (llm.disposition.aim.body as { activeTransformStreamId?: string | null })
        .activeTransformStreamId,
      null,
    );

    emitSignal(
      llm,
      StreamTransformerSignalType.FIELDS,
      {
        fields: { visualContext: 'Late cancelled observation' },
        streamId: 'fb_2',
        timestamp: Date.now(),
      },
      'stateless-stream:offscreen-stream-transformer',
    );
    assert.equal(fieldsPayloads.length, fieldsBeforeManualEmpty + 1);
  } finally {
    llm.denervate();
    if (previousBuildConfig === undefined) {
      delete globalRecord.__NHIKO_FIREBASE_BUILD_CONFIG__;
    } else {
      globalRecord.__NHIKO_FIREBASE_BUILD_CONFIG__ = previousBuildConfig;
    }
  }
});

test('OffscreenLlmUca forwards emitItemKeys to stream-transformer.transform and emits correlated llm.item preserving index on identical consecutive items', async () => {
  const globalRecord = globalThis as Record<string, unknown>;
  const previousBuildConfig = globalRecord.__NHIKO_FIREBASE_BUILD_CONFIG__;
  globalRecord.__NHIKO_FIREBASE_BUILD_CONFIG__ = {
    backend: 'google-ai',
    appName: 'test-emit-items',
    uid: 'uid-items',
    appCheckMode: 'none',
    defaultModel: 'gemini-3.5-flash',
    fastModel: 'gemini-3.5-flash-lite',
    defaultMode: 'prefer_in_cloud',
  };

  const llm = new OffscreenLlmUca('emit-items-llm');
  try {
    llm.innervate();

    const transformPayloads: Array<{
      schema?: Record<string, unknown>;
      emitFields?: boolean;
      emitItemKeys?: string[];
      streamId?: string;
    }> = [];
    const emittedEvents: Array<{ kind: 'item' | 'fields'; payload: Record<string, unknown> }> = [];
    const itemPayloads: Array<{
      key: string;
      item: unknown;
      index: number;
      streamId?: string;
      timestamp: number;
    }> = [];
    const streamedReaders: Array<Promise<void>> = [];

    listenSignal<{
      schema?: Record<string, unknown>;
      emitFields?: boolean;
      emitItemKeys?: string[];
      streamId?: string;
    }>(llm, StreamTransformerSignalType.TRANSFORM, (val) => transformPayloads.push(val));
    listenSignal<(typeof itemPayloads)[number]>(llm, LlmSignalType.ITEM, (val) => {
      itemPayloads.push(val);
      emittedEvents.push({ kind: 'item', payload: val });
    });
    listenSignal<Record<string, unknown>>(llm, LlmSignalType.FIELDS, (val) => {
      emittedEvents.push({ kind: 'fields', payload: val });
    });
    listenSignal<{ stream?: ReadableStream<unknown> }>(llm, LlmSignalType.STREAMED, (val) => {
      if (val?.stream) {
        const reader = val.stream.getReader();
        streamedReaders.push(
          (async () => {
            while (true) {
              const { done } = await reader.read();
              if (done) {
                break;
              }
            }
          })(),
        );
      }
    });

    emitSignal(llm, LlmSignalType.CONFIGURE, {
      policy: LlmRoutingPolicy.REMOTE_ONLY,
      language: 'es',
    });
    emitSignal(
      llm,
      FirebaseAiSignalType.READY,
      {
        configured: true,
        backend: 'google-ai',
        appName: 'test-emit-items',
        uid: 'uid-items',
        appCheckMode: 'none',
        defaultModel: 'gemini-3.5-flash',
        defaultMode: 'prefer_in_cloud',
        timestamp: Date.now(),
      },
      'emit-items-llm:offscreen-firebase-ai',
    );

    const actionsSchema = {
      type: 'object',
      properties: {
        actions: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              tool: { type: 'string' },
            },
          },
        },
        summary: { type: 'string' },
      },
    };

    emitSignal(llm, LlmSignalType.STREAM, {
      prompt: 'Plan two identical steps',
      intent: LlmIntent.FAST,
      useFreshClone: true,
      responseConstraint: actionsSchema,
      emitFields: true,
      emitItemKeys: ['actions'],
    });

    const cloudStream = new ReadableStream<string>({
      start(controller) {
        controller.enqueue('{"actions":[{"tool":"scroll"},{"tool":"scroll"}],"summary":"done"}');
        controller.close();
      },
    });
    emitSignal(
      llm,
      FirebaseAiSignalType.STREAMED,
      {
        requestId: 'fb_stream_1',
        stream: cloudStream,
        model: 'gemini-3.5-flash-lite',
        mode: 'prefer_in_cloud',
        timestamp: Date.now(),
      },
      'emit-items-llm:offscreen-firebase-ai',
    );

    await Promise.all(streamedReaders);
    await new Promise((resolve) => setTimeout(resolve, 20));

    assert.equal(transformPayloads.length, 1);
    assert.deepEqual(transformPayloads[0].emitItemKeys, ['actions']);
    assert.equal(transformPayloads[0].streamId, 'fb_1');

    // Consecutive identical items MUST BOTH emit because index (0 vs 1) is preserved
    assert.equal(itemPayloads.length, 2);
    assert.equal(itemPayloads[0].key, 'actions');
    assert.deepEqual(itemPayloads[0].item, { tool: 'scroll' });
    assert.equal(itemPayloads[0].index, 0);
    assert.equal(itemPayloads[0].streamId, 'fb_1');
    assert.equal(typeof itemPayloads[0].timestamp, 'number');

    assert.equal(itemPayloads[1].key, 'actions');
    assert.deepEqual(itemPayloads[1].item, { tool: 'scroll' });
    assert.equal(itemPayloads[1].index, 1);
    assert.equal(itemPayloads[1].streamId, 'fb_1');
    assert.equal(typeof itemPayloads[1].timestamp, 'number');

    assert.equal(emittedEvents.length, 3);
    assert.equal(emittedEvents[0].kind, 'item');
    assert.equal(emittedEvents[1].kind, 'item');
    assert.equal(emittedEvents[2].kind, 'fields');

    // Mismatched streamId item MUST be dropped while fb_1 is still activeTransformStreamId
    const countBeforeStale = itemPayloads.length;
    emitSignal(
      llm,
      StreamTransformerSignalType.ITEM,
      {
        key: 'actions',
        item: { tool: 'stale' },
        index: 2,
        streamId: 'fb_999',
        timestamp: Date.now(),
      },
      'emit-items-llm:offscreen-stream-transformer',
    );
    assert.equal(itemPayloads.length, countBeforeStale);

    // Non-busy cancel resets emitItemKeys and activeTransformStreamId, dropping late items
    emitSignal(llm, LlmSignalType.CANCEL, { reason: 'superseded_by_turn' });
    assert.equal(
      (llm.disposition.aim.body as { emitItemKeys?: string[] }).emitItemKeys,
      undefined,
    );
    assert.equal(
      (llm.disposition.aim.body as { activeTransformStreamId?: string | null })
        .activeTransformStreamId,
      null,
    );
    emitSignal(
      llm,
      StreamTransformerSignalType.ITEM,
      {
        key: 'actions',
        item: { tool: 'late_after_cancel' },
        index: 3,
        streamId: 'fb_1',
        timestamp: Date.now(),
      },
      'emit-items-llm:offscreen-stream-transformer',
    );
    assert.equal(itemPayloads.length, countBeforeStale);

    // Incoming ReadableStream path forwards emitItemKeys and handleClear resets it
    const streamWithItems = new ReadableStream({
      start(controller) {
        controller.enqueue({ isFinal: true, prompt: 'Stream path item keys' });
        controller.close();
      },
    });
    emitSignal(llm, LlmSignalType.STREAM, {
      stream: streamWithItems,
      intent: LlmIntent.FAST,
      emitItemKeys: ['items'],
    });
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.deepEqual(
      (llm.disposition.aim.body as { emitItemKeys?: string[] }).emitItemKeys,
      ['items'],
    );
    emitSignal(llm, LlmSignalType.CLEAR, {});
    assert.equal(
      (llm.disposition.aim.body as { emitItemKeys?: string[] }).emitItemKeys,
      undefined,
    );

    emitSignal(llm, LlmSignalType.STREAM, {
      prompt: 'Destroy reset check',
      intent: LlmIntent.FAST,
      emitItemKeys: ['actions'],
    });
    assert.deepEqual(
      (llm.disposition.aim.body as { emitItemKeys?: string[] }).emitItemKeys,
      ['actions'],
    );
    emitSignal(llm, LlmSignalType.DESTROY, { reason: 'cleanup' });
    assert.equal(
      (llm.disposition.aim.body as { emitItemKeys?: string[] }).emitItemKeys,
      undefined,
    );
  } finally {
    llm.denervate();
    if (previousBuildConfig === undefined) {
      delete globalRecord.__NHIKO_FIREBASE_BUILD_CONFIG__;
    } else {
      globalRecord.__NHIKO_FIREBASE_BUILD_CONFIG__ = previousBuildConfig;
    }
  }
});

test('OffscreenLlmUca preempting an active Firebase stream after STREAMED/TRANSFORMED cleared pendingFirebaseOperation still pulses firebase-ai.abort strictly before the new stream', async () => {
  const globalRecord = globalThis as Record<string, unknown>;
  const previousBuildConfig = globalRecord.__NHIKO_FIREBASE_BUILD_CONFIG__;
  globalRecord.__NHIKO_FIREBASE_BUILD_CONFIG__ = {
    backend: 'google-ai',
    appName: 'test-preempt-stream',
    uid: 'uid-preempt',
    appCheckMode: 'none',
    defaultModel: 'gemini-3.5-flash',
    fastModel: 'gemini-3.5-flash-lite',
    defaultMode: 'prefer_in_cloud',
  };

  const llm = new OffscreenLlmUca('preempt-stream-llm');
  let stream1Controller: ReadableStreamDefaultController<string> | null = null;
  try {
    llm.innervate();

    const orderedOps: string[] = [];
    const readyStatuses: Array<{ status: string }> = [];
    const emittedItems: Array<{ key: string; item: unknown; index: number; streamId?: string }> =
      [];
    const streamedReaders: Array<Promise<void>> = [];

    listenSignal<{ status: string }>(llm, LlmSignalType.STATUS, (val) => {
      if (val?.status === LlmStatus.READY) {
        readyStatuses.push(val);
      }
    });
    listenSignal(llm, FirebaseAiSignalType.ABORT, () => {
      orderedOps.push('abort');
      stream1Controller?.close();
      stream1Controller = null;
    });
    listenSignal<{ requestId?: string }>(llm, FirebaseAiSignalType.STREAM, (val) => {
      orderedOps.push(`stream:${val.requestId ?? ''}`);
    });
    listenSignal<{ stream?: ReadableStream<unknown> }>(llm, LlmSignalType.STREAMED, (val) => {
      if (val?.stream) {
        const reader = val.stream.getReader();
        streamedReaders.push(
          (async () => {
            while (true) {
              const { done } = await reader.read();
              if (done) {
                break;
              }
            }
          })(),
        );
      }
    });
    listenSignal<(typeof emittedItems)[number]>(llm, LlmSignalType.ITEM, (val) => {
      emittedItems.push(val);
    });

    emitSignal(llm, LlmSignalType.CONFIGURE, {
      policy: LlmRoutingPolicy.REMOTE_ONLY,
      language: 'es',
    });
    emitSignal(
      llm,
      FirebaseAiSignalType.READY,
      {
        configured: true,
        backend: 'google-ai',
        appName: 'test-preempt-stream',
        uid: 'uid-preempt',
        appCheckMode: 'none',
        defaultModel: 'gemini-3.5-flash',
        defaultMode: 'prefer_in_cloud',
        timestamp: Date.now(),
      },
      'preempt-stream-llm:offscreen-firebase-ai',
    );

    // 1st stream starts -> fb_stream_1
    emitSignal(llm, LlmSignalType.STREAM, {
      prompt: 'First active SSE stream',
      intent: LlmIntent.CONVERSATIONAL,
      useFreshClone: true,
      emitItemKeys: ['actions'],
    });
    assert.deepEqual(orderedOps, ['stream:fb_stream_1']);

    // FirebaseAi delivers open SSE ReadableStream; StreamTransformer.transformed clears pendingFirebaseOperation: null
    const openSseStream1 = new ReadableStream<string>({
      start(controller) {
        stream1Controller = controller;
        controller.enqueue('{"actions":[{"step":1}');
      },
    });
    emitSignal(
      llm,
      FirebaseAiSignalType.STREAMED,
      {
        requestId: 'fb_stream_1',
        stream: openSseStream1,
        model: 'gemini-3.5-flash-lite',
        mode: 'prefer_in_cloud',
        timestamp: Date.now(),
      },
      'preempt-stream-llm:offscreen-firebase-ai',
    );

    assert.equal(
      (llm.disposition.aim.body as { pendingFirebaseOperation?: string | null })
        .pendingFirebaseOperation,
      null,
    );
    assert.equal(
      (llm.disposition.aim.body as { status?: string }).status,
      LlmStatus.STREAMING,
    );

    // 2nd stream preempts while stream 1 is still STREAMING with pendingFirebaseOperation === null
    emitSignal(llm, LlmSignalType.STREAM, {
      prompt: 'Preempting stream 2',
      intent: LlmIntent.FAST,
      useFreshClone: true,
    });

    assert.deepEqual(orderedOps, ['stream:fb_stream_1', 'abort', 'stream:fb_stream_2']);
    assert.equal(
      (llm.disposition.aim.body as { activeTransformStreamId?: string | null })
        .activeTransformStreamId,
      'fb_2',
    );
    assert.equal(
      (llm.disposition.aim.body as { emitItemKeys?: string[] }).emitItemKeys,
      undefined,
    );

    // Late item from preempted fb_1 is dropped while matching fb_2 passes through
    emitSignal(
      llm,
      StreamTransformerSignalType.ITEM,
      {
        key: 'actions',
        item: { step: 1 },
        index: 0,
        streamId: 'fb_1',
        timestamp: Date.now(),
      },
      'preempt-stream-llm:offscreen-stream-transformer',
    );
    assert.equal(emittedItems.length, 0);

    emitSignal(
      llm,
      StreamTransformerSignalType.ITEM,
      {
        key: 'actions',
        item: { step: 2 },
        index: 0,
        streamId: 'fb_2',
        timestamp: Date.now(),
      },
      'preempt-stream-llm:offscreen-stream-transformer',
    );
    assert.equal(emittedItems.length, 1);
    assert.deepEqual(emittedItems[0].item, { step: 2 });
    assert.equal(emittedItems[0].streamId, 'fb_2');

    // Draining the aborted stream 1 MUST NOT emit a spurious READY status from stream 1's completion tracker
    const readyCountBeforeDrain = readyStatuses.length;
    await Promise.all(streamedReaders);
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(readyStatuses.length, readyCountBeforeDrain);
    assert.equal(
      (llm.disposition.aim.body as { activeTransformStreamId?: string | null })
        .activeTransformStreamId,
      'fb_2',
    );
  } finally {
    stream1Controller?.close();
    llm.denervate();
    if (previousBuildConfig === undefined) {
      delete globalRecord.__NHIKO_FIREBASE_BUILD_CONFIG__;
    } else {
      globalRecord.__NHIKO_FIREBASE_BUILD_CONFIG__ = previousBuildConfig;
    }
  }
});

test('OffscreenLlmUca semantic pending* slots fire repeatably in the same millisecond, preserve causal order, and clear atomically via buildClearedPendingSlotsPatch', () => {
  const llm = new OffscreenLlmUca('semantic-slots-llm');
  llm.innervate();

  const promptOps: string[] = [];
  const firebaseOps: string[] = [];

  listenSignal(llm, PromptApiSignalType.CHECK_AVAILABILITY, () => {
    promptOps.push('check-availability');
  });
  listenSignal(llm, PromptApiSignalType.CREATE_SESSION, () => {
    promptOps.push('create-session');
  });
  listenSignal<{ content?: string }>(llm, PromptApiSignalType.APPEND, (val) => {
    promptOps.push(`append:${val?.content ?? ''}`);
  });
  listenSignal<{ prompt?: string }>(llm, PromptApiSignalType.INFER, (val) => {
    promptOps.push(`infer:${val?.prompt ?? ''}`);
  });
  listenSignal(llm, FirebaseAiSignalType.ABORT, () => {
    firebaseOps.push('abort');
  });
  listenSignal<{ requestId?: string }>(llm, FirebaseAiSignalType.INFER, (val) => {
    firebaseOps.push(`infer:${val?.requestId ?? ''}`);
  });

  // Back-to-back llm.available in the same millisecond MUST fire twice
  emitSignal(llm, LlmSignalType.AVAILABLE, {});
  emitSignal(llm, LlmSignalType.AVAILABLE, {});
  assert.deepEqual(promptOps, ['check-availability', 'check-availability']);

  // PromptApi availability response clears pendingAvailabilityCheck to null
  emitSignal(
    llm,
    PromptApiSignalType.AVAILABILITY,
    { availability: 'readily', timestamp: Date.now() },
    'semantic-slots-llm:prompt-api:offscreen',
  );
  const bodyAfterAvail = llm.disposition.aim.body as Record<string, unknown>;
  assert.equal(bodyAfterAvail.pendingAvailabilityCheck, null);

  // Create session -> session created -> queued append flushes strictly before prompt-api.infer
  emitSignal(llm, LlmSignalType.CREATE_SESSION, {
    policy: LlmRoutingPolicy.LOCAL_ONLY,
    language: 'es',
  });
  emitSignal(
    llm,
    PromptApiSignalType.SESSION_CREATED,
    { created: true, timestamp: Date.now() },
    'semantic-slots-llm:prompt-api:offscreen',
  );
  assert.equal((llm.disposition.aim.body as Record<string, unknown>).pendingSessionCreation, null);

  emitSignal(llm, LlmSignalType.APPEND, {
    role: 'user',
    content: 'Context fragment',
  });
  emitSignal(llm, LlmSignalType.INFER, {
    prompt: 'Answer locally',
    intent: LlmIntent.FAST,
  });
  const appendIdx = promptOps.indexOf('append:Context fragment');
  const inferIdx = promptOps.indexOf('infer:Answer locally');
  assert.ok(appendIdx >= 0 && inferIdx > appendIdx);

  // PromptApi inferred sets pendingResponse and clears all other pending* slots to null
  emitSignal(
    llm,
    PromptApiSignalType.INFERRED,
    { text: 'Local answer', timestamp: Date.now() },
    'semantic-slots-llm:prompt-api:offscreen',
  );
  const settledBody = llm.disposition.aim.body as Record<string, unknown>;
  assert.equal((settledBody.pendingResponse as { text?: string } | null)?.text, 'Local answer');
  const clearedSlotKeysOnInferred = [
    'pendingAppendFlush',
    'pendingAvailabilityCheck',
    'pendingPromptApiInfer',
    'pendingPromptApiStream',
    'pendingSessionCreation',
    'pendingPromptApiCancel',
    'pendingFirebaseConfigure',
    'pendingFirebaseCancel',
    'pendingFirebaseInfer',
    'pendingFirebaseStream',
    'pendingSessionCreated',
    'pendingStreamed',
    'pendingStreamItem',
    'pendingResolvedFields',
    'pendingError',
    'pendingPublishedStatus',
  ];
  for (const key of clearedSlotKeysOnInferred) {
    assert.equal(settledBody[key], null, `Expected ${key} to be cleared to null`);
  }

  emitSignal(llm, LlmSignalType.CLEAR, {});
  assert.equal((llm.disposition.aim.body as Record<string, unknown>).pendingResponse, null);

  // Three rapid Firebase inferences in the same millisecond trigger abort before every superseding request
  emitSignal(llm, LlmSignalType.CONFIGURE, {
    policy: LlmRoutingPolicy.REMOTE_ONLY,
    language: 'es',
  });
  emitSignal(
    llm,
    FirebaseAiSignalType.READY,
    {
      configured: true,
      backend: 'google-ai',
      appName: 'test-slots',
      uid: 'uid-slots',
      appCheckMode: 'none',
      defaultModel: 'gemini-3.5-flash',
      defaultMode: 'prefer_in_cloud',
      timestamp: Date.now(),
    },
    'semantic-slots-llm:offscreen-firebase-ai',
  );

  emitSignal(llm, LlmSignalType.INFER, { prompt: 'First', intent: LlmIntent.FAST });
  emitSignal(llm, LlmSignalType.INFER, { prompt: 'Second', intent: LlmIntent.FAST });
  emitSignal(llm, LlmSignalType.INFER, { prompt: 'Third', intent: LlmIntent.FAST });
  assert.deepEqual(firebaseOps, [
    'infer:fb_infer_1',
    'abort',
    'infer:fb_infer_2',
    'abort',
    'infer:fb_infer_3',
  ]);

  llm.denervate();
});

test('OffscreenLlmUca routes LlmIntent.TOOLING to fastModel (gemini-3.5-flash-lite) with thinkingLevel LOW while LlmIntent.REASONING uses defaultModel', () => {
  const globalRecord = globalThis as Record<string, unknown>;
  const previousBuildConfig = globalRecord.__NHIKO_FIREBASE_BUILD_CONFIG__;
  globalRecord.__NHIKO_FIREBASE_BUILD_CONFIG__ = {
    firebaseConfig: {
      apiKey: 'test-key',
      projectId: 'test-project',
      appId: 'test-app',
    },
    backend: 'google-ai',
    appName: 'test-model-routing',
    defaultModel: 'gemini-3.5-flash',
    fastModel: 'gemini-3.5-flash-lite',
  };

  const llm = new OffscreenLlmUca('model-routing-llm');
  try {
    llm.innervate();

    const streamPayloads: Array<{
      requestId?: string;
      model?: string;
      thinkingLevel?: string;
      temperature?: number;
      topK?: number;
      maxOutputTokens?: number;
    }> = [];
    const inferPayloads: Array<{
      requestId?: string;
      model?: string;
      thinkingLevel?: string;
      temperature?: number;
      topK?: number;
      maxOutputTokens?: number;
    }> = [];

    listenSignal<(typeof streamPayloads)[number]>(llm, FirebaseAiSignalType.STREAM, (val) =>
      streamPayloads.push(val),
    );
    listenSignal<(typeof inferPayloads)[number]>(llm, FirebaseAiSignalType.INFER, (val) =>
      inferPayloads.push(val),
    );

    emitSignal(llm, LlmSignalType.CONFIGURE, {
      policy: LlmRoutingPolicy.REMOTE_ONLY,
      language: 'es',
    });
    emitSignal(
      llm,
      FirebaseAiSignalType.READY,
      {
        configured: true,
        backend: 'google-ai',
        appName: 'test-model-routing',
        uid: 'uid-routing',
        appCheckMode: 'none',
        defaultModel: 'gemini-3.5-flash',
        defaultMode: 'prefer_in_cloud',
        timestamp: Date.now(),
      },
      'model-routing-llm:offscreen-firebase-ai',
    );

    emitSignal(llm, LlmSignalType.STREAM, {
      prompt: 'Plan action sequence',
      intent: LlmIntent.TOOLING,
      useFreshClone: true,
    });
    assert.equal(streamPayloads.length, 1);
    assert.equal(streamPayloads[0].model, 'gemini-3.5-flash-lite');
    assert.equal(streamPayloads[0].thinkingLevel, 'LOW');
    assert.equal(streamPayloads[0].temperature, 0);
    assert.equal(streamPayloads[0].topK, 1);
    assert.equal(streamPayloads[0].maxOutputTokens, 1024);

    emitSignal(llm, LlmSignalType.STREAM, {
      prompt: 'Reason deeply over complex state',
      intent: LlmIntent.REASONING,
      useFreshClone: true,
    });
    assert.equal(streamPayloads.length, 2);
    assert.equal(streamPayloads[1].model, undefined);
    assert.equal(streamPayloads[1].thinkingLevel, 'LOW');

    emitSignal(llm, LlmSignalType.INFER, {
      prompt: 'Tooling infer',
      intent: LlmIntent.TOOLING,
      useFreshClone: true,
    });
    assert.equal(inferPayloads.length, 1);
    assert.equal(inferPayloads[0].model, 'gemini-3.5-flash-lite');
    assert.equal(inferPayloads[0].thinkingLevel, 'LOW');

    emitSignal(llm, LlmSignalType.INFER, {
      prompt: 'Reasoning infer',
      intent: LlmIntent.REASONING,
      useFreshClone: true,
    });
    assert.equal(inferPayloads.length, 2);
    assert.equal(inferPayloads[1].model, undefined);
    assert.equal(inferPayloads[1].thinkingLevel, 'LOW');
  } finally {
    llm.denervate();
    if (previousBuildConfig === undefined) {
      delete globalRecord.__NHIKO_FIREBASE_BUILD_CONFIG__;
    } else {
      globalRecord.__NHIKO_FIREBASE_BUILD_CONFIG__ = previousBuildConfig;
    }
  }
});

test('OffscreenLlmUca commits historyContent into cloudHistory instead of bloated prompt across direct llm.stream and ReadableStream final chunk', async () => {
  const bus = new EventTarget();
  const firebasePrompts: Array<{ requestId?: string; prompt?: string }> = [];
  bus.addEventListener(FirebaseAiSignalType.CONFIGURE, (event) => {
    event.stopImmediatePropagation();
  });
  bus.addEventListener(FirebaseAiSignalType.STREAM, (event) => {
    const detail = (event as CustomEvent<{ value?: { requestId?: string; prompt?: string } }>).detail;
    if (detail?.value) {
      firebasePrompts.push(detail.value);
    }
    event.stopImmediatePropagation();
  });

  const llm = new OffscreenLlmUca('history-content-llm');
  llm.innervate(bus);

  const streamedReaders: Array<Promise<void>> = [];
  listenSignal<{ stream?: ReadableStream<unknown> }>(llm, LlmSignalType.STREAMED, (val) => {
    if (val?.stream) {
      const reader = val.stream.getReader();
      streamedReaders.push(
        (async () => {
          while (true) {
            const { done } = await reader.read();
            if (done) {
              break;
            }
          }
        })(),
      );
    }
  });

  emitSignal(llm, LlmSignalType.CONFIGURE, {
    policy: LlmRoutingPolicy.REMOTE_ONLY,
    language: 'es',
  });
  emitSignal(
    llm,
    FirebaseAiSignalType.READY,
    {
      configured: true,
      backend: 'google-ai',
      appName: 'test-history-content',
      uid: 'uid-history',
      appCheckMode: 'none',
      defaultModel: 'gemini-3.5-flash',
      defaultMode: 'prefer_in_cloud',
      timestamp: Date.now(),
    },
    'history-content-llm:offscreen-firebase-ai',
  );

  // 1) Direct llm.stream with prompt + historyContent
  const directBloatedPrompt = '[STATE_CONTEXT]\nLong volatile snapshot\n[USER_TURN]\nHola';
  const directCompactHistory = 'Hola';
  emitSignal(llm, LlmSignalType.STREAM, {
    prompt: directBloatedPrompt,
    historyContent: directCompactHistory,
    intent: LlmIntent.CONVERSATIONAL,
  });
  assert.equal(firebasePrompts.length, 1);
  assert.equal(firebasePrompts[0].prompt, directBloatedPrompt);

  const sseStream1 = new ReadableStream<string>({
    start(controller) {
      controller.enqueue('{"speech":"¡Hola! ¿En qué te ayudo?"}');
      controller.close();
    },
  });
  emitSignal(
    llm,
    FirebaseAiSignalType.STREAMED,
    {
      requestId: 'fb_stream_1',
      stream: sseStream1,
      model: 'gemini-3.5-flash-lite',
      mode: 'prefer_in_cloud',
      timestamp: Date.now(),
    },
    'history-content-llm:offscreen-firebase-ai',
  );

  await Promise.all(streamedReaders);
  await new Promise((resolve) => setTimeout(resolve, 20));

  const historyAfterDirect = (
    llm.disposition.aim.body as { cloudHistory?: Array<{ role: string; content: string }> }
  ).cloudHistory;
  assert.equal(historyAfterDirect?.length, 2);
  assert.equal(historyAfterDirect?.[0].role, 'user');
  assert.equal(historyAfterDirect?.[0].content, directCompactHistory);
  assert.equal(historyAfterDirect?.[1].role, 'assistant');

  // 2) ReadableStream final chunk carrying prompt + historyContent
  const chunkBloatedPrompt = '[STATE_CONTEXT]\nAnother snapshot\n[USER_TURN]\nBusca pisos en Madrid';
  const chunkCompactHistory = 'Busca pisos en Madrid';
  const inputStream = new ReadableStream<{
    isFinal: boolean;
    delta: string;
    accumulated: string;
    prompt?: string;
    historyContent?: string;
  }>({
    start(controller) {
      controller.enqueue({
        isFinal: true,
        delta: '',
        accumulated: chunkCompactHistory,
        prompt: chunkBloatedPrompt,
        historyContent: chunkCompactHistory,
      });
      controller.close();
    },
  });

  emitSignal(llm, LlmSignalType.STREAM, {
    stream: inputStream,
    intent: LlmIntent.CONVERSATIONAL,
  });

  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(firebasePrompts.length, 2);
  assert.equal(firebasePrompts[1].prompt, chunkBloatedPrompt);

  const sseStream2 = new ReadableStream<string>({
    start(controller) {
      controller.enqueue('{"speech":"Buscando pisos en Madrid."}');
      controller.close();
    },
  });
  emitSignal(
    llm,
    FirebaseAiSignalType.STREAMED,
    {
      requestId: 'fb_stream_2',
      stream: sseStream2,
      model: 'gemini-3.5-flash-lite',
      mode: 'prefer_in_cloud',
      timestamp: Date.now(),
    },
    'history-content-llm:offscreen-firebase-ai',
  );

  await Promise.all(streamedReaders);
  await new Promise((resolve) => setTimeout(resolve, 20));

  const historyAfterChunk = (
    llm.disposition.aim.body as { cloudHistory?: Array<{ role: string; content: string }> }
  ).cloudHistory;
  assert.equal(historyAfterChunk?.length, 4);
  assert.equal(historyAfterChunk?.[2].role, 'user');
  assert.equal(historyAfterChunk?.[2].content, chunkCompactHistory);
  assert.equal(historyAfterChunk?.[3].role, 'assistant');

  llm.denervate();
});
