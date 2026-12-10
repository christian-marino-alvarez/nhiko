import assert from 'node:assert/strict';
import test from 'node:test';
import { SignalType as AssistantSignalType } from '@nhiko/uca-assistant/constants';
import { SetupStatus } from '@nhiko/uca-setup/constants';
import {
  AppAssistantAction,
  INITIAL_SETUP_INTRO_SPEECH_BY_LANGUAGE,
} from '../src/constants.mjs';
import { PageAppUca } from '../src/pages/index.mjs';
import type { PageBody } from '../src/types.mjs';

function createTestPageApp(initial: Partial<PageBody> = {}): {
  app: PageAppUca;
  getBody: () => PageBody;
  pulsed: Array<{ signal: string; value: unknown; target?: string }>;
  dispatchDecorators: (prev: PageBody, next: PageBody) => void;
} {
  const app = new PageAppUca();
  let state: PageBody = {
    language: 'es',
    step: 'setup',
    lastSetupAction: 'start-download',
    ...initial,
  };
  const pulsed: Array<{ signal: string; value: unknown; target?: string }> = [];

  Object.defineProperty(app, 'body', {
    get: () => state,
    configurable: true,
  });
  (
    app as unknown as {
      pulse: (signal: string, value: unknown, target?: string) => void;
    }
  ).pulse = (signal, value, target) => {
    pulsed.push({ signal, value, target });
  };

  const dispatchDecorators = (prev: PageBody, next: PageBody): void => {
    const internal = app as unknown as {
      onDownloadingModelTrigger: () => void;
      onInitialIntroSpeechRequested: (p: { text: string; timestamp: number }) => void;
      onPendingAssistantThink: (p: { action: string; timestamp: number }) => void;
    };
    if (prev.isDownloadingModel !== true && next.isDownloadingModel === true) {
      internal.onDownloadingModelTrigger();
    }
    if (next.pendingInitialIntroSpeech && next.pendingInitialIntroSpeech !== prev.pendingInitialIntroSpeech) {
      internal.onInitialIntroSpeechRequested(next.pendingInitialIntroSpeech);
    }
    if (next.pendingAssistantThink && next.pendingAssistantThink !== prev.pendingAssistantThink) {
      internal.onPendingAssistantThink(next.pendingAssistantThink);
    }
  };

  (
    app as unknown as { updateDisposition: (patch: Partial<PageBody>) => void }
  ).updateDisposition = (patch) => {
    const prev = state;
    state = { ...state, ...patch };
    dispatchDecorators(prev, state);
  };

  return { app, getBody: () => state, pulsed, dispatchDecorators };
}

test('Scenario 1 (Fast ready / cached model): Step 1 intro speaks on download, defers MODEL_READY until spoken, avoids premature MODEL_AVAILABLE, and completes cleanly', () => {
  const { app, getBody, pulsed } = createTestPageApp({
    language: 'en',
    step: 'setup',
    lastSetupAction: 'start-download',
    hasIntroduced: false,
    resumeFromMicStep: false,
  });

  const internal = app as unknown as {
    handleAssistantAvailable: (sig: { value: unknown }) => void;
    handleAssistantReady: (sig: { value: unknown }) => void;
    handleAssistantSpeaking: (sig: { value: unknown }) => void;
    handleAssistantSpoken: (sig: { value: unknown }) => void;
  };

  // 1) assistant.available -> assistant.download then assistant.speak (localized intro)
  internal.handleAssistantAvailable({ value: { available: true } });
  assert.equal(getBody().isDownloadingModel, true);
  assert.equal(getBody().isSpeakingInitialIntro, true);
  assert.deepEqual(
    pulsed.map((entry) => entry.signal),
    [AssistantSignalType.DOWNLOAD, AssistantSignalType.SPEAK],
  );
  assert.deepEqual(pulsed[1]?.value, { text: INITIAL_SETUP_INTRO_SPEECH_BY_LANGUAGE.en });

  // 2) assistant.ready arrives while intro is still speaking -> defers MODEL_READY in queuedInitialThink
  internal.handleAssistantReady({ value: {} });
  assert.equal(getBody().modelReady, true);
  assert.equal(getBody().queuedInitialThink?.action, AppAssistantAction.MODEL_READY);
  assert.equal(getBody().pendingAssistantThink, null);
  assert.equal(
    pulsed.filter((entry) => entry.signal === AssistantSignalType.THINK).length,
    0,
  );

  // 3) assistant.speaking during intro does NOT flip setupStatus to MODEL_AVAILABLE
  internal.handleAssistantSpeaking({ value: {} });
  assert.notEqual(getBody().setupStatus, SetupStatus.MODEL_AVAILABLE);

  // 4) assistant.spoken (intro finishes) -> flushes MODEL_READY via assistant.think
  internal.handleAssistantSpoken({ value: {} });
  assert.equal(getBody().isSpeakingInitialIntro, false);
  assert.equal(getBody().queuedInitialThink, null);
  assert.equal(getBody().pendingAssistantThink?.action, AppAssistantAction.MODEL_READY);
  const thinkPulses = pulsed.filter((entry) => entry.signal === AssistantSignalType.THINK);
  assert.equal(thinkPulses.length, 1);

  // 5) assistant.speaking (MODEL_READY speech) -> sets SetupStatus.MODEL_AVAILABLE
  internal.handleAssistantSpeaking({ value: {} });
  assert.equal(getBody().setupStatus, SetupStatus.MODEL_AVAILABLE);

  // 6) assistant.spoken (MODEL_READY finishes) -> marks stepModelDone + hasIntroduced + MODEL_SPOKEN
  internal.handleAssistantSpoken({ value: {} });
  assert.equal(getBody().stepModelDone, true);
  assert.equal(getBody().hasIntroduced, true);
  assert.equal(getBody().setupStatus, SetupStatus.MODEL_SPOKEN);
});

test('Scenario 2 (Slow download / first install): intro finishing before modelReady clears isSpeakingInitialIntro without deadlock and ready immediately triggers MODEL_READY', () => {
  const { app, getBody, pulsed } = createTestPageApp({
    language: 'es',
    step: 'setup',
    lastSetupAction: 'start-download',
    hasIntroduced: false,
    resumeFromMicStep: false,
  });

  const internal = app as unknown as {
    handleAssistantAvailable: (sig: { value: unknown }) => void;
    handleAssistantSpeaking: (sig: { value: unknown }) => void;
    handleAssistantSpoken: (sig: { value: unknown }) => void;
    handleAssistantReady: (sig: { value: unknown }) => void;
  };

  // 1) Start download + intro speak
  internal.handleAssistantAvailable({ value: { available: true } });
  assert.equal(getBody().isSpeakingInitialIntro, true);
  assert.equal(pulsed[1]?.signal, AssistantSignalType.SPEAK);
  assert.deepEqual(pulsed[1]?.value, { text: INITIAL_SETUP_INTRO_SPEECH_BY_LANGUAGE.es });

  // 2) Intro speaks and finishes while modelReady is still false
  internal.handleAssistantSpeaking({ value: {} });
  internal.handleAssistantSpoken({ value: {} });
  assert.equal(getBody().isSpeakingInitialIntro, false);
  assert.equal(getBody().queuedInitialThink, null);
  assert.equal(getBody().pendingAssistantThink, null);
  assert.equal(
    pulsed.filter((entry) => entry.signal === AssistantSignalType.THINK).length,
    0,
  );

  // 3) Later model download completes -> assistant.ready dispatches MODEL_READY immediately
  internal.handleAssistantReady({ value: {} });
  assert.equal(getBody().modelReady, true);
  assert.equal(getBody().queuedInitialThink, null);
  assert.equal(getBody().pendingAssistantThink?.action, AppAssistantAction.MODEL_READY);
  assert.equal(
    pulsed.filter((entry) => entry.signal === AssistantSignalType.THINK).length,
    1,
  );
});

test('Scenario 3 (TTS error recovery & step transition cleanup): assistant.error and continue-step2/explore clear isSpeakingInitialIntro and queuedInitialThink', () => {
  const { app, getBody } = createTestPageApp({
    step: 'setup',
    isSpeakingInitialIntro: true,
    queuedInitialThink: { action: AppAssistantAction.MODEL_READY, timestamp: 10 },
  });

  const internal = app as unknown as {
    handleAssistantError: (sig: { value: unknown }) => void;
    handleSetupEvent: (sig: { value: unknown }) => void;
  };

  internal.handleAssistantError({ value: { message: 'tts error' } });
  assert.equal(getBody().isSpeakingInitialIntro, false);
  assert.equal(getBody().queuedInitialThink, null);

  // Verify continue-step2 clears stale flags too
  (
    app as unknown as { updateDisposition: (patch: Partial<PageBody>) => void }
  ).updateDisposition({
    isSpeakingInitialIntro: true,
    queuedInitialThink: { action: AppAssistantAction.MODEL_READY, timestamp: 20 },
  });
  internal.handleSetupEvent({ value: { action: 'continue-step2' } });
  assert.equal(getBody().isSpeakingInitialIntro, false);
  assert.equal(getBody().queuedInitialThink, null);

  // Verify explore transition clears stale flags too
  (
    app as unknown as { updateDisposition: (patch: Partial<PageBody>) => void }
  ).updateDisposition({
    isSpeakingInitialIntro: true,
    queuedInitialThink: { action: AppAssistantAction.MODEL_READY, timestamp: 30 },
  });
  internal.handleSetupEvent({ value: { action: 'explore' } });
  assert.equal(getBody().isSpeakingInitialIntro, false);
  assert.equal(getBody().queuedInitialThink, null);
});

test('Scenario 4 (Reload/Explore & resumeFromMicStep): never emits hardcoded assistant.speak intro', () => {
  // 1) Reload / Explore warmup
  const { app: exploreApp, getBody: getExploreBody, pulsed: explorePulsed } = createTestPageApp({
    step: 'explore',
    isExploring: true,
    hasIntroduced: true,
    exploreWarmupPhase: 'configuring',
    lastSetupAction: undefined,
  });
  (
    exploreApp as unknown as { handleAssistantAvailable: (sig: { value: unknown }) => void }
  ).handleAssistantAvailable({ value: { available: true } });
  assert.equal(getExploreBody().exploreWarmupPhase, 'preparing');
  assert.equal(getExploreBody().pendingInitialIntroSpeech, null);
  assert.equal(
    explorePulsed.filter((entry) => entry.signal === AssistantSignalType.SPEAK).length,
    0,
  );

  // Defense-in-depth decorator guard blocks speak if step === 'explore' or isExploring === true
  (
    exploreApp as unknown as {
      onInitialIntroSpeechRequested: (p: { text: string; timestamp: number }) => void;
    }
  ).onInitialIntroSpeechRequested({ text: 'should not speak', timestamp: 1 });
  assert.equal(
    explorePulsed.filter((entry) => entry.signal === AssistantSignalType.SPEAK).length,
    0,
  );

  // 2) resumeFromMicStep: true
  const { app: resumeApp, getBody: getResumeBody, pulsed: resumePulsed } = createTestPageApp({
    step: 'setup',
    lastSetupAction: 'start-download',
    resumeFromMicStep: true,
    hasIntroduced: false,
  });
  (
    resumeApp as unknown as { handleAssistantAvailable: (sig: { value: unknown }) => void }
  ).handleAssistantAvailable({ value: { available: true } });
  assert.equal(getResumeBody().isDownloadingModel, true);
  assert.equal(getResumeBody().isSpeakingInitialIntro, undefined);
  assert.equal(getResumeBody().pendingInitialIntroSpeech, null);
  assert.equal(
    resumePulsed.filter((entry) => entry.signal === AssistantSignalType.SPEAK).length,
    0,
  );
});
