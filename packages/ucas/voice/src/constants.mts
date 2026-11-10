export const DEFAULT_UCA_ID = 'voice';
export const OFFSCREEN_UCA_ID = 'offscreen-voice';

export const __OFFSCREEN_REASONS__ = ['AUDIO_PLAYBACK'] as const;

export enum VoiceDriver {
  WEB_SPEECH = 'web-speech',
}

export const DEFAULT_VOICE_DRIVER = VoiceDriver.WEB_SPEECH;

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
  SPOKEN = 'voice.spoken',
  STOPPED = 'voice.stopped',
  PAUSED = 'voice.paused',
  RESUMED = 'voice.resumed',
  ERROR = 'voice.error',
}

export const DEFAULT_LANG = 'es-ES';
export const DEFAULT_PREFERRED_VOICE = 'Google';
export const DEFAULT_RATE = 1.0;
export const DEFAULT_PITCH = 1.0;
export const DEFAULT_VOLUME = 1.0;

