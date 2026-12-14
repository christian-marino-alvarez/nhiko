import { type Disposition, type Signal } from '@christian-marino-alvarez/uca-core';
import { Runtime } from '../base.mjs';
import {
  SignalType,
  DataType,
  type Body,
  type ExternalMessage,
  type UpdateCheckResponse,
} from '../types.mjs';
import {
  clickSchema,
  installSchema,
  openPageSchema,
  pageOpenedSchema,
  ensureOffscreenSchema,
  offscreenReadySchema,
  updateAvailableSchema,
  externalMessageSchema,
  errorSchema,
} from '../schema.mjs';
import {
  AUTHORIZED_EXTERNAL_ORIGINS,
  DEFAULT_APP_PAGE_PATH,
  DEFAULT_OFFSCREEN_DOCUMENT_PATH,
  ExternalRuntimeAction,
  OffscreenReason,
  RELOAD_FLUSH_DELAY_MS,
  UpdateCheckReason,
} from '../constants.mjs';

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
  pendingUpdateVersion?: string;
  pendingOpenByBaseUrl: Map<string, Promise<number | undefined>>;
  onIconClicked: (tab: chrome.tabs.Tab) => void;
  onInstalled: (details: chrome.runtime.InstalledDetails) => void;
  onStartup: () => void;
  onUpdateAvailable: (details: chrome.runtime.UpdateAvailableDetails) => void;
  onMessageExternal: (
    message: unknown,
    sender: chrome.runtime.MessageSender,
    sendResponse: (response?: unknown) => void,
  ) => boolean;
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
      { signal: SignalType.UPDATE_AVAILABLE, type: DataType.UPDATE_AVAILABLE, schema: updateAvailableSchema, description: 'Nueva versión detectada por Chrome' },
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
        pendingUpdateVersion: undefined,
        pendingOpenByBaseUrl: new Map<string, Promise<number | undefined>>(),
        onIconClicked: (tab: chrome.tabs.Tab): void => {
          this.pulse(SignalType.ICON_CLICKED, { tabId: tab.id, windowId: tab.windowId });
        },
        onInstalled: (details: chrome.runtime.InstalledDetails): void => {
          this.dispatchInstallEvent(details);
        },
        onStartup: (): void => {
          this.pulse(SignalType.UPDATED, { reason: 'startup' });
        },
        onUpdateAvailable: (details: chrome.runtime.UpdateAvailableDetails): void => {
          this.handleUpdateAvailableEvent(details);
        },
        onMessageExternal: (
          message: unknown,
          sender: chrome.runtime.MessageSender,
          sendResponse: (response?: unknown) => void,
        ): boolean => this.handleExternalMessage(message, sender, sendResponse),
      };
      ENGINE_RUNTIME_STATE.set(this, rt);
    }
    return rt;
  }

  private dispatchInstallEvent(details: chrome.runtime.InstalledDetails): void {
    if (details.reason === 'install') {
      this.pulse(SignalType.INSTALLED, { reason: details.reason });
    } else if (details.reason === 'update') {
      this.pulse(SignalType.UPDATED, {
        reason: details.reason,
        previousVersion: details.previousVersion,
      });
    }
  }

  private handleUpdateAvailableEvent(details: chrome.runtime.UpdateAvailableDetails): void {
    const rt = this.getRuntime();
    rt.pendingUpdateVersion = details.version;
    this.pulse(SignalType.UPDATE_AVAILABLE, { version: details.version });
  }

  private resolveSenderOrigin(sender: chrome.runtime.MessageSender): string {
    let origin = typeof sender.origin === 'string' ? sender.origin.trim().toLowerCase() : '';
    if (!origin && typeof sender.url === 'string' && sender.url.trim().length > 0) {
      try {
        const parsed = new URL(sender.url);
        origin = parsed.origin.toLowerCase();
      } catch {
        origin = '';
      }
    }
    return origin;
  }

  private isAuthorizedExternalSender(sender: chrome.runtime.MessageSender): boolean {
    const origin = this.resolveSenderOrigin(sender);
    const isProductionOrigin = (AUTHORIZED_EXTERNAL_ORIGINS as readonly string[]).includes(origin);
    const isLoopbackOrigin = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
    return isProductionOrigin || isLoopbackOrigin;
  }

  private handleExternalMessage(
    message: unknown,
    sender: chrome.runtime.MessageSender,
    sendResponse: (response?: unknown) => void,
  ): boolean {
    const originAuthorized = this.isAuthorizedExternalSender(sender);
    const parsed = originAuthorized ? externalMessageSchema.safeParse(message) : null;
    const isValidRequest = Boolean(originAuthorized && parsed?.success);
    if (isValidRequest && parsed?.success) {
      void this.handleExternalAction(parsed.data.action, sendResponse);
    } else {
      const errorMessage = originAuthorized
        ? 'Unsupported external runtime action'
        : 'Unauthorized external origin';
      sendResponse({ ok: false, error: errorMessage });
    }
    return isValidRequest;
  }

  private applyPendingUpdateIfAvailable(
    rt: EngineRuntimeState,
    sendResponse: (response?: unknown) => void,
  ): void {
    if (rt.pendingUpdateVersion) {
      sendResponse({ reloading: true, targetVersion: rt.pendingUpdateVersion });
      setTimeout(() => {
        extensionApi().runtime.reload();
      }, RELOAD_FLUSH_DELAY_MS);
    } else {
      sendResponse({ reloading: false, reason: 'no_pending_update' });
    }
  }

  private async handleExternalAction(
    action: ExternalMessage['action'],
    sendResponse: (response?: unknown) => void,
  ): Promise<void> {
    const rt = this.getRuntime();
    switch (action) {
      case ExternalRuntimeAction.CHECK_UPDATE: {
        const updateStatus = await this.resolveUpdateCheck(rt);
        sendResponse(updateStatus);
        break;
      }
      case ExternalRuntimeAction.APPLY_UPDATE: {
        this.applyPendingUpdateIfAvailable(rt, sendResponse);
        break;
      }
      case ExternalRuntimeAction.OPEN_APP: {
        void this.openPage(DEFAULT_APP_PAGE_PATH);
        sendResponse({ opened: true });
        break;
      }
      default: {
        sendResponse({ ok: false });
        break;
      }
    }
  }

  private async resolveUpdateCheck(rt: EngineRuntimeState): Promise<UpdateCheckResponse> {
    const api = extensionApi();
    const manifest = api.runtime.getManifest();
    const currentVersion = manifest.version ?? '1.0.0';
    let result: UpdateCheckResponse = {
      installed: true,
      currentVersion,
      reason: UpdateCheckReason.NO_UPDATE,
    };

    if (rt.pendingUpdateVersion) {
      result = {
        installed: true,
        currentVersion,
        reason: UpdateCheckReason.UPDATE_AVAILABLE,
        availableVersion: rt.pendingUpdateVersion,
      };
    } else {
      result = await this.queryChromeUpdateCheck(rt, currentVersion);
    }
    return result;
  }

  private async queryChromeUpdateCheck(
    rt: EngineRuntimeState,
    currentVersion: string,
  ): Promise<UpdateCheckResponse> {
    let response: UpdateCheckResponse = {
      installed: true,
      currentVersion,
      reason: UpdateCheckReason.NO_UPDATE,
    };
    try {
      const api = extensionApi();
      const check = await api.runtime.requestUpdateCheck();
      response = this.mapChromeUpdateResult(rt, currentVersion, check);
    } catch {
      response = {
        installed: true,
        currentVersion,
        reason: UpdateCheckReason.NO_UPDATE,
      };
    }
    return response;
  }

  private mapChromeUpdateResult(
    rt: EngineRuntimeState,
    currentVersion: string,
    check: chrome.runtime.RequestUpdateCheckResult,
  ): UpdateCheckResponse {
    let response: UpdateCheckResponse = {
      installed: true,
      currentVersion,
      reason: UpdateCheckReason.NO_UPDATE,
    };
    switch (check.status) {
      case 'update_available': {
        rt.pendingUpdateVersion = check.version;
        response = {
          installed: true,
          currentVersion,
          reason: UpdateCheckReason.UPDATE_AVAILABLE,
          availableVersion: check.version,
        };
        break;
      }
      case 'throttled': {
        response = {
          installed: true,
          currentVersion,
          reason: UpdateCheckReason.THROTTLED,
        };
        break;
      }
      default: {
        response = {
          installed: true,
          currentVersion,
          reason: UpdateCheckReason.NO_UPDATE,
        };
        break;
      }
    }
    return response;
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
      api.runtime.onStartup?.addListener(rt.onStartup);
      api.runtime.onUpdateAvailable?.addListener(rt.onUpdateAvailable);
      api.runtime.onMessageExternal?.addListener(rt.onMessageExternal);
      rt.listening = true;
    }
  }

  public stop(): void {
    const rt = this.getRuntime();
    if (rt.listening) {
      const api = extensionApi();
      api.action.onClicked.removeListener(rt.onIconClicked);
      api.runtime.onInstalled.removeListener(rt.onInstalled);
      api.runtime.onStartup?.removeListener(rt.onStartup);
      api.runtime.onUpdateAvailable?.removeListener(rt.onUpdateAvailable);
      api.runtime.onMessageExternal?.removeListener(rt.onMessageExternal);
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
    const baseUrl = url.split(/[?#]/)[0];
    const queryPattern = `${baseUrl}*`;
    const existingTabs = await api.tabs.query({ url: queryPattern });
    const existingTab = existingTabs?.[0];
    let openedTabId: number | undefined;
    if (existingTab?.id !== undefined) {
      const updateProps: chrome.tabs.UpdateProperties =
        existingTab.url !== url ? { active: true, url } : { active: true };
      await api.tabs.update(existingTab.id, updateProps);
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

  private async runSingleFlightOpenPage(
    api: ReturnType<typeof extensionApi>,
    url: string,
    previousOpen: Promise<number | undefined> | undefined,
  ): Promise<number | undefined> {
    if (previousOpen) {
      try {
        await previousOpen;
      } catch {
        // Swallow prior open failure so a fresh retry can proceed.
      }
    }
    const openedTabId = await this.activateOrCreatePageTab(api, url);
    return openedTabId;
  }

  private async openSingleFlightPage(
    api: ReturnType<typeof extensionApi>,
    url: string,
  ): Promise<number | undefined> {
    const rt = this.getRuntime();
    const baseUrl = url.split(/[?#]/)[0];
    const previousOpen = rt.pendingOpenByBaseUrl.get(baseUrl);
    const currentPromise = this.runSingleFlightOpenPage(api, url, previousOpen);
    rt.pendingOpenByBaseUrl.set(baseUrl, currentPromise);
    let openedTabId: number | undefined;
    try {
      openedTabId = await currentPromise;
    } finally {
      if (rt.pendingOpenByBaseUrl.get(baseUrl) === currentPromise) {
        rt.pendingOpenByBaseUrl.delete(baseUrl);
      }
    }
    return openedTabId;
  }

  private async openPage(path: string): Promise<void> {
    let openedTabId: number | undefined;
    let errorToEmit: unknown;
    try {
      const api = extensionApi();
      // Prevent external URLs: only packaged extension pages are allowed.
      const normalizedPath = path.replace(/^\/+/, '');
      const url = api.runtime.getURL(normalizedPath);
      openedTabId = await this.openSingleFlightPage(api, url);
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
