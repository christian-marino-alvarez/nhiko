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
export const BROWSER_MIN_CHROME_VERSION = 116;
export const BROWSER_RECOMMENDED_CHROME_VERSION = 128;
export const BROWSER_NANO_CHROME_VERSION = 138;

export const BROWSER_MIN_RAM_GB = 4;
export const BROWSER_RECOMMENDED_RAM_GB = 8;
export const BROWSER_MIN_CPU_CORES = 4;

export const BROWSER_MIN_STORAGE_MB = 350;
export const BROWSER_RECOMMENDED_STORAGE_MB = 1024;
export const BROWSER_NANO_STORAGE_MB = 22528;

export const BROWSER_SUITABILITY_TIERS = [
  'unsupported',
  'cloud_minimal',
  'recommended',
  'hybrid_nano',
] as const;

export const BROWSER_WASM_SIMD_PROBE_BYTES = [
  0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15,
  253, 98, 11,
] as const;

export const __OFFSCREEN_REASONS__: readonly OffscreenReason[] = [
  OffscreenReason.DOM_SCRAPING,
];

