import type { SetupStep } from './schema.mts';

export const __ID__ = 'setup';

export const CARD_ELEMENT_ID = 'setup-card';
export const LOGO_ELEMENT_ID = 'setup-logo';
export const HEADING_ELEMENT_ID = 'setup-heading';
export const STEPS_CONTAINER_ELEMENT_ID = 'setup-steps-container';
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
  'Perdone las molestias, estamos configurando su browser para optimizar la inteligencia artificial local...';
export const DEFAULT_ACTION_LABEL = 'Continuar';

export const STEP1_MESSAGE =
  'Perdone las molestias, estamos configurando su browser para optimizar la inteligencia artificial local...';
export const STEP1_READY_MESSAGE =
  '¡Modelo preparado y optimizado para su uso!';
export const STEP2_MIC_MESSAGE =
  'Estamos en el paso 2: acceso al micrófono. Como tu asistente inmobiliario personal, necesito acceso a tu micrófono para que podamos conversar en tiempo real con privacidad 100% local.';
export const STEP2_MIC_GRANTED_MESSAGE =
  '¡Micrófono configurado correctamente! Todo está listo para comenzar a explorar.';
export const STEP3_READY_MESSAGE =
  'La configuración ha finalizado con éxito. Pulsa en "Comenzar a explorar" para abrir la ventana flotante de Nhiko.';
export const DEFAULT_EXPLORING_TITLE = 'Modo Exploración';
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
    description: 'Presentación de Nhiko y concesión de permisos de audio para seleccionar el micrófono de entrada.',
    goal: 'Obtener autorización de micrófono y seleccionar el dispositivo de hardware para permitir interacción por voz en tiempo real.',
    done: false,
    status: 'waiting',
  },
  {
    id: 'explore',
    titulo: 'Apertura de exploración en Picture-in-Picture',
    description: 'Lanzar la ventana flotante Document PiP y activar la escucha interactiva y exploración asistida.',
    goal: 'Iniciar la experiencia interactiva multimodal de búsqueda de viviendas en segundo plano.',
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
  READY_TO_DOWNLOAD: 'ready-to-download',
  START_DOWNLOAD_ACTION: 'start-download-action',
  START_DOWNLOAD_PARAGRAPH: 'start-download-paragraph',
  START_DOWNLOAD_STEPPER: 'start-download-stepper',
  DOWNLOADING_MODEL: 'downloading-model',
  MODEL_READY_STEPPER: 'model-ready-stepper',
  MODEL_READY_PARAGRAPH: 'model-ready-paragraph',
  MODEL_READY_ACTION: 'model-ready-action',
  READY_MODEL: 'ready-model',
  MIC_STEPPER: 'mic-stepper',
  MIC_HEADING: 'mic-heading',
  MIC_PARAGRAPH: 'mic-paragraph',
  MIC_ACTION: 'mic-action',
  READY_TO_REQUEST_MIC: 'ready-to-request-mic',
  REQUESTING_MIC_ACTION: 'requesting-mic-action',
  REQUESTING_MIC: 'requesting-mic',
  MIC_GRANTED_STEPPER: 'mic-granted-stepper',
  MIC_GRANTED_PARAGRAPH: 'mic-granted-paragraph',
  RENDERING_DEVICE_SELECTOR: 'rendering-device-selector',
  MIC_GRANTED_ACTION: 'mic-granted-action',
  MIC_DENIED_PARAGRAPH: 'mic-denied-paragraph',
  MIC_DENIED_ACTION: 'mic-denied-action',
  SELECTING_DEVICE: 'selecting-device',
  REMOVING_DEVICE_SELECTOR: 'removing-device-selector',
  READY_TO_EXPLORE: 'ready-to-explore',
  EXPLORE_STEPPER: 'explore-stepper',
  EXPLORE_HEADING: 'explore-heading',
  EXPLORING_STEPPER: 'exploring-stepper',
  EXPLORING_HEADING: 'exploring-heading',
  EXPLORING_PARAGRAPH: 'exploring-paragraph',
  EXPLORING_ACTION: 'exploring-action',
  EXPLORING_ACTIVE: 'exploring-active',
  PIP_CLOSED_PARAGRAPH: 'pip-closed-paragraph',
  PIP_CLOSED_ACTION: 'pip-closed-action',
  RE_EXPLORE_ACTION: 're-explore-action',
  PIP_ERROR_PARAGRAPH: 'pip-error-paragraph',
  PIP_ERROR_ACTION: 'pip-error-action',
  OPENING_PIP: 'opening-pip',
  COMPLETED: 'completed',
} as const;

export type SetupStatusType = (typeof SetupStatus)[keyof typeof SetupStatus];

export const STEPPER_TRANSITIONS: Readonly<Record<string, string>> = {
  [SetupStatus.START_DOWNLOAD_STEPPER]: SetupStatus.DOWNLOADING_MODEL,
  [SetupStatus.MODEL_READY_STEPPER]: SetupStatus.MODEL_READY_PARAGRAPH,
  [SetupStatus.MIC_STEPPER]: SetupStatus.MIC_HEADING,
  [SetupStatus.MIC_GRANTED_STEPPER]: SetupStatus.MIC_GRANTED_PARAGRAPH,
  [SetupStatus.EXPLORE_STEPPER]: SetupStatus.EXPLORE_HEADING,
  [SetupStatus.EXPLORING_STEPPER]: SetupStatus.EXPLORING_PARAGRAPH,
} as const;

export const HEADING_TRANSITIONS: Readonly<Record<string, string>> = {
  [SetupStatus.MIC_HEADING]: SetupStatus.MIC_PARAGRAPH,
  [SetupStatus.EXPLORE_HEADING]: SetupStatus.OPENING_PIP,
  [SetupStatus.EXPLORING_HEADING]: SetupStatus.EXPLORING_PARAGRAPH,
} as const;

export const PARAGRAPH_TRANSITIONS: Readonly<Record<string, string>> = {
  [SetupStatus.COMPATIBLE_PARAGRAPH]: SetupStatus.COMPATIBLE_ACTION,
  [SetupStatus.START_DOWNLOAD_PARAGRAPH]: SetupStatus.START_DOWNLOAD_STEPPER,
  [SetupStatus.MODEL_READY_PARAGRAPH]: SetupStatus.MODEL_READY_ACTION,
  [SetupStatus.MIC_PARAGRAPH]: SetupStatus.MIC_ACTION,
  [SetupStatus.MIC_GRANTED_PARAGRAPH]: SetupStatus.RENDERING_DEVICE_SELECTOR,
  [SetupStatus.MIC_DENIED_PARAGRAPH]: SetupStatus.MIC_DENIED_ACTION,
  [SetupStatus.PIP_ERROR_PARAGRAPH]: SetupStatus.PIP_ERROR_ACTION,
  [SetupStatus.EXPLORING_PARAGRAPH]: SetupStatus.EXPLORING_ACTION,
  [SetupStatus.PIP_CLOSED_PARAGRAPH]: SetupStatus.PIP_CLOSED_ACTION,
} as const;

export const ACTION_TRANSITIONS: Readonly<Record<string, string>> = {
  [SetupStatus.COMPATIBLE_ACTION]: SetupStatus.READY_TO_DOWNLOAD,
  [SetupStatus.START_DOWNLOAD_ACTION]: SetupStatus.START_DOWNLOAD_PARAGRAPH,
  [SetupStatus.REQUESTING_MIC_ACTION]: SetupStatus.REQUESTING_MIC,
  [SetupStatus.EXPLORING_ACTION]: SetupStatus.EXPLORING_ACTIVE,
  [SetupStatus.PIP_CLOSED_ACTION]: SetupStatus.READY_TO_EXPLORE,
} as const;

export const CLICK_TRANSITIONS: Readonly<Record<string, string>> = {
  [SetupStatus.READY_TO_DOWNLOAD]: SetupStatus.START_DOWNLOAD_ACTION,
  [SetupStatus.READY_MODEL]: SetupStatus.MIC_STEPPER,
  [SetupStatus.READY_TO_REQUEST_MIC]: SetupStatus.REQUESTING_MIC_ACTION,
  [SetupStatus.READY_TO_EXPLORE]: SetupStatus.REMOVING_DEVICE_SELECTOR,
  [SetupStatus.PIP_CLOSED_ACTION]: SetupStatus.OPENING_PIP,
  [SetupStatus.RE_EXPLORE_ACTION]: SetupStatus.OPENING_PIP,
  [SetupStatus.PIP_ERROR_ACTION]: SetupStatus.OPENING_PIP,
} as const;
