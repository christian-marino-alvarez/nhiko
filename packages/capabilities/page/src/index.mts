import {
  AreaName,
  onChanged,
  Page as ExtensioPage,
  property,
  type Change,
} from '@extensio/core';
import { Capability, type Disposition, type Signal } from '@extensio/uca/core';
import {
  __ID__,
  AIM,
  DEFAULT_NAMESPACE,
  DEFAULT_STATUS,
  ROOT_ELEMENT_ID,
} from './constants.mts';
import { bodySchema, renderPayloadSchema } from './schema.mts';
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
    ],
  };

  private runner?: PageRunner;

  private static isExtensionPage(): boolean {
    if (typeof document === 'undefined') {
      return false;
    }
    if (!globalThis.location?.protocol?.endsWith('-extension:')) {
      return false;
    }
    return !globalThis.location?.pathname?.endsWith('/engine/offscreen.html');
  }

  private static resolveReactTo(): string[] {
    if (!Page.isExtensionPage()) {
      return [];
    }
    return [
      SignalType.RENDER,
      SignalType.SYNC,
      SignalType.NAVIGATE,
    ];
  }

  public constructor(id: string = __ID__) {
    super(id);
  }

  protected override onInnervated(): void {
    if (!Page.isExtensionPage()) {
      return;
    }
    const {
      namespace = DEFAULT_NAMESPACE,
      rootElementId = ROOT_ELEMENT_ID,
    } = this.body ?? {};
    this.runner ??= new PageRunner(namespace);
    this.runner.onStatusChanged = (status: string) => this.emitSynced(status);
    void this.runner.run().then(() => {
      if (this.runner?.status) {
        this.emitSynced(this.runner.status);
      }
    });
    this.ensureRootElement(rootElementId);
  }

  public override denervate(): void {
    if (this.runner) {
      this.runner.onStatusChanged = undefined;
      this.runner.stop();
    }
    super.denervate();
  }

  private handleRender(signal: Signal): void {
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

  private handleSync(signal: Signal): void {
    const {
      value,
    } = signal;
    const {
      status = DEFAULT_STATUS,
    } = this.extractPayload<RenderPayload>(value) ?? {};
    if (!this.runner) {
      return;
    }
    this.runner.status = status;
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
    if (!path || typeof globalThis.location === 'undefined') {
      return;
    }
    const targetUrl = path.startsWith('/') ? path : `/${path}`;
    this.pulse(SignalType.NAVIGATED, {
      path,
      status,
    });
    globalThis.location.assign(targetUrl);
  }

  private applyDocumentTitle(title?: string): void {
    if (title && typeof document !== 'undefined') {
      document.title = title;
    }
  }

  private ensureRootElement(rootElementId: string): HTMLElement | null {
    if (typeof document === 'undefined') {
      return null;
    }
    const existing = document.getElementById(rootElementId);
    if (existing) {
      return existing;
    }
    const root = document.createElement('div');
    root.id = rootElementId;
    document.body.appendChild(root);
    return root;
  }

  private emitSynced(status: string): void {
    this.pulse(SignalType.SYNCED, {
      status,
    });
  }
}
