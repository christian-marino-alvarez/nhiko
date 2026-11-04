import {
  Action,
  AreaName,
  onChanged,
  Page as ExtensioPage,
  property,
  Runtime,
  Tabs,
  type ActionTab,
  type Change,
} from '@extensio/core';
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

class PageRunner extends ExtensioPage {
  @property({ storage: AreaName.Session })
  accessor status: string = DEFAULT_STATUS;

  public onStatusChanged?: (status: string) => void;

  public constructor(namespace: string) {
    super(namespace);
  }

  @onChanged({ property: 'status', storage: AreaName.Session })
  public handleStatusChanged(change: Change): void {
    const statusText = String(change.newValue?.value ?? DEFAULT_STATUS);
    this.onStatusChanged?.(statusText);
  }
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
          'Asegurar el contenedor raíz del documento y aplicar el título de la página en el ámbito Page de Extensio',
        handler: Page.prototype.handleRender,
      },
      {
        signal: SignalType.SYNC,
        type: DataType.RENDER_PAYLOAD,
        schema: renderPayloadSchema,
        description: 'Sincronizar el estado de la página en Session Storage',
        handler: Page.prototype.handleSync,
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
          'Confirmación de que el contenedor raíz del documento y el ámbito Page de Extensio están listos',
      },
      {
        signal: SignalType.SYNCED,
        type: DataType.RENDER_PAYLOAD,
        schema: renderPayloadSchema,
        description:
          'Notificación de cambio de estado sincronizado desde Session Storage',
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

  private runner?: PageRunner;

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
          SignalType.SYNC,
          SignalType.NAVIGATE,
        ]
      : [];
  }

  public constructor(id: string = __ID__) {
    super(id);
  }

  protected override onInnervated(): void {
    const {
      namespace = DEFAULT_NAMESPACE,
      rootElementId = ROOT_ELEMENT_ID,
    } = this.body ?? {};
    if (Page.isServiceWorker()) {
      this.runner ??= new PageRunner(namespace);
      void this.runner.run();
      Page.activeServiceWorkerPage = this;
      Page.registerServiceWorkerActionListener();
    } else if (Page.isExtensionPage()) {
      this.runner ??= new PageRunner(namespace);
      this.runner.onStatusChanged = (status: string) => this.emitSynced(status);
      void this.runner.run().then(() => {
        if (this.runner?.status) {
          this.emitSynced(this.runner.status);
        }
      });
      this.ensureRootElement(rootElementId);
    }
  }

  public override denervate(): void {
    if (this.runner) {
      this.runner.onStatusChanged = undefined;
      this.runner.stop();
    }
    if (Page.activeServiceWorkerPage === this) {
      Page.activeServiceWorkerPage = undefined;
    }
    super.denervate();
  }

  private static registerServiceWorkerActionListener(): void {
    if (!Page.actionListenerRegistered) {
      Page.actionListenerRegistered = true;
      try {
        Action.onClicked.addListener((tab: ActionTab) => {
          Page.activeServiceWorkerPage?.handleToolbarActionClicked(tab);
        });
      } catch {
        // Ignore in non-extension environments
      }
    }
  }

  private handleToolbarActionClicked(tab: ActionTab): void {
    const status = this.runner?.status ?? this.body?.status ?? DEFAULT_STATUS;
    const targetPath =
      status === 'ready' || status === 'presented'
        ? ONBOARDING_PAGE_PATH
        : SETUP_PAGE_PATH;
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
      const activeStatus =
        this.runner?.propsLoaded && this.runner.status
          ? this.runner.status
          : payload.status ?? this.body?.status;
      this.pulse(SignalType.RENDERED, {
        ...this.body,
        ...payload,
        rootElementId,
        ...(activeStatus && { status: activeStatus }),
      });
    }
  }

  private handleSync(signal: Signal): void {
    const {
      value,
    } = signal;
    const {
      status = DEFAULT_STATUS,
    } = this.extractPayload<RenderPayload>(value) ?? {};
    if (this.runner) {
      this.runner.status = status;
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
    if (status && this.runner) {
      this.runner.status = status;
    }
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
    const cleanPath = path.startsWith('/') ? path.slice(1) : path;
    let targetUrl = cleanPath;
    let baseExtensionUrl = '';
    try {
      targetUrl = Runtime.getURL(cleanPath);
      baseExtensionUrl = Runtime.getURL('surface/pages/');
    } catch {
      targetUrl = cleanPath;
    }

    const existingTarget = await Tabs.query({ url: targetUrl });
    const exactMatch = existingTarget.find((tab) => typeof tab.id === 'number');
    if (exactMatch && typeof exactMatch.id === 'number') {
      await Tabs.update(exactMatch.id, { active: true });
    } else {
      const allTabs = baseExtensionUrl ? await Tabs.query({}) : [];
      const openSurfaceTab = baseExtensionUrl
        ? allTabs.find((tab) => {
            const candidate = tab.url ?? tab.pendingUrl ?? '';
            return (
              typeof tab.id === 'number' &&
              candidate.startsWith(baseExtensionUrl)
            );
          })
        : undefined;
      if (openSurfaceTab && typeof openSurfaceTab.id === 'number') {
        await Tabs.update(openSurfaceTab.id, {
          active: true,
          url: targetUrl,
        });
      } else {
        await Tabs.openOrFocus(targetUrl);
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

  private emitSynced(status: string): void {
    this.pulse(SignalType.SYNCED, {
      status,
    });
  }
}

