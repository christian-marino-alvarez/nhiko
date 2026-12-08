import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BRAIN_EVALUATE_TURN_PURPOSE,
  BRAIN_PAGE_LOAD_SUMMARY_PURPOSE,
  SignalType as BrainSignalType,
} from '@nhiko/uca-brain/constants';
import { SignalType as LlmSignalType } from '@nhiko/uca-llm/constants';
import { SignalType as SessionMemorySignalType } from '@nhiko/capability-session-memory/constants';
import {
  PIP_OPEN_GREETING_DIRECTIVE,
  PREFRONTAL_EXPLORE_RULES,
  SignalType as PrefrontalSignalType,
} from '../src/constants.mjs';
import { SignalType as AssistantSignalType } from '../../assistant/src/constants.mjs';
import { OffscreenAssistantUca } from '../../assistant/src/engine/offscreen.mjs';
import { SignalType as CingulateSignalType } from '../../cingulate/src/constants.mjs';
import { SignalType as HearingSignalType } from '../../hearing/src/constants.mjs';
import { SignalType as HippocampusSignalType } from '../../hippocampus/src/constants.mjs';
import { SignalType as VoiceSignalType } from '../../voice/src/constants.mjs';
import { SignalType as SemanticTurnSignalType } from '../../../capabilities/semantic-turn/src/constants.mjs';
import { SignalType as SileroVadSignalType } from '../../../capabilities/silero-vad/src/constants.mjs';
import { SignalType as SpeechRecognitionSignalType } from '../../../capabilities/speech-recognition/src/constants.mjs';
import { OffscreenPrefrontalUca } from '../src/engine/offscreen.mjs';
import type { PrefrontalBody } from '../src/types.mjs';

function emitBusSignal(
  bus: EventTarget,
  property: string,
  value: unknown,
  source = 'offscreen-prefrontal:offscreen-llm',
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

function createTestPrefrontal(initial: Partial<PrefrontalBody> = {}): {
  uca: OffscreenPrefrontalUca;
  getBody: () => PrefrontalBody;
} {
  const uca = new OffscreenPrefrontalUca();
  let state: PrefrontalBody = {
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
  (uca as unknown as { updateDisposition: (patch: Partial<PrefrontalBody>) => void }).updateDisposition = (
    patch,
  ) => {
    state = { ...state, ...patch };
  };
  (uca as unknown as { pulse: () => void }).pulse = () => {};
  return { uca, getBody: () => state };
}

test('handleLlmIntent wakes Brain only when brain=true and drops staged turn on chitchat', () => {
  const staged = { turnId: 'staged_1', language: 'es', userMessage: 'Hola', timestamp: 1 };
  const { uca: chatUca, getBody: getChatBody } = createTestPrefrontal({
    stagedBrainTurnPayload: staged,
  });
  (chatUca as unknown as { handleLlmIntent: (sig: { value: unknown }) => void }).handleLlmIntent({
    value: { brain: false, speech: 'Hola, qué tal.' },
  });
  assert.equal(getChatBody().stagedBrainTurnPayload, null);
  assert.equal(getChatBody().pendingBrainTurnPayload, null);

  const { uca: actionUca, getBody: getActionBody } = createTestPrefrontal({
    stagedBrainTurnPayload: { ...staged, userMessage: 'Busca pisos en Madrid' },
  });
  (actionUca as unknown as { handleLlmIntent: (sig: { value: unknown }) => void }).handleLlmIntent({
    value: { brain: true, speech: 'Voy a buscar pisos en Madrid.' },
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
  const { uca } = createTestPrefrontal({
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

  const { uca: listeningUca } = createTestPrefrontal({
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
  const { uca, getBody } = createTestPrefrontal({ status: 'listening', isExploring: true });
  (uca as unknown as { handleBrainCompleted: (sig: { value: unknown }) => void }).handleBrainCompleted({
    value: {
      purpose: BRAIN_PAGE_LOAD_SUMMARY_PURPOSE,
      tool: 'page',
      args: {},
      result: { title: 'Idealista Madrid' },
      summary: '12 pisos encontrados en Chamberí.',
      isReadAnalysis: true,
      timestamp: 100,
    },
  });
  assert.equal(getBody().status, 'thinking');
  assert.equal(getBody().hasNavigated, true);
  assert.equal(getBody().activePageTitle, 'Idealista Madrid');
  assert.ok(getBody().pendingThinkPromptPayload?.prompt.includes('[PAGE_LOADED_SUMMARY]'));

  const { uca: busyUca, getBody: getBusyBody } = createTestPrefrontal({
    status: 'speaking',
    isExploring: true,
  });
  (
    busyUca as unknown as { handleBrainCompleted: (sig: { value: unknown }) => void }
  ).handleBrainCompleted({
    value: {
      purpose: BRAIN_PAGE_LOAD_SUMMARY_PURPOSE,
      tool: 'page',
      args: {},
      result: { title: 'Idealista Madrid' },
      summary: '12 pisos encontrados.',
      isReadAnalysis: true,
      timestamp: 200,
    },
  });
  assert.equal(getBusyBody().pendingBrainQueue?.length, 1);
  assert.equal(getBusyBody().pendingThinkPromptPayload, null);

  const { uca: userDataUca, getBody: getUserDataBody } = createTestPrefrontal({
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

  const { uca: speakingUserUca, getBody: getSpeakingUserBody } = createTestPrefrontal({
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
  const { uca, getBody } = createTestPrefrontal({
    requirements: { operation: 'buy', zones: ['Madrid'], budgetMax: 300000 },
  });
  (
    uca as unknown as { handleRequirementsSynced: (sig: { value: unknown }) => void }
  ).handleRequirementsSynced({
    value: {
      hasSavedUserData: true,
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
  const { uca, getBody } = createTestPrefrontal({ listenLanguage: 'en', isMuted: false });
  (uca as unknown as { handlePipClosed: (sig: { value: unknown }) => void }).handlePipClosed({
    value: { language: 'en', muted: false },
  });
  assert.equal(getBody().isPipClosed, true);
  assert.equal(getBody().isExploring, false);
  assert.equal(getBody().status, 'waiting');
  assert.equal(getBody().pendingSpeakPayload, null);

  const { uca: mutedUca, getBody: getMutedBody } = createTestPrefrontal({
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

test('handleBrainCancelled stores pausedFlowGoal into <context> and clears it after handleLlmIntent', () => {
  const { uca, getBody } = createTestPrefrontal({ status: 'listening', isExploring: true });
  (uca as unknown as { handleBrainCancelled: (sig: { value: unknown }) => void }).handleBrainCancelled({
    value: { reason: 'barge-in-paused', pausedGoal: 'Centra las imágenes del piso' },
  });
  assert.equal(getBody().pausedFlowGoal, 'Centra las imágenes del piso');

  const ctx = (uca as unknown as { buildCurrentTurnContext: () => string }).buildCurrentTurnContext();
  assert.ok(ctx.includes('pausedFlowGoal'));
  assert.ok(ctx.includes('Centra las imágenes del piso'));

  (uca as unknown as { handleLlmIntent: (sig: { value: unknown }) => void }).handleLlmIntent({
    value: { brain: true, speech: 'Vale, paro un segundo. ¿Seguimos centrando las imágenes o prefieres ver otra cosa?' },
  });
  assert.equal(getBody().pausedFlowGoal, null);
});

test('handleLlmStatus available does not prewarm local Nano session before explicit prepare', () => {
  const bus = new EventTarget();
  const uca = new OffscreenPrefrontalUca();
  const createSessionCalls: unknown[] = [];
  const availableEvents: Array<{ status?: string; available?: boolean }> = [];

  listenBusSignal(bus, LlmSignalType.CREATE_SESSION, (val) => createSessionCalls.push(val));
  listenBusSignal<{ status?: string; available?: boolean }>(
    bus,
    PrefrontalSignalType.AVAILABLE,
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
    PrefrontalSignalType.PREPARE,
    { language: 'es', isExploring: true },
    'offscreen-assistant',
  );
  assert.equal(createSessionCalls.length, 1);

  uca.denervate();
});

test('llm.status ready + llm.session-created burst never re-emits stale prefrontal.available', () => {
  const verifyBurst = (readyFirst: boolean): void => {
    const bus = new EventTarget();
    const uca = new OffscreenPrefrontalUca();
    const availablePayloads: Array<{ status?: string; timestamp?: number }> = [];

    listenBusSignal<{ status?: string; timestamp?: number }>(
      bus,
      PrefrontalSignalType.AVAILABLE,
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
      PrefrontalSignalType.PREPARE,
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
  const { uca, getBody } = createTestPrefrontal({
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

  const { uca: liveUca } = createTestPrefrontal({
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
  const uca = new OffscreenPrefrontalUca();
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
    PrefrontalSignalType.SPEECH_FINISHED,
    { text: priorSetupSpeech, timestamp: Date.now() },
    'offscreen-assistant',
  );

  emitBusSignal(
    bus,
    PrefrontalSignalType.PIP_OPENED,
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
  const { uca } = createTestPrefrontal({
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

test('handleLlmIntent updates activeTaskAim, emits aim-updated before brain-turn, and clears on null', () => {
  const bus = new EventTarget();
  const uca = new OffscreenPrefrontalUca();
  const emittedOrder: string[] = [];
  let emittedAimValue: { aim: { description: string; context?: string } | null } | undefined;
  let emittedTurnValue: { aim?: { description: string }; limits?: { maxAttempts?: number } } | undefined;
  listenBusSignal<{ aim: { description: string; context?: string } | null }>(
    bus,
    PrefrontalSignalType.AIM_UPDATED,
    (value) => {
      emittedOrder.push(PrefrontalSignalType.AIM_UPDATED);
      emittedAimValue = value;
    },
  );
  listenBusSignal<{ aim?: { description: string }; limits?: { maxAttempts?: number } }>(
    bus,
    PrefrontalSignalType.BRAIN_TURN,
    (value) => {
      emittedOrder.push(PrefrontalSignalType.BRAIN_TURN);
      emittedTurnValue = value;
    },
  );
  uca.innervate(bus);

  (uca as unknown as { updateDisposition: (p: Partial<PrefrontalBody>) => void }).updateDisposition({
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

  emitBusSignal(bus, LlmSignalType.INTENT, {
    speech: 'Voy a abrir el primer anuncio.',
    brain: true,
    brainAim: 'Abrir la ficha del primer anuncio visible',
  });

  assert.deepEqual(emittedOrder, [
    PrefrontalSignalType.AIM_UPDATED,
    PrefrontalSignalType.BRAIN_TURN,
  ]);
  assert.equal(emittedAimValue?.aim?.description, 'Abrir la ficha del primer anuncio visible');
  assert.equal(emittedAimValue?.aim?.context, 'Idealista Madrid');
  assert.equal(emittedTurnValue?.aim?.description, 'Abrir la ficha del primer anuncio visible');
  assert.equal(emittedTurnValue?.limits?.maxAttempts, 6);

  emitBusSignal(bus, LlmSignalType.INTENT, {
    speech: 'Perfecto, lo dejamos.',
    brain: false,
    brainAim: null,
  });
  assert.equal(emittedAimValue?.aim, null);
  assert.equal(
    (uca as unknown as { body?: PrefrontalBody }).body?.activeTaskAim,
    null,
  );
  uca.denervate();
});

test('finalizeUserTurn clears isUserSpeaking and drains pendingBrainQueue on empty final turns', () => {
  const { uca, getBody } = createTestPrefrontal({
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
  assert.ok(PREFRONTAL_EXPLORE_RULES.context.includes('<personality_memory>'));
  assert.ok(PREFRONTAL_EXPLORE_RULES.context.includes('<learned_memory>'));
  assert.ok(PREFRONTAL_EXPLORE_RULES.context.includes('<episodic_memory>'));

  const { uca } = createTestPrefrontal({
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

test('back-to-back synchronous prefrontal.prepare and prefrontal.personality-synced emits llm.create-session only once', () => {
  const bus = new EventTarget();
  const uca = new OffscreenPrefrontalUca();
  let createSessionCount = 0;
  listenBusSignal(bus, LlmSignalType.CREATE_SESSION, () => {
    createSessionCount += 1;
  });
  uca.innervate(bus);

  emitBusSignal(
    bus,
    PrefrontalSignalType.PREPARE,
    { isExploring: true, language: 'es', timestamp: 100 },
    'offscreen-assistant',
  );
  emitBusSignal(
    bus,
    PrefrontalSignalType.PERSONALITY_SYNCED,
    {
      profile: { overrideTone: 'cercano', activeDirectives: ['Ir al grano'] },
      episodicMemory: 'Buscaba en Chamberí',
      learnedMemory: 'No repetir preguntas de presupuesto',
      timestamp: 101,
    },
    'offscreen-assistant',
  );

  assert.equal(createSessionCount, 1);
  const body = (uca as unknown as { body?: PrefrontalBody }).body;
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
    let prefrontalPrepareCount = 0;
    let hippocampusHydrateCount = 0;
    let cingulateConfigureCount = 0;

    listenBusSignal<Record<string, unknown>>(
      bus,
      PrefrontalSignalType.PERSONALITY_SYNCED,
      (value) => {
        personalitySyncedPayloads.push(value);
      },
    );
    listenBusSignal(bus, PrefrontalSignalType.PREPARE, () => {
      prefrontalPrepareCount += 1;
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
    const baselinePrepare = prefrontalPrepareCount;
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
    assert.equal(prefrontalPrepareCount, baselinePrepare);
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
  const { uca } = createTestPrefrontal({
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
  const { uca: invalidUca, getBody: getInvalidBody } = createTestPrefrontal({
    userName: '27',
  });
  (
    invalidUca as unknown as { handleRequirementsSynced: (sig: { value: unknown }) => void }
  ).handleRequirementsSynced({
    value: { userName: '27', hasSavedUserData: true },
  });
  assert.equal(getInvalidBody().userName, '27');
  const invalidCtxRaw = (
    invalidUca as unknown as { buildCurrentTurnContext: () => string }
  ).buildCurrentTurnContext();
  const invalidCtx = JSON.parse(invalidCtxRaw.split('\n')[1] ?? '{}') as Record<string, unknown>;
  assert.equal('userName' in invalidCtx, false);

  const { uca: cleanUca, getBody: getCleanBody } = createTestPrefrontal({});
  (
    cleanUca as unknown as { handleRequirementsSynced: (sig: { value: unknown }) => void }
  ).handleRequirementsSynced({
    value: { userName: '27', hasSavedUserData: true },
  });
  assert.equal(getCleanBody().userName, undefined);

  for (const validName of ['Milos', 'María', '太郎']) {
    (
      cleanUca as unknown as { handleRequirementsSynced: (sig: { value: unknown }) => void }
    ).handleRequirementsSynced({
      value: { userName: validName, hasSavedUserData: true },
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
      PrefrontalSignalType.REQUIREMENTS_SYNCED,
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

test('prefrontal.pip-closed emits llm.configure before llm.create-session and emits session-memory.reset-rotation via consolidated slots', () => {
  const bus = new EventTarget();
  const uca = new OffscreenPrefrontalUca();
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
    PrefrontalSignalType.PIP_CLOSED,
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
  const uca = new OffscreenPrefrontalUca();
  let appendedPayload: { content?: string; role?: string } | undefined;
  let confirmRotatedCount = 0;

  listenBusSignal<{ content?: string; role?: string }>(bus, LlmSignalType.APPEND, (value) => {
    appendedPayload = value;
  });
  listenBusSignal(bus, SessionMemorySignalType.CONFIRM_ROTATED, () => {
    confirmRotatedCount += 1;
  });

  uca.innervate(bus);

  (uca as unknown as { updateDisposition: (p: Partial<PrefrontalBody>) => void }).updateDisposition({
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
    (uca as unknown as { body?: PrefrontalBody }).body?.pendingSummaryInject,
    false,
  );

  uca.denervate();
});

test('handleLlmProgress, handleAppend, and handleSessionMemoryHydrated clear prior transient slots without replaying or dropping repeats', () => {
  const bus = new EventTarget();
  const uca = new OffscreenPrefrontalUca();
  let availableCount = 0;
  let progressCount = 0;
  let appendCount = 0;

  listenBusSignal(bus, PrefrontalSignalType.AVAILABLE, () => {
    availableCount += 1;
  });
  listenBusSignal(bus, PrefrontalSignalType.PROGRESS, () => {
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
    PrefrontalSignalType.APPEND,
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
    'offscreen-prefrontal:session-memory',
  );
  assert.equal(progressCount, 2);
  assert.equal(availableCount, afterStatusAvailable);
  assert.equal(appendCount, 1);

  const body = (uca as unknown as { body?: PrefrontalBody }).body;
  assert.equal(body?.availableResult, null);
  assert.equal(body?.progressResult, null);
  assert.equal(body?.pendingAppendPayload, null);

  uca.denervate();
});

test('OffscreenAssistantUca synchronous prefrontal.aim-updated + prefrontal.brain-turn burst does not replay prior voice, hearing, barge-in, or brain-completed slots', () => {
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
      prefrontalUserStream: 0,
      hearingFeedStream: 0,
      prefrontalCancel: 0,
      brainCancel: 0,
      prefrontalBrainCompleted: 0,
      hippocampusRecall: 0,
      brainTurn: 0,
    };

    listenBusSignal(bus, VoiceSignalType.STREAM, () => {
      counts.voiceStream += 1;
    });
    listenBusSignal(bus, HearingSignalType.START, () => {
      counts.hearingStart += 1;
    });
    listenBusSignal(bus, PrefrontalSignalType.USER_STREAM, () => {
      counts.prefrontalUserStream += 1;
    });
    listenBusSignal(bus, HearingSignalType.FEED_STREAM, () => {
      counts.hearingFeedStream += 1;
    });
    listenBusSignal(bus, PrefrontalSignalType.CANCEL, () => {
      counts.prefrontalCancel += 1;
    });
    listenBusSignal(bus, BrainSignalType.CANCEL, () => {
      counts.brainCancel += 1;
    });
    listenBusSignal(bus, PrefrontalSignalType.BRAIN_COMPLETED, () => {
      counts.prefrontalBrainCompleted += 1;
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
      PrefrontalSignalType.SPEECH_STREAM,
      {
        stream: new ReadableStream<string>({
          start(c) {
            c.enqueue('Hola');
            c.close();
          },
        }),
        timestamp: 3,
      },
      'offscreen-assistant:offscreen-prefrontal',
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
      PrefrontalSignalType.AIM_UPDATED,
      {
        aim: { description: 'Filtrar por 3 habitaciones', updatedAt: 10 },
        timestamp: 10,
      },
      'offscreen-assistant:offscreen-prefrontal',
    );
    emitBusSignal(
      bus,
      PrefrontalSignalType.BRAIN_TURN,
      {
        turnId: 'turn_burst_1',
        language: 'es',
        userMessage: 'Pon filtro de tres habitaciones',
        timestamp: 11,
      },
      'offscreen-assistant:offscreen-prefrontal',
    );

    assert.equal(counts.voiceStream, beforeBurst.voiceStream);
    assert.equal(counts.hearingStart, beforeBurst.hearingStart);
    assert.equal(counts.prefrontalUserStream, beforeBurst.prefrontalUserStream);
    assert.equal(counts.hearingFeedStream, beforeBurst.hearingFeedStream);
    assert.equal(counts.prefrontalCancel, beforeBurst.prefrontalCancel);
    assert.equal(counts.brainCancel, beforeBurst.brainCancel);
    assert.equal(counts.prefrontalBrainCompleted, beforeBurst.prefrontalBrainCompleted);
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

test('OffscreenAssistantUca synchronous prefrontal.aim-updated(null) + prefrontal.status-changed after brain.completed emits prefrontal.brain-completed only once', () => {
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

    listenBusSignal(bus, PrefrontalSignalType.BRAIN_COMPLETED, () => {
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
      PrefrontalSignalType.AIM_UPDATED,
      { aim: null, timestamp: 101 },
      'offscreen-assistant:offscreen-prefrontal',
    );
    emitBusSignal(
      bus,
      PrefrontalSignalType.STATUS_CHANGED,
      { status: 'thinking', timestamp: 102 },
      'offscreen-assistant:offscreen-prefrontal',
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

test('OffscreenPrefrontalUca.handleUserStream ignores an already-locked ReadableStream without throwing or emitting prefrontal.error', () => {
  const bus = new EventTarget();
  const uca = new OffscreenPrefrontalUca();
  let errorCount = 0;
  let llmStreamCount = 0;

  listenBusSignal(bus, PrefrontalSignalType.ERROR, () => {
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
      PrefrontalSignalType.USER_STREAM,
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
      PrefrontalSignalType.STATUS_CHANGED,
      { status: 'speaking', timestamp: 21 },
      'offscreen-assistant:offscreen-prefrontal',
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
      PrefrontalSignalType.AIM_UPDATED,
      { aim: { description: 'Buscar pisos', updatedAt: 23 }, timestamp: 23 },
      'offscreen-assistant:offscreen-prefrontal',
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
      PrefrontalSignalType.STATUS_CHANGED,
      { status: 'listening', timestamp: 40 },
      'offscreen-assistant:offscreen-prefrontal',
    );
    assert.equal(listeningSyncCount, beforeListeningTransition + 1);

    emitBusSignal(
      bus,
      PrefrontalSignalType.STATUS_CHANGED,
      { status: 'listening', timestamp: 41 },
      'offscreen-assistant:offscreen-prefrontal',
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
