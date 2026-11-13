import { type Disposition, type Signal } from '@christian-marino-alvarez/uca-core';
import { Tabs } from '../base.mjs';
import { SignalType, DataType, type Body, type TabInfo } from '../types.mjs';
import {
  openTabSchema,
  navigateTabSchema,
  getCurrentTabSchema,
  goBackTabSchema,
  goForwardTabSchema,
  reloadTabSchema,
  closeTabSchema,
  captureTabSchema,
  extractDomSchema,
  scrollTabSchema,
  tabInfoSchema,
  tabCapturedSchema,
  tabDomExtractedSchema,
  tabClosedSchema,
  errorSchema,
  focusTabSchema,
  openWindowSchema,
  windowInfoSchema,
  tabFocusedSchema,
  queryTabSchema,
  tabsQueriedSchema,
  queryWindowsSchema,
  windowsQueriedSchema,
  BrowserWindowDetail,
} from '../schema.mjs';
import { DEFAULT_DOM_EXTRACT_MAX_LENGTH } from '../constants.mjs';

function extensionApi(): typeof chrome {
  if (typeof chrome === 'undefined' || !chrome.runtime?.id) {
    throw new Error('Chrome extension runtime is not available in this context');
  }
  return chrome;
}

export class EngineTabs extends Tabs {
  static override readonly __ID__ = 'engine-tabs';
  static override readonly AIM =
    'Gestionar pestañas, navegación activa, capturas y extracción de DOM en Service Worker';

  static override disposition: Disposition<Body> = {
    aim: { description: EngineTabs.AIM, body: {} },
    reactTo: [
      SignalType.OPEN,
      SignalType.NAVIGATE,
      SignalType.GET_CURRENT,
      SignalType.GO_BACK,
      SignalType.GO_FORWARD,
      SignalType.RELOAD,
      SignalType.CLOSE,
      SignalType.CAPTURE,
      SignalType.EXTRACT_DOM,
      SignalType.SCROLL,
      SignalType.FOCUS,
      SignalType.OPEN_WINDOW,
      SignalType.QUERY,
      SignalType.QUERY_WINDOWS,
    ],
    inputs: [
      {
        signal: SignalType.OPEN,
        type: DataType.OPEN,
        schema: openTabSchema,
        description: 'Abrir nueva pestaña',
        handler: EngineTabs.prototype.handleOpen,
      },
      {
        signal: SignalType.NAVIGATE,
        type: DataType.NAVIGATE,
        schema: navigateTabSchema,
        description: 'Navegar pestaña a URL',
        handler: EngineTabs.prototype.handleNavigate,
      },
      {
        signal: SignalType.GET_CURRENT,
        type: DataType.GET_CURRENT,
        schema: getCurrentTabSchema,
        description: 'Obtener información de pestaña actual',
        handler: EngineTabs.prototype.handleGetCurrent,
      },
      {
        signal: SignalType.GO_BACK,
        type: DataType.GO_BACK,
        schema: goBackTabSchema,
        description: 'Retroceder página',
        handler: EngineTabs.prototype.handleGoBack,
      },
      {
        signal: SignalType.GO_FORWARD,
        type: DataType.GO_FORWARD,
        schema: goForwardTabSchema,
        description: 'Avanzar página',
        handler: EngineTabs.prototype.handleGoForward,
      },
      {
        signal: SignalType.RELOAD,
        type: DataType.RELOAD,
        schema: reloadTabSchema,
        description: 'Recargar pestaña',
        handler: EngineTabs.prototype.handleReload,
      },
      {
        signal: SignalType.CLOSE,
        type: DataType.CLOSE,
        schema: closeTabSchema,
        description: 'Cerrar pestaña',
        handler: EngineTabs.prototype.handleClose,
      },
      {
        signal: SignalType.CAPTURE,
        type: DataType.CAPTURE,
        schema: captureTabSchema,
        description: 'Capturar pantalla de la pestaña activa',
        handler: EngineTabs.prototype.handleCapture,
      },
      {
        signal: SignalType.EXTRACT_DOM,
        type: DataType.EXTRACT_DOM,
        schema: extractDomSchema,
        description: 'Extraer contenido semántico y enlaces del DOM',
        handler: EngineTabs.prototype.handleExtractDom,
      },
      {
        signal: SignalType.SCROLL,
        type: DataType.SCROLL,
        schema: scrollTabSchema,
        description: 'Desplazar scroll en la pestaña',
        handler: EngineTabs.prototype.handleScroll,
      },
      {
        signal: SignalType.FOCUS,
        type: DataType.FOCUS,
        schema: focusTabSchema,
        description: 'Enfocar pestaña y ventana en el navegador',
        handler: EngineTabs.prototype.handleFocus,
      },
      {
        signal: SignalType.OPEN_WINDOW,
        type: DataType.OPEN_WINDOW,
        schema: openWindowSchema,
        description: 'Abrir nueva ventana de navegador para gestión multi-ventana',
        handler: EngineTabs.prototype.handleOpenWindow,
      },
      {
        signal: SignalType.QUERY,
        type: DataType.QUERY,
        schema: queryTabSchema,
        description: 'Consultar pestañas abiertas en el navegador',
        handler: EngineTabs.prototype.handleQuery,
      },
      {
        signal: SignalType.QUERY_WINDOWS,
        type: DataType.QUERY_WINDOWS,
        schema: queryWindowsSchema,
        description: 'Consultar ventanas abiertas en el navegador con sus pestañas',
        handler: EngineTabs.prototype.handleQueryWindows,
      },
    ],
    outputs: [
      { signal: SignalType.OPENED, type: DataType.OPENED, schema: tabInfoSchema, description: 'Pestaña abierta' },
      { signal: SignalType.NAVIGATED, type: DataType.NAVIGATED, schema: tabInfoSchema, description: 'Pestaña navegada' },
      { signal: SignalType.CURRENT, type: DataType.CURRENT, schema: tabInfoSchema, description: 'Datos de pestaña actual' },
      { signal: SignalType.UPDATED, type: DataType.UPDATED, schema: tabInfoSchema, description: 'Pestaña actualizada o carga completa' },
      { signal: SignalType.CLOSED, type: DataType.CLOSED, schema: tabClosedSchema, description: 'Pestaña cerrada' },
      { signal: SignalType.CAPTURED, type: DataType.CAPTURED, schema: tabCapturedSchema, description: 'Captura visual realizada' },
      { signal: SignalType.DOM_EXTRACTED, type: DataType.DOM_EXTRACTED, schema: tabDomExtractedSchema, description: 'DOM extraído' },
      { signal: SignalType.SCROLLED, type: DataType.SCROLLED, schema: tabInfoSchema, description: 'Scroll ejecutado' },
      { signal: SignalType.FOCUSED, type: DataType.FOCUSED, schema: tabFocusedSchema, description: 'Pestaña o ventana enfocada' },
      { signal: SignalType.WINDOW_OPENED, type: DataType.WINDOW_OPENED, schema: windowInfoSchema, description: 'Ventana abierta' },
      { signal: SignalType.QUERIED, type: DataType.QUERIED, schema: tabsQueriedSchema, description: 'Pestañas consultadas' },
      { signal: SignalType.WINDOWS_QUERIED, type: DataType.WINDOWS_QUERIED, schema: windowsQueriedSchema, description: 'Ventanas consultadas' },
      { signal: SignalType.ERROR, type: DataType.ERROR, schema: errorSchema, description: 'Error en operación de pestaña' },
    ],
  };

  private listening = false;
  private managedTabId?: number;

  constructor(id: string = EngineTabs.__ID__) {
    super(id);
  }

  protected override onInnervated(): void {
    this.start();
  }

  public override denervate(): void {
    this.stop();
    super.denervate();
  }

  public start(): void {
    if (this.listening) return;
    try {
      const api = extensionApi();
      api.tabs.onUpdated.addListener(this.onTabUpdated);
      api.tabs.onRemoved.addListener(this.onTabRemoved);
      this.listening = true;
    } catch {
      // Chrome extension runtime not available (e.g. tests)
    }
  }

  public stop(): void {
    if (!this.listening) return;
    try {
      const api = extensionApi();
      api.tabs.onUpdated.removeListener(this.onTabUpdated);
      api.tabs.onRemoved.removeListener(this.onTabRemoved);
      this.listening = false;
    } catch {
      // Ignore
    }
  }

  private readonly onTabUpdated = (
    tabId: number,
    changeInfo: chrome.tabs.OnUpdatedInfo,
    tab: chrome.tabs.Tab,
  ): void => {
    if (this.managedTabId !== undefined && tabId !== this.managedTabId) {
      return;
    }
    if (changeInfo.status === 'complete' || changeInfo.url) {
      this.pulse(SignalType.UPDATED, {
        tabId,
        url: tab.url || '',
        title: tab.title || '',
        status: tab.status === 'complete' ? 'complete' : 'loading',
        active: tab.active,
        windowId: tab.windowId,
      });
    }
  };

  private readonly onTabRemoved = (tabId: number): void => {
    if (this.managedTabId === tabId) {
      this.managedTabId = undefined;
    }
    this.pulse(SignalType.CLOSED, { tabId });
  };

  private async resolveTargetTabId(requestedTabId?: number): Promise<number> {
    if (requestedTabId !== undefined) {
      return requestedTabId;
    }
    if (this.managedTabId !== undefined) {
      return this.managedTabId;
    }
    const api = extensionApi();
    const [activeTab] = await api.tabs.query({ active: true, currentWindow: true });
    if (activeTab && activeTab.id !== undefined) {
      return activeTab.id;
    }
    throw new Error('No active or managed tab available');
  }

  private handleOpen(signal: Signal): void {
    const parsed = openTabSchema.safeParse(this.extractPayload(signal.value));
    if (!parsed.success) {
      this.fail('tabs.open', parsed.error);
      return;
    }
    void (async () => {
      try {
        const api = extensionApi();
        const tab = await api.tabs.create({
          url: parsed.data.url || 'about:blank',
          active: parsed.data.active ?? true,
        });
        if (tab.id !== undefined) {
          this.managedTabId = tab.id;
        }
        if (tab.windowId !== undefined) {
          try {
            await api.windows.update(tab.windowId, { focused: true });
          } catch {}
        }
        this.pulse(SignalType.OPENED, {
          tabId: tab.id ?? -1,
          url: tab.url || parsed.data.url || '',
          title: tab.title || '',
          status: tab.status === 'complete' ? 'complete' : 'loading',
          active: tab.active,
          windowId: tab.windowId,
        });
      } catch (err) {
        this.fail('tabs.open', err);
      }
    })();
  }

  private handleFocus(signal: Signal): void {
    const parsed = focusTabSchema.safeParse(this.extractPayload(signal.value));
    if (!parsed.success) {
      this.fail('tabs.focus', parsed.error);
      return;
    }
    void (async () => {
      try {
        const api = extensionApi();
        let targetTabId = parsed.data.tabId;
        let targetWindowId = parsed.data.windowId;

        if (targetTabId === undefined && (parsed.data.query || parsed.data.url)) {
          const q = (parsed.data.query || parsed.data.url || '').toLowerCase();
          const allTabs = await api.tabs.query({});
          const matched = allTabs.find(
            (t) => (t.url && t.url.toLowerCase().includes(q)) || (t.title && t.title.toLowerCase().includes(q))
          );
          if (matched && matched.id !== undefined) {
            targetTabId = matched.id;
            targetWindowId = matched.windowId;
          }
        }

        if (targetTabId === undefined && targetWindowId === undefined) {
          targetTabId = await this.resolveTargetTabId();
        }

        if (targetTabId !== undefined) {
          const tab = await api.tabs.update(targetTabId, { active: true });
          if (tab?.windowId !== undefined && targetWindowId === undefined) {
            targetWindowId = tab.windowId;
          }
          this.managedTabId = targetTabId;
        }

        if (targetWindowId !== undefined) {
          await api.windows.update(targetWindowId, { focused: true });
        }

        this.pulse(SignalType.FOCUSED, {
          tabId: targetTabId,
          windowId: targetWindowId,
          focused: true,
        });
      } catch (err) {
        this.fail('tabs.focus', err);
      }
    })();
  }

  private handleOpenWindow(signal: Signal): void {
    const parsed = openWindowSchema.safeParse(this.extractPayload(signal.value));
    if (!parsed.success) {
      this.fail('tabs.open-window', parsed.error);
      return;
    }
    void (async () => {
      try {
        const api = extensionApi();
        const createData: chrome.windows.CreateData = {
          url: parsed.data.url || 'about:blank',
          focused: parsed.data.focused ?? true,
          type: parsed.data.type || 'normal',
        };
        if (parsed.data.width) createData.width = parsed.data.width;
        if (parsed.data.height) createData.height = parsed.data.height;
        if (parsed.data.top) createData.top = parsed.data.top;
        if (parsed.data.left) createData.left = parsed.data.left;

        const win = await api.windows.create(createData);
        if (!win) {
          throw new Error('chrome.windows.create returned undefined');
        }
        const winId = win.id ?? -1;
        const firstTab = win.tabs && win.tabs.length > 0 ? win.tabs[0] : undefined;
        const tabId = firstTab?.id;
        if (tabId !== undefined) {
          this.managedTabId = tabId;
        }

        this.pulse(SignalType.WINDOW_OPENED, {
          windowId: winId,
          tabId,
          url: parsed.data.url || firstTab?.url || '',
          focused: win.focused ?? true,
          type: win.type,
        });
      } catch (err) {
        this.fail('tabs.open-window', err);
      }
    })();
  }

  private handleQuery(signal: Signal): void {
    const parsed = queryTabSchema.safeParse(this.extractPayload(signal.value));
    const queryInfo: chrome.tabs.QueryInfo = {};
    if (parsed.success && parsed.data) {
      if (parsed.data.currentWindow !== undefined) queryInfo.currentWindow = parsed.data.currentWindow;
      if (parsed.data.active !== undefined) queryInfo.active = parsed.data.active;
    }
    void (async () => {
      try {
        const api = extensionApi();
        const tabs = await api.tabs.query(queryInfo);
        const mappedTabs: TabInfo[] = tabs.map((t) => ({
          tabId: t.id ?? -1,
          url: t.url || '',
          title: t.title || '',
          status: t.status === 'complete' ? 'complete' : 'loading',
          active: t.active,
          windowId: t.windowId,
        }));
        this.updateDisposition({
          openTabs: mappedTabs,
        });
        this.pulse(SignalType.QUERIED, mappedTabs);
      } catch (err) {
        this.fail('tabs.query', err);
      }
    })();
  }

  private handleQueryWindows(signal: Signal): void {
    const parsed = queryWindowsSchema.safeParse(this.extractPayload(signal.value));
    const populate = parsed.success && parsed.data ? parsed.data.populate : true;

    void (async () => {
      try {
        const api = extensionApi();
        const windows = await api.windows.getAll({ populate });
        const mappedWindows: BrowserWindowDetail[] = windows.map((w) => ({
          windowId: w.id ?? -1,
          focused: Boolean(w.focused),
          state: w.state,
          type: w.type,
          tabs: (w.tabs ?? []).map((t) => ({
            tabId: t.id ?? -1,
            url: t.url || '',
            title: t.title || '',
            status: t.status === 'complete' ? 'complete' : 'loading',
            active: t.active,
            windowId: t.windowId ?? w.id,
          })),
        }));
        this.updateDisposition({
          windows: mappedWindows,
        });
        this.pulse(SignalType.WINDOWS_QUERIED, { windows: mappedWindows });
      } catch (err) {
        this.fail('tabs.query-windows', err);
      }
    })();
  }

  private handleNavigate(signal: Signal): void {
    const parsed = navigateTabSchema.safeParse(this.extractPayload(signal.value));
    if (!parsed.success) {
      this.fail('tabs.navigate', parsed.error);
      return;
    }
    void (async () => {
      try {
        const api = extensionApi();
        const tabId = await this.resolveTargetTabId(parsed.data.tabId);
        const updated = await api.tabs.update(tabId, { url: parsed.data.url, active: true });
        this.managedTabId = tabId;
        if (updated?.windowId !== undefined) {
          try {
            await api.windows.update(updated.windowId, { focused: true });
          } catch {}
        }
        this.pulse(SignalType.NAVIGATED, {
          tabId,
          url: updated?.url || parsed.data.url,
          title: updated?.title || '',
          status: updated?.status === 'complete' ? 'complete' : 'loading',
          active: updated?.active,
          windowId: updated?.windowId,
        });
      } catch (err) {
        this.fail('tabs.navigate', err);
      }
    })();
  }

  private handleGetCurrent(signal: Signal): void {
    const parsed = getCurrentTabSchema.safeParse(this.extractPayload(signal.value));
    void (async () => {
      try {
        const api = extensionApi();
        const tabId = await this.resolveTargetTabId(parsed.success ? parsed.data.tabId : undefined);
        const tab = await api.tabs.get(tabId);
        this.pulse(SignalType.CURRENT, {
          tabId,
          url: tab.url || '',
          title: tab.title || '',
          status: tab.status === 'complete' ? 'complete' : 'loading',
          active: tab.active,
          windowId: tab.windowId,
        });
      } catch (err) {
        this.fail('tabs.get-current', err);
      }
    })();
  }

  private handleGoBack(signal: Signal): void {
    const parsed = goBackTabSchema.safeParse(this.extractPayload(signal.value));
    void (async () => {
      try {
        const api = extensionApi();
        const tabId = await this.resolveTargetTabId(parsed.success ? parsed.data.tabId : undefined);
        await api.tabs.goBack(tabId);
        const tab = await api.tabs.get(tabId);
        this.pulse(SignalType.NAVIGATED, {
          tabId,
          url: tab.url || '',
          title: tab.title || '',
          status: tab.status === 'complete' ? 'complete' : 'loading',
          active: tab.active,
          windowId: tab.windowId,
        });
      } catch (err) {
        this.fail('tabs.go-back', err);
      }
    })();
  }

  private handleGoForward(signal: Signal): void {
    const parsed = goForwardTabSchema.safeParse(this.extractPayload(signal.value));
    void (async () => {
      try {
        const api = extensionApi();
        const tabId = await this.resolveTargetTabId(parsed.success ? parsed.data.tabId : undefined);
        await api.tabs.goForward(tabId);
        const tab = await api.tabs.get(tabId);
        this.pulse(SignalType.NAVIGATED, {
          tabId,
          url: tab.url || '',
          title: tab.title || '',
          status: tab.status === 'complete' ? 'complete' : 'loading',
          active: tab.active,
          windowId: tab.windowId,
        });
      } catch (err) {
        this.fail('tabs.go-forward', err);
      }
    })();
  }

  private handleReload(signal: Signal): void {
    const parsed = reloadTabSchema.safeParse(this.extractPayload(signal.value));
    void (async () => {
      try {
        const api = extensionApi();
        const tabId = await this.resolveTargetTabId(parsed.success ? parsed.data.tabId : undefined);
        await api.tabs.reload(tabId, { bypassCache: parsed.success ? parsed.data.bypassCache : false });
        const tab = await api.tabs.get(tabId);
        this.pulse(SignalType.NAVIGATED, {
          tabId,
          url: tab.url || '',
          title: tab.title || '',
          status: tab.status === 'complete' ? 'complete' : 'loading',
          active: tab.active,
          windowId: tab.windowId,
        });
      } catch (err) {
        this.fail('tabs.reload', err);
      }
    })();
  }

  private handleClose(signal: Signal): void {
    const parsed = closeTabSchema.safeParse(this.extractPayload(signal.value));
    void (async () => {
      try {
        const api = extensionApi();
        const tabId = await this.resolveTargetTabId(parsed.success ? parsed.data.tabId : undefined);
        await api.tabs.remove(tabId);
        this.pulse(SignalType.CLOSED, { tabId });
      } catch (err) {
        this.fail('tabs.close', err);
      }
    })();
  }

  private handleCapture(signal: Signal): void {
    const parsed = captureTabSchema.safeParse(this.extractPayload(signal.value));
    void (async () => {
      try {
        const api = extensionApi();
        const tabId = await this.resolveTargetTabId(parsed.success ? parsed.data.tabId : undefined);
        const tab = await api.tabs.get(tabId);
        const format = parsed.success ? parsed.data.format : 'jpeg';
        const quality = parsed.success ? parsed.data.quality : 80;

        const dataUrl = await api.tabs.captureVisibleTab(tab.windowId, {
          format,
          quality,
        });

        this.pulse(SignalType.CAPTURED, {
          tabId,
          dataUrl,
          format,
        });
      } catch (err) {
        this.fail('tabs.capture', err);
      }
    })();
  }

  private handleExtractDom(signal: Signal): void {
    const parsed = extractDomSchema.safeParse(this.extractPayload(signal.value));
    const maxLength = parsed.success ? parsed.data.maxLength : DEFAULT_DOM_EXTRACT_MAX_LENGTH;

    void (async () => {
      try {
        const api = extensionApi();
        const tabId = await this.resolveTargetTabId(parsed.success ? parsed.data.tabId : undefined);
        const tab = await api.tabs.get(tabId);

        if (!api.scripting) {
          throw new Error('chrome.scripting API is not available');
        }

        const results = await api.scripting.executeScript({
          target: { tabId },
          func: (maxLen: number) => {
            const title = document.title || '';
            const headings: string[] = [];
            document.querySelectorAll('h1, h2, h3').forEach((el) => {
              const text = (el.textContent || '').trim();
              if (text && headings.length < 25) headings.push(text);
            });

            const links: Array<{ text: string; href: string }> = [];
            document.querySelectorAll('a[href]').forEach((el) => {
              const a = el as HTMLAnchorElement;
              const text = (a.textContent || '').trim();
              const href = a.href;
              if (text && href && !href.startsWith('javascript:') && links.length < 35) {
                links.push({ text: text.slice(0, 100), href });
              }
            });

            const clone = document.body ? (document.body.cloneNode(true) as HTMLElement) : null;
            let cleanText = '';
            if (clone) {
              clone.querySelectorAll('script, style, svg, noscript, nav, footer').forEach((el) => el.remove());
              const raw = clone.innerText || clone.textContent || '';
              cleanText = raw.replace(/\s+/g, ' ').trim().slice(0, maxLen);
            }

            return { title, headings, links, text: cleanText };
          },
          args: [maxLength],
        });

        const extraction = results?.[0]?.result || {
          title: tab.title || '',
          headings: [],
          links: [],
          text: '',
        };

        this.pulse(SignalType.DOM_EXTRACTED, {
          tabId,
          url: tab.url || '',
          title: extraction.title || tab.title || '',
          text: extraction.text,
          links: extraction.links,
          headings: extraction.headings,
        });
      } catch (err) {
        this.fail('tabs.extract-dom', err);
      }
    })();
  }

  private handleScroll(signal: Signal): void {
    const parsed = scrollTabSchema.safeParse(this.extractPayload(signal.value));
    void (async () => {
      try {
        const api = extensionApi();
        const tabId = await this.resolveTargetTabId(parsed.success ? parsed.data.tabId : undefined);
        const tab = await api.tabs.get(tabId);
        const direction = parsed.success ? parsed.data.direction : 'down';
        const amount = parsed.success ? parsed.data.amount : 500;

        if (api.scripting) {
          await api.scripting.executeScript({
            target: { tabId },
            func: (dir: string, amt: number) => {
              const delta = dir === 'up' ? -Math.abs(amt) : Math.abs(amt);
              window.scrollBy({ top: delta, behavior: 'smooth' });
            },
            args: [direction, amount],
          });
        }

        this.pulse(SignalType.SCROLLED, {
          tabId,
          url: tab.url || '',
          title: tab.title || '',
          status: tab.status === 'complete' ? 'complete' : 'loading',
          active: tab.active,
          windowId: tab.windowId,
        });
      } catch (err) {
        this.fail('tabs.scroll', err);
      }
    })();
  }

  private fail(operation: string, error: unknown): void {
    this.pulse(SignalType.ERROR, {
      operation,
      message: error instanceof Error ? error.message : String(error),
    });
  }
}

export { SignalType, DataType } from '../types.mjs';
