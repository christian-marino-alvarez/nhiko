import { type Disposition, type Signal } from '@christian-marino-alvarez/uca-core';
import { Runtime } from '../index.mjs';
import { SignalType, DataType, type Body } from '../types.mjs';
import { clickSchema, installSchema, openPageSchema, pageOpenedSchema, ensureOffscreenSchema, offscreenReadySchema, errorSchema } from '../schema.mjs';
import { DEFAULT_OFFSCREEN_DOCUMENT_PATH, OffscreenReason, getCompiledOffscreenReasons } from '../constants.mjs';
function extensionApi(): typeof chrome {
  if (typeof chrome === 'undefined' || !chrome.runtime?.id) {
    throw new Error('Chrome extension runtime is not available in this context');
  }
  return chrome;
}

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

  private listening = false;

  constructor(id: string = EngineRuntime.__ID__) {
    super(id);
  }

  private readonly onIconClicked = (tab: chrome.tabs.Tab): void => {
    this.pulse(SignalType.ICON_CLICKED, { tabId: tab.id, windowId: tab.windowId });
  };

  private readonly onInstalled = (details: chrome.runtime.InstalledDetails): void => {
    if (details.reason === 'install') {
      this.pulse(SignalType.INSTALLED, { reason: details.reason });
    } else if (details.reason === 'update') {
      this.pulse(SignalType.UPDATED, {
        reason: details.reason, previousVersion: details.previousVersion,
      });
    }
  };

  /** Called by the current UCA Core runtime when the capability is innervated. */
  protected override onInnervated(): void {
    this.start();
  }

  public override denervate(): void {
    this.stop();
    super.denervate();
  }

  public start(): void {
    if (this.listening) return;
    const api = extensionApi();
    api.action.onClicked.addListener(this.onIconClicked);
    api.runtime.onInstalled.addListener(this.onInstalled);
    this.listening = true;
  }

  public stop(): void {
    if (!this.listening) return;
    const api = extensionApi();
    api.action.onClicked.removeListener(this.onIconClicked);
    api.runtime.onInstalled.removeListener(this.onInstalled);
    this.listening = false;
  }

  private handleOpenPage(signal: Signal): void {
    const parsed = openPageSchema.safeParse(this.extractPayload(signal.value));
    if (!parsed.success) {
      this.fail('open-page', parsed.error);
      return;
    }
    void this.openPage(parsed.data.path);
  }

  private async openPage(path: string): Promise<void> {
    try {
      const api = extensionApi();
      // Prevent external URLs: only packaged extension pages are allowed.
      const url = api.runtime.getURL(path.replace(/^\/+/, ''));
      const tab = await api.tabs.create({ url });
      this.pulse(SignalType.PAGE_OPENED, { path, tabId: tab.id });
    } catch (error) {
      this.fail('open-page', error);
    }
  }

  private handleEnsureOffscreen(signal: Signal): void {
    const parsed = ensureOffscreenSchema.safeParse(this.extractPayload(signal.value));
    if (!parsed.success) {
      this.fail('ensure-offscreen', parsed.error);
      return;
    }
    void this.ensureOffscreen(
      parsed.data.path ?? DEFAULT_OFFSCREEN_DOCUMENT_PATH,
      (parsed.data.reasons as chrome.offscreen.Reason[]) ?? undefined,
      parsed.data.justification ?? 'Offscreen execution context'
    );
  }

  /**
   * Ensures an offscreen document exists in Chrome MV3.
   * Can be called directly or triggered via SignalType.ENSURE_OFFSCREEN.
   * Uses compiled offscreen reasons collected across capabilities if no reasons are passed.
   */
  public async ensureOffscreen(
    path: string = DEFAULT_OFFSCREEN_DOCUMENT_PATH,
    reasons?: chrome.offscreen.Reason[],
    justification: string = 'Offscreen execution context'
  ): Promise<boolean> {
    try {
      const api = extensionApi();
      if (!api.offscreen || typeof api.offscreen.hasDocument !== 'function') {
        throw new Error('chrome.offscreen API is not available in this context');
      }

      const activeReasons = reasons && reasons.length > 0
        ? reasons
        : getCompiledOffscreenReasons();

      const hasDocument = await api.offscreen.hasDocument();
      if (!hasDocument) {
        const url = api.runtime.getURL(path.replace(/^\/+/, ''));
        await api.offscreen.createDocument({
          url,
          reasons: activeReasons,
          justification,
        });
        this.pulse(SignalType.OFFSCREEN_READY, { path, reasons: activeReasons, created: true });
        return true;
      } else {
        this.pulse(SignalType.OFFSCREEN_READY, { path, reasons: activeReasons, created: false });
        return false;
      }
    } catch (error) {
      this.fail('ensure-offscreen', error);
      return false;
    }
  }

  private fail(operation: string, error: unknown): void {
    this.pulse(SignalType.ERROR, {
      operation, message: error instanceof Error ? error.message : String(error),
    });
  }
}

export { SignalType, DataType } from '../types.mjs';
