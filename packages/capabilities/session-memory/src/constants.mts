export const __ID__ = 'session-memory';

export const AIM =
  'Persist conversational session memory and orchestrate context-quota summarization and seed-prompt rotation';

export const SignalType = {
  HYDRATE: 'session-memory.hydrate',
  PERSIST: 'session-memory.persist',
  ROTATE_QUOTA: 'session-memory.rotate-quota',
  CONFIRM_ROTATED: 'session-memory.confirm-rotated',
  RESET_ROTATION: 'session-memory.reset-rotation',
  HYDRATED: 'session-memory.hydrated',
  PERSISTED: 'session-memory.persisted',
  ROTATION_READY: 'session-memory.rotation-ready',
  ERROR: 'session-memory.error',
} as const;

export const DataType = {
  BODY: 'session-memory.body',
  HYDRATE_PAYLOAD: 'session-memory.hydrate.payload',
  PERSIST_PAYLOAD: 'session-memory.persist.payload',
  ROTATE_QUOTA_PAYLOAD: 'session-memory.rotate-quota.payload',
  HYDRATED_RESULT: 'session-memory.hydrated.result',
  PERSISTED_RESULT: 'session-memory.persisted.result',
  ROTATION_READY_RESULT: 'session-memory.rotation-ready.result',
  ERROR_RESULT: 'session-memory.error.result',
} as const;

export const ASSISTANT_SESSION_STORAGE_KEY = 'nhiko.assistant.session.memory';
export const DEFAULT_PERSIST_DEBOUNCE_MS = 900;
export const DEFAULT_MAX_PERSISTED_TURNS = 30;
export const DEFAULT_EXPLORE_RETAINED_TURNS = 4;
export const DEFAULT_QUOTA_ROTATION_RATIO = 0.75;
export const DEFAULT_QUOTA_ROTATION_COOLDOWN_MS = 15000;

export const SESSION_STATE_NAMES = ['active'] as const;

export const LEGACY_SESSION_STATE_NAMES = [
  'speech',
  'onboarding',
  'navigate',
  'interaction',
  'analyze',
  'results',
] as const;

export const DEFAULT_SUMMARIZER_CONTEXT =
  'Conversation between the user and the assistant during an active guided session.';

export const SETUP_COMPLETION_SUMMARY =
  '[SETUP COMPLETION SUMMARY]: Initial setup completed successfully. Local model ready, microphone authorized, and voice check verified. This is a fresh exploration session from scratch; help the user directly with their active goal without repeating setup or re-introducing yourself.';

export const EXPLORE_SEED_ACK =
  'Understood, starting this exploration session with setup completed context and continuing directly.';

export const QUOTA_ROTATION_SEED_ACK =
  'Understood, continuing this active conversation seamlessly using the prior summary, saved criteria, and current page context without repeating greetings or setup.';

export const DEFAULT_SESSION_MEMORY_BODY = {
  pendingHydratedResult: null,
  pendingPersistedResult: null,
  pendingRotationResult: null,
  pendingError: null,
} as const;
