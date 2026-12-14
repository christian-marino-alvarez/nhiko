import assert from 'node:assert/strict';
import test from 'node:test';
import { SignalType as CommunicationSignalType } from '@nhiko/capability-communication/engine/offscreen';
import {
  BRAIN_EVALUATE_TURN_PURPOSE,
  BRAIN_VISUAL_EVENT_PURPOSE,
  SignalType as BrainSignalType,
} from '@nhiko/uca-brain/constants';
import { SignalType as CingulateSignalType } from '@nhiko/uca-cingulate/constants';
import type { CingulateEvaluatePayload } from '@nhiko/uca-cingulate/types';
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

test('superseded_by_turn keeps hasActiveBrainTurn, skips prefrontal.brain-cancelled, and defers brain_preempted until idle', () => {
  const assistant = createAssistant();
  const cancelledToPrefrontal: unknown[] = [];
  const cingulateEvals: CingulateEvaluatePayload[] = [];

  listenSignal(assistant, PrefrontalSignalType.BRAIN_CANCELLED, (v) =>
    cancelledToPrefrontal.push(v),
  );
  listenSignal<CingulateEvaluatePayload>(assistant, CingulateSignalType.EVALUATE, (v) =>
    cingulateEvals.push(v),
  );

  // Start a new turn so hasActiveBrainTurn === true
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

  // Must NOT clear hasActiveBrainTurn or forward brain.cancelled to Prefrontal
  assert.equal(assistant.body?.hasActiveBrainTurn, true);
  assert.equal(cancelledToPrefrontal.length, 0);
  assert.equal(cingulateEvals.length, 0);
  assert.equal(assistant.body?.deferredCingulateEval?.event, 'brain_preempted');
  assert.equal(assistant.body?.deferredCingulateEval?.goalStatus, 'preempted');
  assert.equal(assistant.body?.deferredCingulateEval?.attempts, 3);
  assert.equal(assistant.body?.deferredCingulateEval?.rootActionHash, 'root-old');

  // New turn completes cleanly via normal brain_completed -> priority keeps brain_preempted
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
  assert.equal(cingulateEvals.length, 0);
  assert.equal(assistant.body?.deferredCingulateEval?.event, 'brain_preempted');

  // Prefrontal narrates -> TTS starts -> Cingulate stays deferred while speaking
  emitSignal(
    assistant,
    PrefrontalSignalType.SPEAK,
    { text: 'Ya tienes los pisos en Bilbao.' },
    'offscreen-assistant:offscreen-prefrontal',
  );
  assert.equal(assistant.body?.isVoiceSpeaking, true);
  assert.equal(cingulateEvals.length, 0);

  // Voice finishes -> Prefrontal synchronously transitions to listening -> idle gate flushes!
  emitSignal(
    assistant,
    VoiceSignalType.SPOKEN,
    { text: 'Ya tienes los pisos en Bilbao.' },
    'offscreen-assistant:offscreen-voice',
  );
  assert.equal(assistant.body?.isVoiceSpeaking, false);
  assert.equal(cingulateEvals.length, 1);
  assert.equal(cingulateEvals[0].event, 'brain_preempted');
  assert.equal(cingulateEvals[0].aim, 'Aplicar filtro de terraza en Madrid');
  assert.equal(assistant.body?.deferredCingulateEval, null);

  assistant.denervate();
});

test('Idle gate stays closed while status is thinking or isVoiceSpeaking is true, flushing only when both clear', () => {
  const assistant = createAssistant();
  const cingulateEvals: CingulateEvaluatePayload[] = [];
  listenSignal<CingulateEvaluatePayload>(assistant, CingulateSignalType.EVALUATE, (v) =>
    cingulateEvals.push(v),
  );

  // Simulate Prefrontal thinking + streaming speech while Brain finishes
  emitSignal(
    assistant,
    PrefrontalSignalType.STATUS_CHANGED,
    { status: 'thinking', timestamp: Date.now() },
    'offscreen-assistant:offscreen-prefrontal',
  );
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
  assert.equal(cingulateEvals.length, 0);
  assert.equal(assistant.body?.deferredCingulateEval?.event, 'brain_failed');

  // Even if Prefrontal reports listening early, isVoiceSpeaking=true keeps gate closed
  emitSignal(
    assistant,
    PrefrontalSignalType.STATUS_CHANGED,
    { status: 'listening', timestamp: Date.now() },
    'offscreen-assistant:offscreen-prefrontal',
  );
  assert.equal(cingulateEvals.length, 0);
  assert.equal(assistant.body?.deferredCingulateEval?.event, 'brain_failed');

  // Voice error clears isVoiceSpeaking -> gate opens and flushes brain_failed immediately
  emitSignal(
    assistant,
    VoiceSignalType.ERROR,
    { message: 'audio_context_blocked' },
    'offscreen-assistant:offscreen-voice',
  );
  assert.equal(assistant.body?.isVoiceSpeaking, false);
  assert.equal(cingulateEvals.length, 1);
  assert.equal(cingulateEvals[0].event, 'brain_failed');
  assert.equal(assistant.body?.deferredCingulateEval, null);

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

test('Deterministic user-data fast-path skips Cingulate and suppresses redundant turn_completed on voice.spoken', () => {
  const assistant = createAssistant();
  const cingulateEvals: CingulateEvaluatePayload[] = [];
  listenSignal<CingulateEvaluatePayload>(assistant, CingulateSignalType.EVALUATE, (v) =>
    cingulateEvals.push(v),
  );

  emitSignal(
    assistant,
    PrefrontalSignalType.BRAIN_TURN,
    { turnId: 'turn-ud', userMessage: 'Busco 2 habitaciones', timestamp: Date.now() },
    'offscreen-assistant:offscreen-prefrontal',
  );
  assert.equal(assistant.body?.hasPendingUserTurnEvaluation, true);

  emitSignal(
    assistant,
    BrainSignalType.COMPLETED,
    {
      purpose: BRAIN_EVALUATE_TURN_PURPOSE,
      tool: 'save_requirements',
      args: {},
      result: {
        ok: true,
        domain: 'user-data',
        deterministicFastPath: true,
        goal: 'Guardar 2 habitaciones',
        goalStatus: 'achieved',
        attempt: 1,
        attempts: 1,
        maxAttempts: 10,
        rootActionHash: 'root-ud',
      },
      summary: 'Requisitos guardados',
      timestamp: Date.now(),
    },
    'offscreen-assistant:offscreen-brain',
  );

  assert.equal(assistant.body?.hasActiveBrainTurn, false);
  assert.equal(assistant.body?.hasPendingUserTurnEvaluation, false);
  assert.equal(assistant.body?.deferredCingulateEval, null);
  assert.equal(cingulateEvals.length, 0);

  emitSignal(
    assistant,
    VoiceSignalType.SPOKEN,
    { text: 'Perfecto, anotado.' },
    'offscreen-assistant:offscreen-voice',
  );
  assert.equal(cingulateEvals.length, 0);
  assert.equal(assistant.body?.deferredCingulateEval, null);

  assistant.denervate();
});

test('evaluate_user_turn tool none with explicit aim defers goalStatus noop friction and flushes when idle', () => {
  const assistant = createAssistant();
  const cingulateEvals: CingulateEvaluatePayload[] = [];
  listenSignal<CingulateEvaluatePayload>(assistant, CingulateSignalType.EVALUATE, (v) =>
    cingulateEvals.push(v),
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
  assert.equal(cingulateEvals.length, 0);
  assert.equal(assistant.body?.deferredCingulateEval?.goalStatus, 'noop');
  assert.equal(assistant.body?.deferredCingulateEval?.toolName, 'none');
  assert.equal(assistant.body?.deferredCingulateEval?.toolOk, false);
  assert.equal(assistant.body?.deferredCingulateEval?.aim, 'Activar el filtro de garaje');

  // VoiceSignalType.STOPPED (barge-in/cancel) must NOT flush deferredCingulateEval
  emitSignal(assistant, VoiceSignalType.STOPPED, {}, 'offscreen-assistant:offscreen-voice');
  assert.equal(cingulateEvals.length, 0);
  assert.equal(assistant.body?.deferredCingulateEval?.goalStatus, 'noop');

  // Settling cleanly via VoiceSignalType.SPOKEN / listening flushes noop friction
  emitSignal(
    assistant,
    VoiceSignalType.SPOKEN,
    { text: 'No pude aplicar el filtro.' },
    'offscreen-assistant:offscreen-voice',
  );
  assert.equal(cingulateEvals.length, 1);
  assert.equal(cingulateEvals[0].goalStatus, 'noop');
  assert.equal(assistant.body?.deferredCingulateEval, null);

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

test('Mute and PiP close clear deferredCingulateEval and isVoiceSpeaking without leaking evaluations', () => {
  const assistant = createAssistant();
  const cingulateEvals: CingulateEvaluatePayload[] = [];
  listenSignal<CingulateEvaluatePayload>(assistant, CingulateSignalType.EVALUATE, (v) =>
    cingulateEvals.push(v),
  );

  emitSignal(
    assistant,
    PrefrontalSignalType.SPEAK,
    { text: 'Hablando...' },
    'offscreen-assistant:offscreen-prefrontal',
  );
  emitSignal(
    assistant,
    BrainSignalType.FAILED,
    { operation: 'click', message: 'Element missing', tool: 'page.click_at', timestamp: Date.now() },
    'offscreen-assistant:offscreen-brain',
  );
  assert.equal(assistant.body?.isVoiceSpeaking, true);
  assert.equal(assistant.body?.deferredCingulateEval?.event, 'brain_failed');

  emitSignal(
    assistant,
    CommunicationSignalType.CHANGED,
    { event: ASSISTANT_STORAGE_EVENTS.PIP_CLOSED, value: { language: 'es', timestamp: Date.now() } },
    'offscreen-assistant:communication',
  );
  assert.equal(assistant.body?.isVoiceSpeaking, false);
  assert.equal(assistant.body?.deferredCingulateEval, null);
  assert.equal(cingulateEvals.length, 0);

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

test('Hardened Cingulate idle gate does not flush on voice.stopped or onUserSpeechEnd, and blocks during waiting/confirmation', async () => {
  const assistant = createAssistant();
  const cingulateEvals: CingulateEvaluatePayload[] = [];
  listenSignal<CingulateEvaluatePayload>(assistant, CingulateSignalType.EVALUATE, (v) =>
    cingulateEvals.push(v),
  );

  // Enqueue a deferred failure while status is waiting (not listening/ready)
  emitSignal(
    assistant,
    PrefrontalSignalType.STATUS_CHANGED,
    { status: 'waiting', timestamp: Date.now() },
    'offscreen-assistant:offscreen-prefrontal',
  );
  emitSignal(
    assistant,
    BrainSignalType.FAILED,
    { operation: 'click', message: 'Missing', tool: 'page.click_at', timestamp: Date.now() },
    'offscreen-assistant:offscreen-brain',
  );
  assert.equal(assistant.body?.deferredCingulateEval?.event, 'brain_failed');

  // voice.stopped must NOT flush
  emitSignal(assistant, VoiceSignalType.STOPPED, {}, 'offscreen-assistant:offscreen-voice');
  assert.equal(cingulateEvals.length, 0);

  // Wire a Hearing stream and drive onUserSpeechStart -> onUserSpeechEnd while status is listening
  emitSignal(
    assistant,
    PrefrontalSignalType.STATUS_CHANGED,
    { status: 'listening', timestamp: Date.now() },
    'offscreen-assistant:offscreen-prefrontal',
  );
  // Transitioning to listening while idle DOES flush the first eval
  assert.equal(cingulateEvals.length, 1);

  // Queue another deferred eval while user is speaking and verify onUserSpeechEnd does NOT flush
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

  streamController?.enqueue({
    delta: 'busca',
    accumulated: 'busca',
    preview: 'busca',
    isFinal: false,
  });
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(assistant.body?.isUserSpeaking, true);

  emitSignal(
    assistant,
    BrainSignalType.FAILED,
    { operation: 'scroll', message: 'Stuck', tool: 'page.scroll', timestamp: Date.now() },
    'offscreen-assistant:offscreen-brain',
  );
  assert.equal(assistant.body?.deferredCingulateEval?.event, 'brain_failed');

  streamController?.enqueue({
    delta: '',
    accumulated: 'busca',
    preview: 'busca',
    isFinal: true,
  });
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(assistant.body?.isUserSpeaking, false);
  // onUserSpeechEnd must NOT have flushed Cingulate before Prefrontal enters thinking
  assert.equal(cingulateEvals.length, 1);
  assert.equal(assistant.body?.deferredCingulateEval?.event, 'brain_failed');

  // Active confirmation also blocks idle flush even on status-changed('listening')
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
  emitSignal(
    assistant,
    PrefrontalSignalType.STATUS_CHANGED,
    { status: 'listening', timestamp: Date.now() },
    'offscreen-assistant:offscreen-prefrontal',
  );
  assert.equal(cingulateEvals.length, 1);

  // Resolving confirmation and returning to listening flushes cleanly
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
  emitSignal(
    assistant,
    PrefrontalSignalType.STATUS_CHANGED,
    { status: 'listening', timestamp: Date.now() },
    'offscreen-assistant:offscreen-prefrontal',
  );
  assert.equal(cingulateEvals.length, 2);
  assert.equal(assistant.body?.deferredCingulateEval, null);

  streamController?.close();
  assistant.denervate();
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
