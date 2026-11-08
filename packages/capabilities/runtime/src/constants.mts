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

/**
 * Ensures an offscreen document exists in Chrome MV3 with shared in-flight deduplication.
 * Chrome MV3 permits only a single offscreen document per extension, and concurrent
 * createDocument calls will throw "Only a single offscreen document may be created."
 */
export async function ensureSharedOffscreenDocument(
  path: string = DEFAULT_OFFSCREEN_DOCUMENT_PATH,
  reasons?: chrome.offscreen.Reason[],
  justification: string = 'Offscreen execution context for Nhiko extension',
): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.offscreen) {
    return;
  }

  const globalScope = globalThis as unknown as {
    __nhiko_offscreen_promise__?: Promise<void>;
  };

  if (globalScope.__nhiko_offscreen_promise__) {
    return globalScope.__nhiko_offscreen_promise__;
  }

  globalScope.__nhiko_offscreen_promise__ = (async () => {
    try {
      const hasDocument = await chrome.offscreen.hasDocument();
      if (!hasDocument) {
        const activeReasons =
          reasons && reasons.length > 0 ? reasons : getCompiledOffscreenReasons();
        const url = chrome.runtime.getURL(path.replace(/^\/+/, ''));
        await chrome.offscreen.createDocument({
          url,
          reasons: activeReasons,
          justification,
        });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!msg.includes('Only a single offscreen document')) {
        console.warn('[Nhiko:Runtime] Error ensuring offscreen document:', err);
      }
    } finally {
      globalScope.__nhiko_offscreen_promise__ = undefined;
    }
  })();

  return globalScope.__nhiko_offscreen_promise__;
}

