declare const __NHIKO_FIREBASE_ENABLED__: boolean | undefined;

export const SUPPORTED_LANGUAGES = ['de', 'en', 'es', 'fr', 'ja'] as const;

export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export const DEFAULT_LANGUAGE: SupportedLanguage = 'es';

/**
 * Configuración base del asistente definida por la aplicación Nhiko.
 */
export const DEFAULT_ASSISTANT_CONFIG = {
  policy: (typeof __NHIKO_FIREBASE_ENABLED__ !== 'undefined' && __NHIKO_FIREBASE_ENABLED__
    ? 'local-first'
    : 'local-only') as 'local-first' | 'local-only',
  intent: 'fast' as const,
};
