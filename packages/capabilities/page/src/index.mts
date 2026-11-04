import { Capability, type Disposition, type Signal } from '@extensio/uca/core';
import {
  __ID__,
  AIM,
  DEFAULT_NAMESPACE,
  DEFAULT_STATUS,
  ONBOARDING_PAGE_PATH,
  ROOT_ELEMENT_ID,
  SETUP_PAGE_PATH,
} from './constants.mts';
import {
  actionClickedPayloadSchema,
  bodySchema,
  renderPayloadSchema,
} from './schema.mts';
import {
  DataType,
  SignalType,
  type Body,
  type RenderPayload,
} from './types.mts';

interface ExtensionTab {
  id?: number;
  url?: string;
  pendingUrl?: string;
}

function resolveExtensionApi(): {
  runtime?: {
    getURL?: (path: string) => string;
  };
  action?: {
    onClicked?: {
      addListener: (listener: (tab: ExtensionTab) => void) => void;
    };
  };
  tabs?: {
    query?: (queryInfo: { url?: string }) => Promise<ExtensionTab[]>;
    update?: (
      tabId: number,
      updateProperties: { active?: boolean; url?: string },
    ) => Promise<ExtensionTab | null>;
    create?: (createProperties: {
      url: string;
      active?: boolean;
    }) => Promise<ExtensionTab | null>;
  };
} {
  const scope = globalThis as unknown as {
    chrome?: unknown;
    browser?: unknown;
  };
  return (scope.chrome ?? scope.browser ?? {}) as ReturnType<
    typeof resolveExtensionApi
  >;
}

export class Page extends Capability<Body> {
  public static readonly __ID__: string = __ID__;
  public static readonly AIM: string = AIM;

  private static actionListenerRegistered = false;
  private static activeServiceWorkerPage?: Page;

  public static override disposition: Disposition<Body> = {
    aim: {
      description: Page.AIM,
      body: {
        namespace: DEFAULT_NAMESPACE,
        rootElementId: ROOT_ELEMENT_ID,
        status: DEFAULT_STATUS,
      },
    },
    reactTo: Page.resolveReactTo(),
    inputs: [
      {
        signal: SignalType.RENDER,
        type: DataType.RENDER_PAYLOAD,
        schema: renderPayloadSchema,
        description:
          'Asegurar el contenedor raíz del documento y aplicar el título de la página en el ámbito Page',
        handler: Page.prototype.handleRender,
      },
      {
        signal: SignalType.NAVIGATE,
        type: DataType.RENDER_PAYLOAD,
        schema: renderPayloadSchema,
        description: 'Navegar a otra página de la extensión',
        handler: Page.prototype.handleNavigate,
      },
    ],
    outputs: [
      {
        signal: SignalType.RENDERED,
        type: DataType.BODY,
        schema: bodySchema,
        description:
          'Confirmación de que el contenedor raíz del documento y el ámbito Page están listos',
      },
      {
        signal: SignalType.NAVIGATED,
        type: DataType.RENDER_PAYLOAD,
        schema: renderPayloadSchema,
        description:
          'Confirmación de navegación hacia otra página de la extensión',
      },
      {
        signal: SignalType.ACTION_CLICKED,
        type: DataType.ACTION_CLICKED_PAYLOAD,
        schema: actionClickedPayloadSchema,
        description:
          'Señal emitida cuando el usuario hace clic en el icono de la extensión y Page abre o enfoca la página activa',
      },
    ],
  };

  private static isServiceWorker(): boolean {
    return typeof document === 'undefined';
  }

  private static isExtensionPage(): boolean {
    let isExtPage = false;
    if (
      typeof document !== 'undefined' &&
      Boolean(globalThis.location?.protocol?.endsWith('-extension:')) &&
      !globalThis.location?.pathname?.endsWith('/engine/offscreen.html')
    ) {
      isExtPage = true;
    }
    return isExtPage;
  }

  private static resolveReactTo(): string[] {
    const isActive = Page.isExtensionPage() || Page.isServiceWorker();
    return isActive
      ? [
          SignalType.RENDER,
          SignalType.NAVIGATE,
        ]
      : [];
  }

  public constructor(id: string = __ID__) {
    super(id);
  }

  protected override onInnervated(): void {
    const {
      rootElementId = ROOT_ELEMENT_ID,
    } = this.body ?? {};
    if (Page.isServiceWorker()) {
      Page.activeServiceWorkerPage = this;
      Page.registerServiceWorkerActionListener();
    } else if (Page.isExtensionPage()) {
      this.ensureRootElement(rootElementId);
    }
  }

  public override denervate(): void {
    if (Page.activeServiceWorkerPage === this) {
      Page.activeServiceWorkerPage = undefined;
    }
    super.denervate();
  }

  private static registerServiceWorkerActionListener(): void {
    if (!Page.actionListenerRegistered) {
      Page.actionListenerRegistered = true;
      const api = resolveExtensionApi();
      try {
        api.action?.onClicked?.addListener((tab: ExtensionTab) => {
          Page.activeServiceWorkerPage?.handleToolbarActionClicked(tab);
        });
      } catch {
        // Ignore in non-extension environments
      }
    }
  }

  private handleToolbarActionClicked(tab: ExtensionTab): void {
    const status = this.body?.status ?? DEFAULT_STATUS;
    const isSetupRequired =
      status === 'loading' || status === 'install' || status === 'update';
    const targetPath = isSetupRequired ? SETUP_PAGE_PATH : ONBOARDING_PAGE_PATH;
    this.pulse(SignalType.ACTION_CLICKED, {
      path: targetPath,
      status,
      tabId: tab.id,
      url: tab.url,
    });
    void this.openOrRedirectExtensionPage(targetPath);
  }

  private handleRender(signal: Signal): void {
    if (Page.isExtensionPage()) {
      const {
        value,
      } = signal;
      const payload = this.extractPayload<RenderPayload>(value) ?? {};
      const rootElementId =
        payload.rootElementId ?? this.body?.rootElementId ?? ROOT_ELEMENT_ID;
      this.ensureRootElement(rootElementId);
      this.applyDocumentTitle(payload.title ?? this.body?.title);
      const activeStatus = payload.status ?? this.body?.status;
      this.pulse(SignalType.RENDERED, {
        ...this.body,
        ...payload,
        rootElementId,
        ...(activeStatus && { status: activeStatus }),
      });
    }
  }

  private handleNavigate(signal: Signal): void {
    const {
      value,
    } = signal;
    const {
      path,
      status,
    } = this.extractPayload<RenderPayload>(value) ?? {};
    if (path) {
      if (Page.isServiceWorker()) {
        this.pulse(SignalType.NAVIGATED, {
          path,
          status,
        });
        void this.openOrRedirectExtensionPage(path);
      } else if (typeof globalThis.location !== 'undefined') {
        const targetUrl = path.startsWith('/') ? path : `/${path}`;
        this.pulse(SignalType.NAVIGATED, {
          path,
          status,
        });
        globalThis.location.assign(targetUrl);
      }
    }
  }

  private async openOrRedirectExtensionPage(path: string): Promise<void> {
    const api = resolveExtensionApi();
    const cleanPath = path.startsWith('/') ? path.slice(1) : path;
    let targetUrl = cleanPath;
    let baseExtensionUrl = '';
    try {
      if (api.runtime?.getURL) {
        targetUrl = api.runtime.getURL(cleanPath);
        baseExtensionUrl = api.runtime.getURL('surface/pages/');
      }
    } catch {
      targetUrl = cleanPath;
    }

    if (api.tabs?.query) {
      const existingTarget = await api.tabs.query({ url: targetUrl });
      const exactMatch = existingTarget.find((tab) => typeof tab.id === 'number');
      if (exactMatch && typeof exactMatch.id === 'number' && api.tabs.update) {
        await api.tabs.update(exactMatch.id, { active: true });
      } else {
        const allTabs = baseExtensionUrl ? await api.tabs.query({}) : [];
        const openSurfaceTab = baseExtensionUrl
          ? allTabs.find((tab) => {
              const candidate = tab.url ?? tab.pendingUrl ?? '';
              return (
                typeof tab.id === 'number' &&
                candidate.startsWith(baseExtensionUrl)
              );
            })
          : undefined;
        if (
          openSurfaceTab &&
          typeof openSurfaceTab.id === 'number' &&
          api.tabs.update
        ) {
          await api.tabs.update(openSurfaceTab.id, {
            active: true,
            url: targetUrl,
          });
        } else if (api.tabs.create) {
          await api.tabs.create({ active: true, url: targetUrl });
        }
      }
    }
  }

  private applyDocumentTitle(title?: string): void {
    if (title && typeof document !== 'undefined') {
      document.title = title;
    }
  }

  private ensureRootElement(rootElementId: string): HTMLElement | null {
    let element: HTMLElement | null = null;
    if (typeof document !== 'undefined') {
      const existing = document.getElementById(rootElementId);
      if (existing) {
        element = existing;
      } else {
        const root = document.createElement('div');
        root.id = rootElementId;
        document.body.appendChild(root);
        element = root;
      }
    }
    return element;
  }
}
