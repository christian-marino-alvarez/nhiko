import { Browser } from '../base.mts';
import { SignalType } from '../types.mts';
import { __OFFSCREEN_REASONS__ } from '../constants.mts';

declare const __ALL_OFFSCREEN_REASONS__: string[] | undefined;

function getCompiledOffscreenReasons(): chrome.offscreen.Reason[] {
  let compiled: chrome.offscreen.Reason[] = [chrome.offscreen.Reason.DOM_SCRAPING];
  if (
    typeof __ALL_OFFSCREEN_REASONS__ !== 'undefined' &&
    Array.isArray(__ALL_OFFSCREEN_REASONS__) &&
    __ALL_OFFSCREEN_REASONS__.length > 0
  ) {
    compiled = __ALL_OFFSCREEN_REASONS__ as chrome.offscreen.Reason[];
  }
  return compiled;
}

interface EngineBrowserRuntime {
  offscreenReady: boolean;
}

const ENGINE_BROWSER_RUNTIME = new WeakMap<EngineBrowser, EngineBrowserRuntime>();

/**
 * Engine Browser scope.
 * Runs inside the Chrome Service Worker.
 * When innervated in the Service Worker, ensures the Offscreen document is created (via chrome.offscreen).
 */
export class EngineBrowser extends Browser {
  static override readonly __ID__: string = 'engine-browser';
  static override readonly AIM: string =
    'Detectar conectividad y entorno en Service Worker con soporte transparente de Offscreen';

  constructor(id: string = EngineBrowser.__ID__) {
    super(id);
  }

  private getRuntime(): EngineBrowserRuntime {
    let rt = ENGINE_BROWSER_RUNTIME.get(this);
    if (!rt) {
      rt = {
        offscreenReady: false,
      };
      ENGINE_BROWSER_RUNTIME.set(this, rt);
    }
    return rt;
  }

  protected override onInnervated(): void {
    super.onInnervated();
    void this.ensureOffscreenDocument();
  }

  private async createOffscreenDocumentIfNeeded(
    rt: { offscreenReady: boolean },
  ): Promise<void> {
    try {
      if (!(await chrome.offscreen.hasDocument())) {
        const url = chrome.runtime.getURL('app/offscreen/index.html');
        const reasons = getCompiledOffscreenReasons();
        await chrome.offscreen.createDocument({
          url,
          reasons,
          justification: 'Listen to DOM online/offline events and host offscreen capabilities',
        });
      }
      rt.offscreenReady = true;
    } catch {
      rt.offscreenReady = true;
    }
  }

  private async ensureOffscreenDocument(): Promise<void> {
    const rt = this.getRuntime();
    if (typeof chrome !== 'undefined' && chrome.offscreen) {
      await this.createOffscreenDocumentIfNeeded(rt);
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
