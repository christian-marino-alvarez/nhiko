import type { Disposition } from '@christian-marino-alvarez/uca-core';
import { Browser } from '../base.mts';
import { connectivityPayloadSchema, type Body } from '../schema.mts';
import { SignalType, DataType } from '../types.mts';

interface OffscreenBrowserRuntime {
  listening: boolean;
  onOnline: () => void;
  onOffline: () => void;
}

const OFFSCREEN_BROWSER_RUNTIME = new WeakMap<OffscreenBrowser, OffscreenBrowserRuntime>();

/**
 * Offscreen Browser scope.
 * Runs inside the Chrome Offscreen document with full DOM Window access.
 * Listens to native window 'online' and 'offline' events and pulses
 * SignalType.ONLINE / SignalType.OFFLINE on the UCA bus.
 */
export class OffscreenBrowser extends Browser {
  static override readonly __ID__: string = 'offscreen-browser';
  static override readonly AIM: string = 'Detectar conectividad y entorno DOM dentro del documento offscreen';

  static override disposition: Disposition<Body> = {
    ...Browser.disposition,
    aim: {
      description: OffscreenBrowser.AIM,
      body: {},
    },
    outputs: [
      ...(Browser.disposition.outputs ?? []),
      {
        signal: SignalType.ONLINE,
        type: DataType.CONNECTIVITY,
        schema: connectivityPayloadSchema,
        description: 'Notificación de conexión restablecida',
      },
      {
        signal: SignalType.OFFLINE,
        type: DataType.CONNECTIVITY,
        schema: connectivityPayloadSchema,
        description: 'Notificación de pérdida de conexión',
      },
    ],
  };

  constructor(id: string = OffscreenBrowser.__ID__) {
    super(id);
  }

  private getRuntime(): OffscreenBrowserRuntime {
    let rt = OFFSCREEN_BROWSER_RUNTIME.get(this);
    if (!rt) {
      rt = {
        listening: false,
        onOnline: (): void => {
          this.emitConnectivity(true);
        },
        onOffline: (): void => {
          this.emitConnectivity(false);
        },
      };
      OFFSCREEN_BROWSER_RUNTIME.set(this, rt);
    }
    return rt;
  }

  protected override onInnervated(): void {
    super.onInnervated();
    this.attachNetworkListeners();
    this.syncInitialState();
  }

  public override denervate(): void {
    this.detachNetworkListeners();
    super.denervate();
  }

  private syncInitialState(): void {
    const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
    this.emitConnectivity(isOnline);
  }

  protected override attachNetworkListeners(): void {
    const rt = this.getRuntime();
    if (!rt.listening && typeof window !== 'undefined') {
      window.addEventListener('online', rt.onOnline);
      window.addEventListener('offline', rt.onOffline);
      rt.listening = true;
    }
  }

  private detachNetworkListeners(): void {
    const rt = OFFSCREEN_BROWSER_RUNTIME.get(this);
    if (rt?.listening && typeof window !== 'undefined') {
      window.removeEventListener('online', rt.onOnline);
      window.removeEventListener('offline', rt.onOffline);
      rt.listening = false;
    }
  }

  private emitConnectivity(online: boolean): void {
    const signal = online ? SignalType.ONLINE : SignalType.OFFLINE;
    this.pulse(signal, {
      online,
      timestamp: Date.now(),
    });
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

