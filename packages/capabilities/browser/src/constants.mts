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

/**
 * Offscreen reasons required by Browser capability:
 * - DOM_SCRAPING: Listen to DOM window online/offline events reliably
 */
export const __OFFSCREEN_REASONS__: readonly OffscreenReason[] = [
  OffscreenReason.DOM_SCRAPING,
];

