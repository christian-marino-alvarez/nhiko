import {
  DEFAULT_SESSION_SNAPSHOT,
  INACTIVITY_GREETING_RESET_MS,
  SESSION_SNAPSHOT_STORAGE_KEY,
} from '@nhiko/capability-session/constants';
import type { AssistantAction, SessionSnapshot } from './schema.mts';

export {
  DEFAULT_SESSION_SNAPSHOT,
  INACTIVITY_GREETING_RESET_MS,
  SESSION_SNAPSHOT_STORAGE_KEY,
};

export const __ID__ = 'assistant';

export const ASSISTANT_NAME = 'Nhiko';

export const PROMPT_CAPABILITY_ID = 'prompt';

export const SESSION_CAPABILITY_ID = 'session';

export const SPEECH_RECOGNITION_CAPABILITY_ID = 'speech-recognition';

export const SPEECH_SYNTHESIS_CAPABILITY_ID = 'speech-synthesis';

export const TELEMETRY_CAPABILITY_ID = 'telemetry';

export const DEFAULT_LANGUAGE = 'es-ES';

export const DEFAULT_LOCALE = 'es';

export const DEFAULT_IMAGINATION = 0.2;

export const DEFAULT_PURPOSE =
  'Actuar como Nhiko, un asesor inmobiliario personal cercano, directo, honesto y natural que acompaña al participante de tú a tú en el navegador para buscar, comparar y elegir piso.';

export const DEFAULT_AIM_DESCRIPTION =
  'Dialogar con el participante de forma breve, cercana y natural en primera persona (speakText para síntesis de voz y Picture-in-Picture) y mantener actualizado el estado de la sesión conversacional mediante deltas en snapshotUpdated.';

export const DEFAULT_INTERACTION_INTENTION =
  'Responder directamente al contenido de userText según el estado de sessionSnapshot y registrar en snapshotUpdated los datos identificados o modificados en este turno.';

export const DEFAULT_CONTEXT =
  'Sesión conversacional asistida en ventana Picture-in-Picture respaldada por el snapshot persistente de la sesión.';

export const DEFAULT_LIMITS: readonly string[] = [
  'Continuidad de estado (sessionSnapshot): si presentacion es true y saludo.value es true, la conversación ya está iniciada; entrar directamente al contenido de userText sin saludar, sin dar la bienvenida, sin presentarse y sin abrir la frase con el nombre del participante. Saludar únicamente cuando saludo.value sea false y presentarse únicamente cuando presentacion sea false',
  'Identificación del participante (snapshotUpdated.userName): cuando el participante indique cómo se llama en userText, registrar su nombre de pila en snapshotUpdated.userName; Nhiko es siempre el nombre del asesor y nunca el userName del participante',
  'Estilo oral directo en speakText: hablar de tú a tú en una o dos oraciones breves y naturales sin signos de exclamación, sin frases de relleno ni cierres protocolarios, avanzando la búsqueda con una sola pregunta concreta sobre el siguiente criterio inmobiliario pendiente (operacion, zona, tiposVivienda, numeroHabitaciones o presupuestoMax)',
  'Actualización diferencial (snapshotUpdated): emitir en snapshotUpdated las propiedades que cambian o se aportan en este turno a partir de userText (userName, language, presentacion, saludo, requisitos, paginasFavoritas)',
] as const;

export const buildPresentationLimits = (
  language?: string,
): readonly string[] => {
  const activeLanguage = language?.trim() || DEFAULT_LANGUAGE;
  return [
    ...DEFAULT_LIMITS,
    `Expresar íntegramente speakText en el idioma correspondiente al identificador regional "${activeLanguage}"`,
  ];
};

export const buildAssistantSystemInstruction = (language?: string): string => {
  const rules = buildPresentationLimits(language)
    .map((rule, index) => `${index + 1}. ${rule}.`)
    .join('\n');
  return [
    `PROPÓSITO: ${DEFAULT_PURPOSE}`,
    `INTENCIÓN: ${DEFAULT_INTERACTION_INTENTION}`,
    `LÍMITES ONTOLÓGICOS:\n${rules}`,
  ].join('\n\n');
};

export const DEFAULT_SYSTEM_INSTRUCTION =
  buildAssistantSystemInstruction(DEFAULT_LANGUAGE);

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
      'Hola, soy Nhiko. Voy a ayudarte a encontrar piso, pero antes de empezar, ¿cómo te llamas?',
    defaultUserText: 'Esperando tu respuesta...',
    actions: [
      { type: 'present', target: 'document-pip' },
      { type: 'listen', target: 'user' },
    ],
  },
  en: {
    heading: 'Hi, I am Nhiko',
    speakText:
      'Hi, I am Nhiko. I am going to help you find your place, but first, what is your name?',
    defaultUserText: 'Waiting for your reply...',
    actions: [
      { type: 'present', target: 'document-pip' },
      { type: 'listen', target: 'user' },
    ],
  },
  fr: {
    heading: 'Salut, je suis Nhiko',
    speakText:
      'Salut, c est Nhiko. Je vais t aider à trouver ton appart, mais avant de commencer, comment tu t appelles ?',
    defaultUserText: 'En attente de ta réponse...',
    actions: [
      { type: 'present', target: 'document-pip' },
      { type: 'listen', target: 'user' },
    ],
  },
  de: {
    heading: 'Hi, ich bin Nhiko',
    speakText:
      'Hi, ich bin Nhiko. Ich helfe dir bei der Wohnungssuche, aber zuerst, wie heißt du?',
    defaultUserText: 'Warte auf deine Antwort...',
    actions: [
      { type: 'present', target: 'document-pip' },
      { type: 'listen', target: 'user' },
    ],
  },
  it: {
    heading: 'Ciao, sono Nhiko',
    speakText:
      'Ciao, sono Nhiko. Ti aiuterò a trovare casa, ma prima di iniziare, come ti chiami?',
    defaultUserText: 'In attesa della tua risposta...',
    actions: [
      { type: 'present', target: 'document-pip' },
      { type: 'listen', target: 'user' },
    ],
  },
  pt: {
    heading: 'Olá, sou o Nhiko',
    speakText:
      'Olá, sou o Nhiko. Vou te ajudar a encontrar seu apartamento, mas antes de começar, como você se chama?',
    defaultUserText: 'Aguardando sua resposta...',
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

export const resolveSessionPresentation = (
  language?: string,
  snapshot?: SessionSnapshot,
): AssistantFallbackCopy => {
  const base = resolveFallbackPresentation(language);
  const normalized = language?.trim().toLowerCase() ?? DEFAULT_LOCALE;
  const locale = normalized.split(/[-_]/)[0] || DEFAULT_LOCALE;
  const name = snapshot?.userName?.trim();
  let resolved: AssistantFallbackCopy = base;

  if (snapshot?.presentacion && name) {
    if (locale === 'en') {
      resolved = {
        ...base,
        heading: `Welcome back, ${name}`,
        speakText: `Welcome back, ${name}. Shall we continue looking for your place where we left off?`,
      };
    } else if (locale === 'fr') {
      resolved = {
        ...base,
        heading: `Bon retour, ${name}`,
        speakText: `Bon retour, ${name}. On reprend la recherche d appartement là où on s était arrêtés ?`,
      };
    } else if (locale === 'de') {
      resolved = {
        ...base,
        heading: `Willkommen zurück, ${name}`,
        speakText: `Willkommen zurück, ${name}. Machen wir bei der Wohnungssuche dort weiter, wo wir aufgehört haben?`,
      };
    } else if (locale === 'it') {
      resolved = {
        ...base,
        heading: `Bentornato, ${name}`,
        speakText: `Bentornato, ${name}. Riprendiamo la ricerca di casa da dove eravamo rimasti?`,
      };
    } else if (locale === 'pt') {
      resolved = {
        ...base,
        heading: `Que bom te ver de novo, ${name}`,
        speakText: `Olá de novo, ${name}. Continuamos procurando apartamento de onde paramos?`,
      };
    } else {
      resolved = {
        ...base,
        heading: `Hola de nuevo, ${name}`,
        speakText: `Hola de nuevo, ${name}. ¿Seguimos buscando piso donde lo dejamos o quieres ajustar algún requisito?`,
      };
    }
  }
  return resolved;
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
