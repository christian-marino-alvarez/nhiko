import assert from 'node:assert/strict';
import test from 'node:test';
import { SignalType as CommunicationSignalType } from '@nhiko/capability-communication/engine';
import { SignalType as FirebaseAiSignalType } from '@nhiko/capability-firebase-ai/constants';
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
