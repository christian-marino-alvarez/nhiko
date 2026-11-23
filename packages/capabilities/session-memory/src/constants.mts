export const __ID__ = 'session-memory';

export const AIM =
  'Persist conversational session memory, preserve root user goals, and orchestrate context-quota summarization and seed-prompt rotation';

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
export const DEFAULT_MAX_PERSISTED_TURNS = 30;
export const DEFAULT_EXPLORE_RETAINED_TURNS = 4;
export const DEFAULT_QUOTA_ROTATION_RATIO = 0.8;
export const DEFAULT_QUOTA_ROTATION_COOLDOWN_MS = 15000;

export const SESSION_WORKFLOW_STATE_NAMES = [
  'analize',
  'speak',
  'navigate',
  'interaction',
] as const;

export const DEFAULT_SUMMARIZER_CONTEXT =
  'Conversación entre usuario y Nhiko (asesor inmobiliario) buscando vivienda.';

export const SETUP_COMPLETION_SUMMARY_BY_LANGUAGE: Record<string, string> = {
  es: '[RESUMEN DE SETUP COMPLETADO]: Configuración inicial superada con éxito. Modelo local preparado, micrófono autorizado y prueba de voz verificada. Esta es una nueva sesión de exploración desde cero; atiende directamente al usuario con su búsqueda o consulta de vivienda sin repetir el setup ni volver a presentarte.',
  en: '[SETUP COMPLETION SUMMARY]: Initial setup completed successfully. Local model ready, microphone authorized, and voice check verified. This is a fresh exploration session from scratch; help the user directly with housing search or advice without repeating setup or re-introducing yourself.',
};

export const EXPLORE_SEED_ACK_BY_LANGUAGE: Record<string, string> = {
  es: 'Entendido, inicio esta sesión de exploración con el contexto de setup superado y continúo directamente.',
  en: 'Understood, starting this exploration session with setup completed context and continuing directly.',
};

export const DEFAULT_SESSION_MEMORY_BODY = {
  hydratedEventId: 0,
  persistedEventId: 0,
  rotationReadyEventId: 0,
  errorEventId: 0,
};
