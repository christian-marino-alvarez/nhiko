import { type Cooky, type Disposition, type Signal, onDispositionChanged } from '@christian-marino-alvarez/uca-core';
import { NavigationUca } from '../base.mjs';
import { SignalType, DataType, type NavigationBody, type NavigationSnapshotResult, type NavigationSession, type NavigationStatus, type NavigationGeolocation, type NavigationWindowInfo, type NavigationOpenTab } from '../types.mjs';
import {
  navigateInputSchema,
  getCurrentInputSchema,
  backInputSchema,
  nextInputSchema,
  searchInputSchema,
  openInputSchema,
  closeInputSchema,
  snapshotInputSchema,
  reloadInputSchema,
  scrollInputSchema,
  focusInputSchema,
  openWindowInputSchema,
  getTabsInputSchema,
  getWindowsInputSchema,
  navigationTabsResultSchema,
  navigationWindowsResultSchema,
  navigationWindowInfoSchema,
  navigationStateSchema,
  navigationSnapshotResultSchema,
  navigationSessionSchema,
  navigationErrorSchema,
} from '../schema.mjs';
import {
  DEFAULT_SEARCH_ENGINE_URL,
  DEFAULT_MAX_HISTORY_LENGTH,
} from '../constants.mjs';

import { EngineTabs } from '@nhiko/capability-tabs/engine';
import { Communication, SignalType as CommunicationSignalType, DataType as CommunicationDataType, onStorageChanged } from '@nhiko/capability-communication/engine';

import { SignalType as TabsSignalType } from '@nhiko/capability-tabs/types';

export class EngineNavigationUca extends NavigationUca {
  static override readonly __ID__ = 'engine-navigation';
  static override readonly AIM =
    'Gestionar sesión de navegación web en Engine con Tabs y Communication de forma determinista y reactiva';

  static override disposition: Disposition<NavigationBody> = {
    aim: {
      description: EngineNavigationUca.AIM,
      body: {
        currentUrl: '',
        title: '',
        status: 'idle',
        history: [],
        historyIndex: -1,
        searchEngine: DEFAULT_SEARCH_ENGINE_URL,
      },
    },
    reactTo: [
      SignalType.NAVIGATE,
      SignalType.GET_CURRENT,
      SignalType.BACK,
      SignalType.NEXT,
      SignalType.SEARCH,
      SignalType.OPEN,
      SignalType.CLOSE,
      SignalType.SNAPSHOT,
      SignalType.RELOAD,
      SignalType.SCROLL,
      SignalType.FOCUS,
      SignalType.OPEN_WINDOW,
      SignalType.GET_TABS,
      SignalType.GET_WINDOWS,

      // Tabs capability signals
      TabsSignalType.OPENED,
      TabsSignalType.NAVIGATED,
      TabsSignalType.CURRENT,
      TabsSignalType.UPDATED,
      TabsSignalType.CLOSED,
      TabsSignalType.CAPTURED,
      TabsSignalType.DOM_EXTRACTED,
      TabsSignalType.FOCUSED,
      TabsSignalType.WINDOW_OPENED,
      TabsSignalType.QUERIED,
      TabsSignalType.WINDOWS_QUERIED,
      TabsSignalType.ERROR,

      // Communication Session Storage changes
      CommunicationSignalType.CHANGED,

      // Assistant tool calls
      'assistant.call',
      'navigation.exploring',
    ],
    inputs: [
      {
        signal: 'navigation.exploring',
        type: 'navigation.exploring.event',
        description: 'Activar el modo de exploración web cuando el usuario pulsa en explorar',
        handler: EngineNavigationUca.prototype.handleExploringEvent,
      },
      {
        signal: SignalType.NAVIGATE,
        type: DataType.NAVIGATE,
        schema: navigateInputSchema,
        description: 'Navegar a URL específica',
        handler: EngineNavigationUca.prototype.handleNavigate,
      },
      {
        signal: SignalType.GET_CURRENT,
        type: DataType.GET_CURRENT,
        schema: getCurrentInputSchema,
        description: 'Obtener la pestaña y página actual',
        handler: EngineNavigationUca.prototype.handleGetCurrent,
      },
      {
        signal: SignalType.BACK,
        type: DataType.BACK,
        schema: backInputSchema,
        description: 'Retroceder página',
        handler: EngineNavigationUca.prototype.handleBack,
      },
      {
        signal: SignalType.NEXT,
        type: DataType.NEXT,
        schema: nextInputSchema,
        description: 'Avanzar página',
        handler: EngineNavigationUca.prototype.handleNext,
      },
      {
        signal: SignalType.SEARCH,
        type: DataType.SEARCH,
        schema: searchInputSchema,
        description: 'Buscar términos en buscador web',
        handler: EngineNavigationUca.prototype.handleSearch,
      },
      {
        signal: SignalType.OPEN,
        type: DataType.OPEN,
        schema: openInputSchema,
        description: 'Abrir nueva pestaña de navegación',
        handler: EngineNavigationUca.prototype.handleOpen,
      },
      {
        signal: SignalType.CLOSE,
        type: DataType.CLOSE,
        schema: closeInputSchema,
        description: 'Cerrar pestaña de navegación',
        handler: EngineNavigationUca.prototype.handleClose,
      },
      {
        signal: SignalType.SNAPSHOT,
        type: DataType.SNAPSHOT,
        schema: snapshotInputSchema,
        description: 'Tomar snapshot semántico o visual de la página',
        handler: EngineNavigationUca.prototype.handleSnapshot,
      },
      {
        signal: SignalType.RELOAD,
        type: DataType.RELOAD,
        schema: reloadInputSchema,
        description: 'Recargar página actual',
        handler: EngineNavigationUca.prototype.handleReload,
      },
      {
        signal: SignalType.SCROLL,
        type: DataType.SCROLL,
        schema: scrollInputSchema,
        description: 'Desplazar scroll vertical',
        handler: EngineNavigationUca.prototype.handleScroll,
      },
      {
        signal: SignalType.GET_TABS,
        type: DataType.GET_TABS,
        schema: getTabsInputSchema,
        description: 'Consultar pestañas abiertas en el navegador',
        handler: EngineNavigationUca.prototype.handleGetTabs,
      },
      {
        signal: SignalType.GET_WINDOWS,
        type: DataType.GET_WINDOWS,
        schema: getWindowsInputSchema,
        description: 'Consultar ventanas abiertas en el navegador con sus pestañas',
        handler: EngineNavigationUca.prototype.handleGetWindows,
      },

      // Handlers for Tabs signals
      {
        signal: TabsSignalType.OPENED,
        type: TabsSignalType.OPENED,
        description: 'Recepción de pestaña abierta',
        handler: EngineNavigationUca.prototype.handleTabsOpened,
      },
      {
        signal: TabsSignalType.NAVIGATED,
        type: TabsSignalType.NAVIGATED,
        description: 'Recepción de pestaña navegada',
        handler: EngineNavigationUca.prototype.handleTabsNavigated,
      },
      {
        signal: TabsSignalType.CURRENT,
        type: TabsSignalType.CURRENT,
        description: 'Recepción de pestaña actual',
        handler: EngineNavigationUca.prototype.handleTabsCurrent,
      },
      {
        signal: TabsSignalType.UPDATED,
        type: TabsSignalType.UPDATED,
        description: 'Recepción de actualización o carga completa de pestaña',
        handler: EngineNavigationUca.prototype.handleTabsUpdated,
      },
      {
        signal: TabsSignalType.CLOSED,
        type: TabsSignalType.CLOSED,
        description: 'Recepción de pestaña cerrada',
        handler: EngineNavigationUca.prototype.handleTabsClosed,
      },
      {
        signal: TabsSignalType.CAPTURED,
        type: TabsSignalType.CAPTURED,
        description: 'Recepción de captura visual',
        handler: EngineNavigationUca.prototype.handleTabsCaptured,
      },
      {
        signal: TabsSignalType.DOM_EXTRACTED,
        type: TabsSignalType.DOM_EXTRACTED,
        description: 'Recepción de DOM semántico extraído',
        handler: EngineNavigationUca.prototype.handleTabsDomExtracted,
      },
      {
        signal: TabsSignalType.ERROR,
        type: TabsSignalType.ERROR,
        description: 'Recepción de error en tabs',
        handler: EngineNavigationUca.prototype.handleTabsError,
      },

      {
        signal: 'assistant.call',
        type: 'assistant.call.result',
        description: 'Interpretar y ejecutar llamadas a herramientas de navegación emitidas por Assistant',
        handler: EngineNavigationUca.prototype.handleAssistantCall,
      },
      {
        signal: SignalType.FOCUS,
        type: DataType.FOCUS,
        schema: focusInputSchema,
        description: 'Enfocar pestaña y ventana en el navegador',
        handler: EngineNavigationUca.prototype.handleFocus,
      },
      {
        signal: SignalType.OPEN_WINDOW,
        type: DataType.OPEN_WINDOW,
        schema: openWindowInputSchema,
        description: 'Abrir nueva ventana de navegador para gestión multi-ventana',
        handler: EngineNavigationUca.prototype.handleOpenWindow,
      },
      {
        signal: TabsSignalType.FOCUSED,
        type: TabsSignalType.FOCUSED,
        description: 'Recepción de foco en pestaña/ventana desde EngineTabs',
        handler: EngineNavigationUca.prototype.handleTabsFocused,
      },
      {
        signal: TabsSignalType.WINDOW_OPENED,
        type: TabsSignalType.WINDOW_OPENED,
        description: 'Recepción de ventana abierta desde EngineTabs',
        handler: EngineNavigationUca.prototype.handleTabsWindowOpened,
      },
      {
        signal: TabsSignalType.QUERIED,
        type: TabsSignalType.QUERIED,
        description: 'Recepción de listado de pestañas abiertas desde EngineTabs',
        handler: EngineNavigationUca.prototype.handleTabsQueried,
      },
      {
        signal: TabsSignalType.WINDOWS_QUERIED,
        type: TabsSignalType.WINDOWS_QUERIED,
        description: 'Recepción de ventanas abiertas desde EngineTabs',
        handler: EngineNavigationUca.prototype.handleTabsWindowsQueried,
      },
      {
        signal: CommunicationSignalType.CHANGED,
        type: CommunicationDataType.CHANGED_PAYLOAD,
        description: 'Recibir llamadas de herramientas y cambios de sesión sincronizados desde Session Storage',
        handler: EngineNavigationUca.prototype.handleCommunicationChanged,
      },
    ],
    outputs: [
      { signal: SignalType.NAVIGATED, type: DataType.NAVIGATED, schema: navigationStateSchema, description: 'Navegación confirmada' },
      { signal: SignalType.CURRENT, type: DataType.CURRENT, schema: navigationStateSchema, description: 'Estado actual de navegación' },
      { signal: SignalType.LOADED, type: DataType.LOADED, schema: navigationStateSchema, description: 'Página web cargada completamente' },
      { signal: SignalType.SNAPSHOT_RESULT, type: DataType.SNAPSHOT_RESULT, schema: navigationSnapshotResultSchema, description: 'Resultado de snapshot' },
      { signal: SignalType.CLOSED, type: DataType.CLOSED, schema: navigationStateSchema, description: 'Pestaña cerrada' },
      { signal: SignalType.SESSION, type: DataType.SESSION, schema: navigationSessionSchema, description: 'Estado de sesión de navegación para Assistant' },
      { signal: SignalType.FOCUSED, type: DataType.FOCUSED, description: 'Foco en pestaña o ventana confirmado' },
      { signal: SignalType.WINDOW_OPENED, type: DataType.WINDOW_OPENED, schema: navigationWindowInfoSchema, description: 'Ventana abierta confirmada' },
      { signal: SignalType.TABS, type: DataType.TABS, schema: navigationTabsResultSchema, description: 'Lista de pestañas abiertas' },
      { signal: SignalType.WINDOWS, type: DataType.WINDOWS, schema: navigationWindowsResultSchema, description: 'Lista de ventanas abiertas' },
      { signal: SignalType.ERROR, type: DataType.ERROR, schema: navigationErrorSchema, description: 'Error en navegación' },

      // Dispatched to child capabilities
      { signal: TabsSignalType.OPEN, type: TabsSignalType.OPEN, description: 'Abrir pestaña' },
      { signal: TabsSignalType.NAVIGATE, type: TabsSignalType.NAVIGATE, description: 'Navegar pestaña' },
      { signal: TabsSignalType.GET_CURRENT, type: TabsSignalType.GET_CURRENT, description: 'Consultar pestaña' },
      { signal: TabsSignalType.GO_BACK, type: TabsSignalType.GO_BACK, description: 'Atrás' },
      { signal: TabsSignalType.GO_FORWARD, type: TabsSignalType.GO_FORWARD, description: 'Adelante' },
      { signal: TabsSignalType.RELOAD, type: TabsSignalType.RELOAD, description: 'Recargar' },
      { signal: TabsSignalType.CLOSE, type: TabsSignalType.CLOSE, description: 'Cerrar' },
      { signal: TabsSignalType.CAPTURE, type: TabsSignalType.CAPTURE, description: 'Capturar pantalla' },
      { signal: TabsSignalType.EXTRACT_DOM, type: TabsSignalType.EXTRACT_DOM, description: 'Extraer DOM' },
      { signal: TabsSignalType.SCROLL, type: TabsSignalType.SCROLL, description: 'Scroll' },
      { signal: TabsSignalType.FOCUS, type: TabsSignalType.FOCUS, description: 'Enfocar pestaña o ventana' },
      { signal: TabsSignalType.OPEN_WINDOW, type: TabsSignalType.OPEN_WINDOW, description: 'Abrir ventana' },
      { signal: TabsSignalType.QUERY, type: TabsSignalType.QUERY, description: 'Consultar todas las pestañas abiertas' },
      { signal: TabsSignalType.QUERY_WINDOWS, type: TabsSignalType.QUERY_WINDOWS, description: 'Consultar todas las ventanas abiertas' },

      // Dispatched to Communication
      { signal: CommunicationSignalType.SET, type: CommunicationDataType.SET_PAYLOAD, description: 'Sincronizar sesión de navegación hacia Session Storage' },
    ],
  };

  constructor(id: string = EngineNavigationUca.__ID__) {
    super(id);
  }

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(EngineTabs, { source: `${this.id}:${EngineTabs.__ID__}` }),
      this.addToCatalog(Communication, { source: `${this.id}:${Communication.__ID__}` }),
    ];
  }

  protected override onReady(): void {
    console.log('[EngineNavigationUca] 🚀 Inicializando Navigation en onReady: consultando ventanas y pestañas abiertas...');
    this.pulse(TabsSignalType.QUERY_WINDOWS, { populate: true });
  }

  private handleNavigate(signal: Signal): void {
    if (!this.body?.isExploring) {
      console.warn('[EngineNavigationUca] ⏸️ Navegación bloqueada: el foco se mantiene en Nhiko hasta que el usuario pulse explorar');
      return;
    }
    const parsed = navigateInputSchema.safeParse(this.extractPayload(signal.value));
    if (!parsed.success) {
      this.fail('navigation.navigate', parsed.error);
      return;
    }
    this.updateDisposition({ status: 'navigating' });
    const targetUrl = parsed.data.url;

    // Si ya existe una pestaña abierta con esa URL o dominio principal y no se pidió newTab explícito, poner foco en ella
    if (!parsed.data.newTab && this.body?.openTabs && targetUrl) {
      try {
        const targetDomain = new URL(targetUrl).hostname.replace(/^www\./, '');
        const existingTab = this.body.openTabs.find((t) => {
          if (!t.url) return false;
          try {
            return new URL(t.url).hostname.replace(/^www\./, '') === targetDomain;
          } catch {
            return false;
          }
        });
        if (existingTab?.id !== undefined && existingTab.id !== this.body?.nhikoTabId) {
          console.log(`[EngineNavigationUca] 🎯 Pestaña existente encontrada para "${targetDomain}" (tabId=${existingTab.id}). Conmutando foco...`);
          this.pulse(TabsSignalType.FOCUS, { tabId: existingTab.id, windowId: existingTab.windowId });
          return;
        }
      } catch {}
    }

    const targetTabId = parsed.data.tabId ?? (this.body?.tabId !== this.body?.nhikoTabId ? this.body?.tabId : undefined);
    const shouldOpenNewTab = Boolean(parsed.data.newTab) || targetTabId === undefined;
    if (shouldOpenNewTab) {
      this.pulse(TabsSignalType.OPEN, {
        url: targetUrl,
        active: true,
      });
    } else {
      this.pulse(TabsSignalType.NAVIGATE, {
        url: targetUrl,
        tabId: targetTabId,
      });
    }
  }

  private handleGetCurrent(signal: Signal): void {
    const parsed = getCurrentInputSchema.safeParse(this.extractPayload(signal.value));
    this.pulse(TabsSignalType.GET_CURRENT, {
      tabId: parsed.success ? parsed.data.tabId : this.body?.tabId,
    });
  }

  private handleBack(signal: Signal): void {
    const parsed = backInputSchema.safeParse(this.extractPayload(signal.value));
    this.updateDisposition({ status: 'navigating' });
    this.pulse(TabsSignalType.GO_BACK, {
      tabId: parsed.success ? parsed.data.tabId : this.body?.tabId,
    });
  }

  private handleNext(signal: Signal): void {
    const parsed = nextInputSchema.safeParse(this.extractPayload(signal.value));
    this.updateDisposition({ status: 'navigating' });
    this.pulse(TabsSignalType.GO_FORWARD, {
      tabId: parsed.success ? parsed.data.tabId : this.body?.tabId,
    });
  }

  private handleSearch(signal: Signal): void {
    if (!this.body?.isExploring) {
      console.warn('[EngineNavigationUca] ⏸️ Búsqueda bloqueada: el foco se mantiene en Nhiko hasta que el usuario pulse explorar');
      return;
    }
    const parsed = searchInputSchema.safeParse(this.extractPayload(signal.value));
    if (!parsed.success) {
      this.fail('navigation.search', parsed.error);
      return;
    }
    const query = parsed.data.query;
    // Extraer localidad si el usuario busca "en <ciudad/barrio>"
    const match = query.match(/(?:en|de|por)\s+([A-Za-zÁÉÍÓÚáéíóúñÑüÜ\s]{3,30})/i);
    if (match && match[1]) {
      const candidate = match[1].trim().split(/\s+(?:con|de|y|para|que)\s+/i)[0];
      if (candidate && !['venta', 'alquiler', 'fotocasa', 'idealista', 'habitaclia'].includes(candidate.toLowerCase())) {
        this.updateDisposition({
          geolocation: {
            city: candidate,
            source: 'portal-url',
          },
        });
      }
    }
    const engineUrl = parsed.data.engine || this.body?.searchEngine || DEFAULT_SEARCH_ENGINE_URL;
    const searchUrl = `${engineUrl}${encodeURIComponent(query)}`;
    this.updateDisposition({ status: 'navigating' });
    const targetTabId = parsed.data.tabId ?? (this.body?.tabId !== this.body?.nhikoTabId ? this.body?.tabId : undefined);
    if (targetTabId === undefined) {
      this.pulse(TabsSignalType.OPEN, {
        url: searchUrl,
        active: true,
      });
    } else {
      this.pulse(TabsSignalType.NAVIGATE, {
        url: searchUrl,
        tabId: targetTabId,
      });
    }
  }

  private handleOpen(signal: Signal): void {
    if (!this.body?.isExploring) {
      console.warn('[EngineNavigationUca] ⏸️ Apertura bloqueada: el foco se mantiene en Nhiko hasta que el usuario pulse explorar');
      return;
    }
    const parsed = openInputSchema.safeParse(this.extractPayload(signal.value));
    this.updateDisposition({ status: 'navigating' });
    this.pulse(TabsSignalType.OPEN, {
      url: parsed.success ? parsed.data.url : undefined,
      active: parsed.success ? parsed.data.active : true,
    });
  }

  private handleClose(signal: Signal): void {
    const parsed = closeInputSchema.safeParse(this.extractPayload(signal.value));
    const targetTabId = parsed.success && parsed.data.tabId !== undefined ? parsed.data.tabId : this.body?.tabId;
    if (targetTabId !== undefined && targetTabId === this.body?.nhikoTabId) {
      console.warn('[EngineNavigationUca] 🛡️ Ignorando intento de cerrar la pestaña de Nhiko.');
      return;
    }
    this.pulse(TabsSignalType.CLOSE, {
      tabId: targetTabId,
    });
  }

  private handleSnapshot(signal: Signal): void {
    const parsed = snapshotInputSchema.safeParse(this.extractPayload(signal.value));
    const type = parsed.success && parsed.data.type ? parsed.data.type : 'dom';
    const tabId = parsed.success ? parsed.data.tabId ?? this.body?.tabId : this.body?.tabId;

    if (type === 'visual') {
      this.pulse(TabsSignalType.CAPTURE, { tabId });
    } else {
      this.pulse(TabsSignalType.EXTRACT_DOM, {
        tabId,
        maxLength: parsed.success ? parsed.data.maxLength : undefined,
      });
      if (type === 'all') {
        this.pulse(TabsSignalType.CAPTURE, { tabId });
      }
    }
  }

  private handleReload(signal: Signal): void {
    const parsed = reloadInputSchema.safeParse(this.extractPayload(signal.value));
    this.updateDisposition({ status: 'loading' });
    this.pulse(TabsSignalType.RELOAD, {
      tabId: parsed.success ? parsed.data.tabId : this.body?.tabId,
      bypassCache: parsed.success ? parsed.data.bypassCache : false,
    });
  }

  private handleScroll(signal: Signal): void {
    const parsed = scrollInputSchema.safeParse(this.extractPayload(signal.value));
    this.pulse(TabsSignalType.SCROLL, {
      direction: parsed.success ? parsed.data.direction : 'down',
      amount: parsed.success ? parsed.data.amount : 500,
      tabId: parsed.success ? parsed.data.tabId : this.body?.tabId,
    });
  }

  private handleFocus(signal: Signal): void {
    const parsed = focusInputSchema.safeParse(this.extractPayload(signal.value));
    let tabId = parsed.success && parsed.data.tabId !== undefined ? parsed.data.tabId : undefined;
    let windowId = parsed.success && parsed.data.windowId !== undefined ? parsed.data.windowId : undefined;
    const query = parsed.success ? (parsed.data.query || parsed.data.url || parsed.data.title) : undefined;

    if (tabId === undefined && query && this.body?.openTabs) {
      const q = query.toLowerCase();
      const match = this.body.openTabs.find(
        (t) => (t.url && t.url.toLowerCase().includes(q)) || (t.title && t.title.toLowerCase().includes(q))
      );
      if (match?.id !== undefined) {
        tabId = match.id;
        windowId = match.windowId;
        console.log(`[EngineNavigationUca] 🎯 Foco resuelto por búsqueda "${query}": tabId=${tabId}, windowId=${windowId}`);
      }
    }

    if (tabId === undefined && windowId === undefined) {
      tabId = this.body?.tabId;
      windowId = this.body?.windowId;
    }

    this.pulse(TabsSignalType.FOCUS, { tabId, windowId, query });
  }

  private handleOpenWindow(signal: Signal): void {
    if (!this.body?.isExploring) {
      console.warn('[EngineNavigationUca] ⏸️ Apertura de ventana bloqueada: el foco se mantiene en Nhiko hasta que el usuario pulse explorar');
      return;
    }
    const parsed = openWindowInputSchema.safeParse(this.extractPayload(signal.value));
    const url = parsed.success && parsed.data.url ? parsed.data.url : undefined;
    const focused = parsed.success && parsed.data.focused !== undefined ? parsed.data.focused : true;
    this.pulse(TabsSignalType.OPEN_WINDOW, {
      url,
      focused,
      type: parsed.success ? parsed.data.type : 'normal',
      width: parsed.success ? parsed.data.width : undefined,
      height: parsed.success ? parsed.data.height : undefined,
    });
  }

  // --- Handlers de Tabs ---

  private handleTabsOpened(signal: Signal): void {
    const tab = signal.value as { tabId: number; url: string; title?: string; windowId?: number };
    const prevHistory = this.body?.history ?? [];
    const history = [...prevHistory, tab.url].slice(-DEFAULT_MAX_HISTORY_LENGTH);
    this.updateDisposition({
      tabId: tab.tabId,
      windowId: tab.windowId ?? this.body?.windowId,
      currentUrl: tab.url,
      title: tab.title || '',
      status: 'loading',
      history,
      historyIndex: history.length - 1,
    });
    this.pulse(SignalType.NAVIGATED, this.getCurrentState());
  }

  private handleTabsNavigated(signal: Signal): void {
    const tab = signal.value as { tabId: number; url: string; title?: string; windowId?: number };
    const prevHistory = this.body?.history ?? [];
    const history = [...prevHistory, tab.url].slice(-DEFAULT_MAX_HISTORY_LENGTH);
    this.updateDisposition({
      tabId: tab.tabId,
      windowId: tab.windowId ?? this.body?.windowId,
      currentUrl: tab.url,
      title: tab.title || '',
      status: 'loading',
      history,
      historyIndex: history.length - 1,
    });
    this.pulse(SignalType.NAVIGATED, this.getCurrentState());
  }

  private handleTabsCurrent(signal: Signal): void {
    const tab = signal.value as { tabId: number; url: string; title?: string; windowId?: number };
    this.updateDisposition({
      tabId: tab.tabId,
      windowId: tab.windowId ?? this.body?.windowId,
      currentUrl: tab.url,
      title: tab.title || '',
    });
    this.pulse(SignalType.CURRENT, this.getCurrentState());
  }

  private handleTabsUpdated(signal: Signal): void {
    const tab = signal.value as { tabId: number; url: string; title?: string; status?: string; windowId?: number; active?: boolean };
    const updatedTabs = this.body?.openTabs?.map((t) =>
      t.id === tab.tabId
        ? {
            ...t,
            url: tab.url || t.url,
            title: tab.title || t.title,
            status: tab.status || t.status,
            active: tab.active ?? t.active,
          }
        : t
    );

    const isExploring = this.body?.isExploring ?? false;
    const extensionId = typeof chrome !== 'undefined' && chrome.runtime?.id ? chrome.runtime.id : '';
    const isNhikoTab =
      tab.tabId === this.body?.nhikoTabId ||
      Boolean(tab.url && (tab.url.includes('app/pages/index.html') || (extensionId && tab.url.includes(extensionId))));

    if (!isExploring && isNhikoTab && this.body?.nhikoTabId === undefined) {
      this.updateDisposition({
        nhikoTabId: tab.tabId,
        nhikoWindowId: tab.windowId,
        tabId: tab.tabId,
        windowId: tab.windowId,
        currentUrl: tab.url || this.body?.currentUrl || '',
        title: tab.title || this.body?.title || '',
        ...(updatedTabs ? { openTabs: updatedTabs } : {}),
      });
      this.pulse(TabsSignalType.FOCUS, { tabId: tab.tabId, windowId: tab.windowId });
      return;
    }

    if (tab.status === 'complete') {
      // Si aún no se ha pulsado explorar y la pestaña no es la de Nhiko, no adoptamos la página externa
      if (!isExploring && !isNhikoTab) {
        if (updatedTabs) {
          this.updateDisposition({ openTabs: updatedTabs });
          this.syncSession();
        }
        return;
      }

      this.updateDisposition({
        windowId: tab.windowId ?? this.body?.windowId,
        currentUrl: tab.url || this.body?.currentUrl || '',
        title: tab.title || this.body?.title || '',
        status: 'ready',
        ...(updatedTabs ? { openTabs: updatedTabs } : {}),
      });
      this.pulse(SignalType.LOADED, this.getCurrentState());
    } else if (updatedTabs) {
      this.updateDisposition({ openTabs: updatedTabs });
    }
  }

  private handleTabsFocused(signal: Signal): void {
    const payload = signal.value as { tabId?: number; windowId?: number; focused: boolean };
    this.updateDisposition({
      ...(payload.tabId !== undefined ? { tabId: payload.tabId } : {}),
      ...(payload.windowId !== undefined ? { windowId: payload.windowId } : {}),
    });
    this.pulse(SignalType.FOCUSED, payload);
  }

  private handleTabsWindowOpened(signal: Signal): void {
    const payload = signal.value as { windowId: number; tabId?: number; url?: string; focused?: boolean; type?: string };
    const prevWindows = this.body?.managedWindows ?? [];
    const updatedWindows = [
      ...prevWindows.filter((w) => w.windowId !== payload.windowId),
      {
        windowId: payload.windowId,
        tabId: payload.tabId,
        url: payload.url,
        focused: payload.focused,
      },
    ];
    this.updateDisposition({
      windowId: payload.windowId,
      tabId: payload.tabId ?? this.body?.tabId,
      currentUrl: payload.url || this.body?.currentUrl,
      managedWindows: updatedWindows,
    });
    this.pulse(SignalType.WINDOW_OPENED, payload);
  }

  private handleTabsQueried(signal: Signal): void {
    const rawTabs = signal.value as Array<{
      tabId?: number;
      id?: number;
      url?: string;
      title?: string;
      active?: boolean;
      windowId?: number;
      status?: string;
    }>;
    if (!Array.isArray(rawTabs)) return;

    const openTabs: NavigationOpenTab[] = rawTabs.map((t) => ({
      id: t.tabId ?? t.id,
      windowId: t.windowId,
      url: t.url,
      title: t.title,
      active: t.active,
      status: t.status,
    }));

    const extensionId = typeof chrome !== 'undefined' && chrome.runtime?.id ? chrome.runtime.id : '';
    const nhikoTab = openTabs.find(
      (t) => Boolean(t.url && (t.url.includes('app/pages/index.html') || (extensionId && t.url.includes(extensionId))))
    );

    const isExploring = this.body?.isExploring ?? false;
    const updates: Partial<NavigationBody> = {
      openTabs,
      ...(nhikoTab?.id !== undefined ? { nhikoTabId: nhikoTab.id } : {}),
      ...(nhikoTab?.windowId !== undefined ? { nhikoWindowId: nhikoTab.windowId } : {}),
    };

    if (!isExploring) {
      // Al arrancar, el foco DEBE permanecer estrictamente en la página de Nhiko hasta que el usuario pulse explorar
      if (nhikoTab?.id !== undefined) {
        updates.tabId = nhikoTab.id;
        if (nhikoTab.windowId !== undefined) updates.windowId = nhikoTab.windowId;
        if (nhikoTab.url) updates.currentUrl = nhikoTab.url;
        if (nhikoTab.title) updates.title = nhikoTab.title;

        console.log(`[EngineNavigationUca] 🎯 Foco asegurado en la página de Nhiko (tabId=${nhikoTab.id}) al inicio`);
        this.pulse(TabsSignalType.FOCUS, { tabId: nhikoTab.id, windowId: nhikoTab.windowId });
      }
    } else {
      const activeTab = openTabs.find((t) => t.active);
      if (activeTab && this.body?.tabId === undefined) {
        if (activeTab.id !== undefined) updates.tabId = activeTab.id;
        if (activeTab.windowId !== undefined) updates.windowId = activeTab.windowId;
        if (activeTab.url) updates.currentUrl = activeTab.url;
        if (activeTab.title) updates.title = activeTab.title;
      }
    }

    this.updateDisposition(updates);
    console.log(
      `[EngineNavigationUca] 📑 ${openTabs.length} pestañas abiertas detectadas y sincronizadas. Modo explorar: ${isExploring}`
    );
    this.syncSession();
    this.pulse(SignalType.TABS, { tabs: openTabs });
  }

  private handleGetTabs(_signal?: Signal): void {
    console.log('[EngineNavigationUca] 📑 Consultando pestañas abiertas en el navegador...');
    this.pulse(TabsSignalType.QUERY, {});
  }

  private handleGetWindows(_signal?: Signal): void {
    console.log('[EngineNavigationUca] 🪟 Consultando ventanas y pestañas abiertas en el navegador...');
    this.pulse(TabsSignalType.QUERY_WINDOWS, { populate: true });
  }

  private handleTabsWindowsQueried(signal: Signal): void {
    const rawPayload = signal.value;
    const rawWindows = Array.isArray(rawPayload)
      ? (rawPayload as Array<{
          windowId?: number;
          id?: number;
          focused?: boolean;
          type?: string;
          state?: string;
          tabs?: Array<{
            tabId?: number;
            id?: number;
            windowId?: number;
            url?: string;
            title?: string;
            active?: boolean;
            status?: string;
          }>;
        }>)
      : (rawPayload as {
          windows?: Array<{
            windowId?: number;
            id?: number;
            focused?: boolean;
            type?: string;
            state?: string;
            tabs?: Array<{
              tabId?: number;
              id?: number;
              windowId?: number;
              url?: string;
              title?: string;
              active?: boolean;
              status?: string;
            }>;
          }>;
        })?.windows;
    if (!Array.isArray(rawWindows)) return;

    const allTabs: NavigationOpenTab[] = [];
    const managedWindows: NavigationWindowInfo[] = [];

    for (const win of rawWindows) {
      const windowId = win.windowId ?? win.id;
      if (windowId !== undefined) {
        const activeTab = win.tabs?.find((t) => t.active);
        managedWindows.push({
          windowId,
          tabId: activeTab?.tabId ?? activeTab?.id,
          url: activeTab?.url,
          title: activeTab?.title,
          focused: win.focused,
        });
      }
      if (Array.isArray(win.tabs)) {
        for (const t of win.tabs) {
          allTabs.push({
            id: t.tabId ?? t.id,
            windowId: t.windowId ?? windowId,
            url: t.url,
            title: t.title,
            active: t.active,
            status: t.status,
          });
        }
      }
    }

    const extensionId = typeof chrome !== 'undefined' && chrome.runtime?.id ? chrome.runtime.id : '';
    const nhikoTab = allTabs.find(
      (t) => Boolean(t.url && (t.url.includes('app/pages/index.html') || (extensionId && t.url.includes(extensionId))))
    );

    const isExploring = this.body?.isExploring ?? false;
    const updates: Partial<NavigationBody> = {
      openTabs: allTabs,
      managedWindows,
      ...(nhikoTab?.id !== undefined ? { nhikoTabId: nhikoTab.id } : {}),
      ...(nhikoTab?.windowId !== undefined ? { nhikoWindowId: nhikoTab.windowId } : {}),
    };

    if (!isExploring) {
      // Al arrancar, el foco DEBE permanecer estrictamente en la página de Nhiko hasta que el usuario pulse explorar
      if (nhikoTab?.id !== undefined) {
        updates.tabId = nhikoTab.id;
        if (nhikoTab.windowId !== undefined) updates.windowId = nhikoTab.windowId;
        if (nhikoTab.url) updates.currentUrl = nhikoTab.url;
        if (nhikoTab.title) updates.title = nhikoTab.title;

        console.log(`[EngineNavigationUca] 🎯 Foco asegurado en la página de Nhiko (tabId=${nhikoTab.id}) al inicio`);
        this.pulse(TabsSignalType.FOCUS, { tabId: nhikoTab.id, windowId: nhikoTab.windowId });
      }
    } else {
      const focusedWin = managedWindows.find((w) => w.focused) ?? managedWindows[0];
      const activeTab =
        allTabs.find((t) => t.active && (!focusedWin || t.windowId === focusedWin.windowId)) ??
        allTabs.find((t) => t.active);
      if (activeTab && this.body?.tabId === undefined) {
        if (activeTab.id !== undefined) updates.tabId = activeTab.id;
        if (activeTab.windowId !== undefined) updates.windowId = activeTab.windowId;
        if (activeTab.url) updates.currentUrl = activeTab.url;
        if (activeTab.title) updates.title = activeTab.title;
      }
    }

    this.updateDisposition(updates);
    console.log(
      `[EngineNavigationUca] 🪟 ${managedWindows.length} ventanas y ${allTabs.length} pestañas detectadas y sincronizadas. Modo explorar: ${isExploring}`
    );
    this.syncSession();
    this.pulse(SignalType.WINDOWS, { windows: managedWindows, tabs: allTabs });
  }

  private handleTabsClosed(signal: Signal): void {
    const payload = signal.value as { tabId: number };
    const remainingTabs = this.body?.openTabs?.filter((t) => t.id !== payload.tabId);
    if (this.body?.tabId === payload.tabId) {
      this.updateDisposition({
        tabId: undefined,
        status: 'idle',
        ...(remainingTabs ? { openTabs: remainingTabs } : {}),
      });
      this.pulse(SignalType.CLOSED, this.getCurrentState());
    } else if (remainingTabs) {
      this.updateDisposition({ openTabs: remainingTabs });
    }
    this.syncSession();
  }

  private handleTabsCaptured(signal: Signal): void {
    const payload = signal.value as { tabId?: number; dataUrl: string; format: string };
    const result: NavigationSnapshotResult = {
      tabId: payload.tabId ?? this.body?.tabId,
      url: this.body?.currentUrl ?? '',
      title: this.body?.title ?? '',
      visual: {
        dataUrl: payload.dataUrl,
        format: payload.format,
      },
      dom: this.body?.lastSnapshot?.dom,
    };
    this.updateDisposition({ lastSnapshot: result });
    this.pulse(SignalType.SNAPSHOT_RESULT, result);
  }

  private handleTabsDomExtracted(signal: Signal): void {
    const payload = signal.value as {
      tabId: number;
      url: string;
      title: string;
      text: string;
      links: Array<{ text: string; href: string }>;
      headings: string[];
    };
    const result: NavigationSnapshotResult = {
      tabId: payload.tabId,
      url: payload.url,
      title: payload.title,
      dom: {
        text: payload.text,
        links: payload.links,
        headings: payload.headings,
      },
      visual: this.body?.lastSnapshot?.visual,
    };
    this.updateDisposition({
      currentUrl: payload.url,
      title: payload.title,
      lastSnapshot: result,
    });
    this.pulse(SignalType.SNAPSHOT_RESULT, result);
  }

  private handleTabsError(signal: Signal): void {
    const err = signal.value as { operation: string; message: string };
    this.updateDisposition({ status: 'error' });
    this.pulse(SignalType.ERROR, err);
  }

  private resolveGeolocation(): NavigationGeolocation | undefined {
    if (this.body?.geolocation) {
      return this.body.geolocation;
    }
    try {
      const tz =
        typeof Intl !== 'undefined'
          ? Intl.DateTimeFormat().resolvedOptions().timeZone
          : undefined;
      const lang = typeof navigator !== 'undefined' ? navigator.language : undefined;
      if (tz) {
        const parts = tz.split('/');
        const region = parts.length > 1 ? parts[1].replace(/_/g, ' ') : parts[0];
        const isSpain =
          lang?.toLowerCase().startsWith('es') ||
          tz.startsWith('Europe/Madrid') ||
          tz.startsWith('Atlantic/Canary');
        return {
          region,
          timezone: tz,
          country: isSpain ? 'España' : undefined,
          source: 'browser-locale',
        };
      }
    } catch {
      // Ignorar si el entorno no dispone de Intl
    }
    return undefined;
  }

  // --- Handlers de LLM ---

  public getNavigationSession(): NavigationSession {
    return {
      sessionId: `nav_${this.body?.tabId ?? 'main'}`,
      currentUrl: this.body?.currentUrl ?? '',
      title: this.body?.title ?? '',
      urlsVisited: this.body?.history ?? [],
      status: this.body?.status,
      tabId: this.body?.tabId,
      windowId: this.body?.windowId,
      lastSnapshot: this.body?.lastSnapshot,
      geolocation: this.resolveGeolocation(),
      managedWindows: this.body?.managedWindows,
      openTabs: this.body?.openTabs,
      isExploring: this.body?.isExploring ?? false,
    };
  }

  private syncSession(): void {
    const session = this.getNavigationSession();
    const sessionKey = `${session.tabId ?? ''}:${session.currentUrl}:${session.status ?? ''}:${session.isExploring ?? false}:${session.openTabs?.length ?? 0}:${session.title ?? ''}`;
    if (sessionKey === this.body?.lastSyncedSessionKey) {
      return;
    }
    this.updateDisposition({ lastSyncedSessionKey: sessionKey });
    this.pulse(SignalType.SESSION, session);
    this.pulse(CommunicationSignalType.SET, {
      event: SignalType.SESSION,
      value: session,
    });
  }

  @onDispositionChanged<string>('currentUrl')
  private onNavigationCurrentUrlChanged(currentUrl: string): void {
    if (!currentUrl) return;
    this.syncSession();
  }

  @onDispositionChanged<NavigationStatus>('status')
  private onNavigationStatusChanged(): void {
    this.syncSession();
  }

  @onStorageChanged<{ exploring?: boolean }>('navigation.exploring')
  private handleExploringStorageChanged(signal: Signal<any>): void {
    const payload = signal.value as { exploring?: boolean } | undefined;
    console.log('[EngineNavigationUca] 🌟 navigation.exploring recibido desde Communication:', payload);
    if (payload?.exploring) {
      this.updateDisposition({ isExploring: true });
      this.syncSession();
    }
  }

  private handleExploringEvent(signal: Signal): void {
    const payload = signal.value as { exploring?: boolean } | undefined;
    console.log('[EngineNavigationUca] 🌟 navigation.exploring recibido por señal directa:', payload);
    if (payload?.exploring !== false) {
      this.updateDisposition({ isExploring: true });
      this.syncSession();
    }
  }

  @onStorageChanged<{ tool?: string; arguments?: Record<string, unknown>; callId?: string }>('assistant.call')
  private handleAssistantCallStorageChanged(signal: Signal<any>): void {
    console.log('[EngineNavigationUca] 🚀 assistant.call recibido directamente desde Communication:', signal.value);
    this.handleAssistantCall(signal);
  }

  private handleCommunicationChanged(signal: Signal): void {
    this.handleAssistantCallStorageChanged(signal);
    this.handleExploringStorageChanged(signal);
  }

  private handleAssistantCall(signal: Signal): void {
    const payload = signal.value as { tool?: string; arguments?: Record<string, unknown> } | undefined;
    if (!payload?.tool) return;

    if (!this.body?.isExploring) {
      console.warn(
        `[EngineNavigationUca] ⏸️ Ignorando comando "${payload.tool}" de Assistant: el foco se mantiene en Nhiko hasta que el usuario haga clic en explorar.`
      );
      return;
    }

    const tool = payload.tool;
    const params = payload.arguments ?? {};
    console.log(`[EngineNavigationUca] 🧭 Ejecutando llamada de herramienta "${tool}":`, params);

    if (
      tool === 'open_tab' ||
      tool === 'new_tab' ||
      tool === 'open' ||
      params.newTab === true
    ) {
      let url = (params.url || params.targetUrl || params.link || params.site || params.website || params.query) as string;
      if (url) {
        const lowerUrl = url.toLowerCase().trim();
        if (!url.startsWith('http://') && !url.startsWith('https://')) {
          if (lowerUrl === 'fotocasa' || lowerUrl.startsWith('fotocasa.')) {
            url = 'https://www.fotocasa.es';
          } else if (lowerUrl === 'idealista' || lowerUrl.startsWith('idealista.')) {
            url = 'https://www.idealista.com';
          } else if (lowerUrl === 'habitaclia' || lowerUrl.startsWith('habitaclia.')) {
            url = 'https://www.habitaclia.com';
          } else if (lowerUrl.includes('.') && !lowerUrl.includes(' ')) {
            url = `https://${url}`;
          } else {
            const engineUrl = this.body?.searchEngine || DEFAULT_SEARCH_ENGINE_URL;
            url = `${engineUrl}${encodeURIComponent(url)}`;
          }
        }
        this.handleOpen({ ...signal, value: { url, active: true } });
      } else {
        this.handleOpen({ ...signal, value: { url: undefined, active: true } });
      }
    } else if (
      tool === 'navigate' ||
      tool === 'open_url' ||
      tool === 'open_website' ||
      tool === 'open_site' ||
      tool === 'open_page' ||
      tool === 'browse' ||
      tool === 'portal'
    ) {
      let url = (params.url || params.targetUrl || params.link || params.site || params.website || params.query) as string;
      if (url) {
        const lowerUrl = url.toLowerCase().trim();
        if (!url.startsWith('http://') && !url.startsWith('https://')) {
          if (lowerUrl === 'fotocasa' || lowerUrl.startsWith('fotocasa.')) {
            url = 'https://www.fotocasa.es';
          } else if (lowerUrl === 'idealista' || lowerUrl.startsWith('idealista.')) {
            url = 'https://www.idealista.com';
          } else if (lowerUrl === 'habitaclia' || lowerUrl.startsWith('habitaclia.')) {
            url = 'https://www.habitaclia.com';
          } else if (lowerUrl.includes('.') && !lowerUrl.includes(' ')) {
            url = `https://${url}`;
          } else {
            // Si el valor no es una URL reconocible sino términos de búsqueda, redirigir a search
            this.handleSearch({ ...signal, value: { query: url } });
            return;
          }
        }
        this.handleNavigate({ ...signal, value: { url, newTab: params.newTab } });
      } else {
        this.handleOpen({ ...signal, value: { url: undefined } });
      }
    } else if (
      tool === 'search' ||
      tool === 'search_google' ||
      tool === 'search_details' ||
      tool === 'search_properties' ||
      tool === 'search_portal' ||
      tool === 'find'
    ) {
      const query = (params.query || params.terms || params.q || params.search || params.details || params.location || '') as string;
      if (query) {
        this.handleSearch({ ...signal, value: { query } });
      } else if (params.url || params.targetUrl || params.link || params.site) {
        let url = (params.url || params.targetUrl || params.link || params.site) as string;
        if (!url.startsWith('http://') && !url.startsWith('https://')) {
          url = `https://${url}`;
        }
        this.handleNavigate({ ...signal, value: { url } });
      }
    } else if (tool === 'filter_properties' || tool === 'filter') {
      const parts: string[] = [];
      if (params.location) parts.push(String(params.location));
      if (params.minRooms) parts.push(`${params.minRooms} habitaciones`);
      if (params.maxPrice) parts.push(`hasta ${params.maxPrice} euros`);
      const query = parts.length > 0 ? `pisos ${parts.join(' ')}` : 'pisos venta';
      this.handleSearch({ ...signal, value: { query } });
    } else if (tool === 'snapshot') {
      this.handleSnapshot({
        ...signal,
        value: { type: (params.type as 'dom' | 'visual' | 'all') || 'dom' },
      });
    } else if (tool === 'scroll') {
      this.handleScroll({
        ...signal,
        value: {
          direction: (params.direction as 'up' | 'down') || 'down',
          amount: (params.amount as number) || 500,
        },
      });
    } else if (tool === 'back' || tool === 'go_back') {
      this.handleBack(signal);
    } else if (tool === 'reload') {
      this.handleReload(signal);
    } else if (tool === 'close_tab' || tool === 'close') {
      let targetTabId = typeof params.tabId === 'number' ? params.tabId : undefined;
      if (targetTabId === undefined) {
        targetTabId = this.body?.tabId;
      }
      if (targetTabId !== undefined) {
        if (targetTabId === this.body?.nhikoTabId) {
          console.warn('[EngineNavigationUca] 🛡️ Ignorando intento de cerrar la pestaña de Nhiko.');
          return;
        }
        this.handleClose({ ...signal, value: { tabId: targetTabId } });
      } else {
        this.handleClose(signal);
      }
    } else if (
      tool === 'close_tabs' ||
      tool === 'close_all_tabs' ||
      tool === 'close_all'
    ) {
      console.log('[EngineNavigationUca] 🧹 Cerrando todas las pestañas externas...');
      const openTabs = this.body?.openTabs ?? [];
      const nhikoTabId = this.body?.nhikoTabId;
      const tabsToClose = openTabs.filter((t) => t.id !== undefined && t.id !== nhikoTabId);

      if (tabsToClose.length > 0) {
        for (const t of tabsToClose) {
          if (t.id !== undefined) {
            this.pulse(TabsSignalType.CLOSE, { tabId: t.id });
          }
        }
      } else if (this.body?.tabId && this.body.tabId !== nhikoTabId) {
        this.handleClose({ ...signal, value: { tabId: this.body.tabId } });
      }
    } else if (
      tool === 'get_tabs' ||
      tool === 'list_tabs' ||
      tool === 'query_tabs' ||
      tool === 'tabs' ||
      tool === 'open_tabs'
    ) {
      this.handleGetTabs(signal);
    } else if (
      tool === 'get_windows' ||
      tool === 'list_windows' ||
      tool === 'query_windows' ||
      tool === 'windows'
    ) {
      this.handleGetWindows(signal);
    } else if (tool === 'focus' || tool === 'focus_tab' || tool === 'focus_window') {
      const tabId = typeof params.tabId === 'number' ? params.tabId : undefined;
      const windowId = typeof params.windowId === 'number' ? params.windowId : undefined;
      const query = (params.query || params.url || params.targetUrl || params.name || params.site || params.portal || params.terms || '') as string;
      this.handleFocus({ ...signal, value: { tabId, windowId, query } });
    } else if (tool === 'open_window' || tool === 'new_window') {
      let url = (params.url || params.targetUrl || params.link || params.site) as string;
      if (url && !url.startsWith('http://') && !url.startsWith('https://')) {
        url = `https://${url}`;
      }
      this.handleOpenWindow({ ...signal, value: { url, focused: params.focused ?? true } });
    }
  }

  private getCurrentState() {
    return {
      url: this.body?.currentUrl ?? '',
      title: this.body?.title ?? '',
      tabId: this.body?.tabId,
      windowId: this.body?.windowId,
      status: this.body?.status ?? 'idle',
      history: this.body?.history ?? [],
    };
  }

  private fail(operation: string, error: unknown): void {
    this.updateDisposition({ status: 'error' });
    this.pulse(SignalType.ERROR, {
      operation,
      message: error instanceof Error ? error.message : String(error),
    });
  }
}

export { SignalType, DataType } from '../types.mjs';
