export const __ID__ = 'tabs';
export const AIM =
  'Facade de la API chrome.tabs para gestión y observación de pestañas del navegador';
export const TABS_CAPTURE_VISIBLE_MAX_DIMENSION = 768;
export const TABS_CAPTURE_VISIBLE_DOWNSCALE_QUALITY = 0.55;
export const TABS_CAPTURE_VISIBLE_TIMEOUT_MS = 3000;
export const TABS_CAPTURE_RETRY_DELAYS_MS = [250, 450] as const;
export const TABS_CAPTURE_TRANSIENT_ERRORS = [
  'Tabs cannot be edited right now',
  'image readback failed',
  'Failed to capture tab',
  'captureVisibleTab timed out',
  'Cannot access contents of url ""',
] as const;
export const TAB_SEARCH_DISPOSITIONS = ['CURRENT_TAB', 'NEW_TAB', 'NEW_WINDOW'] as const;
