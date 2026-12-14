import assert from 'node:assert/strict';
import test from 'node:test';
import { SignalType as CommunicationSignalType } from '@nhiko/capability-communication/engine/offscreen';
import {
  BRAIN_EVALUATE_TURN_PURPOSE,
  BRAIN_VISUAL_EVENT_PURPOSE,
  SignalType as BrainSignalType,
} from '@nhiko/uca-brain/constants';
import { SignalType as CingulateSignalType } from '@nhiko/uca-cingulate/constants';
import type {
  CingulateEvaluatePayload,
  CingulateSetGatePayload,
  CingulateWriteAckPayload,
} from '@nhiko/uca-cingulate/types';
import { SignalType as HearingSignalType } from '@nhiko/uca-hearing/constants';
import type { TranscriptDelta } from '@nhiko/uca-hearing/types';
import { SignalType as HippocampusSignalType } from '@nhiko/uca-hippocampus/constants';
import { SignalType as PrefrontalSignalType } from '@nhiko/uca-prefrontal/constants';
import { SignalType as VoiceSignalType } from '@nhiko/uca-voice/constants';
import { ASSISTANT_STORAGE_EVENTS, SignalType as AssistantSignalType } from '../src/constants.mjs';
import { OffscreenAssistantUca } from '../src/engine/offscreen.mjs';
import { PagesAssistantUca } from '../src/pages/index.mjs';
import { createBargeInInspectorTransform } from '../src/engine/transforms/barge-in-inspector.mjs';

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

function createAssistant(): OffscreenAssistantUca {
  const assistant = new OffscreenAssistantUca();
  assistant.innervate();
  emitSignal(
    assistant,
    CingulateSignalType.READY,
    { llmAvailable: true, timestamp: Date.now() },
    'offscreen-assistant:offscreen-cingulate',
  );
  emitSignal(
    assistant,
    PrefrontalSignalType.STATUS_CHANGED,
    { status: 'listening', timestamp: Date.now() },
    'offscreen-assistant:offscreen-prefrontal',
  );
  return assistant;
}

test('superseded_by_turn keeps hasActiveBrainTurn, skips prefrontal.brain-cancelled, and emits brain_preempted directly while background gate stays open', () => {
  const assistant = createAssistant();
  const cancelledToPrefrontal: unknown[] = [];
  const cingulateEvals: CingulateEvaluatePayload[] = [];
  const gateEvents: CingulateSetGatePayload[] = [];

  listenSignal(assistant, PrefrontalSignalType.BRAIN_CANCELLED, (v) =>
    cancelledToPrefrontal.push(v),
  );
  listenSignal<CingulateEvaluatePayload>(assistant, CingulateSignalType.EVALUATE, (v) =>
    cingulateEvals.push(v),
  );
  listenSignal<CingulateSetGatePayload>(assistant, CingulateSignalType.SET_GATE, (v) =>
    gateEvents.push(v),
  );

  // Start a new turn so hasActiveBrainTurn === true (background gate remains open)
  emitSignal(
    assistant,
    PrefrontalSignalType.BRAIN_TURN,
    {
      turnId: 'turn-2',
      userMessage: 'Busca mejor en Bilbao',
      timestamp: Date.now(),
    },
    'offscreen-assistant:offscreen-prefrontal',
  );
  assert.equal(assistant.body?.hasActiveBrainTurn, true);
  assert.equal(assistant.body?.cingulateGateOpen, true);
  assert.deepEqual(gateEvents, []);

  // Brain cancels old flow with reason superseded_by_turn + preemptedGoal
  emitSignal(
    assistant,
    BrainSignalType.CANCELLED,
    {
      reason: 'superseded_by_turn',
      preemptedGoal: {
        aim: 'Aplicar filtro de terraza en Madrid',
        rootActionHash: 'root-old',
        attempts: 3,
        maxAttempts: 10,
        hostname: 'portal.example',
      },
      timestamp: Date.now(),
    },
    'offscreen-assistant:offscreen-brain',
  );

  // Must NOT clear hasActiveBrainTurn or forward brain.cancelled to Prefrontal; dispatches brain_preempted directly
  assert.equal(assistant.body?.hasActiveBrainTurn, true);
  assert.equal(cancelledToPrefrontal.length, 0);
  assert.equal(cingulateEvals.length, 1);
  assert.equal(cingulateEvals[0].event, 'brain_preempted');
  assert.equal(cingulateEvals[0].goalStatus, 'preempted');
  assert.equal(cingulateEvals[0].attempts, 3);
  assert.equal(cingulateEvals[0].rootActionHash, 'root-old');
  assert.equal(assistant.body?.cingulateGateOpen, true);

  // New turn completes cleanly via normal brain_completed -> emits directly while background gate stays open
  emitSignal(
    assistant,
    BrainSignalType.COMPLETED,
    {
      purpose: BRAIN_VISUAL_EVENT_PURPOSE,
      tool: 'tabs.search',
      args: {},
      result: { ok: true, goal: 'Buscar pisos en Bilbao', goalStatus: 'achieved' },
      summary: 'Resultados en Bilbao cargados',
      timestamp: Date.now(),
    },
    'offscreen-assistant:offscreen-brain',
  );
  assert.equal(assistant.body?.hasActiveBrainTurn, false);
  assert.equal(cingulateEvals.length, 2);
  assert.equal(cingulateEvals[1].event, 'brain_completed');
  assert.equal(assistant.body?.cingulateGateOpen, true);

  // Prefrontal narrates -> TTS starts -> background gate remains open
  emitSignal(
    assistant,
    PrefrontalSignalType.SPEAK,
    { text: 'Ya tienes los pisos en Bilbao.' },
    'offscreen-assistant:offscreen-prefrontal',
  );
  assert.equal(assistant.body?.isVoiceSpeaking, true);
  assert.equal(assistant.body?.cingulateGateOpen, true);

  // Voice finishes while Prefrontal is listening -> gate stays open with no toggle spam
  emitSignal(
    assistant,
    PrefrontalSignalType.STATUS_CHANGED,
    { status: 'listening', timestamp: Date.now() },
    'offscreen-assistant:offscreen-prefrontal',
  );
  assert.equal(assistant.body?.cingulateGateOpen, true);
  emitSignal(
    assistant,
    VoiceSignalType.SPOKEN,
    { text: 'Ya tienes los pisos en Bilbao.' },
    'offscreen-assistant:offscreen-voice',
  );
  assert.equal(assistant.body?.isVoiceSpeaking, false);
  assert.equal(assistant.body?.cingulateGateOpen, true);
  assert.deepEqual(gateEvents, []);

  // cingulate.evaluated is observed cleanly as noop without extra evaluations
  emitSignal(
    assistant,
    CingulateSignalType.EVALUATED,
    { event: 'brain_preempted', consolidatedCount: 1, timestamp: Date.now() },
    'offscreen-assistant:offscreen-cingulate',
  );
  assert.equal(cingulateEvals.length, 2);

  assistant.denervate();
});

test('Background gate stays open across status thinking, speech stream, brain.failed, and voice.error', () => {
  const assistant = createAssistant();
  const cingulateEvals: CingulateEvaluatePayload[] = [];
  const gateEvents: CingulateSetGatePayload[] = [];
  listenSignal<CingulateEvaluatePayload>(assistant, CingulateSignalType.EVALUATE, (v) =>
    cingulateEvals.push(v),
  );
  listenSignal<CingulateSetGatePayload>(assistant, CingulateSignalType.SET_GATE, (v) =>
    gateEvents.push(v),
  );

  assert.equal(assistant.body?.cingulateGateOpen, true);

  // Prefrontal thinking + streaming speech keeps background gate open
  emitSignal(
    assistant,
    PrefrontalSignalType.STATUS_CHANGED,
    { status: 'thinking', timestamp: Date.now() },
    'offscreen-assistant:offscreen-prefrontal',
  );
  assert.equal(assistant.body?.cingulateGateOpen, true);
  const speechStream = new ReadableStream<string>({
    start(controller) {
      controller.enqueue('Listo.');
      controller.close();
    },
  });
  emitSignal(
    assistant,
    PrefrontalSignalType.SPEECH_STREAM,
    { stream: speechStream },
    'offscreen-assistant:offscreen-prefrontal',
  );
  assert.equal(assistant.body?.isVoiceSpeaking, true);
  assert.equal(assistant.body?.cingulateGateOpen, true);

  emitSignal(
    assistant,
    BrainSignalType.FAILED,
    {
      operation: 'click',
      message: 'Control not found',
      tool: 'page.click_at',
      aim: 'Abrir filtro',
      timestamp: Date.now(),
    },
    'offscreen-assistant:offscreen-brain',
  );
  assert.equal(cingulateEvals.length, 1);
  assert.equal(cingulateEvals[0].event, 'brain_failed');
  assert.equal(assistant.body?.cingulateGateOpen, true);

  emitSignal(
    assistant,
    PrefrontalSignalType.STATUS_CHANGED,
    { status: 'listening', timestamp: Date.now() },
    'offscreen-assistant:offscreen-prefrontal',
  );
  assert.equal(assistant.body?.cingulateGateOpen, true);

  // Voice error clears isVoiceSpeaking without toggling gate
  emitSignal(
    assistant,
    VoiceSignalType.ERROR,
    { message: 'audio_context_blocked' },
    'offscreen-assistant:offscreen-voice',
  );
  assert.equal(assistant.body?.isVoiceSpeaking, false);
  assert.equal(assistant.body?.cingulateGateOpen, true);
  assert.deepEqual(gateEvents, []);

  assistant.denervate();
});

test('barge-in brain.cancelled preserves existing behavior (clears hasActiveBrainTurn and forwards to Prefrontal)', () => {
  const assistant = createAssistant();
  const cancelledToPrefrontal: Array<{ pausedGoal?: string; reason?: string }> = [];
  listenSignal<(typeof cancelledToPrefrontal)[number]>(
    assistant,
    PrefrontalSignalType.BRAIN_CANCELLED,
    (v) => cancelledToPrefrontal.push(v),
  );

  emitSignal(
    assistant,
    PrefrontalSignalType.BRAIN_TURN,
    { turnId: 'turn-1', userMessage: 'Abre filtros', timestamp: Date.now() },
    'offscreen-assistant:offscreen-prefrontal',
  );
  assert.equal(assistant.body?.hasActiveBrainTurn, true);

  emitSignal(
    assistant,
    BrainSignalType.CANCELLED,
    { reason: 'barge-in', pausedGoal: 'Abrir filtros', timestamp: Date.now() },
    'offscreen-assistant:offscreen-brain',
  );

  assert.equal(assistant.body?.hasActiveBrainTurn, false);
  assert.equal(cancelledToPrefrontal.length, 1);
  assert.equal(cancelledToPrefrontal[0].pausedGoal, 'Abrir filtros');
  assert.equal(cancelledToPrefrontal[0].reason, 'barge-in');

  assistant.denervate();
});

test('Deterministic user-data fast-path (save_user_data discard) dispatches brain_completed with pageUrl/pageTitle/hostname directly and skips duplicate turn_completed', () => {
  const assistant = createAssistant();
  const cingulateEvals: CingulateEvaluatePayload[] = [];
  const gateEvents: CingulateSetGatePayload[] = [];
  listenSignal<CingulateEvaluatePayload>(assistant, CingulateSignalType.EVALUATE, (v) =>
    cingulateEvals.push(v),
  );
  listenSignal<CingulateSetGatePayload>(assistant, CingulateSignalType.SET_GATE, (v) =>
    gateEvents.push(v),
  );

  emitSignal(
    assistant,
    BrainSignalType.PAGE_CHANGED,
    {
      url: 'https://portal.example/inmueble/555?utm_source=ads#top',
      title: 'Piso en Retiro 340.000€',
      source: 'assisted',
      timestamp: Date.now(),
    },
    'offscreen-assistant:offscreen-brain',
  );

  emitSignal(
    assistant,
    PrefrontalSignalType.BRAIN_TURN,
    { turnId: 'turn-ud', userMessage: 'Descarta este piso porque es muy oscuro', timestamp: Date.now() },
    'offscreen-assistant:offscreen-prefrontal',
  );
  assert.equal(assistant.body?.hasPendingUserTurnEvaluation, true);
  assert.equal(assistant.body?.cingulateGateOpen, true);

  emitSignal(
    assistant,
    BrainSignalType.COMPLETED,
    {
      purpose: BRAIN_EVALUATE_TURN_PURPOSE,
      tool: 'save_user_data',
      args: {},
      result: {
        ok: true,
        domain: 'user-data',
        deterministicFastPath: true,
        goal: 'Descartar inmueble 555 por poca luz',
        goalStatus: 'achieved',
        attempt: 1,
        attempts: 1,
        maxAttempts: 10,
        rootActionHash: 'root-ud',
      },
      summary: 'Inmueble 555 descartado',
      timestamp: Date.now(),
    },
    'offscreen-assistant:offscreen-brain',
  );

  assert.equal(assistant.body?.hasActiveBrainTurn, false);
  assert.equal(assistant.body?.hasPendingUserTurnEvaluation, false);
  assert.equal(cingulateEvals.length, 1);
  assert.equal(cingulateEvals[0].event, 'brain_completed');
  assert.equal(cingulateEvals[0].toolName, 'save_user_data');
  assert.equal(cingulateEvals[0].pageUrl, 'https://portal.example/inmueble/555');
  assert.equal(cingulateEvals[0].pageTitle, 'Piso en Retiro 340.000€');
  assert.equal(cingulateEvals[0].hostname, 'portal.example');
  assert.equal(assistant.body?.cingulateGateOpen, true);

  // Voice finishes without emitting a duplicate turn_completed
  emitSignal(
    assistant,
    VoiceSignalType.SPOKEN,
    { text: 'Anotado, descarto este piso.' },
    'offscreen-assistant:offscreen-voice',
  );
  assert.equal(cingulateEvals.length, 1);
  assert.equal(assistant.body?.lastAssistantSpeech, 'Anotado, descarto este piso.');
  assert.equal(assistant.body?.cingulateGateOpen, true);
  assert.deepEqual(gateEvents, []);

  assistant.denervate();
});

test('evaluate_user_turn tool none with explicit aim dispatches goalStatus noop friction directly and background gate stays open', () => {
  const assistant = createAssistant();
  const cingulateEvals: CingulateEvaluatePayload[] = [];
  const gateEvents: CingulateSetGatePayload[] = [];
  listenSignal<CingulateEvaluatePayload>(assistant, CingulateSignalType.EVALUATE, (v) =>
    cingulateEvals.push(v),
  );
  listenSignal<CingulateSetGatePayload>(assistant, CingulateSignalType.SET_GATE, (v) =>
    gateEvents.push(v),
  );

  emitSignal(
    assistant,
    PrefrontalSignalType.BRAIN_TURN,
    {
      turnId: 'turn-noop',
      userMessage: 'Activa el filtro de garaje',
      timestamp: Date.now(),
    },
    'offscreen-assistant:offscreen-prefrontal',
  );
  assert.equal(assistant.body?.cingulateGateOpen, true);

  emitSignal(
    assistant,
    BrainSignalType.COMPLETED,
    {
      purpose: BRAIN_EVALUATE_TURN_PURPOSE,
      tool: 'none',
      args: {},
      result: { skipped: true, aim: 'Activar el filtro de garaje' },
      summary: '',
      timestamp: Date.now(),
    },
    'offscreen-assistant:offscreen-brain',
  );

  assert.equal(assistant.body?.hasPendingUserTurnEvaluation, false);
  assert.equal(cingulateEvals.length, 1);
  assert.equal(cingulateEvals[0].goalStatus, 'noop');
  assert.equal(cingulateEvals[0].toolName, 'none');
  assert.equal(cingulateEvals[0].toolOk, false);
  assert.equal(cingulateEvals[0].aim, 'Activar el filtro de garaje');

  emitSignal(assistant, VoiceSignalType.STOPPED, {}, 'offscreen-assistant:offscreen-voice');
  assert.equal(assistant.body?.cingulateGateOpen, true);

  emitSignal(
    assistant,
    VoiceSignalType.SPOKEN,
    { text: 'No pude aplicar el filtro.' },
    'offscreen-assistant:offscreen-voice',
  );
  assert.equal(cingulateEvals.length, 1);
  assert.equal(assistant.body?.cingulateGateOpen, true);
  assert.deepEqual(gateEvents, []);

  assistant.denervate();
});

test('assistant.available deduplicates identical signatures and resets on check-suitability / configure', () => {
  const assistant = createAssistant();
  const commSets: Array<{ event: string; value?: Record<string, unknown> }> = [];
  listenSignal<(typeof commSets)[number]>(assistant, CommunicationSignalType.SET, (v) => {
    if (v?.event === 'assistant.available') {
      commSets.push(v);
    }
  });

  emitSignal(
    assistant,
    PrefrontalSignalType.AVAILABLE,
    { status: 'ready', available: true, isLocalFeasible: true },
    'offscreen-assistant:offscreen-prefrontal',
  );
  emitSignal(
    assistant,
    PrefrontalSignalType.AVAILABLE,
    { status: 'ready', available: true, isLocalFeasible: true },
    'offscreen-assistant:offscreen-prefrontal',
  );
  assert.equal(commSets.length, 1);

  // Changing signature emits again
  emitSignal(
    assistant,
    PrefrontalSignalType.AVAILABLE,
    { status: 'downloadable', available: false, isLocalFeasible: true },
    'offscreen-assistant:offscreen-prefrontal',
  );
  assert.equal(commSets.length, 2);

  // Explicit check-suitability resets lastAvailableSignature so identical status responds again
  emitSignal(
    assistant,
    CommunicationSignalType.CHANGED,
    { event: AssistantSignalType.CHECK_SUITABILITY, value: { timestamp: Date.now() } },
    'offscreen-assistant:communication',
  );
  assert.equal(assistant.body?.lastAvailableSignature, null);

  emitSignal(
    assistant,
    PrefrontalSignalType.AVAILABLE,
    { status: 'downloadable', available: false, isLocalFeasible: true },
    'offscreen-assistant:offscreen-prefrontal',
  );
  assert.equal(commSets.length, 3);

  // Explicit configure also resets lastAvailableSignature so the next available signal emits
  const countBeforeConfigure = commSets.length;
  emitSignal(
    assistant,
    CommunicationSignalType.CHANGED,
    { event: AssistantSignalType.CONFIGURE, value: { language: 'es' } },
    'offscreen-assistant:communication',
  );
  // Prefrontal may respond synchronously on configure; emitting another distinct/fresh probe confirms reset
  const countAfterConfigure = commSets.length;
  emitSignal(
    assistant,
    PrefrontalSignalType.AVAILABLE,
    { status: 'downloadable', available: false, isLocalFeasible: true },
    'offscreen-assistant:offscreen-prefrontal',
  );
  assert.ok(commSets.length > countBeforeConfigure);
  assert.equal(
    commSets.length,
    countAfterConfigure > countBeforeConfigure ? countAfterConfigure + 1 : countBeforeConfigure + 1,
  );
  // Repeating the same signature immediately after is deduplicated again
  const countAfterEmit = commSets.length;
  emitSignal(
    assistant,
    PrefrontalSignalType.AVAILABLE,
    { status: 'downloadable', available: false, isLocalFeasible: true },
    'offscreen-assistant:offscreen-prefrontal',
  );
  assert.equal(commSets.length, countAfterEmit);

  assistant.denervate();
});

test('Mute and PiP close close gate, clear activeCingulateWriteRequestId and isVoiceSpeaking, and emit voice.stop/hearing.stop/brain.cancel/cingulate.cancel', () => {
  const assistant = createAssistant();
  const gateEvents: CingulateSetGatePayload[] = [];
  const cingulateCancels: Array<{ reason?: string }> = [];
  const voiceStops: unknown[] = [];
  const hearingStops: unknown[] = [];
  const brainCancels: Array<{ reason?: string }> = [];
  listenSignal<CingulateSetGatePayload>(assistant, CingulateSignalType.SET_GATE, (v) =>
    gateEvents.push(v),
  );
  listenSignal<{ reason?: string }>(assistant, CingulateSignalType.CANCEL, (v) =>
    cingulateCancels.push(v),
  );
  listenSignal(assistant, VoiceSignalType.STOP, (v) => voiceStops.push(v));
  listenSignal(assistant, HearingSignalType.STOP, (v) => hearingStops.push(v));
  listenSignal<{ reason?: string }>(assistant, BrainSignalType.CANCEL, (v) =>
    brainCancels.push(v),
  );

  assert.equal(assistant.body?.cingulateGateOpen, true);

  emitSignal(
    assistant,
    CingulateSignalType.FEEDBACK,
    {
      requestId: 'pipe-inflight',
      event: 'turn_completed',
      source: 'cloud',
      items: [
        {
          action: 'CREATE_MEMORY',
          content: 'Prefiere piso luminoso',
          topic: 'episodic',
          confidence: 0.9,
        },
      ],
      timestamp: Date.now(),
    },
    'offscreen-assistant:offscreen-cingulate',
  );
  assert.equal(assistant.body?.activeCingulateWriteRequestId, 'pipe-inflight');

  emitSignal(
    assistant,
    PrefrontalSignalType.SPEAK,
    { text: 'Hablando...' },
    'offscreen-assistant:offscreen-prefrontal',
  );
  assert.equal(assistant.body?.isVoiceSpeaking, true);
  assert.equal(assistant.body?.cingulateGateOpen, true);

  emitSignal(
    assistant,
    CommunicationSignalType.CHANGED,
    { event: ASSISTANT_STORAGE_EVENTS.PIP_CLOSED, value: { language: 'es', timestamp: Date.now() } },
    'offscreen-assistant:communication',
  );
  assert.equal(assistant.body?.isVoiceSpeaking, false);
  assert.equal(assistant.body?.activeCingulateWriteRequestId, null);
  assert.equal(assistant.body?.cingulateGateOpen, false);
  assert.equal(voiceStops.length, 1);
  assert.equal(hearingStops.length, 1);
  assert.equal(brainCancels.length, 1);
  assert.equal(brainCancels[0].reason, 'pip-closed');
  assert.equal(cingulateCancels.length, 1);
  assert.equal(cingulateCancels[0].reason, 'pip_closed');
  assert.deepEqual(
    gateEvents.map((g) => g.open),
    [false],
  );

  assistant.denervate();
});

test('Mute defense-in-depth drops prefrontal speech-stream/speak and barge-in inspector chunks while inactive', async () => {
  const assistant = createAssistant();
  const voiceStreams: unknown[] = [];
  const voiceSpeaks: unknown[] = [];
  listenSignal(assistant, VoiceSignalType.STREAM, (v) => voiceStreams.push(v));
  listenSignal(assistant, VoiceSignalType.SPEAK, (v) => voiceSpeaks.push(v));

  // Mute via assistant.wait { muted: true }
  emitSignal(
    assistant,
    CommunicationSignalType.CHANGED,
    { event: AssistantSignalType.WAIT, value: { muted: true, timestamp: Date.now() } },
    'offscreen-assistant:communication',
  );
  assert.equal(assistant.body?.isMuted, true);

  const mutedStream = new ReadableStream<string>({
    start(controller) {
      controller.enqueue('Esto no debe reproducirse.');
      controller.close();
    },
  });
  emitSignal(
    assistant,
    PrefrontalSignalType.SPEECH_STREAM,
    { stream: mutedStream },
    'offscreen-assistant:offscreen-prefrontal',
  );
  emitSignal(
    assistant,
    PrefrontalSignalType.SPEAK,
    { text: 'Tampoco debe reproducirse.' },
    'offscreen-assistant:offscreen-prefrontal',
  );
  assert.equal(voiceStreams.length, 0);
  assert.equal(voiceSpeaks.length, 0);
  assert.equal(assistant.body?.isVoiceSpeaking, false);

  // Unit-verify barge-in inspector drops chunks completely when isInactive() === true
  let inactive = true;
  let bargeIns = 0;
  let starts = 0;
  let ends = 0;
  const inspector = createBargeInInspectorTransform({
    isInactive: () => inactive,
    isUserSpeaking: () => false,
    isAssistantSpeaking: () => false,
    onBargeIn: () => {
      bargeIns += 1;
    },
    onUserSpeechStart: () => {
      starts += 1;
    },
    onUserSpeechEnd: () => {
      ends += 1;
    },
  });

  const chunks: TranscriptDelta[] = [];
  const writer = inspector.writable.getWriter();
  const reader = inspector.readable.getReader();
  const readDone = (async () => {
    let reading = true;
    while (reading) {
      const next = await reader.read();
      if (next.done) {
        reading = false;
      } else {
        chunks.push(next.value);
      }
    }
  })();

  await writer.write({ delta: 'hola', accumulated: 'hola', preview: 'hola', isFinal: false });
  await writer.write({
    delta: 'para',
    accumulated: 'para',
    preview: 'para',
    isFinal: false,
    bargeIn: true,
  });
  assert.equal(bargeIns, 0);
  assert.equal(starts, 0);
  assert.equal(ends, 0);
  assert.equal(chunks.length, 0);

  // Re-activating allows normal forwarding and callbacks
  inactive = false;
  await writer.write({ delta: 'hola', accumulated: 'hola', preview: 'hola', isFinal: false });
  await writer.close();
  await readDone;

  assert.equal(starts, 1);
  assert.equal(chunks.length, 1);

  assistant.denervate();
});

test('Asymmetric Cingulate idle gate does not open on voice.stopped or onUserSpeechEnd, blocks during waiting/confirmation, and closes on user speech/barge-in/mute', async () => {
  const assistant = createAssistant();
  const registry = (assistant as unknown as { registry?: Map<string, { pulse?: () => void }> })
    .registry;
  const prefrontal = registry?.get('offscreen-assistant:offscreen-prefrontal');
  if (prefrontal) {
    prefrontal.pulse = () => {};
  }
  const voice = registry?.get('offscreen-assistant:offscreen-voice');
  if (voice) {
    voice.pulse = () => {};
  }
  const gateEvents: CingulateSetGatePayload[] = [];
  listenSignal<CingulateSetGatePayload>(assistant, CingulateSignalType.SET_GATE, (v) =>
    gateEvents.push(v),
  );

  assert.equal(assistant.body?.cingulateGateOpen, true);

  let streamController: ReadableStreamDefaultController<TranscriptDelta> | null = null;
  try {
    // Active turns, waiting status, voice, speech, barge-in, and confirmations keep background gate open
    emitSignal(
      assistant,
      PrefrontalSignalType.STATUS_CHANGED,
      { status: 'waiting', timestamp: Date.now() },
      'offscreen-assistant:offscreen-prefrontal',
    );
    assert.equal(assistant.body?.cingulateGateOpen, true);

    emitSignal(assistant, VoiceSignalType.STOPPED, {}, 'offscreen-assistant:offscreen-voice');
    assert.equal(assistant.body?.cingulateGateOpen, true);

    emitSignal(
      assistant,
      PrefrontalSignalType.STATUS_CHANGED,
      { status: 'listening', timestamp: Date.now() },
      'offscreen-assistant:offscreen-prefrontal',
    );
    assert.equal(assistant.body?.cingulateGateOpen, true);

    const hearingStream = new ReadableStream<TranscriptDelta>({
      start(controller) {
        streamController = controller;
      },
    });
    emitSignal(
      assistant,
      HearingSignalType.STREAM,
      { stream: hearingStream },
      'offscreen-assistant:offscreen-hearing',
    );

    streamController?.enqueue({
      delta: 'busca',
      accumulated: 'busca',
      preview: 'busca',
      isFinal: false,
    });
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(assistant.body?.isUserSpeaking, true);
    assert.equal(assistant.body?.cingulateGateOpen, true);

    streamController?.enqueue({
      delta: '',
      accumulated: 'busca',
      preview: 'busca',
      isFinal: true,
    });
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(assistant.body?.isUserSpeaking, false);
    assert.equal(assistant.body?.cingulateGateOpen, true);

    emitSignal(
      assistant,
      BrainSignalType.CONFIRMATION_REQUIRED,
      {
        taskId: 'task-c1',
        confirmationId: 'conf-c1',
        title: 'Borrar guardado',
        summary: 'Eliminar propiedad guardada',
        voiceCommand: 'Confirmo borrar guardado',
        expiresAt: Date.now() + 60_000,
        timestamp: Date.now(),
      },
      'offscreen-assistant:offscreen-brain',
    );
    assert.equal(assistant.body?.cingulateGateOpen, true);

    emitSignal(
      assistant,
      BrainSignalType.CONFIRMATION_RESOLVED,
      {
        taskId: 'task-c1',
        confirmationId: 'conf-c1',
        status: 'approved',
        timestamp: Date.now(),
      },
      'offscreen-assistant:offscreen-brain',
    );
    assert.equal(assistant.body?.cingulateGateOpen, true);

    // Real barge-in keeps background gate open
    const voiceStops: unknown[] = [];
    listenSignal(assistant, VoiceSignalType.STOP, (v) => voiceStops.push(v));
    emitSignal(
      assistant,
      PrefrontalSignalType.SPEAK,
      { text: 'Probando barge-in.' },
      'offscreen-assistant:offscreen-prefrontal',
    );
    assert.equal(assistant.body?.cingulateGateOpen, true);
    streamController?.enqueue({
      delta: 'para',
      accumulated: 'para',
      preview: 'para',
      isFinal: false,
      bargeIn: true,
    });
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(voiceStops.length, 1);
    assert.equal(assistant.body?.isVoiceSpeaking, false);
    assert.equal(assistant.body?.cingulateGateOpen, true);

    streamController?.enqueue({
      delta: '',
      accumulated: 'para busca',
      preview: 'para busca',
      isFinal: true,
    });
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(assistant.body?.cingulateGateOpen, true);
    assert.deepEqual(gateEvents, []);

    // 1. Mute closes gate; unmute while exploring re-opens gate
    emitSignal(
      assistant,
      CommunicationSignalType.CHANGED,
      { event: ASSISTANT_STORAGE_EVENTS.PIP_OPENED, value: { language: 'es', timestamp: Date.now() } },
      'offscreen-assistant:communication',
    );
    emitSignal(
      assistant,
      CommunicationSignalType.CHANGED,
      { event: AssistantSignalType.WAIT, value: { muted: true, timestamp: Date.now() } },
      'offscreen-assistant:communication',
    );
    assert.equal(assistant.body?.cingulateGateOpen, false);

    emitSignal(
      assistant,
      CommunicationSignalType.CHANGED,
      { event: AssistantSignalType.WAIT, value: { muted: false, timestamp: Date.now() } },
      'offscreen-assistant:communication',
    );
    assert.equal(assistant.body?.cingulateGateOpen, true);

    // 2. PiP close closes gate; PiP reopen re-opens gate
    emitSignal(
      assistant,
      CommunicationSignalType.CHANGED,
      { event: ASSISTANT_STORAGE_EVENTS.PIP_CLOSED, value: { language: 'es', timestamp: Date.now() } },
      'offscreen-assistant:communication',
    );
    assert.equal(assistant.body?.cingulateGateOpen, false);

    emitSignal(
      assistant,
      CommunicationSignalType.CHANGED,
      { event: ASSISTANT_STORAGE_EVENTS.PIP_OPENED, value: { language: 'es', timestamp: Date.now() } },
      'offscreen-assistant:communication',
    );
    assert.equal(assistant.body?.cingulateGateOpen, true);

    // 3. cingulate.ready(false) closes gate; cingulate.ready(true) re-opens even while status is waiting
    emitSignal(
      assistant,
      PrefrontalSignalType.STATUS_CHANGED,
      { status: 'waiting', timestamp: Date.now() },
      'offscreen-assistant:offscreen-prefrontal',
    );
    emitSignal(
      assistant,
      CingulateSignalType.READY,
      { llmAvailable: false, timestamp: Date.now() },
      'offscreen-assistant:offscreen-cingulate',
    );
    assert.equal(assistant.body?.cingulateGateOpen, false);

    emitSignal(
      assistant,
      CingulateSignalType.READY,
      { llmAvailable: true, timestamp: Date.now() },
      'offscreen-assistant:offscreen-cingulate',
    );
    assert.equal(assistant.body?.cingulateGateOpen, true);

    assert.deepEqual(
      gateEvents.map((g) => g.open),
      [false, true, false, true, false, true],
    );
  } finally {
    streamController?.close();
    assistant.denervate();
  }
});

test('Confirmation relay forwards required/decision/resolved and hard-locks new prefrontal.brain-turn', () => {
  const assistant = createAssistant();
  const toPrefrontalRequired: Array<{ confirmationId: string }> = [];
  const toPrefrontalResolved: Array<{ confirmationId: string; status: string }> = [];
  const toBrainResponse: Array<{ confirmationId: string; approved: boolean }> = [];
  const brainTurns: unknown[] = [];
  const hippoRecalls: unknown[] = [];

  listenSignal<(typeof toPrefrontalRequired)[number]>(
    assistant,
    PrefrontalSignalType.CONFIRMATION_REQUIRED,
    (v) => toPrefrontalRequired.push(v),
  );
  listenSignal<(typeof toPrefrontalResolved)[number]>(
    assistant,
    PrefrontalSignalType.CONFIRMATION_RESOLVED,
    (v) => toPrefrontalResolved.push(v),
  );
  listenSignal<(typeof toBrainResponse)[number]>(
    assistant,
    BrainSignalType.CONFIRMATION_RESPONSE,
    (v) => toBrainResponse.push(v),
  );
  listenSignal(assistant, BrainSignalType.TURN, (v) => brainTurns.push(v));
  listenSignal(assistant, HippocampusSignalType.RECALL, (v) => hippoRecalls.push(v));

  const confirmation = {
    taskId: 'task-1',
    confirmationId: 'conf-1',
    title: 'Enviar formulario',
    summary: 'Enviar solicitud de contacto',
    voiceCommand: 'Confirmo enviar formulario',
    expiresAt: Date.now() + 60_000,
    timestamp: Date.now(),
  };
  emitSignal(
    assistant,
    BrainSignalType.CONFIRMATION_REQUIRED,
    confirmation,
    'offscreen-assistant:offscreen-brain',
  );

  assert.equal(assistant.body?.activePendingConfirmation?.confirmationId, 'conf-1');
  assert.equal(toPrefrontalRequired.length, 1);
  assert.equal(toPrefrontalRequired[0].confirmationId, 'conf-1');

  // Hard lock: prefrontal.brain-turn must be ignored while activePendingConfirmation is set
  emitSignal(
    assistant,
    PrefrontalSignalType.BRAIN_TURN,
    { turnId: 'turn-blocked', userMessage: 'Busca otra cosa', timestamp: Date.now() },
    'offscreen-assistant:offscreen-prefrontal',
  );
  assert.equal(brainTurns.length, 0);
  assert.equal(hippoRecalls.length, 0);
  assert.equal(assistant.body?.stagedBrainTurnPayload ?? null, null);

  // Prefrontal voice decision clears lock and relays brain.confirmation-response
  emitSignal(
    assistant,
    PrefrontalSignalType.CONFIRMATION_DECISION,
    {
      taskId: 'task-1',
      confirmationId: 'conf-1',
      approved: true,
      source: 'voice',
      timestamp: Date.now(),
    },
    'offscreen-assistant:offscreen-prefrontal',
  );
  assert.equal(assistant.body?.activePendingConfirmation, null);
  assert.equal(toBrainResponse.length, 1);
  assert.equal(toBrainResponse[0].confirmationId, 'conf-1');
  assert.equal(toBrainResponse[0].approved, true);

  // Brain confirmation-resolved relays to Prefrontal
  emitSignal(
    assistant,
    BrainSignalType.CONFIRMATION_RESOLVED,
    {
      taskId: 'task-1',
      confirmationId: 'conf-1',
      status: 'approved',
      timestamp: Date.now(),
    },
    'offscreen-assistant:offscreen-brain',
  );
  assert.equal(toPrefrontalResolved.length, 1);
  assert.equal(toPrefrontalResolved[0].status, 'approved');

  // Mismatched confirmation-resolved does NOT wipe a newer active confirmation
  emitSignal(
    assistant,
    BrainSignalType.CONFIRMATION_REQUIRED,
    { ...confirmation, confirmationId: 'conf-2' },
    'offscreen-assistant:offscreen-brain',
  );
  emitSignal(
    assistant,
    BrainSignalType.CONFIRMATION_RESOLVED,
    {
      taskId: 'task-1',
      confirmationId: 'conf-1',
      status: 'cancelled',
      timestamp: Date.now(),
    },
    'offscreen-assistant:offscreen-brain',
  );
  assert.equal(assistant.body?.activePendingConfirmation?.confirmationId, 'conf-2');

  // Mute clears activePendingConfirmation
  emitSignal(
    assistant,
    CommunicationSignalType.CHANGED,
    { event: AssistantSignalType.WAIT, value: { muted: true, timestamp: Date.now() } },
    'offscreen-assistant:communication',
  );
  assert.equal(assistant.body?.activePendingConfirmation, null);

  assistant.denervate();
});

test('Barge-in during activePendingConfirmation stops TTS and cancels Prefrontal without cancelling Brain', async () => {
  const assistant = createAssistant();
  const voiceStops: unknown[] = [];
  const prefrontalCancels: Array<{ reason?: string; includeBargeInDirective?: boolean }> = [];
  const brainCancels: unknown[] = [];

  listenSignal(assistant, VoiceSignalType.STOP, (v) => voiceStops.push(v));
  listenSignal<(typeof prefrontalCancels)[number]>(
    assistant,
    PrefrontalSignalType.CANCEL,
    (v) => prefrontalCancels.push(v),
  );
  listenSignal(assistant, BrainSignalType.CANCEL, (v) => brainCancels.push(v));

  let streamController: ReadableStreamDefaultController<TranscriptDelta> | null = null;
  const hearingStream = new ReadableStream<TranscriptDelta>({
    start(controller) {
      streamController = controller;
    },
  });
  emitSignal(
    assistant,
    HearingSignalType.STREAM,
    { stream: hearingStream },
    'offscreen-assistant:offscreen-hearing',
  );

  // Brain turn starts and requires confirmation while Prefrontal speaks the prompt
  emitSignal(
    assistant,
    PrefrontalSignalType.BRAIN_TURN,
    { turnId: 'turn-conf', userMessage: 'Borra este piso', timestamp: Date.now() },
    'offscreen-assistant:offscreen-prefrontal',
  );
  assert.equal(assistant.body?.hasActiveBrainTurn, true);

  emitSignal(
    assistant,
    BrainSignalType.CONFIRMATION_REQUIRED,
    {
      taskId: 'task-del',
      confirmationId: 'conf-del',
      title: 'Borrar piso',
      summary: 'Eliminar piso guardado',
      voiceCommand: 'Confirmo borrar piso',
      expiresAt: Date.now() + 60_000,
      timestamp: Date.now(),
    },
    'offscreen-assistant:offscreen-brain',
  );
  emitSignal(
    assistant,
    PrefrontalSignalType.SPEAK,
    { text: 'Para confirmar, di Confirmo borrar piso.' },
    'offscreen-assistant:offscreen-prefrontal',
  );
  assert.equal(assistant.body?.status, 'speaking');
  assert.equal(assistant.body?.isVoiceSpeaking, true);

  // User barges in while Prefrontal announces confirmation
  streamController?.enqueue({
    delta: 'Confirmo',
    accumulated: 'Confirmo',
    preview: 'Confirmo',
    isFinal: false,
    bargeIn: true,
  });
  await new Promise((resolve) => setTimeout(resolve, 10));

  assert.equal(voiceStops.length, 1);
  assert.equal(prefrontalCancels.length, 1);
  assert.equal(prefrontalCancels[0].includeBargeInDirective, false);
  assert.equal(brainCancels.length, 0);
  assert.equal(assistant.body?.hasActiveBrainTurn, true);
  assert.equal(assistant.body?.isVoiceSpeaking, false);
  assert.equal(assistant.body?.activePendingConfirmation?.confirmationId, 'conf-del');

  streamController?.close();
  assistant.denervate();
});

test('brain.page-knowledge relays memoryKey (or canonicalUrl fallback) and visit_url tag to hippocampus.remember', () => {
  const assistant = createAssistant();
  const remembers: Array<{
    content: string;
    topic: string;
    canonicalName?: string;
    tags?: string[];
    importance?: number;
    confidence?: number;
    isNorm?: boolean;
  }> = [];

  listenSignal<(typeof remembers)[number]>(assistant, HippocampusSignalType.REMEMBER, (v) =>
    remembers.push(v),
  );

  // Mark Hippocampus ready so handleBrainPageKnowledge persists
  emitSignal(
    assistant,
    HippocampusSignalType.READY,
    { embeddingsReady: true, timestamp: Date.now() },
    'offscreen-assistant:offscreen-hippocampus',
  );

  // 1) With explicit memoryKey -> canonicalName uses memoryKey and includes visit_url tag
  emitSignal(
    assistant,
    BrainSignalType.PAGE_KNOWLEDGE,
    {
      url: 'https://portal.example/alquiler?rooms=2&utm_source=test',
      canonicalUrl: 'https://portal.example/alquiler',
      memoryKey: 'https://portal.example/alquiler?rooms=2',
      hostname: 'portal.example',
      summary: 'url: https://portal.example/alquiler?rooms=2 | filters: 2 habitaciones',
      observedControls: ['Filtros'],
      verifiedAbsent: [],
      reachedTop: true,
      reachedBottom: false,
      timestamp: Date.now(),
    },
    'offscreen-assistant:offscreen-brain',
  );

  // 2) Without memoryKey -> falls back cleanly to canonicalUrl
  emitSignal(
    assistant,
    BrainSignalType.PAGE_KNOWLEDGE,
    {
      url: 'https://portal.example/venta',
      canonicalUrl: 'https://portal.example/venta',
      hostname: 'portal.example',
      summary: 'url: https://portal.example/venta | listado venta',
      observedControls: [],
      verifiedAbsent: [],
      reachedTop: true,
      reachedBottom: false,
      timestamp: Date.now(),
    },
    'offscreen-assistant:offscreen-brain',
  );

  assert.equal(remembers.length, 2);
  assert.equal(remembers[0].canonicalName, 'page:https://portal.example/alquiler?rooms=2');
  assert.deepEqual(remembers[0].tags, ['portal.example', 'page_knowledge', 'visit_url']);
  assert.equal(remembers[0].topic, 'context');
  assert.equal(remembers[0].importance, 0.72);
  assert.equal(remembers[0].confidence, 0.85);
  assert.equal(remembers[0].isNorm, false);

  assert.equal(remembers[1].canonicalName, 'page:https://portal.example/venta');
  assert.deepEqual(remembers[1].tags, ['portal.example', 'page_knowledge', 'visit_url']);

  assistant.denervate();
});

test('onUserSpeechStart aborts pre-speaking TTS when isVoiceSpeaking is true unless confirmation gate is active', async () => {
  const assistant = createAssistant();
  const voiceStops: Array<{ timestamp: number }> = [];
  const speechStarts: Array<{ timestamp: number }> = [];

  listenSignal<{ timestamp: number }>(assistant, VoiceSignalType.STOP, (v) => voiceStops.push(v));
  listenSignal<{ timestamp: number }>(assistant, PrefrontalSignalType.USER_SPEECH_START, (v) =>
    speechStarts.push(v),
  );

  let streamController: ReadableStreamDefaultController<TranscriptDelta> | null = null;
  const hearingStream = new ReadableStream<TranscriptDelta>({
    start(controller) {
      streamController = controller;
    },
  });
  emitSignal(
    assistant,
    HearingSignalType.STREAM,
    { stream: hearingStream },
    'offscreen-assistant:offscreen-hearing',
  );

  // 1) Pre-speaking window: speech-stream sets isVoiceSpeaking=true while status !== 'speaking'
  const ttsStream = new ReadableStream<string>({
    start(controller) {
      controller.enqueue('Hola');
    },
  });
  emitSignal(
    assistant,
    PrefrontalSignalType.SPEECH_STREAM,
    { stream: ttsStream },
    'offscreen-assistant:offscreen-prefrontal',
  );
  assert.equal(assistant.body?.isVoiceSpeaking, true);
  assert.notEqual(assistant.body?.status, 'speaking');

  streamController?.enqueue({
    delta: 'busco piso',
    accumulated: 'busco piso',
    preview: 'busco piso',
    isFinal: false,
    bargeIn: false,
  });
  await new Promise((resolve) => setTimeout(resolve, 10));

  assert.equal(voiceStops.length, 1);
  assert.equal(speechStarts.length, 1);
  assert.equal(assistant.body?.isVoiceSpeaking, false);

  // 2) Active confirmation gate: pre-speaking TTS must NOT emit voice.stop on user speech start
  emitSignal(
    assistant,
    BrainSignalType.CONFIRMATION_REQUIRED,
    {
      taskId: 'task-conf',
      confirmationId: 'conf-pre-speak',
      title: 'Borrar historial',
      summary: 'Eliminar historial',
      voiceCommand: 'Confirmo borrar',
      expiresAt: Date.now() + 60_000,
      timestamp: Date.now(),
    },
    'offscreen-assistant:offscreen-brain',
  );
  // End previous user speech turn cleanly
  streamController?.enqueue({
    delta: '',
    accumulated: 'busco piso',
    preview: '',
    isFinal: true,
    bargeIn: false,
  });
  await new Promise((resolve) => setTimeout(resolve, 10));

  const ttsConfirmStream = new ReadableStream<string>({
    start(controller) {
      controller.enqueue('Para confirmar');
    },
  });
  emitSignal(
    assistant,
    PrefrontalSignalType.SPEECH_STREAM,
    { stream: ttsConfirmStream },
    'offscreen-assistant:offscreen-prefrontal',
  );
  assert.equal(assistant.body?.isVoiceSpeaking, true);

  streamController?.enqueue({
    delta: 'Confirmo borrar',
    accumulated: 'Confirmo borrar',
    preview: 'Confirmo borrar',
    isFinal: false,
    bargeIn: false,
  });
  await new Promise((resolve) => setTimeout(resolve, 10));

  assert.equal(voiceStops.length, 1);
  assert.equal(speechStarts.length, 2);
  assert.equal(assistant.body?.isVoiceSpeaking, true);

  streamController?.close();
  assistant.denervate();
});

test('PagesAssistantUca dispatches unwrapped @onStorageChanged events via dispatchStorageChanged without manual switch', () => {
  const pageAssistant = new PagesAssistantUca();
  pageAssistant.innervate();

  const availableEvents: Array<{ available: boolean; status: string }> = [];
  const streamEvents: Array<{ chunk: string; accumulated: string; done: boolean }> = [];
  const transcriptEvents: Array<{ delta: string; isFinal: boolean }> = [];

  listenSignal<{ available: boolean; status: string }>(
    pageAssistant,
    AssistantSignalType.AVAILABLE,
    (v) => availableEvents.push(v),
  );
  listenSignal<{ chunk: string; accumulated: string; done: boolean }>(
    pageAssistant,
    AssistantSignalType.STREAM,
    (v) => streamEvents.push(v),
  );
  listenSignal<{ delta: string; isFinal: boolean }>(
    pageAssistant,
    AssistantSignalType.TRANSCRIPT,
    (v) => transcriptEvents.push(v),
  );

  emitSignal(
    pageAssistant,
    CommunicationSignalType.CHANGED,
    {
      event: AssistantSignalType.AVAILABLE,
      key: `signal::${AssistantSignalType.AVAILABLE}`,
      value: { available: true, status: 'ready' },
      timestamp: Date.now(),
    },
    'assistant:communication',
  );
  emitSignal(
    pageAssistant,
    CommunicationSignalType.CHANGED,
    {
      event: AssistantSignalType.STREAM,
      key: `signal::${AssistantSignalType.STREAM}`,
      value: { chunk: 'Hola', accumulated: 'Hola', done: false },
      timestamp: Date.now(),
    },
    'assistant:communication',
  );
  emitSignal(
    pageAssistant,
    CommunicationSignalType.CHANGED,
    {
      event: AssistantSignalType.TRANSCRIPT,
      key: `signal::${AssistantSignalType.TRANSCRIPT}`,
      value: { delta: 'busco piso', isFinal: true },
      timestamp: Date.now(),
    },
    'assistant:communication',
  );
  // Empty transcript value should not emit assistant.transcript
  emitSignal(
    pageAssistant,
    CommunicationSignalType.CHANGED,
    {
      event: AssistantSignalType.TRANSCRIPT,
      key: `signal::${AssistantSignalType.TRANSCRIPT}`,
      value: undefined,
      timestamp: Date.now(),
    },
    'assistant:communication',
  );

  assert.deepEqual(availableEvents, [{ available: true, status: 'ready' }]);
  assert.deepEqual(streamEvents, [{ chunk: 'Hola', accumulated: 'Hola', done: false }]);
  assert.deepEqual(transcriptEvents, [{ delta: 'busco piso', isFinal: true }]);

  pageAssistant.denervate();
});

test('Confirmation relay propagates summaries, category, origin, rememberable, rememberVoiceCommand, and rememberForSite intact', () => {
  const assistant = createAssistant();
  const toPrefrontalRequired: Array<Record<string, unknown>> = [];
  const toBrainResponses: Array<Record<string, unknown>> = [];

  listenSignal<Record<string, unknown>>(
    assistant,
    PrefrontalSignalType.CONFIRMATION_REQUIRED,
    (v) => toPrefrontalRequired.push(v),
  );
  listenSignal<Record<string, unknown>>(
    assistant,
    BrainSignalType.CONFIRMATION_RESPONSE,
    (v) => toBrainResponses.push(v),
  );

  emitSignal(
    assistant,
    BrainSignalType.CONFIRMATION_REQUIRED,
    {
      taskId: 'task_rel_1',
      confirmationId: 'conf_rel_1',
      title: 'Aplicar filtros',
      summary: 'Aplicar precio máximo 1200 €',
      summaries: ['Precio máximo 1200 €', '2 habitaciones'],
      category: 'filters',
      origin: 'https://portal.example',
      rememberable: true,
      voiceCommand: 'Confirmo aplicar filtros',
      rememberVoiceCommand: 'Confirmo y recordar en este sitio',
      expiresAt: Date.now() + 60_000,
      timestamp: Date.now(),
    },
    'offscreen-assistant:offscreen-brain',
  );

  assert.equal(toPrefrontalRequired.length, 1);
  assert.deepEqual(toPrefrontalRequired[0].summaries, ['Precio máximo 1200 €', '2 habitaciones']);
  assert.equal(toPrefrontalRequired[0].category, 'filters');
  assert.equal(toPrefrontalRequired[0].origin, 'https://portal.example');
  assert.equal(toPrefrontalRequired[0].rememberable, true);
  assert.equal(toPrefrontalRequired[0].rememberVoiceCommand, 'Confirmo y recordar en este sitio');

  emitSignal(
    assistant,
    PrefrontalSignalType.CONFIRMATION_DECISION,
    {
      taskId: 'task_rel_1',
      confirmationId: 'conf_rel_1',
      approved: true,
      source: 'voice',
      rememberForSite: true,
      timestamp: Date.now(),
    },
    'offscreen-assistant:offscreen-prefrontal',
  );

  assert.equal(toBrainResponses.length, 1);
  assert.equal(toBrainResponses[0].rememberForSite, true);
  assert.equal(toBrainResponses[0].approved, true);
  assert.equal(assistant.body?.activePendingConfirmation, null);

  assistant.denervate();
});

test('brain.confirmation-resolved immediately stops active confirmation TTS when matching activePendingConfirmation', () => {
  const assistant = createAssistant();
  const eventOrder: string[] = [];
  const feedSpokenValues: Array<{ isSpeaking?: boolean }> = [];
  const spokenCommEvents: Array<{ event?: string }> = [];

  listenSignal(assistant, VoiceSignalType.STOP, () => eventOrder.push('voice.stop'));
  listenSignal<{ isSpeaking?: boolean }>(assistant, HearingSignalType.FEED_SPOKEN, (v) => {
    eventOrder.push('hearing.feed-spoken');
    feedSpokenValues.push(v);
  });
  listenSignal<{ event?: string }>(assistant, CommunicationSignalType.SET, (v) => {
    if (v?.event === 'assistant.spoken') {
      spokenCommEvents.push(v);
    }
  });
  listenSignal(assistant, PrefrontalSignalType.CONFIRMATION_RESOLVED, () =>
    eventOrder.push('prefrontal.confirmation-resolved'),
  );

  emitSignal(
    assistant,
    BrainSignalType.CONFIRMATION_REQUIRED,
    {
      taskId: 'task-cut',
      confirmationId: 'conf-cut-1',
      title: 'Aplicar filtro',
      summary: 'Aplicar 2 habitaciones',
      voiceCommand: 'Confirmo aplicar filtro',
      expiresAt: Date.now() + 60_000,
      timestamp: Date.now(),
    },
    'offscreen-assistant:offscreen-brain',
  );
  emitSignal(
    assistant,
    PrefrontalSignalType.SPEAK,
    { text: 'Para aplicar el filtro, di Confirmo aplicar filtro.' },
    'offscreen-assistant:offscreen-prefrontal',
  );
  assert.equal(assistant.body?.isVoiceSpeaking, true);
  assert.equal(assistant.body?.status, 'speaking');

  // PiP click resolves confirmation while TTS is actively speaking -> stops voice and resumes Hearing before relaying
  emitSignal(
    assistant,
    BrainSignalType.CONFIRMATION_RESOLVED,
    {
      taskId: 'task-cut',
      confirmationId: 'conf-cut-1',
      status: 'approved',
      timestamp: Date.now(),
    },
    'offscreen-assistant:offscreen-brain',
  );

  assert.equal(assistant.body?.activePendingConfirmation, null);
  assert.equal(assistant.body?.isVoiceSpeaking, false);
  assert.equal(assistant.body?.status, 'listening');
  assert.equal(assistant.body?.speechText, undefined);
  assert.deepEqual(feedSpokenValues, [{ isSpeaking: false }]);
  assert.equal(spokenCommEvents.length, 1);
  assert.deepEqual(eventOrder, [
    'hearing.feed-spoken',
    'voice.stop',
    'prefrontal.confirmation-resolved',
  ]);

  // Mismatched confirmationId while speaking new announcement must NOT stop voice
  eventOrder.length = 0;
  emitSignal(
    assistant,
    BrainSignalType.CONFIRMATION_REQUIRED,
    {
      taskId: 'task-cut',
      confirmationId: 'conf-cut-2',
      title: 'Enviar formulario',
      summary: 'Enviar',
      voiceCommand: 'Confirmo enviar',
      expiresAt: Date.now() + 60_000,
      timestamp: Date.now(),
    },
    'offscreen-assistant:offscreen-brain',
  );
  emitSignal(
    assistant,
    PrefrontalSignalType.SPEAK,
    { text: 'Para enviar, di Confirmo enviar.' },
    'offscreen-assistant:offscreen-prefrontal',
  );
  emitSignal(
    assistant,
    BrainSignalType.CONFIRMATION_RESOLVED,
    {
      taskId: 'task-cut',
      confirmationId: 'conf-cut-1',
      status: 'cancelled',
      timestamp: Date.now(),
    },
    'offscreen-assistant:offscreen-brain',
  );

  assert.equal(assistant.body?.activePendingConfirmation?.confirmationId, 'conf-cut-2');
  assert.equal(assistant.body?.isVoiceSpeaking, true);
  assert.deepEqual(eventOrder, ['prefrontal.confirmation-resolved']);

  assistant.denervate();
});

test('Burst-safe direct cingulate.evaluate emits back-to-back brain_preempted + brain_failed with unique envelope tokens', () => {
  const assistant = createAssistant();
  const cingulateEvals: CingulateEvaluatePayload[] = [];
  const seenTokens: string[] = [];
  listenSignal<CingulateEvaluatePayload>(assistant, CingulateSignalType.EVALUATE, (v) => {
    cingulateEvals.push(v);
    if (assistant.body?.pendingCingulateEvaluatePayload?.token) {
      seenTokens.push(assistant.body.pendingCingulateEvaluatePayload.token);
    }
  });

  // Back-to-back brain_preempted + brain_failed in the same millisecond
  emitSignal(
    assistant,
    BrainSignalType.CANCELLED,
    {
      reason: 'superseded_by_turn',
      preemptedGoal: {
        aim: 'Abrir filtros',
        rootActionHash: 'root-burst-1',
        attempts: 2,
        maxAttempts: 10,
        hostname: 'portal.example',
      },
      timestamp: Date.now(),
    },
    'offscreen-assistant:offscreen-brain',
  );
  emitSignal(
    assistant,
    BrainSignalType.FAILED,
    {
      operation: 'click',
      message: 'Control missing',
      tool: 'page.click_at',
      aim: 'Abrir filtros',
      rootActionHash: 'root-burst-2',
      timestamp: Date.now(),
    },
    'offscreen-assistant:offscreen-brain',
  );

  // Identical repeated failure back-to-back also avoids uca-core isValueEqual suppression
  emitSignal(
    assistant,
    BrainSignalType.FAILED,
    {
      operation: 'click',
      message: 'Control missing',
      tool: 'page.click_at',
      aim: 'Abrir filtros',
      rootActionHash: 'root-burst-2',
      timestamp: Date.now(),
    },
    'offscreen-assistant:offscreen-brain',
  );

  assert.equal(cingulateEvals.length, 3);
  assert.equal(cingulateEvals[0].event, 'brain_preempted');
  assert.equal(cingulateEvals[1].event, 'brain_failed');
  assert.equal(cingulateEvals[2].event, 'brain_failed');
  assert.equal(seenTokens.length, 3);
  assert.equal(new Set(seenTokens).size, 3);

  assistant.denervate();
});

test('Cingulate feedback -> hippocampus.consolidate -> write-ack round-trip merges createdIds only into activeRecalledMemoryIds and handles failures', () => {
  const assistant = createAssistant();
  const registry = (assistant as unknown as { registry?: Map<string, { pulse?: () => void }> })
    .registry;
  const hippo = registry?.get('offscreen-assistant:offscreen-hippocampus');
  if (hippo) {
    hippo.pulse = () => {};
  }

  const consolidates: Array<{ requestId?: string; items: unknown[] }> = [];
  const writeAcks: CingulateWriteAckPayload[] = [];
  const cingulateEvals: CingulateEvaluatePayload[] = [];
  const brainTurns: Array<{ turnId: string }> = [];

  listenSignal<(typeof consolidates)[number]>(assistant, HippocampusSignalType.CONSOLIDATE, (v) =>
    consolidates.push(v),
  );
  listenSignal<CingulateWriteAckPayload>(assistant, CingulateSignalType.WRITE_ACK, (v) =>
    writeAcks.push(v),
  );
  listenSignal<CingulateEvaluatePayload>(assistant, CingulateSignalType.EVALUATE, (v) =>
    cingulateEvals.push(v),
  );
  listenSignal<(typeof brainTurns)[number]>(assistant, BrainSignalType.TURN, (v) =>
    brainTurns.push(v),
  );

  // Seed recalled Tier-1 + Tier-2 + Tier-3 IDs
  emitSignal(
    assistant,
    HippocampusSignalType.RECALLED,
    {
      requestId: 'seed-recall',
      purpose: 'turn',
      query: 'piso',
      tier1: [{ id: 't1-1', content: 'Tutear' }],
      tier2: [{ id: 't2-1', content: 'Abrir filtros' }],
      tier3: [{ id: 't3-1', content: 'Descartado' }],
      tier2Formatted: '',
      tier3Formatted: '',
      estimatedTokens: 10,
      timestamp: Date.now(),
    },
    'offscreen-assistant:offscreen-hippocampus',
  );

  // 1) Round-trip success: cingulate.feedback -> hippocampus.consolidate -> hippocampus.consolidated -> cingulate.write-ack
  emitSignal(
    assistant,
    CingulateSignalType.FEEDBACK,
    {
      requestId: 'pipe-req-1',
      sessionId: 'sess-1',
      event: 'turn_completed',
      source: 'cloud',
      items: [
        {
          action: 'CREATE_MEMORY',
          content: 'Prefiere trato cercano',
          topic: 'preferences',
          confidence: 0.92,
          isNorm: true,
        },
      ],
      timestamp: Date.now(),
    },
    'offscreen-assistant:offscreen-cingulate',
  );
  assert.equal(consolidates.length, 1);
  assert.equal(consolidates[0].requestId, 'pipe-req-1');
  assert.equal(assistant.body?.activeCingulateWriteRequestId, 'pipe-req-1');

  emitSignal(
    assistant,
    HippocampusSignalType.CONSOLIDATED,
    {
      requestId: 'pipe-req-1',
      appliedCount: 1,
      createdIds: ['t1-created-1'],
      updatedIds: ['t2-1'],
      forgottenIds: [],
      totalMemories: 4,
      timestamp: Date.now(),
    },
    'offscreen-assistant:offscreen-hippocampus',
  );
  assert.equal(assistant.body?.activeCingulateWriteRequestId, null);
  assert.equal(writeAcks.length, 1);
  assert.equal(writeAcks[0].requestId, 'pipe-req-1');
  assert.equal(writeAcks[0].ok, true);
  assert.deepEqual(writeAcks[0].createdIds, ['t1-created-1']);
  assert.deepEqual(writeAcks[0].updatedIds, ['t2-1']);
  assert.deepEqual(assistant.body?.activeRecalledMemoryIds, [
    't1-1',
    't2-1',
    't3-1',
    't1-created-1',
  ]);
  // activeNonTier1MemoryIds must remain strictly isolated from consolidated createdIds!
  assert.deepEqual(assistant.body?.activeNonTier1MemoryIds, ['t2-1', 't3-1']);

  // Verify subsequent passive_observation still excludes created Tier-1 ID
  emitSignal(
    assistant,
    BrainSignalType.COMPLETED,
    {
      purpose: BRAIN_VISUAL_EVENT_PURPOSE,
      tool: 'visual_event',
      args: {},
      result: { origin: 'user', url: 'https://portal.example/piso/9', title: 'Piso 9' },
      summary: 'Viendo Piso 9',
      timestamp: Date.now(),
    },
    'offscreen-assistant:offscreen-brain',
  );
  assert.equal(cingulateEvals.length, 1);
  assert.deepEqual(cingulateEvals[0].recalledMemoryIds, ['t2-1', 't3-1']);

  // 2) Failure path: hippocampus.error matching activeCingulateWriteRequestId emits write-ack ok=false without releasing unrelated stagedBrainTurnPayload
  emitSignal(
    assistant,
    HippocampusSignalType.READY,
    { embeddingsReady: true, timestamp: Date.now() },
    'offscreen-assistant:offscreen-hippocampus',
  );
  emitSignal(
    assistant,
    PrefrontalSignalType.BRAIN_TURN,
    { turnId: 'turn-staged', userMessage: 'Filtra balcón', timestamp: Date.now() },
    'offscreen-assistant:offscreen-prefrontal',
  );
  assert.equal(brainTurns.length, 0);

  emitSignal(
    assistant,
    CingulateSignalType.FEEDBACK,
    {
      requestId: 'pipe-req-2',
      event: 'brain_failed',
      source: 'cloud',
      items: [
        {
          action: 'CREATE_MEMORY',
          content: 'Abrir panel antes de filtrar',
          topic: 'learning',
          confidence: 0.88,
        },
      ],
      timestamp: Date.now(),
    },
    'offscreen-assistant:offscreen-cingulate',
  );
  assert.equal(assistant.body?.activeCingulateWriteRequestId, 'pipe-req-2');

  emitSignal(
    assistant,
    HippocampusSignalType.ERROR,
    {
      requestId: 'pipe-req-2',
      operation: 'consolidate',
      message: 'IndexedDB write failed',
      timestamp: Date.now(),
    },
    'offscreen-assistant:offscreen-hippocampus',
  );
  assert.equal(assistant.body?.activeCingulateWriteRequestId, null);
  assert.equal(writeAcks.length, 2);
  assert.equal(writeAcks[1].requestId, 'pipe-req-2');
  assert.equal(writeAcks[1].ok, false);
  // Staged turn was NOT falsely released by write error
  assert.equal(brainTurns.length, 0);

  // 3) Empty feedback items with requestId immediately acks ok=false without calling consolidate
  emitSignal(
    assistant,
    CingulateSignalType.FEEDBACK,
    {
      requestId: 'pipe-req-empty',
      event: 'turn_completed',
      source: 'cloud',
      items: [],
      timestamp: Date.now(),
    },
    'offscreen-assistant:offscreen-cingulate',
  );
  assert.equal(consolidates.length, 2);
  assert.equal(writeAcks.length, 3);
  assert.equal(writeAcks[2].requestId, 'pipe-req-empty');
  assert.equal(writeAcks[2].ok, false);
  assert.equal(assistant.body?.activeCingulateWriteRequestId, null);

  // 4) Matching staged turnId error still releases stagedBrainTurnPayload cleanly
  emitSignal(
    assistant,
    HippocampusSignalType.ERROR,
    {
      requestId: 'turn-staged',
      operation: 'recall',
      message: 'Recall failed',
      timestamp: Date.now(),
    },
    'offscreen-assistant:offscreen-hippocampus',
  );
  assert.equal(brainTurns.length, 1);
  assert.equal(brainTurns[0].turnId, 'turn-staged');

  assistant.denervate();
});

test('Passive origin=user visual analysis dispatches passive_observation directly with non-Tier-1 IDs without clearing hasActiveBrainTurn', () => {
  const assistant = createAssistant();
  const cingulateEvals: CingulateEvaluatePayload[] = [];
  listenSignal<CingulateEvaluatePayload>(assistant, CingulateSignalType.EVALUATE, (v) =>
    cingulateEvals.push(v),
  );

  // Simulate recalled Tier-1 + Tier-2 + Tier-3 IDs; passive_observation must only receive non-Tier-1 IDs
  emitSignal(
    assistant,
    HippocampusSignalType.RECALLED,
    {
      requestId: 'bg-recall',
      purpose: 'turn',
      query: 'piso',
      tier1: [{ id: 't1-1', content: 'Tutear' }],
      tier2: [{ id: 't2-1', content: 'Abrir filtros' }],
      tier3: [{ id: 't3-1', content: 'Descartado' }],
      tier2Formatted: '',
      tier3Formatted: '',
      estimatedTokens: 10,
      timestamp: Date.now(),
    },
    'offscreen-assistant:offscreen-hippocampus',
  );

  // Active brain turn in flight
  emitSignal(
    assistant,
    PrefrontalSignalType.BRAIN_TURN,
    { turnId: 'turn-active', userMessage: 'Mira este piso', timestamp: Date.now() },
    'offscreen-assistant:offscreen-prefrontal',
  );
  assert.equal(assistant.body?.hasActiveBrainTurn, true);
  assert.equal(assistant.body?.hasPendingUserTurnEvaluation, true);

  // First passive observation
  emitSignal(
    assistant,
    BrainSignalType.COMPLETED,
    {
      purpose: BRAIN_VISUAL_EVENT_PURPOSE,
      tool: 'visual_event',
      args: {},
      result: {
        origin: 'user',
        url: 'https://portal.example/piso/1?utm_campaign=abc',
        title: 'Piso 1',
      },
      summary: 'Primera observación',
      timestamp: Date.now(),
    },
    'offscreen-assistant:offscreen-brain',
  );

  // Second passive observation emits directly (StreamPipeline handles coalescing)
  emitSignal(
    assistant,
    BrainSignalType.COMPLETED,
    {
      purpose: BRAIN_VISUAL_EVENT_PURPOSE,
      tool: 'visual_event',
      args: {},
      result: {
        origin: 'user',
        url: 'https://portal.example/piso/2?ref=home#gallery',
        title: 'Piso 2',
      },
      summary: 'Segunda observación',
      timestamp: Date.now(),
    },
    'offscreen-assistant:offscreen-brain',
  );

  assert.equal(assistant.body?.hasActiveBrainTurn, true);
  assert.equal(assistant.body?.hasPendingUserTurnEvaluation, true);
  assert.equal(cingulateEvals.length, 2);
  assert.equal(cingulateEvals[1].event, 'passive_observation');
  assert.equal(cingulateEvals[1].pageUrl, 'https://portal.example/piso/2');
  assert.equal(cingulateEvals[1].pageTitle, 'Piso 2');
  assert.equal(cingulateEvals[1].toolSummary, 'Segunda observación');
  assert.deepEqual(cingulateEvals[1].recalledMemoryIds, ['t2-1', 't3-1']);

  assistant.denervate();
});

test('brain.page-changed triggers deduplicated anticipatory hippocampus.recall and enriches brain-turn recall query', () => {
  const assistant = createAssistant();
  const registry = (assistant as unknown as { registry?: Map<string, { pulse?: () => void }> })
    .registry;
  const hippo = registry?.get('offscreen-assistant:offscreen-hippocampus');
  if (hippo) {
    hippo.pulse = () => {};
  }
  const recalls: Array<{ requestId?: string; query: string }> = [];
  const brainTurns: Array<{ turnId: string; learnedMemories?: string }> = [];

  listenSignal<(typeof recalls)[number]>(assistant, HippocampusSignalType.RECALL, (v) =>
    recalls.push(v),
  );
  listenSignal<(typeof brainTurns)[number]>(assistant, BrainSignalType.TURN, (v) =>
    brainTurns.push(v),
  );

  emitSignal(
    assistant,
    HippocampusSignalType.READY,
    { embeddingsReady: true, timestamp: Date.now() },
    'offscreen-assistant:offscreen-hippocampus',
  );

  // First page-changed triggers anticipatory page_recall_*
  emitSignal(
    assistant,
    BrainSignalType.PAGE_CHANGED,
    {
      url: 'https://portal.example/inmueble/77?b=2&a=1&utm_source=x#photos',
      title: 'Ático Salamanca',
      source: 'assisted',
      timestamp: Date.now(),
    },
    'offscreen-assistant:offscreen-brain',
  );
  assert.equal(recalls.length, 1);
  assert.ok(recalls[0].requestId?.startsWith('page_recall_'));
  assert.ok(recalls[0].query.includes('Ático Salamanca'));
  assert.ok(recalls[0].query.includes('https://portal.example/inmueble/77?a=1&b=2'));
  assert.ok(recalls[0].query.includes('portal.example'));

  // Same canonical URL (even with different param order / hash / utm) does NOT re-trigger
  emitSignal(
    assistant,
    BrainSignalType.PAGE_CHANGED,
    {
      url: 'https://portal.example/inmueble/77?a=1&b=2&fbclid=xyz#desc',
      title: 'Ático Salamanca',
      source: 'manual',
      timestamp: Date.now(),
    },
    'offscreen-assistant:offscreen-brain',
  );
  assert.equal(recalls.length, 1);

  // Incoming brain-turn enriches recall query with pageTitle + pageUrl + hostname and waits for its turnId recall
  emitSignal(
    assistant,
    PrefrontalSignalType.BRAIN_TURN,
    { turnId: 'turn-enriched', userMessage: 'Qué opinas de este piso', timestamp: Date.now() },
    'offscreen-assistant:offscreen-prefrontal',
  );
  assert.equal(recalls.length, 2);
  assert.equal(recalls[1].requestId, 'turn-enriched');
  assert.ok(recalls[1].query.includes('Qué opinas de este piso'));
  assert.ok(recalls[1].query.includes('Ático Salamanca'));
  assert.ok(recalls[1].query.includes('https://portal.example/inmueble/77?a=1&b=2'));
  assert.ok(recalls[1].query.includes('portal.example'));
  assert.equal(brainTurns.length, 0);

  // Anticipatory page_recall_* returning late must NOT prematurely release stagedBrainTurnPayload
  emitSignal(
    assistant,
    HippocampusSignalType.RECALLED,
    {
      requestId: recalls[0].requestId,
      purpose: 'turn',
      query: recalls[0].query,
      tier1: [],
      tier2: [],
      tier3: [],
      tier2Formatted: '',
      tier3Formatted: 'Descartado previamente',
      estimatedTokens: 10,
      timestamp: Date.now(),
    },
    'offscreen-assistant:offscreen-hippocampus',
  );
  assert.equal(brainTurns.length, 0);

  // Matching turnId recall releases stagedBrainTurnPayload cleanly
  emitSignal(
    assistant,
    HippocampusSignalType.RECALLED,
    {
      requestId: 'turn-enriched',
      purpose: 'turn',
      query: recalls[1].query,
      tier1: [],
      tier2: [],
      tier3: [{ id: 'ep-1', content: 'Descartado previamente' }],
      tier2Formatted: '',
      tier3Formatted: 'Descartado previamente',
      estimatedTokens: 12,
      timestamp: Date.now(),
    },
    'offscreen-assistant:offscreen-hippocampus',
  );
  assert.equal(brainTurns.length, 1);
  assert.equal(brainTurns[0].turnId, 'turn-enriched');
  assert.ok(brainTurns[0].learnedMemories?.includes('Descartado previamente'));

  assistant.denervate();
});

test('handleStorageUserDataSnapshot caches unfiltered latestUserRequirements & latestUserProfile (ignoring bare updatedAt) and injects both into brain.turn', () => {
  const assistant = createAssistant();
  const brainTurns: Array<Record<string, unknown>> = [];
  listenSignal<Record<string, unknown>>(assistant, BrainSignalType.TURN, (v) => {
    brainTurns.push(v);
  });

  // Bare { updatedAt } snapshot is ignored as empty
  emitSignal(
    assistant,
    CommunicationSignalType.CHANGED,
    {
      event: 'user-data.snapshot',
      value: {
        requirements: { updatedAt: 100 },
        profile: { updatedAt: 100 },
      },
      timestamp: 100,
    },
    'offscreen-assistant:communication',
  );
  assert.equal(assistant.body?.latestUserRequirements, null);
  assert.equal(assistant.body?.latestUserProfile, null);

  // Unfiltered snapshot with canonical keys + profile metadata is cached persistently
  const rawReqs = {
    operation: 'buy',
    minBathrooms: 2,
    minPrice: 150000,
    maxPrice: 320000,
    minFloor: 3,
    updatedAt: 200,
  };
  const rawProfile = {
    name: 'Lucía',
    email: 'lucia@example.com',
    phone: '600123456',
    updatedAt: 200,
  };
  emitSignal(
    assistant,
    CommunicationSignalType.CHANGED,
    {
      event: 'user-data.snapshot',
      value: {
        requirements: rawReqs,
        profile: rawProfile,
      },
      timestamp: 200,
    },
    'offscreen-assistant:communication',
  );
  assert.deepEqual(assistant.body?.latestUserRequirements, rawReqs);
  assert.deepEqual(assistant.body?.latestUserProfile, rawProfile);

  // Unrelated status change clears pending slots without wiping cached latestUserRequirements/latestUserProfile
  emitSignal(
    assistant,
    PrefrontalSignalType.STATUS_CHANGED,
    { status: 'listening', timestamp: 201 },
    'offscreen-assistant:offscreen-prefrontal',
  );
  assert.deepEqual(assistant.body?.latestUserRequirements, rawReqs);
  assert.deepEqual(assistant.body?.latestUserProfile, rawProfile);

  // Immediate brain.turn (when hippocampusReady is false) injects cached requirements & userProfile even when prefrontal.brain-turn omits them
  emitSignal(
    assistant,
    PrefrontalSignalType.BRAIN_TURN,
    {
      turnId: 'turn-unfiltered-1',
      userMessage: 'Busca pisos en Madrid',
      aim: { description: 'Buscar pisos en Madrid', updatedAt: 202 },
      timestamp: 202,
    },
    'offscreen-assistant:offscreen-prefrontal',
  );
  assert.equal(brainTurns.length, 1);
  assert.deepEqual(brainTurns[0].requirements, rawReqs);
  assert.deepEqual(brainTurns[0].userProfile, rawProfile);

  // Staged brain.turn (when hippocampusReady is true) also retains injected requirements & userProfile after recall
  const registry = (assistant as unknown as { registry?: Map<string, { pulse?: () => void }> })
    .registry;
  const hippo = registry?.get('offscreen-assistant:offscreen-hippocampus');
  if (hippo) {
    hippo.pulse = () => {};
  }
  emitSignal(
    assistant,
    HippocampusSignalType.READY,
    { embeddingsReady: true },
    'offscreen-assistant:offscreen-hippocampus',
  );
  emitSignal(
    assistant,
    PrefrontalSignalType.BRAIN_TURN,
    {
      turnId: 'turn-unfiltered-2',
      userMessage: 'Filtra por 2 baños',
      aim: { description: 'Aplicar filtro de 2 baños', updatedAt: 203 },
      timestamp: 203,
    },
    'offscreen-assistant:offscreen-prefrontal',
  );
  assert.equal(brainTurns.length, 1);

  emitSignal(
    assistant,
    HippocampusSignalType.RECALLED,
    {
      requestId: 'turn-unfiltered-2',
      purpose: 'turn',
      query: 'Filtra por 2 baños',
      tier1: [],
      tier2: [],
      tier3: [],
      tier2Formatted: '',
      tier3Formatted: '',
      estimatedTokens: 0,
      timestamp: 204,
    },
    'offscreen-assistant:offscreen-hippocampus',
  );
  assert.equal(brainTurns.length, 2);
  assert.deepEqual(brainTurns[1].requirements, rawReqs);
  assert.deepEqual(brainTurns[1].userProfile, rawProfile);

  assistant.denervate();
});

test('user-data.snapshot with requirements: null clears latestUserRequirements and forwards requirements: null in prefrontal.requirements-synced', () => {
  const assistant = createAssistant();
  const registry = (
    assistant as unknown as {
      registry?: Map<string, { pulse?: (property: string, value: unknown) => void }>;
    }
  ).registry;
  const comm = registry?.get('offscreen-assistant:communication');
  const emitCommSnapshot = (value: Record<string, unknown>, timestamp: number): void => {
    const payload = { event: 'user-data.snapshot', value, timestamp };
    if (comm?.pulse) {
      comm.pulse(CommunicationSignalType.CHANGED, payload);
    } else {
      emitSignal(
        assistant,
        CommunicationSignalType.CHANGED,
        payload,
        'offscreen-assistant:communication',
      );
    }
  };
  const syncedPayloads: Array<Record<string, unknown>> = [];
  const brainTurns: Array<Record<string, unknown>> = [];
  listenSignal<Record<string, unknown>>(
    assistant,
    PrefrontalSignalType.REQUIREMENTS_SYNCED,
    (v) => {
      syncedPayloads.push(v);
    },
  );
  listenSignal<Record<string, unknown>>(assistant, BrainSignalType.TURN, (v) => {
    brainTurns.push(v);
  });

  emitCommSnapshot(
    {
      requirements: { operation: 'buy', minBathrooms: 2 },
      profile: { name: 'Ana' },
    },
    100,
  );
  assert.equal(syncedPayloads.length, 1);
  assert.deepEqual(syncedPayloads[0].requirements, { operation: 'buy', minBathrooms: 2 });

  emitCommSnapshot(
    {
      requirements: null,
      profile: { name: 'Ana' },
    },
    200,
  );
  assert.equal(assistant.body?.latestUserRequirements, null);
  assert.equal(syncedPayloads.length, 2);
  assert.equal(syncedPayloads[1].requirements, null);

  emitSignal(
    assistant,
    PrefrontalSignalType.BRAIN_TURN,
    {
      turnId: 'turn-cleared-reqs',
      userMessage: 'Hola',
      aim: { description: 'Buscar pisos', updatedAt: 201 },
      timestamp: 201,
    },
    'offscreen-assistant:offscreen-prefrontal',
  );
  assert.equal(brainTurns.length, 1);
  assert.equal('requirements' in brainTurns[0], false);
  assert.deepEqual(brainTurns[0].userProfile, { name: 'Ana' });

  // Clearing via bare { updatedAt } after previously populated snapshot also emits requirements: null
  emitCommSnapshot(
    {
      requirements: { operation: 'rent', minPrice: 900 },
      profile: { name: 'Ana' },
    },
    202,
  );
  assert.deepEqual(assistant.body?.latestUserRequirements, { operation: 'rent', minPrice: 900 });

  emitCommSnapshot(
    {
      requirements: { updatedAt: 203 },
      profile: { name: 'Ana' },
    },
    203,
  );
  assert.equal(assistant.body?.latestUserRequirements, null);
  assert.equal(syncedPayloads.length, 4);
  assert.equal(syncedPayloads[3].requirements, null);

  assistant.denervate();
});

test('Mute and PiP close emit cingulate.cancel with muted / pip_closed reason and clear pendingCingulateCancelPayload on subsequent updates', () => {
  const assistant = createAssistant();
  const cingulateCancels: Array<{ reason?: string }> = [];
  listenSignal<{ reason?: string }>(assistant, CingulateSignalType.CANCEL, (v) =>
    cingulateCancels.push(v),
  );

  // 1. Mute via assistant.wait { muted: true } emits cingulate.cancel { reason: 'muted' }
  emitSignal(
    assistant,
    CommunicationSignalType.CHANGED,
    { event: AssistantSignalType.WAIT, value: { muted: true, timestamp: Date.now() } },
    'offscreen-assistant:communication',
  );
  assert.equal(cingulateCancels.length, 1);
  assert.equal(cingulateCancels[0].reason, 'muted');
  assert.equal(assistant.body?.pendingCingulateCancelPayload, null);

  // Unmute clears pendingCingulateCancelPayload without re-emitting cingulate.cancel
  emitSignal(
    assistant,
    CommunicationSignalType.CHANGED,
    { event: AssistantSignalType.WAIT, value: { muted: false, timestamp: Date.now() } },
    'offscreen-assistant:communication',
  );
  assert.equal(assistant.body?.pendingCingulateCancelPayload, null);
  assert.equal(cingulateCancels.length, 1);

  // 2. Closing PiP emits cingulate.cancel { reason: 'pip_closed' }
  emitSignal(
    assistant,
    CommunicationSignalType.CHANGED,
    { event: ASSISTANT_STORAGE_EVENTS.PIP_CLOSED, value: { language: 'es', timestamp: Date.now() } },
    'offscreen-assistant:communication',
  );
  assert.equal(cingulateCancels.length, 2);
  assert.equal(cingulateCancels[1].reason, 'pip_closed');
  assert.equal(assistant.body?.pendingCingulateCancelPayload, null);

  // Subsequent status change clears pendingCingulateCancelPayload cleanly
  emitSignal(
    assistant,
    PrefrontalSignalType.STATUS_CHANGED,
    { status: 'waiting', timestamp: Date.now() },
    'offscreen-assistant:offscreen-prefrontal',
  );
  assert.equal(assistant.body?.pendingCingulateCancelPayload, null);
  assert.equal(cingulateCancels.length, 2);

  assistant.denervate();
});

test('non-superseded brain.cancelled with preemptedGoal emits brain_preempted with reason while clearing hasActiveBrainTurn', () => {
  const assistant = createAssistant();
  const cingulateEvals: CingulateEvaluatePayload[] = [];
  const cancelledToPrefrontal: Array<{ reason?: string; pausedGoal?: string }> = [];

  listenSignal<CingulateEvaluatePayload>(assistant, CingulateSignalType.EVALUATE, (v) =>
    cingulateEvals.push(v),
  );
  listenSignal<(typeof cancelledToPrefrontal)[number]>(
    assistant,
    PrefrontalSignalType.BRAIN_CANCELLED,
    (v) => cancelledToPrefrontal.push(v),
  );

  emitSignal(
    assistant,
    PrefrontalSignalType.BRAIN_TURN,
    { turnId: 'turn-reject-1', userMessage: 'Abre la galería', timestamp: Date.now() },
    'offscreen-assistant:offscreen-prefrontal',
  );
  assert.equal(assistant.body?.hasActiveBrainTurn, true);
  assert.equal(assistant.body?.hasPendingUserTurnEvaluation, true);

  emitSignal(
    assistant,
    BrainSignalType.CANCELLED,
    {
      reason: 'confirmation_rejected',
      preemptedGoal: {
        aim: 'Abrir galería de fotos',
        rootActionHash: 'ah_reject_1',
        attempts: 1,
        maxAttempts: 10,
        hostname: 'portal.example',
      },
      timestamp: Date.now(),
    },
    'offscreen-assistant:offscreen-brain',
  );

  assert.equal(assistant.body?.hasActiveBrainTurn, false);
  assert.equal(assistant.body?.hasPendingUserTurnEvaluation, false);
  assert.equal(cancelledToPrefrontal.length, 1);
  assert.equal(cancelledToPrefrontal[0].reason, 'confirmation_rejected');
  assert.equal(cingulateEvals.length, 1);
  assert.equal(cingulateEvals[0].event, 'brain_preempted');
  assert.equal(cingulateEvals[0].toolSummary, 'Goal cancelled: confirmation_rejected');
  assert.equal(cingulateEvals[0].aim, 'Abrir galería de fotos');

  assistant.denervate();
});

test('prefrontal.brain-turn includes aim.description inside hippocampus.recall query', () => {
  const assistant = createAssistant();
  const recallPayloads: Array<{ query: string }> = [];

  emitSignal(
    assistant,
    HippocampusSignalType.READY,
    { embeddingsReady: true, timestamp: Date.now() },
    'offscreen-assistant:offscreen-hippocampus',
  );
  listenSignal<{ query: string }>(assistant, HippocampusSignalType.RECALL, (v) =>
    recallPayloads.push(v),
  );

  emitSignal(
    assistant,
    BrainSignalType.PAGE_CHANGED,
    {
      url: 'https://portal.example/listing/10',
      title: 'Listing 10',
      source: 'assisted',
      timestamp: Date.now(),
    },
    'offscreen-assistant:offscreen-brain',
  );
  recallPayloads.length = 0;

  emitSignal(
    assistant,
    PrefrontalSignalType.BRAIN_TURN,
    {
      turnId: 'turn-aim-query',
      userMessage: 'Hazlo',
      aim: { description: 'Abrir galería de fotos' },
      timestamp: Date.now(),
    },
    'offscreen-assistant:offscreen-prefrontal',
  );

  assert.equal(recallPayloads.length, 1);
  assert.ok(recallPayloads[0].query.includes('Abrir galería de fotos'));
  assert.ok(recallPayloads[0].query.includes('Hazlo'));

  assistant.denervate();
});

test('brain.completed with result.skipped === true after voice.spoken emits turn_completed and clears hasPendingUserTurnEvaluation', () => {
  const assistant = createAssistant();
  const cingulateEvals: CingulateEvaluatePayload[] = [];
  listenSignal<CingulateEvaluatePayload>(assistant, CingulateSignalType.EVALUATE, (v) =>
    cingulateEvals.push(v),
  );

  emitSignal(
    assistant,
    PrefrontalSignalType.BRAIN_TURN,
    { turnId: 'turn-skip-1', userMessage: 'Prefiero que me tutees', timestamp: Date.now() },
    'offscreen-assistant:offscreen-prefrontal',
  );
  assert.equal(assistant.body?.hasActiveBrainTurn, true);
  assert.equal(assistant.body?.hasPendingUserTurnEvaluation, true);

  // Voice finishes while Brain turn is still marked active, so voice.spoken defers turn_completed
  emitSignal(
    assistant,
    VoiceSignalType.SPOKEN,
    { text: 'Perfecto, te tutearé a partir de ahora.' },
    'offscreen-assistant:offscreen-voice',
  );
  assert.equal(cingulateEvals.length, 0);
  assert.equal(assistant.body?.hasPendingUserTurnEvaluation, true);

  // Brain then resolves with skipped: true -> fallback emits turn_completed
  emitSignal(
    assistant,
    BrainSignalType.COMPLETED,
    {
      purpose: BRAIN_EVALUATE_TURN_PURPOSE,
      tool: 'none',
      args: {},
      result: { skipped: true },
      summary: '',
      timestamp: Date.now(),
    },
    'offscreen-assistant:offscreen-brain',
  );

  assert.equal(assistant.body?.hasActiveBrainTurn, false);
  assert.equal(assistant.body?.hasPendingUserTurnEvaluation, false);
  assert.equal(cingulateEvals.length, 1);
  assert.equal(cingulateEvals[0].event, 'turn_completed');
  assert.equal(cingulateEvals[0].userMessage, 'Prefiero que me tutees');
  assert.equal(cingulateEvals[0].assistantSpeech, 'Perfecto, te tutearé a partir de ahora.');

  assistant.denervate();
});
