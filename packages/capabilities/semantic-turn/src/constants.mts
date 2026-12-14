export const __ID__ = 'semantic-turn';
export const OFFSCREEN_ID = 'offscreen-semantic-turn';

export const AIM =
  'Encapsulate echo cancellation, semantic turn accumulation, Web Worker endpointing, and VAD-to-STT watchdog/reverb timers as a pure leaf Capability';

export const SignalType = {
  CONFIGURE: 'semantic-turn.configure',
  ATTACH_STREAM: 'semantic-turn.attach-stream',
  FEED_STREAM: 'semantic-turn.feed-stream',
  FEED_SPOKEN: 'semantic-turn.feed-spoken',
  VAD_SPEECH_START: 'semantic-turn.vad-speech-start',
  VAD_SPEECH_END: 'semantic-turn.vad-speech-end',
  VAD_BARGE_IN: 'semantic-turn.vad-barge-in',
  SCHEDULE_RESUME: 'semantic-turn.schedule-resume',
  CANCEL_RESUME: 'semantic-turn.cancel-resume',
  STOP: 'semantic-turn.stop',
  STREAM: 'semantic-turn.stream',
  RESUME_READY: 'semantic-turn.resume-ready',
  WATCHDOG_RESUME: 'semantic-turn.watchdog-resume',
} as const;

export const DataType = {
  CONFIGURE_PAYLOAD: 'semantic-turn.configure.payload',
  ATTACH_STREAM_PAYLOAD: 'semantic-turn.attach-stream.payload',
  FEED_STREAM_PAYLOAD: 'semantic-turn.feed-stream.payload',
  FEED_SPOKEN_PAYLOAD: 'semantic-turn.feed-spoken.payload',
  VAD_SPEECH_EVENT_PAYLOAD: 'semantic-turn.vad-speech-event.payload',
  SCHEDULE_RESUME_PAYLOAD: 'semantic-turn.schedule-resume.payload',
  EMPTY_PAYLOAD: 'semantic-turn.empty.payload',
  STREAM_RESULT: 'semantic-turn.stream.result',
  RESUME_READY_RESULT: 'semantic-turn.resume-ready.result',
  WATCHDOG_RESUME_RESULT: 'semantic-turn.watchdog-resume.result',
} as const;

export const DEFAULT_LANGUAGE = 'es-ES';
export const REVERB_TAIL_SETTLE_MS = 40;
export const STT_WATCHDOG_SPEECH_MS = 3200;
export const STT_WATCHDOG_MIN_UTTERANCE_MS = 750;
export const STT_WATCHDOG_POST_END_GRACE_MS = 600;
export const STT_WATCHDOG_COOLDOWN_MS = 4000;
export const POST_WATCHDOG_SETTLE_MS = 2500;
export const POST_WATCHDOG_SINGLE_WORD_HOLD_MS = 1200;
export const HESITATION_FILLER_HOLD_MS = 1400;
export const PURE_HESITATION_FILLER_PATTERN =
  /^(?:(?:eh+|em+|ah+|oh+|uh+|um+|hm+|mm+|m+|eee+)(?:\s+|$))+$/i;

export const DEFAULT_SEMANTIC_TURN_BODY = {
  pendingStream: null,
  pendingResumeReady: null,
  pendingWatchdogResume: null,
} as const;
