import assert from 'node:assert/strict';
import test from 'node:test';
import type { SpeechRecognitionSegmentEvent } from '@nhiko/capability-speech-recognition/types';
import {
  POST_WATCHDOG_SINGLE_WORD_HOLD_MS,
  STT_WATCHDOG_MIN_UTTERANCE_MS,
  STT_WATCHDOG_POST_END_GRACE_MS,
  SignalType,
} from '../src/constants.mts';
import { OffscreenSemanticTurn } from '../src/engine/offscreen.mts';
import { TurnAccumulatorTransformer, type CleanSegmentEvent } from '../src/pipeline.mts';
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

function createAccumulatorHarness() {
  const emitted: SemanticTurnTranscriptDelta[] = [];
  const sealed: string[] = [];
  const accumulator = new TurnAccumulatorTransformer({
    canSeal: () => true,
    onAnalyze: () => undefined,
    onTurnSealed: (candidate) => sealed.push(candidate),
  });
  const controller = {
    enqueue: (chunk: SemanticTurnTranscriptDelta) => {
      emitted.push(chunk);
    },
  } as unknown as TransformStreamDefaultController<SemanticTurnTranscriptDelta>;
  accumulator.start(controller);
  return { accumulator, emitted, sealed };
}

function cleanSegment(
  final: string,
  interim: string,
  timestamp: number,
): Extract<CleanSegmentEvent, { kind: 'clean' }> {
  return {
    kind: 'clean',
    final,
    interim,
    hasFinal: final.length > 0,
    bargeIn: false,
    timestamp,
  };
}

test('unfinalized 1-word <=3-letter interim inside post-watchdog window is held >= 1200ms and dropped if never finalized', () => {
  const clock = installFakeClock();
  const { accumulator, emitted, sealed } = createAccumulatorHarness();

  try {
    accumulator.notifyWatchdogResume(clock.now());
    clock.advance(50);

    accumulator.transform(cleanSegment('', 'qu', clock.now()));
    accumulator.setPhysicalSpeechActive(false);
    // Even if semantic worker recommends 450ms, post-watchdog single-word hold keeps >= 1200ms
    accumulator.applyDebounceRecommendation(450);

    clock.advance(POST_WATCHDOG_SINGLE_WORD_HOLD_MS - 1);
    assert.equal(
      emitted.some((chunk) => chunk.isFinal),
      false,
      'Must hold single-word interim for at least 1200ms inside post-watchdog window',
    );

    clock.advance(1);
    assert.equal(
      emitted.some((chunk) => chunk.isFinal),
      false,
      'Unfinalized <=3-letter single-word interim inside post-watchdog window must drop cleanly',
    );
    assert.equal(sealed.length, 0);
  } finally {
    accumulator.flush();
    clock.restore();
  }
});

test('finalized short reply outside post-watchdog window seals quickly <= 500ms', () => {
  const clock = installFakeClock();
  const { accumulator, emitted, sealed } = createAccumulatorHarness();

  try {
    accumulator.transform(cleanSegment('sí', '', clock.now()));
    accumulator.setPhysicalSpeechActive(false);

    clock.advance(500);
    const finals = emitted.filter((chunk) => chunk.isFinal);
    assert.equal(finals.length, 1);
    assert.equal(finals[0]?.accumulated, 'sí');
    assert.deepEqual(sealed, ['sí']);
  } finally {
    accumulator.flush();
    clock.restore();
  }
});

test('unfinalized 1-word interim outside post-watchdog window is NOT fast-sealed in 450ms', () => {
  const clock = installFakeClock();
  const { accumulator, emitted } = createAccumulatorHarness();

  try {
    accumulator.transform(cleanSegment('', 'madrid', clock.now()));
    accumulator.setPhysicalSpeechActive(false);

    clock.advance(500);
    assert.equal(
      emitted.some((chunk) => chunk.isFinal),
      false,
      'Unfinalized interim-only preview must never fast-seal in <= 500ms',
    );

    clock.advance(1350);
    const finals = emitted.filter((chunk) => chunk.isFinal);
    assert.equal(finals.length, 1);
    assert.equal(finals[0]?.accumulated, 'madrid');
  } finally {
    accumulator.flush();
    clock.restore();
  }
});

test('continuation speech within POST_WATCHDOG_SINGLE_WORD_HOLD_MS merges cleanly into a single turn', () => {
  const clock = installFakeClock();
  const { accumulator, emitted, sealed } = createAccumulatorHarness();

  try {
    accumulator.notifyWatchdogResume(clock.now());
    clock.advance(80);

    accumulator.transform(cleanSegment('', 'qu', clock.now()));
    clock.advance(700);

    assert.equal(
      emitted.some((chunk) => chunk.isFinal),
      false,
    );

    accumulator.transform(cleanSegment('quiero pisos en madrid', '', clock.now()));
    clock.advance(900);

    const finals = emitted.filter((chunk) => chunk.isFinal);
    assert.equal(finals.length, 1);
    assert.equal(finals[0]?.accumulated, 'quiero pisos en madrid');
    assert.deepEqual(sealed, ['quiero pisos en madrid']);
  } finally {
    accumulator.flush();
    clock.restore();
  }
});

test('OffscreenSemanticTurn propagates watchdog-resume window across attach-stream recycle', async () => {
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

  let controller2: ReadableStreamDefaultController<SpeechRecognitionSegmentEvent> | null = null;
  const rawStream1 = new ReadableStream<SpeechRecognitionSegmentEvent>();
  const rawStream2 = new ReadableStream<SpeechRecognitionSegmentEvent>({
    start(controller) {
      controller2 = controller;
    },
  });
  let reader2: ReadableStreamDefaultReader<SemanticTurnTranscriptDelta> | null = null;

  try {
    capability.innervate(bus);
    emitSignal(bus, SignalType.CONFIGURE, {
      isListening: true,
      isWebSpeechSuspended: false,
      lang: 'es-ES',
    });
    emitSignal(bus, SignalType.ATTACH_STREAM, { stream: rawStream1, lang: 'es-ES' });

    emitSignal(bus, SignalType.VAD_SPEECH_START, { timestamp: clock.now() });
    clock.advance(STT_WATCHDOG_MIN_UTTERANCE_MS + 50);
    emitSignal(bus, SignalType.VAD_SPEECH_END, { timestamp: clock.now() });
    clock.advance(STT_WATCHDOG_POST_END_GRACE_MS);

    assert.equal(watchdogEvents.length, 1);

    // Simulate SpeechRecognition recycle attaching a fresh stream right after watchdog-resume
    clock.advance(50);
    emitSignal(bus, SignalType.ATTACH_STREAM, { stream: rawStream2, lang: 'es-ES' });
    assert.equal(streamOutputs.length, 2);
    reader2 = streamOutputs[1].stream.getReader();

    assert.ok(controller2);
    controller2.enqueue({
      kind: 'segment',
      final: '',
      interim: 'bu',
      hasFinal: false,
      timestamp: clock.now(),
    });
    const previewDelta = await reader2.read();
    assert.equal(previewDelta.value?.isFinal, false);
    assert.equal(previewDelta.value?.preview, 'bu');

    clock.advance(POST_WATCHDOG_SINGLE_WORD_HOLD_MS - 1);
    clock.advance(650);
    controller2.close();
    const endRead = await reader2.read();
    assert.equal(endRead.done, true);
  } finally {
    await reader2?.cancel().catch(() => undefined);
    emitSignal(bus, SignalType.STOP, {});
    capability.denervate();
    clock.restore();
  }
});
