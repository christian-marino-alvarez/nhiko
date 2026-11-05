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

export const DEFAULT_REGION_BY_SUBTAG: Readonly<Record<string, string>> = {
  de: 'de-DE',
  en: 'en-US',
  es: 'es-ES',
  fr: 'fr-FR',
  it: 'it-IT',
  pt: 'pt-PT',
} as const;

export const resolveBrowserLanguage = (preferred?: string): string => {
  const trimmed = preferred?.trim() ?? '';
  const nav = globalThis.navigator as Navigator | undefined;
  const browserLanguages = Array.isArray(nav?.languages)
    ? nav.languages.map((item) => item?.trim() ?? '').filter(Boolean)
    : [];
  const rawCandidate =
    trimmed ||
    nav?.language?.trim() ||
    browserLanguages[0] ||
    DEFAULT_LANGUAGE;
  const normalized = rawCandidate.replace(/_/g, '-');
  const parts = normalized.split('-');
  const primary = (parts[0] || 'es').toLowerCase();
  let resolved = normalized;

  if (parts.length === 1) {
    const regionalMatch = browserLanguages
      .map((item) => item.replace(/_/g, '-'))
      .find(
        (item) =>
          item.toLowerCase().startsWith(`${primary}-`) && item.length >= 4,
      );
    resolved =
      regionalMatch ?? DEFAULT_REGION_BY_SUBTAG[primary] ?? DEFAULT_LANGUAGE;
  } else if (parts[1]) {
    resolved = `${primary}-${parts[1].toUpperCase()}`;
  }

  return resolved;
};

export const resolveSummarizerOutputLanguage = (
  language?: string,
): SupportedSummarizerLanguage => {
  const normalized = language?.trim().toLowerCase() ?? DEFAULT_LOCALE;
  const locale = (normalized.split(/[-_]/)[0] ||
    DEFAULT_LOCALE) as SupportedSummarizerLanguage;
  return SUPPORTED_SUMMARIZER_LANGUAGES.includes(locale) ? locale : 'es';
};

export const DEFAULT_SESSION_SNAPSHOT: SessionSnapshot = {
  language: DEFAULT_LANGUAGE,
  paginasFavoritas: [],
  presentacion: false,
  requisitos: [],
  saludo: {
    value: false,
  },
};

