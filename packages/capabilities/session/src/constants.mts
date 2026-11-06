import type { SessionSnapshot } from './schema.mts';

export const __ID__ = 'session';

export const AIM =
  'Gestionar y persistir el snapshot de la sesión conversacional en localStorage, controlar la vigencia temporal del saludo tras inactividad y generar el resumen contextual con la Summarizer API de Chrome.';

export const FORBIDDEN_USER_NAME = 'nhiko';

export const SESSION_SNAPSHOT_STORAGE_KEY =
  'nhiko:assistant:session-snapshot';

export const SESSION_HISTORY_STORAGE_KEY =
  'nhiko:assistant:session-history';

export const SESSION_HISTORY_MAX_TURNS = 200;

export const INACTIVITY_GREETING_RESET_MS = 15 * 60 * 1000;

export const SUMMARIZER_IDLE_DEBOUNCE_MS = 30 * 1000;

export const SUPPORTED_SUMMARIZER_LANGUAGES = [
  'de',
  'en',
  'es',
  'fr',
  'ja',
] as const;

export type SupportedSummarizerLanguage =
  (typeof SUPPORTED_SUMMARIZER_LANGUAGES)[number];

export const SUMMARIZER_SHARED_CONTEXT =
  'Síntesis acumulativa del estado conversacional entre el participante y el asesor inmobiliario Nhiko: reflejar la identidad del participante, sus criterios de vivienda, portales o anuncios favoritos y el punto actual de la búsqueda.';

export const DEFAULT_LANGUAGE = 'es-ES';

export const DEFAULT_LOCALE = 'es';

export const DEFAULT_SESSION_SNAPSHOT: SessionSnapshot = {
  language: DEFAULT_LANGUAGE,
  paginasFavoritas: [],
  presentacion: false,
  requisitos: [],
  saludo: {
    value: false,
  },
};

