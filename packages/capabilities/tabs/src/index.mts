import { Tabs as TabsDriver } from '@extensio/driver-tabs';
import { Capability, type Disposition, type Signal } from '@extensio/uca/core';
import {
  __ID__,
  AIM,
  DEFAULT_GOOGLE_SEARCH_PREFIX,
} from './constants.mts';
import {
  closePayloadSchema,
  errorPayloadSchema,
  historyStepPayloadSchema,
  navigatedPayloadSchema,
  openPayloadSchema,
  reloadPayloadSchema,
  searchPayloadSchema,
} from './schema.mts';
import {
  DataType,
  SignalType,
  type Body,
  type ClosePayload,
  type HistoryStepPayload,
  type OpenPayload,
  type ReloadPayload,
  type SearchPayload,
} from './types.mts';

export class Tabs extends Capability<Body> {
  public static readonly __ID__: string = __ID__;
  public static readonly AIM: string = AIM;

  public static override disposition: Disposition<Body> = {
    aim: {
      description: Tabs.AIM,
      body: {},
    },
    reactTo: Tabs.resolveReactTo(),
    inputs: [
      {
        signal: SignalType.OPEN,
        type: DataType.OPEN_PAYLOAD,
        schema: openPayloadSchema,
        description: 'Abrir o navegar a una URL en una pestaña del navegador',
        handler: Tabs.prototype.handleOpen,
      },
      {
        signal: SignalType.SEARCH,
        type: DataType.SEARCH_PAYLOAD,
        schema: searchPayloadSchema,
        description: 'Realizar una búsqueda en Google o buscador web en el navegador',
        handler: Tabs.prototype.handleSearch,
      },
      {
        signal: SignalType.RELOAD,
        type: DataType.RELOAD_PAYLOAD,
        schema: reloadPayloadSchema,
        description: 'Recargar la pestaña web activa',
        handler: Tabs.prototype.handleReload,
      },
      {
        signal: SignalType.GO_BACK,
        type: DataType.HISTORY_STEP_PAYLOAD,
        schema: historyStepPayloadSchema,
        description: 'Retroceder a la página anterior en el historial de la pestaña web activa',
        handler: Tabs.prototype.handleGoBack,
      },
      {
        signal: SignalType.GO_FORWARD,
        type: DataType.HISTORY_STEP_PAYLOAD,
        schema: historyStepPayloadSchema,
        description: 'Avanzar a la página siguiente en el historial de la pestaña web activa',
        handler: Tabs.prototype.handleGoForward,
      },
      {
        signal: SignalType.CLOSE,
        type: DataType.CLOSE_PAYLOAD,
        schema: closePayloadSchema,
        description: 'Cerrar la pestaña web activa o indicada',
        handler: Tabs.prototype.handleClose,
      },
    ],
    outputs: [
      {
        signal: SignalType.NAVIGATED,
        type: DataType.NAVIGATED_PAYLOAD,
        schema: navigatedPayloadSchema,
        description: 'Confirmación de navegación o acción ejecutada sobre las pestañas del navegador',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR_PAYLOAD,
        schema: errorPayloadSchema,
        description: 'Error emitido por la capacidad Tabs al operar con pestañas',
      },
    ],
  };

  private static isTabsSupportedContext(): boolean {
    if (typeof document === 'undefined') {
      return true;
    }
    const isOffscreen = Boolean(
      globalThis.location?.pathname?.endsWith('/engine/offscreen.html'),
    );
    return !isOffscreen;
  }

  private static resolveReactTo(): string[] {
    if (!Tabs.isTabsSupportedContext()) {
      return [];
    }
    return [
      SignalType.OPEN,
      SignalType.SEARCH,
      SignalType.RELOAD,
      SignalType.GO_BACK,
      SignalType.GO_FORWARD,
      SignalType.CLOSE,
    ];
  }

  public constructor(id: string = __ID__) {
    super(id);
  }

  private async handleOpen(signal: Signal): Promise<void> {
    const {
      source: replyTo,
      value,
    } = signal;
    const rawPayload = this.extractPayload<OpenPayload>(value);
    const parsed = openPayloadSchema.safeParse(rawPayload);
    if (!parsed.success) {
      this.emitError('Invalid Tabs open payload', { issues: parsed.error.issues }, replyTo);
      return;
    }
    const payload = parsed.data;
    try {
      console.info(`[Nhiko:Tabs] Abriendo URL: "${payload.url}" (newTab=${payload.newTab ?? true})`);
      const tab = await TabsDriver.navigate(payload.url, {
        newTab: payload.newTab ?? false,
        tabId: payload.tabId,
        active: payload.active ?? true,
      });
      this.pulse(
        SignalType.NAVIGATED,
        {
          operation: 'open',
          url: tab?.url ?? tab?.pendingUrl ?? payload.url,
          tabId: tab?.id,
          title: tab?.title,
        },
        replyTo,
      );
    } catch (err) {
      this.emitError(err, { url: payload.url }, replyTo);
    }
  }

  private async handleSearch(signal: Signal): Promise<void> {
    const {
      source: replyTo,
      value,
    } = signal;
    const rawPayload = this.extractPayload<SearchPayload>(value);
    const parsed = searchPayloadSchema.safeParse(rawPayload);
    if (!parsed.success) {
      this.emitError('Invalid Tabs search payload', { issues: parsed.error.issues }, replyTo);
      return;
    }
    const payload = parsed.data;
    try {
      console.info(`[Nhiko:Tabs] Buscando en Google: "${payload.query}"`);
      const tab = await TabsDriver.search(payload.query, {
        searchUrlPrefix: payload.searchUrlPrefix ?? DEFAULT_GOOGLE_SEARCH_PREFIX,
        newTab: payload.newTab ?? false,
        tabId: payload.tabId,
        active: true,
      });
      this.pulse(
        SignalType.NAVIGATED,
        {
          operation: 'search',
          query: payload.query,
          url: tab?.url ?? tab?.pendingUrl,
          tabId: tab?.id,
          title: tab?.title,
        },
        replyTo,
      );
    } catch (err) {
      this.emitError(err, { query: payload.query }, replyTo);
    }
  }

  private async handleReload(signal: Signal): Promise<void> {
    const {
      source: replyTo,
      value,
    } = signal;
    const payload = this.extractPayload<ReloadPayload>(value);
    try {
      console.info('[Nhiko:Tabs] Recargando pestaña web activa...');
      await TabsDriver.reload(payload?.tabId, {
        bypassCache: payload?.bypassCache,
      });
      this.pulse(
        SignalType.NAVIGATED,
        {
          operation: 'reload',
          tabId: payload?.tabId,
        },
        replyTo,
      );
    } catch (err) {
      this.emitError(err, undefined, replyTo);
    }
  }

  private async handleGoBack(signal: Signal): Promise<void> {
    const {
      source: replyTo,
      value,
    } = signal;
    const payload = this.extractPayload<HistoryStepPayload>(value);
    try {
      console.info('[Nhiko:Tabs] Retrocediendo en el historial de la pestaña...');
      await TabsDriver.goBack(payload?.tabId);
      this.pulse(
        SignalType.NAVIGATED,
        {
          operation: 'go-back',
          tabId: payload?.tabId,
        },
        replyTo,
      );
    } catch (err) {
      this.emitError(err, undefined, replyTo);
    }
  }

  private async handleGoForward(signal: Signal): Promise<void> {
    const {
      source: replyTo,
      value,
    } = signal;
    const payload = this.extractPayload<HistoryStepPayload>(value);
    try {
      console.info('[Nhiko:Tabs] Avanzando en el historial de la pestaña...');
      await TabsDriver.goForward(payload?.tabId);
      this.pulse(
        SignalType.NAVIGATED,
        {
          operation: 'go-forward',
          tabId: payload?.tabId,
        },
        replyTo,
      );
    } catch (err) {
      this.emitError(err, undefined, replyTo);
    }
  }

  private async handleClose(signal: Signal): Promise<void> {
    const {
      source: replyTo,
      value,
    } = signal;
    const payload = this.extractPayload<ClosePayload>(value);
    try {
      const targetTabId = payload?.tabId ?? (await TabsDriver.getActiveWebTab())?.id;
      if (typeof targetTabId === 'number') {
        console.info(`[Nhiko:Tabs] Cerrando pestaña id=${targetTabId}`);
        await TabsDriver.remove(targetTabId);
      }
      this.pulse(
        SignalType.NAVIGATED,
        {
          operation: 'close',
          tabId: targetTabId,
        },
        replyTo,
      );
    } catch (err) {
      this.emitError(err, undefined, replyTo);
    }
  }

  private emitError(
    error: unknown,
    context?: Record<string, unknown>,
    replyTo?: string,
  ): void {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[Nhiko:Tabs] Error:`, message, context);
    this.pulse(
      SignalType.ERROR,
      {
        error: message,
        context,
      },
      replyTo,
    );
  }
}

