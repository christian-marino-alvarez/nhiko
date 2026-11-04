import {
  Engine as ExtensioEngine,
  Context as ExtensioContext,
  Reason,
  OnInstalledReason,
  Runtime,
  Tabs,
  property,
  onChanged,
  AreaName,
  type ActionTab,
  type Change,
  type OnInstalledReasonType,
} from '@extensio/core';
import { Capability, type Disposition, type Signal } from '@extensio/uca/core';
import {
  __ID__,
  AIM,
  DEFAULT_NAMESPACE,
  DEFAULT_STATUS,
  MAIN_PAGE_PATH,
  ONBOARDING_PAGE_PATH,
  SETUP_PAGE_PATH,
} from './constants.mts';
import {
  actionClickedPayloadSchema,
  installedPayloadSchema,
  openPagePayloadSchema,
  updatePayloadSchema,
} from './schema.mts';
import {
  DataType,
  SignalType,
  type Body,
  type OpenPagePayload,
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
  public onToolbarActionClicked?: (tab: ActionTab) => void;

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

  public override onActionClicked(tab: ActionTab): void {
    this.onToolbarActionClicked?.(tab);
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
        signal: SignalType.UPDATE,
        type: DataType.UPDATE_PAYLOAD,
        schema: updatePayloadSchema,
        description:
          'Persistir la disposición y el estado en Session Storage del Engine',
        handler: Engine.prototype.handleUpdate,
      },
      {
        signal: SignalType.OPEN_PAGE,
        type: DataType.OPEN_PAGE_PAYLOAD,
        schema: openPagePayloadSchema,
        description: 'Abrir o enfocar la Page principal de la extensión',
        handler: Engine.prototype.handleOpenPage,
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
        signal: SignalType.ACTION_CLICKED,
        type: DataType.ACTION_CLICKED_PAYLOAD,
        schema: actionClickedPayloadSchema,
        description:
          'Señal emitida cuando el usuario hace clic en el icono de la barra de herramientas',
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
    if (!Engine.isServiceWorker() && !Engine.isOffscreenContext()) {
      return [];
    }
    return [
      SignalType.UPDATE,
      SignalType.OPEN_PAGE,
    ];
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
      return;
    }
    if (Engine.isOffscreenContext()) {
      this.startOffscreenRunner(namespace);
    }
  }

  public override denervate(): void {
    if (this.runner) {
      if (this.runner instanceof EngineRunner) {
        this.runner.onRuntimeInstalled = undefined;
        this.runner.onToolbarActionClicked = undefined;
      }
      this.runner.stop();
    }
    super.denervate();
  }

  private startServiceWorkerRunner(namespace: string): void {
    const swRunner = new EngineRunner(namespace);
    swRunner.onRuntimeInstalled = (reason: OnInstalledReasonType) =>
      this.emitInstalled(reason);
    swRunner.onToolbarActionClicked = (tab: ActionTab) =>
      this.emitActionClicked(tab);
    this.runner = swRunner;
    void swRunner.run();
  }

  private startOffscreenRunner(namespace: string): void {
    const ctxRunner = new EngineContextRunner(namespace);
    this.runner = ctxRunner;
    void ctxRunner.run();
  }

  private handleUpdate(signal: Signal): void {
    const {
      value,
    } = signal;
    const {
      disposition,
      status,
    } = this.extractPayload<UpdatePayload>(value) ?? {};
    if (!this.runner) {
      return;
    }
    this.applyRunnerState(disposition, status);
    this.pulse(SignalType.UPDATED, {
      disposition,
      status,
    });
  }

  private applyRunnerState(
    disposition?: Record<string, unknown>,
    status?: string,
  ): void {
    if (!this.runner) {
      return;
    }
    if (disposition) {
      this.runner.disposition = disposition;
    }
    if (status) {
      this.runner.status = status;
    }
  }

  private handleOpenPage(signal: Signal): void {
    if (!Engine.isServiceWorker()) {
      return;
    }
    const {
      value,
    } = signal;
    const payload = this.extractPayload<OpenPagePayload>(value);
    const targetPath = payload?.path ?? MAIN_PAGE_PATH;
    void this.resolveAndOpenExtensionPage(targetPath);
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
    try {
      const lm = (
        globalThis as unknown as {
          LanguageModel?: {
            availability?: () => Promise<string>;
          };
        }
      ).LanguageModel;
      if (!lm || typeof lm.availability !== 'function') {
        return false;
      }
      const availability = await lm.availability();
      return availability === 'available';
    } catch {
      return false;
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
      if (this.runner instanceof EngineRunner) {
        await this.runner.openPage(cleanPath);
      }
      return;
    }

    const existingTarget = await Tabs.query({ url: targetUrl });
    const exactMatch = existingTarget.find((tab) => typeof tab.id === 'number');
    if (exactMatch && typeof exactMatch.id === 'number') {
      await Tabs.update(exactMatch.id, { active: true });
      return;
    }

    if (baseExtensionUrl) {
      const allTabs = await Tabs.query({});
      const openSurfaceTab = allTabs.find((tab) => {
        const candidate = tab.url ?? tab.pendingUrl ?? '';
        return (
          typeof tab.id === 'number' && candidate.startsWith(baseExtensionUrl)
        );
      });
      if (openSurfaceTab && typeof openSurfaceTab.id === 'number') {
        await Tabs.update(openSurfaceTab.id, {
          active: true,
          url: targetUrl,
        });
        return;
      }
    }

    await Tabs.openOrFocus(targetUrl);
  }

  private emitInstalled(reason: OnInstalledReasonType): void {
    this.pulse(SignalType.INSTALLED, {
      reason,
    });
  }

  private emitActionClicked(tab: ActionTab): void {
    this.pulse(SignalType.ACTION_CLICKED, {
      status: this.runner?.status,
      tabId: tab.id,
      url: tab.url,
    });
  }
}
