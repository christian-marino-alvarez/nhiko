export const __ID__ = 'offscreen-prefrontal';

export const AIM =
  'Own System 1 conversational speech, real-time LLM streaming, user ConversationSession persistence, quota rotation, and Brain reaction narration without direct audio hardware or cross-context transport';

export const SignalType = {
  CONFIGURE: 'prefrontal.configure',
  CHECK_SUITABILITY: 'prefrontal.check-suitability',
  DOWNLOAD: 'prefrontal.download',
  PREPARE: 'prefrontal.prepare',
  THINK: 'prefrontal.think',
  APPEND: 'prefrontal.append',
  USER_STREAM: 'prefrontal.user-stream',
  USER_SPEECH_START: 'prefrontal.user-speech-start',
  USER_SPEECH_END: 'prefrontal.user-speech-end',
  SPEECH_STARTED: 'prefrontal.speech-started',
  SPEECH_FINISHED: 'prefrontal.speech-finished',
  SPEECH_STOPPED: 'prefrontal.speech-stopped',
  SPEECH_ERROR: 'prefrontal.speech-error',
  BRAIN_COMPLETED: 'prefrontal.brain-completed',
  BRAIN_FAILED: 'prefrontal.brain-failed',
  ACTION_WAITING: 'prefrontal.action-waiting',
  ACTION_PROGRESS: 'prefrontal.action-progress',
  ACTION_PENDING: 'prefrontal.action-pending',
  CONFIRMATION_REQUIRED: 'prefrontal.confirmation-required',
  CONFIRMATION_RESOLVED: 'prefrontal.confirmation-resolved',
  PAGE_CHANGED: 'prefrontal.page-changed',
  NAVIGATION_SESSION_UPDATED: 'prefrontal.navigation-session-updated',
  BRAIN_CANCELLED: 'prefrontal.brain-cancelled',
  REQUIREMENTS_SYNCED: 'prefrontal.requirements-synced',
  PERSONALITY_SYNCED: 'prefrontal.personality-synced',
  PIP_OPENED: 'prefrontal.pip-opened',
  PIP_CLOSED: 'prefrontal.pip-closed',
  MUTED: 'prefrontal.muted',
  UNMUTED: 'prefrontal.unmuted',
  CANCEL: 'prefrontal.cancel',

  SUITABILITY: 'prefrontal.suitability',
  PROGRESS: 'prefrontal.progress',
  AVAILABLE: 'prefrontal.available',
  READY: 'prefrontal.ready',
  STATUS_CHANGED: 'prefrontal.status-changed',
  SPEECH_STREAM: 'prefrontal.speech-stream',
  SPEAK: 'prefrontal.speak',
  BRAIN_TURN: 'prefrontal.brain-turn',
  AIM_UPDATED: 'prefrontal.aim-updated',
  CONFIRMATION_DECISION: 'prefrontal.confirmation-decision',
  PIP_MODE: 'prefrontal.pip-mode',
  SESSION_UPDATED: 'prefrontal.session-updated',
  ERROR: 'prefrontal.error',
} as const;

export const DataType = {
  BODY: 'prefrontal.body',
  CONFIGURE_PAYLOAD: 'prefrontal.configure.payload',
  CHECK_SUITABILITY_PAYLOAD: 'prefrontal.check-suitability.payload',
  DOWNLOAD_PAYLOAD: 'prefrontal.download.payload',
  PREPARE_PAYLOAD: 'prefrontal.prepare.payload',
  THINK_PAYLOAD: 'prefrontal.think.payload',
  APPEND_PAYLOAD: 'prefrontal.append.payload',
  USER_STREAM_PAYLOAD: 'prefrontal.user-stream.payload',
  USER_SPEECH_EVENT: 'prefrontal.user-speech.event',
  SPEECH_EVENT_PAYLOAD: 'prefrontal.speech-event.payload',
  BRAIN_COMPLETED_PAYLOAD: 'prefrontal.brain-completed.payload',
  BRAIN_FAILED_PAYLOAD: 'prefrontal.brain-failed.payload',
  ACTION_WAITING_PAYLOAD: 'prefrontal.action-waiting.payload',
  ACTION_PROGRESS_PAYLOAD: 'prefrontal.action-progress.payload',
  ACTION_PENDING_PAYLOAD: 'prefrontal.action-pending.payload',
  CONFIRMATION_REQUIRED_PAYLOAD: 'prefrontal.confirmation-required.payload',
  CONFIRMATION_RESOLVED_PAYLOAD: 'prefrontal.confirmation-resolved.payload',
  PAGE_CHANGED_PAYLOAD: 'prefrontal.page-changed.payload',
  NAVIGATION_SESSION_PAYLOAD: 'prefrontal.navigation-session.payload',
  BRAIN_CANCELLED_PAYLOAD: 'prefrontal.brain-cancelled.payload',
  REQUIREMENTS_SYNCED_PAYLOAD: 'prefrontal.requirements-synced.payload',
  PERSONALITY_SYNCED_PAYLOAD: 'prefrontal.personality-synced.payload',
  LIFECYCLE_PAYLOAD: 'prefrontal.lifecycle.payload',
  CANCEL_PAYLOAD: 'prefrontal.cancel.payload',
  SUITABILITY_RESULT: 'prefrontal.suitability.result',
  PROGRESS_RESULT: 'prefrontal.progress.result',
  AVAILABLE_RESULT: 'prefrontal.available.result',
  READY_RESULT: 'prefrontal.ready.result',
  STATUS_CHANGED_RESULT: 'prefrontal.status-changed.result',
  SPEECH_STREAM_RESULT: 'prefrontal.speech-stream.result',
  SPEAK_RESULT: 'prefrontal.speak.result',
  BRAIN_TURN_RESULT: 'prefrontal.brain-turn.result',
  AIM_UPDATED_RESULT: 'prefrontal.aim-updated.result',
  CONFIRMATION_DECISION_RESULT: 'prefrontal.confirmation-decision.result',
  PIP_MODE_RESULT: 'prefrontal.pip-mode.result',
  SESSION_UPDATED_RESULT: 'prefrontal.session-updated.result',
  ERROR_RESULT: 'prefrontal.error.result',
} as const;

export const DEFAULT_PREFRONTAL_LANGUAGE = 'es';
export const TURN_INFERENCE_MARKER = '[TURN_END]';
export const TRAILING_STT_ECHO_WINDOW_MS = 2000;
export const TRAILING_STT_SHORT_FRAGMENT_WINDOW_MS = 1200;
export const TRAILING_STT_SHORT_FRAGMENT_MAX_WORDS = 4;
export const ACTION_PROGRESS_COOLDOWN_MS = 3500;
export const PREFRONTAL_DEFAULT_TASK_LIMITS = { maxAttempts: 10, ttlMs: 60_000 } as const;

export const SPOKEN_LANGUAGE_NAMES: Record<string, string> = {
  es: 'Spanish',
  en: 'English',
  de: 'German',
  fr: 'French',
  ja: 'Japanese',
};

export const PREFRONTAL_REQUIREMENT_SCALAR_KEYS = [
  'operation',
  'budgetMax',
  'budgetMin',
  'minRooms',
  'minAreaM2',
  'buildingType',
  'constructionPhase',
  'condition',
] as const;

export const PREFRONTAL_REQUIREMENT_LIST_KEYS = [
  'zones',
  'propertyTypes',
  'mustHave',
  'dealBreakers',
] as const;
