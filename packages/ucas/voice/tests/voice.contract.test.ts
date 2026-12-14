import assert from 'node:assert/strict';
import test from 'node:test';
import { DispositionSignal } from '@christian-marino-alvarez/uca-core';
import { SignalType as PiperSignalType } from '@nhiko/capability-piper/constants';
import { SignalType as WebSpeechSignalType } from '@nhiko/capability-web-speech/constants';
import { SignalType as VoiceSignalType } from '../src/constants.mjs';
import { OffscreenVoiceUca } from '../src/engine/offscreen.mjs';
import { voiceBodySchema } from '../src/schema.mjs';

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

test('voiceBodySchema accepts null for transient output slots', () => {
  const parsed = voiceBodySchema.safeParse({
    driver: 'piper',
    lang: 'es',
    rate: 1,
    pitch: 1,
    volume: 1,
    speaking: false,
    paused: false,
    pendingSpeakingPayload: null,
    lastSpoken: null,
    lastStopped: null,
    lastDriverError: null,
  });
  assert.equal(parsed.success, true);
});

test('OffscreenVoiceUca clears transient output slots across transitions and emits speaking/spoken/stopped/error via @onDispositionPresent without stale replay', () => {
  const voice = new OffscreenVoiceUca();
  voice.innervate();

  const speakingEvents: unknown[] = [];
  const spokenEvents: Array<{ text: string }> = [];
  const stoppedEvents: Array<{ timestamp: number }> = [];
  const errorEvents: Array<{ error: string; code?: string }> = [];

  listenSignal(voice, VoiceSignalType.SPEAKING, (v) => speakingEvents.push(v));
  listenSignal<{ text: string }>(voice, VoiceSignalType.SPOKEN, (v) => spokenEvents.push(v));
  listenSignal<{ timestamp: number }>(voice, VoiceSignalType.STOPPED, (v) => stoppedEvents.push(v));
  listenSignal<{ error: string; code?: string }>(voice, VoiceSignalType.ERROR, (v) =>
    errorEvents.push(v),
  );

  // 1. Piper speaking sets pendingSpeakingPayload and clears sibling output slots
  emitSignal(voice, PiperSignalType.SPEAKING, {}, 'offscreen-voice:piper');
  assert.equal(speakingEvents.length, 1);
  assert.ok(voice.body?.pendingSpeakingPayload);
  assert.equal(voice.body?.lastSpoken, null);
  assert.equal(voice.body?.lastStopped, null);
  assert.equal(voice.body?.lastDriverError, null);

  // 2. Piper stopped clears pendingSpeakingPayload and sets lastStopped
  emitSignal(
    voice,
    PiperSignalType.STOPPED,
    { timestamp: 100 },
    'offscreen-voice:piper',
  );
  assert.equal(stoppedEvents.length, 1);
  assert.equal(voice.body?.pendingSpeakingPayload, null);
  assert.deepEqual(voice.body?.lastStopped, { timestamp: 100 });

  // 3. Piper spoken clears lastStopped to null and sets lastSpoken
  emitSignal(
    voice,
    PiperSignalType.SPEAKING,
    {},
    'offscreen-voice:piper',
  );
  assert.equal(speakingEvents.length, 2);
  assert.equal(voice.body?.lastStopped, null);

  emitSignal(
    voice,
    PiperSignalType.SPOKEN,
    { text: 'Hola', lang: 'es', durationMs: 300, timestamp: 200 },
    'offscreen-voice:piper',
  );
  assert.equal(spokenEvents.length, 1);
  assert.equal(voice.body?.pendingSpeakingPayload, null);
  assert.equal(voice.body?.lastStopped, null);
  assert.equal(voice.body?.lastSpoken?.text, 'Hola');

  // 4. WebSpeech driver error clears lastSpoken/lastStopped/pendingSpeakingPayload and sets lastDriverError
  emitSignal(
    voice,
    WebSpeechSignalType.ERROR,
    { error: 'synth-failed', code: 'tts_err' },
    'offscreen-voice:offscreen-web-speech',
  );
  assert.equal(errorEvents.length, 1);
  assert.equal(voice.body?.lastSpoken, null);
  assert.equal(voice.body?.lastStopped, null);
  assert.equal(voice.body?.pendingSpeakingPayload, null);
  assert.equal(voice.body?.lastDriverError?.code, 'tts_err');

  // 5. Next speaking clears lastDriverError to null; parent syncCatalog with clean snapshot does NOT replay stopped/spoken/error
  emitSignal(voice, PiperSignalType.SPEAKING, {}, 'offscreen-voice:piper');
  assert.equal(speakingEvents.length, 3);
  assert.equal(voice.body?.lastDriverError, null);

  const cleanSnapshot = { ...(voice.body ?? {}) };
  emitSignal(
    voice,
    PiperSignalType.STOPPED,
    { timestamp: 300 },
    'offscreen-voice:piper',
  );
  assert.equal(stoppedEvents.length, 2);

  // Simulate post-clear DispositionSignal.UPDATE from parent syncCatalog
  emitSignal(
    voice,
    DispositionSignal.UPDATE,
    { aim: { body: { ...cleanSnapshot, pendingSpeakingPayload: null } } },
    'offscreen-assistant',
  );
  assert.equal(speakingEvents.length, 3);
  assert.equal(spokenEvents.length, 1);
  assert.equal(stoppedEvents.length, 2);
  assert.equal(errorEvents.length, 1);

  voice.denervate();
});
