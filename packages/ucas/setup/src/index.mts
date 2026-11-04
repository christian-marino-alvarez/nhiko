import { Browser } from '@nhiko/capability-browser';
import {
  SignalType as BrowserSignalType,
  type BrowserContext,
} from '@nhiko/capability-browser/types';
import { Page } from '@nhiko/capability-page';
import {
  bodySchema as pageBodySchema,
  renderPayloadSchema as pageRenderPayloadSchema,
} from '@nhiko/capability-page/schema';
import {
  DataType as PageDataType,
  SignalType as PageSignalType,
  type RenderPayload as PageRenderPayload,
} from '@nhiko/capability-page/types';
import { Prompt } from '@nhiko/capability-prompt';
import {
  availabilityResultSchema as promptAvailabilityResultSchema,
  preparePayloadSchema as promptPreparePayloadSchema,
  progressResultSchema as promptProgressResultSchema,
} from '@nhiko/capability-prompt/schema';
import {
  DataType as PromptDataType,
  SignalType as PromptSignalType,
  type AvailabilityResult as PromptAvailabilityResult,
  type ProgressResult as PromptProgressResult,
} from '@nhiko/capability-prompt/types';
import { Telemetry } from '@nhiko/capability-telemetry';
import { ViewUca } from '@nhiko/uca-view';
import {
  bodySchema as viewBodySchema,
  renderPayloadSchema as viewRenderPayloadSchema,
  updateComponentPayloadSchema as viewUpdateComponentPayloadSchema,
} from '@nhiko/uca-view/schema';
import {
  DataType as ViewDataType,
  SignalType as ViewSignalType,
  type RenderPayload as ViewRenderPayload,
} from '@nhiko/uca-view/types';
import {
  DispositionSignal,
  Uca,
  type CapabilityConstructor,
  type Cooky,
  type Disposition,
  type Signal,
} from '@extensio/uca/core';
import {
  __ID__,
  BROWSER_CAPABILITY_ID,
  buildSetupComponents,
  buildSetupLimits,
  DEFAULT_AIM_BODY,
  DEFAULT_AIM_DESCRIPTION,
  DEFAULT_LIMITS,
  DEFAULT_NAMESPACE,
  DEFAULT_PROGRESS,
  DEFAULT_PURPOSE,
  DEFAULT_SPECIFICATION,
  DEFAULT_STATUS,
  DEFAULT_TITLE,
  formatBytesProgress,
  ONBOARDING_PAGE_PATH,
  PAGE_CAPABILITY_ID,
  PROGRESS_ELEMENT_ID,
  PROMPT_CAPABILITY_ID,
  READY_PROGRESS,
  READY_STATUS,
  resolveSetupCopy,
  ROOT_ELEMENT_ID,
  STATUS_ICON_ELEMENT_ID,
  STATUS_TEXT_ELEMENT_ID,
  TELEMETRY_CAPABILITY_ID,
  VIEW_UCA_ID,
} from './constants.mts';
import {
  bodySchema,
  completedPayloadSchema,
  navigatePayloadSchema,
  renderPayloadSchema,
} from './schema.mts';
import {
  DataType,
  SignalType,
  type Body,
  type NavigatePayload,
  type RenderPayload,
} from './types.mts';

export class SetupUca extends Uca<Body> {
  public static readonly __ID__: string = __ID__;
  public static override purpose: string = DEFAULT_PURPOSE;

  public static override disposition: Disposition<Body> = {
    aim: {
      description: DEFAULT_AIM_DESCRIPTION,
      body: {
        ...DEFAULT_AIM_BODY,
      },
    },
    limits: {
      rules: DEFAULT_LIMITS,
    },
    reactTo: SetupUca.resolveReactTo(),
    inputs: [
      {
        signal: DispositionSignal.INNERVATED,
        type: DataType.BODY,
        schema: bodySchema,
        description:
          'Inicializar la página de instalación (Setup) cuando se ejecuta en surface/pages/setup/index.html',
        handler: SetupUca.prototype.handleInnervated,
      },
      {
        signal: SignalType.RENDER,
        type: DataType.RENDER_PAYLOAD,
        schema: renderPayloadSchema,
        description:
          'Renderizar la tarjeta de instalación y barra de progreso del modelo local',
        handler: SetupUca.prototype.handleRender,
      },
      {
        signal: SignalType.NAVIGATE,
        type: DataType.NAVIGATE_PAYLOAD,
        schema: navigatePayloadSchema,
        description:
          'Navegar hacia la página de bienvenida (Onboarding) una vez verificado el modelo local',
        handler: SetupUca.prototype.handleNavigate,
      },
      {
        signal: SignalType.SYNC,
        type: DataType.RENDER_PAYLOAD,
        schema: renderPayloadSchema,
        description:
          'Sincronizar el estado de la instalación en Session Storage a través de Page',
        handler: SetupUca.prototype.handleSync,
      },
      {
        signal: PageSignalType.RENDERED,
        type: PageDataType.BODY,
        schema: pageBodySchema,
        description:
          'Delegar a ViewUca el renderizado de la tarjeta de instalación una vez asegurado #setup-root',
        handler: SetupUca.prototype.handlePageRendered,
      },
      {
        signal: PageSignalType.SYNCED,
        type: PageDataType.RENDER_PAYLOAD,
        schema: pageRenderPayloadSchema,
        description: 'Propagar el estado sincronizado desde Page',
        handler: SetupUca.prototype.handlePageSynced,
      },
      {
        signal: BrowserSignalType.DETECTED,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Detectar el idioma del navegador para localizar SetupUca',
        handler: SetupUca.prototype.handleBrowserDetected,
      },
      {
        signal: BrowserSignalType.CHANGED,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Actualizar el idioma del navegador en SetupUca',
        handler: SetupUca.prototype.handleBrowserChanged,
      },
      {
        signal: PromptSignalType.PROGRESS,
        type: PromptDataType.PROGRESS_RESULT,
        schema: promptProgressResultSchema,
        description:
          'Actualizar en tiempo real la barra de progreso (0..100%) de verificación y descarga del modelo local',
        handler: SetupUca.prototype.handlePromptProgress,
      },
      {
        signal: PromptSignalType.AVAILABILITY,
        type: PromptDataType.AVAILABILITY_RESULT,
        schema: promptAvailabilityResultSchema,
        description:
          'Confirmar que el modelo local está verificado y operativo y emitir setup.completed',
        handler: SetupUca.prototype.handlePromptAvailability,
      },
      {
        signal: ViewSignalType.RENDERED,
        type: ViewDataType.BODY,
        schema: viewBodySchema,
        description:
          'Iniciar la verificación y preparación real del modelo local (prompt.prepare) al mostrarse la vista de Setup',
        handler: SetupUca.prototype.handleViewRendered,
      },
    ],
    outputs: [
      {
        signal: PageSignalType.RENDER,
        type: PageDataType.RENDER_PAYLOAD,
        schema: pageRenderPayloadSchema,
        description: 'Montar el contenedor raíz #setup-root en el documento',
      },
      {
        signal: PageSignalType.SYNC,
        type: PageDataType.RENDER_PAYLOAD,
        schema: pageRenderPayloadSchema,
        description: 'Sincronizar el estado de Setup en Session Storage',
      },
      {
        signal: PageSignalType.NAVIGATE,
        type: PageDataType.RENDER_PAYLOAD,
        schema: pageRenderPayloadSchema,
        description: 'Navegar hacia la página de Onboarding tras completar Setup',
      },
      {
        signal: PromptSignalType.PREPARE,
        type: PromptDataType.PREPARE_PAYLOAD,
        schema: promptPreparePayloadSchema,
        description:
          'Solicitar a la capacidad Prompt la validación y carga del modelo operativo local',
      },
      {
        signal: ViewSignalType.RENDER,
        type: ViewDataType.RENDER_PAYLOAD,
        schema: viewRenderPayloadSchema,
        description: 'Construir la vista de instalación con barra de progreso en ViewUca',
      },
      {
        signal: ViewSignalType.UPDATE_COMPONENT,
        type: ViewDataType.UPDATE_COMPONENT_PAYLOAD,
        schema: viewUpdateComponentPayloadSchema,
        description:
          'Actualizar la barra de progreso y etiqueta de porcentaje durante la validación del modelo',
      },
      {
        signal: SignalType.RENDERED,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Confirmación de que la vista de Setup se ha renderizado',
      },
      {
        signal: SignalType.COMPLETED,
        type: DataType.COMPLETED_PAYLOAD,
        schema: completedPayloadSchema,
        description:
          'Notificar a NhikoUca que la validación y carga del modelo operativo local ha finalizado al 100%',
      },
      {
        signal: SignalType.SYNCED,
        type: DataType.RENDER_PAYLOAD,
        schema: renderPayloadSchema,
        description: 'Confirmación de estado sincronizado en SetupUca',
      },
    ],
  };

  private pendingDemand?: ViewRenderPayload;
  private pageReady = false;
  private availabilityChecked = false;
  private needsModelDownload = false;
  private prepareStarted = false;
  private prepareCompleted = false;
  private setupRendered = false;
  private setupCompleted = false;
  private browserLanguage?: string;

  private static isSetupPage(): boolean {
    if (typeof document === 'undefined') {
      return false;
    }
    const pathname = globalThis.location?.pathname ?? '';
    return (
      pathname.includes('/surface/pages/setup/') ||
      Boolean(document.getElementById(ROOT_ELEMENT_ID))
    );
  }

  private static resolveReactTo(): string[] {
    if (!SetupUca.isSetupPage()) {
      return [];
    }
    const {
      reactTo: pageReactTo = [],
    } = Page.disposition;
    if (pageReactTo.length === 0) {
      return [];
    }
    const {
      reactTo: telemetryReactTo = [],
    } = Telemetry.disposition;
    const {
      reactTo: browserReactTo = [],
    } = Browser.disposition;
    const {
      reactTo: promptReactTo = [],
    } = Prompt.disposition;
    const {
      reactTo: viewReactTo = [],
    } = ViewUca.disposition;
    const signals = [
      DispositionSignal.UPDATED,
      SignalType.RENDER,
      SignalType.NAVIGATE,
      SignalType.SYNC,
      ...telemetryReactTo.filter((signal) => signal !== '*'),
      ...browserReactTo,
      BrowserSignalType.DETECTED,
      BrowserSignalType.CHANGED,
      ...pageReactTo,
      PageSignalType.RENDERED,
      PageSignalType.SYNCED,
      PageSignalType.NAVIGATED,
      ...promptReactTo,
      PromptSignalType.PROGRESS,
      PromptSignalType.AVAILABILITY,
      ...viewReactTo.filter(
        (signal) =>
          signal !== DispositionSignal.INNERVATED &&
          signal !== DispositionSignal.UPDATED,
      ),
      ViewSignalType.RENDERED,
      ViewSignalType.COMPONENT_UPDATED,
    ];
    return [...new Set(signals)];
  }

  public constructor(id: string = __ID__) {
    super(id);
  }

  protected override catalog(): Cooky {
    return [
      this.catalogTelemetry(),
      this.catalogBrowser(),
      this.catalogPage(),
      this.catalogPrompt(),
      this.catalogView(),
    ];
  }

  private catalogTelemetry(): Cooky[number] {
    const disposition = this.createDisposition(
      Telemetry.disposition,
      Telemetry.AIM,
      TELEMETRY_CAPABILITY_ID,
      {
        ucaId: this.id,
      },
    );
    return [
      Telemetry as unknown as CapabilityConstructor,
      disposition,
    ];
  }

  private catalogBrowser(): Cooky[number] {
    const disposition = this.createDisposition(
      Browser.disposition,
      Browser.AIM,
      BROWSER_CAPABILITY_ID,
    );
    return [
      Browser as unknown as CapabilityConstructor,
      disposition,
    ];
  }

  private catalogPage(): Cooky[number] {
    const {
      namespace = DEFAULT_NAMESPACE,
      rootElementId = ROOT_ELEMENT_ID,
      status = DEFAULT_STATUS,
      title = DEFAULT_TITLE,
    } = this.body ?? {};
    const disposition = this.createDisposition(
      Page.disposition,
      Page.AIM,
      PAGE_CAPABILITY_ID,
      {
        namespace,
        rootElementId,
        status,
        title,
      },
    );
    return [
      Page as unknown as CapabilityConstructor,
      disposition,
    ];
  }

  private catalogPrompt(): Cooky[number] {
    const disposition = this.createDisposition(
      Prompt.disposition,
      Prompt.AIM,
      PROMPT_CAPABILITY_ID,
    );
    return [
      Prompt as unknown as CapabilityConstructor,
      disposition,
    ];
  }

  private catalogView(): Cooky[number] {
    const {
      language = this.browserLanguage,
      rootElementId = ROOT_ELEMENT_ID,
      specification = DEFAULT_SPECIFICATION,
      title = DEFAULT_TITLE,
    } = this.body ?? {};
    const disposition = this.createDisposition(
      ViewUca.disposition,
      this.disposition.aim.description,
      VIEW_UCA_ID,
      {
        intention: this.disposition.aim.description,
        ...(language && { language }),
        limits: this.resolveLimits(undefined, language),
        purpose: this.purpose,
        rootElementId,
        specification,
        title,
      },
    );
    return [
      ViewUca as unknown as CapabilityConstructor,
      disposition,
    ];
  }

  private resolveLimits(
    overrides?: readonly string[],
    language?: string,
  ): readonly string[] {
    return overrides ?? buildSetupLimits(language);
  }

  private handleInnervated(): void {
    if (!SetupUca.isSetupPage()) {
      return;
    }
    this.pageReady = false;
    this.availabilityChecked = false;
    this.needsModelDownload = false;
    this.prepareStarted = false;
    this.prepareCompleted = false;
    this.setupRendered = false;
    this.setupCompleted = false;
    this.pulse(
      BrowserSignalType.DETECT,
      {},
      `${this.id}:${BROWSER_CAPABILITY_ID}`,
    );
    const language = this.browserLanguage ?? this.body?.language;
    const copy = resolveSetupCopy(language);
    this.pendingDemand = this.createViewDemand({
      language,
      progress: DEFAULT_PROGRESS,
      status: DEFAULT_STATUS,
      title: copy.title,
    });
    this.pulse(
      PageSignalType.RENDER,
      {
        rootElementId: this.body?.rootElementId ?? ROOT_ELEMENT_ID,
        status: DEFAULT_STATUS,
        title: this.body?.title ?? copy.title,
      },
      `${this.id}:${PAGE_CAPABILITY_ID}`,
    );
  }

  private handleBrowserDetected(signal: Signal): void {
    const {
      value,
    } = signal;
    const context = this.extractPayload<BrowserContext>(value);
    const detectedLanguage = context?.browser?.language;
    if (detectedLanguage) {
      this.browserLanguage = detectedLanguage;
    }
  }

  private handleBrowserChanged(signal: Signal): void {
    const {
      value,
    } = signal;
    const context = this.extractPayload<BrowserContext>(value);
    const detectedLanguage = context?.browser?.language;
    if (detectedLanguage) {
      this.browserLanguage = detectedLanguage;
    }
  }

  private handleRender(signal: Signal): void {
    const {
      value,
    } = signal;
    const incoming = this.extractPayload<RenderPayload>(value) ?? {};
    const language =
      incoming.language ?? this.browserLanguage ?? this.body?.language;
    const copy = resolveSetupCopy(language);
    this.pendingDemand = this.createViewDemand({
      ...incoming,
      language,
    });
    this.pulse(
      PageSignalType.RENDER,
      {
        rootElementId:
          incoming.rootElementId ??
          this.body?.rootElementId ??
          ROOT_ELEMENT_ID,
        status: incoming.status ?? this.body?.status ?? DEFAULT_STATUS,
        title: incoming.title ?? this.body?.title ?? copy.title,
      },
      `${this.id}:${PAGE_CAPABILITY_ID}`,
    );
  }

  private handlePageRendered(): void {
    if (!SetupUca.isSetupPage() || this.setupCompleted) {
      return;
    }
    this.pageReady = true;
    this.maybeRenderSetupDownloadView();
  }

  private maybeRenderSetupDownloadView(): void {
    if (
      !this.pageReady ||
      !this.availabilityChecked ||
      !this.needsModelDownload ||
      this.setupRendered ||
      this.setupCompleted
    ) {
      return;
    }
    const demand = this.pendingDemand ?? this.createViewDemand();
    this.pendingDemand = undefined;
    this.pulse(
      ViewSignalType.RENDER,
      demand,
      `${this.id}:${VIEW_UCA_ID}`,
    );
  }

  private createViewDemand(overrides?: RenderPayload): ViewRenderPayload {
    const {
      language: bodyLanguage,
      rootElementId = ROOT_ELEMENT_ID,
      skeletonText: bodySkeletonText,
    } = this.body ?? {};
    const language =
      overrides?.language ?? this.browserLanguage ?? bodyLanguage;
    const skeletonText = overrides?.skeletonText ?? bodySkeletonText;
    const copy = resolveSetupCopy(language);
    const limits = this.resolveLimits(overrides?.limits, language);
    const components =
      overrides?.components ?? buildSetupComponents(language);
    const defaultSpecification = {
      ...DEFAULT_SPECIFICATION,
      ...(language && { language }),
      limits,
      title: copy.title,
    };
    return {
      components,
      intention: overrides?.intention ?? DEFAULT_AIM_DESCRIPTION,
      ...(language && { language }),
      limits,
      purpose: overrides?.purpose ?? this.purpose,
      rootElementId: overrides?.rootElementId ?? rootElementId,
      ...(skeletonText && { skeletonText }),
      specification: overrides?.specification ?? defaultSpecification,
      title: overrides?.title ?? copy.title,
    };
  }

  private handleViewRendered(): void {
    if (!SetupUca.isSetupPage() || this.setupCompleted) {
      return;
    }
    this.setupRendered = true;
    this.pulse(SignalType.RENDERED, {
      ...this.body,
      ...(this.browserLanguage && { language: this.browserLanguage }),
      progress: DEFAULT_PROGRESS,
      status: DEFAULT_STATUS,
    });
    if (!this.prepareStarted && !this.prepareCompleted) {
      this.prepareStarted = true;
      this.pulse(
        PromptSignalType.PREPARE,
        {},
        `${this.id}:${PROMPT_CAPABILITY_ID}`,
      );
    }
  }

  private handlePromptProgress(signal: Signal): void {
    if (!SetupUca.isSetupPage() || this.setupCompleted) {
      return;
    }
    const {
      value,
    } = signal;
    const progress = this.extractPayload<PromptProgressResult>(value);
    if (!progress) {
      return;
    }
    const copy = resolveSetupCopy(
      this.browserLanguage ?? this.body?.language,
    );
    const stage = progress.stage ?? 'downloading';
    if (stage === 'ready') {
      this.prepareCompleted = true;
      this.pulse(
        ViewSignalType.UPDATE_COMPONENT,
        {
          component: 'symbol',
          content: 'check_circle',
          id: STATUS_ICON_ELEMENT_ID,
          label: copy.readyLabel,
        },
        `${this.id}:${VIEW_UCA_ID}`,
      );
      this.pulse(
        ViewSignalType.UPDATE_COMPONENT,
        {
          component: 'progress',
          id: PROGRESS_ELEMENT_ID,
          indeterminate: false,
          total: 100,
          value: READY_PROGRESS,
        },
        `${this.id}:${VIEW_UCA_ID}`,
      );
      this.pulse(
        ViewSignalType.UPDATE_COMPONENT,
        {
          component: 'paragraph',
          content: copy.readyLabel,
          id: STATUS_TEXT_ELEMENT_ID,
        },
        `${this.id}:${VIEW_UCA_ID}`,
      );
      return;
    }
    if (stage === 'configuring' || stage === 'checking') {
      const statusText =
        stage === 'checking' ? copy.checkingLabel : copy.configuringLabel;
      const statusIcon =
        stage === 'checking' ? 'manage_search' : 'settings_suggest';
      this.pulse(
        ViewSignalType.UPDATE_COMPONENT,
        {
          component: 'symbol',
          content: statusIcon,
          id: STATUS_ICON_ELEMENT_ID,
          label: statusText,
        },
        `${this.id}:${VIEW_UCA_ID}`,
      );
      this.pulse(
        ViewSignalType.UPDATE_COMPONENT,
        {
          component: 'progress',
          id: PROGRESS_ELEMENT_ID,
          indeterminate: true,
          total: 100,
        },
        `${this.id}:${VIEW_UCA_ID}`,
      );
      this.pulse(
        ViewSignalType.UPDATE_COMPONENT,
        {
          component: 'paragraph',
          content: statusText,
          id: STATUS_TEXT_ELEMENT_ID,
        },
        `${this.id}:${VIEW_UCA_ID}`,
      );
      return;
    }

    const bytesDetail = formatBytesProgress(progress.loaded, progress.total);
    this.pulse(
      ViewSignalType.UPDATE_COMPONENT,
      {
        component: 'symbol',
        content: 'downloading',
        id: STATUS_ICON_ELEMENT_ID,
        label: copy.progressLabel,
      },
      `${this.id}:${VIEW_UCA_ID}`,
    );
    this.pulse(
      ViewSignalType.UPDATE_COMPONENT,
      {
        component: 'progress',
        id: PROGRESS_ELEMENT_ID,
        indeterminate: false,
        total: progress.total > 0 ? progress.total : 100,
        value: progress.loaded,
      },
      `${this.id}:${VIEW_UCA_ID}`,
    );
    this.pulse(
      ViewSignalType.UPDATE_COMPONENT,
      {
        component: 'paragraph',
        content: `${copy.progressLabel} · ${bytesDetail}`,
        id: STATUS_TEXT_ELEMENT_ID,
      },
      `${this.id}:${VIEW_UCA_ID}`,
    );
  }

  private handlePromptAvailability(signal: Signal): void {
    if (!SetupUca.isSetupPage() || this.setupCompleted) {
      return;
    }
    const {
      value,
    } = signal;
    const result = this.extractPayload<PromptAvailabilityResult>(value);
    if (!result) {
      return;
    }
    if (!this.availabilityChecked) {
      this.availabilityChecked = true;
      const alreadyDownloaded =
        result.availability === 'available' || !result.supported;
      if (alreadyDownloaded) {
        this.prepareCompleted = true;
        this.completeSetup(result);
        return;
      }
      this.needsModelDownload = true;
      this.maybeRenderSetupDownloadView();
      return;
    }
    if (!this.prepareCompleted) {
      return;
    }
    if (
      result.availability === 'available' ||
      result.percent === READY_PROGRESS ||
      !result.supported
    ) {
      this.completeSetup(result);
    }
  }

  private completeSetup(result: PromptAvailabilityResult): void {
    if (this.setupCompleted) {
      return;
    }
    this.setupCompleted = true;
    const language = this.browserLanguage ?? this.body?.language;
    const copy = resolveSetupCopy(language);
    if (this.setupRendered) {
      this.pulse(
        ViewSignalType.UPDATE_COMPONENT,
        {
          component: 'progress',
          id: PROGRESS_ELEMENT_ID,
          indeterminate: false,
          total: 100,
          value: READY_PROGRESS,
        },
        `${this.id}:${VIEW_UCA_ID}`,
      );
      this.pulse(
        ViewSignalType.UPDATE_COMPONENT,
        {
          component: 'paragraph',
          content: copy.readyLabel,
          id: STATUS_TEXT_ELEMENT_ID,
        },
        `${this.id}:${VIEW_UCA_ID}`,
      );
    }
    this.pulse(
      PageSignalType.SYNC,
      {
        status: READY_STATUS,
      },
      `${this.id}:${PAGE_CAPABILITY_ID}`,
    );
    this.pulse(SignalType.COMPLETED, {
      availability: result.availability,
      ...(language && { language }),
      nextPagePath: ONBOARDING_PAGE_PATH,
      progress: READY_PROGRESS,
      status: READY_STATUS,
      supported: result.supported,
    });
    if (this.id === __ID__) {
      this.pulse(
        PageSignalType.NAVIGATE,
        {
          path: ONBOARDING_PAGE_PATH,
          status: READY_STATUS,
        },
        `${this.id}:${PAGE_CAPABILITY_ID}`,
      );
    }
  }

  private handleNavigate(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<NavigatePayload>(value);
    const path = payload?.path ?? ONBOARDING_PAGE_PATH;
    const status = payload?.status ?? READY_STATUS;
    this.pulse(
      PageSignalType.NAVIGATE,
      {
        path,
        status,
      },
      `${this.id}:${PAGE_CAPABILITY_ID}`,
    );
  }

  private handleSync(signal: Signal): void {
    const {
      value,
    } = signal;
    const {
      status,
    } = this.extractPayload<RenderPayload>(value) ?? {};
    this.pulse(
      PageSignalType.SYNC,
      {
        status,
      },
      `${this.id}:${PAGE_CAPABILITY_ID}`,
    );
  }

  private handlePageSynced(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<PageRenderPayload>(value) ?? {};
    this.pulse(SignalType.SYNCED, payload);
  }
}
