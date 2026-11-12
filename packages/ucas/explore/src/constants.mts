export const __ID__ = 'explore';

export const CARD_ELEMENT_ID = 'explore-card';
export const LOGO_ELEMENT_ID = 'explore-logo';
export const HEADING_ELEMENT_ID = 'explore-heading';
export const PARAGRAPH_ELEMENT_ID = 'explore-paragraph';
export const ACTION_ELEMENT_ID = 'explore-action';

export const DEFAULT_PARENT_TO = '#app';
export const DEFAULT_TITLE = 'Modo Exploración';
export const EXPLORING_START_MESSAGE =
  'Pulsa en el botón para abrir la ventana flotante de Nhiko y comenzar la búsqueda asistida por voz.';
export const EXPLORING_ACTIVE_MESSAGE =
  'La ventana flotante de Nhiko está activa. Puedes navegar por cualquier web inmobiliaria y conversar por voz en tiempo real.';
export const EXPLORING_CLOSED_MESSAGE =
  'La ventana flotante se ha cerrado. Pulsa en Volver a explorar para reanudar la búsqueda asistida.';
export const PIP_ERROR_MESSAGE =
  'No se pudo abrir la ventana flotante. Asegúrate de otorgar permisos o interactuar con el botón para reintentar.';

export const ACTION_LABEL_START = 'Comenzar a explorar';
export const ACTION_LABEL_ACTIVE = 'Ventana flotante activa';
export const ACTION_LABEL_CLOSED = 'Volver a explorar';
export const ACTION_LABEL_WAITING = 'Esperando modelo...';
export const ACTION_LABEL_RETRY = 'Reintentar apertura';

export const ExploreStatus = {
  RENDERING_CARD: 'rendering-card',
  RENDERING_LOGO: 'rendering-logo',
  RENDERING_HEADING: 'rendering-heading',
  RENDERING_PARAGRAPH: 'rendering-paragraph',
  RENDERING_ACTION: 'rendering-action',
  MOUNTED: 'mounted',
  OPENING_PIP: 'opening-pip',
  PIP_ACTIVE: 'pip-active',
  PIP_ACTIVE_PARAGRAPH: 'pip-active-paragraph',
  PIP_ACTIVE_ACTION: 'pip-active-action',
  PIP_CLOSED_PARAGRAPH: 'pip-closed-paragraph',
  PIP_CLOSED_ACTION: 'pip-closed-action',
  PIP_ERROR_PARAGRAPH: 'pip-error-paragraph',
  PIP_ERROR_ACTION: 'pip-error-action',
} as const;

export type ExploreStatusType = (typeof ExploreStatus)[keyof typeof ExploreStatus];

export const NHIKO_LOGO_SVG = `<svg viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect x="4" y="4" width="112" height="112" rx="26" fill="#FAF8F5" />
  <rect x="4.75" y="4.75" width="110.5" height="110.5" rx="25.25" stroke="#14213D" stroke-width="1.5" stroke-opacity="0.10" />
  <path d="M 60 24 L 60 84 M 60 58 C 60 44, 72 40, 82 40 C 92 40, 98 48, 98 62 L 98 84" stroke="#C89B5E" stroke-width="13.5" stroke-linecap="round" stroke-linejoin="round" />
  <path d="M 22 84 L 22 58 C 22 44, 32 40, 41 40 C 50 40, 60 46, 60 62 L 60 84" stroke="#FAF8F5" stroke-width="19.5" stroke-linecap="round" stroke-linejoin="round" />
  <path d="M 22 84 L 22 58 C 22 44, 32 40, 41 40 C 50 40, 60 46, 60 62 L 60 84" stroke="#14213D" stroke-width="13.5" stroke-linecap="round" stroke-linejoin="round" />
</svg>`;

export const NHIKO_LOGO_DATA_URI = `data:image/svg+xml;utf8,${encodeURIComponent(NHIKO_LOGO_SVG)}`;
