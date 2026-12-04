// Chrome Offscreen Reason constants
// See: https://developer.chrome.com/docs/extensions/reference/api/offscreen#type-Reason
export const OffscreenReason = {
  AUDIO_PLAYBACK: 'AUDIO_PLAYBACK',
  BLOBS: 'BLOBS',
  CLIPBOARD: 'CLIPBOARD',
  DISPLAY_MEDIA: 'DISPLAY_MEDIA',
  DOM_PARSER: 'DOM_PARSER',
  DOM_SCRAPING: 'DOM_SCRAPING',
  GEOLOCATION: 'GEOLOCATION',
  IFRAME_SCRIPTING: 'IFRAME_SCRIPTING',
  LOCAL_STORAGE: 'LOCAL_STORAGE',
  MATCH_MEDIA: 'MATCH_MEDIA',
  TESTING: 'TESTING',
  USER_MEDIA: 'USER_MEDIA',
  WEB_RTC: 'WEB_RTC',
  WORKERS: 'WORKERS',
} as const;

export type OffscreenReason = (typeof OffscreenReason)[keyof typeof OffscreenReason];

export const DEFAULT_OFFSCREEN_DOCUMENT_PATH = 'app/offscreen/index.html';

export const DEFAULT_APP_PAGE_PATH = 'app/pages/index.html';

export const RELOAD_FLUSH_DELAY_MS = 120;

export const AUTHORIZED_EXTERNAL_ORIGINS = [
  'https://nhiko.com',
  'https://www.nhiko.com',
  'https://beta.nhiko.com',
  'https://nhiko.app',
  'https://www.nhiko.app',
  'https://beta.nhiko.app',
  'https://nhiko.uk',
  'https://www.nhiko.uk',
  'https://beta.nhiko.uk',
] as const;

export const ExternalRuntimeAction = {
  CHECK_UPDATE: 'nhiko.check-update',
  APPLY_UPDATE: 'nhiko.apply-update',
  OPEN_APP: 'nhiko.open-app',
} as const;

export type ExternalRuntimeAction =
  (typeof ExternalRuntimeAction)[keyof typeof ExternalRuntimeAction];

export const UpdateCheckReason = {
  UPDATE_AVAILABLE: 'update_available',
  NO_UPDATE: 'no_update',
  THROTTLED: 'throttled',
} as const;

export type UpdateCheckReason =
  (typeof UpdateCheckReason)[keyof typeof UpdateCheckReason];
