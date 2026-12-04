declare const __NHIKO_FIREBASE_ENABLED__: boolean | undefined;

export const SUPPORTED_LANGUAGES = ['de', 'en', 'es', 'fr', 'ja'] as const;

export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export const DEFAULT_LANGUAGE: SupportedLanguage = 'es';

export const AppAssistantAction = {
  MODEL_READY: 'model_ready',
  CONTINUE_STEP_2: 'continue_step_2',
  CONTINUE_STEP_3: 'continue_step_3',
  MIC_GRANTED: 'mic_granted',
  VOICE_VALIDATED: 'voice_validated',
  MIC_ERROR: 'mic_error',
  MIC_CHANGED: 'mic_changed',
  PIP_OPENED: 'pip_opened',
  PIP_CLOSED: 'pip_closed',
} as const;

/**
 * Configuración base del asistente definida por la aplicación Nhiko.
 */
export const DEFAULT_ASSISTANT_CONFIG = {
  policy: (typeof __NHIKO_FIREBASE_ENABLED__ !== 'undefined' && __NHIKO_FIREBASE_ENABLED__
    ? 'local-first'
    : 'local-only') as 'local-first' | 'local-only',
  intent: 'fast' as const,
};

export const LOADING_SPEECH_BY_LANGUAGE: Record<
  SupportedLanguage,
  { readonly initialSetup: string; readonly reloadExplore: string }
> = {
  es: {
    initialSetup:
      'Hola, soy Nhiko, tu asesor inmobiliario. Ahora mismo estoy cargando mi modelo en local dentro de tu navegador. Soy un asistente totalmente local y nunca comparto tu información con nadie, tu privacidad es mi máxima prioridad.',
    reloadExplore:
      'Dame un segundo mientras reactivo el modelo local para retomar la búsqueda contigo.',
  },
  en: {
    initialSetup:
      'Hi, I am Nhiko, your real-estate advisor. Right now I am loading my local model inside your browser. I work locally and never share your information with anyone; your privacy is my top priority.',
    reloadExplore:
      'Give me a second while I reactivate the local model so we can pick up your search.',
  },
  de: {
    initialSetup:
      'Hallo, ich bin Nhiko, dein Immobilienberater. Ich lade gerade mein lokales Modell direkt in deinem Browser. Ich arbeite vollständig lokal und teile deine Daten mit niemandem; deine Privatsphäre hat höchste Priorität.',
    reloadExplore:
      'Gib mir einen kurzen Moment, während ich das lokale Modell wieder aktiviere, damit wir weitersuchen können.',
  },
  fr: {
    initialSetup:
      'Bonjour, je suis Nhiko, votre conseiller immobilier. Je charge actuellement mon modèle local directement dans votre navigateur. Je fonctionne localement et ne partage jamais vos informations ; votre vie privée est ma priorité absolue.',
    reloadExplore:
      'Laissez-moi une seconde pour réactiver le modèle local et reprendre votre recherche.',
  },
  ja: {
    initialSetup:
      'こんにちは、不動産アドバイザーのNhikoです。現在ブラウザ内でローカルモデルを読み込んでいます。完全にローカルで動作し、あなたの情報を外部と共有することは一切ありません。',
    reloadExplore:
      '検索を再開するためにローカルモデルを再起動しています。少しだけお待ちください。',
  },
};
