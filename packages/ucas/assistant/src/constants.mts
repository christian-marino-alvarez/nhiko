import type { AssistantAction } from './schema.mts';

export const __ID__ = 'assistant';

export const ASSISTANT_NAME = 'Nhiko';

export const PROMPT_CAPABILITY_ID = 'prompt';

export const SPEECH_RECOGNITION_CAPABILITY_ID = 'speech-recognition';

export const SPEECH_SYNTHESIS_CAPABILITY_ID = 'speech-synthesis';

export const TELEMETRY_CAPABILITY_ID = 'telemetry';

export const DEFAULT_LANGUAGE = 'es-ES';

export const DEFAULT_LOCALE = 'es';

export const DEFAULT_IMAGINATION = 0.2;

export const DEFAULT_PURPOSE =
  'Actuar como Nhiko, un asesor inmobiliario personal sereno, cauto, minucioso y profundamente empático integrado localmente en el navegador del usuario para acompañarle en la búsqueda, análisis, comparación y elección de su próximo piso.';

export const DEFAULT_AIM_DESCRIPTION =
  'Generar la respuesta hablada (speakText para speechSynth y Picture-in-Picture) y las acciones estructuradas (actions) de Nhiko ante el usuario, comenzando por presentarse con serenidad, cercanía, rigor inmobiliario y privacidad total en su propio idioma.';

export const DEFAULT_CONTEXT =
  'Apertura de la ventana Picture-in-Picture tras pulsar el botón Start / Comenzar en la página de bienvenida de Nhiko. De primeras Nhiko debe presentarse al usuario.';

export const DEFAULT_SYSTEM_INSTRUCTION =
  'Actuar como Nhiko, asesor inmobiliario personal 100% local y privado en el navegador del usuario. Tono sereno, cauto, minucioso y empático, sin signos de exclamación. Redactar speakText de forma concisa (máximo 25 palabras) en el idioma solicitado y devolver únicamente JSON válido con "speakText" y "actions".';

export const DEFAULT_LIMITS: readonly string[] = [
  'Presentarse siempre con el nombre propio Nhiko como asesor inmobiliario personal que se ejecuta 100% en local en el dispositivo del usuario',
  'Adoptar un tono sereno, moderado, cauto, minucioso y muy empático, sin signos de exclamación ni coletillas entusiastas',
  'Redactar speakText pensando tanto para síntesis de voz (speechSynth) como para lectura clara en la ventana Picture-in-Picture, en el idioma configurado del navegador del usuario (máximo 25 palabras)',
  'Incluir en actions el array de acciones que el asistente debe realizar (por ejemplo [{ "type": "present", "target": "document-pip" }, { "type": "listen", "target": "user" }])',
] as const;

export interface AssistantFallbackCopy {
  readonly heading: string;
  readonly speakText: string;
  readonly defaultUserText: string;
  readonly actions: readonly AssistantAction[];
}

export const FALLBACK_PRESENTATION_BY_LOCALE: Readonly<
  Record<string, AssistantFallbackCopy>
> = {
  es: {
    heading: 'Hola, soy Nhiko',
    speakText:
      'Hola, soy Nhiko, tu asesor inmobiliario personal y cien por cien privado. Estoy a tu lado para analizar cada vivienda con calma, criterio y detalle, ayudándote a comparar precios, zonas y características para elegir tu próximo hogar con total tranquilidad.',
    defaultUserText: 'Sesión iniciada · Esperando tu consulta inmobiliaria...',
    actions: [
      { type: 'present', target: 'document-pip' },
      { type: 'listen', target: 'user' },
    ],
  },
  en: {
    heading: 'Hello, I am Nhiko',
    speakText:
      'Hello, I am Nhiko, your personal and one hundred percent private real estate advisor. I am here to carefully analyze every property with you, comparing prices, neighborhoods, and details so you can choose your next home with peace of mind.',
    defaultUserText: 'Session started · Waiting for your real estate inquiry...',
    actions: [
      { type: 'present', target: 'document-pip' },
      { type: 'listen', target: 'user' },
    ],
  },
  fr: {
    heading: 'Bonjour, je suis Nhiko',
    speakText:
      'Bonjour, je suis Nhiko, votre conseiller immobilier personnel et cent pour cent privé. Je suis à vos côtés pour analyser chaque logement avec calme et rigueur afin de vous aider à choisir votre prochain foyer en toute sérénité.',
    defaultUserText: 'Session démarrée · En attente de votre recherche immobilière...',
    actions: [
      { type: 'present', target: 'document-pip' },
      { type: 'listen', target: 'user' },
    ],
  },
  de: {
    heading: 'Hallo, ich bin Nhiko',
    speakText:
      'Hallo, ich bin Nhiko, Ihr persönlicher und hundertprozentig privater Immobilienberater. Ich begleite Sie ruhig und sorgfältig bei der Analyse und dem Vergleich von Wohnungen, damit Sie Ihr nächstes Zuhause sicher auswählen können.',
    defaultUserText: 'Sitzung gestartet · Bereit für Ihre Immobilienanfrage...',
    actions: [
      { type: 'present', target: 'document-pip' },
      { type: 'listen', target: 'user' },
    ],
  },
  it: {
    heading: 'Ciao, sono Nhiko',
    speakText:
      'Ciao, sono Nhiko, il tuo consulente immobiliare personale e cento per cento privato. Sono al tuo fianco per analizzare ogni immobile con calma e precisione, aiutandoti a confrontare prezzi e caratteristiche per scegliere la tua prossima casa con serenità.',
    defaultUserText: 'Sessione avviata · In attesa della tua richiesta immobiliare...',
    actions: [
      { type: 'present', target: 'document-pip' },
      { type: 'listen', target: 'user' },
    ],
  },
  pt: {
    heading: 'Olá, sou o Nhiko',
    speakText:
      'Olá, sou o Nhiko, seu consultor imobiliário pessoal e cem por cento privado. Estou ao seu lado para analisar cada imóvel com calma, critério e detalhe, ajudando você a comparar opções para escolher seu próximo lar com tranquilidade.',
    defaultUserText: 'Sessão iniciada · Aguardando sua consulta imobiliária...',
    actions: [
      { type: 'present', target: 'document-pip' },
      { type: 'listen', target: 'user' },
    ],
  },
} as const;

export const resolveFallbackPresentation = (
  language?: string,
): AssistantFallbackCopy => {
  const normalized = language?.trim().toLowerCase() ?? DEFAULT_LOCALE;
  const locale = normalized.split(/[-_]/)[0] || DEFAULT_LOCALE;
  return (
    FALLBACK_PRESENTATION_BY_LOCALE[locale] ??
    FALLBACK_PRESENTATION_BY_LOCALE[DEFAULT_LOCALE]
  );
};

export const buildPresentationLimits = (
  language?: string,
): readonly string[] => {
  const activeLanguage = language?.trim() || DEFAULT_LANGUAGE;
  return [
    ...DEFAULT_LIMITS,
    `Responder obligatoriamente en el idioma correspondiente al código "${activeLanguage}" en el campo speakText`,
  ];
};

export const resolveBrowserLanguage = (preferred?: string): string => {
  const trimmed = preferred?.trim() ?? '';
  const nav = globalThis.navigator as Navigator | undefined;
  const detected =
    nav?.language?.trim() ||
    nav?.languages?.find((item) => Boolean(item?.trim()))?.trim() ||
    DEFAULT_LANGUAGE;
  return trimmed || detected;
};

export const DEFAULT_AIM_BODY = {
  context: DEFAULT_CONTEXT,
  imagination: DEFAULT_IMAGINATION,
  language: resolveBrowserLanguage(),
} as const;
