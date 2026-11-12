export const DEFAULT_UCA_ID = 'voice';
export const OFFSCREEN_UCA_ID = 'offscreen-voice';

export const __OFFSCREEN_REASONS__ = ['AUDIO_PLAYBACK'] as const;

export enum VoiceDriver {
  /** Piper VITS en WASM con la voz propia de Nhiko, 100% local (Offscreen). */
  PIPER = 'piper',
  /** Web Speech API con voces locales del sistema; respaldo si Piper no está disponible. */
  WEB_SPEECH = 'web-speech',
}

/** Driver por defecto en Offscreen: síntesis local con Piper. */
export const DEFAULT_VOICE_DRIVER = VoiceDriver.PIPER;
/** Las páginas no pueden reproducir Piper (solo Offscreen), por lo que usan Web Speech. */
export const PAGES_VOICE_DRIVER = VoiceDriver.WEB_SPEECH;
/** Identificador de voz que se reporta cuando habla Piper. */
export const PIPER_VOICE_LABEL = 'nhiko-piper';

export enum SignalType {
  SETUP = 'voice.setup',
  SETUP_COMPLETED = 'voice.setup-completed',
  STREAM = 'voice.stream',
  SPEAK = 'voice.speak',
  STOP = 'voice.stop',
  PAUSE = 'voice.pause',
  RESUME = 'voice.resume',
  CHECK_SUITABILITY = 'voice.check-suitability',
  SUITABILITY = 'voice.suitability',
  SPEAKING = 'voice.speaking',
  SPOKEN = 'voice.spoken',
  STOPPED = 'voice.stopped',
  PAUSED = 'voice.paused',
  RESUMED = 'voice.resumed',
  ERROR = 'voice.error',
}

export const DEFAULT_LANG = 'es-ES';
export const DEFAULT_PREFERRED_VOICE = 'Google';
export const DEFAULT_RATE = 0.92;
export const DEFAULT_PITCH = 1.0;
export const DEFAULT_VOLUME = 1.0;

