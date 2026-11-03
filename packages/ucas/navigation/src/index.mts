import { Tabs } from '@nhiko/capability-tabs';
import {
  closePayloadSchema,
  errorPayloadSchema as tabsErrorPayloadSchema,
  historyStepPayloadSchema,
  navigatedPayloadSchema as tabsNavigatedPayloadSchema,
  openPayloadSchema,
  reloadPayloadSchema,
  searchPayloadSchema,
} from '@nhiko/capability-tabs/schema';
import {
  DataType as TabsDataType,
  SignalType as TabsSignalType,
  type ErrorPayload as TabsErrorPayload,
  type NavigatedPayload as TabsNavigatedPayload,
} from '@nhiko/capability-tabs/types';
import {
  Uca,
  type CapabilityConstructor,
  type Cooky,
  type Disposition,
  type Signal,
} from '@extensio/uca/core';
import {
  __ID__,
  DEFAULT_AIM_DESCRIPTION,
  DEFAULT_CONTEXT,
  DEFAULT_PURPOSE,
  KNOWN_SITE_URLS,
  TABS_CAPABILITY_ID,
} from './constants.mts';
import {
  closeTabPayloadSchema,
  errorPayloadSchema,
  executeCommandPayloadSchema,
  historyNavigationPayloadSchema,
  navigatedResultPayloadSchema,
  openUrlPayloadSchema,
  reloadTabPayloadSchema,
  searchGooglePayloadSchema,
} from './schema.mts';
import {
  DataType,
  SignalType,
  type Body,
  type CloseTabPayload,
  type ExecuteCommandPayload,
  type HistoryNavigationPayload,
  type OpenUrlPayload,
  type ReloadTabPayload,
  type SearchGooglePayload,
} from './types.mts';

export class NavigationUca extends Uca<Body> {
  public static readonly __ID__: string = __ID__;
  public static override purpose: string = DEFAULT_PURPOSE;

  public static override disposition: Disposition<Body> = {
    aim: {
      description: DEFAULT_AIM_DESCRIPTION,
      body: {
        context: DEFAULT_CONTEXT,
      },
    },
    reactTo: NavigationUca.resolveReactTo(),
    inputs: [
      {
        signal: SignalType.OPEN_URL,
        type: DataType.OPEN_URL_PAYLOAD,
        schema: openUrlPayloadSchema,
        description: 'Abrir un portal inmobiliario, sitio web o URL directamente en el navegador',
        handler: NavigationUca.prototype.handleOpenUrl,
      },
      {
        signal: SignalType.SEARCH_GOOGLE,
        type: DataType.SEARCH_GOOGLE_PAYLOAD,
        schema: searchGooglePayloadSchema,
        description: 'Realizar una búsqueda directamente en Google',
        handler: NavigationUca.prototype.handleSearchGoogle,
      },
      {
        signal: SignalType.RELOAD,
        type: DataType.RELOAD_PAYLOAD,
        schema: reloadTabPayloadSchema,
        description: 'Recargar la pestaña web activa',
        handler: NavigationUca.prototype.handleReload,
      },
      {
        signal: SignalType.GO_BACK,
        type: DataType.HISTORY_NAVIGATION_PAYLOAD,
        schema: historyNavigationPayloadSchema,
        description: 'Retroceder a la página anterior en el historial de la pestaña activa',
        handler: NavigationUca.prototype.handleGoBack,
      },
      {
        signal: SignalType.GO_FORWARD,
        type: DataType.HISTORY_NAVIGATION_PAYLOAD,
        schema: historyNavigationPayloadSchema,
        description: 'Avanzar a la página siguiente en el historial de la pestaña activa',
        handler: NavigationUca.prototype.handleGoForward,
      },
      {
        signal: SignalType.CLOSE_TAB,
        type: DataType.CLOSE_TAB_PAYLOAD,
        schema: closeTabPayloadSchema,
        description: 'Cerrar la pestaña web activa',
        handler: NavigationUca.prototype.handleCloseTab,
      },
      {
        signal: SignalType.EXECUTE,
        type: DataType.EXECUTE_PAYLOAD,
        schema: executeCommandPayloadSchema,
        description: 'Interpretar y ejecutar un comando de navegación en lenguaje natural a partir del transcript',
        handler: NavigationUca.prototype.handleExecute,
      },
      {
        signal: TabsSignalType.NAVIGATED,
        type: TabsDataType.NAVIGATED_PAYLOAD,
        schema: tabsNavigatedPayloadSchema,
        description: 'Recibir confirmación de navegación desde la capacidad Tabs',
        handler: NavigationUca.prototype.handleTabsNavigated,
      },
      {
        signal: TabsSignalType.ERROR,
        type: TabsDataType.ERROR_PAYLOAD,
        schema: tabsErrorPayloadSchema,
        description: 'Propagar errores de la capacidad Tabs hacia el Guardián',
        handler: NavigationUca.prototype.handleTabsError,
      },
    ],
    outputs: [
      {
        signal: TabsSignalType.OPEN,
        type: TabsDataType.OPEN_PAYLOAD,
        schema: openPayloadSchema,
        description: 'Solicitar apertura o navegación hacia una URL en el navegador',
      },
      {
        signal: TabsSignalType.SEARCH,
        type: TabsDataType.SEARCH_PAYLOAD,
        schema: searchPayloadSchema,
        description: 'Solicitar una búsqueda en Google en el navegador',
      },
      {
        signal: TabsSignalType.RELOAD,
        type: TabsDataType.RELOAD_PAYLOAD,
        schema: reloadPayloadSchema,
        description: 'Solicitar la recarga de la pestaña web activa',
      },
      {
        signal: TabsSignalType.GO_BACK,
        type: TabsDataType.HISTORY_STEP_PAYLOAD,
        schema: historyStepPayloadSchema,
        description: 'Solicitar retroceder en el historial de la pestaña web activa',
      },
      {
        signal: TabsSignalType.GO_FORWARD,
        type: TabsDataType.HISTORY_STEP_PAYLOAD,
        schema: historyStepPayloadSchema,
        description: 'Solicitar avanzar en el historial de la pestaña web activa',
      },
      {
        signal: TabsSignalType.CLOSE,
        type: TabsDataType.CLOSE_PAYLOAD,
        schema: closePayloadSchema,
        description: 'Solicitar cerrar la pestaña web activa',
      },
      {
        signal: SignalType.NAVIGATED,
        type: DataType.NAVIGATED_PAYLOAD,
        schema: navigatedResultPayloadSchema,
        description: 'Emitir confirmación de que la navegación solicitada se ha completado',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR_PAYLOAD,
        schema: errorPayloadSchema,
        description: 'Emitir error de navegación hacia la aplicación y el Guardián',
      },
    ],
  };

  private static resolveReactTo(): string[] {
    const tabsReactTo = NavigationUca.reactToTabs();
    if (tabsReactTo.length === 0) {
      return [];
    }
    return [
      SignalType.OPEN_URL,
      SignalType.SEARCH_GOOGLE,
      SignalType.RELOAD,
      SignalType.GO_BACK,
      SignalType.GO_FORWARD,
      SignalType.CLOSE_TAB,
      SignalType.EXECUTE,
      ...tabsReactTo,
    ];
  }

  private static reactToTabs(): string[] {
    const {
      reactTo = [],
    } = Tabs.disposition;
    if (reactTo.length === 0) {
      return [];
    }
    return [
      ...reactTo,
      TabsSignalType.NAVIGATED,
      TabsSignalType.ERROR,
    ];
  }

  public constructor(id: string = __ID__) {
    super(id);
  }

  protected override catalog(): Cooky {
    return [
      this.catalogTabs(),
    ];
  }

  private catalogTabs(): Cooky[number] {
    const disposition = this.createDisposition(
      Tabs.disposition,
      Tabs.AIM,
      TABS_CAPABILITY_ID,
    );
    return [
      Tabs as unknown as CapabilityConstructor,
      disposition,
    ];
  }

  private static normalizeTargetUrl(rawTarget: string): string | undefined {
    const cleaned = rawTarget
      .trim()
      .replace(/[.,;!?]+$/g, '')
      .trim();
    if (!cleaned) {
      return undefined;
    }
    const lower = cleaned.toLowerCase();
    if (KNOWN_SITE_URLS[lower]) {
      return KNOWN_SITE_URLS[lower];
    }
    for (const [siteKey, siteUrl] of Object.entries(KNOWN_SITE_URLS)) {
      if (
        lower === `la página de ${siteKey}` ||
        lower === `el portal ${siteKey}` ||
        lower === `web de ${siteKey}`
      ) {
        return siteUrl;
      }
    }
    if (/^https?:\/\//i.test(cleaned)) {
      return cleaned;
    }
    if (/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/.*)?$/i.test(cleaned)) {
      return `https://${cleaned}`;
    }
    return undefined;
  }

  private handleOpenUrl(signal: Signal): void {
    const {
      value,
    } = signal;
    const rawPayload = this.extractPayload<OpenUrlPayload>(value);
    const parsed = openUrlPayloadSchema.safeParse(rawPayload);
    if (!parsed.success) {
      this.emitValidationError('Invalid open_url payload', parsed.error.issues);
      return;
    }
    const { targetUrl, newTab = false } = parsed.data;
    const normalizedUrl = NavigationUca.normalizeTargetUrl(targetUrl);
    if (normalizedUrl) {
      this.pulse(TabsSignalType.OPEN, {
        url: normalizedUrl,
        newTab,
      });
      return;
    }
    this.pulse(TabsSignalType.SEARCH, {
      query: targetUrl,
      newTab,
    });
  }

  private handleSearchGoogle(signal: Signal): void {
    const {
      value,
    } = signal;
    const rawPayload = this.extractPayload<SearchGooglePayload>(value);
    const parsed = searchGooglePayloadSchema.safeParse(rawPayload);
    if (!parsed.success) {
      this.emitValidationError('Invalid search_google payload', parsed.error.issues);
      return;
    }
    this.pulse(TabsSignalType.SEARCH, {
      query: parsed.data.searchQuery,
      newTab: parsed.data.newTab ?? false,
    });
  }

  private handleReload(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<ReloadTabPayload>(value);
    this.pulse(TabsSignalType.RELOAD, {
      tabId: payload?.tabId,
      bypassCache: payload?.bypassCache,
    });
  }

  private handleGoBack(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<HistoryNavigationPayload>(value);
    this.pulse(TabsSignalType.GO_BACK, {
      tabId: payload?.tabId,
    });
  }

  private handleGoForward(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<HistoryNavigationPayload>(value);
    this.pulse(TabsSignalType.GO_FORWARD, {
      tabId: payload?.tabId,
    });
  }

  private handleCloseTab(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<CloseTabPayload>(value);
    this.pulse(TabsSignalType.CLOSE, {
      tabId: payload?.tabId,
    });
  }

  private handleExecute(signal: Signal): void {
    const {
      value,
    } = signal;
    const rawPayload = this.extractPayload<ExecuteCommandPayload>(value);
    const parsed = executeCommandPayloadSchema.safeParse(rawPayload);
    if (!parsed.success) {
      this.emitValidationError('Invalid execute payload', parsed.error.issues);
      return;
    }

    const payload = parsed.data;
    const transcript = payload.transcript.trim();
    console.info(`[Nhiko:NavigationUca] Interpretando comando natural de navegación: "${transcript}"`);

    if (/^(recarga|recargar|actualiza|actualizar|refresca|refrescar)(\s+la\s+p[aá]gina|\s+la\s+web)?$/i.test(transcript)) {
      this.pulse(TabsSignalType.RELOAD, {});
      return;
    }
    if (/^(atr[aá]s|volver\s+atr[aá]s|ve\s+atr[aá]s|p[aá]gina\s+anterior)$/i.test(transcript)) {
      this.pulse(TabsSignalType.GO_BACK, {});
      return;
    }
    if (/^(adelante|ir\s+adelante|ve\s+adelante|avanza|p[aá]gina\s+siguiente)$/i.test(transcript)) {
      this.pulse(TabsSignalType.GO_FORWARD, {});
      return;
    }
    if (/^(cierra|cerrar)\s+(la\s+|esta\s+)?(pesta[ñn]a|p[aá]gina|ventana)$/i.test(transcript)) {
      this.pulse(TabsSignalType.CLOSE, {});
      return;
    }

    const searchMatch = transcript.match(
      /^(?:busca(?:r)?\s+en\s+google|buscar?\s+en\s+internet|busca(?:r)?|b[uú]scame)\s+(.+)$/i,
    );
    if (searchMatch?.[1]) {
      const cleanedQuery = searchMatch[1]
        .replace(/\s+en\s+google$/i, '')
        .trim();
      if (cleanedQuery) {
        this.pulse(TabsSignalType.SEARCH, {
          query: cleanedQuery,
          newTab: payload.newTab ?? false,
        });
        return;
      }
    }

    const openMatch = transcript.match(
      /^(?:abre|abrir|ir\s+a|ve\s+a|entra\s+en|navega\s+a)\s+(?:la\s+p[aá]gina\s+(?:de\s+)?|la\s+web\s+(?:de\s+)?|el\s+portal\s+(?:de\s+)?)?(.+)$/i,
    );
    if (openMatch?.[1]) {
      const targetCandidate = openMatch[1].trim();
      const normalizedUrl = NavigationUca.normalizeTargetUrl(targetCandidate);
      if (normalizedUrl) {
        this.pulse(TabsSignalType.OPEN, {
          url: normalizedUrl,
          newTab: payload.newTab ?? false,
        });
        return;
      }
      this.pulse(TabsSignalType.SEARCH, {
        query: targetCandidate,
        newTab: payload.newTab ?? false,
      });
    }
  }

  private handleTabsNavigated(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<TabsNavigatedPayload>(value);
    if (!payload) {
      return;
    }
    console.info(
      `[Nhiko:NavigationUca] Navegación completada (operation="${payload.operation}", url="${payload.url ?? ''}", query="${payload.query ?? ''}")`,
    );
    this.pulse(SignalType.NAVIGATED, payload);
  }

  private handleTabsError(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<TabsErrorPayload>(value);
    this.pulse(SignalType.ERROR, {
      source: TABS_CAPABILITY_ID,
      error: payload?.error ?? 'Unknown error in Tabs capability',
      context: payload?.context,
    });
  }

  private emitValidationError(error: string, issues: unknown): void {
    this.pulse(SignalType.ERROR, {
      source: __ID__,
      error,
      context: { issues },
    });
  }
}
