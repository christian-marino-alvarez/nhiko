import assert from 'node:assert/strict';
import test from 'node:test';
import type { SpeechRecognitionSegmentEvent } from '@nhiko/capability-speech-recognition/types';
import {
  STT_WATCHDOG_MIN_UTTERANCE_MS,
  STT_WATCHDOG_POST_END_GRACE_MS,
  STT_WATCHDOG_SPEECH_MS,
  SignalType,
} from '../src/constants.mts';
import { OffscreenSemanticTurn } from '../src/engine/offscreen.mts';
import type {
  SemanticTurnTranscriptDelta,
  SemanticTurnWatchdogResumeResult,
} from '../src/types.mts';

interface ScheduledTimer {
  id: number;
  runAt: number;
  fn: () => void;
  cleared: boolean;
}

interface FakeClock {
  now: () => number;
  advance: (ms: number) => void;
  restore: () => void;
}

function installFakeClock(initialTime = 100_000): FakeClock {
  let currentTime = initialTime;
  let nextTimerId = 1;
  const timers: ScheduledTimer[] = [];

  const origDateNow = Date.now;
  const origSetTimeout = globalThis.setTimeout;
  const origClearTimeout = globalThis.clearTimeout;

  Date.now = () => currentTime;
  (globalThis as unknown as { setTimeout: unknown }).setTimeout = (
    fn: () => void,
    delayMs = 0,
  ): number => {
    const id = nextTimerId;
    nextTimerId += 1;
    timers.push({ id, runAt: currentTime + delayMs, fn, cleared: false });
    return id;
  };
  (globalThis as unknown as { clearTimeout: unknown }).clearTimeout = (id: number): void => {
    for (const timer of timers) {
      if (timer.id === id) {
        timer.cleared = true;
      }
    }
  };

  const advance = (ms: number): void => {
    const targetTime = currentTime + ms;
    let keepRunning = true;
    while (keepRunning) {
      const due = timers
        .filter((t) => !t.cleared && t.runAt <= targetTime)
        .sort((a, b) => a.runAt - b.runAt)[0];
      if (due) {
        due.cleared = true;
        currentTime = due.runAt;
        due.fn();
      } else {
        keepRunning = false;
      }
    }
    currentTime = targetTime;
  };

  return {
    now: () => currentTime,
    advance,
    restore: () => {
      Date.now = origDateNow;
      globalThis.setTimeout = origSetTimeout;
      globalThis.clearTimeout = origClearTimeout;
    },
  };
}

function emitSignal(bus: EventTarget, property: string, payload: unknown): void {
  bus.dispatchEvent(
    new CustomEvent(property, {
      detail: {
        property,
        source: 'test-harness',
        value: payload,
        timestamp: Date.now(),
      },
      bubbles: true,
    }),
  );
}

function listenSignal<T = unknown>(bus: EventTarget, type: string): T[] {
  const received: T[] = [];
  bus.addEventListener(type, (event) => {
    const detail = (event as CustomEvent<{ value?: unknown }>).detail;
    const value = detail?.value as { data?: T } | T | undefined;
    if (value && typeof value === 'object' && 'data' in value && value.data !== undefined) {
      received.push(value.data);
    } else if (value !== undefined) {
      received.push(value as T);
    }
  });
  return received;
}

test('vad-barge-in followed after >= 750ms by vad-speech-end with 0 STT segments emits watchdog-resume speech-ended-empty', () => {
  const clock = installFakeClock();
  const bus = new EventTarget();
  const capability = new OffscreenSemanticTurn();
  const watchdogEvents = listenSignal<SemanticTurnWatchdogResumeResult>(
    bus,
    SignalType.WATCHDOG_RESUME,
  );

  try {
    capability.innervate(bus);
    emitSignal(bus, SignalType.CONFIGURE, {
      isListening: true,
      isWebSpeechSuspended: true,
      lang: 'es-ES',
    });
    emitSignal(bus, SignalType.FEED_SPOKEN, {
      text: 'He encontrado varios pisos en Madrid',
      isSpeaking: true,
    });

    emitSignal(bus, SignalType.VAD_BARGE_IN, { timestamp: clock.now() });

    clock.advance(STT_WATCHDOG_MIN_UTTERANCE_MS + 50);
    emitSignal(bus, SignalType.VAD_SPEECH_END, { timestamp: clock.now() });

    clock.advance(STT_WATCHDOG_POST_END_GRACE_MS - 1);
    assert.equal(watchdogEvents.length, 0);

    clock.advance(1);
    assert.equal(watchdogEvents.length, 1);
    assert.equal(watchdogEvents[0]?.force, true);
    assert.equal(watchdogEvents[0]?.reason, 'speech-ended-empty');
  } finally {
    emitSignal(bus, SignalType.STOP, {});
    capability.denervate();
    clock.restore();
  }
});

test('vad-barge-in followed by real STT segment activity suppresses watchdog-resume', async () => {
  const clock = installFakeClock();
  const bus = new EventTarget();
  const capability = new OffscreenSemanticTurn();
  const watchdogEvents = listenSignal<SemanticTurnWatchdogResumeResult>(
    bus,
    SignalType.WATCHDOG_RESUME,
  );
  const streamOutputs = listenSignal<{
    stream: ReadableStream<SemanticTurnTranscriptDelta>;
    lang: string;
  }>(bus, SignalType.STREAM);

  let rawController: ReadableStreamDefaultController<SpeechRecognitionSegmentEvent> | null = null;
  const rawStream = new ReadableStream<SpeechRecognitionSegmentEvent>({
    start(controller) {
      rawController = controller;
    },
  });

  let cleanReader: ReadableStreamDefaultReader<SemanticTurnTranscriptDelta> | null = null;

  try {
    capability.innervate(bus);
    emitSignal(bus, SignalType.CONFIGURE, {
      isListening: true,
      isWebSpeechSuspended: true,
      lang: 'es-ES',
    });
    emitSignal(bus, SignalType.ATTACH_STREAM, {
      stream: rawStream,
      lang: 'es-ES',
    });
    assert.equal(streamOutputs.length, 1);
    cleanReader = streamOutputs[0].stream.getReader();

    emitSignal(bus, SignalType.FEED_SPOKEN, {
      text: 'He encontrado varios pisos en Madrid',
      isSpeaking: true,
    });

    emitSignal(bus, SignalType.VAD_BARGE_IN, { timestamp: clock.now() });
    const bargeInDelta = await cleanReader.read();
    assert.equal(bargeInDelta.done, false);

    clock.advance(250);
    assert.ok(rawController);
    rawController.enqueue({
      kind: 'segment',
      final: '',
      interim: 'busca en valencia',
      hasFinal: false,
      timestamp: clock.now(),
    });
    const speechDelta = await cleanReader.read();
    assert.equal(speechDelta.done, false);

    clock.advance(STT_WATCHDOG_MIN_UTTERANCE_MS);
    emitSignal(bus, SignalType.VAD_SPEECH_END, { timestamp: clock.now() });

    clock.advance(STT_WATCHDOG_POST_END_GRACE_MS + STT_WATCHDOG_SPEECH_MS);
    assert.equal(watchdogEvents.length, 0);
  } finally {
    await cleanReader?.cancel().catch(() => undefined);
    emitSignal(bus, SignalType.STOP, {});
    capability.denervate();
    clock.restore();
  }
});
