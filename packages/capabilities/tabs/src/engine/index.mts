import {
  type Disposition,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import { Tabs } from '../base.mts';
import {
  TABS_CAPTURE_RETRY_DELAYS_MS,
  TABS_CAPTURE_TRANSIENT_ERRORS,
  TABS_CAPTURE_VISIBLE_DOWNSCALE_QUALITY,
  TABS_CAPTURE_VISIBLE_MAX_DIMENSION,
  TABS_CAPTURE_VISIBLE_TIMEOUT_MS,
} from '../constants.mts';
import {
  SignalType,
  DataType,
  type TabsBody,
  type CreateTab,
  type GetTab,
  type QueryTab,
  type UpdateTab,
  type RemoveTab,
  type ReloadTab,
  type DuplicateTab,
  type HighlightTab,
  type MoveTab,
  type GoBackTab,
  type GoForwardTab,
  type DiscardTab,
  type GroupTab,
  type UngroupTab,
  type CaptureVisibleTab,
  type TabsError,
} from '../types.mts';
import {
  createTabSchema,
  getTabSchema,
  getCurrentTabSchema,
  queryTabSchema,
  updateTabSchema,
  removeTabSchema,
  reloadTabSchema,
  duplicateTabSchema,
  highlightTabSchema,
  moveTabSchema,
  goBackTabSchema,
  goForwardTabSchema,
  discardTabSchema,
  groupTabSchema,
  ungroupTabSchema,
  captureVisibleTabSchema,
  searchTabSchema,
  tabSchema,
  tabRemovedResultSchema,
  tabReloadedResultSchema,
  tabNavigatedHistoryResultSchema,
  tabHighlightedResultSchema,
  tabGroupedResultSchema,
  tabUngroupedResultSchema,
  capturedVisibleTabResultSchema,
  tabSearchedResultSchema,
  tabsErrorSchema,
  tabOnUpdatedEventSchema,
  tabOnMovedEventSchema,
  tabOnActivatedEventSchema,
  tabOnHighlightedEventSchema,
  tabOnDetachedEventSchema,
  tabOnAttachedEventSchema,
  tabOnRemovedEventSchema,
  tabOnReplacedEventSchema,
} from '../schema.mts';

function extensionApi(): typeof chrome {
  if (typeof chrome === 'undefined' || !chrome.tabs) {
    throw new Error('Chrome extension tabs API is not available in this context');
  }
  return chrome;
}

interface EngineTabsRuntime {
  listening: boolean;
  onCreated: (tab: chrome.tabs.Tab) => void;
  onUpdated: (...args: Parameters<Parameters<typeof chrome.tabs.onUpdated.addListener>[0]>) => void;
  onMoved: (...args: Parameters<Parameters<typeof chrome.tabs.onMoved.addListener>[0]>) => void;
  onActivated: (...args: Parameters<Parameters<typeof chrome.tabs.onActivated.addListener>[0]>) => void;
  onHighlighted: (...args: Parameters<Parameters<typeof chrome.tabs.onHighlighted.addListener>[0]>) => void;
  onDetached: (...args: Parameters<Parameters<typeof chrome.tabs.onDetached.addListener>[0]>) => void;
  onAttached: (...args: Parameters<Parameters<typeof chrome.tabs.onAttached.addListener>[0]>) => void;
  onRemoved: (...args: Parameters<Parameters<typeof chrome.tabs.onRemoved.addListener>[0]>) => void;
  onReplaced: (...args: Parameters<Parameters<typeof chrome.tabs.onReplaced.addListener>[0]>) => void;
}

const ENGINE_TABS_RUNTIME = new WeakMap<EngineTabs, EngineTabsRuntime>();

/**
 * EngineTabs (`@nhiko/capability-tabs/engine`).
 * Facade reactivo puro de la API `chrome.tabs` para Service Worker.
 * Expone métodos nativos y despacha eventos de ciclo de vida de pestañas.
 */
export class EngineTabs extends Tabs {
  static override readonly __ID__ = 'engine-tabs';
  static override readonly AIM =
    'Facade reactivo de la API chrome.tabs para gestión y observación de pestañas en Service Worker';

  static override disposition: Disposition<TabsBody> = {
    aim: { description: EngineTabs.AIM, body: {} },
    reactTo: [
      SignalType.CREATE,
      SignalType.GET,
      SignalType.GET_CURRENT,
      SignalType.QUERY,
      SignalType.UPDATE,
      SignalType.REMOVE,
      SignalType.RELOAD,
      SignalType.DUPLICATE,
      SignalType.HIGHLIGHT,
      SignalType.MOVE,
      SignalType.GO_BACK,
      SignalType.GO_FORWARD,
      SignalType.DISCARD,
      SignalType.GROUP,
      SignalType.UNGROUP,
      SignalType.CAPTURE_VISIBLE,
      SignalType.SEARCH,
    ],
    inputs: [
      {
        signal: SignalType.CREATE,
        type: DataType.CREATE_PAYLOAD,
        schema: createTabSchema,
        description: 'Crear una nueva pestaña en el navegador',
        handler: EngineTabs.prototype.handleCreate,
      },
      {
        signal: SignalType.GET,
        type: DataType.GET_PAYLOAD,
        schema: getTabSchema,
        description: 'Obtener información de una pestaña por su tabId',
        handler: EngineTabs.prototype.handleGet,
      },
      {
        signal: SignalType.GET_CURRENT,
        type: DataType.GET_CURRENT_PAYLOAD,
        schema: getCurrentTabSchema,
        description: 'Obtener la pestaña en la que se ejecuta el script actual',
        handler: EngineTabs.prototype.handleGetCurrent,
      },
      {
        signal: SignalType.QUERY,
        type: DataType.QUERY_PAYLOAD,
        schema: queryTabSchema,
        description: 'Consultar pestañas del navegador coincidentes con los criterios de búsqueda',
        handler: EngineTabs.prototype.handleQuery,
      },
      {
        signal: SignalType.UPDATE,
        type: DataType.UPDATE_PAYLOAD,
        schema: updateTabSchema,
        description: 'Modificar propiedades de una pestaña (URL, active, pinned, muted, etc.)',
        handler: EngineTabs.prototype.handleUpdate,
      },
      {
        signal: SignalType.REMOVE,
        type: DataType.REMOVE_PAYLOAD,
        schema: removeTabSchema,
        description: 'Cerrar una o varias pestañas',
        handler: EngineTabs.prototype.handleRemove,
      },
      {
        signal: SignalType.RELOAD,
        type: DataType.RELOAD_PAYLOAD,
        schema: reloadTabSchema,
        description: 'Recargar una pestaña',
        handler: EngineTabs.prototype.handleReload,
      },
      {
        signal: SignalType.DUPLICATE,
        type: DataType.DUPLICATE_PAYLOAD,
        schema: duplicateTabSchema,
        description: 'Duplicar una pestaña existente',
        handler: EngineTabs.prototype.handleDuplicate,
      },
      {
        signal: SignalType.HIGHLIGHT,
        type: DataType.HIGHLIGHT_PAYLOAD,
        schema: highlightTabSchema,
        description: 'Resaltar pestañas especificadas',
        handler: EngineTabs.prototype.handleHighlight,
      },
      {
        signal: SignalType.MOVE,
        type: DataType.MOVE_PAYLOAD,
        schema: moveTabSchema,
        description: 'Mover una o varias pestañas a otra posición o ventana',
        handler: EngineTabs.prototype.handleMove,
      },
      {
        signal: SignalType.GO_BACK,
        type: DataType.GO_BACK_PAYLOAD,
        schema: goBackTabSchema,
        description: 'Retroceder en el historial de navegación de la pestaña',
        handler: EngineTabs.prototype.handleGoBack,
      },
      {
        signal: SignalType.GO_FORWARD,
        type: DataType.GO_FORWARD_PAYLOAD,
        schema: goForwardTabSchema,
        description: 'Avanzar en el historial de navegación de la pestaña',
        handler: EngineTabs.prototype.handleGoForward,
      },
      {
        signal: SignalType.DISCARD,
        type: DataType.DISCARD_PAYLOAD,
        schema: discardTabSchema,
        description: 'Descartar una pestaña para liberar memoria del sistema',
        handler: EngineTabs.prototype.handleDiscard,
      },
      {
        signal: SignalType.GROUP,
        type: DataType.GROUP_PAYLOAD,
        schema: groupTabSchema,
        description: 'Agrupar una o varias pestañas en un grupo de pestañas',
        handler: EngineTabs.prototype.handleGroup,
      },
      {
        signal: SignalType.UNGROUP,
        type: DataType.UNGROUP_PAYLOAD,
        schema: ungroupTabSchema,
        description: 'Desagrupar una o varias pestañas',
        handler: EngineTabs.prototype.handleUngroup,
      },
      {
        signal: SignalType.CAPTURE_VISIBLE,
        type: DataType.CAPTURE_VISIBLE_PAYLOAD,
        schema: captureVisibleTabSchema,
        description: 'Capturar área visible de pestaña activa (chrome.tabs.captureVisibleTab)',
        handler: EngineTabs.prototype.handleCaptureVisible,
      },
      {
        signal: SignalType.SEARCH,
        type: DataType.SEARCH_PAYLOAD,
        schema: searchTabSchema,
        description: 'Ejecutar búsqueda con el buscador por defecto del navegador (chrome.search.query)',
        handler: EngineTabs.prototype.handleSearch,
      },
    ],
    outputs: [
      {
        signal: SignalType.CREATED,
        type: DataType.CREATED_RESULT,
        schema: tabSchema,
        description: 'Confirmación de pestaña creada',
      },
      {
        signal: SignalType.GOT,
        type: DataType.GOT_RESULT,
        schema: tabSchema,
        description: 'Información de pestaña obtenida',
      },
      {
        signal: SignalType.CURRENT,
        type: DataType.CURRENT_RESULT,
        schema: tabSchema.nullable(),
        description: 'Información de la pestaña actual',
      },
      {
        signal: SignalType.QUERIED,
        type: DataType.QUERIED_RESULT,
        description: 'Listado de pestañas consultadas',
      },
      {
        signal: SignalType.UPDATED,
        type: DataType.UPDATED_RESULT,
        schema: tabSchema,
        description: 'Confirmación de pestaña actualizada',
      },
      {
        signal: SignalType.REMOVED,
        type: DataType.REMOVED_RESULT,
        schema: tabRemovedResultSchema,
        description: 'Confirmación de pestañas cerradas',
      },
      {
        signal: SignalType.RELOADED,
        type: DataType.RELOADED_RESULT,
        schema: tabReloadedResultSchema,
        description: 'Confirmación de pestaña recargada',
      },
      {
        signal: SignalType.DUPLICATED,
        type: DataType.DUPLICATED_RESULT,
        schema: tabSchema,
        description: 'Confirmación de pestaña duplicada',
      },
      {
        signal: SignalType.HIGHLIGHTED,
        type: DataType.HIGHLIGHTED_RESULT,
        schema: tabHighlightedResultSchema,
        description: 'Confirmación de pestañas resaltadas',
      },
      {
        signal: SignalType.MOVED,
        type: DataType.MOVED_RESULT,
        description: 'Confirmación de pestaña movida',
      },
      {
        signal: SignalType.WENT_BACK,
        type: DataType.WENT_BACK_RESULT,
        schema: tabNavigatedHistoryResultSchema,
        description: 'Confirmación de navegación atrás ejecutada',
      },
      {
        signal: SignalType.WENT_FORWARD,
        type: DataType.WENT_FORWARD_RESULT,
        schema: tabNavigatedHistoryResultSchema,
        description: 'Confirmación de navegación adelante ejecutada',
      },
      {
        signal: SignalType.DISCARDED,
        type: DataType.DISCARDED_RESULT,
        schema: tabSchema.nullable(),
        description: 'Confirmación de pestaña descartada',
      },
      {
        signal: SignalType.GROUPED,
        type: DataType.GROUPED_RESULT,
        schema: tabGroupedResultSchema,
        description: 'Confirmación de pestañas agrupadas',
      },
      {
        signal: SignalType.UNGROUPED,
        type: DataType.UNGROUPED_RESULT,
        schema: tabUngroupedResultSchema,
        description: 'Confirmación de pestañas desagrupadas',
      },
      {
        signal: SignalType.CAPTURED_VISIBLE,
        type: DataType.CAPTURED_VISIBLE_RESULT,
        schema: capturedVisibleTabResultSchema,
        description: 'Captura visual en data URL de pestaña visible',
      },
      {
        signal: SignalType.SEARCHED,
        type: DataType.SEARCHED_RESULT,
        schema: tabSearchedResultSchema,
        description: 'Confirmación de búsqueda en buscador por defecto',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR_RESULT,
        schema: tabsErrorSchema,
        description: 'Error en operación de chrome.tabs',
      },
      // Eventos nativos de chrome.tabs
      {
        signal: SignalType.ON_CREATED,
        type: DataType.ON_CREATED_EVENT,
        schema: tabSchema,
        description: 'Evento chrome.tabs.onCreated emitido por el navegador',
      },
      {
        signal: SignalType.ON_UPDATED,
        type: DataType.ON_UPDATED_EVENT,
        schema: tabOnUpdatedEventSchema,
        description: 'Evento chrome.tabs.onUpdated emitido por el navegador',
      },
      {
        signal: SignalType.ON_MOVED,
        type: DataType.ON_MOVED_EVENT,
        schema: tabOnMovedEventSchema,
        description: 'Evento chrome.tabs.onMoved emitido por el navegador',
      },
      {
        signal: SignalType.ON_ACTIVATED,
        type: DataType.ON_ACTIVATED_EVENT,
        schema: tabOnActivatedEventSchema,
        description: 'Evento chrome.tabs.onActivated emitido por el navegador',
      },
      {
        signal: SignalType.ON_HIGHLIGHTED,
        type: DataType.ON_HIGHLIGHTED_EVENT,
        schema: tabOnHighlightedEventSchema,
        description: 'Evento chrome.tabs.onHighlighted emitido por el navegador',
      },
      {
        signal: SignalType.ON_DETACHED,
        type: DataType.ON_DETACHED_EVENT,
        schema: tabOnDetachedEventSchema,
        description: 'Evento chrome.tabs.onDetached emitido por el navegador',
      },
      {
        signal: SignalType.ON_ATTACHED,
        type: DataType.ON_ATTACHED_EVENT,
        schema: tabOnAttachedEventSchema,
        description: 'Evento chrome.tabs.onAttached emitido por el navegador',
      },
      {
        signal: SignalType.ON_REMOVED,
        type: DataType.ON_REMOVED_EVENT,
        schema: tabOnRemovedEventSchema,
        description: 'Evento chrome.tabs.onRemoved emitido por el navegador',
      },
      {
        signal: SignalType.ON_REPLACED,
        type: DataType.ON_REPLACED_EVENT,
        schema: tabOnReplacedEventSchema,
        description: 'Evento chrome.tabs.onReplaced emitido por el navegador',
      },
    ],
  };

  constructor(id: string = EngineTabs.__ID__) {
    super(id);
  }

  private getRuntime(): EngineTabsRuntime {
    let rt = ENGINE_TABS_RUNTIME.get(this);
    if (!rt) {
      rt = {
        listening: false,
        onCreated: (tab: chrome.tabs.Tab): void => {
          this.pulse(SignalType.ON_CREATED, tab);
        },
        onUpdated: (...args): void => {
          const [tabId, changeInfo, tab] = args;
          this.pulse(SignalType.ON_UPDATED, { tabId, changeInfo, tab });
        },
        onMoved: (...args): void => {
          const [tabId, moveInfo] = args;
          this.pulse(SignalType.ON_MOVED, { tabId, moveInfo });
        },
        onActivated: (...args): void => {
          const [activeInfo] = args;
          this.pulse(SignalType.ON_ACTIVATED, activeInfo);
        },
        onHighlighted: (...args): void => {
          const [highlightInfo] = args;
          this.pulse(SignalType.ON_HIGHLIGHTED, highlightInfo);
        },
        onDetached: (...args): void => {
          const [tabId, detachInfo] = args;
          this.pulse(SignalType.ON_DETACHED, { tabId, detachInfo });
        },
        onAttached: (...args): void => {
          const [tabId, attachInfo] = args;
          this.pulse(SignalType.ON_ATTACHED, { tabId, attachInfo });
        },
        onRemoved: (...args): void => {
          const [tabId, removeInfo] = args;
          this.pulse(SignalType.ON_REMOVED, { tabId, removeInfo });
        },
        onReplaced: (...args): void => {
          const [addedTabId, removedTabId] = args;
          this.pulse(SignalType.ON_REPLACED, { addedTabId, removedTabId });
        },
      };
      ENGINE_TABS_RUNTIME.set(this, rt);
    }
    return rt;
  }

  /** Called by the UCA Core runtime when the capability is innervated. */
  protected override onInnervated(): void {
    this.start();
  }

  public override denervate(): void {
    this.stop();
    super.denervate();
  }

  public start(): void {
    const rt = this.getRuntime();
    if (!rt.listening && typeof chrome !== 'undefined' && chrome.tabs) {
      chrome.tabs.onCreated.addListener(rt.onCreated);
      chrome.tabs.onUpdated.addListener(rt.onUpdated);
      chrome.tabs.onMoved.addListener(rt.onMoved);
      chrome.tabs.onActivated.addListener(rt.onActivated);
      chrome.tabs.onHighlighted.addListener(rt.onHighlighted);
      chrome.tabs.onDetached.addListener(rt.onDetached);
      chrome.tabs.onAttached.addListener(rt.onAttached);
      chrome.tabs.onRemoved.addListener(rt.onRemoved);
      chrome.tabs.onReplaced.addListener(rt.onReplaced);
      rt.listening = true;
    }
  }

  public stop(): void {
    const rt = this.getRuntime();
    if (rt.listening && typeof chrome !== 'undefined' && chrome.tabs) {
      chrome.tabs.onCreated.removeListener(rt.onCreated);
      chrome.tabs.onUpdated.removeListener(rt.onUpdated);
      chrome.tabs.onMoved.removeListener(rt.onMoved);
      chrome.tabs.onActivated.removeListener(rt.onActivated);
      chrome.tabs.onHighlighted.removeListener(rt.onHighlighted);
      chrome.tabs.onDetached.removeListener(rt.onDetached);
      chrome.tabs.onAttached.removeListener(rt.onAttached);
      chrome.tabs.onRemoved.removeListener(rt.onRemoved);
      chrome.tabs.onReplaced.removeListener(rt.onReplaced);
      rt.listening = false;
    }
  }

  private pulseError(operation: string, error: unknown, tabId?: number): void {
    const message = error instanceof Error ? error.message : String(error);
    this.pulse(SignalType.ERROR, { operation, message, tabId });
  }

  // --- Handlers de comandos de entrada ---

  private async handleCreate(signal: Signal): Promise<void> {
    const payload = this.extractPayload<CreateTab>(signal.value) ?? {};
    try {
      const api = extensionApi();
      const tab = await api.tabs.create({
        url: payload.url,
        active: payload.active,
        index: payload.index,
        windowId: payload.windowId,
        pinned: payload.pinned,
        openerTabId: payload.openerTabId,
      });
      this.pulse(SignalType.CREATED, tab);
    } catch (err) {
      this.pulseError('create', err);
    }
  }

  private async handleGet(signal: Signal): Promise<void> {
    const payload = this.extractPayload<GetTab>(signal.value);
    if (!payload?.tabId) {
      this.pulseError('get', 'tabId is required');
    } else {
      try {
        const api = extensionApi();
        const tab = await api.tabs.get(payload.tabId);
        this.pulse(SignalType.GOT, tab);
      } catch (err) {
        this.pulseError('get', err, payload.tabId);
      }
    }
  }

  private async handleGetCurrent(_signal: Signal): Promise<void> {
    try {
      const api = extensionApi();
      const tab = await api.tabs.getCurrent();
      this.pulse(SignalType.CURRENT, tab ?? null);
    } catch (err) {
      this.pulseError('getCurrent', err);
    }
  }

  private async handleQuery(signal: Signal): Promise<void> {
    const payload = this.extractPayload<QueryTab>(signal.value) ?? {};
    try {
      const api = extensionApi();
      const tabs = await api.tabs.query(payload as chrome.tabs.QueryInfo);
      this.pulse(SignalType.QUERIED, tabs);
    } catch (err) {
      this.pulseError('query', err);
    }
  }

  private buildChromeTabUpdateProperties(payload: UpdateTab): chrome.tabs.UpdateProperties {
    return {
      ...(payload.url !== undefined ? { url: payload.url } : {}),
      ...(payload.active !== undefined ? { active: payload.active } : {}),
      ...(payload.highlighted !== undefined ? { highlighted: payload.highlighted } : {}),
      ...(payload.pinned !== undefined ? { pinned: payload.pinned } : {}),
      ...(payload.muted !== undefined ? { muted: payload.muted } : {}),
      ...(payload.openerTabId !== undefined ? { openerTabId: payload.openerTabId } : {}),
      ...(payload.autoDiscardable !== undefined
        ? { autoDiscardable: payload.autoDiscardable }
        : {}),
    };
  }

  private async updateChromeTab(payload: UpdateTab): Promise<void> {
    try {
      const api = extensionApi();
      const updateProps = this.buildChromeTabUpdateProperties(payload);
      const tab =
        payload.tabId !== undefined
          ? await api.tabs.update(payload.tabId, updateProps)
          : await api.tabs.update(updateProps);
      this.pulse(SignalType.UPDATED, tab);
    } catch (err) {
      this.pulseError('update', err, payload.tabId);
    }
  }

  private async handleUpdate(signal: Signal): Promise<void> {
    const payload = this.extractPayload<UpdateTab>(signal.value);
    if (!payload) {
      this.pulseError('update', 'payload is required');
    } else {
      await this.updateChromeTab(payload);
    }
  }

  private async removeChromeTabs(payload: RemoveTab): Promise<void> {
    try {
      const api = extensionApi();
      if (Array.isArray(payload.tabIds)) {
        await api.tabs.remove(payload.tabIds);
      } else {
        await api.tabs.remove(payload.tabIds);
      }
      const tabIds = Array.isArray(payload.tabIds) ? payload.tabIds : [payload.tabIds];
      this.pulse(SignalType.REMOVED, { tabIds });
    } catch (err) {
      this.pulseError('remove', err);
    }
  }

  private async handleRemove(signal: Signal): Promise<void> {
    const payload = this.extractPayload<RemoveTab>(signal.value);
    if (!payload) {
      this.pulseError('remove', 'payload is required');
    } else {
      await this.removeChromeTabs(payload);
    }
  }

  private async handleReload(signal: Signal): Promise<void> {
    const payload = this.extractPayload<ReloadTab>(signal.value) ?? {};
    try {
      const api = extensionApi();
      if (payload.tabId !== undefined) {
        await api.tabs.reload(payload.tabId, { bypassCache: payload.bypassCache });
      } else {
        await api.tabs.reload({ bypassCache: payload.bypassCache });
      }
      this.pulse(SignalType.RELOADED, { tabId: payload.tabId });
    } catch (err) {
      this.pulseError('reload', err, payload.tabId);
    }
  }

  private async handleDuplicate(signal: Signal): Promise<void> {
    const payload = this.extractPayload<DuplicateTab>(signal.value);
    if (!payload?.tabId) {
      this.pulseError('duplicate', 'tabId is required');
    } else {
      try {
        const api = extensionApi();
        const tab = await api.tabs.duplicate(payload.tabId);
        this.pulse(SignalType.DUPLICATED, tab);
      } catch (err) {
        this.pulseError('duplicate', err, payload.tabId);
      }
    }
  }

  private async handleHighlight(signal: Signal): Promise<void> {
    const payload = this.extractPayload<HighlightTab>(signal.value);
    if (!payload) {
      this.pulseError('highlight', 'payload is required');
    } else {
      try {
        const api = extensionApi();
        await api.tabs.highlight({
          windowId: payload.windowId,
          tabs: payload.tabs,
        });
        const tabIds = Array.isArray(payload.tabs) ? payload.tabs : [payload.tabs];
        this.pulse(SignalType.HIGHLIGHTED, {
          windowId: payload.windowId,
          tabIds,
        });
      } catch (err) {
        this.pulseError('highlight', err);
      }
    }
  }

  private async handleMove(signal: Signal): Promise<void> {
    const payload = this.extractPayload<MoveTab>(signal.value);
    if (!payload) {
      this.pulseError('move', 'payload is required');
    } else {
      try {
        const api = extensionApi();
        const result = Array.isArray(payload.tabIds)
          ? await api.tabs.move(payload.tabIds, {
              index: payload.index,
              windowId: payload.windowId,
            })
          : await api.tabs.move(payload.tabIds, {
              index: payload.index,
              windowId: payload.windowId,
            });
        this.pulse(SignalType.MOVED, result);
      } catch (err) {
        this.pulseError('move', err);
      }
    }
  }

  private async handleGoBack(signal: Signal): Promise<void> {
    const payload = this.extractPayload<GoBackTab>(signal.value) ?? {};
    try {
      const api = extensionApi();
      if (payload.tabId !== undefined) {
        await api.tabs.goBack(payload.tabId);
      } else {
        await api.tabs.goBack();
      }
      this.pulse(SignalType.WENT_BACK, { tabId: payload.tabId });
    } catch (err) {
      this.pulseError('goBack', err, payload.tabId);
    }
  }

  private async handleGoForward(signal: Signal): Promise<void> {
    const payload = this.extractPayload<GoForwardTab>(signal.value) ?? {};
    try {
      const api = extensionApi();
      if (payload.tabId !== undefined) {
        await api.tabs.goForward(payload.tabId);
      } else {
        await api.tabs.goForward();
      }
      this.pulse(SignalType.WENT_FORWARD, { tabId: payload.tabId });
    } catch (err) {
      this.pulseError('goForward', err, payload.tabId);
    }
  }

  private async handleDiscard(signal: Signal): Promise<void> {
    const payload = this.extractPayload<DiscardTab>(signal.value) ?? {};
    try {
      const api = extensionApi();
      const tab = payload.tabId !== undefined
        ? await api.tabs.discard(payload.tabId)
        : await api.tabs.discard();
      this.pulse(SignalType.DISCARDED, tab ?? null);
    } catch (err) {
      this.pulseError('discard', err, payload.tabId);
    }
  }

  private async handleGroup(signal: Signal): Promise<void> {
    const payload = this.extractPayload<GroupTab>(signal.value);
    if (!payload) {
      this.pulseError('group', 'payload is required');
    } else {
      try {
        const api = extensionApi();
        const tabIds = (Array.isArray(payload.tabIds) ? payload.tabIds : [payload.tabIds]) as [number, ...number[]];
        const groupId = await api.tabs.group({
          tabIds,
          groupId: payload.groupId,
          createProperties: payload.createProperties,
        });
        this.pulse(SignalType.GROUPED, { groupId });
      } catch (err) {
        this.pulseError('group', err);
      }
    }
  }

  private async handleUngroup(signal: Signal): Promise<void> {
    const payload = this.extractPayload<UngroupTab>(signal.value);
    if (!payload) {
      this.pulseError('ungroup', 'payload is required');
    } else {
      try {
        const api = extensionApi();
        const tabIds = (Array.isArray(payload.tabIds) ? payload.tabIds : [payload.tabIds]) as [number, ...number[]];
        await api.tabs.ungroup(tabIds);
        this.pulse(SignalType.UNGROUPED, { tabIds });
      } catch (err) {
        this.pulseError('ungroup', err);
      }
    }
  }

  private encodeBytesToBase64(bytes: Uint8Array): string {
    const chunkSize = 0x8000;
    const chunks: string[] = [];
    for (let offset = 0; offset < bytes.length; offset += chunkSize) {
      chunks.push(String.fromCharCode(...bytes.subarray(offset, offset + chunkSize)));
    }
    return btoa(chunks.join(''));
  }

  private async downscaleCapturedImage(
    rawDataUrl: string,
    format: 'jpeg' | 'png',
    quality?: number,
  ): Promise<string> {
    let result = rawDataUrl;
    const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(rawDataUrl.trim());
    const canDownscale =
      Boolean(match?.[1] && match?.[2]) &&
      typeof createImageBitmap === 'function' &&
      typeof OffscreenCanvas !== 'undefined' &&
      typeof atob === 'function' &&
      typeof btoa === 'function';

    if (canDownscale && match?.[1] && match[2]) {
      try {
        const binary = atob(match[2]);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) {
          bytes[i] = binary.charCodeAt(i);
        }
        const blob = new Blob([bytes], { type: match[1] });
        const bitmap = await createImageBitmap(blob);
        try {
          result = await this.renderResizedBitmapDataUrl(bitmap, format, quality, rawDataUrl);
        } finally {
          bitmap.close();
        }
      } catch {
        result = rawDataUrl;
      }
    }

    return result;
  }

  private async renderResizedBitmapDataUrl(
    bitmap: ImageBitmap,
    format: 'jpeg' | 'png',
    quality: number | undefined,
    fallbackDataUrl: string,
  ): Promise<string> {
    let result = fallbackDataUrl;
    const maxSide = Math.max(bitmap.width, bitmap.height);
    const scale = maxSide > TABS_CAPTURE_VISIBLE_MAX_DIMENSION
      ? TABS_CAPTURE_VISIBLE_MAX_DIMENSION / maxSide
      : 0;
    const targetWidth = scale > 0 ? Math.max(1, Math.round(bitmap.width * scale)) : 0;
    const targetHeight = scale > 0 ? Math.max(1, Math.round(bitmap.height * scale)) : 0;
    const ctx = scale > 0
      ? new OffscreenCanvas(targetWidth, targetHeight).getContext('2d')
      : null;

    if (ctx && targetWidth > 0 && targetHeight > 0) {
      ctx.drawImage(bitmap, 0, 0, targetWidth, targetHeight);
      const outputMime = format === 'png' ? 'image/png' : 'image/jpeg';
      const normalizedQuality =
        typeof quality === 'number' && quality > 0 && quality <= 100
          ? Math.min(TABS_CAPTURE_VISIBLE_DOWNSCALE_QUALITY, quality / 100)
          : TABS_CAPTURE_VISIBLE_DOWNSCALE_QUALITY;
      const resizedBlob = await ctx.canvas.convertToBlob({
        type: outputMime,
        ...(outputMime === 'image/jpeg' ? { quality: normalizedQuality } : {}),
      });
      const resizedBytes = new Uint8Array(await resizedBlob.arrayBuffer());
      result = `data:${outputMime};base64,${this.encodeBytesToBase64(resizedBytes)}`;
    }
    return result;
  }

  private async focusWindowIfPresent(
    api: typeof chrome,
    windowId?: number,
  ): Promise<void> {
    if (typeof windowId === 'number' && windowId > 0 && api.windows?.update) {
      await api.windows.update(windowId, { focused: true });
    }
  }

  private async ensureCaptureTargetTabActive(
    api: typeof chrome,
    tab: chrome.tabs.Tab | undefined,
  ): Promise<number | undefined> {
    const isValidHttpTab = Boolean(
      tab?.id &&
        Number.isInteger(tab.id) &&
        tab.id > 0 &&
        tab.url &&
        /^https?:\/\//i.test(tab.url),
    );
    let resolvedWindowId =
      typeof tab?.windowId === 'number' && tab.windowId > 0 ? tab.windowId : undefined;
    if (isValidHttpTab && !tab?.active && tab?.id) {
      const updated = await api.tabs.update(tab.id, { active: true });
      const windowId = updated?.windowId ?? resolvedWindowId;
      resolvedWindowId =
        typeof windowId === 'number' && windowId > 0 ? windowId : resolvedWindowId;
      await this.focusWindowIfPresent(api, resolvedWindowId);
    }
    return resolvedWindowId;
  }

  private async resolveCaptureWindowId(
    api: typeof chrome,
    requestedWindowId?: number,
    requestedTabId?: number,
  ): Promise<number | undefined> {
    let resolvedId =
      typeof requestedWindowId === 'number' && requestedWindowId > 0
        ? requestedWindowId
        : undefined;
    if (
      typeof requestedTabId === 'number' &&
      Number.isInteger(requestedTabId) &&
      requestedTabId > 0
    ) {
      const tab = await api.tabs.get(requestedTabId).catch(() => undefined);
      const tabWindowId = await this.ensureCaptureTargetTabActive(api, tab);
      resolvedId = tabWindowId ?? resolvedId;
    }
    if (resolvedId === undefined) {
      const normalTabs = await api.tabs.query({ active: true, windowType: 'normal' });
      const httpTab = normalTabs.find((t) => Boolean(t.url && /^https?:\/\//i.test(t.url)));
      const fallbackTab = httpTab ?? normalTabs[0];
      const fallbackWindowId =
        typeof fallbackTab?.windowId === 'number' && fallbackTab.windowId > 0
          ? fallbackTab.windowId
          : undefined;
      resolvedId = fallbackWindowId ?? resolvedId;
    }
    return resolvedId;
  }

  private isTransientCaptureError(err: unknown): boolean {
    const msg = err instanceof Error ? err.message : String(err);
    const matches = TABS_CAPTURE_TRANSIENT_ERRORS.some((fragment) => msg.includes(fragment));
    return matches;
  }

  private async invokeCaptureVisibleTab(
    api: typeof chrome,
    windowId: number | undefined,
    captureOptions: { format: 'jpeg' | 'png'; quality?: number },
    timeoutMs: number,
  ): Promise<string> {
    const hasWindowId = typeof windowId === 'number' && windowId > 0;
    const capturePromise = hasWindowId
      ? api.tabs.captureVisibleTab(windowId, captureOptions)
      : api.tabs.captureVisibleTab(captureOptions);
    capturePromise.catch(() => undefined);
    let timerId: ReturnType<typeof setTimeout> | undefined;
    const timeoutPromise = new Promise<never>((_resolve, reject) => {
      timerId = setTimeout(() => {
        const timeoutError = new Error(`captureVisibleTab timed out after ${timeoutMs}ms`);
        reject(timeoutError);
      }, timeoutMs);
    });
    let rawDataUrl = '';
    try {
      rawDataUrl = await Promise.race([capturePromise, timeoutPromise]);
    } finally {
      if (timerId !== undefined) {
        clearTimeout(timerId);
      }
    }
    return rawDataUrl;
  }

  private async waitBeforeCaptureRetry(
    api: typeof chrome,
    windowId: number | undefined,
    delayMs: number,
  ): Promise<void> {
    await this.focusWindowIfPresent(api, windowId);
    await new Promise<void>((resolve) => {
      setTimeout(resolve, delayMs);
    });
  }

  private async captureVisibleRaw(
    api: typeof chrome,
    windowId: number | undefined,
    captureOptions: { format: 'jpeg' | 'png'; quality?: number },
    timeoutMs: number,
  ): Promise<string> {
    let rawDataUrl = '';
    const maxRetries = TABS_CAPTURE_RETRY_DELAYS_MS.length;
    for (let attemptIndex = 0; attemptIndex <= maxRetries; attemptIndex += 1) {
      try {
        rawDataUrl = await this.invokeCaptureVisibleTab(api, windowId, captureOptions, timeoutMs);
        break;
      } catch (err) {
        const canRetry = attemptIndex < maxRetries && this.isTransientCaptureError(err);
        if (canRetry) {
          const delayMs = TABS_CAPTURE_RETRY_DELAYS_MS[attemptIndex];
          await this.waitBeforeCaptureRetry(api, windowId, delayMs);
        } else {
          throw err;
        }
      }
    }
    return rawDataUrl;
  }

  private async handleCaptureVisible(signal: Signal): Promise<void> {
    const payload = this.extractPayload<CaptureVisibleTab>(signal.value) ?? {};
    try {
      const api = extensionApi();
      const format = payload.format ?? ('jpeg' as const);
      const timeoutMs = payload.timeoutMs ?? TABS_CAPTURE_VISIBLE_TIMEOUT_MS;
      const captureOptions = {
        format,
        ...(typeof payload.quality === 'number' ? { quality: payload.quality } : {}),
      };
      const resolvedWindowId = await this.resolveCaptureWindowId(
        api,
        payload.windowId,
        payload.tabId,
      );
      const rawDataUrl = await this.captureVisibleRaw(
        api,
        resolvedWindowId,
        captureOptions,
        timeoutMs,
      );
      const dataUrl = await this.downscaleCapturedImage(rawDataUrl, format, payload.quality);
      this.pulse(SignalType.CAPTURED_VISIBLE, {
        dataUrl,
        ...(typeof resolvedWindowId === 'number' ? { windowId: resolvedWindowId } : {}),
        ...(typeof payload.tabId === 'number' ? { tabId: payload.tabId } : {}),
        ...(payload.url ? { url: payload.url } : {}),
        ...(payload.requestId ? { requestId: payload.requestId } : {}),
      });
    } catch (err) {
      this.pulseError('captureVisible', err, payload.tabId);
    }
  }

  private async activateSearchTargetTab(
    api: typeof chrome,
    tabId?: number,
  ): Promise<void> {
    const updated = tabId ? await api.tabs.update(tabId, { active: true }) : undefined;
    await this.focusWindowIfPresent(api, updated?.windowId);
  }

  private async handleSearch(signal: Signal): Promise<void> {
    const rawPayload = this.extractPayload(signal.value);
    const parsed = searchTabSchema.safeParse(rawPayload);
    if (parsed.success) {
      try {
        const api = extensionApi();
        const { text, disposition, tabId } = parsed.data;
        const resolvedDisposition = (disposition ?? 'NEW_TAB') as chrome.search.Disposition;
        const queryInfo: chrome.search.QueryInfo = tabId
          ? { text, tabId }
          : { text, disposition: resolvedDisposition };
        await api.search.query(queryInfo);
        await this.activateSearchTargetTab(api, tabId);
        this.pulse(SignalType.SEARCHED, {
          searched: true,
          text,
          ...(tabId ? { tabId } : { disposition: disposition ?? 'NEW_TAB' }),
        });
      } catch (err) {
        this.pulseError('search', err, parsed.data.tabId);
      }
    } else {
      this.pulseError('search', parsed.error);
    }
  }
}

export default EngineTabs;
