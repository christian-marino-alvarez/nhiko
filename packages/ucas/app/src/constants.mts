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

/**
 * Resuelve de forma determinista el idioma soportado por la aplicación Nhiko
 * a partir de la cadena BCP-47 provista por la capability Browser.
 */
export function resolveSupportedLanguage(rawLanguage?: string): SupportedLanguage {
  if (!rawLanguage) return DEFAULT_LANGUAGE;
  const primary = rawLanguage.split('-')[0].toLowerCase() as SupportedLanguage;
  return (SUPPORTED_LANGUAGES as readonly string[]).includes(primary)
    ? primary
    : DEFAULT_LANGUAGE;
}

/**
 * Resuelve el payload canónico de configuración del asistente para la aplicación Nhiko.
 */
export function resolveAssistantConfiguration(language: string = DEFAULT_LANGUAGE) {
  return {
    ...DEFAULT_ASSISTANT_CONFIG,
    language,
  };
}
