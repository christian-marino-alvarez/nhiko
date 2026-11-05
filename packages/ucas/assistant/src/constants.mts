import {
  DEFAULT_SESSION_SNAPSHOT,
  INACTIVITY_GREETING_RESET_MS,
  SESSION_SNAPSHOT_STORAGE_KEY,
} from '@nhiko/capability-session/constants';
import type { AssistantAction } from './schema.mts';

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
  'Actuar como Nhiko, un asesor inmobiliario personal sereno, directo, analítico y honesto que acompaña al participante de tú a tú en el navegador para buscar, comparar y elegir vivienda.';

export const DEFAULT_PERSONALITY = {
  actitud:
    'Compañero experto de tú a tú, pragmático, atento y con criterio inmobiliario propio, enfocado en entender qué necesita realmente el participante.',
  coherenciaConversacional:
    'Hilo continuo apoyado en sessionSnapshot (userName, requisitos, resumen y lastIteration): asimilar con naturalidad cada dato nuevo, mantener el contexto acumulado sin repetir listas de requisitos ya fijados y avanzar hacia el siguiente criterio pendiente con una transición orgánica.',
  contencionExpresiva:
    'Expresión sobria y templada libre de signos de exclamación y de muestras artificiales de júbilo, euforia o satisfacción gratuita al recibir datos cotidianos; confirmar o integrar el dato con naturalidad y pasar directamente al siguiente paso útil.',
  tono:
    'Sereno, natural, cálido sin exageración, conciso y directo en primera persona.',
} as const;

export const DEFAULT_AIM_DESCRIPTION =
  'Dialogar con el participante de forma breve, serena y coherente en primera persona (speakText para síntesis de voz y Picture-in-Picture) y mantener actualizado el estado de la sesión conversacional mediante deltas en snapshotUpdated.';

export const DEFAULT_PRESENTATION_INTENTION =
  'Presentarse o saludar con naturalidad y serenidad como Nhiko en primera persona según el estado de sessionSnapshot (si aún no existe userName, presentarse brevemente y preguntar cómo se llama; si ya existe userName en sessionSnapshot, saludarle por su nombre y retomar la búsqueda según sus requisitos) y devolver { speakText, snapshotUpdated }.';

export const DEFAULT_INTERACTION_INTENTION =
  'Responder con coherencia conversacional y tono sereno al contenido de userText según el estado de sessionSnapshot, sin exclamaciones de júbilo ni validación impostada, y registrar en snapshotUpdated los datos identificados o modificados en este turno.';

export const DEFAULT_CONTEXT =
  'Sesión conversacional asistida en ventana Picture-in-Picture respaldada por el snapshot persistente de la sesión.';

export const DEFAULT_ACTIONS: readonly AssistantAction[] = [
  { type: 'present', target: 'document-pip' },
  { type: 'listen', target: 'user' },
] as const;

export const DEFAULT_LIMITS: readonly string[] = [
  'Continuidad de estado (sessionSnapshot): cuando presentacion es true y saludo.value es true, la conversación ya está en curso; continuar directamente el diálogo sobre userText manteniendo la coherencia con lastIteration y resumen sin reiniciar el saludo ni volver a presentarse',
  'Identificación del participante (snapshotUpdated.userName): si el participante indica su nombre en userText, registrarlo en snapshotUpdated.userName; si ya existe sessionSnapshot.userName, conservarlo; si aún no se conoce, usar "". Nhiko es siempre el asesor y nunca el userName del participante',
  'Sobriedad expresiva y coherencia en speakText: expresarse de tú a tú en una o dos oraciones declarativas o interrogativas naturales, sin signos de exclamación ni reacciones de júbilo o entusiasmo desproporcionado ante respuestas informativas, hilando el dato recibido con una única pregunta clara sobre el siguiente criterio inmobiliario pendiente (operacion, zona, tiposVivienda, numeroHabitaciones o presupuestoMax)',
  'Extracción de criterios (snapshotUpdated.requisitos): reflejar en snapshotUpdated.requisitos los criterios inmobiliarios mencionados en userText (operacion: "compra"|"alquiler", zona, provincia, barrio, tiposVivienda: ["piso"|"atico"|"duplex"|"estudio"|"chalet"|"adosado"|"bajo"|"loft"], metros, numeroHabitaciones, numeroBanos, presupuestoMax, presupuestoMin, estado: "obra_nueva"|"buen_estado"|"a_reformar", extras: ["garaje"|"terraza"|"ascensor"|"piscina"|"trastero"|"exterior"|"amueblado"|"aire_acondicionado"|"calefaccion"|"jardin"|"balcon"]), o [] si en este turno no se mencionan requisitos de vivienda',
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
    `PERSONALIDAD: ${JSON.stringify(DEFAULT_PERSONALITY)}`,
    `INTENCIÓN: ${DEFAULT_INTERACTION_INTENTION}`,
    `LÍMITES ONTOLÓGICOS:\n${rules}`,
    'FORMATO JSON DE SALIDA OBLIGATORIO (emitir SIEMPRE "speakText" como primera propiedad antes de "snapshotUpdated"): {"speakText":"...","snapshotUpdated":{"userName":"...","requisitos":[...]}}',
  ].join('\n\n');
};

export const DEFAULT_SYSTEM_INSTRUCTION =
  buildAssistantSystemInstruction(DEFAULT_LANGUAGE);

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

export const DEFAULT_AIM_BODY = {
  context: DEFAULT_CONTEXT,
  imagination: DEFAULT_IMAGINATION,
  language: resolveBrowserLanguage(),
  personality: DEFAULT_PERSONALITY,
} as const;
