import assert from 'node:assert/strict';
import test from 'node:test';
import { SignalType as SemanticTurnSignalType } from '../../../capabilities/semantic-turn/src/constants.mjs';
import { SignalType as SileroVadSignalType } from '../../../capabilities/silero-vad/src/constants.mjs';
import { SignalType as SpeechRecognitionSignalType } from '../../../capabilities/speech-recognition/src/constants.mjs';
import { SignalType as HearingSignalType } from '../src/constants.mjs';
import { OffscreenHearingUca } from '../src/engine/offscreen.mjs';

function emitBusSignal(
  bus: EventTarget,
  property: string,
  value: unknown,
  source = 'offscreen-assistant',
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

function withBrowserMocks(fn: () => void): void {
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
    fn();
  } finally {
    if (hadChrome) {
      g.chrome = previousChrome;
    } else {
      delete g.chrome;
    }
    if (hadSpeechRec) {
      g.webkitSpeechRecognition = previousSpeechRec;
    } else {
      delete g.webkitSpeechRecognition;
    }
    if (hadWindow) {
      g.window = previousWindow;
    } else {
      delete g.window;
    }
  }
}

test('OffscreenHearingUca falls back to SpeechRecognition suspend/resume via feed-spoken when SileroVad emits error (vadActive: false)', () => {
  withBrowserMocks(() => {
    const bus = new EventTarget();
    const hearing = new OffscreenHearingUca();

    let suspendCount = 0;
    let cancelResumeCount = 0;
    let scheduleResumeCount = 0;
    let resumeCount = 0;
    const semanticConfigs: Array<{ isWebSpeechSuspended?: boolean }> = [];

    listenBusSignal(bus, SpeechRecognitionSignalType.SUSPEND, () => {
      suspendCount += 1;
    });
    listenBusSignal<{ isWebSpeechSuspended?: boolean }>(
      bus,
      SemanticTurnSignalType.CONFIGURE,
      (value) => {
        semanticConfigs.push(value);
      },
    );
    listenBusSignal(bus, SemanticTurnSignalType.CANCEL_RESUME, () => {
      cancelResumeCount += 1;
    });
    listenBusSignal(bus, SemanticTurnSignalType.SCHEDULE_RESUME, () => {
      scheduleResumeCount += 1;
    });
    listenBusSignal(bus, SpeechRecognitionSignalType.RESUME, () => {
      resumeCount += 1;
    });

    hearing.innervate(bus);

    emitBusSignal(
      bus,
      HearingSignalType.START,
      { lang: 'es', continuous: true },
      'offscreen-assistant',
    );
    emitBusSignal(
      bus,
      SileroVadSignalType.ERROR,
      { error: 'vad-unavailable', message: 'Microphone unavailable' },
      'offscreen-hearing:offscreen-silero-vad',
    );

    semanticConfigs.length = 0;

    emitBusSignal(
      bus,
      HearingSignalType.FEED_SPOKEN,
      { isSpeaking: true, text: 'Hola', timestamp: 100 },
      'offscreen-assistant',
    );

    assert.equal(suspendCount, 1);
    assert.equal(cancelResumeCount, 1);
    assert.equal(scheduleResumeCount, 0);
    assert.equal(
      semanticConfigs.some((cfg) => cfg.isWebSpeechSuspended === true),
      true,
    );

    emitBusSignal(
      bus,
      HearingSignalType.FEED_SPOKEN,
      { isSpeaking: false, text: 'Hola', timestamp: 200 },
      'offscreen-assistant',
    );

    assert.equal(scheduleResumeCount, 1);
    assert.equal(resumeCount, 0);

    emitBusSignal(
      bus,
      SemanticTurnSignalType.RESUME_READY,
      { timestamp: 250 },
      'offscreen-hearing:offscreen-semantic-turn',
    );

    assert.equal(resumeCount, 1);

    emitBusSignal(bus, HearingSignalType.STOP, {}, 'offscreen-assistant');
  });
});

test('OffscreenHearingUca ignores repeated feed-spoken { isSpeaking: false } while not speaking and not suspended', () => {
  withBrowserMocks(() => {
    const bus = new EventTarget();
    const hearing = new OffscreenHearingUca();

    let scheduleResumeCount = 0;
    listenBusSignal(bus, SemanticTurnSignalType.SCHEDULE_RESUME, () => {
      scheduleResumeCount += 1;
    });

    hearing.innervate(bus);

    emitBusSignal(
      bus,
      HearingSignalType.START,
      { lang: 'es', continuous: true },
      'offscreen-assistant',
    );
    emitBusSignal(
      bus,
      SileroVadSignalType.ERROR,
      { error: 'vad-unavailable', message: 'Microphone unavailable' },
      'offscreen-hearing:offscreen-silero-vad',
    );

    emitBusSignal(
      bus,
      HearingSignalType.FEED_SPOKEN,
      { isSpeaking: false, timestamp: 100 },
      'offscreen-assistant',
    );
    assert.equal(scheduleResumeCount, 0);

    emitBusSignal(
      bus,
      HearingSignalType.FEED_SPOKEN,
      { isSpeaking: true, timestamp: 150 },
      'offscreen-assistant',
    );
    emitBusSignal(
      bus,
      HearingSignalType.FEED_SPOKEN,
      { isSpeaking: false, timestamp: 200 },
      'offscreen-assistant',
    );
    assert.equal(scheduleResumeCount, 1);

    emitBusSignal(
      bus,
      SemanticTurnSignalType.RESUME_READY,
      { timestamp: 240 },
      'offscreen-hearing:offscreen-semantic-turn',
    );

    emitBusSignal(
      bus,
      HearingSignalType.FEED_SPOKEN,
      { isSpeaking: false, timestamp: 300 },
      'offscreen-assistant',
    );
    assert.equal(scheduleResumeCount, 1);

    emitBusSignal(bus, HearingSignalType.STOP, {}, 'offscreen-assistant');
  });
});

test('OffscreenHearingUca routes Half-Duplex through silero-vad.set-mode -> mode-changed without double suspend when vadActive is true', () => {
  withBrowserMocks(() => {
    const bus = new EventTarget();
    const hearing = new OffscreenHearingUca();

    const vadModes: Array<{ ttsActive?: boolean }> = [];
    const orderedEvents: string[] = [];
    let suspendCount = 0;
    let cancelResumeCount = 0;
    let scheduleResumeCount = 0;
    let resumeCount = 0;

    listenBusSignal<{ ttsActive?: boolean }>(bus, SileroVadSignalType.SET_MODE, (value) => {
      vadModes.push(value);
      orderedEvents.push(`set-mode:${Boolean(value?.ttsActive)}`);
    });
    listenBusSignal<{ ttsActive?: boolean }>(bus, SileroVadSignalType.MODE_CHANGED, (value) => {
      orderedEvents.push(`mode-changed:${Boolean(value?.ttsActive)}`);
    });
    listenBusSignal(bus, SpeechRecognitionSignalType.SUSPEND, () => {
      suspendCount += 1;
      orderedEvents.push('stt-suspend');
    });
    listenBusSignal(bus, SemanticTurnSignalType.CANCEL_RESUME, () => {
      cancelResumeCount += 1;
    });
    listenBusSignal(bus, SemanticTurnSignalType.SCHEDULE_RESUME, () => {
      scheduleResumeCount += 1;
      orderedEvents.push('schedule-resume');
    });
    listenBusSignal(bus, SpeechRecognitionSignalType.RESUME, () => {
      resumeCount += 1;
    });

    hearing.innervate(bus);

    emitBusSignal(
      bus,
      HearingSignalType.START,
      { lang: 'es', continuous: true },
      'offscreen-assistant',
    );
    emitBusSignal(
      bus,
      SileroVadSignalType.STARTED,
      { timestamp: 10 },
      'offscreen-hearing:offscreen-silero-vad',
    );

    emitBusSignal(
      bus,
      HearingSignalType.FEED_SPOKEN,
      { isSpeaking: true, text: 'Hola', timestamp: 20 },
      'offscreen-assistant',
    );
    assert.deepEqual(vadModes, [{ ttsActive: true }]);
    assert.equal(suspendCount, 1);
    assert.equal(cancelResumeCount, 1);
    assert.deepEqual(orderedEvents, [
      'set-mode:true',
      'mode-changed:true',
      'stt-suspend',
    ]);

    emitBusSignal(
      bus,
      SileroVadSignalType.MODE_CHANGED,
      { ttsActive: true, timestamp: 25 },
      'offscreen-hearing:offscreen-silero-vad',
    );
    assert.equal(suspendCount, 1);

    orderedEvents.length = 0;
    emitBusSignal(
      bus,
      HearingSignalType.FEED_SPOKEN,
      { isSpeaking: false, text: 'Hola', timestamp: 30 },
      'offscreen-assistant',
    );
    assert.deepEqual(vadModes, [{ ttsActive: true }, { ttsActive: false }]);
    assert.equal(scheduleResumeCount, 1);
    assert.deepEqual(orderedEvents, [
      'set-mode:false',
      'mode-changed:false',
      'schedule-resume',
    ]);

    emitBusSignal(
      bus,
      SemanticTurnSignalType.RESUME_READY,
      { timestamp: 40 },
      'offscreen-hearing:offscreen-semantic-turn',
    );
    assert.equal(resumeCount, 1);

    emitBusSignal(bus, HearingSignalType.STOP, {}, 'offscreen-assistant');
  });
});
