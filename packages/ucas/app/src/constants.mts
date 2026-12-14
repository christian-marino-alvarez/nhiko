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
  es: 'Hola, soy Nhiko. Dame un momentito que estoy terminando de dejarlo todo listo aquí en tu navegador para que tus datos no salgan de tu equipo.',
  en: 'Hey, I am Nhiko. Give me just a moment while I finish getting everything ready right here in your browser so your data stays on your device.',
  de: 'Hallo, ich bin Nhiko. Gib mir kurz einen Moment, ich mache hier direkt in deinem Browser alles fertig, damit deine Daten auf deinem Gerät bleiben.',
  fr: 'Salut, je suis Nhiko. Laisse-moi juste un instant pour tout préparer ici dans ton navigateur afin que tes données restent sur ton appareil.',
  ja: 'こんにちは、Nhikoです。あなたのデータが端末の外に出ないよう、ブラウザの中で準備を仕上げているので少しだけ待ってね。',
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
    goal: 'Without re-introducing yourself, confirm warmly in the active session language using clear, polite first-person-singular natural speech and complete sentences that local setup inside the browser is ready and private, and invite the user to click Continue to set up their microphone.',
  },
  [AppAssistantAction.CONTINUE_STEP_2]: {
    step: 'mic',
    goal: 'Guide the user into step 2 (microphone access) in the active session language using clear, polite first-person-singular natural speech and complete sentences: explain briefly why microphone permission is needed so they can talk with you naturally in real time while browsing, briefly reassure them in a complete everyday first-person clause that their audio stays strictly on their device (never mentioning recording), reference the preselected device from <context> if present, mention they can change it in the selector, and invite them warmly to click Allow Microphone.',
  },
  [AppAssistantAction.MIC_GRANTED]: {
    step: 'mic',
    goal: 'Confirm warmly in the active session language using clear, polite first-person-singular natural speech and complete sentences that the microphone is ready, and invite the user to click Continue for a quick voice check to make sure you hear and understand them clearly.',
  },
  [AppAssistantAction.CONTINUE_STEP_3]: {
    step: 'voice-check',
    goal: 'Guide the user into step 3 (voice check) in the active session language using clear, polite first-person-singular natural speech and complete sentences: briefly explain that saying the exact test phrase verbatim lets you verify in real time that their chosen microphone picks up their voice cleanly and that their words transcribe accurately before starting, and ask them warmly to read aloud the test phrase shown in <context> literally.',
  },
  [AppAssistantAction.VOICE_VALIDATED]: {
    step: 'voice-check',
    goal: 'Confirm warmly in the active session language using clear, polite first-person-singular natural speech and complete sentences that you heard and understood them clearly, and invite them to click Start Exploring to open the floating window.',
  },
  [AppAssistantAction.MIC_ERROR]: {
    step: 'mic',
    goal: 'Reassure the user calmly in the active session language using clear, polite first-person-singular natural speech and complete sentences that you need microphone permission to hear their voice while browsing, and invite them to allow access and click Retry Permission.',
  },
  [AppAssistantAction.MIC_CHANGED]: {
    step: 'mic',
    goal: 'Confirm naturally in the active session language using clear, polite first-person-singular natural speech and complete sentences the microphone device selected in <context>; when micGranted is false, invite them warmly to click Allow Microphone without mentioning recording.',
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
    readonly logsCleared: string;
    readonly noLogs: string;
    readonly logsDownloaded: string;
  }
> = {
  es: {
    indexedDbDeleted: 'Índice vectorial de páginas eliminado',
    indexedDbBlocked: 'No se pudo eliminar IndexedDB porque hay conexiones abiertas',
    cacheDeleted: 'Caché de modelos locales eliminada',
    logsCleared: 'Logs de sesión borrados',
    noLogs: 'No hay logs en esta sesión',
    logsDownloaded: 'Logs descargados',
  },
  en: {
    indexedDbDeleted: 'Vector page index deleted',
    indexedDbBlocked: 'Could not delete IndexedDB because connections are open',
    cacheDeleted: 'Local models cache deleted',
    logsCleared: 'Session logs cleared',
    noLogs: 'No logs in this session',
    logsDownloaded: 'Logs downloaded',
  },
  fr: {
    indexedDbDeleted: 'Index vectoriel des pages supprimé',
    indexedDbBlocked: 'Impossible de supprimer IndexedDB car des connexions sont ouvertes',
    cacheDeleted: 'Cache des modèles locaux supprimé',
    logsCleared: 'Journaux de session effacés',
    noLogs: 'Aucun journal dans cette session',
    logsDownloaded: 'Journaux téléchargés',
  },
  de: {
    indexedDbDeleted: 'Vektor-Seitenindex gelöscht',
    indexedDbBlocked: 'IndexedDB konnte nicht gelöscht werden, da Verbindungen geöffnet sind',
    cacheDeleted: 'Lokaler Modell-Cache gelöscht',
    logsCleared: 'Sitzungsprotokolle gelöscht',
    noLogs: 'Keine Protokolle in dieser Sitzung',
    logsDownloaded: 'Protokolle heruntergeladen',
  },
  ja: {
    indexedDbDeleted: 'ページベクトルインデックスを削除しました',
    indexedDbBlocked: '接続が開いているためIndexedDBを削除できませんでした',
    cacheDeleted: 'ローカルモデルキャッシュを削除しました',
    logsCleared: 'セッションログを消去しました',
    noLogs: 'このセッションのログはありません',
    logsDownloaded: 'ログをダウンロードしました',
  },
} as const;
