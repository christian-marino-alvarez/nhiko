import assert from 'node:assert/strict';
import test from 'node:test';
import { BRAIN_PAGE_LOAD_SUMMARY_PURPOSE } from '@nhiko/uca-brain/constants';
import { OffscreenPrefrontalUca } from '../src/engine/offscreen.mjs';
import type { PrefrontalBody } from '../src/types.mjs';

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
