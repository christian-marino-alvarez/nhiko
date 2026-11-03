import {
  Engine as ExtensioEngine,
  Context as ExtensioContext,
  Reason,
  OnInstalledReason,
  property,
  onChanged,
  AreaName,
  isStream,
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
} from './constants.mts';
import {
  actionClickedPayloadSchema,
  installedPayloadSchema,
  navigationCommandSchema,
  openPagePayloadSchema,
  pageSnapshotPayloadSchema,
  streamReadyPayloadSchema,
  updatePayloadSchema,
} from './schema.mts';
import {
  DataType,
  SignalType,
  type Body,
  type NavigationCommand,
  type OpenPagePayload,
  type PageSnapshotPayload,
  type UpdatePayload,
} from './types.mts';

class EngineRunner extends ExtensioEngine {
  @property({ storage: AreaName.Session })
  accessor disposition: Record<string, unknown> | null = null;

  @property({ storage: AreaName.Session })
  accessor status: string = DEFAULT_STATUS;

  @property({ storage: AreaName.Session })
  accessor installedReason: string = '';

  @property({ storage: AreaName.Session })
  accessor assistantState: Record<string, unknown> | null = null;

  @property({ storage: AreaName.Session })
  accessor navigationCommand: Record<string, unknown> | null = null;

  @property({ storage: AreaName.Session })
  accessor shardCommand: Record<string, unknown> | null = null;

  @property({ storage: AreaName.Session })
  accessor pageSnapshot: Record<string, unknown> | null = null;

  @property({ storage: AreaName.Session })
  accessor transcriptStream: ReadableStream<unknown> | null = null;

  public onRuntimeInstalled?: (reason: OnInstalledReasonType) => void;
  public onToolbarActionClicked?: (tab: ActionTab) => void;
  public onNavigationCommandChanged?: (cmd: NavigationCommand) => void;

  public constructor(namespace: string) {
    super(namespace);
  }

  @onChanged({ property: 'navigationCommand', storage: AreaName.Session })
  public handleNavigationCommandChanged(change: Change): void {
    const rawCmd = change.newValue?.value;
    const parsed = navigationCommandSchema.safeParse(rawCmd);
    if (parsed.success) {
      console.info(
        '[Nhiko:Engine:SW] Evento onChanged(navigationCommand) recibido en Service Worker:',
        parsed.data,
      );
      this.onNavigationCommandChanged?.(parsed.data);
    }
  }

  public override async start(): Promise<void> {
    console.info('[Nhiko:Engine:SW] Creando contexto Offscreen (/engine/offscreen.html)...');
    await this.createContext('./context.mts', {
      reasons: [
        Reason.Workers,
        Reason.AudioPlayback,
        Reason.UserMedia,
        Reason.WebRTC,
      ],
      justification:
        'Ejecutar las UCAs NhikoUca, AssistantUca y GuardianUca en el contexto Offscreen del Engine y recibir el ReadableStream de transcripciones',
    });
    console.info('[Nhiko:Engine:SW] Contexto Offscreen listo.');
  }

  public override onInstalled(details: { reason: OnInstalledReasonType }): void {
    console.info('[Nhiko:Engine:SW] Runtime.onInstalled:', details.reason);
    this.installedReason = details.reason;
    if (details.reason === OnInstalledReason.Install) {
      void this.openPage(MAIN_PAGE_PATH);
    }
    this.onRuntimeInstalled?.(details.reason);
  }

  public override onActionClicked(tab: ActionTab): void {
    console.info('[Nhiko:Engine:SW] Action.onClicked — abriendo Page:', MAIN_PAGE_PATH);
    void this.openPage(MAIN_PAGE_PATH);
    this.onToolbarActionClicked?.(tab);
  }
}

class EngineContextRunner extends ExtensioContext {
  @property({ storage: AreaName.Session })
  accessor disposition: Record<string, unknown> | null = null;

  @property({ storage: AreaName.Session })
  accessor status: string = DEFAULT_STATUS;

  @property({ storage: AreaName.Session })
  accessor installedReason: string = '';

  @property({ storage: AreaName.Session })
  accessor assistantState: Record<string, unknown> | null = null;

  @property({ storage: AreaName.Session })
  accessor navigationCommand: Record<string, unknown> | null = null;

  @property({ storage: AreaName.Session })
  accessor shardCommand: Record<string, unknown> | null = null;

  @property({ storage: AreaName.Session })
  accessor pageSnapshot: Record<string, unknown> | null = null;

  @property({ storage: AreaName.Session })
  accessor transcriptStream: ReadableStream<unknown> | null = null;

  public onRuntimeInstalled?: (reason: OnInstalledReasonType) => void;
  public onTranscriptStreamReady?: (stream: ReadableStream<unknown>) => void;
  public onPageSnapshotChanged?: (snapshot: PageSnapshotPayload) => void;

  public constructor(namespace: string) {
    super(namespace);
  }

  @onChanged({ property: 'installedReason', storage: AreaName.Session })
  public handleInstalledReasonChanged(change: Change): void {
    const reason = String(change.newValue?.value ?? '') as OnInstalledReasonType;
    if (!reason) {
      return;
    }
    console.info('[Nhiko:Engine:Offscreen] installedReason cambiado:', reason);
    this.onRuntimeInstalled?.(reason);
  }

  @onChanged({ property: 'transcriptStream', storage: AreaName.Session })
  public handleTranscriptStreamChanged(change: Change): void {
    const streamCandidate = change.newValue?.value;
    console.info(
      '[Nhiko:Engine:Offscreen] Evento onChanged(transcriptStream) recibido. ¿Es ReadableStream?:',
      isStream(streamCandidate),
    );
    if (isStream(streamCandidate) && streamCandidate instanceof ReadableStream) {
      this.onTranscriptStreamReady?.(streamCandidate);
    }
  }

  @onChanged({ property: 'pageSnapshot', storage: AreaName.Session })
  public handlePageSnapshotChanged(change: Change): void {
    const rawSnapshot = change.newValue?.value;
    const parsed = pageSnapshotPayloadSchema.safeParse(rawSnapshot);
    if (parsed.success) {
      this.onPageSnapshotChanged?.(parsed.data);
    }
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
        description: 'Persistir la disposición y el estado del asistente en Session Storage del Engine',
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
        description: 'Señal emitida cuando la extensión se instala o actualiza en el navegador (Runtime.onInstalled)',
      },
      {
        signal: SignalType.ACTION_CLICKED,
        type: DataType.ACTION_CLICKED_PAYLOAD,
        schema: actionClickedPayloadSchema,
        description: 'Señal emitida cuando el usuario hace clic en el icono de la barra de herramientas',
      },
      {
        signal: SignalType.STREAM_READY,
        type: DataType.STREAM_READY_PAYLOAD,
        schema: streamReadyPayloadSchema,
        description: 'Señal emitida en Offscreen cuando el ReadableStream de transcripciones de la Page está listo',
      },
      {
        signal: SignalType.NAVIGATION_COMMAND,
        type: DataType.NAVIGATION_COMMAND_PAYLOAD,
        schema: navigationCommandSchema,
        description: 'Señal emitida en el Service Worker cuando el Asistente solicita ejecutar una navegación en las pestañas',
      },
      {
        signal: SignalType.PAGE_SNAPSHOT,
        type: DataType.PAGE_SNAPSHOT_PAYLOAD,
        schema: pageSnapshotPayloadSchema,
        description: 'Señal emitida en Offscreen cuando el Shard actualiza el resumen ultraligero del DOM de la página activa',
      },
      {
        signal: SignalType.UPDATED,
        type: DataType.UPDATE_PAYLOAD,
        schema: updatePayloadSchema,
        description: 'Confirmación de que la disposición y el estado se han guardado en Session Storage',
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
      console.info(`[Nhiko:Engine:SW] Innervated con namespace="${namespace}"`);
      const swRunner = new EngineRunner(namespace);
      swRunner.onRuntimeInstalled = (reason: OnInstalledReasonType) =>
        this.emitInstalled(reason);
      swRunner.onToolbarActionClicked = (tab: ActionTab) =>
        this.emitActionClicked(tab);
      swRunner.onNavigationCommandChanged = (cmd: NavigationCommand) =>
        this.emitNavigationCommand(cmd);
      this.runner = swRunner;
      void swRunner.run();
      return;
    }

    if (Engine.isOffscreenContext()) {
      console.info(`[Nhiko:Engine:Offscreen] Innervated con namespace="${namespace}"`);
      const ctxRunner = new EngineContextRunner(namespace);
      ctxRunner.onRuntimeInstalled = (reason: OnInstalledReasonType) =>
        this.emitInstalled(reason);
      ctxRunner.onTranscriptStreamReady = (stream: ReadableStream<unknown>) =>
        this.emitStreamReady(stream);
      ctxRunner.onPageSnapshotChanged = (snapshot: PageSnapshotPayload) =>
        this.emitPageSnapshot(snapshot);
      this.runner = ctxRunner;
      void ctxRunner.run();
    }
  }

  public override denervate(): void {
    if (this.runner) {
      this.runner.onRuntimeInstalled = undefined;
      if (this.runner instanceof EngineRunner) {
        this.runner.onToolbarActionClicked = undefined;
        this.runner.onNavigationCommandChanged = undefined;
      }
      if (this.runner instanceof EngineContextRunner) {
        this.runner.onTranscriptStreamReady = undefined;
        this.runner.onPageSnapshotChanged = undefined;
      }
      this.runner.stop();
    }
    super.denervate();
  }

  private handleUpdate(signal: Signal): void {
    const {
      value,
    } = signal;
    const {
      disposition,
      status,
      assistantState,
      navigationCommand,
      shardCommand,
    } = this.extractPayload<UpdatePayload>(value) ?? {};
    if (!this.runner) {
      return;
    }
    if (disposition) {
      this.runner.disposition = disposition;
    }
    if (status) {
      this.runner.status = status;
    }
    if (assistantState) {
      this.runner.assistantState = assistantState;
    }
    if (navigationCommand) {
      this.runner.navigationCommand = navigationCommand;
    }
    if (shardCommand) {
      this.runner.shardCommand = shardCommand;
    }
    this.pulse(SignalType.UPDATED, {
      disposition,
      status,
      assistantState,
      navigationCommand,
      shardCommand,
    });
  }

  private handleOpenPage(signal: Signal): void {
    if (!(this.runner instanceof EngineRunner)) {
      return;
    }
    const {
      value,
    } = signal;
    const payload = this.extractPayload<OpenPagePayload>(value);
    void this.runner.openPage(payload?.path ?? MAIN_PAGE_PATH);
  }

  private emitInstalled(reason: OnInstalledReasonType): void {
    this.pulse(SignalType.INSTALLED, {
      reason,
    });
  }

  private emitActionClicked(tab: ActionTab): void {
    this.pulse(SignalType.ACTION_CLICKED, {
      tabId: tab.id,
      url: tab.url,
    });
  }

  private emitStreamReady(stream: ReadableStream<unknown>): void {
    console.info('[Nhiko:Engine:Offscreen] Emitiendo señal engine.stream-ready hacia NhikoUca');
    this.pulse(SignalType.STREAM_READY, {
      stream,
    });
  }

  private emitNavigationCommand(cmd: NavigationCommand): void {
    console.info('[Nhiko:Engine:SW] Emitiendo señal engine.navigation-command hacia NhikoUca:', cmd);
    this.pulse(SignalType.NAVIGATION_COMMAND, cmd);
  }

  private emitPageSnapshot(snapshot: PageSnapshotPayload): void {
    this.pulse(SignalType.PAGE_SNAPSHOT, snapshot);
  }
}
