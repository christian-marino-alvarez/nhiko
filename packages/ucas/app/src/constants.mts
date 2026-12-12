declare const __NHIKO_FIREBASE_ENABLED__: boolean | undefined;

export const SUPPORTED_LANGUAGES = ['de', 'en', 'es', 'fr', 'ja'] as const;

export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export const DEFAULT_LANGUAGE: SupportedLanguage = 'es';

export const BCP47_LOCALE_BY_LANGUAGE: Record<SupportedLanguage, string> = {
  es: 'es-ES',
  en: 'en-US',
  fr: 'fr-FR',
  de: 'de-DE',
  ja: 'ja-JP',
} as const;

export const EXPLORE_STATUS_TEXT_BY_LANGUAGE: Record<
  SupportedLanguage,
  { readonly speaking: string; readonly listening: string }
> = {
  es: { speaking: 'Hablando...', listening: 'Escuchando...' },
  en: { speaking: 'Speaking...', listening: 'Listening...' },
  fr: { speaking: 'Parle...', listening: 'À l’écoute...' },
  de: { speaking: 'Spricht...', listening: 'Hört zu...' },
  ja: { speaking: '発話中...', listening: '聞き取り中...' },
} as const;

export const INITIAL_SETUP_INTRO_SPEECH_BY_LANGUAGE: Record<SupportedLanguage, string> = {
  es: 'Hola, soy Nhiko, tu asesor inmobiliario. Ahora mismo estoy cargando mi modelo en local dentro de tu navegador. Soy un asistente totalmente local y nunca comparto tu información con nadie, tu privacidad es mi máxima prioridad.',
  en: 'Hi, I am Nhiko, your real-estate advisor. Right now I am loading my local model inside your browser. I work locally and never share your information with anyone; your privacy is my top priority.',
  de: 'Hallo, ich bin Nhiko, dein Immobilienberater. Ich lade gerade mein lokales Modell direkt in deinem Browser. Ich arbeite vollständig lokal und teile deine Daten mit niemandem; deine Privatsphäre hat höchste Priorität.',
  fr: 'Bonjour, je suis Nhiko, votre conseiller immobilier. Je charge actuellement mon modèle local directement dans votre navigateur. Je fonctionne localement et ne partage jamais vos informations ; votre vie privée est ma priorité absolue.',
  ja: 'こんにちは、不動産アドバイザーのNhikoです。現在ブラウザ内でローカルモデルを読み込んでいます。完全にローカルで動作し、あなたの情報を外部と共有することは一切ありません。',
} as const;

export const AppAssistantAction = {
  MODEL_READY: 'model_ready',
  CONTINUE_STEP_2: 'continue_step_2',
  CONTINUE_STEP_3: 'continue_step_3',
  MIC_GRANTED: 'mic_granted',
  VOICE_VALIDATED: 'voice_validated',
  MIC_ERROR: 'mic_error',
  MIC_CHANGED: 'mic_changed',
} as const;

/**
 * Base assistant configurations defined by Nhiko application.
 */
export const DEFAULT_ASSISTANT_CONFIG = {
  policy: (typeof __NHIKO_FIREBASE_ENABLED__ !== 'undefined' && __NHIKO_FIREBASE_ENABLED__
    ? 'local-first'
    : 'local-only') as 'local-first' | 'local-only',
  intent: 'fast' as const,
};

export const EXPLORE_ASSISTANT_CONFIG = {
  policy: (typeof __NHIKO_FIREBASE_ENABLED__ !== 'undefined' && __NHIKO_FIREBASE_ENABLED__
    ? 'remote-first'
    : 'local-only') as 'remote-first' | 'local-only',
  intent: 'conversational' as const,
};

export const SETUP_STEP_DIRECTIVES: Record<
  string,
  { step: 'model' | 'mic' | 'voice-check'; goal: string }
> = {
  [AppAssistantAction.MODEL_READY]: {
    step: 'model',
    goal: 'Without re-introducing yourself, warmly confirm in the active session language that local setup is complete inside the browser with full privacy and invite the user to click Continue to configure the microphone.',
  },
  [AppAssistantAction.CONTINUE_STEP_2]: {
    step: 'mic',
    goal: 'Guide the user into step 2 (microphone access) in the active session language: explain concisely why microphone access is required (so they can talk naturally in real time to search, filter, and navigate portals hands-free while browsing, with private local audio processing and without mentioning recording), reference the preselected default device from <context> if present, mention they can switch it in the selector, and invite them to click Allow Microphone.',
  },
  [AppAssistantAction.MIC_GRANTED]: {
    step: 'mic',
    goal: 'Confirm warmly in the active session language that microphone permission is ready and invite the user to click Continue for a quick voice check that confirms the chosen microphone captures and transcribes their voice accurately.',
  },
  [AppAssistantAction.CONTINUE_STEP_3]: {
    step: 'voice-check',
    goal: 'Guide the user into step 3 (voice check) in the active session language: briefly explain why they are asked to pronounce the exact test phrase verbatim (to confirm in real time that the chosen microphone captures their voice clearly and that speech recognition transcribes their words accurately before starting), and ask them to read aloud the test phrase shown in <context> literally.',
  },
  [AppAssistantAction.VOICE_VALIDATED]: {
    step: 'voice-check',
    goal: 'Confirm warmly in the active session language that their voice was heard and transcribed clearly, and invite them to click Start Exploring to open the floating window.',
  },
  [AppAssistantAction.MIC_ERROR]: {
    step: 'mic',
    goal: 'Calmly remind the user in the active session language that microphone access is required so you can hear their voice instructions while browsing, and invite them to grant permission and click Retry Permission.',
  },
  [AppAssistantAction.MIC_CHANGED]: {
    step: 'mic',
    goal: 'Confirm naturally in the active session language the selected microphone device from <context>; when micGranted is false, invite them to click Allow Microphone without mentioning recording.',
  },
} as const;

export const WORKSPACE_EMBEDDINGS_DB_NAME = 'nhiko_page_embeddings_v1';

export const WORKSPACE_EMBEDDINGS_STORES = ['pages', 'memories'] as const;

export const WORKSPACE_MODELS_CACHE_NAME = 'nhiko-models-v1';

export const WORKSPACE_VALID_TABS = [
  'properties',
  'appointments',
  'history',
  'personal-data',
  'sensitive-data',
] as const;

export const WORKSPACE_ENGINE_TOAST_BY_LANGUAGE: Record<
  SupportedLanguage,
  {
    readonly indexedDbDeleted: string;
    readonly indexedDbBlocked: string;
    readonly cacheDeleted: string;
  }
> = {
  es: {
    indexedDbDeleted: 'Índice vectorial de páginas eliminado',
    indexedDbBlocked: 'No se pudo eliminar IndexedDB porque hay conexiones abiertas',
    cacheDeleted: 'Caché de modelos locales eliminada',
  },
  en: {
    indexedDbDeleted: 'Vector page index deleted',
    indexedDbBlocked: 'Could not delete IndexedDB because connections are open',
    cacheDeleted: 'Local models cache deleted',
  },
  fr: {
    indexedDbDeleted: 'Index vectoriel des pages supprimé',
    indexedDbBlocked: 'Impossible de supprimer IndexedDB car des connexions sont ouvertes',
    cacheDeleted: 'Cache des modèles locaux supprimé',
  },
  de: {
    indexedDbDeleted: 'Vektor-Seitenindex gelöscht',
    indexedDbBlocked: 'IndexedDB konnte nicht gelöscht werden, da Verbindungen geöffnet sind',
    cacheDeleted: 'Lokaler Modell-Cache gelöscht',
  },
  ja: {
    indexedDbDeleted: 'ページベクトルインデックスを削除しました',
    indexedDbBlocked: '接続が開いているためIndexedDBを削除できませんでした',
    cacheDeleted: 'ローカルモデルキャッシュを削除しました',
  },
} as const;
