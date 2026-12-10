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
import { SignalType as PrefrontalSignalType } from '@nhiko/uca-prefrontal/constants';
import { SignalType as VoiceSignalType } from '@nhiko/uca-voice/constants';
import { ASSISTANT_STORAGE_EVENTS, SignalType as AssistantSignalType } from '../src/constants.mjs';
import { OffscreenAssistantUca } from '../src/engine/offscreen.mjs';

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

  // Once TTS stops and system is idle, noop friction flushes cleanly
  emitSignal(assistant, VoiceSignalType.STOPPED, {}, 'offscreen-assistant:offscreen-voice');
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
