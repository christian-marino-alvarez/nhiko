import { Browser } from '../base.mts';
import { SignalType } from '../types.mts';
import { __OFFSCREEN_REASONS__ } from '../constants.mts';

const STORAGE_SESSION_ONLINE_KEY = 'signal::browser.online';

interface EngineBrowserRuntime {
  offscreenReady: boolean;
  storageListenerAttached: boolean;
  onStorageChanged: (
    changes: { [key: string]: chrome.storage.StorageChange },
    areaName: string,
  ) => void;
}

const ENGINE_BROWSER_RUNTIME = new WeakMap<EngineBrowser, EngineBrowserRuntime>();

/**
 * Offscreen Browser class.
 * Runs inside the Chrome Offscreen document with full DOM Window access.
 * Listens to native window 'online' and 'offline' events and dispatches
 * connectivity updates.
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
    this.pulse(isOnline ? SignalType.ONLINE : SignalType.OFFLINE, {
      online: isOnline,
      timestamp: Date.now(),
    });
  }
}

/**
 * Engine Browser scope.
 * Runs inside the Chrome Service Worker.
 * When innervated in the Service Worker:
 * 1. Checks and automatically ensures the Offscreen document is created (via chrome.offscreen).
 * 2. Bridges window 'online' / 'offline' events emitted by Offscreen via chrome.storage.session.
 * 3. Transparently pulses SignalType.ONLINE and SignalType.OFFLINE to the Engine UCA.
 */
export class EngineBrowser extends Browser {
  static override readonly __ID__: string = 'engine-browser';
  static override readonly AIM: string = 'Detectar conectividad y entorno en Service Worker con soporte transparente de Offscreen';

  constructor(id: string = EngineBrowser.__ID__) {
    super(id);
  }

  private getRuntime(): EngineBrowserRuntime {
    let rt = ENGINE_BROWSER_RUNTIME.get(this);
    if (!rt) {
      rt = {
        offscreenReady: false,
        storageListenerAttached: false,
        onStorageChanged: (changes, areaName) => {
          this.handleStorageChanged(changes, areaName);
        },
      };
      ENGINE_BROWSER_RUNTIME.set(this, rt);
    }
    return rt;
  }

  protected override onInnervated(): void {
    super.onInnervated();
    this.attachStorageBridge();
    void this.ensureOffscreenDocument();
  }

  public override denervate(): void {
    this.detachStorageBridge();
    super.denervate();
  }

  private async createOffscreenDocumentIfNeeded(
    rt: { offscreenReady: boolean },
  ): Promise<void> {
    try {
      if (!(await chrome.offscreen.hasDocument())) {
        const url = chrome.runtime.getURL('app/offscreen/index.html');
        await chrome.offscreen.createDocument({
          url,
          reasons: [chrome.offscreen.Reason.DOM_SCRAPING],
          justification: 'Listen to DOM online/offline events for Browser capability',
        });
      }
      rt.offscreenReady = true;
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (!msg.includes('Only a single offscreen document')) {
        console.error('[EngineBrowser] Failed to create offscreen document:', error);
      }
      rt.offscreenReady = true;
    }
  }

  private async ensureOffscreenDocument(): Promise<void> {
    const rt = this.getRuntime();
    if (typeof chrome === 'undefined' || !chrome.offscreen) {
      console.warn('[EngineBrowser] chrome.offscreen API not available');
    } else {
      await this.createOffscreenDocumentIfNeeded(rt);
    }
  }

  private pulseOnlineConnectivityState(onlineState: boolean): void {
    if (onlineState) {
      this.pulse(SignalType.ONLINE, {
        online: true,
        timestamp: Date.now(),
      });
    } else {
      this.pulse(SignalType.OFFLINE, {
        online: false,
        timestamp: Date.now(),
      });
    }
  }

  private handleStorageChanged(
    changes: { [key: string]: chrome.storage.StorageChange },
    areaName: string,
  ): void {
    const change = areaName === 'session' ? changes[STORAGE_SESSION_ONLINE_KEY] : undefined;
    const rawValue = change?.newValue;
    const onlineState =
      rawValue && typeof rawValue === 'object' && 'value' in rawValue
        ? (rawValue as { value?: { online?: boolean } }).value?.online
        : (rawValue as { online?: boolean } | undefined)?.online;
    if (typeof onlineState === 'boolean') {
      this.pulseOnlineConnectivityState(onlineState);
    }
  }

  private attachStorageBridge(): void {
    const rt = this.getRuntime();
    const canAttachSession =
      !rt.storageListenerAttached && typeof chrome !== 'undefined' && Boolean(chrome.storage?.session?.onChanged);
    const canAttachGlobal =
      !rt.storageListenerAttached && typeof chrome !== 'undefined' && Boolean(chrome.storage?.onChanged);
    if (canAttachSession) {
      chrome.storage.session.onChanged.addListener(rt.onStorageChanged as any);
      rt.storageListenerAttached = true;
    } else if (canAttachGlobal) {
      chrome.storage.onChanged.addListener(rt.onStorageChanged);
      rt.storageListenerAttached = true;
    }
  }

  private detachStorageBridge(): void {
    const rt = this.getRuntime();
    const canDetachSession =
      rt.storageListenerAttached && typeof chrome !== 'undefined' && Boolean(chrome.storage?.session?.onChanged);
    const canDetachGlobal =
      rt.storageListenerAttached && typeof chrome !== 'undefined' && Boolean(chrome.storage?.onChanged);
    if (canDetachSession) {
      chrome.storage.session.onChanged.removeListener(rt.onStorageChanged as any);
      rt.storageListenerAttached = false;
    } else if (canDetachGlobal) {
      chrome.storage.onChanged.removeListener(rt.onStorageChanged);
      rt.storageListenerAttached = false;
    }
  }
}

export { EngineBrowser as Browser } from './index.mts';
export { SignalType, DataType } from '../types.mts';
export {
  browserContextSchema,
  detectPayloadSchema,
  userAgentInfoSchema,
  connectivityPayloadSchema,
} from '../schema.mts';
export type { BrowserContext, UserAgentInfo, Body } from '../schema.mts';
export { __OFFSCREEN_REASONS__, OffscreenReason } from '../constants.mts';
