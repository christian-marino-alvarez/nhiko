import assert from 'node:assert/strict';
import test from 'node:test';
import { BRAIN_PAGE_LOAD_SUMMARY_PURPOSE } from '@nhiko/uca-brain/constants';
import { SignalType as LlmSignalType } from '@nhiko/uca-llm/constants';
import {
  PIP_OPEN_GREETING_DIRECTIVE,
  SignalType as PrefrontalSignalType,
} from '../src/constants.mjs';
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
  assert.equal(getChatBody().pendingBrainTurnPayload, undefined);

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
  assert.equal(getBusyBody().pendingThinkPromptPayload, undefined);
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

test('handlePipClosed speaks localized farewell unless already muted', () => {
  const { uca, getBody } = createTestPrefrontal({ listenLanguage: 'en', isMuted: false });
  (uca as unknown as { handlePipClosed: (sig: { value: unknown }) => void }).handlePipClosed({
    value: { language: 'en', muted: false },
  });
  assert.equal(getBody().isPipClosed, true);
  assert.equal(getBody().status, 'speaking');
  assert.ok(getBody().pendingSpeakPayload?.text.includes('Explore'));

  const { uca: mutedUca, getBody: getMutedBody } = createTestPrefrontal({
    listenLanguage: 'es',
    isMuted: true,
  });
  (mutedUca as unknown as { handlePipClosed: (sig: { value: unknown }) => void }).handlePipClosed({
    value: { language: 'es', muted: true },
  });
  assert.equal(getMutedBody().status, 'waiting');
  assert.equal(getMutedBody().pendingSpeakPayload, undefined);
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
