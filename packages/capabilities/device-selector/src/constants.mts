export const __ID__ = 'device-selector';

export const AIM =
  'Renderizar y gestionar la selección interactiva de dispositivos de audio (micrófonos) conforme a Material Design 3 en el DOM';

export const SignalType = {
  RENDER: 'device-selector.render',
  UPDATE: 'device-selector.update',
  REMOVE: 'device-selector.remove',
  RENDERED: 'device-selector.rendered',
  UPDATED: 'device-selector.updated',
  REMOVED: 'device-selector.removed',
  CHANGE: 'device-selector.change',
  ERROR: 'device-selector.error',
} as const;

export const DataType = {
  BODY: 'BODY',
  RENDER_PAYLOAD: 'RENDER_PAYLOAD',
  RENDERED_RESULT: 'RENDERED_RESULT',
  UPDATE_PAYLOAD: 'UPDATE_PAYLOAD',
  UPDATED_RESULT: 'UPDATED_RESULT',
  REMOVE_PAYLOAD: 'REMOVE_PAYLOAD',
  REMOVED_RESULT: 'REMOVED_RESULT',
  CHANGE_PAYLOAD: 'CHANGE_PAYLOAD',
  ERROR_PAYLOAD: 'ERROR_PAYLOAD',
} as const;

export const DEVICE_SELECTOR_CONTAINER_ID = 'nhiko-device-selector-container';
export const DEVICE_SELECTOR_SELECT_ID = 'nhiko-device-selector-select';
export const DEVICE_SELECTOR_STYLE_ID = 'nhiko-md3-device-selector-style';

export const MIC_ICON_SVG = `<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3zm5.3-3c0 3-2.54 5.1-5.3 5.1S6.7 14 6.7 11H5c0 3.41 2.72 6.23 6 6.72V21h2v-3.28c3.28-.48 6-3.3 6-6.72h-1.7z"/></svg>`;

export const CHEVRON_DOWN_SVG = `<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M7 10l5 5 5-5z"/></svg>`;

