import assert from 'node:assert/strict';
import test from 'node:test';
import {
  Capability,
  onDispositionPresent,
  type Disposition,
} from '@christian-marino-alvarez/uca-core';
import {
  BRAIN_EVALUATE_TURN_PURPOSE,
  BRAIN_VISUAL_EVENT_PURPOSE,
  SignalType as BrainSignalType,
} from '@nhiko/uca-brain/constants';
import { SignalType as LlmSignalType } from '@nhiko/uca-llm/constants';
import { OffscreenLlmUca } from '@nhiko/uca-llm/engine/offscreen';
import { SignalType as SessionMemorySignalType } from '@nhiko/capability-session-memory/constants';
import { SignalType as StreamTransformerSignalType } from '@nhiko/capability-stream-transformer/constants';
import type { StreamFieldChunk } from '@nhiko/capability-stream-transformer/types';
import {
  ACTION_PROGRESS_COOLDOWN_MS,
  ACTION_PROGRESS_RECENT_SPEECH_SUPPRESS_MS,
  SignalType as ThalamusSignalType,
} from '../src/constants.mjs';
import {
  ACTION_PROGRESS_DIRECTIVE,
  ACTION_WAITING_DIRECTIVE,
  BARGE_IN_INTERRUPTION_DIRECTIVE,
  EXPLORE_TURN_DIRECTIVE_WITH_NAV,
  EXPLORE_TURN_DIRECTIVE_WITHOUT_NAV,
  PIP_OPEN_GREETING_DIRECTIVE,
  THALAMUS_CONFIRMATION_BLOCKED_DIRECTIVE,
  THALAMUS_CONFIRMATION_REQUIRED_DIRECTIVE,
  THALAMUS_CONFIRMATION_RESOLVED_DIRECTIVE,
  THALAMUS_EXPLORE_RULES,
  THALAMUS_REACTION_DIRECTIVES,
  THALAMUS_REACTION_GROUND_RULE,
  THALAMUS_SETUP_RULES,
} from '../src/prompts.mjs';
import { SignalType as AssistantSignalType } from '../../assistant/src/constants.mjs';
import { OffscreenAssistantUca } from '../../assistant/src/engine/offscreen.mjs';
import { SignalType as CingulateSignalType } from '../../cingulate/src/constants.mjs';
import { SignalType as HearingSignalType } from '../../hearing/src/constants.mjs';
import { SignalType as HippocampusSignalType } from '../../hippocampus/src/constants.mjs';
import { SignalType as VoiceSignalType } from '../../voice/src/constants.mjs';
import { SignalType as SemanticTurnSignalType } from '../../../capabilities/semantic-turn/src/constants.mjs';
import { SignalType as SileroVadSignalType } from '../../../capabilities/silero-vad/src/constants.mjs';
import { SignalType as SpeechRecognitionSignalType } from '../../../capabilities/speech-recognition/src/constants.mjs';
import { OffscreenThalamusUca } from '../src/engine/offscreen.mjs';
import { createHearingLlmPromptTransform } from '../src/engine/transforms/hearing-llm-prompt.mjs';
import { thalamusSetupResponseSchema, thalamusTurnResponseSchema } from '../src/schema.mjs';
import type { ThalamusBody } from '../src/types.mjs';

function emitBusSignal(
  bus: EventTarget,
  property: string,
  value: unknown,
  source = 'offscreen-thalamus:offscreen-llm',
): void {
  bus.dispatchEvent(
    new CustomEvent(property, {
      detail: { source, property, value, timestamp: Date.now() },
      bubbles: true,
    }),
  );
}

function listenBusSignal<T = unknown>(
  bus: EventTarget,
  property: string,
  handler: (value: T) => void,
): void {
  bus.addEventListener(property, (event) => {
    const detail = (event as CustomEvent<{ value?: T }>).detail;
    if (detail && 'value' in detail) {
      handler(detail.value as T);
    }
  });
}

function createTestThalamus(initial: Partial<ThalamusBody> = {}): {
  uca: OffscreenThalamusUca;
  getBody: () => ThalamusBody;
} {
  const uca = new OffscreenThalamusUca();
  let state: ThalamusBody = {
    status: 'listening',
    listenLanguage: 'es',
    isExploring: true,
    isPipClosed: false,
    isMuted: false,
    isUserSpeaking: false,
    interrupted: false,
    ...initial,
  };
  Object.defineProperty(uca, 'body', {
    get: () => state,
    configurable: true,
  });
  (uca as unknown as { updateDisposition: (patch: Partial<ThalamusBody>) => void }).updateDisposition = (
    patch,
  ) => {
    state = { ...state, ...patch };
  };
  (uca as unknown as { pulse: () => void }).pulse = () => {};
  return { uca, getBody: () => state };
}

test('handleLlmFields wakes Brain only when brainAim is non-empty and drops staged turn on chitchat', () => {
  const staged = { turnId: 'staged_1', language: 'es', userMessage: 'Hola', timestamp: 1 };
  const { uca: chatUca, getBody: getChatBody } = createTestThalamus({
    stagedBrainTurnPayload: staged,
  });
  (chatUca as unknown as { handleLlmFields: (sig: { value: unknown }) => void }).handleLlmFields({
    value: { brainAim: null, speech: 'Hola, qué tal.' },
  });
  assert.equal(getChatBody().stagedBrainTurnPayload, null);
  assert.equal(getChatBody().pendingBrainTurnPayload, null);

  const { uca: emptyAimUca, getBody: getEmptyAimBody } = createTestThalamus({
    stagedBrainTurnPayload: staged,
  });
  (emptyAimUca as unknown as { handleLlmFields: (sig: { value: unknown }) => void }).handleLlmFields({
    value: { brainAim: '   ', speech: 'Hola de nuevo.' },
  });
  assert.equal(getEmptyAimBody().stagedBrainTurnPayload, null);
  assert.equal(getEmptyAimBody().pendingBrainTurnPayload, null);

  const { uca: actionUca, getBody: getActionBody } = createTestThalamus({
    stagedBrainTurnPayload: { ...staged, userMessage: 'Busca pisos en Madrid' },
  });
  (actionUca as unknown as { handleLlmFields: (sig: { value: unknown }) => void }).handleLlmFields({
    value: { brainAim: 'Buscar pisos en Madrid', speech: 'Voy a buscar pisos en Madrid.' },
  });
  assert.equal(getActionBody().stagedBrainTurnPayload, null);
  const pending = getActionBody().pendingBrainTurnPayload as {
    userMessage: string;
    assistantSpeech: string;
  };
  assert.equal(pending.userMessage, 'Busca pisos en Madrid');
  assert.equal(pending.assistantSpeech, 'Voy a buscar pisos en Madrid.');
});

test('isTrailingSttEcho filters duplicates within 2000ms only while thinking', () => {
  const { uca } = createTestThalamus({
    status: 'thinking',
    lastFinalizedUserText: 'Busca pisos en Madrid',
    lastFinalizedUserAt: 1000,
  });
  const check = (text: string, now: number) =>
    (uca as unknown as { isTrailingSttEcho: (t: string, n: number) => boolean }).isTrailingSttEcho(
      text,
      now,
    );
  assert.equal(check('busca pisos en madrid', 2500), true);
  assert.equal(check('busca pisos en madrid y más habitaciones en el centro', 2500), true);
  assert.equal(check('en madrid', 1800), true);
  assert.equal(check('quiero ver otra zona distinta ahora', 1800), false);
  assert.equal(check('busca pisos en madrid', 4000), false);

  const { uca: listeningUca } = createTestThalamus({
    status: 'listening',
    lastFinalizedUserText: 'sí',
    lastFinalizedUserAt: 1000,
  });
  const checkListening = (text: string, now: number) =>
    (
      listeningUca as unknown as { isTrailingSttEcho: (t: string, n: number) => boolean }
    ).isTrailingSttEcho(text, now);
  assert.equal(checkListening('sí', 1500), false);
});

test('handleBrainCompleted delivers unified page summary reaction or queues when busy', () => {
  const { uca, getBody } = createTestThalamus({ status: 'listening', isExploring: true });
  (uca as unknown as { handleBrainCompleted: (sig: { value: unknown }) => void }).handleBrainCompleted({
    value: {
      purpose: BRAIN_VISUAL_EVENT_PURPOSE,
      tool: 'page',
      args: {},
      result: {
        title: 'Idealista Madrid',
        url: 'https://idealista.com/venta-viviendas/madrid/',
        origin: 'user',
        eventType: 'load',
      },
      summary: '12 pisos encontrados en Chamberí.',
      isReadAnalysis: true,
      timestamp: 100,
    },
  });
  assert.equal(getBody().status, 'thinking');
  assert.equal(getBody().hasNavigated, true);
  assert.equal(getBody().activePageTitle, 'Idealista Madrid');
  assert.ok(getBody().pendingThinkPromptPayload?.prompt.includes('[VISUAL_EVENT_CONTEXT]'));

  const { uca: busyUca, getBody: getBusyBody } = createTestThalamus({
    status: 'speaking',
    isExploring: true,
  });
  (
    busyUca as unknown as { handleBrainCompleted: (sig: { value: unknown }) => void }
  ).handleBrainCompleted({
    value: {
      purpose: BRAIN_VISUAL_EVENT_PURPOSE,
      tool: 'page',
      args: {},
      result: {
        title: 'Idealista Madrid',
        url: 'https://idealista.com/venta-viviendas/madrid/',
        origin: 'user',
        eventType: 'load',
      },
      summary: '12 pisos encontrados.',
      isReadAnalysis: true,
      timestamp: 200,
    },
  });
  assert.equal(getBusyBody().pendingBrainQueue?.length, 1);
  assert.equal(getBusyBody().pendingThinkPromptPayload, null);

  const { uca: userDataUca, getBody: getUserDataBody } = createTestThalamus({
    status: 'listening',
    isExploring: true,
    isUserSpeaking: false,
    brainPendingCount: 1,
  });
  (
    userDataUca as unknown as { handleBrainCompleted: (sig: { value: unknown }) => void }
  ).handleBrainCompleted({
    value: {
      purpose: BRAIN_EVALUATE_TURN_PURPOSE,
      tool: 'save_user_data',
      args: {},
      result: { ok: true },
      summary: 'Criterios guardados en tu perfil.',
      isReadAnalysis: false,
      timestamp: 300,
    },
  });
  assert.equal(getUserDataBody().status, 'thinking');
  assert.equal(getUserDataBody().brainPendingCount, 0);
  assert.ok(getUserDataBody().pendingThinkPromptPayload?.prompt.includes('[TOOL_EXECUTION_SUCCESS]'));
  assert.equal(getUserDataBody().pendingAppendPayload, null);

  const { uca: speakingUserUca, getBody: getSpeakingUserBody } = createTestThalamus({
    status: 'listening',
    isExploring: true,
    isUserSpeaking: true,
    brainPendingCount: 1,
    activeTaskAim: {
      description: 'Guardar criterios del usuario',
      updatedAt: 100,
    },
  });
  (
    speakingUserUca as unknown as { handleBrainCompleted: (sig: { value: unknown }) => void }
  ).handleBrainCompleted({
    value: {
      purpose: BRAIN_EVALUATE_TURN_PURPOSE,
      tool: 'save_user_data',
      args: {},
      result: { ok: true, goalStatus: 'achieved' },
      summary: 'Criterios guardados en tu perfil.',
      isReadAnalysis: false,
      timestamp: 400,
    },
  });
  assert.equal(getSpeakingUserBody().pendingThinkPromptPayload, null);
  assert.equal(getSpeakingUserBody().pendingAppendPayload, null);
  assert.equal(getSpeakingUserBody().pendingBrainQueue?.length, 1);
  assert.equal(getSpeakingUserBody().activeTaskAim, null);
});

test('handleRequirementsSynced merges defined fields without wiping existing values', () => {
  const { uca, getBody } = createTestThalamus({
    requirements: { operation: 'buy', zones: ['Madrid'], budgetMax: 300000 },
  });
  (
    uca as unknown as { handleRequirementsSynced: (sig: { value: unknown }) => void }
  ).handleRequirementsSynced({
    value: {
      requirements: { operation: '', zones: [], minRooms: 3, budgetMax: undefined },
    },
  });
  assert.deepEqual(getBody().requirements, {
    operation: 'buy',
    zones: ['Madrid'],
    budgetMax: 300000,
    minRooms: 3,
  });
});

test('handlePipClosed transitions cleanly to dormant waiting state without hardcoded farewell speech', () => {
  const { uca, getBody } = createTestThalamus({ listenLanguage: 'en', isMuted: false });
  (uca as unknown as { handlePipClosed: (sig: { value: unknown }) => void }).handlePipClosed({
    value: { language: 'en', muted: false },
  });
  assert.equal(getBody().isPipClosed, true);
  assert.equal(getBody().isExploring, false);
  assert.equal(getBody().status, 'waiting');
  assert.equal(getBody().pendingSpeakPayload, null);

  const { uca: mutedUca, getBody: getMutedBody } = createTestThalamus({
    listenLanguage: 'es',
    isMuted: true,
  });
  (mutedUca as unknown as { handlePipClosed: (sig: { value: unknown }) => void }).handlePipClosed({
    value: { language: 'es', muted: true },
  });
  assert.equal(getMutedBody().isPipClosed, true);
  assert.equal(getMutedBody().status, 'waiting');
  assert.equal(getMutedBody().pendingSpeakPayload, null);
});

test('handleBrainCancelled stores pausedFlowGoal into <context> and clears it after handleLlmFields', () => {
  const { uca, getBody } = createTestThalamus({ status: 'listening', isExploring: true });
  (uca as unknown as { handleBrainCancelled: (sig: { value: unknown }) => void }).handleBrainCancelled({
    value: { reason: 'barge-in-paused', pausedGoal: 'Centra las imágenes del piso' },
  });
  assert.equal(getBody().pausedFlowGoal, 'Centra las imágenes del piso');

  const ctx = (uca as unknown as { buildCurrentTurnContext: () => string }).buildCurrentTurnContext();
  assert.ok(ctx.includes('pausedFlowGoal'));
  assert.ok(ctx.includes('Centra las imágenes del piso'));

  (uca as unknown as { handleLlmFields: (sig: { value: unknown }) => void }).handleLlmFields({
    value: { brainAim: null, speech: 'Vale, paro un segundo. ¿Seguimos centrando las imágenes o prefieres ver otra cosa?' },
  });
  assert.equal(getBody().pausedFlowGoal, null);
});

test('handleLlmStatus available does not prewarm local Nano session before explicit prepare', () => {
  const bus = new EventTarget();
  const uca = new OffscreenThalamusUca();
  const createSessionCalls: unknown[] = [];
  const availableEvents: Array<{ status?: string; available?: boolean }> = [];

  listenBusSignal(bus, LlmSignalType.CREATE_SESSION, (val) => createSessionCalls.push(val));
  listenBusSignal<{ status?: string; available?: boolean }>(
    bus,
    ThalamusSignalType.AVAILABLE,
    (val) => availableEvents.push(val),
  );

  uca.innervate(bus);

  emitBusSignal(bus, LlmSignalType.STATUS, {
    status: 'available',
    suitability: { isLocalFeasible: true },
  });

  assert.ok(availableEvents.length >= 1);
  assert.equal(availableEvents[availableEvents.length - 1].status, 'available');
  assert.equal(createSessionCalls.length, 0);

  emitBusSignal(
    bus,
    ThalamusSignalType.PREPARE,
    { language: 'es', isExploring: true },
    'offscreen-assistant',
  );
  assert.equal(createSessionCalls.length, 1);

  uca.denervate();
});

test('llm.status ready + llm.session-created burst never re-emits stale thalamus.available', () => {
  const verifyBurst = (readyFirst: boolean): void => {
    const bus = new EventTarget();
    const uca = new OffscreenThalamusUca();
    const availablePayloads: Array<{ status?: string; timestamp?: number }> = [];

    listenBusSignal<{ status?: string; timestamp?: number }>(
      bus,
      ThalamusSignalType.AVAILABLE,
      (val) => {
        if (val?.status && val.status !== 'not-available') {
          availablePayloads.push(val);
        }
      },
    );

    uca.innervate(bus);
    const staleAvailableTs = availablePayloads[0]?.timestamp;
    assert.equal(availablePayloads[0]?.status, 'available');

    emitBusSignal(
      bus,
      ThalamusSignalType.PREPARE,
      { language: 'es', isExploring: true },
      'offscreen-assistant',
    );

    if (readyFirst) {
      emitBusSignal(bus, LlmSignalType.STATUS, {
        status: 'ready',
        suitability: { isLocalFeasible: true },
      });
      emitBusSignal(bus, LlmSignalType.SESSION_CREATED, {
        created: true,
        driver: 'firebase-ai',
        timestamp: Date.now(),
      });
    } else {
      emitBusSignal(bus, LlmSignalType.SESSION_CREATED, {
        created: true,
        driver: 'firebase-ai',
        timestamp: Date.now(),
      });
      emitBusSignal(bus, LlmSignalType.STATUS, {
        status: 'ready',
        suitability: { isLocalFeasible: true },
      });
    }

    assert.deepEqual(
      availablePayloads.map((item) => item.status),
      ['available', 'ready'],
    );
    assert.equal(
      availablePayloads.filter((item) => item.timestamp === staleAvailableTs).length,
      1,
    );
    uca.denervate();
  };

  verifyBurst(true);
  verifyBurst(false);
});

test('handleSessionMemoryHydrated records only lastSessionAt and opens PiP cleanly with time-gap greeting and live page state', () => {
  const closedSessionTs = Date.now() - 12 * 60_000;
  const { uca, getBody } = createTestThalamus({
    listenLanguage: 'es',
    navigationSession: {
      currentWindowId: 1,
      currentTabId: null,
      currentUrl: null,
      currentTitle: null,
      openTabs: [],
      history: [{ url: 'https://listings.example/old', title: 'Piso antiguo', visitedAt: closedSessionTs }],
      updatedAt: closedSessionTs,
    },
  });

  (
    uca as unknown as { handleSessionMemoryHydrated: (sig: { value: unknown }) => void }
  ).handleSessionMemoryHydrated({
    value: {
      id: 'old_session',
      timestamp: closedSessionTs - 60_000,
      summary: 'Estábamos mirando pisos en Chamberí.',
      activeContext: { pageTitle: 'Piso antiguo que ya se cerró' },
      dialogs: [{ role: 'assistant', text: '¿Lo abrimos?', timestamp: closedSessionTs }],
      initialPrompts: [{ role: 'user', content: 'Hola' }],
    },
  });

  assert.equal(getBody().lastSessionAt, closedSessionTs);
  assert.equal(getBody().activePageTitle, undefined);
  assert.equal(getBody().sessionSummary, undefined);
  assert.equal(getBody().conversationTurns, undefined);

  const emptyTabsPatch = (
    uca as unknown as {
      buildPipOpenedExplorePatch: (lang: string) => {
        hasNavigated?: boolean;
        activePageTitle?: string;
        sessionSummary?: string;
        pendingSeedPrompts?: unknown;
        pendingThinkAfterSession?: { prompt?: string };
      };
    }
  ).buildPipOpenedExplorePatch('es');

  assert.equal(emptyTabsPatch.hasNavigated, false);
  assert.equal(emptyTabsPatch.activePageTitle, undefined);
  assert.equal(emptyTabsPatch.sessionSummary, undefined);
  assert.equal(emptyTabsPatch.pendingSeedPrompts, undefined);

  const emptyTabsPrompt = emptyTabsPatch.pendingThinkAfterSession?.prompt ?? '';
  assert.equal(emptyTabsPrompt.includes('[SESSION_SUMMARY]'), false);
  assert.equal(emptyTabsPrompt.includes('[NAVIGATION_HISTORY]'), false);
  assert.ok(emptyTabsPrompt.includes(PIP_OPEN_GREETING_DIRECTIVE));

  const emptyTabsJson = emptyTabsPrompt.split('\n')[1] ?? '{}';
  const parsedEmptyCtx = JSON.parse(emptyTabsJson) as {
    dateNow?: unknown;
    currentDateTime?: unknown;
    lastSessionDateTime?: unknown;
    elapsedMinutesSinceLastSession?: unknown;
    isSameCalendarDay?: unknown;
    hasOpenWebPage?: unknown;
    openTabsCount?: unknown;
    hasNavigated?: unknown;
  };
  assert.equal(typeof parsedEmptyCtx.dateNow, 'number');
  assert.match(
    String(parsedEmptyCtx.currentDateTime ?? ''),
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/,
  );
  assert.match(
    String(parsedEmptyCtx.lastSessionDateTime ?? ''),
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/,
  );
  assert.equal(typeof parsedEmptyCtx.elapsedMinutesSinceLastSession, 'number');
  assert.equal(typeof parsedEmptyCtx.isSameCalendarDay, 'boolean');
  assert.equal(parsedEmptyCtx.hasOpenWebPage, false);
  assert.equal(parsedEmptyCtx.openTabsCount, 0);
  assert.equal(parsedEmptyCtx.hasNavigated, false);

  const { uca: liveUca } = createTestThalamus({
    listenLanguage: 'es',
    navigationSession: {
      currentWindowId: 1,
      currentTabId: 42,
      currentUrl: 'https://listings.example/flat/42',
      currentTitle: 'Ático Chamberí',
      openTabs: [
        {
          tabId: 42,
          windowId: 1,
          url: 'https://listings.example/flat/42',
          title: 'Ático Chamberí',
          active: true,
        },
      ],
      history: [],
      updatedAt: Date.now(),
    },
  });

  const livePatch = (
    liveUca as unknown as {
      buildPipOpenedExplorePatch: (lang: string) => {
        hasNavigated?: boolean;
        activePageTitle?: string;
        pendingThinkAfterSession?: { prompt?: string };
      };
    }
  ).buildPipOpenedExplorePatch('es');
  assert.equal(livePatch.hasNavigated, true);
  assert.equal(livePatch.activePageTitle, 'Ático Chamberí');
  const livePrompt = livePatch.pendingThinkAfterSession?.prompt ?? '';
  assert.ok(livePrompt.includes('"hasOpenWebPage":true'));
  assert.ok(livePrompt.includes('"openTabsCount":1'));
  assert.ok(livePrompt.includes(PIP_OPEN_GREETING_DIRECTIVE));
});

test('handlePipOpened immediately after Setup bridges seamlessly via justCompletedSetup and [PRIOR_ASSISTANT_UTTERANCE]', async () => {
  const bus = new EventTarget();
  const uca = new OffscreenThalamusUca();
  const streamedRequests: Array<{ stream?: ReadableStream<{ isFinal: boolean; delta: string; prompt?: string }> }> = [];
  const origPulse = (uca as unknown as { pulse: (s: string, v: unknown) => void }).pulse.bind(uca);
  (uca as unknown as { pulse: (s: string, v: unknown) => void }).pulse = (signal, value) => {
    if (signal === LlmSignalType.STREAM) {
      streamedRequests.push(
        value as { stream?: ReadableStream<{ isFinal: boolean; delta: string; prompt?: string }> },
      );
    } else {
      origPulse(signal, value);
    }
  };

  uca.innervate(bus);

  const priorSetupSpeech =
    'Te escucho perfecto. Pulsa en Comenzar a explorar cuando quieras abrir la ventana flotante.';
  emitBusSignal(
    bus,
    ThalamusSignalType.SPEECH_FINISHED,
    { text: priorSetupSpeech, timestamp: Date.now() },
    'offscreen-assistant',
  );

  emitBusSignal(
    bus,
    ThalamusSignalType.PIP_OPENED,
    { language: 'es', timestamp: Date.now() },
    'offscreen-assistant',
  );

  emitBusSignal(bus, LlmSignalType.SESSION_CREATED, {
    created: true,
    driver: 'firebase-ai',
    timestamp: Date.now(),
  });

  assert.equal(streamedRequests.length, 1);
  const reader = streamedRequests[0].stream!.getReader();
  const chunks: Array<{ isFinal: boolean; delta: string; prompt?: string }> = [];
  let next = await reader.read();
  while (!next.done) {
    chunks.push(next.value);
    next = await reader.read();
  }

  assert.equal(chunks.length, 2);
  assert.equal(chunks[0].isFinal, false);
  assert.ok(chunks[0].delta.includes(`[PRIOR_ASSISTANT_UTTERANCE]: ${priorSetupSpeech}`));
  assert.equal(chunks[1].isFinal, true);
  assert.ok(chunks[1].delta.includes('"justCompletedSetup":true'));
  assert.ok(chunks[1].delta.includes(PIP_OPEN_GREETING_DIRECTIVE));

  uca.denervate();
});

test('handlePipOpened on returning or reload session omits justCompletedSetup and includes elapsed gap context', () => {
  const lastSessionTs = Date.now() - 25 * 60_000;
  const { uca } = createTestThalamus({
    listenLanguage: 'es',
    lastSessionAt: lastSessionTs,
  });

  const patch = (
    uca as unknown as {
      buildPipOpenedExplorePatch: (lang: string) => {
        pendingThinkAfterSession?: { prompt?: string; priorSpoken?: string };
      };
    }
  ).buildPipOpenedExplorePatch('es');

  const prompt = patch.pendingThinkAfterSession?.prompt ?? '';
  const ctxJson = JSON.parse(prompt.split('\n')[1] ?? '{}') as Record<string, unknown>;
  assert.equal(patch.pendingThinkAfterSession?.priorSpoken, undefined);
  assert.equal('justCompletedSetup' in ctxJson, false);
  assert.equal(typeof ctxJson.lastSessionDateTime, 'string');
  assert.equal(typeof ctxJson.elapsedMinutesSinceLastSession, 'number');
});

test('handleLlmFields updates activeTaskAim, emits aim-updated before brain-turn, and clears on null', () => {
  const bus = new EventTarget();
  const uca = new OffscreenThalamusUca();
  const emittedOrder: string[] = [];
  let emittedAimValue: { aim: { description: string; context?: string } | null } | undefined;
  let emittedTurnValue: { aim?: { description: string }; limits?: { maxAttempts?: number } } | undefined;
  listenBusSignal<{ aim: { description: string; context?: string } | null }>(
    bus,
    ThalamusSignalType.AIM_UPDATED,
    (value) => {
      emittedOrder.push(ThalamusSignalType.AIM_UPDATED);
      emittedAimValue = value;
    },
  );
  listenBusSignal<{ aim?: { description: string }; limits?: { maxAttempts?: number } }>(
    bus,
    ThalamusSignalType.BRAIN_TURN,
    (value) => {
      emittedOrder.push(ThalamusSignalType.BRAIN_TURN);
      emittedTurnValue = value;
    },
  );
  uca.innervate(bus);

  (uca as unknown as { updateDisposition: (p: Partial<ThalamusBody>) => void }).updateDisposition({
    isExploring: true,
    isPipClosed: false,
    isMuted: false,
    status: 'thinking',
    activePageTitle: 'Idealista Madrid',
    stagedBrainTurnPayload: {
      turnId: 'staged_1',
      language: 'es',
      userMessage: 'Abre el primer piso',
      timestamp: 100,
    },
  });

  emitBusSignal(bus, LlmSignalType.FIELDS, {
    brainAim: 'Abrir la ficha del primer anuncio visible',
    speech: 'Voy a abrir el primer anuncio.',
  });

  assert.deepEqual(emittedOrder, [
    ThalamusSignalType.AIM_UPDATED,
    ThalamusSignalType.BRAIN_TURN,
  ]);
  assert.equal(emittedAimValue?.aim?.description, 'Abrir la ficha del primer anuncio visible');
  assert.equal(emittedAimValue?.aim?.context, 'Idealista Madrid');
  assert.equal(emittedTurnValue?.aim?.description, 'Abrir la ficha del primer anuncio visible');
  assert.equal(emittedTurnValue?.limits?.maxAttempts, 10);

  emitBusSignal(bus, LlmSignalType.FIELDS, {
    brainAim: null,
    speech: 'Perfecto, lo dejamos.',
  });
  assert.equal(emittedAimValue?.aim, null);
  assert.equal(
    (uca as unknown as { body?: ThalamusBody }).body?.activeTaskAim,
    null,
  );
  uca.denervate();
});

test('finalizeUserTurn clears isUserSpeaking and drains pendingBrainQueue on empty final turns', () => {
  const { uca, getBody } = createTestThalamus({
    status: 'listening',
    isExploring: true,
    isUserSpeaking: true,
    pendingBrainQueue: [
      {
        kind: 'tool_result',
        content: '[TOOL_EXECUTION_SUCCESS]:\nCriterios guardados.',
        timestamp: 200,
      },
    ],
  });

  const skipped = (
    uca as unknown as { finalizeUserTurn: (t: string, exploring: boolean) => boolean }
  ).finalizeUserTurn('', true);

  assert.equal(skipped, false);
  assert.equal(getBody().isUserSpeaking, false);
  assert.equal(getBody().status, 'thinking');
  assert.equal(getBody().pendingBrainQueue?.length, 0);
  assert.ok(getBody().pendingThinkPromptPayload?.prompt.includes('[TOOL_EXECUTION_SUCCESS]'));
});

test('buildPipOpenedExplorePatch omits <episodic_memory> while explore turns include all three Hippocampus memory blocks', () => {
  assert.ok(THALAMUS_EXPLORE_RULES.context.includes('<personality_memory>'));
  assert.ok(THALAMUS_EXPLORE_RULES.context.includes('<learned_memory>'));
  assert.ok(THALAMUS_EXPLORE_RULES.context.includes('<episodic_memory>'));

  const { uca } = createTestThalamus({
    listenLanguage: 'es',
    personalityProfile: {
      overrideTone: 'directo',
      activeDirectives: ['Sin rodeos'],
    },
    learnedMemory: 'Prefiere respuestas breves de dos frases',
    episodicMemory: 'Vio pisos en Retiro ayer',
  });

  const openPatch = (
    uca as unknown as {
      buildPipOpenedExplorePatch: (lang: string) => {
        pendingThinkAfterSession?: { prompt?: string };
      };
    }
  ).buildPipOpenedExplorePatch('es');
  const openPrompt = openPatch.pendingThinkAfterSession?.prompt ?? '';
  assert.ok(openPrompt.includes('<personality_memory>'));
  assert.ok(openPrompt.includes('<learned_memory>'));
  assert.equal(openPrompt.includes('<episodic_memory>'), false);

  const regularCtx = (
    uca as unknown as { buildCurrentTurnContext: () => string }
  ).buildCurrentTurnContext();
  assert.ok(regularCtx.includes('<personality_memory>'));
  assert.ok(regularCtx.includes('<learned_memory>\nPrefiere respuestas breves de dos frases\n</learned_memory>'));
  assert.ok(regularCtx.includes('<episodic_memory>\nVio pisos en Retiro ayer\n</episodic_memory>'));
});

test('back-to-back synchronous thalamus.prepare and thalamus.personality-synced emits llm.create-session only once', () => {
  const bus = new EventTarget();
  const uca = new OffscreenThalamusUca();
  let createSessionCount = 0;
  listenBusSignal(bus, LlmSignalType.CREATE_SESSION, () => {
    createSessionCount += 1;
  });
  uca.innervate(bus);

  emitBusSignal(
    bus,
    ThalamusSignalType.PREPARE,
    { isExploring: true, language: 'es', timestamp: 100 },
    'offscreen-assistant',
  );
  emitBusSignal(
    bus,
    ThalamusSignalType.PERSONALITY_SYNCED,
    {
      profile: { overrideTone: 'cercano', activeDirectives: ['Ir al grano'] },
      episodicMemory: 'Buscaba en Chamberí',
      learnedMemory: 'No repetir preguntas de presupuesto',
      timestamp: 101,
    },
    'offscreen-assistant',
  );

  assert.equal(createSessionCount, 1);
  const body = (uca as unknown as { body?: ThalamusBody }).body;
  assert.equal(body?.personalityProfile?.overrideTone, 'cercano');
  assert.equal(body?.episodicMemory, 'Buscaba en Chamberí');
  assert.equal(body?.learnedMemory, 'No repetir preguntas de presupuesto');
  uca.denervate();
});

test('OffscreenAssistantUca delivers both recalled memories and profile on synchronous burst without replaying prepare, hydrate, or configure', () => {
  const g = globalThis as unknown as { chrome?: unknown };
  const hadChrome = 'chrome' in g;
  const previousChrome = g.chrome;
  if (!hadChrome || !g.chrome) {
    g.chrome = {
      storage: {
        local: {
          get: async () => ({}),
          set: async () => {},
          onChanged: { addListener: () => {}, removeListener: () => {} },
        },
        session: {
          get: async () => ({}),
          set: async () => {},
          onChanged: { addListener: () => {}, removeListener: () => {} },
        },
        onChanged: { addListener: () => {}, removeListener: () => {} },
      },
      runtime: {
        sendMessage: async () => undefined,
        onMessage: { addListener: () => {}, removeListener: () => {} },
      },
      tabs: { query: async () => [] },
    };
  }

  try {
    const bus = new EventTarget();
    const assistant = new OffscreenAssistantUca();
    const personalitySyncedPayloads: Array<Record<string, unknown>> = [];
    let thalamusPrepareCount = 0;
    let hippocampusHydrateCount = 0;
    let cingulateConfigureCount = 0;

    listenBusSignal<Record<string, unknown>>(
      bus,
      ThalamusSignalType.PERSONALITY_SYNCED,
      (value) => {
        personalitySyncedPayloads.push(value);
      },
    );
    listenBusSignal(bus, ThalamusSignalType.PREPARE, () => {
      thalamusPrepareCount += 1;
    });
    listenBusSignal(bus, HippocampusSignalType.HYDRATE, () => {
      hippocampusHydrateCount += 1;
    });
    listenBusSignal(bus, CingulateSignalType.CONFIGURE, () => {
      cingulateConfigureCount += 1;
    });

    assistant.innervate(bus);

    emitBusSignal(
      bus,
      'communication.changed',
      {
        event: AssistantSignalType.PREPARE,
        key: `signal::${AssistantSignalType.PREPARE}`,
        value: { isExploring: false, language: 'es', timestamp: 1 },
        timestamp: 1,
      },
      'offscreen-assistant:communication',
    );
    const baselinePrepare = thalamusPrepareCount;
    const baselineHydrate = hippocampusHydrateCount;
    const baselineConfigure = cingulateConfigureCount;
    assert.equal(baselinePrepare, 1);
    assert.equal(baselineHydrate, 1);
    assert.equal(baselineConfigure, 1);

    emitBusSignal(
      bus,
      HippocampusSignalType.RECALLED,
      {
        purpose: 'hydrate',
        requestId: 'hippo_hydrate_1',
        tier1: [],
        tier2: [],
        tier3: [],
        tier2Formatted: 'Lecciones sobre zonas preferidas',
        tier3Formatted: 'Sesión anterior revisando pisos en Salamanca',
        query: 'hydration',
        timestamp: 10,
      },
      'offscreen-assistant:offscreen-hippocampus',
    );
    emitBusSignal(
      bus,
      HippocampusSignalType.PERSONALITY_UPDATED,
      {
        profile: { overrideTone: 'natural', activeDirectives: ['Directo al punto'] },
        timestamp: 11,
      },
      'offscreen-assistant:offscreen-hippocampus',
    );

    assert.equal(personalitySyncedPayloads.length, 2);
    assert.deepEqual(personalitySyncedPayloads[0], {
      episodicMemory: 'Sesión anterior revisando pisos en Salamanca',
      learnedMemory: 'Lecciones sobre zonas preferidas',
      timestamp: 10,
    });
    assert.deepEqual(personalitySyncedPayloads[1], {
      profile: { overrideTone: 'natural', activeDirectives: ['Directo al punto'] },
      timestamp: 11,
    });
    assert.equal(thalamusPrepareCount, baselinePrepare);
    assert.equal(hippocampusHydrateCount, baselineHydrate);
    assert.equal(cingulateConfigureCount, baselineConfigure);

    assistant.denervate();
  } finally {
    if (!hadChrome) {
      delete g.chrome;
    } else {
      g.chrome = previousChrome;
    }
  }
});

test('navigationSession with isCurrentTabVisible=false and background openTabs sets hasOpenWebPage=false, omits activePageTitle, and exposes backgroundPageTitle', () => {
  const { uca } = createTestThalamus({
    listenLanguage: 'es',
    navigationSession: {
      currentWindowId: 1,
      currentTabId: 7,
      currentUrl: 'chrome-extension://abc/app/pages/index.html',
      currentTitle: 'Nhiko',
      isCurrentTabVisible: false,
      openTabs: [
        {
          tabId: 42,
          windowId: 1,
          url: 'https://listings.example/madrid',
          title: 'Idealista Madrid',
          active: false,
        },
      ],
      history: [],
      updatedAt: Date.now(),
    },
  });

  const patch = (
    uca as unknown as {
      buildPipOpenedExplorePatch: (lang: string) => {
        hasNavigated?: boolean;
        activePageTitle?: string;
        pendingThinkAfterSession?: { prompt?: string };
      };
    }
  ).buildPipOpenedExplorePatch('es');
  assert.equal(patch.hasNavigated, false);
  assert.equal(patch.activePageTitle, undefined);

  const openPrompt = patch.pendingThinkAfterSession?.prompt ?? '';
  const ctx = JSON.parse(openPrompt.split('\n')[1] ?? '{}') as Record<string, unknown>;
  assert.equal(ctx.isCurrentTabVisible, false);
  assert.equal(ctx.hasOpenWebPage, false);
  assert.equal('activePageTitle' in ctx, false);
  assert.equal(ctx.backgroundPageTitle, 'Idealista Madrid');
  assert.ok(openPrompt.includes(PIP_OPEN_GREETING_DIRECTIVE));
});

test('sanitizeUserName rejects numeric-only values like "27" while preserving Unicode alphabetic names', () => {
  const { uca: invalidUca, getBody: getInvalidBody } = createTestThalamus({
    userName: '27',
  });
  (
    invalidUca as unknown as { handleRequirementsSynced: (sig: { value: unknown }) => void }
  ).handleRequirementsSynced({
    value: { userName: '27' },
  });
  assert.equal(getInvalidBody().userName, '27');
  const invalidCtxRaw = (
    invalidUca as unknown as { buildCurrentTurnContext: () => string }
  ).buildCurrentTurnContext();
  const invalidCtx = JSON.parse(invalidCtxRaw.split('\n')[1] ?? '{}') as Record<string, unknown>;
  assert.equal('userName' in invalidCtx, false);

  const { uca: cleanUca, getBody: getCleanBody } = createTestThalamus({});
  (
    cleanUca as unknown as { handleRequirementsSynced: (sig: { value: unknown }) => void }
  ).handleRequirementsSynced({
    value: { userName: '27' },
  });
  assert.equal(getCleanBody().userName, undefined);

  for (const validName of ['Milos', 'María', '太郎']) {
    (
      cleanUca as unknown as { handleRequirementsSynced: (sig: { value: unknown }) => void }
    ).handleRequirementsSynced({
      value: { userName: validName },
    });
    assert.equal(getCleanBody().userName, validName);
    const ctxRaw = (
      cleanUca as unknown as { buildCurrentTurnContext: () => string }
    ).buildCurrentTurnContext();
    const ctx = JSON.parse(ctxRaw.split('\n')[1] ?? '{}') as Record<string, unknown>;
    assert.equal(ctx.userName, validName);
  }
});

test('OffscreenAssistantUca deduplicates cognitive warmup between configure and prepare and sanitizes userName on user-data.snapshot', () => {
  const g = globalThis as unknown as { chrome?: unknown };
  const hadChrome = 'chrome' in g;
  const previousChrome = g.chrome;
  if (!hadChrome || !g.chrome) {
    g.chrome = {
      storage: {
        local: {
          get: async () => ({}),
          set: async () => {},
          onChanged: { addListener: () => {}, removeListener: () => {} },
        },
        session: {
          get: async () => ({}),
          set: async () => {},
          onChanged: { addListener: () => {}, removeListener: () => {} },
        },
        onChanged: { addListener: () => {}, removeListener: () => {} },
      },
      runtime: {
        sendMessage: async () => undefined,
        onMessage: { addListener: () => {}, removeListener: () => {} },
      },
      tabs: { query: async () => [] },
    };
  }

  try {
    const bus = new EventTarget();
    const assistant = new OffscreenAssistantUca();
    let hydrateCount = 0;
    let configureCount = 0;
    const syncedRequirements: Array<Record<string, unknown>> = [];

    listenBusSignal(bus, HippocampusSignalType.HYDRATE, () => {
      hydrateCount += 1;
    });
    listenBusSignal(bus, CingulateSignalType.CONFIGURE, () => {
      configureCount += 1;
    });
    listenBusSignal<Record<string, unknown>>(
      bus,
      ThalamusSignalType.REQUIREMENTS_SYNCED,
      (value) => {
        syncedRequirements.push(value);
      },
    );

    assistant.innervate(bus);

    emitBusSignal(
      bus,
      'communication.changed',
      {
        event: AssistantSignalType.CONFIGURE,
        key: `signal::${AssistantSignalType.CONFIGURE}`,
        value: { language: 'es' },
        timestamp: 1,
      },
      'offscreen-assistant:communication',
    );
    assert.equal(hydrateCount, 1);
    assert.equal(configureCount, 1);

    emitBusSignal(
      bus,
      'communication.changed',
      {
        event: AssistantSignalType.PREPARE,
        key: `signal::${AssistantSignalType.PREPARE}`,
        value: { isExploring: true, language: 'es', timestamp: 2 },
        timestamp: 2,
      },
      'offscreen-assistant:communication',
    );
    assert.equal(hydrateCount, 1);
    assert.equal(configureCount, 1);

    emitBusSignal(
      bus,
      'communication.changed',
      {
        event: 'user-data.snapshot',
        key: 'signal::user-data.snapshot',
        value: {
          profile: { name: '27' },
          requirements: { operation: 'buy' },
        },
        timestamp: 3,
      },
      'offscreen-assistant:communication',
    );
    assert.equal(syncedRequirements.length, 1);
    assert.equal('userName' in syncedRequirements[0], false);

    emitBusSignal(
      bus,
      'communication.changed',
      {
        event: 'user-data.snapshot',
        key: 'signal::user-data.snapshot',
        value: {
          profile: { name: 'María' },
          requirements: { operation: 'buy' },
        },
        timestamp: 4,
      },
      'offscreen-assistant:communication',
    );
    assert.equal(syncedRequirements.length, 2);
    assert.equal(syncedRequirements[1].userName, 'María');

    assistant.denervate();
  } finally {
    if (!hadChrome) {
      delete g.chrome;
    } else {
      g.chrome = previousChrome;
    }
  }
});

test('thalamus.pip-closed emits llm.configure before llm.create-session and emits session-memory.reset-rotation via consolidated slots', () => {
  const bus = new EventTarget();
  const uca = new OffscreenThalamusUca();
  const emittedOrder: string[] = [];
  let configurePayload: Record<string, unknown> | undefined;
  let createSessionPayload: Record<string, unknown> | undefined;

  listenBusSignal<Record<string, unknown>>(bus, LlmSignalType.CONFIGURE, (value) => {
    emittedOrder.push(LlmSignalType.CONFIGURE);
    configurePayload = value;
  });
  listenBusSignal<Record<string, unknown>>(bus, LlmSignalType.CREATE_SESSION, (value) => {
    emittedOrder.push(LlmSignalType.CREATE_SESSION);
    createSessionPayload = value;
  });
  listenBusSignal(bus, SessionMemorySignalType.RESET_ROTATION, () => {
    emittedOrder.push(SessionMemorySignalType.RESET_ROTATION);
  });

  uca.innervate(bus);

  emitBusSignal(
    bus,
    ThalamusSignalType.PIP_CLOSED,
    { language: 'es', timestamp: 100 },
    'offscreen-assistant',
  );

  assert.equal(emittedOrder.includes(LlmSignalType.CONFIGURE), true);
  assert.equal(emittedOrder.includes(LlmSignalType.CREATE_SESSION), true);
  assert.equal(emittedOrder.includes(SessionMemorySignalType.RESET_ROTATION), true);
  assert.ok(
    emittedOrder.indexOf(LlmSignalType.CONFIGURE) <
      emittedOrder.indexOf(LlmSignalType.CREATE_SESSION),
  );
  assert.equal(configurePayload?.language, 'es');
  assert.equal(createSessionPayload?.recreateMode, 'reset');

  uca.denervate();
});

test('llm.session-created with pendingSummaryInject emits llm.append and session-memory.confirm-rotated via unified slots', () => {
  const bus = new EventTarget();
  const uca = new OffscreenThalamusUca();
  let appendedPayload: { content?: string; role?: string } | undefined;
  let confirmRotatedCount = 0;

  listenBusSignal<{ content?: string; role?: string }>(bus, LlmSignalType.APPEND, (value) => {
    appendedPayload = value;
  });
  listenBusSignal(bus, SessionMemorySignalType.CONFIRM_ROTATED, () => {
    confirmRotatedCount += 1;
  });

  uca.innervate(bus);

  (uca as unknown as { updateDisposition: (p: Partial<ThalamusBody>) => void }).updateDisposition({
    isExploring: true,
    isPipClosed: false,
    status: 'listening',
    sessionSummary: 'Usuario busca ático luminoso en Chamberí.',
    pendingSummaryInject: true,
  });

  emitBusSignal(bus, LlmSignalType.SESSION_CREATED, {
    created: true,
    driver: 'firebase-ai',
    timestamp: 200,
  });

  assert.equal(confirmRotatedCount, 1);
  assert.equal(appendedPayload?.role, 'user');
  assert.equal(
    appendedPayload?.content,
    '[SESSION_SUMMARY]: Usuario busca ático luminoso en Chamberí.',
  );
  assert.equal(
    (uca as unknown as { body?: ThalamusBody }).body?.pendingSummaryInject,
    false,
  );

  uca.denervate();
});

test('handleLlmProgress, handleAppend, and handleSessionMemoryHydrated clear prior transient slots without replaying or dropping repeats', () => {
  const bus = new EventTarget();
  const uca = new OffscreenThalamusUca();
  let availableCount = 0;
  let progressCount = 0;
  let appendCount = 0;

  listenBusSignal(bus, ThalamusSignalType.AVAILABLE, () => {
    availableCount += 1;
  });
  listenBusSignal(bus, ThalamusSignalType.PROGRESS, () => {
    progressCount += 1;
  });
  listenBusSignal(bus, LlmSignalType.APPEND, () => {
    appendCount += 1;
  });

  uca.innervate(bus);
  const baseAvailable = availableCount;

  emitBusSignal(bus, LlmSignalType.STATUS, { status: 'available' });
  const afterStatusAvailable = baseAvailable + 1;
  assert.equal(availableCount, afterStatusAvailable);

  const progressPayload = { loaded: 50, total: 100 };
  emitBusSignal(bus, LlmSignalType.PROGRESS, progressPayload);
  assert.equal(availableCount, afterStatusAvailable);
  assert.equal(progressCount, 1);

  emitBusSignal(
    bus,
    ThalamusSignalType.APPEND,
    { content: 'Nota de contexto', role: 'user' },
    'offscreen-assistant',
  );
  assert.equal(availableCount, afterStatusAvailable);
  assert.equal(progressCount, 1);
  assert.equal(appendCount, 1);

  emitBusSignal(bus, LlmSignalType.PROGRESS, progressPayload);
  assert.equal(progressCount, 2);
  assert.equal(appendCount, 1);

  emitBusSignal(
    bus,
    SessionMemorySignalType.HYDRATED,
    { id: 'sess_1', goal: '', status: 'active', dialogs: [], initialPrompts: [], timestamp: 500 },
    'offscreen-thalamus:session-memory',
  );
  assert.equal(progressCount, 2);
  assert.equal(availableCount, afterStatusAvailable);
  assert.equal(appendCount, 1);

  const body = (uca as unknown as { body?: ThalamusBody }).body;
  assert.equal(body?.availableResult, null);
  assert.equal(body?.progressResult, null);
  assert.equal(body?.pendingAppendPayload, null);

  uca.denervate();
});

test('OffscreenAssistantUca synchronous thalamus.aim-updated + thalamus.brain-turn burst does not replay prior voice, hearing, barge-in, or brain-completed slots', () => {
  const g = globalThis as unknown as { chrome?: unknown };
  const hadChrome = 'chrome' in g;
  const previousChrome = g.chrome;
  if (!hadChrome || !g.chrome) {
    g.chrome = {
      storage: {
        local: {
          get: async () => ({}),
          set: async () => {},
          onChanged: { addListener: () => {}, removeListener: () => {} },
        },
        session: {
          get: async () => ({}),
          set: async () => {},
          onChanged: { addListener: () => {}, removeListener: () => {} },
        },
        onChanged: { addListener: () => {}, removeListener: () => {} },
      },
      runtime: {
        sendMessage: async () => undefined,
        onMessage: { addListener: () => {}, removeListener: () => {} },
      },
      tabs: { query: async () => [] },
    };
  }

  try {
    const bus = new EventTarget();
    const assistant = new OffscreenAssistantUca();
    const counts: Record<string, number> = {
      voiceStream: 0,
      hearingStart: 0,
      thalamusUserStream: 0,
      hearingFeedStream: 0,
      thalamusCancel: 0,
      brainCancel: 0,
      thalamusBrainCompleted: 0,
      hippocampusRecall: 0,
      brainTurn: 0,
    };

    listenBusSignal(bus, VoiceSignalType.STREAM, () => {
      counts.voiceStream += 1;
    });
    listenBusSignal(bus, HearingSignalType.START, () => {
      counts.hearingStart += 1;
    });
    listenBusSignal(bus, ThalamusSignalType.USER_STREAM, () => {
      counts.thalamusUserStream += 1;
    });
    listenBusSignal(bus, HearingSignalType.FEED_STREAM, () => {
      counts.hearingFeedStream += 1;
    });
    listenBusSignal(bus, ThalamusSignalType.CANCEL, () => {
      counts.thalamusCancel += 1;
    });
    listenBusSignal(bus, BrainSignalType.CANCEL, () => {
      counts.brainCancel += 1;
    });
    listenBusSignal(bus, ThalamusSignalType.BRAIN_COMPLETED, () => {
      counts.thalamusBrainCompleted += 1;
    });
    listenBusSignal(bus, HippocampusSignalType.RECALL, () => {
      counts.hippocampusRecall += 1;
    });
    listenBusSignal(bus, BrainSignalType.TURN, () => {
      counts.brainTurn += 1;
    });

    assistant.innervate(bus);

    emitBusSignal(
      bus,
      'communication.changed',
      {
        event: 'assistant.pip-opened',
        key: 'signal::assistant.pip-opened',
        value: { language: 'es', timestamp: 1 },
        timestamp: 1,
      },
      'offscreen-assistant:communication',
    );
    emitBusSignal(
      bus,
      'communication.changed',
      {
        event: AssistantSignalType.LISTEN,
        key: `signal::${AssistantSignalType.LISTEN}`,
        value: { language: 'es', continuous: true },
        timestamp: 2,
      },
      'offscreen-assistant:communication',
    );
    emitBusSignal(
      bus,
      HearingSignalType.STREAM,
      {
        stream: new ReadableStream({
          start(c) {
            c.close();
          },
        }),
      },
      'offscreen-assistant:hearing',
    );
    emitBusSignal(
      bus,
      ThalamusSignalType.SPEECH_STREAM,
      {
        stream: new ReadableStream<string>({
          start(c) {
            c.enqueue('Hola');
            c.close();
          },
        }),
        timestamp: 3,
      },
      'offscreen-assistant:offscreen-thalamus',
    );
    emitBusSignal(bus, VoiceSignalType.SPEAKING, { timestamp: 4 }, 'offscreen-assistant:voice');
    emitBusSignal(
      bus,
      BrainSignalType.COMPLETED,
      {
        purpose: BRAIN_EVALUATE_TURN_PURPOSE,
        tool: 'search',
        args: {},
        result: { ok: true },
        summary: 'Encontré varios pisos.',
        timestamp: 5,
      },
      'offscreen-assistant:offscreen-brain',
    );

    const beforeBurst = { ...counts };

    emitBusSignal(
      bus,
      ThalamusSignalType.AIM_UPDATED,
      {
        aim: { description: 'Filtrar por 3 habitaciones', updatedAt: 10 },
        timestamp: 10,
      },
      'offscreen-assistant:offscreen-thalamus',
    );
    emitBusSignal(
      bus,
      ThalamusSignalType.BRAIN_TURN,
      {
        turnId: 'turn_burst_1',
        language: 'es',
        userMessage: 'Pon filtro de tres habitaciones',
        timestamp: 11,
      },
      'offscreen-assistant:offscreen-thalamus',
    );

    assert.equal(counts.voiceStream, beforeBurst.voiceStream);
    assert.equal(counts.hearingStart, beforeBurst.hearingStart);
    assert.equal(counts.thalamusUserStream, beforeBurst.thalamusUserStream);
    assert.equal(counts.hearingFeedStream, beforeBurst.hearingFeedStream);
    assert.equal(counts.thalamusCancel, beforeBurst.thalamusCancel);
    assert.equal(counts.brainCancel, beforeBurst.brainCancel);
    assert.equal(counts.thalamusBrainCompleted, beforeBurst.thalamusBrainCompleted);
    const recallDelta = counts.hippocampusRecall - beforeBurst.hippocampusRecall;
    const turnDelta = counts.brainTurn - beforeBurst.brainTurn;
    assert.ok(recallDelta <= 1);
    assert.ok(turnDelta <= 1);
    assert.ok(recallDelta + turnDelta >= 1);

    assistant.denervate();
  } finally {
    if (!hadChrome) {
      delete g.chrome;
    } else {
      g.chrome = previousChrome;
    }
  }
});

test('OffscreenAssistantUca synchronous thalamus.aim-updated(null) + thalamus.status-changed after brain.completed emits thalamus.brain-completed only once', () => {
  const g = globalThis as unknown as { chrome?: unknown };
  const hadChrome = 'chrome' in g;
  const previousChrome = g.chrome;
  if (!hadChrome || !g.chrome) {
    g.chrome = {
      storage: {
        local: {
          get: async () => ({}),
          set: async () => {},
          onChanged: { addListener: () => {}, removeListener: () => {} },
        },
        session: {
          get: async () => ({}),
          set: async () => {},
          onChanged: { addListener: () => {}, removeListener: () => {} },
        },
        onChanged: { addListener: () => {}, removeListener: () => {} },
      },
      runtime: {
        sendMessage: async () => undefined,
        onMessage: { addListener: () => {}, removeListener: () => {} },
      },
      tabs: { query: async () => [] },
    };
  }

  try {
    const bus = new EventTarget();
    const assistant = new OffscreenAssistantUca();
    let brainCompletedCount = 0;

    listenBusSignal(bus, ThalamusSignalType.BRAIN_COMPLETED, () => {
      brainCompletedCount += 1;
    });

    assistant.innervate(bus);

    emitBusSignal(
      bus,
      BrainSignalType.COMPLETED,
      {
        purpose: BRAIN_EVALUATE_TURN_PURPOSE,
        tool: 'save_user_data',
        args: {},
        result: { ok: true, goalStatus: 'achieved' },
        summary: 'Criterios actualizados.',
        timestamp: 100,
      },
      'offscreen-assistant:offscreen-brain',
    );
    assert.equal(brainCompletedCount, 1);

    emitBusSignal(
      bus,
      ThalamusSignalType.AIM_UPDATED,
      { aim: null, timestamp: 101 },
      'offscreen-assistant:offscreen-thalamus',
    );
    emitBusSignal(
      bus,
      ThalamusSignalType.STATUS_CHANGED,
      { status: 'thinking', timestamp: 102 },
      'offscreen-assistant:offscreen-thalamus',
    );

    assert.equal(brainCompletedCount, 1);

    assistant.denervate();
  } finally {
    if (!hadChrome) {
      delete g.chrome;
    } else {
      g.chrome = previousChrome;
    }
  }
});

test('OffscreenThalamusUca.handleUserStream ignores an already-locked ReadableStream without throwing or emitting thalamus.error', () => {
  const bus = new EventTarget();
  const uca = new OffscreenThalamusUca();
  let errorCount = 0;
  let llmStreamCount = 0;

  listenBusSignal(bus, ThalamusSignalType.ERROR, () => {
    errorCount += 1;
  });
  listenBusSignal(bus, LlmSignalType.STREAM, () => {
    llmStreamCount += 1;
  });

  uca.innervate(bus);

  const lockedStream = new ReadableStream({
    start(controller) {
      controller.close();
    },
  });
  const reader = lockedStream.getReader();
  assert.equal(lockedStream.locked, true);

  assert.doesNotThrow(() => {
    emitBusSignal(
      bus,
      ThalamusSignalType.USER_STREAM,
      { stream: lockedStream },
      'offscreen-assistant',
    );
  });

  assert.equal(errorCount, 0);
  assert.equal(llmStreamCount, 0);

  reader.releaseLock();
  uca.denervate();
});

test('OffscreenAssistantUca + OffscreenHearingUca resume SpeechRecognition unconditionally even when parent syncCatalog resets isWebSpeechSuspended mid-burst, and ignore redundant status echoes', () => {
  const g = globalThis as unknown as {
    chrome?: unknown;
    webkitSpeechRecognition?: unknown;
    window?: Record<string, unknown>;
  };
  const hadChrome = 'chrome' in g;
  const previousChrome = g.chrome;
  const hadSpeechRec = 'webkitSpeechRecognition' in g;
  const previousSpeechRec = g.webkitSpeechRecognition;
  const hadWindow = 'window' in g;
  const previousWindow = g.window;
  if (!hadChrome || !g.chrome) {
    g.chrome = {
      storage: {
        local: {
          get: async () => ({}),
          set: async () => {},
          onChanged: { addListener: () => {}, removeListener: () => {} },
        },
        session: {
          get: async () => ({}),
          set: async () => {},
          onChanged: { addListener: () => {}, removeListener: () => {} },
        },
        onChanged: { addListener: () => {}, removeListener: () => {} },
      },
      runtime: {
        sendMessage: async () => undefined,
        onMessage: { addListener: () => {}, removeListener: () => {} },
      },
      tabs: { query: async () => [] },
    };
  }
  g.webkitSpeechRecognition = class MockSpeechRecognition {
    public continuous = false;
    public interimResults = false;
    public maxAlternatives = 1;
    public lang = '';
    public start(): void {}
    public stop(): void {}
    public abort(): void {}
  };
  if (!hadWindow || !g.window) {
    g.window = {
      addEventListener: () => {},
      removeEventListener: () => {},
      webkitSpeechRecognition: g.webkitSpeechRecognition,
    };
  } else {
    g.window.webkitSpeechRecognition = g.webkitSpeechRecognition;
  }

  try {
    const bus = new EventTarget();
    const assistant = new OffscreenAssistantUca();
    let scheduleResumeCount = 0;
    let speechResumeCount = 0;
    let listeningSyncCount = 0;

    listenBusSignal(bus, SemanticTurnSignalType.SCHEDULE_RESUME, () => {
      scheduleResumeCount += 1;
    });
    listenBusSignal(bus, SpeechRecognitionSignalType.RESUME, () => {
      speechResumeCount += 1;
    });
    listenBusSignal<{ event?: string }>(bus, 'communication.set', (value) => {
      if (value?.event === 'assistant.listening') {
        listeningSyncCount += 1;
      }
    });

    assistant.innervate(bus);

    emitBusSignal(
      bus,
      'communication.changed',
      {
        event: 'assistant.pip-opened',
        key: 'signal::assistant.pip-opened',
        value: { language: 'es', timestamp: 1 },
        timestamp: 1,
      },
      'offscreen-assistant:communication',
    );
    emitBusSignal(
      bus,
      'communication.changed',
      {
        event: AssistantSignalType.LISTEN,
        key: `signal::${AssistantSignalType.LISTEN}`,
        value: { language: 'es', continuous: true },
        timestamp: 2,
      },
      'offscreen-assistant:communication',
    );
    emitBusSignal(
      bus,
      SileroVadSignalType.STARTED,
      { timestamp: 10 },
      'offscreen-assistant:offscreen-hearing:offscreen-silero-vad',
    );

    emitBusSignal(bus, VoiceSignalType.SPEAKING, { timestamp: 20 }, 'offscreen-assistant:voice');
    emitBusSignal(
      bus,
      ThalamusSignalType.STATUS_CHANGED,
      { status: 'speaking', timestamp: 21 },
      'offscreen-assistant:offscreen-thalamus',
    );
    emitBusSignal(
      bus,
      SileroVadSignalType.MODE_CHANGED,
      { ttsActive: true, timestamp: 22 },
      'offscreen-assistant:offscreen-hearing:offscreen-silero-vad',
    );

    // Simulate parent updateDisposition triggering syncCatalog() while VAD mode transition is in flight
    emitBusSignal(
      bus,
      ThalamusSignalType.AIM_UPDATED,
      { aim: { description: 'Buscar pisos', updatedAt: 23 }, timestamp: 23 },
      'offscreen-assistant:offscreen-thalamus',
    );

    emitBusSignal(
      bus,
      VoiceSignalType.SPOKEN,
      { text: 'Hola, dime qué buscas.', timestamp: 30 },
      'offscreen-assistant:voice',
    );
    emitBusSignal(
      bus,
      SileroVadSignalType.MODE_CHANGED,
      { ttsActive: false, timestamp: 31 },
      'offscreen-assistant:offscreen-hearing:offscreen-silero-vad',
    );
    assert.equal(scheduleResumeCount, 1);

    emitBusSignal(
      bus,
      SemanticTurnSignalType.RESUME_READY,
      { timestamp: 32 },
      'offscreen-assistant:offscreen-hearing:offscreen-semantic-turn',
    );
    assert.equal(speechResumeCount, 1);

    const beforeListeningTransition = listeningSyncCount;
    emitBusSignal(
      bus,
      ThalamusSignalType.STATUS_CHANGED,
      { status: 'listening', timestamp: 40 },
      'offscreen-assistant:offscreen-thalamus',
    );
    assert.equal(listeningSyncCount, beforeListeningTransition + 1);

    emitBusSignal(
      bus,
      ThalamusSignalType.STATUS_CHANGED,
      { status: 'listening', timestamp: 41 },
      'offscreen-assistant:offscreen-thalamus',
    );
    assert.equal(listeningSyncCount, beforeListeningTransition + 1);

    assistant.denervate();
  } finally {
    if (!hadChrome) {
      delete g.chrome;
    } else {
      g.chrome = previousChrome;
    }
    if (!hadSpeechRec) {
      delete g.webkitSpeechRecognition;
    } else {
      g.webkitSpeechRecognition = previousSpeechRec;
    }
    if (!hadWindow) {
      delete g.window;
    } else {
      g.window = previousWindow;
    }
  }
});

test('handleLlmFields drops stale pendingBrainQueue only when non-empty brainAim wakes Brain, and preserves queue on brainAim=null', () => {
  const { uca, getBody } = createTestThalamus({
    isExploring: true,
    isPipClosed: false,
    isMuted: false,
    status: 'thinking',
    stagedBrainTurnPayload: {
      turnId: 'staged_fresh',
      language: 'es',
      userMessage: 'Busca pisos en Málaga centro',
      timestamp: 100,
    },
  });

  (uca as unknown as { handleBrainFailed: (sig: { value: unknown }) => void }).handleBrainFailed({
    value: {
      purpose: BRAIN_EVALUATE_TURN_PURPOSE,
      operation: 'visual-validation',
      message: 'Stale error from prior turn',
      timestamp: 110,
    },
  });
  assert.equal(getBody().pendingBrainQueue?.length, 1);

  (uca as unknown as { handleLlmFields: (sig: { value: unknown }) => void }).handleLlmFields({
    value: {
      brainAim: 'Buscar pisos en Málaga centro',
      speech: 'Claro, busco pisos en Málaga centro.',
    },
  });
  assert.equal(getBody().pendingBrainQueue?.length, 0);
  assert.ok(getBody().pendingBrainTurnPayload);

  (uca as unknown as { handleSpeechFinished: (sig: { value: unknown }) => void }).handleSpeechFinished({
    value: { text: 'Claro, busco pisos en Málaga centro.', timestamp: 120 },
  });
  assert.equal(getBody().pendingThinkPromptPayload, null);

  const { uca: chatUca, getBody: getChatBody } = createTestThalamus({
    isExploring: true,
    isPipClosed: false,
    isMuted: false,
    status: 'thinking',
    pendingBrainQueue: [
      {
        kind: 'visual_event',
        content: '[VISUAL_EVENT_CONTEXT]\nVisualContext: Idealista listo.',
        timestamp: 200,
      },
    ],
    stagedBrainTurnPayload: {
      turnId: 'staged_chat',
      language: 'es',
      userMessage: 'Gracias',
      timestamp: 205,
    },
  });

  (chatUca as unknown as { handleLlmFields: (sig: { value: unknown }) => void }).handleLlmFields({
    value: {
      brainAim: null,
      speech: 'De nada, dime qué necesitas.',
    },
  });
  assert.equal(getChatBody().pendingBrainQueue?.length, 1);
  assert.equal(getChatBody().pendingBrainTurnPayload, null);
});

test('THALAMUS_EXPLORE_RULES.style and THALAMUS_REACTION_DIRECTIVES allow rich jargon-free property exposition without clipping page/visual reactions', () => {
  assert.ok(THALAMUS_EXPLORE_RULES.style.includes('1 to 2 natural spoken sentences'));
  assert.ok(THALAMUS_EXPLORE_RULES.style.includes('2 to 4 concise, breathable spoken sentences'));
  assert.ok(THALAMUS_EXPLORE_RULES.style.includes('plain everyday user language'));

  assert.ok(THALAMUS_REACTION_DIRECTIVES.visual_event.includes('2 to 4 warm, clear spoken sentences'));
  assert.ok(THALAMUS_REACTION_DIRECTIVES.visual_event.includes('verdict-first everyday synthesis'));
  assert.ok(THALAMUS_REACTION_DIRECTIVES.visual_event.includes('zero UI-control play-by-play'));
  assert.equal(THALAMUS_REACTION_DIRECTIVES.visual_event.includes('1 to 2'), false);
  assert.ok(ACTION_PROGRESS_DIRECTIVE.includes('zero UI or browser-action narration'));
  assert.ok(THALAMUS_CONFIRMATION_REQUIRED_DIRECTIVE.includes('Category'));
  assert.ok(THALAMUS_CONFIRMATION_REQUIRED_DIRECTIVE.includes('Origin'));
  assert.ok(THALAMUS_CONFIRMATION_REQUIRED_DIRECTIVE.includes('Rememberable'));
  assert.ok(THALAMUS_CONFIRMATION_REQUIRED_DIRECTIVE.includes('RememberVoiceCommand'));
  assert.ok(THALAMUS_CONFIRMATION_REQUIRED_DIRECTIVE.includes('will not ask again'));
  assert.ok(THALAMUS_CONFIRMATION_REQUIRED_DIRECTIVE.includes('Sensitive Data / Privacy'));
  assert.ok(
    THALAMUS_CONFIRMATION_REQUIRED_DIRECTIVE.includes(
      'requires explicit confirmation each time',
    ),
  );
  assert.ok(
    THALAMUS_CONFIRMATION_REQUIRED_DIRECTIVE.includes(
      'without ever speaking raw internal category identifiers aloud',
    ),
  );

  assert.ok(THALAMUS_REACTION_DIRECTIVES.tool.includes('1 to 2 crisp spoken sentences'));
  assert.ok(THALAMUS_REACTION_DIRECTIVES.tool.includes('completed outcome'));
  assert.ok(THALAMUS_REACTION_DIRECTIVES.tool.includes('NEVER promise'));
  assert.ok(THALAMUS_REACTION_DIRECTIVES.error.includes('ONE short spoken sentence'));
  assert.ok(
    THALAMUS_REACTION_DIRECTIVES.error.includes(
      'NEVER claim, promise, or imply retrying, re-running, or executing any further action automatically',
    ),
  );

  assert.ok(THALAMUS_EXPLORE_RULES.persona.includes('fulfills their requirements'));
  assert.ok(THALAMUS_EXPLORE_RULES.persona.includes('polite'));
  assert.ok(THALAMUS_EXPLORE_RULES.language.includes('polite'));
  assert.ok(THALAMUS_EXPLORE_RULES.style.includes('polite'));
  assert.ok(THALAMUS_SETUP_RULES.persona.includes('polite'));
  assert.ok(THALAMUS_EXPLORE_RULES.continuity.includes('requirementsSaved'));
  assert.ok(THALAMUS_EXPLORE_RULES.continuity.includes('one or two high-impact clarifying questions'));
  assert.ok(THALAMUS_EXPLORE_RULES.continuity.includes('never re-suggest a previously rejected listing'));
  assert.ok(THALAMUS_EXPLORE_RULES.continuity.includes('personal Nhiko saved list'));
  assert.ok(THALAMUS_EXPLORE_RULES.language.includes('inclusive plural verbs'));
  assert.ok(THALAMUS_REACTION_DIRECTIVES.visual_event.includes('already discarded'));
  assert.ok(THALAMUS_EXPLORE_RULES.limits.includes('vocative addressing the assistant'));
  assert.ok(
    THALAMUS_EXPLORE_RULES.limits.includes('NEVER set a non-empty brainAim to save or overwrite userName'),
  );
  assert.ok(
    THALAMUS_EXPLORE_RULES.limits.includes(
      'saved preferences, criteria, filters, or profile data were cleared, deleted, or updated while returning brainAim=null',
    ),
  );
  assert.ok(
    THALAMUS_EXPLORE_RULES.limits.includes(
      'any state mutation MUST set brainAim to a concrete non-empty objective',
    ),
  );
  assert.ok(
    PIP_OPEN_GREETING_DIRECTIVE.includes('never verbalizing timestamps or elapsed minutes verbatim'),
  );
  assert.ok(EXPLORE_TURN_DIRECTIVE_WITH_NAV.includes('brainAim=null'));
  assert.ok(EXPLORE_TURN_DIRECTIVE_WITHOUT_NAV.includes('brainAim=null'));
  assert.equal(EXPLORE_TURN_DIRECTIVE_WITH_NAV.includes('brain=true'), false);
  assert.equal(EXPLORE_TURN_DIRECTIVE_WITH_NAV.includes('brain=false'), false);
  assert.equal(EXPLORE_TURN_DIRECTIVE_WITHOUT_NAV.includes('brain=true'), false);
  assert.equal(EXPLORE_TURN_DIRECTIVE_WITHOUT_NAV.includes('brain=false'), false);
  assert.equal(PIP_OPEN_GREETING_DIRECTIVE.includes('slightly formal'), false);
  assert.equal(PIP_OPEN_GREETING_DIRECTIVE.includes('MUST explicitly include BOTH'), false);
  assert.equal(PIP_OPEN_GREETING_DIRECTIVE.includes('ask for help at any time'), false);
  assert.ok(PIP_OPEN_GREETING_DIRECTIVE.includes('situational_continuity'));
  assert.ok(PIP_OPEN_GREETING_DIRECTIVE.includes('personal_connection'));
  assert.ok(PIP_OPEN_GREETING_DIRECTIVE.includes('userName is absent in <context>'));
  assert.ok(PIP_OPEN_GREETING_DIRECTIVE.includes('state_grounding'));
  assert.ok(PIP_OPEN_GREETING_DIRECTIVE.includes('organic_initiative'));
  assert.ok(PIP_OPEN_GREETING_DIRECTIVE.includes('genuine open questions'));
  assert.equal(PIP_OPEN_GREETING_DIRECTIVE.includes('prefer to be called'), false);
  assert.ok(PIP_OPEN_GREETING_DIRECTIVE.includes('progressive_disclosure'));
  assert.ok(PIP_OPEN_GREETING_DIRECTIVE.includes('1 to 2'));
  assert.ok(PIP_OPEN_GREETING_DIRECTIVE.includes('never using abrupt imperatives'));
  assert.ok(PIP_OPEN_GREETING_DIRECTIVE.includes('without assuming an unseen web page is on screen'));
  assert.equal(PIP_OPEN_GREETING_DIRECTIVE.includes('briefly ask for their name'), false);
  assert.equal(PIP_OPEN_GREETING_DIRECTIVE.includes('briefly asking for their name'), false);
  assert.ok(THALAMUS_EXPLORE_RULES.language.includes('natural userName sparsity'));
  assert.ok(THALAMUS_EXPLORE_RULES.language.includes('never in consecutive turns'));
  assert.ok(
    THALAMUS_EXPLORE_RULES.language.includes('Never narrate internal bookkeeping or screen perception'),
  );
  assert.ok(
    THALAMUS_EXPLORE_RULES.language.includes(
      'Never narrate browser mechanics, scrolling gestures, clicking controls',
    ),
  );
  assert.ok(THALAMUS_SETUP_RULES.language.includes('strict first-person singular'));
  assert.ok(THALAMUS_SETUP_RULES.language.includes('complete natural spoken sentences'));
  assert.ok(THALAMUS_REACTION_DIRECTIVES.visual_event.includes('requirementsSaved'));
  assert.ok(THALAMUS_REACTION_DIRECTIVES.visual_event.includes('highlighting what fits and what clashes'));
  assert.ok(THALAMUS_REACTION_DIRECTIVES.visual_event.includes('internal trigger tag'));
  assert.ok(THALAMUS_REACTION_DIRECTIVES.visual_event.includes('loading page'));
  assert.ok(THALAMUS_REACTION_DIRECTIVES.visual_event.includes('VisualContext'));

  const inlineExamplePattern = /\b(?:such as|e\.g\.|for example|i\.e\.)\b/i;
  const quotedSamplePhrasePattern = /["'][^"'\n]+\s+[^"'\n]+["']/;
  const overlyCasualPattern = /\b(?:colloquial|casually|casual\s+voice|casual\s+everyday|friend)\b/i;
  assert.ok(THALAMUS_EXPLORE_RULES.language.includes('vague trailing fillers'));
  assert.ok(THALAMUS_EXPLORE_RULES.language.includes('repetitive sentence-final confirmation tags'));
  assert.ok(THALAMUS_SETUP_RULES.language.includes('vague trailing fillers'));
  assert.ok(THALAMUS_SETUP_RULES.language.includes('repetitive sentence-final confirmation tags'));
  assert.ok(
    THALAMUS_EXPLORE_RULES.style.includes(
      'never padding endings with vague conversational trailing fillers or habitual tag questions',
    ),
  );
  const allPromptStrings = [
    BARGE_IN_INTERRUPTION_DIRECTIVE,
    PIP_OPEN_GREETING_DIRECTIVE,
    EXPLORE_TURN_DIRECTIVE_WITH_NAV,
    EXPLORE_TURN_DIRECTIVE_WITHOUT_NAV,
    ACTION_WAITING_DIRECTIVE,
    ACTION_PROGRESS_DIRECTIVE,
    THALAMUS_CONFIRMATION_REQUIRED_DIRECTIVE,
    THALAMUS_CONFIRMATION_BLOCKED_DIRECTIVE,
    THALAMUS_CONFIRMATION_RESOLVED_DIRECTIVE,
    THALAMUS_REACTION_GROUND_RULE,
    ...Object.values(THALAMUS_EXPLORE_RULES),
    ...Object.values(THALAMUS_SETUP_RULES),
    ...Object.values(THALAMUS_REACTION_DIRECTIVES),
  ];
  for (const promptText of allPromptStrings) {
    assert.equal(inlineExamplePattern.test(promptText), false);
    assert.equal(quotedSamplePhrasePattern.test(promptText), false);
    assert.equal(promptText.includes('brain=true'), false);
    assert.equal(promptText.includes('brain=false'), false);
    assert.equal(overlyCasualPattern.test(promptText), false);
  }
  assert.equal(
    overlyCasualPattern.test(thalamusSetupResponseSchema.shape.speech.description ?? ''),
    false,
  );
  assert.equal(
    overlyCasualPattern.test(thalamusTurnResponseSchema.shape.speech.description ?? ''),
    false,
  );
});

test('THALAMUS_EXPLORE_RULES.limits and THALAMUS_REACTION_DIRECTIVES enforce explicit MUST user confirmation before entering search engine results', () => {
  assert.ok(THALAMUS_EXPLORE_RULES.limits.includes('default search engine results'));
  assert.ok(THALAMUS_EXPLORE_RULES.limits.includes('MUST always require explicit user confirmation first'));
  assert.ok(THALAMUS_EXPLORE_RULES.limits.includes('scope brainAim strictly to searching in the default search engine'));
  assert.ok(THALAMUS_EXPLORE_RULES.limits.includes('without commanding autonomous entry into a result'));
  assert.ok(THALAMUS_EXPLORE_RULES.limits.includes('returning brainAim=null'));
  assert.ok(
    THALAMUS_EXPLORE_RULES.limits.includes(
      'ONLY set brainAim to a concrete objective to enter or open a page once the user explicitly chooses or confirms it',
    ),
  );

  assert.ok(THALAMUS_REACTION_DIRECTIVES.visual_event.includes('[VISUAL_EVENT_CONTEXT] shows search engine results'));
  assert.ok(
    THALAMUS_REACTION_DIRECTIVES.visual_event.includes(
      'MUST explicitly ask the user which page or site they want to enter before opening any result',
    ),
  );
  assert.equal(THALAMUS_REACTION_DIRECTIVES.visual_event.includes('1 to 2'), false);
});

test('OffscreenThalamusUca emits abstract action-waiting anti-silence speech only when idle listening, and handles action-pending non-blockingly via Assistant', async () => {
  const { uca: p, getBody } = createTestThalamus({
    isExploring: true,
    isPipClosed: false,
    isMuted: false,
    listenLanguage: 'es',
    status: 'listening',
    isUserSpeaking: false,
    interrupted: false,
    activeTaskAim: {
      description: 'Abrir el primer piso del listado',
      updatedAt: Date.now(),
    },
  });

  const handleActionWaiting = (
    p as unknown as { handleActionWaiting: (s: { value: unknown }) => void }
  ).handleActionWaiting.bind(p);
  const handleActionPending = (
    p as unknown as { handleActionPending: (s: { value: unknown }) => void }
  ).handleActionPending.bind(p);

  // 1) action-waiting while listening -> generates abstract [WAITING_ACTION_CONTEXT] prompt and preserves activeTaskAim
  handleActionWaiting({
    value: {
      turnId: 't_wait',
      actionHash: 'ah_wait_1',
      aim: 'Abrir el primer piso del listado',
      windowIndex: 2,
      tabId: 12,
      timestamp: Date.now(),
    },
  });
  const firstPrompt = getBody().pendingThinkPromptPayload?.prompt ?? '';
  assert.ok(firstPrompt.includes('[WAITING_ACTION_CONTEXT]'));
  assert.ok(firstPrompt.includes('Abrir el primer piso del listado'));
  assert.equal(getBody().status, 'thinking');
  assert.equal(getBody().pendingThinkPromptPayload?.emitFields, false);
  assert.equal(getBody().activeTaskAim?.description, 'Abrir el primer piso del listado');

  // 2) action-waiting while speaking/thinking -> suppressed cleanly without overriding active speech
  handleActionWaiting({
    value: {
      turnId: 't_wait_2',
      actionHash: 'ah_wait_2',
      aim: 'Otra acción',
      windowIndex: 2,
      timestamp: Date.now(),
    },
  });
  assert.equal(getBody().pendingThinkPromptPayload?.prompt, firstPrompt);

  // 3) Return to listening, emit action-pending -> emits [PENDING_ACTION_CONTEXT] prompt and frees activeTaskAim
  p.updateDisposition({ status: 'listening', isUserSpeaking: false, interrupted: false });
  handleActionPending({
    value: {
      turnId: 't_wait',
      actionHash: 'ah_wait_1',
      aim: 'Abrir el primer piso del listado',
      tabId: 12,
      reason: 'window_elapsed',
      timestamp: Date.now(),
    },
  });
  const pendingPrompt = getBody().pendingThinkPromptPayload?.prompt ?? '';
  assert.ok(pendingPrompt.includes('[PENDING_ACTION_CONTEXT]'));
  assert.ok(pendingPrompt.includes('Abrir el primer piso del listado'));
  assert.equal(getBody().activeTaskAim, null);
  assert.ok(THALAMUS_REACTION_DIRECTIVES.action_pending.includes('[PENDING_ACTION_CONTEXT]'));

  // 4) Assistant routes brain.action-waiting and brain.action-pending -> Thalamus
  const assistant = new OffscreenAssistantUca();
  const bus = new EventTarget();
  const forwardedWaiting: unknown[] = [];
  const forwardedPending: unknown[] = [];
  listenBusSignal(bus, ThalamusSignalType.ACTION_WAITING, (v) =>
    forwardedWaiting.push(v),
  );
  listenBusSignal(bus, ThalamusSignalType.ACTION_PENDING, (v) =>
    forwardedPending.push(v),
  );
  assistant.innervate(bus);
  emitBusSignal(
    bus,
    AssistantSignalType.PREPARE,
    { language: 'es', isExploring: true },
    'test',
  );
  emitBusSignal(
    bus,
    BrainSignalType.ACTION_WAITING,
    {
      turnId: 't_a_1',
      actionHash: 'ah_a_1',
      aim: 'Buscar pisos en Retiro',
      windowIndex: 2,
      timestamp: Date.now(),
    },
    'offscreen-assistant:offscreen-brain',
  );
  emitBusSignal(
    bus,
    BrainSignalType.ACTION_PENDING,
    {
      turnId: 't_a_1',
      actionHash: 'ah_a_1',
      aim: 'Buscar pisos en Retiro',
      reason: 'window_elapsed',
      timestamp: Date.now(),
    },
    'offscreen-assistant:offscreen-brain',
  );
  assert.equal(forwardedWaiting.length, 1);
  assert.equal(forwardedPending.length, 1);
  assistant.denervate();
});

test('OffscreenThalamusUca narrates thalamus.action-progress only when idle listening and outside ACTION_PROGRESS_COOLDOWN_MS', async () => {
  const { uca: p, getBody } = createTestThalamus({
    isExploring: true,
    isPipClosed: false,
    isMuted: false,
    listenLanguage: 'es',
    status: 'listening',
    isUserSpeaking: false,
    interrupted: false,
    lastActionProgressAt: 0,
    activeTaskAim: {
      description: 'Aplicar filtro de dos habitaciones y leer resultados',
      updatedAt: Date.now(),
    },
  });

  const handleActionProgress = (
    p as unknown as { handleActionProgress: (s: { value: unknown }) => void }
  ).handleActionProgress.bind(p);

  // 1) Idle listening outside cooldown -> emits [ACTION_PROGRESS_CONTEXT] prompt with emitFields: false and preserves activeTaskAim
  const ts1 = Date.now();
  handleActionProgress({
    value: {
      turnId: 't_prog_1',
      rootActionHash: 'ah_prog_root',
      actionHash: 'ah_prog_root:try_1',
      aim: 'Aplicar filtro de dos habitaciones y leer resultados',
      stepAim: 'Abrir desplegable de habitaciones',
      observedSummary: 'Se abrió el menú de filtros con opciones de 1, 2 y 3 habitaciones.',
      nextStepAim: 'Seleccionar 2 habitaciones',
      attempt: 1,
      maxAttempts: 6,
      timestamp: ts1,
    },
  });

  const firstPrompt = getBody().pendingThinkPromptPayload?.prompt ?? '';
  assert.ok(firstPrompt.includes('[ACTION_PROGRESS_CONTEXT]'));
  assert.ok(firstPrompt.includes('Goal: Aplicar filtro de dos habitaciones y leer resultados'));
  assert.ok(firstPrompt.includes('Step: Abrir desplegable de habitaciones'));
  assert.ok(
    firstPrompt.includes(
      'Observed: Se abrió el menú de filtros con opciones de 1, 2 y 3 habitaciones.',
    ),
  );
  assert.ok(firstPrompt.includes('NextStep: Seleccionar 2 habitaciones'));
  assert.ok(firstPrompt.includes('Attempt: 1/6'));
  assert.ok(firstPrompt.includes(ACTION_PROGRESS_DIRECTIVE));
  assert.equal(getBody().status, 'thinking');
  assert.equal(getBody().activeEmitFields, false);
  assert.equal(getBody().pendingThinkPromptPayload?.emitFields, false);
  assert.equal(getBody().pendingThinkPromptPayload?.timestamp, ts1);
  assert.equal(
    getBody().activeTaskAim?.description,
    'Aplicar filtro de dos habitaciones y leer resultados',
  );
  assert.ok((getBody().lastActionProgressAt ?? 0) > 0);
  const recordedAt = getBody().lastActionProgressAt ?? 0;

  // 2) Silently drops when thinking or speaking
  handleActionProgress({
    value: {
      turnId: 't_prog_2',
      rootActionHash: 'ah_prog_root',
      actionHash: 'ah_prog_root:try_2',
      aim: 'Aplicar filtro de dos habitaciones y leer resultados',
      observedSummary: 'Ignorado mientras piensa',
      attempt: 2,
      maxAttempts: 6,
      timestamp: Date.now(),
    },
  });
  assert.equal(getBody().pendingThinkPromptPayload?.prompt, firstPrompt);
  assert.equal((getBody().pendingBrainQueue ?? []).length, 0);

  p.updateDisposition({ status: 'speaking', isUserSpeaking: false, interrupted: false });
  handleActionProgress({
    value: {
      turnId: 't_prog_3',
      rootActionHash: 'ah_prog_root',
      actionHash: 'ah_prog_root:try_2',
      aim: 'Aplicar filtro de dos habitaciones y leer resultados',
      observedSummary: 'Ignorado mientras habla',
      attempt: 2,
      maxAttempts: 6,
      timestamp: Date.now(),
    },
  });
  assert.equal(getBody().pendingThinkPromptPayload?.prompt, firstPrompt);
  assert.equal((getBody().pendingBrainQueue ?? []).length, 0);

  // 3) Silently drops when user is speaking even outside cooldown
  p.updateDisposition({
    status: 'listening',
    isUserSpeaking: true,
    interrupted: false,
    lastActionProgressAt: Date.now() - ACTION_PROGRESS_COOLDOWN_MS - 1000,
  });
  handleActionProgress({
    value: {
      turnId: 't_prog_4',
      rootActionHash: 'ah_prog_root',
      actionHash: 'ah_prog_root:try_2',
      aim: 'Aplicar filtro de dos habitaciones y leer resultados',
      observedSummary: 'Ignorado mientras habla el usuario',
      attempt: 2,
      maxAttempts: 6,
      timestamp: Date.now(),
    },
  });
  assert.equal(getBody().pendingThinkPromptPayload?.prompt, firstPrompt);
  assert.equal((getBody().pendingBrainQueue ?? []).length, 0);

  // 4) Silently drops when idle listening within ACTION_PROGRESS_COOLDOWN_MS
  p.updateDisposition({
    status: 'listening',
    isUserSpeaking: false,
    interrupted: false,
    lastActionProgressAt: recordedAt,
  });
  handleActionProgress({
    value: {
      turnId: 't_prog_5',
      rootActionHash: 'ah_prog_root',
      actionHash: 'ah_prog_root:try_2',
      aim: 'Aplicar filtro de dos habitaciones y leer resultados',
      observedSummary: 'Ignorado dentro de cooldown',
      attempt: 2,
      maxAttempts: 6,
      timestamp: Date.now(),
    },
  });
  assert.equal(getBody().pendingThinkPromptPayload?.prompt, firstPrompt);
  assert.equal((getBody().pendingBrainQueue ?? []).length, 0);

  // 5) Silently drops when assistant spoke within ACTION_PROGRESS_RECENT_SPEECH_SUPPRESS_MS even outside cooldown
  assert.equal(ACTION_PROGRESS_COOLDOWN_MS, 8000);
  assert.equal(ACTION_PROGRESS_RECENT_SPEECH_SUPPRESS_MS, 6500);
  p.updateDisposition({
    status: 'listening',
    isUserSpeaking: false,
    interrupted: false,
    lastActionProgressAt: Date.now() - ACTION_PROGRESS_COOLDOWN_MS - 50,
    lastAssistantSpeechAt: Date.now() - 1000,
  });
  handleActionProgress({
    value: {
      turnId: 't_prog_5b',
      rootActionHash: 'ah_prog_root',
      actionHash: 'ah_prog_root:try_2b',
      aim: 'Aplicar filtro de dos habitaciones y leer resultados',
      observedSummary: 'Ignorado tras habla reciente del asistente',
      attempt: 2,
      maxAttempts: 6,
      timestamp: Date.now(),
    },
  });
  assert.equal(getBody().pendingThinkPromptPayload?.prompt, firstPrompt);
  assert.equal((getBody().pendingBrainQueue ?? []).length, 0);

  // 6) Emits again once both cooldown and recent-speech suppression have elapsed
  p.updateDisposition({
    status: 'listening',
    isUserSpeaking: false,
    interrupted: false,
    lastActionProgressAt: Date.now() - ACTION_PROGRESS_COOLDOWN_MS - 50,
    lastAssistantSpeechAt: Date.now() - ACTION_PROGRESS_RECENT_SPEECH_SUPPRESS_MS - 50,
  });
  const ts2 = Date.now();
  handleActionProgress({
    value: {
      turnId: 't_prog_6',
      rootActionHash: 'ah_prog_root',
      actionHash: 'ah_prog_root:try_3',
      aim: 'Aplicar filtro de dos habitaciones y leer resultados',
      observedSummary: 'Listado actualizado con 14 pisos.',
      attempt: 3,
      maxAttempts: 6,
      timestamp: ts2,
    },
  });
  const secondPrompt = getBody().pendingThinkPromptPayload?.prompt ?? '';
  assert.ok(secondPrompt.includes('Observed: Listado actualizado con 14 pisos.'));
  assert.ok(secondPrompt.includes('Attempt: 3/6'));
  assert.ok(!secondPrompt.includes('Step:'));
  assert.ok(!secondPrompt.includes('NextStep:'));
  assert.equal(getBody().pendingThinkPromptPayload?.emitFields, false);
  assert.equal(
    getBody().activeTaskAim?.description,
    'Aplicar filtro de dos habitaciones y leer resultados',
  );

  // 7) Silently drops when activePendingConfirmation is set even while idle listening outside cooldown
  p.updateDisposition({
    status: 'listening',
    isUserSpeaking: false,
    interrupted: false,
    lastActionProgressAt: Date.now() - ACTION_PROGRESS_COOLDOWN_MS - 50,
    lastAssistantSpeechAt: Date.now() - ACTION_PROGRESS_RECENT_SPEECH_SUPPRESS_MS - 50,
    activePendingConfirmation: {
      taskId: 'task_conf_prog',
      confirmationId: 'conf_prog_1',
      title: 'Confirmar',
      summary: 'Confirmar filtro',
      voiceCommand: 'Confirmo',
      expiresAt: Date.now() + 30_000,
      timestamp: Date.now(),
    },
  });
  handleActionProgress({
    value: {
      turnId: 't_prog_7',
      rootActionHash: 'ah_prog_root',
      actionHash: 'ah_prog_root:try_4',
      aim: 'Aplicar filtro de dos habitaciones y leer resultados',
      observedSummary: 'Ignorado mientras hay confirmación pendiente',
      attempt: 4,
      maxAttempts: 6,
      timestamp: Date.now(),
    },
  });
  assert.equal(getBody().pendingThinkPromptPayload?.prompt, secondPrompt);
});

test('OffscreenAssistantUca synchronous thalamus burst (aim-updated + brain-turn + pip-mode) emits pip.compact-prompt, preserves taskAim, recalls Hippocampus, and emits brain.turn', () => {
  const g = globalThis as unknown as { chrome?: unknown };
  const hadChrome = 'chrome' in g;
  const previousChrome = g.chrome;
  if (!hadChrome || !g.chrome) {
    g.chrome = {
      storage: {
        local: {
          get: async () => ({}),
          set: async () => {},
          onChanged: { addListener: () => {}, removeListener: () => {} },
        },
        session: {
          get: async () => ({}),
          set: async () => {},
          onChanged: { addListener: () => {}, removeListener: () => {} },
        },
        onChanged: { addListener: () => {}, removeListener: () => {} },
      },
      runtime: {
        sendMessage: async () => undefined,
        onMessage: { addListener: () => {}, removeListener: () => {} },
      },
      tabs: { query: async () => [] },
    };
  }

  try {
    const bus = new EventTarget();
    const assistant = new OffscreenAssistantUca();
    const commSets: Array<{ event?: string; value?: unknown }> = [];
    const recallPayloads: Array<{ requestId?: string; query?: string }> = [];
    const brainTurnPayloads: Array<Record<string, unknown>> = [];
    let brainMemorySyncedCount = 0;

    // Intercept hippocampus.recall before innervated OffscreenHippocampusUca runs in Node (no Worker/IndexedDB)
    bus.addEventListener(HippocampusSignalType.RECALL, (event) => {
      const detail = (event as CustomEvent<{ value?: { requestId?: string; query?: string } }>).detail;
      if (detail?.value) {
        recallPayloads.push(detail.value);
      }
      event.stopImmediatePropagation();
    });

    listenBusSignal<{ event?: string; value?: unknown }>(bus, 'communication.set', (value) => {
      commSets.push(value);
    });
    listenBusSignal<Record<string, unknown>>(bus, BrainSignalType.TURN, (value) => {
      brainTurnPayloads.push(value);
    });
    listenBusSignal(bus, BrainSignalType.MEMORY_SYNCED, () => {
      brainMemorySyncedCount += 1;
    });

    type BurstBody = {
      burst?: {
        aim: unknown;
        turn: unknown;
        pipMode: unknown;
      };
    };

    class ThalamusBurstStub extends Capability<BurstBody> {
      static readonly __ID__ = 'thalamus-burst-stub';
      static readonly AIM = 'Emit synchronous Thalamus burst in single dispatchQueue cycle';
      static override disposition: Disposition<BurstBody> = {
        aim: { description: ThalamusBurstStub.AIM, body: {} },
        reactTo: [],
        inputs: [],
        outputs: [
          { signal: ThalamusSignalType.AIM_UPDATED, type: 'aim', description: 'aim' },
          { signal: ThalamusSignalType.BRAIN_TURN, type: 'turn', description: 'turn' },
          { signal: ThalamusSignalType.PIP_MODE, type: 'pip', description: 'pip' },
        ],
      };

      public fireBurst(burst: NonNullable<BurstBody['burst']>): void {
        this.updateDisposition({ burst });
      }

      @onDispositionPresent<NonNullable<BurstBody['burst']>>('burst')
      private onBurstAim(burst: NonNullable<BurstBody['burst']>): void {
        this.pulse(ThalamusSignalType.AIM_UPDATED, burst.aim);
      }

      @onDispositionPresent<NonNullable<BurstBody['burst']>>('burst')
      private onBurstTurn(burst: NonNullable<BurstBody['burst']>): void {
        this.pulse(ThalamusSignalType.BRAIN_TURN, burst.turn);
      }

      @onDispositionPresent<NonNullable<BurstBody['burst']>>('burst')
      private onBurstPip(burst: NonNullable<BurstBody['burst']>): void {
        this.pulse(ThalamusSignalType.PIP_MODE, burst.pipMode);
      }
    }

    const burstStub = new ThalamusBurstStub('offscreen-assistant:offscreen-thalamus');
    assistant.innervate(bus);
    burstStub.innervate(bus);

    emitBusSignal(
      bus,
      'communication.changed',
      {
        event: 'assistant.pip-opened',
        key: 'signal::assistant.pip-opened',
        value: { language: 'es', timestamp: 1 },
        timestamp: 1,
      },
      'offscreen-assistant:communication',
    );
    emitBusSignal(
      bus,
      HippocampusSignalType.READY,
      { embeddingsReady: true },
      'offscreen-assistant:offscreen-hippocampus',
    );

    const expectedAim = {
      description: 'Ampliar ventana y buscar pisos en Madrid',
      updatedAt: 100,
    };
    const expectedLimits = { maxAttempts: 10, ttlMs: 60_000 };

    burstStub.fireBurst({
      aim: { aim: { ...expectedAim, limits: expectedLimits }, timestamp: 100 },
      turn: {
        turnId: 'turn_burst_pip_1',
        language: 'es',
        userMessage: 'Hazlo más grande y busca pisos en Madrid',
        aim: expectedAim,
        limits: expectedLimits,
        timestamp: 101,
      },
      pipMode: { mode: 'expand', timestamp: 102 },
    });

    const compactPrompts = commSets.filter((item) => item.event === 'pip.compact-prompt');
    assert.equal(compactPrompts.length, 1);
    assert.deepEqual(compactPrompts[0]?.value, {
      mode: 'expand',
      reason: 'voice',
      timestamp: 102,
    });
    assert.equal(recallPayloads.length, 1);
    assert.equal(recallPayloads[0]?.requestId, 'turn_burst_pip_1');
    assert.equal(brainTurnPayloads.length, 0);

    emitBusSignal(
      bus,
      HippocampusSignalType.RECALLED,
      {
        purpose: 'turn',
        requestId: 'turn_burst_pip_1',
        tier1: [],
        tier2: [{ id: 'mem_1', text: 'Preferencia por pisos luminosos', score: 0.9 }],
        tier3: [],
        tier2Formatted: 'Preferencia por pisos luminosos',
        tier3Formatted: '',
        query: 'Hazlo más grande y busca pisos en Madrid',
        timestamp: 103,
      },
      'offscreen-assistant:offscreen-hippocampus',
    );

    assert.equal(brainTurnPayloads.length, 1);
    assert.equal(brainTurnPayloads[0]?.turnId, 'turn_burst_pip_1');
    assert.equal(brainMemorySyncedCount, 0);

    const body = (
      assistant as unknown as {
        body?: {
          taskAim?: { description?: string } | null;
          taskLimits?: { maxAttempts?: number; ttlMs?: number } | null;
        };
      }
    ).body;
    assert.equal(body?.taskAim?.description, expectedAim.description);
    assert.equal(body?.taskLimits?.maxAttempts, 10);

    burstStub.denervate();
    assistant.denervate();
  } finally {
    if (!hadChrome) {
      delete g.chrome;
    } else {
      g.chrome = previousChrome;
    }
  }
});

test('handleUserSpeechStart aborts in-flight action-waiting/action-progress narration and speech-turn pipe drops racing ambient streams while user is speaking', async () => {
  const bus = new EventTarget();
  const uca = new OffscreenThalamusUca();
  const llmCancelCalls: Array<Record<string, unknown>> = [];
  const speechStreams: Array<{ stream?: ReadableStream<string> }> = [];

  listenBusSignal<Record<string, unknown>>(bus, LlmSignalType.CANCEL, (value) => {
    llmCancelCalls.push(value);
  });
  listenBusSignal<{ stream?: ReadableStream<string> }>(
    bus,
    ThalamusSignalType.SPEECH_STREAM,
    (value) => {
      speechStreams.push(value);
    },
  );

  uca.innervate(bus);

  (uca as unknown as { updateDisposition: (p: Partial<ThalamusBody>) => void }).updateDisposition({
    isExploring: true,
    isPipClosed: false,
    isMuted: false,
    listenLanguage: 'es',
    status: 'listening',
    isUserSpeaking: false,
    interrupted: false,
    lastActionProgressAt: 0,
  });

  emitBusSignal(
    bus,
    ThalamusSignalType.ACTION_WAITING,
    {
      turnId: 't_amb_wait',
      actionHash: 'ah_amb_wait',
      aim: 'Buscar pisos en Retiro',
      windowIndex: 2,
      timestamp: 100,
    },
    'offscreen-assistant',
  );
  let body = (uca as unknown as { body?: ThalamusBody }).body;
  assert.equal(body?.isAmbientNarrationInFlight, true);
  assert.equal(body?.status, 'thinking');

  emitBusSignal(bus, ThalamusSignalType.USER_SPEECH_START, { timestamp: 110 }, 'offscreen-assistant');
  body = (uca as unknown as { body?: ThalamusBody }).body;
  assert.equal(body?.isUserSpeaking, true);
  assert.equal(body?.isAmbientNarrationInFlight, false);
  assert.equal(body?.status, 'listening');
  assert.equal(llmCancelCalls.length, 1);
  assert.equal(llmCancelCalls[0]?.reason, 'user-speech-started');

  emitBusSignal(
    bus,
    ThalamusSignalType.USER_SPEECH_END,
    { timestamp: 120 },
    'offscreen-assistant',
  );
  emitBusSignal(
    bus,
    ThalamusSignalType.ACTION_PROGRESS,
    {
      turnId: 't_amb_prog',
      rootActionHash: 'ah_amb_prog',
      actionHash: 'ah_amb_prog:try_1',
      aim: 'Filtrar por 2 habitaciones',
      observedSummary: 'Se abrió el filtro de habitaciones.',
      attempt: 1,
      maxAttempts: 6,
      timestamp: 5000,
    },
    'offscreen-assistant',
  );
  body = (uca as unknown as { body?: ThalamusBody }).body;
  assert.equal(body?.isAmbientNarrationInFlight, true);
  assert.equal(body?.status, 'thinking');

  emitBusSignal(bus, ThalamusSignalType.USER_SPEECH_START, { timestamp: 5010 }, 'offscreen-assistant');
  assert.equal(llmCancelCalls.length, 2);
  assert.equal(llmCancelCalls[1]?.reason, 'user-speech-started');

  // Racing ambient stream arriving immediately after USER_SPEECH_START (real post-abort listening state)
  emitBusSignal(bus, LlmSignalType.STREAMED, {
    stream: new ReadableStream<string>({
      start(c) {
        c.enqueue('Estoy mirando el filtro.');
        c.close();
      },
    }),
  });
  assert.equal(speechStreams.length, 1);
  const reader = speechStreams[0].stream!.getReader();
  const chunks: string[] = [];
  let next = await reader.read();
  while (!next.done) {
    chunks.push(next.value);
    next = await reader.read();
  }
  assert.equal(chunks.length, 0);
  const dialogs = (
    uca as unknown as { getSessionDialogs: () => Array<{ role?: string; text?: string }> }
  ).getSessionDialogs();
  assert.equal(
    dialogs.some((turn) => (turn.text ?? '').includes('Estoy mirando el filtro.')),
    false,
  );

  uca.denervate();
});

test('brain.completed with goalStatus=blocked and brain.failed clear matching activeTaskAim without wiping newer aims', () => {
  // 1) goalStatus: 'blocked' clears matching activeTaskAim
  const { uca: blockedUca, getBody: getBlockedBody } = createTestThalamus({
    status: 'listening',
    isExploring: true,
    brainPendingCount: 1,
    activeTaskAim: { description: 'Aplicar filtro de terraza', updatedAt: 100 },
  });
  (
    blockedUca as unknown as { handleBrainCompleted: (sig: { value: unknown }) => void }
  ).handleBrainCompleted({
    value: {
      purpose: BRAIN_VISUAL_EVENT_PURPOSE,
      tool: 'interaction-page',
      args: {},
      result: {
        origin: 'assisted',
        goal: 'Aplicar filtro de terraza',
        goalStatus: 'blocked',
        url: 'https://listings.example/madrid',
      },
      summary: 'No existe filtro de terraza en esta página.',
      isReadAnalysis: true,
      timestamp: 200,
    },
  });
  assert.equal(getBlockedBody().activeTaskAim, null);
  assert.equal(getBlockedBody().brainPendingCount, 0);

  // 2) Mismatched older result.goal does NOT wipe a newer activeTaskAim
  const { uca: mismatchUca, getBody: getMismatchBody } = createTestThalamus({
    status: 'listening',
    isExploring: true,
    brainPendingCount: 2,
    activeTaskAim: { description: 'Ordenar por precio más bajo', updatedAt: 300 },
  });
  (
    mismatchUca as unknown as { handleBrainCompleted: (sig: { value: unknown }) => void }
  ).handleBrainCompleted({
    value: {
      purpose: BRAIN_VISUAL_EVENT_PURPOSE,
      tool: 'interaction-page',
      args: {},
      result: {
        origin: 'assisted',
        goal: 'Aplicar filtro de terraza',
        goalStatus: 'achieved',
        url: 'https://listings.example/madrid',
      },
      summary: 'Resultado antiguo resuelto.',
      isReadAnalysis: true,
      timestamp: 350,
    },
  });
  assert.equal(getMismatchBody().activeTaskAim?.description, 'Ordenar por precio más bajo');

  // 3) brain.failed clears matching activeTaskAim (and empty failed.aim), while preserving mismatched newer aim
  const { uca: failedMatchUca, getBody: getFailedMatchBody } = createTestThalamus({
    status: 'listening',
    isExploring: true,
    brainPendingCount: 1,
    activeTaskAim: { description: 'Abrir primer anuncio', updatedAt: 400 },
  });
  (failedMatchUca as unknown as { handleBrainFailed: (sig: { value: unknown }) => void }).handleBrainFailed({
    value: {
      purpose: BRAIN_EVALUATE_TURN_PURPOSE,
      operation: 'visual-validation',
      message: 'No se pudo validar el clic.',
      aim: 'Abrir primer anuncio',
      timestamp: 410,
    },
  });
  assert.equal(getFailedMatchBody().activeTaskAim, null);
  assert.equal(getFailedMatchBody().brainPendingCount, 0);

  const { uca: failedMismatchUca, getBody: getFailedMismatchBody } = createTestThalamus({
    status: 'listening',
    isExploring: true,
    brainPendingCount: 1,
    activeTaskAim: { description: 'Nuevo objetivo vigente', updatedAt: 500 },
  });
  (
    failedMismatchUca as unknown as { handleBrainFailed: (sig: { value: unknown }) => void }
  ).handleBrainFailed({
    value: {
      purpose: BRAIN_EVALUATE_TURN_PURPOSE,
      operation: 'visual-validation',
      message: 'Fallo de objetivo anterior.',
      aim: 'Objetivo antiguo expirado',
      timestamp: 510,
    },
  });
  assert.equal(getFailedMismatchBody().activeTaskAim?.description, 'Nuevo objetivo vigente');
});

test('assisted BRAIN_VISUAL_EVENT_PURPOSE decrements brainPendingCount and keeps hasNavigated=false when result.url is empty', () => {
  const { uca, getBody } = createTestThalamus({
    status: 'listening',
    isExploring: true,
    hasNavigated: false,
    brainPendingCount: 1,
    activeTaskAim: { description: 'Guardar preferencia de tres habitaciones', updatedAt: 100 },
  });
  (uca as unknown as { handleBrainCompleted: (sig: { value: unknown }) => void }).handleBrainCompleted({
    value: {
      purpose: BRAIN_VISUAL_EVENT_PURPOSE,
      tool: 'save_user_data',
      args: {},
      result: {
        origin: 'assisted',
        goal: 'Guardar preferencia de tres habitaciones',
        goalStatus: 'achieved',
        url: '',
      },
      summary: 'Preferencia de tres habitaciones guardada.',
      isReadAnalysis: true,
      timestamp: 200,
    },
  });
  assert.equal(getBody().brainPendingCount, 0);
  assert.equal(getBody().hasNavigated, false);
  assert.equal(getBody().activeTaskAim, null);
  assert.equal(getBody().status, 'thinking');

  // Passive user visual event still leaves brainPendingCount untouched and sets hasNavigated when http(s) url is present
  const { uca: passiveUca, getBody: getPassiveBody } = createTestThalamus({
    status: 'listening',
    isExploring: true,
    hasNavigated: false,
    brainPendingCount: 1,
  });
  (
    passiveUca as unknown as { handleBrainCompleted: (sig: { value: unknown }) => void }
  ).handleBrainCompleted({
    value: {
      purpose: BRAIN_VISUAL_EVENT_PURPOSE,
      tool: 'interaction-page',
      args: {},
      result: {
        origin: 'user',
        title: 'Idealista Chamberí',
        url: 'https://listings.example/chamberi',
      },
      summary: 'Listado visible en Chamberí.',
      isReadAnalysis: true,
      timestamp: 300,
    },
  });
  assert.equal(getPassiveBody().brainPendingCount, 1);
  assert.equal(getPassiveBody().hasNavigated, true);
  assert.equal(getPassiveBody().activePageTitle, 'Idealista Chamberí');
});

test('handleLlmStatus deduplicates identical thalamus.available signatures across turns and resets on explicit check-suitability', () => {
  const bus = new EventTarget();
  const uca = new OffscreenThalamusUca();
  const availablePayloads: Array<{
    status?: string;
    available?: boolean;
    isLocalFeasible?: boolean;
  }> = [];

  listenBusSignal<{ status?: string; available?: boolean; isLocalFeasible?: boolean }>(
    bus,
    ThalamusSignalType.AVAILABLE,
    (val) => {
      availablePayloads.push(val);
    },
  );

  uca.innervate(bus);
  const startupCount = availablePayloads.length;
  assert.ok(startupCount >= 1);

  // First 'ready' status emits once and records lastAvailableSignature
  emitBusSignal(bus, LlmSignalType.STATUS, {
    status: 'ready',
    suitability: { isLocalFeasible: true },
  });
  assert.equal(availablePayloads.length, startupCount + 1);
  assert.equal(availablePayloads[availablePayloads.length - 1]?.status, 'ready');
  const bodyAfterFirstReady = (uca as unknown as { body?: ThalamusBody }).body;
  assert.equal(bodyAfterFirstReady?.lastAvailableSignature, 'ready|true|true');

  // Intervening turn handler calling buildClearedPendingSlotsPatch preserves lastAvailableSignature
  emitBusSignal(
    bus,
    ThalamusSignalType.APPEND,
    { content: 'Contexto de turno', role: 'user' },
    'offscreen-assistant',
  );
  assert.equal(
    (uca as unknown as { body?: ThalamusBody }).body?.lastAvailableSignature,
    'ready|true|true',
  );

  // Repeated identical llm.status('ready', isLocalFeasible: true) is suppressed
  emitBusSignal(bus, LlmSignalType.STATUS, {
    status: 'ready',
    suitability: { isLocalFeasible: true },
  });
  assert.equal(availablePayloads.length, startupCount + 1);

  // Changed isLocalFeasible signature emits
  emitBusSignal(bus, LlmSignalType.STATUS, {
    status: 'ready',
    suitability: { isLocalFeasible: false },
  });
  assert.equal(availablePayloads.length, startupCount + 2);
  assert.equal(
    (uca as unknown as { body?: ThalamusBody }).body?.lastAvailableSignature,
    'ready|true|false',
  );

  // Explicit check-suitability resets lastAvailableSignature so the same status re-emits
  const countBeforeProbe = availablePayloads.length;
  emitBusSignal(
    bus,
    ThalamusSignalType.CHECK_SUITABILITY,
    { language: 'es' },
    'offscreen-assistant',
  );
  assert.equal((uca as unknown as { body?: ThalamusBody }).body?.lastAvailableSignature, null);

  // Re-sending identical status after probe re-emits once and deduplicates subsequent duplicates
  emitBusSignal(bus, LlmSignalType.STATUS, {
    status: 'ready',
    suitability: { isLocalFeasible: false },
  });
  assert.equal(availablePayloads.length, countBeforeProbe + 1);
  assert.equal(
    (uca as unknown as { body?: ThalamusBody }).body?.lastAvailableSignature,
    'ready|true|false',
  );
  emitBusSignal(bus, LlmSignalType.STATUS, {
    status: 'ready',
    suitability: { isLocalFeasible: false },
  });
  assert.equal(availablePayloads.length, countBeforeProbe + 1);

  // Explicit configure emits available and deduplicates identical immediate available echo
  const countBeforeConfigure = availablePayloads.length;
  emitBusSignal(
    bus,
    ThalamusSignalType.CONFIGURE,
    { language: 'es' },
    'offscreen-assistant',
  );
  assert.equal(availablePayloads.length, countBeforeConfigure + 1);
  assert.equal(
    (uca as unknown as { body?: ThalamusBody }).body?.lastAvailableSignature,
    'available|true|true',
  );
  emitBusSignal(bus, LlmSignalType.STATUS, {
    status: 'available',
    suitability: { isLocalFeasible: true },
  });
  assert.equal(availablePayloads.length, countBeforeConfigure + 1);

  uca.denervate();
});

test('Workstream 1.1: muted hearing-llm-prompt drops partial/final chunks, keeps user-stream bound across unmute, and handleLlmStreamed drops silently while muted', async () => {
  // 1) Transform drops chunks while inactive without invoking onFinalizeTurn or enqueuing, then resumes cleanly after unmute
  let inactive = true;
  let finalizeCalls = 0;
  const transform = createHearingLlmPromptTransform({
    isExploring: () => true,
    isInactive: () => inactive,
    getResetToken: () => 0,
    formatStateContext: () => '<context>{}</context>',
    buildExploreTurnDirectivePrompt: () => '<directive>test</directive>',
    onFinalizeTurn: () => {
      finalizeCalls += 1;
      return false;
    },
    resolveResponseConstraint: () => ({}),
    resolveContextualSystemInstruction: () => 'sys',
  });

  const writer = transform.writable.getWriter();
  const reader = transform.readable.getReader();
  const received: Array<{ isFinal: boolean; delta: string }> = [];
  const readLoop = (async () => {
    let next = await reader.read();
    while (!next.done) {
      received.push({ isFinal: next.value.isFinal, delta: next.value.delta });
      next = await reader.read();
    }
  })();

  await writer.write({ delta: 'hola mundo', accumulated: 'hola mundo', isFinal: false, timestamp: 1 });
  await writer.write({ delta: 'final', accumulated: 'hola mundo final', isFinal: true, timestamp: 2 });
  assert.equal(finalizeCalls, 0);
  assert.equal(received.length, 0);

  // Unmute on same bound stream -> next turn processes cleanly with zero prior buffer leakage
  inactive = false;
  await writer.write({ delta: 'busca pisos', accumulated: 'busca pisos', isFinal: true, timestamp: 3 });
  await writer.close();
  await readLoop;
  assert.equal(finalizeCalls, 1);
  assert.equal(received.length, 1);
  assert.equal(received[0]?.isFinal, true);
  assert.ok(received[0]?.delta.includes('busca pisos'));
  assert.equal(received[0]?.delta.includes('hola mundo'), false);

  // 2) OffscreenThalamusUca mute guards: handleMuted increments reset token, handleUserSpeechStart & finalizeUserTurn & handleLlmStreamed stay silent
  const bus = new EventTarget();
  const uca = new OffscreenThalamusUca();
  const speechStreams: unknown[] = [];
  const llmStreams: unknown[] = [];
  listenBusSignal(bus, ThalamusSignalType.SPEECH_STREAM, (val) => speechStreams.push(val));
  listenBusSignal(bus, LlmSignalType.STREAM, (val) => llmStreams.push(val));

  uca.innervate(bus);
  (uca as unknown as { updateDisposition: (p: Partial<ThalamusBody>) => void }).updateDisposition({
    isExploring: true,
    isMuted: false,
    isPipClosed: false,
    status: 'listening',
    hearingTurnResetToken: 2,
    pendingBrainQueue: [
      { kind: 'tool_result', content: '[TOOL_EXECUTION_SUCCESS]: ok', timestamp: 10 },
    ],
  });

  emitBusSignal(bus, ThalamusSignalType.MUTED, { timestamp: 20 }, 'offscreen-assistant');
  const bodyAfterMute = (uca as unknown as { body?: ThalamusBody }).body;
  assert.equal(bodyAfterMute?.isMuted, true);
  assert.equal(bodyAfterMute?.status, 'waiting');
  assert.equal(bodyAfterMute?.hearingTurnResetToken, 3);

  // handleUserStream MUST remain bindable while muted (unmute race safety)
  const rawStream = new ReadableStream({ start() {} });
  const llmStreamsBeforeBind = llmStreams.length;
  emitBusSignal(bus, ThalamusSignalType.USER_STREAM, { stream: rawStream }, 'offscreen-assistant');
  assert.equal(llmStreams.length, llmStreamsBeforeBind + 1);

  // handleUserSpeechStart ignored while muted
  emitBusSignal(bus, ThalamusSignalType.USER_SPEECH_START, { timestamp: 21 }, 'offscreen-assistant');
  assert.equal((uca as unknown as { body?: ThalamusBody }).body?.isUserSpeaking, false);

  // finalizeUserTurn while muted returns true (skip) and launches 0 llm.stream
  const llmStreamsBeforeFinalize = llmStreams.length;
  const skipped = (
    uca as unknown as { finalizeUserTurn: (t: string, exploring: boolean) => boolean }
  ).finalizeUserTurn('busca en Bilbao', true);
  assert.equal(skipped, true);
  assert.equal(llmStreams.length, llmStreamsBeforeFinalize);

  // handleLlmStreamed while muted drops silently with 0 speech-stream and keeps status='waiting'
  const dummySpeech = new ReadableStream<string>({ start() {} });
  emitBusSignal(bus, LlmSignalType.STREAMED, { stream: dummySpeech });
  assert.equal(speechStreams.length, 0);
  assert.equal((uca as unknown as { body?: ThalamusBody }).body?.status, 'waiting');

  // handlePipClosed also increments hearingTurnResetToken
  emitBusSignal(bus, ThalamusSignalType.PIP_CLOSED, { language: 'es' }, 'offscreen-assistant');
  assert.equal((uca as unknown as { body?: ThalamusBody }).body?.hearingTurnResetToken, 4);

  uca.denervate();
});

test('Workstream 2: thalamus.confirmation-required announces immediately when idle and queues until handleSpeechFinished when speaking', () => {
  const pendingPayload = {
    taskId: 'task_del_1',
    confirmationId: 'conf_1',
    title: 'Eliminar piso guardado',
    summary: 'Se eliminará el piso de Chamberí de tu lista.',
    voiceCommand: 'Confirmo eliminar piso',
    expiresAt: Date.now() + 30_000,
    timestamp: Date.now(),
  };

  // Idle explore -> announces immediately with emitFields: false
  const { uca: idleUca, getBody: getIdleBody } = createTestThalamus({
    status: 'listening',
    isExploring: true,
    stagedBrainTurnPayload: { turnId: 'stale' },
    pendingBrainQueue: [{ kind: 'tool_result', content: 'old', timestamp: 1 }],
  });
  (
    idleUca as unknown as { handleConfirmationRequired: (sig: { value: unknown }) => void }
  ).handleConfirmationRequired({ value: pendingPayload });

  assert.equal(getIdleBody().activePendingConfirmation?.confirmationId, 'conf_1');
  assert.equal(getIdleBody().needsConfirmationAnnouncement, false);
  assert.equal(getIdleBody().stagedBrainTurnPayload, null);
  assert.equal(getIdleBody().pendingBrainQueue?.length, 0);
  assert.equal(getIdleBody().status, 'thinking');
  assert.equal(getIdleBody().pendingThinkPromptPayload?.emitFields, false);
  const idlePrompt = getIdleBody().pendingThinkPromptPayload?.prompt ?? '';
  assert.ok(idlePrompt.includes('Eliminar piso guardado'));
  assert.ok(idlePrompt.includes('Confirmo eliminar piso'));
  assert.ok(idlePrompt.includes(THALAMUS_CONFIRMATION_REQUIRED_DIRECTIVE));

  // <context> includes pendingConfirmation { title, voiceCommand }
  const ctx = (
    idleUca as unknown as { buildCurrentTurnContext: () => string }
  ).buildCurrentTurnContext();
  assert.ok(ctx.includes('"pendingConfirmation"'));
  assert.ok(ctx.includes('Confirmo eliminar piso'));

  // Busy speaking -> queues needsConfirmationAnnouncement and announces on handleSpeechFinished BEFORE pendingBrainQueue
  const { uca: busyUca, getBody: getBusyBody } = createTestThalamus({
    status: 'speaking',
    isExploring: true,
    isUserSpeaking: false,
  });
  (
    busyUca as unknown as { handleConfirmationRequired: (sig: { value: unknown }) => void }
  ).handleConfirmationRequired({ value: pendingPayload });

  assert.equal(getBusyBody().activePendingConfirmation?.confirmationId, 'conf_1');
  assert.equal(getBusyBody().needsConfirmationAnnouncement, true);
  assert.equal(getBusyBody().pendingThinkPromptPayload, null);
  assert.equal(getBusyBody().status, 'speaking');

  (
    busyUca as unknown as { handleSpeechFinished: (sig: { value: unknown }) => void }
  ).handleSpeechFinished({ value: { text: 'Voy a revisar eso.' } });
  assert.equal(getBusyBody().needsConfirmationAnnouncement, false);
  assert.equal(getBusyBody().status, 'thinking');
  assert.equal(getBusyBody().pendingThinkPromptPayload?.emitFields, false);
  assert.ok(
    getBusyBody().pendingThinkPromptPayload?.prompt.includes(
      THALAMUS_CONFIRMATION_REQUIRED_DIRECTIVE,
    ),
  );

  // Ambient narration in flight (e.g. action-progress) while !isUserSpeaking -> preempts immediately
  const ambientBus = new EventTarget();
  const ambientUca = new OffscreenThalamusUca();
  try {
    const emittedSignals: string[] = [];
    listenBusSignal(ambientBus, StreamTransformerSignalType.DROP, () =>
      emittedSignals.push('stream.drop'),
    );
    listenBusSignal(ambientBus, LlmSignalType.CANCEL, () => emittedSignals.push('llm.cancel'));
    listenBusSignal(ambientBus, LlmSignalType.STREAM, () => emittedSignals.push('llm.stream'));
    ambientUca.innervate(ambientBus);
    (
      ambientUca as unknown as { updateDisposition: (p: Partial<ThalamusBody>) => void }
    ).updateDisposition({
      status: 'thinking',
      isExploring: true,
      isUserSpeaking: false,
      isAmbientNarrationInFlight: true,
    });
    emitBusSignal(
      ambientBus,
      ThalamusSignalType.CONFIRMATION_REQUIRED,
      pendingPayload,
      'offscreen-assistant',
    );
    assert.equal(ambientUca.body?.needsConfirmationAnnouncement, false);
    assert.equal(ambientUca.body?.isAmbientNarrationInFlight, false);
    assert.equal(ambientUca.body?.pendingThinkPromptPayload?.emitFields, false);
    assert.deepEqual(emittedSignals.slice(0, 2), ['stream.drop', 'llm.cancel']);
  } finally {
    ambientUca.denervate();
  }
});

test('Workstream 2: rememberable confirmation exposes RememberVoiceCommand/Origin/grouped summaries and sets rememberForSite strictly on rememberVoiceCommand match', () => {
  const bus = new EventTarget();
  const uca = new OffscreenThalamusUca();
  const decisions: Array<{
    taskId: string;
    confirmationId: string;
    approved: boolean;
    source: string;
    rememberForSite?: boolean;
  }> = [];

  listenBusSignal<(typeof decisions)[number]>(
    bus,
    ThalamusSignalType.CONFIRMATION_DECISION,
    (val) => decisions.push(val),
  );

  uca.innervate(bus);
  (uca as unknown as { updateDisposition: (p: Partial<ThalamusBody>) => void }).updateDisposition({
    isExploring: true,
    isMuted: false,
    isPipClosed: false,
    status: 'listening',
  });

  // 1) Rememberable confirmation -> prompt includes grouped summaries, RememberVoiceCommand, Origin
  emitBusSignal(
    bus,
    ThalamusSignalType.CONFIRMATION_REQUIRED,
    {
      taskId: 'task_rem_1',
      confirmationId: 'conf_rem_1',
      title: 'Aplicar filtros',
      summary: 'Precio máximo 1200 €',
      summaries: ['Precio máximo 1200 €', '2 habitaciones'],
      category: 'filters',
      origin: 'https://portal.example',
      rememberable: true,
      voiceCommand: 'Confirmo aplicar filtros',
      rememberVoiceCommand: 'Confirmo y recordar en este sitio',
      expiresAt: Date.now() + 60_000,
      timestamp: Date.now(),
    },
    'offscreen-assistant',
  );

  const remPrompt = uca.body?.pendingThinkPromptPayload?.prompt ?? '';
  assert.ok(remPrompt.includes('Summary: Precio máximo 1200 €; 2 habitaciones'));
  assert.ok(remPrompt.includes('Category: filters'));
  assert.ok(remPrompt.includes('Origin: https://portal.example'));
  assert.ok(remPrompt.includes('Rememberable: true'));
  assert.ok(remPrompt.includes('RememberVoiceCommand: Confirmo y recordar en este sitio'));

  // Exact match on rememberVoiceCommand (ignoring accents/case) -> rememberForSite: true
  const skipRemember = (
    uca as unknown as { finalizeUserTurn: (t: string, e: boolean) => boolean }
  ).finalizeUserTurn('confirmo y recordar en este sitio!', true);
  assert.equal(skipRemember, true);
  assert.equal(decisions.length, 1);
  assert.equal(decisions[0].approved, true);
  assert.equal(decisions[0].rememberForSite, true);

  // 2) Rememberable page_interaction with standard voiceCommand -> exposes Category/Origin/Rememberable:true and sets rememberForSite: false
  emitBusSignal(
    bus,
    ThalamusSignalType.CONFIRMATION_REQUIRED,
    {
      taskId: 'task_rem_2',
      confirmationId: 'conf_rem_2',
      title: 'Abrir galería',
      summary: 'Abrir galería de fotos del anuncio',
      category: 'page_interaction',
      origin: 'https://portal.example',
      rememberable: true,
      voiceCommand: 'Confirmo abrir galería',
      rememberVoiceCommand: 'Confirmo y recordar en este sitio',
      expiresAt: Date.now() + 60_000,
      timestamp: Date.now(),
    },
    'offscreen-assistant',
  );
  const pageInteractionPrompt = uca.body?.pendingThinkPromptPayload?.prompt ?? '';
  assert.ok(pageInteractionPrompt.includes('Category: page_interaction'));
  assert.ok(pageInteractionPrompt.includes('Origin: https://portal.example'));
  assert.ok(pageInteractionPrompt.includes('Rememberable: true'));
  assert.ok(
    pageInteractionPrompt.includes('RememberVoiceCommand: Confirmo y recordar en este sitio'),
  );
  (
    uca as unknown as { finalizeUserTurn: (t: string, e: boolean) => boolean }
  ).finalizeUserTurn('Confirmo abrir galería', true);
  assert.equal(decisions.length, 2);
  assert.equal(decisions[1].rememberForSite, false);

  // 3) Non-rememberable form_submit -> includes Category/Origin/Rememberable:false, omits RememberVoiceCommand, and never sets rememberForSite: true
  emitBusSignal(
    bus,
    ThalamusSignalType.CONFIRMATION_REQUIRED,
    {
      taskId: 'task_submit_1',
      confirmationId: 'conf_submit_1',
      title: 'Enviar formulario',
      summary: 'Enviar solicitud de visita',
      category: 'form_submit',
      origin: 'https://portal.example',
      rememberable: false,
      voiceCommand: 'Confirmo enviar formulario',
      rememberVoiceCommand: 'Confirmo y recordar en este sitio',
      expiresAt: Date.now() + 60_000,
      timestamp: Date.now(),
    },
    'offscreen-assistant',
  );
  const submitPrompt = uca.body?.pendingThinkPromptPayload?.prompt ?? '';
  assert.ok(submitPrompt.includes('Category: form_submit'));
  assert.ok(submitPrompt.includes('Origin: https://portal.example'));
  assert.ok(submitPrompt.includes('Rememberable: false'));
  assert.equal(submitPrompt.includes('RememberVoiceCommand:'), false);

  (
    uca as unknown as { finalizeUserTurn: (t: string, e: boolean) => boolean }
  ).finalizeUserTurn('Confirmo y recordar en este sitio', true);
  assert.equal(decisions.length, 2);
  assert.equal(uca.body?.activePendingConfirmation?.confirmationId, 'conf_submit_1');

  (
    uca as unknown as { finalizeUserTurn: (t: string, e: boolean) => boolean }
  ).finalizeUserTurn('Confirmo enviar formulario', true);
  assert.equal(decisions.length, 3);
  assert.equal(decisions[2].rememberForSite, false);

  uca.denervate();
});

test('Workstream 2: strict 0-LLM verbatim voice gate approves exact normalized match with 0 llm.stream/brain.turn and blocks non-matches + hard locks handleLlmFields', async () => {
  const bus = new EventTarget();
  const uca = new OffscreenThalamusUca();
  const decisions: Array<{
    taskId: string;
    confirmationId: string;
    approved: boolean;
    source: string;
  }> = [];
  const brainTurns: unknown[] = [];
  const llmStreams: Array<{ stream?: ReadableStream<{ isFinal: boolean; delta: string }> }> = [];

  const origPulse = (uca as unknown as { pulse: (s: string, v: unknown) => void }).pulse.bind(uca);
  (uca as unknown as { pulse: (s: string, v: unknown) => void }).pulse = (signal, value) => {
    if (signal === LlmSignalType.STREAM) {
      llmStreams.push(value as { stream?: ReadableStream<{ isFinal: boolean; delta: string }> });
    } else {
      origPulse(signal, value);
    }
  };
  listenBusSignal<{
    taskId: string;
    confirmationId: string;
    approved: boolean;
    source: string;
  }>(bus, ThalamusSignalType.CONFIRMATION_DECISION, (val) => decisions.push(val));
  listenBusSignal(bus, ThalamusSignalType.BRAIN_TURN, (val) => brainTurns.push(val));

  uca.innervate(bus);
  (uca as unknown as { updateDisposition: (p: Partial<ThalamusBody>) => void }).updateDisposition({
    isExploring: true,
    isMuted: false,
    isPipClosed: false,
    status: 'listening',
  });

  const pendingPayload = {
    taskId: 'task_del_2',
    confirmationId: 'conf_2',
    title: 'Eliminar piso',
    summary: 'Eliminar piso guardado de Chamberí',
    voiceCommand: 'Confirmo eliminación piso',
    expiresAt: Date.now() + 60_000,
    timestamp: Date.now(),
  };

  // Arm confirmation (emits 1 announcement llm.stream)
  emitBusSignal(
    bus,
    ThalamusSignalType.CONFIRMATION_REQUIRED,
    pendingPayload,
    'offscreen-assistant',
  );
  const streamsAfterAnnounce = llmStreams.length;
  assert.equal(streamsAfterAnnounce, 1);

  // Hard lock in handleLlmFields: even with staged turn + concrete brainAim, 0 brain.turn while pending
  (uca as unknown as { updateDisposition: (p: Partial<ThalamusBody>) => void }).updateDisposition({
    stagedBrainTurnPayload: { turnId: 'race_1', language: 'es', userMessage: 'abre piso', timestamp: 1 },
  });
  emitBusSignal(bus, LlmSignalType.FIELDS, {
    brainAim: 'Abrir anuncio',
    speech: 'Abriendo.',
  });
  assert.equal(brainTurns.length, 0);

  // Non-matching utterances stay locked, emit emitFields: false blocked reminder, 0 decision, 0 brain.turn
  const nonMatches = ['sí', 'confirmo', 'confirmo eliminacion', 'busca pisos en Bilbao'];
  for (const utterance of nonMatches) {
    const skipped = (
      uca as unknown as { finalizeUserTurn: (t: string, exploring: boolean) => boolean }
    ).finalizeUserTurn(utterance, true);
    assert.equal(skipped, true);
    const body = (uca as unknown as { body?: ThalamusBody }).body;
    assert.equal(body?.activePendingConfirmation?.confirmationId, 'conf_2');
    assert.equal(body?.pendingThinkPromptPayload?.emitFields, false);
    assert.ok(
      body?.pendingThinkPromptPayload?.prompt.includes(THALAMUS_CONFIRMATION_BLOCKED_DIRECTIVE),
    );
    assert.equal(decisions.length, 0);
    assert.equal(brainTurns.length, 0);
  }

  // Empty utterance clears isUserSpeaking without launching llm.stream
  const streamsBeforeEmpty = llmStreams.length;
  (uca as unknown as { updateDisposition: (p: Partial<ThalamusBody>) => void }).updateDisposition({
    isUserSpeaking: true,
  });
  const emptySkipped = (
    uca as unknown as { finalizeUserTurn: (t: string, exploring: boolean) => boolean }
  ).finalizeUserTurn('   ', true);
  assert.equal(emptySkipped, true);
  assert.equal((uca as unknown as { body?: ThalamusBody }).body?.isUserSpeaking, false);
  assert.equal(llmStreams.length, streamsBeforeEmpty);

  // Exact normalized match through hearing-llm-prompt (partial + final with punctuation/accents/case variance)
  // emits thalamus.confirmation-decision with 0 new llm.stream chunks and 0 brain.turn
  const streamsBeforeMatch = llmStreams.length;
  const promptTransform = (
    uca as unknown as {
      createHearingLlmPrompt: () => TransformStream<
        { delta: string; accumulated: string; isFinal: boolean; timestamp: number },
        { delta: string; isFinal: boolean }
      >;
    }
  ).createHearingLlmPrompt();
  const writer = promptTransform.writable.getWriter();
  const reader = promptTransform.readable.getReader();
  const pipedChunks: Array<{ delta: string; isFinal: boolean }> = [];
  const drain = (async () => {
    let next = await reader.read();
    while (!next.done) {
      pipedChunks.push(next.value);
      next = await reader.read();
    }
  })();

  await writer.write({ delta: 'Confirmo,', accumulated: 'Confirmo,', isFinal: false, timestamp: 10 });
  await writer.write({
    delta: 'eliminacion piso.',
    accumulated: 'Confirmo, eliminacion piso.',
    isFinal: true,
    timestamp: 11,
  });
  await writer.close();
  await drain;

  assert.equal(pipedChunks.length, 0);
  assert.equal(llmStreams.length, streamsBeforeMatch);
  assert.equal(brainTurns.length, 0);
  assert.equal(decisions.length, 1);
  assert.equal(decisions[0]?.taskId, 'task_del_2');
  assert.equal(decisions[0]?.confirmationId, 'conf_2');
  assert.equal(decisions[0]?.approved, true);
  assert.equal(decisions[0]?.source, 'voice');
  assert.equal((uca as unknown as { body?: ThalamusBody }).body?.activePendingConfirmation, null);

  // CJK space-less exact match + expired guard check
  const cjkPayload = {
    taskId: 'task_jp_1',
    confirmationId: 'conf_jp_1',
    title: '物件を削除',
    summary: '保存した物件を削除します',
    voiceCommand: '削除を確認します',
    expiresAt: Date.now() + 60_000,
    timestamp: Date.now(),
  };
  emitBusSignal(bus, ThalamusSignalType.CONFIRMATION_REQUIRED, cjkPayload, 'offscreen-assistant');
  const cjkSkipped = (
    uca as unknown as { finalizeUserTurn: (t: string, exploring: boolean) => boolean }
  ).finalizeUserTurn('削除 を 確認します。', true);
  assert.equal(cjkSkipped, true);
  assert.equal(decisions.length, 2);
  assert.equal(decisions[1]?.confirmationId, 'conf_jp_1');
  assert.equal(decisions[1]?.approved, true);

  // Expired confirmation must NOT approve even on verbatim match
  const expiredPayload = {
    taskId: 'task_exp_1',
    confirmationId: 'conf_exp_1',
    title: 'Enviar formulario',
    summary: 'Enviar consulta',
    voiceCommand: 'Confirmo enviar formulario',
    expiresAt: Date.now() - 1000,
    timestamp: Date.now() - 31_000,
  };
  emitBusSignal(
    bus,
    ThalamusSignalType.CONFIRMATION_REQUIRED,
    expiredPayload,
    'offscreen-assistant',
  );
  const expSkipped = (
    uca as unknown as { finalizeUserTurn: (t: string, exploring: boolean) => boolean }
  ).finalizeUserTurn('Confirmo enviar formulario', true);
  assert.equal(expSkipped, true);
  assert.equal(decisions.length, 2);
  assert.equal(
    (uca as unknown as { body?: ThalamusBody }).body?.activePendingConfirmation?.confirmationId,
    'conf_exp_1',
  );

  uca.denervate();
});

test('Workstream 2: thalamus.confirmation-resolved cleans up silently on approved/cancelled and notifies + clears aim on rejected/expired', () => {
  const basePending = {
    taskId: 'task_res_1',
    confirmationId: 'conf_res_1',
    title: 'Enviar contacto',
    summary: 'Enviar formulario de contacto',
    voiceCommand: 'Confirmo enviar contacto',
    expiresAt: Date.now() + 30_000,
    timestamp: Date.now(),
  };

  // Approved -> silent cleanup
  const { uca: approvedUca, getBody: getApprovedBody } = createTestThalamus({
    status: 'listening',
    isExploring: true,
    brainPendingCount: 1,
    activeTaskAim: { description: 'Enviar contacto', updatedAt: 10 },
    activePendingConfirmation: basePending,
    needsConfirmationAnnouncement: true,
  });
  (
    approvedUca as unknown as { handleConfirmationResolved: (sig: { value: unknown }) => void }
  ).handleConfirmationResolved({
    value: {
      taskId: 'task_res_1',
      confirmationId: 'conf_res_1',
      status: 'approved',
      timestamp: Date.now(),
    },
  });
  assert.equal(getApprovedBody().activePendingConfirmation, null);
  assert.equal(getApprovedBody().needsConfirmationAnnouncement, false);
  assert.equal(getApprovedBody().pendingThinkPromptPayload, null);
  assert.equal(getApprovedBody().brainPendingCount, 1);

  // Rejected -> clears confirmation + activeTaskAim, decrements brainPendingCount, emits brief notification
  const { uca: rejectedUca, getBody: getRejectedBody } = createTestThalamus({
    status: 'listening',
    isExploring: true,
    brainPendingCount: 1,
    activeTaskAim: { description: 'Enviar contacto', updatedAt: 10 },
    activePendingConfirmation: basePending,
    needsConfirmationAnnouncement: false,
  });
  (
    rejectedUca as unknown as { handleConfirmationResolved: (sig: { value: unknown }) => void }
  ).handleConfirmationResolved({
    value: {
      taskId: 'task_res_1',
      confirmationId: 'conf_res_1',
      status: 'rejected',
      timestamp: Date.now(),
    },
  });
  assert.equal(getRejectedBody().activePendingConfirmation, null);
  assert.equal(getRejectedBody().activeTaskAim, null);
  assert.equal(getRejectedBody().brainPendingCount, 0);
  assert.equal(getRejectedBody().status, 'thinking');
  assert.equal(getRejectedBody().pendingThinkPromptPayload?.emitFields, false);
  assert.ok(
    getRejectedBody().pendingThinkPromptPayload?.prompt.includes(
      THALAMUS_CONFIRMATION_RESOLVED_DIRECTIVE,
    ),
  );

  // Expired -> clears confirmation + activeTaskAim, decrements brainPendingCount, emits brief notification
  const { uca: expiredUca, getBody: getExpiredBody } = createTestThalamus({
    status: 'listening',
    isExploring: true,
    brainPendingCount: 1,
    activeTaskAim: { description: 'Enviar contacto', updatedAt: 10 },
    activePendingConfirmation: basePending,
  });
  (
    expiredUca as unknown as { handleConfirmationResolved: (sig: { value: unknown }) => void }
  ).handleConfirmationResolved({
    value: {
      taskId: 'task_res_1',
      confirmationId: 'conf_res_1',
      status: 'expired',
      timestamp: Date.now(),
    },
  });
  assert.equal(getExpiredBody().activePendingConfirmation, null);
  assert.equal(getExpiredBody().activeTaskAim, null);
  assert.equal(getExpiredBody().brainPendingCount, 0);
  assert.equal(getExpiredBody().pendingThinkPromptPayload?.emitFields, false);

  // Mismatching stale confirmationId does not clear newer activePendingConfirmation
  const { uca: staleUca, getBody: getStaleBody } = createTestThalamus({
    status: 'listening',
    isExploring: true,
    activePendingConfirmation: basePending,
  });
  (
    staleUca as unknown as { handleConfirmationResolved: (sig: { value: unknown }) => void }
  ).handleConfirmationResolved({
    value: {
      taskId: 'task_old',
      confirmationId: 'conf_old',
      status: 'expired',
      timestamp: Date.now(),
    },
  });
  assert.equal(getStaleBody().activePendingConfirmation?.confirmationId, 'conf_res_1');

  // Approved while announcing (status: thinking/speaking) -> stops stream/LLM and transitions to listening
  const announceBus = new EventTarget();
  const announceUca = new OffscreenThalamusUca();
  try {
    const announceSignals: string[] = [];
    listenBusSignal(announceBus, StreamTransformerSignalType.DROP, () =>
      announceSignals.push('stream.drop'),
    );
    listenBusSignal(announceBus, LlmSignalType.CANCEL, () => announceSignals.push('llm.cancel'));
    announceUca.innervate(announceBus);
    (
      announceUca as unknown as { updateDisposition: (p: Partial<ThalamusBody>) => void }
    ).updateDisposition({
      status: 'thinking',
      isExploring: true,
      isAmbientNarrationInFlight: true,
      activePendingConfirmation: basePending,
    });
    emitBusSignal(
      announceBus,
      ThalamusSignalType.CONFIRMATION_RESOLVED,
      {
        taskId: 'task_res_1',
        confirmationId: 'conf_res_1',
        status: 'approved',
        timestamp: Date.now(),
      },
      'offscreen-assistant',
    );
    assert.equal(announceUca.body?.activePendingConfirmation, null);
    assert.equal(announceUca.body?.status, 'listening');
    assert.equal(announceUca.body?.isAmbientNarrationInFlight, false);
    assert.deepEqual(announceSignals, ['stream.drop', 'llm.cancel']);

    // Rejected while announcing (status: speaking, !isUserSpeaking) -> cancels stream/LLM and announces rejection
    announceSignals.length = 0;
    (
      announceUca as unknown as { updateDisposition: (p: Partial<ThalamusBody>) => void }
    ).updateDisposition({
      pendingStreamGateCommand: null,
      pendingLlmControlCommand: null,
      pendingThinkPromptPayload: null,
      status: 'speaking',
      isExploring: true,
      isUserSpeaking: false,
      brainPendingCount: 1,
      activePendingConfirmation: basePending,
    });
    emitBusSignal(
      announceBus,
      ThalamusSignalType.CONFIRMATION_RESOLVED,
      {
        taskId: 'task_res_1',
        confirmationId: 'conf_res_1',
        status: 'rejected',
        timestamp: Date.now(),
      },
      'offscreen-assistant',
    );
    assert.equal(announceUca.body?.activePendingConfirmation, null);
    assert.equal(announceUca.body?.status, 'thinking');
    assert.equal(announceUca.body?.pendingThinkPromptPayload?.emitFields, false);
    assert.deepEqual(announceSignals, ['stream.drop', 'llm.cancel']);

    // Rejected while announcing and user is speaking -> cancels stream/LLM and resets to listening without prompting
    announceSignals.length = 0;
    (
      announceUca as unknown as { updateDisposition: (p: Partial<ThalamusBody>) => void }
    ).updateDisposition({
      pendingStreamGateCommand: null,
      pendingLlmControlCommand: null,
      pendingThinkPromptPayload: null,
      status: 'speaking',
      isExploring: true,
      isUserSpeaking: true,
      brainPendingCount: 1,
      activePendingConfirmation: basePending,
    });
    emitBusSignal(
      announceBus,
      ThalamusSignalType.CONFIRMATION_RESOLVED,
      {
        taskId: 'task_res_1',
        confirmationId: 'conf_res_1',
        status: 'expired',
        timestamp: Date.now(),
      },
      'offscreen-assistant',
    );
    assert.equal(announceUca.body?.activePendingConfirmation, null);
    assert.equal(announceUca.body?.status, 'listening');
    assert.equal(announceUca.body?.isAmbientNarrationInFlight, false);
    assert.deepEqual(announceSignals, ['stream.drop', 'llm.cancel']);
  } finally {
    announceUca.denervate();
  }
});

test('THALAMUS_EXPLORE_RULES.appGuide and PIP_OPEN_GREETING_DIRECTIVE support Workspace discoverability and Help Mode', () => {
  assert.ok(THALAMUS_EXPLORE_RULES.limits.includes('Nhiko app help/workspace guidance scope'));
  assert.ok(THALAMUS_EXPLORE_RULES.appGuide.includes('floating voice window'));
  assert.ok(THALAMUS_EXPLORE_RULES.appGuide.includes('saved-homes side panel'));
  assert.ok(THALAMUS_EXPLORE_RULES.appGuide.includes('properties'));
  assert.ok(THALAMUS_EXPLORE_RULES.appGuide.includes('appointments'));
  assert.ok(THALAMUS_EXPLORE_RULES.appGuide.includes('history'));
  assert.ok(THALAMUS_EXPLORE_RULES.appGuide.includes('personal-data'));
  assert.ok(THALAMUS_EXPLORE_RULES.appGuide.includes('sensitive-data'));
  assert.ok(THALAMUS_EXPLORE_RULES.appGuide.includes('HELP MODE'));
  assert.ok(THALAMUS_EXPLORE_RULES.appGuide.includes('brainAim=null'));
  assert.ok(THALAMUS_EXPLORE_RULES.appGuide.includes('concrete non-empty objective'));

  assert.ok(
    THALAMUS_EXPLORE_RULES.appGuide.includes(
      'Surface these capabilities only when asked or contextually helpful, never as an unprompted opening tour.',
    ),
  );

  assert.equal(PIP_OPEN_GREETING_DIRECTIVE.includes('slightly formal'), false);
  assert.equal(PIP_OPEN_GREETING_DIRECTIVE.includes('MUST explicitly include BOTH'), false);
  assert.equal(PIP_OPEN_GREETING_DIRECTIVE.includes('ask for help at any time'), false);
  assert.ok(PIP_OPEN_GREETING_DIRECTIVE.includes('situational_continuity'));
  assert.ok(PIP_OPEN_GREETING_DIRECTIVE.includes('personal_connection'));
  assert.ok(PIP_OPEN_GREETING_DIRECTIVE.includes('userName is absent in <context>'));
  assert.ok(PIP_OPEN_GREETING_DIRECTIVE.includes('state_grounding'));
  assert.ok(PIP_OPEN_GREETING_DIRECTIVE.includes('organic_initiative'));
  assert.ok(PIP_OPEN_GREETING_DIRECTIVE.includes('genuine open questions'));
  assert.equal(PIP_OPEN_GREETING_DIRECTIVE.includes('prefer to be called'), false);
  assert.ok(PIP_OPEN_GREETING_DIRECTIVE.includes('progressive_disclosure'));
  assert.ok(PIP_OPEN_GREETING_DIRECTIVE.includes('1 to 2'));
  assert.ok(PIP_OPEN_GREETING_DIRECTIVE.includes('never using abrupt imperatives'));
  assert.ok(PIP_OPEN_GREETING_DIRECTIVE.includes('without assuming an unseen web page is on screen'));

  const { uca } = createTestThalamus({
    isExploring: true,
    listenLanguage: 'es',
  });
  const sysInstruction = (
    uca as unknown as {
      resolveSystemInstruction: (lang?: string, isExploring?: boolean, hasIntroduced?: boolean) => string;
    }
  ).resolveSystemInstruction('es', true, true);

  assert.ok(sysInstruction.includes('- app_guide: '));
  assert.ok(sysInstruction.includes('Spanish'));
  assert.ok(sysInstruction.includes('HELP MODE'));
  assert.ok(sysInstruction.includes('sensitive-data'));
});

test('handleBrainCompleted uses silent appendOnly for deterministic non-read writes while keeping pendingThinkPromptPayload for read analyses', () => {
  const existingQueueItem = {
    kind: 'tool_result' as const,
    source: 'tool',
    content: '[TOOL_EXECUTION_SUCCESS]\nPrior queued item',
    timestamp: 50,
  };
  const { uca: writeUca, getBody: getWriteBody } = createTestThalamus({
    status: 'listening',
    isExploring: true,
    brainPendingCount: 1,
    pendingBrainQueue: [existingQueueItem],
    activeTaskAim: { description: 'Guardar criterio de zona Centro', updatedAt: 100 },
  });
  (
    writeUca as unknown as { handleBrainCompleted: (sig: { value: unknown }) => void }
  ).handleBrainCompleted({
    value: {
      purpose: 'brain_turn',
      tool: 'save_user_data',
      args: {},
      result: {
        ok: true,
        domain: 'user-data',
        deterministicFastPath: true,
        goal: 'Guardar criterio de zona Centro',
        goalStatus: 'achieved',
      },
      summary: 'Saved requirements with zone Centro.',
      isReadAnalysis: false,
      timestamp: 200,
    },
  });

  const writeBody = getWriteBody();
  assert.ok(writeBody.pendingAppendPayload);
  assert.ok(writeBody.pendingAppendPayload?.content.includes('Saved requirements with zone Centro.'));
  assert.equal(writeBody.pendingThinkPromptPayload, null);
  assert.deepEqual(writeBody.pendingBrainQueue, [existingQueueItem]);
  assert.equal(writeBody.brainPendingCount, 0);
  assert.equal(writeBody.activeTaskAim, null);

  const { uca: readUca, getBody: getReadBody } = createTestThalamus({
    status: 'listening',
    isExploring: true,
    brainPendingCount: 1,
    activeTaskAim: { description: 'Consultar pisos guardados', updatedAt: 100 },
  });
  (
    readUca as unknown as { handleBrainCompleted: (sig: { value: unknown }) => void }
  ).handleBrainCompleted({
    value: {
      purpose: 'brain_turn',
      tool: 'query_user_data',
      args: {},
      result: {
        ok: true,
        domain: 'user-data',
        deterministicFastPath: true,
        goal: 'Consultar pisos guardados',
        goalStatus: 'achieved',
      },
      summary: '3 saved properties found.',
      isReadAnalysis: true,
      timestamp: 300,
    },
  });

  const readBody = getReadBody();
  assert.equal(readBody.pendingAppendPayload, null);
  assert.ok(readBody.pendingThinkPromptPayload);
  assert.ok(readBody.pendingThinkPromptPayload?.prompt.includes('3 saved properties found.'));
  assert.equal(readBody.brainPendingCount, 0);
  assert.equal(readBody.activeTaskAim, null);
});

test('handleUserSpeechStart aborts in-flight background reactions (activeEmitFields=false) and speech-turn pipe drops racing streams without aborting active user turns or confirmations', async () => {
  const bus = new EventTarget();
  const uca = new OffscreenThalamusUca();
  const llmCancelCalls: Array<{ reason?: string }> = [];
  const speechStreams: Array<{ stream?: ReadableStream<string> }> = [];

  listenBusSignal<{ stream?: ReadableStream<string> }>(
    bus,
    ThalamusSignalType.SPEECH_STREAM,
    (value) => {
      speechStreams.push(value);
    },
  );

  const origPulse = (uca as unknown as { pulse: (s: string, v: unknown) => void }).pulse.bind(uca);
  (uca as unknown as { pulse: (s: string, v: unknown) => void }).pulse = (signal, value) => {
    if (signal === LlmSignalType.CANCEL) {
      llmCancelCalls.push(value as { reason?: string });
    } else if (signal !== LlmSignalType.CREATE_SESSION && signal !== LlmSignalType.CONFIGURE) {
      origPulse(signal, value);
    }
  };

  uca.innervate(bus);
  emitBusSignal(
    bus,
    ThalamusSignalType.PIP_OPENED,
    { language: 'es', timestamp: 10 },
    'offscreen-assistant',
  );

  // 1) In-flight background reaction (activeEmitFields: false) -> aborted on user speech start
  (uca as unknown as { updateDisposition: (p: Partial<ThalamusBody>) => void }).updateDisposition({
    isExploring: true,
    status: 'thinking',
    activeEmitFields: false,
    isAmbientNarrationInFlight: false,
    activePendingConfirmation: null,
  });
  emitBusSignal(bus, ThalamusSignalType.USER_SPEECH_START, { timestamp: 20 }, 'offscreen-assistant');
  let body = (uca as unknown as { body?: ThalamusBody }).body;
  assert.equal(llmCancelCalls.length, 1);
  assert.equal(llmCancelCalls[0]?.reason, 'user-speech-started');
  assert.equal(body?.status, 'listening');
  assert.equal(body?.isUserSpeaking, true);

  // Racing background stream arriving in real post-USER_SPEECH_START listening state is dropped silently
  emitBusSignal(bus, LlmSignalType.STREAMED, {
    stream: new ReadableStream<string>({
      start(c) {
        c.enqueue('Reacción en segundo plano.');
        c.close();
      },
    }),
  });
  assert.equal(speechStreams.length, 1);
  const bgReader = speechStreams[0].stream!.getReader();
  const bgChunks: string[] = [];
  let bgNext = await bgReader.read();
  while (!bgNext.done) {
    bgChunks.push(bgNext.value);
    bgNext = await bgReader.read();
  }
  assert.equal(bgChunks.length, 0);
  const bgDialogs = (
    uca as unknown as { getSessionDialogs: () => Array<{ role?: string; text?: string }> }
  ).getSessionDialogs();
  assert.equal(
    bgDialogs.some((turn) => (turn.text ?? '').includes('Reacción en segundo plano.')),
    false,
  );

  // 2) Active user turn (activeEmitFields: true) -> NOT aborted on user speech start
  (uca as unknown as { updateDisposition: (p: Partial<ThalamusBody>) => void }).updateDisposition({
    isExploring: true,
    status: 'thinking',
    activeEmitFields: true,
    isUserSpeaking: false,
    isAmbientNarrationInFlight: false,
    activePendingConfirmation: null,
  });
  emitBusSignal(bus, ThalamusSignalType.USER_SPEECH_START, { timestamp: 30 }, 'offscreen-assistant');
  body = (uca as unknown as { body?: ThalamusBody }).body;
  assert.equal(llmCancelCalls.length, 1);
  assert.equal(body?.status, 'thinking');

  // 3) Pending confirmation announcement -> NOT aborted on user speech start
  (uca as unknown as { updateDisposition: (p: Partial<ThalamusBody>) => void }).updateDisposition({
    isExploring: true,
    status: 'thinking',
    activeEmitFields: false,
    isUserSpeaking: false,
    isAmbientNarrationInFlight: false,
    activePendingConfirmation: {
      taskId: 't_conf',
      confirmationId: 'c_conf',
      title: 'Enviar contacto',
      summary: 'Enviar formulario',
      voiceCommand: 'Confirmo enviar contacto',
      expiresAt: Date.now() + 60_000,
    },
  });
  emitBusSignal(bus, ThalamusSignalType.USER_SPEECH_START, { timestamp: 40 }, 'offscreen-assistant');
  body = (uca as unknown as { body?: ThalamusBody }).body;
  assert.equal(llmCancelCalls.length, 1);
  assert.equal(body?.status, 'thinking');

  uca.denervate();
});

test('handleLlmError transitions cleanly to listening during active explore without hardcoded canned recovery speech', () => {
  const { uca, getBody } = createTestThalamus({
    isExploring: true,
    isPipClosed: false,
    isMuted: false,
    status: 'thinking',
    isAmbientNarrationInFlight: true,
    stagedBrainTurnPayload: { turnId: 't_err_1' },
  });

  (
    uca as unknown as { handleLlmError: (sig: { value: unknown }) => void }
  ).handleLlmError({
    value: {
      operation: 'stream',
      message: 'Remote timeout',
    },
  });

  const body = getBody();
  assert.equal(body.status, 'listening');
  assert.equal(body.isAmbientNarrationInFlight, false);
  assert.equal(body.sessionRequested, false);
  assert.equal(body.interrupted, false);
  assert.equal(body.stagedBrainTurnPayload, null);
  assert.equal(body.pendingSpeakPayload, null);
  assert.deepEqual(body.lastError, {
    operation: 'stream',
    message: 'Remote timeout',
  });
});

test('OffscreenStreamTransformer mid-stream drop via Thalamus CANCEL latches drop and never resumes or records trailing chunks', async () => {
  const bus = new EventTarget();
  const uca = new OffscreenThalamusUca();
  const speechStreams: Array<{ stream?: ReadableStream<string> }> = [];
  const completedEvents: unknown[] = [];

  listenBusSignal<{ stream?: ReadableStream<string> }>(
    bus,
    ThalamusSignalType.SPEECH_STREAM,
    (value) => {
      speechStreams.push(value);
    },
  );
  listenBusSignal(bus, StreamTransformerSignalType.COMPLETED, (value) => {
    completedEvents.push(value);
  });

  uca.innervate(bus);
  (uca as unknown as { updateDisposition: (p: Partial<ThalamusBody>) => void }).updateDisposition({
    isExploring: true,
    isPipClosed: false,
    isMuted: false,
    interrupted: false,
    isUserSpeaking: false,
    status: 'thinking',
    activeEmitFields: false,
  });

  let controllerRef: ReadableStreamDefaultController<string> | null = null;
  const sourceStream = new ReadableStream<string>({
    start(controller) {
      controllerRef = controller;
    },
  });

  emitBusSignal(bus, LlmSignalType.STREAMED, { stream: sourceStream });
  assert.equal(speechStreams.length, 1);
  const reader = speechStreams[0].stream!.getReader();

  // Chunk 1 arrives while active -> passes through
  controllerRef!.enqueue('Hola, ');
  const first = await reader.read();
  assert.equal(first.done, false);
  assert.equal(first.value, 'Hola, ');

  // Thalamus.CANCEL emits stream-transformer.drop -> latches drop on OffscreenStreamTransformer
  emitBusSignal(
    bus,
    ThalamusSignalType.CANCEL,
    { reason: 'barge-in', includeBargeInDirective: false, timestamp: Date.now() },
    'offscreen-assistant',
  );
  const tailPromise = reader.read();
  controllerRef!.enqueue('te cuento ');
  await new Promise((resolve) => setTimeout(resolve, 10));

  // Even after interrupted clears, Chunk 3 STILL drops due to latched gate
  (uca as unknown as { updateDisposition: (p: Partial<ThalamusBody>) => void }).updateDisposition({
    interrupted: false,
    isUserSpeaking: false,
    isMuted: false,
  });
  controllerRef!.enqueue('el resto.');
  controllerRef!.close();

  const tail = await tailPromise;
  assert.equal(tail.done, true);
  assert.equal(completedEvents.length, 0);

  const dialogs = (
    uca as unknown as { getSessionDialogs: () => Array<{ role?: string; content?: string }> }
  ).getSessionDialogs();
  assert.equal(dialogs.length, 0);

  uca.denervate();
});

test('Multi-instance OffscreenStreamTransformer isolation on shared EventTarget between OffscreenThalamusUca and OffscreenLlmUca', async () => {
  const bus = new EventTarget();
  const thalamus = new OffscreenThalamusUca('offscreen-thalamus');
  const standaloneLlm = new OffscreenLlmUca('standalone-llm');
  const speechStreams: Array<{ stream?: ReadableStream<string> }> = [];
  const transformedStreams: Array<{ stream?: ReadableStream<string> }> = [];

  listenBusSignal<{ stream?: ReadableStream<string> }>(
    bus,
    ThalamusSignalType.SPEECH_STREAM,
    (value) => {
      speechStreams.push(value);
    },
  );
  listenBusSignal<{ stream?: ReadableStream<string> }>(
    bus,
    StreamTransformerSignalType.TRANSFORMED,
    (value) => {
      transformedStreams.push(value);
    },
  );

  try {
    thalamus.innervate(bus);
    standaloneLlm.innervate(bus);

    (
      thalamus as unknown as { updateDisposition: (p: Partial<ThalamusBody>) => void }
    ).updateDisposition({
      isExploring: true,
      isPipClosed: false,
      isMuted: false,
      interrupted: false,
      isUserSpeaking: false,
      status: 'thinking',
      activeEmitFields: true,
    });

    // 1) Thalamus gates its own stream via offscreen-thalamus:offscreen-stream-transformer
    let thalamusController: ReadableStreamDefaultController<string> | null = null;
    const thalamusSource = new ReadableStream<string>({
      start(controller) {
        thalamusController = controller;
      },
    });
    emitBusSignal(
      bus,
      LlmSignalType.STREAMED,
      { stream: thalamusSource },
      'offscreen-thalamus:offscreen-llm',
    );
    assert.equal(speechStreams.length, 1);

    // 2) Unrelated owner 'standalone-llm' transforms and drops on the same shared bus
    emitBusSignal(
      bus,
      StreamTransformerSignalType.TRANSFORM,
      {
        stream: new ReadableStream<{ isFinal: boolean; delta: string }>({
          start(controller) {
            controller.enqueue({
              isFinal: true,
              delta: JSON.stringify({ brainAim: null, speech: 'Desde standalone LLM' }),
            });
            controller.close();
          },
        }),
        emitFields: true,
      },
      'standalone-llm',
    );
    emitBusSignal(
      bus,
      StreamTransformerSignalType.DROP,
      { reason: 'standalone-drop', timestamp: Date.now() },
      'standalone-llm',
    );

    // Thalamus's active speech stream MUST remain open and uncorrupted
    const thalamusReader = speechStreams[0].stream!.getReader();
    thalamusController!.enqueue('Hola desde thalamus.');
    thalamusController!.close();
    const chunk = await thalamusReader.read();
    assert.equal(chunk.done, false);
    assert.equal(chunk.value, 'Hola desde thalamus.');
    const doneChunk = await thalamusReader.read();
    assert.equal(doneChunk.done, true);

    // Wait briefly for completed turn recording and verify standalone-llm did not steal or drop it
    await new Promise((resolve) => setTimeout(resolve, 10));
    const dialogs = (
      thalamus as unknown as { getSessionDialogs: () => Array<{ role?: string; text?: string }> }
    ).getSessionDialogs();
    assert.ok(dialogs.some((turn) => turn.text === 'Hola desde thalamus.'));
    assert.ok(transformedStreams.length >= 1);
  } finally {
    thalamus.denervate();
    standaloneLlm.denervate();
  }
});

test('handleLlmFields validates flat fields per thalamusTurnResponseSchema.shape and ignores legacy stateUpdate wrapper', () => {
  const { uca, getBody } = createTestThalamus({
    isExploring: true,
    isPipClosed: false,
    isMuted: false,
    interrupted: false,
    status: 'thinking',
    stagedBrainTurnPayload: {
      turnId: 'turn_shape_1',
      language: 'es',
      userMessage: 'Busca pisos con terraza',
      timestamp: 100,
    },
  });

  const handleLlmFields = (
    uca as unknown as { handleLlmFields: (sig: { value: unknown }) => void }
  ).handleLlmFields.bind(uca);

  // 1) Malformed optional pipMode ('normal') MUST NOT drop valid brainAim and speech
  handleLlmFields({
    value: {
      brainAim: 'Buscar pisos con terraza',
      speech: '  Busco pisos con terraza.  ',
      pipMode: 'normal',
    },
  });
  let body = getBody();
  assert.equal(body.lastAssistantSpeech, 'Busco pisos con terraza.');
  assert.equal(body.activeTaskAim?.description, 'Buscar pisos con terraza');
  assert.ok(body.pendingBrainTurnPayload);
  assert.equal(body.pendingPipModePayload, null);

  // 2) Legacy stateUpdate wrapper is ignored when flat brainAim is absent
  (uca as unknown as { updateDisposition: (p: Partial<ThalamusBody>) => void }).updateDisposition({
    activeTaskAim: null,
    pendingBrainTurnPayload: null,
    stagedBrainTurnPayload: {
      turnId: 'turn_shape_2',
      language: 'es',
      userMessage: 'Abre propiedades',
      timestamp: 200,
    },
  });
  handleLlmFields({
    value: {
      speech: 'Claro.',
      stateUpdate: {
        brainAim: 'Abrir propiedades',
        pipMode: 'compact',
      },
    },
  });
  body = getBody();
  assert.equal(body.activeTaskAim, null);
  assert.equal(body.pendingBrainTurnPayload, null);
  assert.equal(body.pendingPipModePayload, null);
});

test('thalamusTurnResponseSchema enforces unified brainAim -> speech -> pipMode key order without brain boolean', () => {
  assert.deepEqual(Object.keys(thalamusTurnResponseSchema.shape), ['brainAim', 'speech', 'pipMode']);
  assert.equal('brain' in thalamusTurnResponseSchema.shape, false);

  const { uca, getBody } = createTestThalamus({
    isExploring: true,
    isPipClosed: false,
    isMuted: false,
    status: 'thinking',
    stagedBrainTurnPayload: {
      turnId: 'turn_unified_1',
      language: 'es',
      userMessage: 'Sí, retómala',
      timestamp: 300,
    },
  });
  (uca as unknown as { handleLlmFields: (sig: { value: unknown }) => void }).handleLlmFields({
    value: {
      brainAim: 'Retomar la búsqueda de pisos en Chamberí',
      speech: 'Claro, retomo esa búsqueda ahora mismo.',
    },
  });

  const body = getBody();
  assert.equal(body.activeTaskAim?.description, 'Retomar la búsqueda de pisos en Chamberí');
  assert.equal(
    (body.pendingBrainTurnPayload as { aim?: { description?: string } } | null)?.aim?.description,
    'Retomar la búsqueda de pisos en Chamberí',
  );
});

test('handleLlmStreamed gates typed StreamFieldChunk stream with key speech and records completed text', async () => {
  const bus = new EventTarget();
  const uca = new OffscreenThalamusUca();
  const speechStreams: Array<{ stream?: ReadableStream<string> }> = [];
  const completedEvents: Array<{ text: string }> = [];

  listenBusSignal<{ stream?: ReadableStream<string> }>(
    bus,
    ThalamusSignalType.SPEECH_STREAM,
    (value) => {
      speechStreams.push(value);
    },
  );
  listenBusSignal<{ text: string }>(bus, StreamTransformerSignalType.COMPLETED, (value) => {
    completedEvents.push(value);
  });

  try {
    uca.innervate(bus);
    (uca as unknown as { updateDisposition: (p: Partial<ThalamusBody>) => void }).updateDisposition({
      isExploring: true,
      isPipClosed: false,
      isMuted: false,
      interrupted: false,
      isUserSpeaking: false,
      status: 'thinking',
      activeEmitFields: true,
    });

    const typedStream = new ReadableStream<StreamFieldChunk>({
      start(controller) {
        controller.enqueue({ key: 'brain', value: true, done: true });
        controller.enqueue({ key: 'speech', delta: 'Hola ', done: false });
        controller.enqueue({ key: 'speech', delta: 'mundo.', done: false });
        controller.enqueue({ key: 'speech', value: 'Hola mundo.', done: true });
        controller.close();
      },
    });

    emitBusSignal(bus, LlmSignalType.STREAMED, { stream: typedStream });
    assert.equal(speechStreams.length, 1);

    const reader = speechStreams[0].stream!.getReader();
    const chunks: string[] = [];
    let next = await reader.read();
    while (!next.done) {
      chunks.push(next.value);
      next = await reader.read();
    }

    assert.deepEqual(chunks, ['Hola ', 'mundo.']);
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(completedEvents.length, 1);
    assert.equal(completedEvents[0]?.text, 'Hola mundo.');

    const dialogs = (
      uca as unknown as { getSessionDialogs: () => Array<{ role?: string; text?: string }> }
    ).getSessionDialogs();
    assert.ok(dialogs.some((turn) => turn.text === 'Hola mundo.'));
  } finally {
    uca.denervate();
  }
});

test('createHearingLlmPromptTransform attaches clean <user> historyContent without <context>, memory blocks, or <directive>', async () => {
  const exploreTransform = createHearingLlmPromptTransform({
    isExploring: () => true,
    getResetToken: () => 0,
    formatStateContext: () =>
      '<context>{"hasOpenWebPage":false}</context>\n<personality_memory>{}</personality_memory>\n<learned_memory>Lesson</learned_memory>\n<episodic_memory>Past</episodic_memory>',
    buildExploreTurnDirectivePrompt: () => '<directive>\nExplore turn\n</directive>',
    onFinalizeTurn: () => false,
    resolveResponseConstraint: () => ({}),
    resolveContextualSystemInstruction: () => 'sys',
  });

  const writer = exploreTransform.writable.getWriter();
  const reader = exploreTransform.readable.getReader();
  const chunks: Array<{ isFinal?: boolean; delta?: string; prompt?: string; historyContent?: string }> = [];
  const readLoop = (async () => {
    let next = await reader.read();
    while (!next.done) {
      chunks.push(next.value);
      next = await reader.read();
    }
  })();

  await writer.write({ delta: 'Busco piso ', accumulated: 'Busco piso ', isFinal: false, timestamp: 1 });
  await writer.write({
    delta: 'en Madrid',
    accumulated: 'Busco piso en Madrid',
    isFinal: true,
    timestamp: 2,
  });
  await writer.close();
  await readLoop;

  assert.equal(chunks.length, 2);
  assert.equal(chunks[0]?.isFinal, false);
  assert.equal(chunks[0]?.historyContent, undefined);
  const finalChunk = chunks[1];
  assert.equal(finalChunk?.isFinal, true);
  assert.ok(chunks[0]?.delta?.includes('<context>'));
  assert.ok(finalChunk?.prompt?.includes('<directive>'));
  assert.equal(finalChunk?.historyContent, '<user>\nBusco piso en Madrid\n</user>');
  assert.equal(finalChunk?.historyContent?.includes('<context>'), false);
  assert.equal(finalChunk?.historyContent?.includes('_memory>'), false);
  assert.equal(finalChunk?.historyContent?.includes('<directive>'), false);

  const setupTransform = createHearingLlmPromptTransform({
    isExploring: () => false,
    getResetToken: () => 0,
    formatStateContext: () => '<context>{}</context>',
    buildExploreTurnDirectivePrompt: () => '<directive>x</directive>',
    onFinalizeTurn: () => false,
    resolveResponseConstraint: () => ({}),
    resolveContextualSystemInstruction: () => 'sys',
  });
  const setupWriter = setupTransform.writable.getWriter();
  const setupReader = setupTransform.readable.getReader();
  const setupChunks: Array<{ isFinal?: boolean; historyContent?: string }> = [];
  const setupReadLoop = (async () => {
    let next = await setupReader.read();
    while (!next.done) {
      setupChunks.push(next.value);
      next = await setupReader.read();
    }
  })();
  await setupWriter.write({ delta: 'Hola', accumulated: 'Hola', isFinal: true, timestamp: 3 });
  await setupWriter.close();
  await setupReadLoop;
  assert.equal(setupChunks[0]?.historyContent, undefined);
});

test('Brain reactions and Explore prompts dispatch stripped historyContent into llm.stream and place volatile timestamps at end of <context>', () => {
  const bus = new EventTarget();
  const uca = new OffscreenThalamusUca();
  const streamedPayloads: Array<{ historyContent?: string; emitFields?: boolean }> = [];

  listenBusSignal<{ historyContent?: string; emitFields?: boolean }>(
    bus,
    LlmSignalType.STREAM,
    (value) => {
      streamedPayloads.push(value);
    },
  );

  try {
    uca.innervate(bus);
    (uca as unknown as { updateDisposition: (p: Partial<ThalamusBody>) => void }).updateDisposition({
      isExploring: true,
      isPipClosed: false,
      isMuted: false,
      status: 'listening',
      isUserSpeaking: false,
      userName: 'Lucía',
      requirements: { operation: 'buy', zones: ['Retiro'] },
      learnedMemory: 'Prefer bright floors',
      episodicMemory: 'Visited portal earlier',
    });

    emitBusSignal(
      bus,
      ThalamusSignalType.BRAIN_COMPLETED,
      {
        turnId: 't_hist_1',
        purpose: BRAIN_VISUAL_EVENT_PURPOSE,
        summary: 'Piso luminoso de 3 habitaciones en Retiro por 420.000 euros.',
        result: { title: 'Piso Retiro', eventType: 'load', origin: 'assisted' },
        timestamp: Date.now(),
      },
      'test',
    );

    assert.equal(streamedPayloads.length, 1);
    const reactionHistory = streamedPayloads[0]?.historyContent ?? '';
    assert.ok(reactionHistory.includes('[VISUAL_EVENT_CONTEXT]'));
    assert.ok(reactionHistory.includes('Piso luminoso de 3 habitaciones en Retiro'));
    assert.equal(reactionHistory.includes('<context>'), false);
    assert.equal(reactionHistory.includes('_memory>'), false);
    assert.equal(reactionHistory.includes('<directive>'), false);

    // Check formatTurnContext places dateNow/currentDateTime after stable state keys
    const ctxText = (
      uca as unknown as {
        formatTurnContext: (
          hasNavigated: boolean,
          reqs?: Record<string, unknown>,
          activePageTitle?: string,
          userName?: string,
          includeLastSessionGap?: boolean,
        ) => string;
      }
    ).formatTurnContext(false, { operation: 'buy' }, undefined, 'Lucía', true);
    const jsonMatch = /<context>\n([\s\S]*?)\n<\/context>/.exec(ctxText);
    assert.ok(jsonMatch?.[1]);
    const parsedKeys = Object.keys(JSON.parse(jsonMatch[1]) as Record<string, unknown>);
    assert.ok(parsedKeys.indexOf('hasOpenWebPage') < parsedKeys.indexOf('dateNow'));
    assert.ok(parsedKeys.indexOf('requirementsSaved') < parsedKeys.indexOf('dateNow'));
    assert.ok(parsedKeys.indexOf('dateNow') < parsedKeys.indexOf('currentDateTime'));
  } finally {
    uca.denervate();
  }
});

test('EXPLORE_TURN_DIRECTIVE_WITH_NAV, THALAMUS_EXPLORE_RULES, and THALAMUS_REACTION_DIRECTIVES enforce user-taught procedures, learned_memory tactics, and blocked guidance', () => {
  assert.ok(
    EXPLORE_TURN_DIRECTIVE_WITH_NAV.includes(
      'preserve that concrete user-taught procedure in brainAim alongside the goal',
    ),
  );
  assert.ok(
    EXPLORE_TURN_DIRECTIVE_WITH_NAV.includes(
      'incorporate any matching operational tactic from <learned_memory>',
    ),
  );
  assert.ok(
    EXPLORE_TURN_DIRECTIVE_WITH_NAV.includes(
      'teaches a reusable procedure solely for future turns without requesting an immediate action now',
    ),
  );
  assert.ok(EXPLORE_TURN_DIRECTIVE_WITH_NAV.includes('noted with brainAim=null'));

  assert.ok(
    THALAMUS_EXPLORE_RULES.context.includes(
      '<learned_memory>: prior site or task operational tactics to apply in replies and brainAim',
    ),
  );

  assert.ok(
    THALAMUS_EXPLORE_RULES.continuity.includes('matching <learned_memory> operational tactic'),
  );
  assert.ok(
    THALAMUS_EXPLORE_RULES.continuity.includes('concrete steps, controls, panels, or corrections'),
  );
  assert.ok(
    THALAMUS_EXPLORE_RULES.continuity.includes(
      'never compressing user-taught procedures into a generic goal',
    ),
  );
  assert.ok(
    THALAMUS_EXPLORE_RULES.continuity.includes(
      'teaches a reusable procedure purely for future turns without asking to act now, acknowledge briefly with brainAim=null',
    ),
  );

  assert.ok(
    THALAMUS_REACTION_DIRECTIVES.visual_event.includes(
      'when goalStatus is blocked because a requested filter, control, or action could not be completed',
    ),
  );
  assert.ok(
    THALAMUS_REACTION_DIRECTIVES.visual_event.includes(
      'concisely state what could not be done and naturally invite the user to guide how to proceed or where to reach it on that page',
    ),
  );
  assert.equal(THALAMUS_REACTION_DIRECTIVES.visual_event.includes('1 to 2'), false);
});

test('EXPLORE_TURN_DIRECTIVE_WITH_NAV, THALAMUS_EXPLORE_RULES.continuity, and THALAMUS_REACTION_DIRECTIVES.visual_event enforce filter-application brainAim and no-unexecuted-promise terminal visual reactions', () => {
  assert.ok(
    EXPLORE_TURN_DIRECTIVE_WITH_NAV.includes(
      'adds, updates, or asks to narrow results by specific criteria or filters on an open listing page',
    ),
  );
  assert.ok(
    EXPLORE_TURN_DIRECTIVE_WITH_NAV.includes(
      'both persist new or changed criteria and apply available page filters rather than merely inspecting visible listings',
    ),
  );

  assert.ok(
    THALAMUS_EXPLORE_RULES.continuity.includes(
      'requests narrowing results by criteria or filters',
    ),
  );
  assert.ok(
    THALAMUS_EXPLORE_RULES.continuity.includes(
      'applying matching filters and persisting new or updated criteria rather than merely inspecting cards',
    ),
  );

  assert.ok(
    THALAMUS_REACTION_DIRECTIVES.visual_event.includes(
      'When goalStatus is achieved or none, NEVER promise, claim, or imply starting any further unexecuted check, review, or action during this reaction turn',
    ),
  );
  assert.ok(
    THALAMUS_REACTION_DIRECTIVES.visual_event.includes(
      'report ONLY concrete findings already in [VISUAL_EVENT_CONTEXT]',
    ),
  );
  assert.ok(
    THALAMUS_REACTION_DIRECTIVES.visual_event.includes(
      'close cleanly with a natural statement rather than a repetitive open-ended tag question',
    ),
  );
  assert.equal(THALAMUS_REACTION_DIRECTIVES.visual_event.includes('1 to 2'), false);
});

test('THALAMUS_EXPLORE_RULES total length stays <= 8000 chars while preserving all behavioral invariants', () => {
  const totalChars = Object.values(THALAMUS_EXPLORE_RULES).reduce(
    (sum, section) => sum + section.length,
    0,
  );
  assert.ok(totalChars <= 8000, `Expected <= 8000 chars, got ${totalChars}`);
  assert.ok(totalChars >= 5500, `Expected meaningful rule coverage >= 5500 chars, got ${totalChars}`);
});

test('formatTurnContext passes opaque canonical and custom requirement keys while stripping updatedAt/empty values and capping lists at 6', () => {
  const { uca } = createTestThalamus();
  const ctxText = (
    uca as unknown as {
      formatTurnContext: (
        hasNavigated: boolean,
        reqs?: Record<string, unknown>,
      ) => string;
    }
  ).formatTurnContext(false, {
    operation: 'buy',
    minBathrooms: 2,
    minPrice: 180000,
    maxPrice: 350000,
    minFloor: 0,
    customTag: 'sunny',
    updatedAt: 1700000000000,
    emptyStr: '',
    nullField: null,
    undefinedField: undefined,
    emptyArr: [],
    zones: ['Retiro', 'Salamanca', 'Chamberí', 'Chamartín', 'Centro', 'Moncloa', 'Arganzuela'],
  });

  const jsonMatch = /<context>\n([\s\S]*?)\n<\/context>/.exec(ctxText);
  assert.ok(jsonMatch?.[1]);
  const parsed = JSON.parse(jsonMatch[1]) as { requirementsSaved?: Record<string, unknown> };
  assert.deepEqual(parsed.requirementsSaved, {
    operation: 'buy',
    minBathrooms: 2,
    minPrice: 180000,
    maxPrice: 350000,
    minFloor: 0,
    customTag: 'sunny',
    zones: ['Retiro', 'Salamanca', 'Chamberí', 'Chamartín', 'Centro', 'Moncloa'],
  });
  assert.equal('updatedAt' in (parsed.requirementsSaved ?? {}), false);
});

test('handleRequirementsSynced with requirements: null clears stored requirements and omits requirementsSaved from context', () => {
  const { uca, getBody } = createTestThalamus({
    requirements: { operation: 'buy', minBathrooms: 2, zones: ['Madrid'] },
  });
  (
    uca as unknown as { handleRequirementsSynced: (sig: { value: unknown }) => void }
  ).handleRequirementsSynced({
    value: { requirements: null },
  });

  assert.deepEqual(getBody().requirements, {});
  const ctxText = (
    uca as unknown as { buildCurrentTurnContext: () => string }
  ).buildCurrentTurnContext();
  const jsonMatch = /<context>\n([\s\S]*?)\n<\/context>/.exec(ctxText);
  assert.ok(jsonMatch?.[1]);
  const parsed = JSON.parse(jsonMatch[1]) as Record<string, unknown>;
  assert.equal('requirementsSaved' in parsed, false);
});

test('buildStagedBrainTurnPayload and emitted thalamus.brain-turn omit persisted requirements', () => {
  const bus = new EventTarget();
  const uca = new OffscreenThalamusUca();
  const emittedTurns: Array<Record<string, unknown>> = [];
  listenBusSignal<Record<string, unknown>>(
    bus,
    ThalamusSignalType.BRAIN_TURN,
    (value) => {
      emittedTurns.push(value);
    },
  );
  uca.innervate(bus);

  (uca as unknown as { updateDisposition: (p: Partial<ThalamusBody>) => void }).updateDisposition({
    isExploring: true,
    isPipClosed: false,
    isMuted: false,
    status: 'listening',
    requirements: { operation: 'buy', minBathrooms: 2, minPrice: 200000 },
  });

  const staged = (
    uca as unknown as {
      buildStagedBrainTurnPayload: (trimmed: string, now: number) => Record<string, unknown>;
    }
  ).buildStagedBrainTurnPayload('Busca pisos con 2 baños', 500);
  assert.equal('requirements' in staged, false);

  (
    uca as unknown as { updateDisposition: (p: Partial<ThalamusBody>) => void }
  ).updateDisposition({
    status: 'thinking',
    stagedBrainTurnPayload: staged,
  });

  emitBusSignal(bus, LlmSignalType.FIELDS, {
    brainAim: 'Buscar pisos con 2 baños',
    speech: 'Voy a buscar pisos con dos baños.',
  });

  assert.equal(emittedTurns.length, 1);
  assert.equal('requirements' in emittedTurns[0], false);
  assert.equal(emittedTurns[0].userMessage, 'Busca pisos con 2 baños');
  uca.denervate();
});

test('handleBrainCancelled and stale handleConfirmationResolved flush pending transient slots via buildClearedPendingSlotsPatch', () => {
  const { uca, getBody } = createTestThalamus({
    status: 'thinking',
    activePendingConfirmation: {
      taskId: 'task-1',
      confirmationId: 'conf-active',
      title: 'Confirmar envío',
      summary: 'Enviar formulario',
      voiceCommand: 'sí confirma',
      expiresAt: Date.now() + 60_000,
    },
    pendingStreamGateCommand: {
      signal: StreamTransformerSignalType.DROP,
      payload: { reason: 'prev', timestamp: 1 },
    },
    pendingLlmControlCommand: {
      signal: LlmSignalType.CANCEL,
      payload: { reason: 'prev', timestamp: 1 },
    },
    pendingThinkPromptPayload: {
      prompt: 'stale prompt',
      emitFields: false,
      timestamp: 1,
    },
  });

  // Stale confirmation-resolved (mismatched confirmationId) still flushes transient slots
  (
    uca as unknown as { handleConfirmationResolved: (sig: { value: unknown }) => void }
  ).handleConfirmationResolved({
    value: {
      taskId: 'task-1',
      confirmationId: 'conf-stale',
      status: 'cancelled',
      timestamp: 2,
    },
  });
  assert.equal(getBody().pendingStreamGateCommand, null);
  assert.equal(getBody().pendingLlmControlCommand, null);
  assert.equal(getBody().pendingThinkPromptPayload, null);
  assert.equal(getBody().activePendingConfirmation?.confirmationId, 'conf-active');

  // Re-populate transient slots and verify handleBrainCancelled with empty pausedGoal flushes them
  (uca as unknown as { updateDisposition: (p: Partial<ThalamusBody>) => void }).updateDisposition({
    pendingStreamGateCommand: {
      signal: StreamTransformerSignalType.DROP,
      payload: { reason: 'prev-2', timestamp: 3 },
    },
    pendingLlmControlCommand: {
      signal: LlmSignalType.CANCEL,
      payload: { reason: 'prev-2', timestamp: 3 },
    },
    pendingThinkPromptPayload: {
      prompt: 'stale prompt 2',
      emitFields: false,
      timestamp: 3,
    },
  });
  (uca as unknown as { handleBrainCancelled: (sig: { value: unknown }) => void }).handleBrainCancelled(
    {
      value: { reason: 'superseded_by_turn', pausedGoal: '' },
    },
  );
  assert.equal(getBody().pendingStreamGateCommand, null);
  assert.equal(getBody().pendingLlmControlCommand, null);
  assert.equal(getBody().pendingThinkPromptPayload, null);
});

test('THALAMUS_EXPLORE_RULES.language forbids consecutive-turn userName repetition even when present in context and personality_memory', () => {
  assert.ok(
    THALAMUS_EXPLORE_RULES.language.includes('<context>.userName and <personality_memory>'),
  );
  assert.ok(
    THALAMUS_EXPLORE_RULES.language.includes(
      'use it only on initial greetings or rare natural transitions',
    ),
  );
  assert.ok(THALAMUS_EXPLORE_RULES.language.includes('never in consecutive turns'));
});

test('resolveDayPeriod and formatTurnContext expose dayPeriod in the volatile tail right after currentDateTime', () => {
  const { uca } = createTestThalamus();
  try {
    const typed = uca as unknown as {
      resolveDayPeriod: (now: number) => 'morning' | 'afternoon' | 'evening' | 'night';
      formatTurnContext: (
        hasNavigated: boolean,
        reqs?: Record<string, unknown>,
        activePageTitle?: string,
        userName?: string,
        includeLastSessionGap?: boolean,
      ) => string;
    };
    const makeLocalTime = (hour: number) => new Date(2026, 11, 15, hour, 30, 0, 0).getTime();
    assert.equal(typed.resolveDayPeriod(makeLocalTime(5)), 'morning');
    assert.equal(typed.resolveDayPeriod(makeLocalTime(11)), 'morning');
    assert.equal(typed.resolveDayPeriod(makeLocalTime(12)), 'afternoon');
    assert.equal(typed.resolveDayPeriod(makeLocalTime(17)), 'afternoon');
    assert.equal(typed.resolveDayPeriod(makeLocalTime(18)), 'evening');
    assert.equal(typed.resolveDayPeriod(makeLocalTime(21)), 'evening');
    assert.equal(typed.resolveDayPeriod(makeLocalTime(22)), 'night');
    assert.equal(typed.resolveDayPeriod(makeLocalTime(4)), 'night');

    const ctxText = typed.formatTurnContext(false, { operation: 'buy' }, undefined, 'Lucía', true);
    const jsonMatch = /<context>\n([\s\S]*?)\n<\/context>/.exec(ctxText);
    assert.ok(jsonMatch?.[1]);
    const parsed = JSON.parse(jsonMatch[1]) as Record<string, unknown>;
    assert.ok(
      parsed.dayPeriod === 'morning' ||
        parsed.dayPeriod === 'afternoon' ||
        parsed.dayPeriod === 'evening' ||
        parsed.dayPeriod === 'night',
    );
    const parsedKeys = Object.keys(parsed);
    assert.ok(parsedKeys.indexOf('hasOpenWebPage') < parsedKeys.indexOf('dateNow'));
    assert.ok(parsedKeys.indexOf('currentDateTime') < parsedKeys.indexOf('dayPeriod'));
  } finally {
    uca.denervate();
  }
});

test('PIP_OPEN_GREETING_DIRECTIVE, THALAMUS_EXPLORE_RULES, and THALAMUS_REACTION_DIRECTIVES enforce dayPeriod calibration, prosody-for-TTS, and natural declarative closings', () => {
  assert.ok(PIP_OPEN_GREETING_DIRECTIVE.includes('justCompletedSetup'));
  assert.ok(PIP_OPEN_GREETING_DIRECTIVE.includes('isSameCalendarDay'));
  assert.ok(PIP_OPEN_GREETING_DIRECTIVE.includes('dayPeriod'));
  assert.ok(PIP_OPEN_GREETING_DIRECTIVE.includes('requirementsSaved'));
  assert.ok(PIP_OPEN_GREETING_DIRECTIVE.includes('backgroundPageTitle'));

  assert.ok(
    THALAMUS_EXPLORE_RULES.language.includes(
      'never repeat your own name or self-introduction after the initial opening',
    ),
  );
  assert.ok(
    THALAMUS_EXPLORE_RULES.language.includes(
      'repetitive turn-opening conversational fillers or acknowledgments',
    ),
  );
  assert.ok(
    THALAMUS_EXPLORE_RULES.language.includes('clean TTS prosody with minimal, intentional punctuation'),
  );
  assert.ok(
    THALAMUS_EXPLORE_RULES.language.includes(
      'NEVER isolate proper nouns, brand names, or vocatives between commas',
    ),
  );
  assert.ok(
    THALAMUS_EXPLORE_RULES.language.includes(
      'write proper nouns and brands in normal title or mixed case (never ALL CAPS)',
    ),
  );
  assert.ok(
    THALAMUS_EXPLORE_RULES.language.includes('land cleanly on a period'),
  );
  assert.ok(
    THALAMUS_EXPLORE_RULES.language.includes(
      "speak purely from the user's real-world goal, housing value, criteria fit, and findings",
    ),
  );
  assert.ok(
    THALAMUS_EXPLORE_RULES.continuity.includes(
      'Treat requirementsSaved as silent internal evaluation criteria',
    ),
  );
  assert.ok(
    THALAMUS_EXPLORE_RULES.continuity.includes(
      'NEVER recite or repeat already-agreed search criteria aloud',
    ),
  );

  assert.ok(THALAMUS_EXPLORE_RULES.style.includes('natural, varied spoken rhythm'));
  assert.ok(THALAMUS_EXPLORE_RULES.style.includes('Vary sentence length naturally'));
  assert.ok(
    THALAMUS_EXPLORE_RULES.style.includes(
      'Close cleanly with a complete declarative statement whenever no genuine question is needed',
    ),
  );
  assert.ok(
    THALAMUS_REACTION_DIRECTIVES.visual_event.includes(
      "speaking from the user's real-world goal and housing value",
    ),
  );
  assert.ok(
    THALAMUS_REACTION_DIRECTIVES.visual_event.includes(
      'Treat requirementsSaved as silent internal evaluation criteria',
    ),
  );
  assert.ok(
    THALAMUS_REACTION_DIRECTIVES.visual_event.includes(
      'close cleanly with a self-contained statement',
    ),
  );
  assert.ok(
    THALAMUS_REACTION_DIRECTIVES.visual_event.includes(
      'close cleanly with a natural statement rather than a repetitive open-ended tag question',
    ),
  );
});
