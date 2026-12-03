import { type Disposition, type Signal } from '@christian-marino-alvarez/uca-core';
import { Runtime } from '../base.mjs';
import { SignalType, DataType, type Body } from '../types.mjs';
import { clickSchema, installSchema, openPageSchema, pageOpenedSchema, ensureOffscreenSchema, offscreenReadySchema, errorSchema } from '../schema.mjs';
import { DEFAULT_OFFSCREEN_DOCUMENT_PATH, OffscreenReason } from '../constants.mjs';

declare const __ALL_OFFSCREEN_REASONS__: string[] | undefined;

function getCompiledOffscreenReasons(): chrome.offscreen.Reason[] {
  let compiled: chrome.offscreen.Reason[] = [
    OffscreenReason.DOM_SCRAPING as chrome.offscreen.Reason,
  ];
  if (
    typeof __ALL_OFFSCREEN_REASONS__ !== 'undefined' &&
    Array.isArray(__ALL_OFFSCREEN_REASONS__) &&
    __ALL_OFFSCREEN_REASONS__.length > 0
  ) {
    compiled = __ALL_OFFSCREEN_REASONS__ as chrome.offscreen.Reason[];
  }
  return compiled;
}

function ensureSharedOffscreenDocument(
  path: string = DEFAULT_OFFSCREEN_DOCUMENT_PATH,
  reasons?: chrome.offscreen.Reason[],
  justification: string = 'Offscreen execution context for Nhiko extension',
): Promise<void> {
  let resultPromise: Promise<void> = Promise.resolve();
  if (typeof chrome !== 'undefined' && chrome.offscreen) {
    const globalScope = globalThis as unknown as {
      __nhiko_offscreen_promise__?: Promise<void>;
    };

    if (globalScope.__nhiko_offscreen_promise__) {
      resultPromise = globalScope.__nhiko_offscreen_promise__;
    } else {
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
      resultPromise = globalScope.__nhiko_offscreen_promise__;
    }
  }
  return resultPromise;
}
function extensionApi(): typeof chrome {
  if (typeof chrome === 'undefined' || !chrome.runtime?.id) {
    throw new Error('Chrome extension runtime is not available in this context');
  }
  return chrome;
}

interface EngineRuntimeState {
  listening: boolean;
  onIconClicked: (tab: chrome.tabs.Tab) => void;
  onInstalled: (details: chrome.runtime.InstalledDetails) => void;
}

const ENGINE_RUNTIME_STATE = new WeakMap<EngineRuntime, EngineRuntimeState>();

/** Engine-only Chrome events, page navigation, and offscreen management. */
export class EngineRuntime extends Runtime {
  static readonly __ID__ = 'engine-runtime';
  static readonly AIM = 'Observar el icono y la instalación; abrir páginas de extensión y gestionar offscreen';

  static override disposition: Disposition<Body> = {
    aim: { description: EngineRuntime.AIM, body: {} },
    reactTo: [SignalType.OPEN_PAGE, SignalType.ENSURE_OFFSCREEN],
    inputs: [
      {
        signal: SignalType.OPEN_PAGE, type: DataType.OPEN_PAGE,
        schema: openPageSchema, description: 'Abrir página interna de la extensión',
        handler: EngineRuntime.prototype.handleOpenPage,
      },
      {
        signal: SignalType.ENSURE_OFFSCREEN, type: DataType.ENSURE_OFFSCREEN,
        schema: ensureOffscreenSchema, description: 'Asegurar la existencia del documento offscreen',
        handler: EngineRuntime.prototype.handleEnsureOffscreen,
      },
    ],
    outputs: [
      { signal: SignalType.ICON_CLICKED, type: DataType.CLICK, schema: clickSchema, description: 'Clic en el icono de la barra' },
      { signal: SignalType.INSTALLED, type: DataType.INSTALL, schema: installSchema, description: 'Primera instalación' },
      { signal: SignalType.UPDATED, type: DataType.INSTALL, schema: installSchema, description: 'Actualización de extensión' },
      { signal: SignalType.PAGE_OPENED, type: DataType.PAGE_OPENED, schema: pageOpenedSchema, description: 'Página abierta' },
      { signal: SignalType.OFFSCREEN_READY, type: DataType.OFFSCREEN_READY, schema: offscreenReadySchema, description: 'Documento offscreen disponible' },
      { signal: SignalType.ERROR, type: DataType.ERROR, schema: errorSchema, description: 'Error de runtime' },
    ],
  };

  constructor(id: string = EngineRuntime.__ID__) {
    super(id);
  }

  private getRuntime(): EngineRuntimeState {
    let rt = ENGINE_RUNTIME_STATE.get(this);
    if (!rt) {
      rt = {
        listening: false,
        onIconClicked: (tab: chrome.tabs.Tab): void => {
          this.pulse(SignalType.ICON_CLICKED, { tabId: tab.id, windowId: tab.windowId });
        },
        onInstalled: (details: chrome.runtime.InstalledDetails): void => {
          if (details.reason === 'install') {
            this.pulse(SignalType.INSTALLED, { reason: details.reason });
          } else if (details.reason === 'update') {
            this.pulse(SignalType.UPDATED, {
              reason: details.reason, previousVersion: details.previousVersion,
            });
          }
        },
      };
      ENGINE_RUNTIME_STATE.set(this, rt);
    }
    return rt;
  }

  /** Called by the current UCA Core runtime when the capability is innervated. */
  protected override onInnervated(): void {
    this.start();
  }

  public override denervate(): void {
    this.stop();
    super.denervate();
  }

  public start(): void {
    const rt = this.getRuntime();
    if (!rt.listening) {
      const api = extensionApi();
      api.action.onClicked.addListener(rt.onIconClicked);
      api.runtime.onInstalled.addListener(rt.onInstalled);
      rt.listening = true;
    }
  }

  public stop(): void {
    const rt = this.getRuntime();
    if (rt.listening) {
      const api = extensionApi();
      api.action.onClicked.removeListener(rt.onIconClicked);
      api.runtime.onInstalled.removeListener(rt.onInstalled);
      rt.listening = false;
    }
  }

  private handleOpenPage(signal: Signal): void {
    const parsed = openPageSchema.safeParse(this.extractPayload(signal.value));
    if (!parsed.success) {
      this.fail('open-page', parsed.error);
    } else {
      void this.openPage(parsed.data.path);
    }
  }

  private async activateOrCreatePageTab(
    api: ReturnType<typeof extensionApi>,
    url: string,
  ): Promise<number | undefined> {
    const existingTabs = await api.tabs.query({ url });
    const existingTab = existingTabs?.[0];
    let openedTabId: number | undefined;
    if (existingTab?.id !== undefined) {
      await api.tabs.update(existingTab.id, { active: true });
      await this.focusWindowIfPresent(api, existingTab.windowId);
      openedTabId = existingTab.id;
    } else {
      const tab = await api.tabs.create({ url });
      openedTabId = tab.id;
    }
    return openedTabId;
  }

  private async focusWindowIfPresent(
    api: ReturnType<typeof extensionApi>,
    windowId: number | undefined,
  ): Promise<void> {
    if (windowId !== undefined && api.windows?.update) {
      await api.windows.update(windowId, { focused: true });
    }
  }

  private async openPage(path: string): Promise<void> {
    let openedTabId: number | undefined;
    let errorToEmit: unknown;
    try {
      const api = extensionApi();
      // Prevent external URLs: only packaged extension pages are allowed.
      const url = api.runtime.getURL(path.replace(/^\/+/, ''));
      openedTabId = await this.activateOrCreatePageTab(api, url);
    } catch (error) {
      errorToEmit = error;
    }

    if (errorToEmit !== undefined) {
      this.fail('open-page', errorToEmit);
    } else {
      this.pulse(SignalType.PAGE_OPENED, { path, tabId: openedTabId });
    }
  }

  private handleEnsureOffscreen(signal: Signal): void {
    const parsed = ensureOffscreenSchema.safeParse(this.extractPayload(signal.value));
    if (!parsed.success) {
      this.fail('ensure-offscreen', parsed.error);
    } else {
      void this.ensureOffscreen(
        parsed.data.path ?? DEFAULT_OFFSCREEN_DOCUMENT_PATH,
        (parsed.data.reasons as chrome.offscreen.Reason[]) ?? undefined,
        parsed.data.justification ?? 'Offscreen execution context',
      );
    }
  }

  /**
   * Ensures an offscreen document exists in Chrome MV3.
   * Can be called directly or triggered via SignalType.ENSURE_OFFSCREEN.
   * Uses compiled offscreen reasons collected across capabilities if no reasons are passed.
   */
  public async ensureOffscreen(
    path: string = DEFAULT_OFFSCREEN_DOCUMENT_PATH,
    reasons?: chrome.offscreen.Reason[],
    justification: string = 'Offscreen execution context',
  ): Promise<boolean> {
    let created = false;
    let activeReasons: chrome.offscreen.Reason[] = [];
    let errorToEmit: unknown;
    try {
      activeReasons =
        reasons && reasons.length > 0 ? reasons : getCompiledOffscreenReasons();
      await ensureSharedOffscreenDocument(path, activeReasons, justification);
      created = true;
    } catch (error) {
      errorToEmit = error;
    }

    if (errorToEmit !== undefined) {
      this.fail('ensure-offscreen', errorToEmit);
    } else {
      this.pulse(SignalType.OFFSCREEN_READY, { path, reasons: activeReasons, created: true });
    }
    return created;
  }

  private fail(operation: string, error: unknown): void {
    this.pulse(SignalType.ERROR, {
      operation, message: error instanceof Error ? error.message : String(error),
    });
  }
}

export { SignalType, DataType } from '../types.mjs';
