export const SUPPORTED_LANGUAGES = ['de', 'en', 'es', 'fr', 'ja'] as const;

export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export const DEFAULT_LANGUAGE: SupportedLanguage = 'es';

/**
 * Configuración base del asistente definida por la aplicación Nhiko.
 */
export const DEFAULT_ASSISTANT_CONFIG = {
  policy: 'local-only' as const,
  intent: 'fast' as const,
};
