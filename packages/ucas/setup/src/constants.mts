export const __ID__ = 'setup';

export const CARD_ELEMENT_ID = 'setup-card';
export const LOGO_ELEMENT_ID = 'setup-logo';
export const HEADING_ELEMENT_ID = 'setup-heading';
export const PARAGRAPH_ELEMENT_ID = 'setup-paragraph';
export const PROGRESS_CONTAINER_ELEMENT_ID = 'setup-progress-container';
export const PROGRESS_BAR_ELEMENT_ID = 'setup-progress-bar';
export const PROGRESS_LABEL_ELEMENT_ID = 'setup-progress-label';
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
  'Comprobando la compatibilidad de tu equipo con IA local...';
export const DEFAULT_ACTION_LABEL = 'Continuar';

export const PARAGRAPH_TRANSITIONS: Readonly<Record<string, string>> = {
  'compatible-paragraph': 'compatible-action',
  'start-download-paragraph': 'configuring-assistant',
  'model-ready-paragraph': 'model-ready-action',
  'mic-paragraph': 'mic-action',
  'mic-granted-paragraph': 'mic-granted-action',
  'mic-denied-paragraph': 'mic-denied-action',
} as const;

export const ACTION_TRANSITIONS: Readonly<Record<string, string>> = {
  'compatible-action': 'ready-to-download',
  'start-download-action': 'start-download-paragraph',
  'model-ready-action': 'ready-model',
  'mic-action': 'ready-to-request-mic',
  'requesting-mic-action': 'requesting-mic',
  'mic-granted-action': 'ready-to-explore',
  'mic-denied-action': 'ready-to-request-mic',
  're-explore-action': 'ready-to-explore',
} as const;

export const CLICK_TRANSITIONS: Readonly<Record<string, string>> = {
  'ready-to-download': 'start-download-action',
  'ready-model': 'mic-heading',
  'ready-to-request-mic': 'requesting-mic-action',
  'mic-granted-action': 'completed',
  'ready-to-explore': 'completed',
} as const;


