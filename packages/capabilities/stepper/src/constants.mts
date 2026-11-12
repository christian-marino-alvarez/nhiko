import type { StepDefinition } from './types.mts';

export const __ID__ = 'stepper';

export const AIM =
  'Renderizar y actualizar un indicador de pasos (Stepper / Steps Bar) conforme a Material Design 3 en el DOM';

export const SignalType = {
  RENDER: 'stepper.render',
  UPDATE: 'stepper.update',
  REMOVE: 'stepper.remove',
  RENDERED: 'stepper.rendered',
  UPDATED: 'stepper.updated',
  REMOVED: 'stepper.removed',
  ERROR: 'stepper.error',
} as const;

export const DataType = {
  BODY: 'BODY',
  RENDER_PAYLOAD: 'RENDER_PAYLOAD',
  RENDERED_RESULT: 'RENDERED_RESULT',
  UPDATE_PAYLOAD: 'UPDATE_PAYLOAD',
  UPDATED_RESULT: 'UPDATED_RESULT',
  REMOVE_PAYLOAD: 'REMOVE_PAYLOAD',
  REMOVED_RESULT: 'REMOVED_RESULT',
  ERROR_PAYLOAD: 'ERROR_PAYLOAD',
} as const;

export const STEPPER_CONTAINER_ID = 'setup-steps-container';
export const STEPPER_STYLE_ID = 'nhiko-md3-stepper-style';

export const MATERIAL_ICONS: Readonly<Record<string, string>> = {
  person: `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/></svg>`,
  smart_toy: `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M20 9V7c0-1.1-.9-2-2-2h-3c0-1.66-1.34-3-3-3S9 3.34 9 5H6c-1.1 0-2 .9-2 2v2c-1.66 0-3 1.34-3 3s1.34 3 3 3v4c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2v-4c1.66 0 3-1.34 3-3s-1.34-3-3-3zm-2 10H6V7h12v12zm-9-6c-.83 0-1.5-.67-1.5-1.5S8.17 10 9 10s1.5.67 1.5 1.5S9.83 13 9 13zm6 0c-.83 0-1.5-.67-1.5-1.5S14.17 10 15 10s1.5.67 1.5 1.5S15.83 13 15 13zm-3 4.5c1.66 0 3.07-.99 3.71-2.4H8.29c.64 1.41 2.05 2.4 3.71 2.4z"/></svg>`,
  mic: `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3zm5.3-3c0 3-2.54 5.1-5.3 5.1S6.7 14 6.7 11H5c0 3.41 2.72 6.23 6 6.72V21h2v-3.28c3.28-.48 6-3.3 6-6.72h-1.7z"/></svg>`,
  record_voice_over: `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M9 9c1.66 0 3-1.34 3-3s-1.34-3-3-3-3 1.34-3 3 1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V17h14v-2.5c0-2.33-4.67-3.5-7-3.5zm11.08-4.08c-.39-.39-1.02-.39-1.41 0-.39.39-.39 1.02 0 1.41 1.25 1.25 1.25 3.28 0 4.53-.39.39-.39 1.02 0 1.41.39.39 1.02.39 1.41 0 2.03-2.03 2.03-5.32 0-7.35zm2.83-2.83c-.39-.39-1.02-.39-1.41 0-.39.39-.39 1.02 0 1.41 2.81 2.81 2.81 7.37 0 10.18-.39.39-.39 1.02 0 1.41.39.39 1.02.39 1.41 0 3.59-3.59 3.59-9.41 0-13z"/></svg>`,
  picture_in_picture_alt: `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M19 11h-8v6h8v-6zm4 8V4.98C23 3.88 22.1 3 21 3H3c-1.1 0-2 .88-2 1.98V19c0 1.1.9 2 2 2h18c1.1 0 2-.9 2-2zm-2 .02H3V4.97h18v14.05z"/></svg>`,
  check: `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg>`,
};

export const DEFAULT_STEPS: ReadonlyArray<StepDefinition> = [
  { id: 'model', label: 'Nhiko', index: 1, state: 'active', icon: 'person' },
  { id: 'mic', label: 'Micrófono', index: 2, state: 'pending', icon: 'mic' },
  { id: 'explore', label: 'Explorar', index: 3, state: 'pending', icon: 'picture_in_picture_alt' },
];
