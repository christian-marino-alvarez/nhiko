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

export const AssistantSignalType = {
  DOWNLOAD: 'assistant.download',
  READY: 'assistant.ready',
} as const;

export const SetupSignalType = {
  REQUEST_MIC: 'setup.request-mic',
  MIC_GRANTED: 'setup.mic-granted',
} as const;

export const STEPPER_CONTAINER_ID = 'setup-steps-container';
export const STEPPER_STYLE_ID = 'nhiko-md3-stepper-style';

export const DEFAULT_STEPS: ReadonlyArray<StepDefinition> = [
  { id: 'model', label: 'Modelo', index: 1, state: 'active' },
  { id: 'mic', label: 'Micrófono', index: 2, state: 'pending' },
  { id: 'explore', label: 'Explorar', index: 3, state: 'pending' },
];
