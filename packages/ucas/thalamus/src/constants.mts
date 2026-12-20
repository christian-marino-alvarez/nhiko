export const __ID__ = 'offscreen-thalamus';

export const AIM =
  'Own System 1 conversational speech, real-time LLM streaming, user ConversationSession persistence, quota rotation, and Brain reaction narration without direct audio hardware or cross-context transport';

export const SignalType = {
  CONFIGURE: 'thalamus.configure',
  CHECK_SUITABILITY: 'thalamus.check-suitability',
  DOWNLOAD: 'thalamus.download',
  PREPARE: 'thalamus.prepare',
  THINK: 'thalamus.think',
  APPEND: 'thalamus.append',
  USER_STREAM: 'thalamus.user-stream',
  USER_SPEECH_START: 'thalamus.user-speech-start',
  USER_SPEECH_END: 'thalamus.user-speech-end',
  SPEECH_STARTED: 'thalamus.speech-started',
  SPEECH_FINISHED: 'thalamus.speech-finished',
  SPEECH_STOPPED: 'thalamus.speech-stopped',
  SPEECH_ERROR: 'thalamus.speech-error',
  BRAIN_COMPLETED: 'thalamus.brain-completed',
  BRAIN_FAILED: 'thalamus.brain-failed',
  ACTION_WAITING: 'thalamus.action-waiting',
  ACTION_PROGRESS: 'thalamus.action-progress',
  ACTION_PENDING: 'thalamus.action-pending',
  CONFIRMATION_REQUIRED: 'thalamus.confirmation-required',
  CONFIRMATION_RESOLVED: 'thalamus.confirmation-resolved',
  PAGE_CHANGED: 'thalamus.page-changed',
  NAVIGATION_SESSION_UPDATED: 'thalamus.navigation-session-updated',
  BRAIN_CANCELLED: 'thalamus.brain-cancelled',
  REQUIREMENTS_SYNCED: 'thalamus.requirements-synced',
  PERSONALITY_SYNCED: 'thalamus.personality-synced',
  PIP_OPENED: 'thalamus.pip-opened',
  PIP_CLOSED: 'thalamus.pip-closed',
  MUTED: 'thalamus.muted',
  UNMUTED: 'thalamus.unmuted',
  CANCEL: 'thalamus.cancel',

  SUITABILITY: 'thalamus.suitability',
  PROGRESS: 'thalamus.progress',
  AVAILABLE: 'thalamus.available',
  READY: 'thalamus.ready',
  STATUS_CHANGED: 'thalamus.status-changed',
  SPEECH_STREAM: 'thalamus.speech-stream',
  SPEAK: 'thalamus.speak',
  BRAIN_TURN: 'thalamus.brain-turn',
  AIM_UPDATED: 'thalamus.aim-updated',
  CONFIRMATION_DECISION: 'thalamus.confirmation-decision',
  PIP_MODE: 'thalamus.pip-mode',
  SESSION_UPDATED: 'thalamus.session-updated',
  ERROR: 'thalamus.error',
} as const;

export const DataType = {
  BODY: 'thalamus.body',
  CONFIGURE_PAYLOAD: 'thalamus.configure.payload',
  CHECK_SUITABILITY_PAYLOAD: 'thalamus.check-suitability.payload',
  DOWNLOAD_PAYLOAD: 'thalamus.download.payload',
  PREPARE_PAYLOAD: 'thalamus.prepare.payload',
  THINK_PAYLOAD: 'thalamus.think.payload',
  APPEND_PAYLOAD: 'thalamus.append.payload',
  USER_STREAM_PAYLOAD: 'thalamus.user-stream.payload',
  USER_SPEECH_EVENT: 'thalamus.user-speech.event',
  SPEECH_EVENT_PAYLOAD: 'thalamus.speech-event.payload',
  BRAIN_COMPLETED_PAYLOAD: 'thalamus.brain-completed.payload',
  BRAIN_FAILED_PAYLOAD: 'thalamus.brain-failed.payload',
  ACTION_WAITING_PAYLOAD: 'thalamus.action-waiting.payload',
  ACTION_PROGRESS_PAYLOAD: 'thalamus.action-progress.payload',
  ACTION_PENDING_PAYLOAD: 'thalamus.action-pending.payload',
  CONFIRMATION_REQUIRED_PAYLOAD: 'thalamus.confirmation-required.payload',
  CONFIRMATION_RESOLVED_PAYLOAD: 'thalamus.confirmation-resolved.payload',
  PAGE_CHANGED_PAYLOAD: 'thalamus.page-changed.payload',
  NAVIGATION_SESSION_PAYLOAD: 'thalamus.navigation-session.payload',
  BRAIN_CANCELLED_PAYLOAD: 'thalamus.brain-cancelled.payload',
  REQUIREMENTS_SYNCED_PAYLOAD: 'thalamus.requirements-synced.payload',
  PERSONALITY_SYNCED_PAYLOAD: 'thalamus.personality-synced.payload',
  LIFECYCLE_PAYLOAD: 'thalamus.lifecycle.payload',
  CANCEL_PAYLOAD: 'thalamus.cancel.payload',
  SUITABILITY_RESULT: 'thalamus.suitability.result',
  PROGRESS_RESULT: 'thalamus.progress.result',
  AVAILABLE_RESULT: 'thalamus.available.result',
  READY_RESULT: 'thalamus.ready.result',
  STATUS_CHANGED_RESULT: 'thalamus.status-changed.result',
  SPEECH_STREAM_RESULT: 'thalamus.speech-stream.result',
  SPEAK_RESULT: 'thalamus.speak.result',
  BRAIN_TURN_RESULT: 'thalamus.brain-turn.result',
  AIM_UPDATED_RESULT: 'thalamus.aim-updated.result',
  CONFIRMATION_DECISION_RESULT: 'thalamus.confirmation-decision.result',
  PIP_MODE_RESULT: 'thalamus.pip-mode.result',
  SESSION_UPDATED_RESULT: 'thalamus.session-updated.result',
  ERROR_RESULT: 'thalamus.error.result',
} as const;

export const DEFAULT_THALAMUS_LANGUAGE = 'es';
export const TURN_INFERENCE_MARKER = '[TURN_END]';
export const TRAILING_STT_ECHO_WINDOW_MS = 2000;
export const TRAILING_STT_SHORT_FRAGMENT_WINDOW_MS = 1200;
export const TRAILING_STT_SHORT_FRAGMENT_MAX_WORDS = 4;
export const ACTION_PROGRESS_COOLDOWN_MS = 8000;
export const ACTION_PROGRESS_RECENT_SPEECH_SUPPRESS_MS = 6500;
export const THALAMUS_DEFAULT_TASK_LIMITS = { maxAttempts: 10, ttlMs: 60_000 } as const;

export const SPOKEN_LANGUAGE_NAMES: Record<string, string> = {
  es: 'Spanish',
  en: 'English',
  de: 'German',
  fr: 'French',
  ja: 'Japanese',
};

export const THALAMUS_OPAQUE_METADATA_KEYS = ['updatedAt'] as const;
export const THALAMUS_MAX_OPAQUE_LIST_ITEMS = 6;
