export const DEFAULT_CAPABILITY_ID = 'web-speech';
export const OFFSCREEN_CAPABILITY_ID = 'offscreen-web-speech';

export const __OFFSCREEN_REASONS__ = ['AUDIO_PLAYBACK'] as const;

export enum SignalType {
  SETUP = 'web-speech.setup',
  SETUP_COMPLETED = 'web-speech.setup-completed',
  STREAM = 'web-speech.stream',
  SPEAK = 'web-speech.speak',
  STOP = 'web-speech.stop',
  PAUSE = 'web-speech.pause',
  RESUME = 'web-speech.resume',
  VOICES = 'web-speech.voices',
  VOICES_RESULT = 'web-speech.voices.result',
  CHECK_SUITABILITY = 'web-speech.check-suitability',
  SUITABILITY = 'web-speech.suitability',
  STARTED = 'web-speech.started',
  SPOKEN = 'web-speech.spoken',
  STOPPED = 'web-speech.stopped',
  PAUSED = 'web-speech.paused',
  RESUMED = 'web-speech.resumed',
  ERROR = 'web-speech.error',
}

export const DEFAULT_LANG = 'es-ES';
export const DEFAULT_PREFERRED_VOICE = 'Google';
export const DEFAULT_RATE = 1.0;
export const DEFAULT_PITCH = 1.0;
export const DEFAULT_VOLUME = 1.0;
export const WATCHDOG_INTERVAL_MS = 250;
export const MIN_PHRASE_LENGTH_CHARS = 24;
export const MAX_PHRASE_LENGTH_CHARS = 120;

