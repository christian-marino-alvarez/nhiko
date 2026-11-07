import { Browser } from '../index.mts';
import { SignalType } from '../types.mts';
import { __OFFSCREEN_REASONS__ } from '../constants.mts';
import {
  DEFAULT_OFFSCREEN_DOCUMENT_PATH,
  getCompiledOffscreenReasons,
} from '@nhiko/capability-runtime/constants';

const STORAGE_SESSION_ONLINE_KEY = 'signal::browser.online';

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

  private offscreenReady = false;
  private storageListenerAttached = false;

  constructor(id: string = EngineBrowser.__ID__) {
    super(id);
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

  private async ensureOffscreenDocument(): Promise<void> {
    if (typeof chrome === 'undefined' || !chrome.offscreen) {
      console.warn('[EngineBrowser] chrome.offscreen API not available');
      return;
    }

    try {
      const hasDocument = await chrome.offscreen.hasDocument();
      if (!hasDocument) {
        const reasons = getCompiledOffscreenReasons();
        const url = chrome.runtime.getURL(DEFAULT_OFFSCREEN_DOCUMENT_PATH);
        console.log('[EngineBrowser] Creating offscreen document:', { url, reasons });
        await chrome.offscreen.createDocument({
          url,
          reasons,
          justification: 'Listen to DOM online/offline events for Browser capability',
        });
        console.log('[EngineBrowser] Offscreen document created successfully');
      } else {
        console.log('[EngineBrowser] Offscreen document already exists');
      }
      this.offscreenReady = true;
    } catch (error) {
      console.error('[EngineBrowser] Failed to create offscreen document:', error);
      this.offscreenReady = true;
    }
  }

  private readonly onStorageChanged = (
    changes: { [key: string]: chrome.storage.StorageChange },
    areaName: string,
  ): void => {
    if (areaName !== 'session') {
      return;
    }

    const change = changes[STORAGE_SESSION_ONLINE_KEY];
    if (change && change.newValue !== undefined) {
      const rawValue = change.newValue;
      // Value can be { value: { online: boolean } } or { online: boolean }
      const onlineState = (rawValue && typeof rawValue === 'object' && 'value' in rawValue)
        ? (rawValue as { value?: { online?: boolean } }).value?.online
        : (rawValue as { online?: boolean })?.online;

      if (typeof onlineState === 'boolean') {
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
    }
  };

  private attachStorageBridge(): void {
    if (this.storageListenerAttached) {
      return;
    }
    if (typeof chrome !== 'undefined' && chrome.storage?.session?.onChanged) {
      chrome.storage.session.onChanged.addListener(this.onStorageChanged as any);
      this.storageListenerAttached = true;
    } else if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
      chrome.storage.onChanged.addListener(this.onStorageChanged);
      this.storageListenerAttached = true;
    }
  }

  private detachStorageBridge(): void {
    if (!this.storageListenerAttached) {
      return;
    }
    if (typeof chrome !== 'undefined' && chrome.storage?.session?.onChanged) {
      chrome.storage.session.onChanged.removeListener(this.onStorageChanged as any);
      this.storageListenerAttached = false;
    } else if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
      chrome.storage.onChanged.removeListener(this.onStorageChanged);
      this.storageListenerAttached = false;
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
