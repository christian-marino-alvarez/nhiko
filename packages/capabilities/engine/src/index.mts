import {
  Engine as ExtensioEngine,
  Context as ExtensioContext,
  Reason,
  Runtime,
  Tabs,
  property,
  AreaName,
  type OnInstalledReasonType,
} from '@extensio/core';
import { Capability, type Disposition, type Signal } from '@extensio/uca/core';
import {
  __ID__,
  AIM,
  DEFAULT_NAMESPACE,
  DEFAULT_STATUS,
  ONBOARDING_PAGE_PATH,
  SETUP_PAGE_PATH,
} from './constants.mts';
import {
  installedPayloadSchema,
  updatePayloadSchema,
} from './schema.mts';
import {
  DataType,
  SignalType,
  type Body,
  type UpdatePayload,
} from './types.mts';

class EngineRunner extends ExtensioEngine {
  @property({ storage: AreaName.Session })
  accessor disposition: Record<string, unknown> | null = null;

  @property({ storage: AreaName.Session })
  accessor status: string = DEFAULT_STATUS;

  @property({ storage: AreaName.Session })
  accessor installedReason: string = '';

  public onRuntimeInstalled?: (reason: OnInstalledReasonType) => void;

  public constructor(namespace: string) {
    super(namespace);
  }

  public override async start(): Promise<void> {
    await this.createContext('./context.mts', {
      reasons: [
        Reason.Workers,
        Reason.AudioPlayback,
        Reason.UserMedia,
        Reason.WebRTC,
      ],
      justification:
        'Ejecutar el contexto Offscreen del ámbito Engine para la aplicación NhikoUca',
    });
  }

  public override onInstalled(details: { reason: OnInstalledReasonType }): void {
    this.installedReason = details.reason;
    this.onRuntimeInstalled?.(details.reason);
  }
}

class EngineContextRunner extends ExtensioContext {
  @property({ storage: AreaName.Session })
  accessor disposition: Record<string, unknown> | null = null;

  @property({ storage: AreaName.Session })
  accessor status: string = DEFAULT_STATUS;

  public constructor(namespace: string) {
    super(namespace);
  }
}

export class Engine extends Capability<Body> {
  public static readonly __ID__: string = __ID__;
  public static readonly AIM: string = AIM;

  public static override disposition: Disposition<Body> = {
    aim: {
      description: Engine.AIM,
      body: {
        namespace: DEFAULT_NAMESPACE,
        status: DEFAULT_STATUS,
      },
    },
    reactTo: Engine.resolveReactTo(),
    inputs: [
      {
        signal: SignalType.INSTALL,
        type: DataType.UPDATE_PAYLOAD,
        schema: updatePayloadSchema,
        description:
          'Persistir la disposición tras la instalación inicial de la extensión y abrir la página de Setup',
        handler: Engine.prototype.handleInstall,
      },
      {
        signal: SignalType.UPGRADE,
        type: DataType.UPDATE_PAYLOAD,
        schema: updatePayloadSchema,
        description:
          'Persistir la disposición tras la actualización de la extensión y abrir la página de Setup',
        handler: Engine.prototype.handleUpgrade,
      },
      {
        signal: SignalType.UPDATE,
        type: DataType.UPDATE_PAYLOAD,
        schema: updatePayloadSchema,
        description:
          'Persistir la disposición y el estado en Session Storage del Engine',
        handler: Engine.prototype.handleUpdate,
      },
    ],
    outputs: [
      {
        signal: SignalType.INSTALLED,
        type: DataType.INSTALLED_PAYLOAD,
        schema: installedPayloadSchema,
        description:
          'Señal emitida cuando la extensión se instala o actualiza en el navegador (Runtime.onInstalled)',
      },
      {
        signal: SignalType.UPDATED,
        type: DataType.UPDATE_PAYLOAD,
        schema: updatePayloadSchema,
        description:
          'Confirmación de que la disposición y el estado se han guardado en Session Storage',
      },
    ],
  };

  private runner?: EngineRunner | EngineContextRunner;

  private static isServiceWorker(): boolean {
    return typeof document === 'undefined';
  }

  private static isOffscreenContext(): boolean {
    return (
      typeof document !== 'undefined' &&
      Boolean(globalThis.location?.pathname?.endsWith('/engine/offscreen.html'))
    );
  }

  private static resolveReactTo(): string[] {
    const isActiveContext =
      Engine.isServiceWorker() || Engine.isOffscreenContext();
    return isActiveContext
      ? [
          SignalType.INSTALL,
          SignalType.UPGRADE,
          SignalType.UPDATE,
        ]
      : [];
  }

  public constructor(id: string = __ID__) {
    super(id);
  }

  protected override onInnervated(): void {
    const {
      namespace = DEFAULT_NAMESPACE,
    } = this.body ?? {};
    if (Engine.isServiceWorker()) {
      this.startServiceWorkerRunner(namespace);
    } else if (Engine.isOffscreenContext()) {
      this.startOffscreenRunner(namespace);
    }
  }

  public override denervate(): void {
    if (this.runner) {
      if (this.runner instanceof EngineRunner) {
        this.runner.onRuntimeInstalled = undefined;
      }
      this.runner.stop();
    }
    super.denervate();
  }

  private startServiceWorkerRunner(namespace: string): void {
    const swRunner = new EngineRunner(namespace);
    swRunner.onRuntimeInstalled = (reason: OnInstalledReasonType) =>
      this.emitInstalled(reason);
    this.runner = swRunner;
    void swRunner.run();
  }

  private startOffscreenRunner(namespace: string): void {
    const ctxRunner = new EngineContextRunner(namespace);
    this.runner = ctxRunner;
    void ctxRunner.run();
  }

  private handleInstall(signal: Signal): void {
    const {
      value,
    } = signal;
    const {
      disposition,
      path = SETUP_PAGE_PATH,
      status,
    } = this.extractPayload<UpdatePayload>(value) ?? {};
    if (this.runner) {
      this.applyRunnerState(disposition, status);
    }
    this.pulse(SignalType.UPDATED, {
      disposition,
      path,
      status,
    });
    if (Engine.isServiceWorker()) {
      void this.resolveAndOpenExtensionPage(path);
    }
  }

  private handleUpgrade(signal: Signal): void {
    const {
      value,
    } = signal;
    const {
      disposition,
      path = SETUP_PAGE_PATH,
      status,
    } = this.extractPayload<UpdatePayload>(value) ?? {};
    if (this.runner) {
      this.applyRunnerState(disposition, status);
    }
    this.pulse(SignalType.UPDATED, {
      disposition,
      path,
      status,
    });
    if (Engine.isServiceWorker()) {
      void this.resolveAndOpenExtensionPage(path);
    }
  }

  private handleUpdate(signal: Signal): void {
    const {
      value,
    } = signal;
    const {
      disposition,
      status,
    } = this.extractPayload<UpdatePayload>(value) ?? {};
    if (this.runner) {
      this.applyRunnerState(disposition, status);
      this.pulse(SignalType.UPDATED, {
        disposition,
        status,
      });
    }
  }

  private applyRunnerState(
    disposition?: Record<string, unknown>,
    status?: string,
  ): void {
    if (this.runner) {
      if (disposition) {
        this.runner.disposition = disposition;
      }
      if (status) {
        this.runner.status = status;
      }
    }
  }

  private async resolveAndOpenExtensionPage(requestedPath: string): Promise<void> {
    let targetPath = requestedPath;
    if (requestedPath === SETUP_PAGE_PATH) {
      const modelReady = await Engine.isLocalModelAlreadyDownloaded();
      if (modelReady) {
        if (this.runner) {
          this.runner.status = 'ready';
          void this.runner.waitingLoadProps().then(() => {
            if (this.runner) {
              this.runner.status = 'ready';
            }
          });
        }
        targetPath = ONBOARDING_PAGE_PATH;
      } else if (this.runner) {
        this.runner.status = 'loading';
        void this.runner.waitingLoadProps().then(() => {
          if (this.runner) {
            this.runner.status = 'loading';
          }
        });
      }
    }
    await this.openOrRedirectExtensionPage(targetPath);
  }

  private static async isLocalModelAlreadyDownloaded(): Promise<boolean> {
    let isAvailable = false;
    try {
      const lm = (
        globalThis as unknown as {
          LanguageModel?: {
            availability?: () => Promise<string>;
          };
        }
      ).LanguageModel;
      if (lm && typeof lm.availability === 'function') {
        const availability = await lm.availability();
        isAvailable = availability === 'available';
      }
    } catch {
      isAvailable = false;
    }
    return isAvailable;
  }

  private async openOrRedirectExtensionPage(path: string): Promise<void> {
    const cleanPath = path.startsWith('/') ? path.slice(1) : path;
    let targetUrl = cleanPath;
    let baseExtensionUrl = '';
    let resolvedRuntimeUrl = false;
    try {
      targetUrl = Runtime.getURL(cleanPath);
      baseExtensionUrl = Runtime.getURL('surface/pages/');
      resolvedRuntimeUrl = true;
    } catch {
      resolvedRuntimeUrl = false;
    }

    if (!resolvedRuntimeUrl) {
      if (this.runner instanceof EngineRunner) {
        await this.runner.openPage(cleanPath);
      }
    } else {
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
  }

  private emitInstalled(reason: OnInstalledReasonType): void {
    this.pulse(SignalType.INSTALLED, {
      reason,
    });
  }
}

