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

declare const __ALL_OFFSCREEN_REASONS__: string[] | undefined;

export const DEFAULT_OFFSCREEN_DOCUMENT_PATH = 'app/offscreen/index.html';

/**
 * Returns all compiled offscreen reasons collected across capabilities at build time,
 * falling back to [DOM_SCRAPING] if not injected.
 */
export function getCompiledOffscreenReasons(): chrome.offscreen.Reason[] {
  if (typeof __ALL_OFFSCREEN_REASONS__ !== 'undefined' && Array.isArray(__ALL_OFFSCREEN_REASONS__) && __ALL_OFFSCREEN_REASONS__.length > 0) {
    return __ALL_OFFSCREEN_REASONS__ as chrome.offscreen.Reason[];
  }
  return [OffscreenReason.DOM_SCRAPING as chrome.offscreen.Reason];
}

