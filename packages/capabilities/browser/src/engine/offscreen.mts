import { Browser } from '../base.mts';
import { SignalType, DataType } from '../types.mts';

const STORAGE_SESSION_ONLINE_KEY = 'signal::browser.online';

/**
 * Offscreen Browser scope.
 * Runs inside the Chrome Offscreen document with full DOM Window access.
 * Listens to native window 'online' and 'offline' events and dispatches
 * connectivity updates to chrome.storage.session.
 */
export class OffscreenBrowser extends Browser {
  static override readonly __ID__: string = 'offscreen-browser';
  static override readonly AIM: string = 'Detectar conectividad y entorno DOM dentro del documento offscreen';

  constructor(id: string = OffscreenBrowser.__ID__) {
    super(id);
  }

  protected override onInnervated(): void {
    super.onInnervated();
    this.syncInitialState();
  }

  private syncInitialState(): void {
    const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
    this.saveState(isOnline);
  }

  protected override attachNetworkListeners(): void {
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => {
        this.saveState(true);
      });
      window.addEventListener('offline', () => {
        this.saveState(false);
      });
    }
  }

  private saveState(online: boolean): void {
    if (typeof chrome !== 'undefined' && chrome.storage?.session) {
      void chrome.storage.session.set({
        [STORAGE_SESSION_ONLINE_KEY]: {
          event: SignalType.ONLINE,
          key: STORAGE_SESSION_ONLINE_KEY,
          value: { online },
          writerId: this.id,
          timestamp: Date.now(),
        },
      });
    }
  }
}

export { Browser } from '../base.mts';
export { SignalType, DataType } from '../types.mts';
export {
  browserContextSchema,
  browserSuitabilityResultSchema,
  browserSuitabilityTierSchema,
  checkSuitabilityPayloadSchema,
  detectPayloadSchema,
  userAgentInfoSchema,
  connectivityPayloadSchema,
} from '../schema.mts';
export type {
  Body,
  BrowserContext,
  BrowserSuitabilityResult,
  BrowserSuitabilityTier,
  CheckSuitabilityPayload,
  UserAgentInfo,
} from '../schema.mts';
export { __OFFSCREEN_REASONS__, OffscreenReason } from '../constants.mts';

