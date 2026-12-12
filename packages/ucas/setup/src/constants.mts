import type { SetupStep } from './schema.mts';

export const __ID__ = 'setup';

export const CARD_ELEMENT_ID = 'setup-card';
export const LOGO_ELEMENT_ID = 'setup-logo';
export const HEADING_ELEMENT_ID = 'setup-heading';
export const PARAGRAPH_ELEMENT_ID = 'setup-paragraph';
export const ACTION_ELEMENT_ID = 'setup-action';

export const NHIKO_LOGO_SVG = `<svg viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect x="4" y="4" width="112" height="112" rx="26" fill="#FAF8F5" />
  <rect x="4.75" y="4.75" width="110.5" height="110.5" rx="25.25" stroke="#14213D" stroke-width="1.5" stroke-opacity="0.10" />
  <path d="M 60 24 L 60 84 M 60 58 C 60 44, 72 40, 82 40 C 92 40, 98 48, 98 62 L 98 84" stroke="#C89B5E" stroke-width="13.5" stroke-linecap="round" stroke-linejoin="round" />
  <path d="M 22 84 L 22 58 C 22 44, 32 40, 41 40 C 50 40, 60 46, 60 62 L 60 84" stroke="#FAF8F5" stroke-width="19.5" stroke-linecap="round" stroke-linejoin="round" />
  <path d="M 22 84 L 22 58 C 22 44, 32 40, 41 40 C 50 40, 60 46, 60 62 L 60 84" stroke="#14213D" stroke-width="13.5" stroke-linecap="round" stroke-linejoin="round" />
</svg>`;

export const NHIKO_LOGO_DATA_URI = `data:image/svg+xml;utf8,${encodeURIComponent(NHIKO_LOGO_SVG)}`;

export const DEFAULT_PARENT_TO = '#app';
export const DEFAULT_TITLE = 'Configuración de Nhiko';
export const DEFAULT_MESSAGE =
  'Perdone las molestias, estamos preparando a Nhiko en su navegador con privacidad 100% local...';
export const DEFAULT_ACTION_LABEL = 'Continuar';

export const STEP1_MESSAGE =
  'Perdone las molestias, estamos preparando a Nhiko en su navegador con privacidad 100% local...';
export const STEP1_READY_MESSAGE =
  'Nhiko ya está configurado';
export const INCOMPATIBLE_DEFAULT_MESSAGE =
  'Tu navegador o equipo no cumple alguno de los requisitos mínimos para ejecutar Nhiko (Chrome 116+, 4 GB RAM, 350 MB libres, micrófono, Document PiP e IndexedDB).';
export const STEP2_MIC_MESSAGE =
  'Estamos en el paso 2: acceso al micrófono. Nhiko funciona por voz en tiempo real para que puedas pedir búsquedas, aplicar filtros y navegar por portales sin usar las manos; por eso necesitamos acceso al micrófono (el audio se procesa con privacidad local y nunca se graba ni comparte).';
export const STEP2_MIC_DENIED_MESSAGE =
  'No se concedió acceso al micrófono. Nhiko necesita escucharte para recibir tus indicaciones por voz mientras navegas; pulsa en "Reintentar permiso" para activarlo.';
export const STEP2_MIC_GRANTED_MESSAGE =
  '¡Micrófono configurado correctamente! Pulsa en "Continuar" para hacer una breve prueba con una frase exacta y confirmar que el micrófono elegido capta y transcribe tu voz con claridad.';
export const STEP3_TEST_PHRASE = 'Hola Nhiko, busca un piso luminoso en el centro';

export const STEP3_VOICE_CHECK_INTRO_HTML =
  `<div style="color: var(--md-sys-color-on-surface-variant, #49454F); margin-bottom: 6px; font-size: 0.95rem; font-weight: 600; text-align: center;">` +
  `Pronuncia literalmente la siguiente frase en voz alta:` +
  `</div>` +
  `<div style="color: var(--md-sys-color-on-surface-variant, #49454F); margin-bottom: 12px; font-size: 0.86rem; line-height: 1.45; text-align: center;">` +
  `Te pedimos esta frase exacta para comprobar en directo que el micrófono elegido capta bien tu voz y que el reconocimiento la transcribe palabra por palabra antes de empezar (se irá iluminando en verde al reconocerla).` +
  `</div>`;

export const STEP3_VOICE_CHECK_MESSAGE =
  `${STEP3_VOICE_CHECK_INTRO_HTML}` +
  `<div style="background: rgba(20, 33, 61, 0.04); border: 1.5px solid rgba(20, 33, 61, 0.15); border-radius: 14px; padding: 16px 20px; font-size: 1.15rem; line-height: 1.5; text-align: center; letter-spacing: 0.2px;">` +
  `«<span style="color: rgba(20, 33, 61, 0.35); font-weight: 400;">${STEP3_TEST_PHRASE}</span>»` +
  `<div style="margin-top: 12px; font-size: 0.88rem; color: #14213D; font-weight: 500; display: flex; align-items: center; justify-content: center; gap: 6px;">` +
  `🎙️ Esperando que comiences a hablar...` +
  `</div>` +
  `</div>`;

export const STEP3_READY_MESSAGE = STEP3_VOICE_CHECK_MESSAGE;

export const STEP3_VALIDATED_MESSAGE =
  `<div style="color: var(--md-sys-color-on-surface-variant, #49454F); margin-bottom: 12px; font-size: 0.95rem; text-align: center;">` +
  `¡Prueba de voz superada con éxito! Te he entendido a la perfección.` +
  `</div>` +
  `<div style="background: rgba(46, 125, 50, 0.08); border: 2px solid #2e7d32; border-radius: 14px; padding: 16px 20px; font-size: 1.15rem; line-height: 1.5; text-align: center; letter-spacing: 0.2px;">` +
  `«<span style="color: #2e7d32; font-weight: 700;">${STEP3_TEST_PHRASE}</span>»` +
  `<div style="margin-top: 12px; display: flex; align-items: center; justify-content: center; gap: 8px; font-size: 1rem; font-weight: 700; color: #2e7d32;">` +
  `<span>✅</span> OK — Frase reconocida correctamente` +
  `</div>` +
  `</div>` +
  `<div style="margin-top: 12px; font-size: 0.88rem; color: var(--md-sys-color-on-surface-variant, #49454F); text-align: center;">` +
  `Pulsa en <strong>"Comenzar a explorar"</strong> para abrir la ventana flotante.` +
  `</div>`;
export const DEFAULT_EXPLORING_TITLE = 'Prueba de voz';
export const STEP3_EXPLORING_MESSAGE =
  'La ventana flotante de Nhiko está activa. Puedes navegar por cualquier web inmobiliaria y conversar por voz en tiempo real.';
export const STEP3_PIP_CLOSED_MESSAGE =
  'La ventana flotante se ha cerrado. Pulsa en Volver a explorar para reanudar la búsqueda asistida.';

export const DEFAULT_SETUP_STEPS: ReadonlyArray<SetupStep> = [
  {
    id: 'model',
    titulo: 'Configuración de Nhiko',
    description: 'Inicializar a Nhiko para optimizar la asistencia personal en el navegador.',
    goal: 'Disponer de Nhiko 100% operativo en memoria con total privacidad local.',
    done: false,
    status: 'waiting',
  },
  {
    id: 'mic',
    titulo: 'Presentación y acceso al micrófono',
    description:
      'Explicar por qué Nhiko necesita el micrófono para funcionar por voz sin manos y conceder el permiso para elegir el dispositivo de entrada.',
    goal: 'Explicar al usuario por qué es necesario el micrófono con privacidad local, obtener autorización y seleccionar el dispositivo de entrada para interactuar por voz en tiempo real.',
    done: false,
    status: 'waiting',
  },
  {
    id: 'voice-check',
    titulo: 'Prueba de voz',
    description:
      'Comprobar en directo con una frase exacta que el micrófono elegido capta la voz y la transcribe palabra por palabra.',
    goal: 'Verificar mediante una frase exacta que el micrófono elegido capta la voz con claridad y que el reconocimiento la transcribe palabra por palabra antes de abrir el modo exploración.',
    done: false,
    status: 'waiting',
  },
];

export const SetupStatus = {
  RENDERING_CARD: 'rendering-card',
  RENDERING_LOGO: 'rendering-logo',
  RENDERING_HEADING: 'rendering-heading',
  RENDERING_STEPPER: 'rendering-stepper',
  RENDERING_PARAGRAPH: 'rendering-paragraph',
  RENDERING_ACTION: 'rendering-action',
  MOUNTED: 'mounted',
  COMPATIBLE_PARAGRAPH: 'compatible-paragraph',
  COMPATIBLE_ACTION: 'compatible-action',
  INCOMPATIBLE_PARAGRAPH: 'incompatible-paragraph',
  INCOMPATIBLE_ACTION: 'incompatible-action',
  READY_TO_DOWNLOAD: 'ready-to-download',
  START_DOWNLOAD_ACTION: 'start-download-action',
  START_DOWNLOAD_PARAGRAPH: 'start-download-paragraph',
  START_DOWNLOAD_STEPPER: 'start-download-stepper',
  DOWNLOADING_MODEL: 'downloading-model',
  MODEL_AVAILABLE: 'model-available',
  MODEL_SPEAKING_STEPPER: 'model-speaking-stepper',
  MODEL_SPEAKING_PARAGRAPH: 'model-speaking-paragraph',
  MODEL_SPEAKING_ACTION: 'model-speaking-action',
  MODEL_SPOKEN: 'model-spoken',
  MODEL_READY_STEPPER: 'model-ready-stepper',
  MODEL_READY_PARAGRAPH: 'model-ready-paragraph',
  MODEL_READY_ACTION: 'model-ready-action',
  READY_MODEL: 'ready-model',
  MIC_STEPPER: 'mic-stepper',
  MIC_HEADING: 'mic-heading',
  MIC_PARAGRAPH: 'mic-paragraph',
  MIC_ACTION: 'mic-action',
  READY_TO_REQUEST_MIC_STEPPER: 'ready-to-request-mic-stepper',
  READY_TO_REQUEST_MIC: 'ready-to-request-mic',
  REQUESTING_MIC_ACTION: 'requesting-mic-action',
  REQUESTING_MIC: 'requesting-mic',
  MIC_GRANTED_STEPPER: 'mic-granted-stepper',
  MIC_GRANTED_PARAGRAPH: 'mic-granted-paragraph',
  RENDERING_DEVICE_SELECTOR: 'rendering-device-selector',
  UPDATING_DEVICE_SELECTOR: 'updating-device-selector',
  MIC_GRANTED_ACTION: 'mic-granted-action',
  READY_TO_CONTINUE_STEP3: 'ready-to-continue-step3',
  MIC_DENIED_PARAGRAPH: 'mic-denied-paragraph',
  MIC_DENIED_ACTION: 'mic-denied-action',
  SELECTING_DEVICE: 'selecting-device',
  REMOVING_DEVICE_SELECTOR: 'removing-device-selector',
  VOICE_CHECK_STEPPER: 'voice-check-stepper',
  VOICE_CHECK_HEADING: 'voice-check-heading',
  VOICE_CHECK_PARAGRAPH: 'voice-check-paragraph',
  VOICE_CHECK_ACTION: 'voice-check-action',
  VOICE_CHECK_LISTENING_STEPPER: 'voice-check-listening-stepper',
  VOICE_CHECK_LISTENING: 'voice-check-listening',
  VOICE_CHECK_VALIDATED: 'voice-check-validated',
  VOICE_CHECK_VALIDATED_PARAGRAPH: 'voice-check-validated-paragraph',
  VOICE_CHECK_VALIDATED_ACTION: 'voice-check-validated-action',
  EXPLORE_STEPPER: 'explore-stepper',
  EXPLORE_HEADING: 'explore-heading',
  EXPLORE_PARAGRAPH: 'explore-paragraph',
  EXPLORE_ACTION: 'explore-action',
  READY_TO_START_EXPLORE: 'ready-to-start-explore',
  READY_TO_EXPLORE: 'ready-to-explore',
  UNMOUNTING_SETUP: 'unmounting-setup',
} as const;

export type SetupStatusType = (typeof SetupStatus)[keyof typeof SetupStatus];

export const STEPPER_TRANSITIONS: Readonly<Record<string, string>> = {
  [SetupStatus.START_DOWNLOAD_STEPPER]: SetupStatus.DOWNLOADING_MODEL,
  [SetupStatus.MODEL_AVAILABLE]: SetupStatus.MODEL_SPEAKING_PARAGRAPH,
  [SetupStatus.MODEL_SPEAKING_STEPPER]: SetupStatus.MODEL_SPEAKING_PARAGRAPH,
  [SetupStatus.MODEL_SPOKEN]: SetupStatus.MODEL_READY_PARAGRAPH,
  [SetupStatus.MODEL_READY_STEPPER]: SetupStatus.MODEL_READY_PARAGRAPH,
  [SetupStatus.MIC_STEPPER]: SetupStatus.MIC_HEADING,
  [SetupStatus.READY_TO_REQUEST_MIC_STEPPER]: SetupStatus.READY_TO_REQUEST_MIC,
  [SetupStatus.MIC_GRANTED_STEPPER]: SetupStatus.MIC_GRANTED_PARAGRAPH,
  [SetupStatus.VOICE_CHECK_STEPPER]: SetupStatus.VOICE_CHECK_HEADING,
  [SetupStatus.VOICE_CHECK_LISTENING_STEPPER]: SetupStatus.VOICE_CHECK_LISTENING,
  [SetupStatus.VOICE_CHECK_VALIDATED]: SetupStatus.VOICE_CHECK_VALIDATED_PARAGRAPH,
  [SetupStatus.EXPLORE_STEPPER]: SetupStatus.EXPLORE_HEADING,
} as const;

export const HEADING_TRANSITIONS: Readonly<Record<string, string>> = {
  [SetupStatus.MIC_HEADING]: SetupStatus.MIC_PARAGRAPH,
  [SetupStatus.VOICE_CHECK_HEADING]: SetupStatus.VOICE_CHECK_PARAGRAPH,
  [SetupStatus.EXPLORE_HEADING]: SetupStatus.EXPLORE_PARAGRAPH,
} as const;

export const PARAGRAPH_TRANSITIONS: Readonly<Record<string, string>> = {
  [SetupStatus.COMPATIBLE_PARAGRAPH]: SetupStatus.COMPATIBLE_ACTION,
  [SetupStatus.INCOMPATIBLE_PARAGRAPH]: SetupStatus.INCOMPATIBLE_ACTION,
  [SetupStatus.START_DOWNLOAD_PARAGRAPH]: SetupStatus.START_DOWNLOAD_STEPPER,
  [SetupStatus.MODEL_SPEAKING_PARAGRAPH]: SetupStatus.MODEL_SPEAKING_ACTION,
  [SetupStatus.MODEL_READY_PARAGRAPH]: SetupStatus.MODEL_READY_ACTION,
  [SetupStatus.MIC_PARAGRAPH]: SetupStatus.RENDERING_DEVICE_SELECTOR,
  [SetupStatus.MIC_GRANTED_PARAGRAPH]: SetupStatus.UPDATING_DEVICE_SELECTOR,
  [SetupStatus.MIC_DENIED_PARAGRAPH]: SetupStatus.MIC_DENIED_ACTION,
  [SetupStatus.VOICE_CHECK_PARAGRAPH]: SetupStatus.VOICE_CHECK_ACTION,
  [SetupStatus.VOICE_CHECK_VALIDATED_PARAGRAPH]: SetupStatus.VOICE_CHECK_VALIDATED_ACTION,
  [SetupStatus.EXPLORE_PARAGRAPH]: SetupStatus.EXPLORE_ACTION,
} as const;

export const ACTION_TRANSITIONS: Readonly<Record<string, string>> = {
  [SetupStatus.COMPATIBLE_ACTION]: SetupStatus.READY_TO_DOWNLOAD,
  [SetupStatus.START_DOWNLOAD_ACTION]: SetupStatus.START_DOWNLOAD_PARAGRAPH,
  [SetupStatus.MODEL_SPEAKING_ACTION]: SetupStatus.DOWNLOADING_MODEL,
  [SetupStatus.MODEL_READY_ACTION]: SetupStatus.READY_MODEL,
  [SetupStatus.MODEL_SPOKEN]: SetupStatus.READY_MODEL,
  [SetupStatus.REQUESTING_MIC_ACTION]: SetupStatus.REQUESTING_MIC,
  [SetupStatus.VOICE_CHECK_ACTION]: SetupStatus.VOICE_CHECK_LISTENING,
} as const;
