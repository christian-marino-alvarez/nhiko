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
  type UpdateComponentPayload as ViewUpdateComponentPayload,
  type ViewComponent,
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
  DEFAULT_AIM_BODY,
  DEFAULT_AIM_DESCRIPTION,
  DEFAULT_COMPONENTS,
  DEFAULT_LIMITS,
  DEFAULT_LOCALE,
  DEFAULT_NAMESPACE,
  DEFAULT_PROGRESS,
  DEFAULT_PURPOSE,
  DEFAULT_SPECIFICATION,
  DEFAULT_STATUS,
  DEFAULT_TITLE,
  ENGINE_ICON_ELEMENT_ID,
  ENGINE_LABEL_ELEMENT_ID,
  MESSAGE_ELEMENT_ID,
  ONBOARDING_PAGE_PATH,
  PAGE_CAPABILITY_ID,
  PRIVACY_ICON_ELEMENT_ID,
  PRIVACY_LABEL_ELEMENT_ID,
  PROGRESS_ELEMENT_ID,
  PROMPT_CAPABILITY_ID,
  READY_PROGRESS,
  READY_STATUS,
  ROOT_ELEMENT_ID,
  SETUP_COPY_BY_LOCALE,
  STATUS_ICON_ELEMENT_ID,
  STATUS_TEXT_ELEMENT_ID,
  TELEMETRY_CAPABILITY_ID,
  TITLE_ELEMENT_ID,
  VIEW_UCA_ID,
  type SetupCopy,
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
  type CompletedPayload,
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
        signal: PageSignalType.RENDERED,
        type: PageDataType.BODY,
        schema: pageBodySchema,
        description:
          'Delegar a ViewUca el renderizado de la tarjeta de instalación una vez asegurado #setup-root',
        handler: SetupUca.prototype.handlePageRendered,
      },
      {
        signal: BrowserSignalType.DETECTED,
        type: DataType.BODY,
        schema: bodySchema,
        description:
          'Recibir el idioma del navegador y solicitar a Page el renderizado inicial de #setup-root',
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
      {
        signal: ViewSignalType.COMPONENT_UPDATED,
        type: ViewDataType.UPDATE_COMPONENT_PAYLOAD,
        schema: viewUpdateComponentPayloadSchema,
        description:
          'Continuar la cola secuencial de actualizaciones de componentes de la vista de Setup',
        handler: SetupUca.prototype.handleComponentUpdated,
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
    ],
  };

  private pendingDemand?: ViewRenderPayload;
  private pendingComponentUpdates: ViewUpdateComponentPayload[] = [];
  private activeComponentUpdate = false;
  private awaitingBrowserForPageRender = true;
  private pageReady = false;
  private availabilityChecked = false;
  private needsModelDownload = false;
  private prepareStarted = false;
  private prepareCompleted = false;
  private setupRendered = false;
  private setupCompleted = false;
  private browserLanguage?: string;

  private static isSetupPage(): boolean {
    let isSetup = false;
    if (typeof document !== 'undefined') {
      const pathname = globalThis.location?.pathname ?? '';
      isSetup =
        pathname.includes('/surface/pages/setup/') ||
        Boolean(document.getElementById(ROOT_ELEMENT_ID));
    }
    return isSetup;
  }

  private static resolveReactTo(): string[] {
    let signals: string[] = [];
    const {
      reactTo: pageReactTo = [],
    } = Page.disposition;
    if (SetupUca.isSetupPage() && pageReactTo.length > 0) {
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
      signals = [
        ...new Set([
          DispositionSignal.UPDATED,
          SignalType.RENDER,
          SignalType.NAVIGATE,
          ...telemetryReactTo.filter((signal) => signal !== '*'),
          ...browserReactTo,
          BrowserSignalType.DETECTED,
          BrowserSignalType.CHANGED,
          ...pageReactTo,
          PageSignalType.RENDERED,
          PageSignalType.NAVIGATED,
          ...promptReactTo,
          PromptSignalType.PROGRESS,
          PromptSignalType.AVAILABILITY,
          ...viewReactTo.filter(
            (signal) => signal !== DispositionSignal.UPDATED,
          ),
          ViewSignalType.RENDERED,
          ViewSignalType.COMPONENT_UPDATED,
        ]),
      ];
    }
    return signals;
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
    return overrides ?? this.buildSetupLimits(language);
  }

  private resolveSetupCopy(language?: string): SetupCopy {
    const normalized = language?.trim().toLowerCase() ?? DEFAULT_LOCALE;
    const locale = normalized.split('-')[0] || DEFAULT_LOCALE;
    return SETUP_COPY_BY_LOCALE[locale] ?? SETUP_COPY_BY_LOCALE[DEFAULT_LOCALE];
  }

  private formatUnit(bytes: number): string {
    let formatted = `${Math.round(bytes)} B`;
    if (bytes >= 1_073_741_824) {
      formatted = `${(bytes / 1_073_741_824).toFixed(2)} GB`;
    } else if (bytes >= 1_048_576) {
      formatted = `${(bytes / 1_048_576).toFixed(1)} MB`;
    } else if (bytes >= 1_024) {
      formatted = `${(bytes / 1_024).toFixed(0)} KB`;
    }
    return formatted;
  }

  private formatBytesProgress(loaded: number, total: number): string {
    const safeTotal = total || 1;
    const pct = Math.min(100, Math.max(0, Math.round((loaded / safeTotal) * 100)));
    return total <= 100
      ? `${pct}%`
      : `${this.formatUnit(loaded)} / ${this.formatUnit(total)} (${pct}%)`;
  }

  private buildSetupLimits(language?: string): readonly string[] {
    const copy = this.resolveSetupCopy(language);
    return [
      DEFAULT_LIMITS[0],
      DEFAULT_LIMITS[1],
      `Dentro de la tarjeta incluir en orden: picture#setup-logo centrado, insignias (${copy.privacyBadge} y ${copy.engineBadge}), heading#setup-title ("${copy.heading}"), paragraph#setup-message ("${copy.message}") y progress#setup-progress ("${copy.progressLabel}")`,
    ];
  }

  private buildSetupComponents(language?: string): readonly ViewComponent[] {
    const copy = this.resolveSetupCopy(language);
    const localizedById: Readonly<Record<string, Partial<ViewComponent>>> = {
      [ENGINE_ICON_ELEMENT_ID]: { label: copy.engineBadge },
      [ENGINE_LABEL_ELEMENT_ID]: { content: copy.engineBadge },
      [MESSAGE_ELEMENT_ID]: { content: copy.message },
      [PRIVACY_ICON_ELEMENT_ID]: { label: copy.privacyBadge },
      [PRIVACY_LABEL_ELEMENT_ID]: { content: copy.privacyBadge },
      [PROGRESS_ELEMENT_ID]: { label: copy.progressLabel },
      [STATUS_ICON_ELEMENT_ID]: { label: copy.progressLabel },
      [STATUS_TEXT_ELEMENT_ID]: { content: `${copy.progressLabel} (0%)` },
      [TITLE_ELEMENT_ID]: { content: copy.heading },
    };
    return DEFAULT_COMPONENTS.map((component) => ({
      ...component,
      ...localizedById[component.id],
    }));
  }

  private handleBrowserDetected(signal: Signal): void {
    const {
      value,
    } = signal;
    const {
      browser,
    } = this.extractPayload<BrowserContext>(value) ?? {};
    const {
      language: detectedLanguage,
    } = browser ?? {};
    const {
      language: bodyLanguage,
      rootElementId = ROOT_ELEMENT_ID,
      title: bodyTitle,
    } = this.body ?? {};
    if (detectedLanguage) {
      this.browserLanguage = detectedLanguage;
    }
    if (this.awaitingBrowserForPageRender && SetupUca.isSetupPage()) {
      this.awaitingBrowserForPageRender = false;
      const language = this.browserLanguage ?? bodyLanguage;
      const copy = this.resolveSetupCopy(language);
      this.pendingDemand = this.createViewDemand({
        language,
        progress: DEFAULT_PROGRESS,
        status: DEFAULT_STATUS,
        title: copy.title,
      });
      this.pulse(
        PageSignalType.RENDER,
        {
          rootElementId,
          status: DEFAULT_STATUS,
          title: bodyTitle ?? copy.title,
        },
        `${this.id}:${PAGE_CAPABILITY_ID}`,
      );
    }
  }

  private handleBrowserChanged(signal: Signal): void {
    const {
      value,
    } = signal;
    const {
      browser,
    } = this.extractPayload<BrowserContext>(value) ?? {};
    const {
      language: detectedLanguage,
    } = browser ?? {};
    if (detectedLanguage) {
      this.browserLanguage = detectedLanguage;
    }
  }

  private handleRender(signal: Signal): void {
    const {
      value,
    } = signal;
    const {
      language: bodyLanguage,
      rootElementId: bodyRootElementId = ROOT_ELEMENT_ID,
      status: bodyStatus = DEFAULT_STATUS,
      title: bodyTitle,
    } = this.body ?? {};
    const incoming = this.extractPayload<RenderPayload>(value) ?? {};
    const {
      language = this.browserLanguage ?? bodyLanguage,
      rootElementId = bodyRootElementId,
      status = bodyStatus,
      title: incomingTitle,
    } = incoming;
    const copy = this.resolveSetupCopy(language);
    this.pendingDemand = this.createViewDemand({
      ...incoming,
      language,
    });
    this.pulse(
      PageSignalType.RENDER,
      {
        rootElementId,
        status,
        title: incomingTitle ?? bodyTitle ?? copy.title,
      },
      `${this.id}:${PAGE_CAPABILITY_ID}`,
    );
  }

  private handlePageRendered(): void {
    if (SetupUca.isSetupPage() && !this.setupCompleted) {
      this.pageReady = true;
      this.maybeRenderSetupDownloadView();
    }
  }

  private maybeRenderSetupDownloadView(): void {
    if (
      this.pageReady &&
      this.availabilityChecked &&
      this.needsModelDownload &&
      !this.setupRendered &&
      !this.setupCompleted
    ) {
      const demand = this.pendingDemand ?? this.createViewDemand();
      this.pendingDemand = undefined;
      this.pulse(
        ViewSignalType.RENDER,
        demand,
        `${this.id}:${VIEW_UCA_ID}`,
      );
    }
  }

  private createViewDemand(overrides?: RenderPayload): ViewRenderPayload {
    const {
      language: bodyLanguage,
      rootElementId: bodyRootElementId = ROOT_ELEMENT_ID,
      skeletonText: bodySkeletonText,
    } = this.body ?? {};
    const {
      components: overrideComponents,
      intention = DEFAULT_AIM_DESCRIPTION,
      language = this.browserLanguage ?? bodyLanguage,
      limits: overrideLimits,
      purpose = this.purpose,
      rootElementId = bodyRootElementId,
      skeletonText = bodySkeletonText,
      specification: overrideSpecification,
      title: overrideTitle,
    } = overrides ?? {};
    const copy = this.resolveSetupCopy(language);
    const limits = this.resolveLimits(overrideLimits, language);
    const components =
      overrideComponents ?? this.buildSetupComponents(language);
    const defaultSpecification = {
      ...DEFAULT_SPECIFICATION,
      ...(language && { language }),
      limits,
      title: copy.title,
    };
    return {
      components,
      intention,
      ...(language && { language }),
      limits,
      purpose,
      rootElementId,
      ...(skeletonText && { skeletonText }),
      specification: overrideSpecification ?? defaultSpecification,
      title: overrideTitle ?? copy.title,
    };
  }

  private handleViewRendered(): void {
    if (SetupUca.isSetupPage() && !this.setupCompleted) {
      this.setupRendered = true;
      if (!this.prepareStarted && !this.prepareCompleted) {
        this.prepareStarted = true;
        this.pulse(
          PromptSignalType.PREPARE,
          {},
          `${this.id}:${PROMPT_CAPABILITY_ID}`,
        );
      } else {
        this.pulse(SignalType.RENDERED, {
          ...this.body,
          ...(this.browserLanguage && { language: this.browserLanguage }),
          progress: DEFAULT_PROGRESS,
          status: DEFAULT_STATUS,
        });
      }
    }
  }

  private enqueueComponentUpdates(
    updates: readonly ViewUpdateComponentPayload[],
  ): void {
    this.pendingComponentUpdates = [...updates];
    if (!this.activeComponentUpdate) {
      this.flushNextComponentUpdate();
    }
  }

  private flushNextComponentUpdate(): void {
    const next = this.pendingComponentUpdates.shift();
    if (next) {
      this.activeComponentUpdate = true;
      queueMicrotask(() => {
        this.pulse(
          ViewSignalType.UPDATE_COMPONENT,
          next,
          `${this.id}:${VIEW_UCA_ID}`,
        );
      });
    } else {
      this.activeComponentUpdate = false;
    }
  }

  private handleComponentUpdated(): void {
    this.activeComponentUpdate = false;
    if (this.pendingComponentUpdates.length > 0) {
      this.flushNextComponentUpdate();
    }
  }

  private handlePromptProgress(signal: Signal): void {
    if (SetupUca.isSetupPage() && !this.setupCompleted) {
      const {
        value,
      } = signal;
      const {
        language: bodyLanguage,
      } = this.body ?? {};
      const progress = this.extractPayload<PromptProgressResult>(value);
      if (progress) {
        const {
          loaded,
          stage = 'downloading',
          total,
        } = progress;
        const copy = this.resolveSetupCopy(this.browserLanguage ?? bodyLanguage);

        switch (stage) {
          case 'ready':
            this.prepareCompleted = true;
            this.enqueueComponentUpdates([
              {
                component: 'symbol',
                content: 'check_circle',
                id: STATUS_ICON_ELEMENT_ID,
                label: copy.readyLabel,
              },
              {
                component: 'progress',
                id: PROGRESS_ELEMENT_ID,
                indeterminate: false,
                total: 100,
                value: READY_PROGRESS,
              },
              {
                component: 'paragraph',
                content: copy.readyLabel,
                id: STATUS_TEXT_ELEMENT_ID,
              },
            ]);
            break;

          case 'checking':
          case 'configuring': {
            const statusText =
              stage === 'checking' ? copy.checkingLabel : copy.configuringLabel;
            const statusIcon =
              stage === 'checking' ? 'manage_search' : 'settings_suggest';
            this.enqueueComponentUpdates([
              {
                component: 'symbol',
                content: statusIcon,
                id: STATUS_ICON_ELEMENT_ID,
                label: statusText,
              },
              {
                component: 'progress',
                id: PROGRESS_ELEMENT_ID,
                indeterminate: true,
                total: 100,
              },
              {
                component: 'paragraph',
                content: statusText,
                id: STATUS_TEXT_ELEMENT_ID,
              },
            ]);
            break;
          }

          default: {
            const bytesDetail = this.formatBytesProgress(loaded, total);
            this.enqueueComponentUpdates([
              {
                component: 'symbol',
                content: 'downloading',
                id: STATUS_ICON_ELEMENT_ID,
                label: copy.progressLabel,
              },
              {
                component: 'progress',
                id: PROGRESS_ELEMENT_ID,
                indeterminate: false,
                total: total > 0 ? total : 100,
                value: loaded,
              },
              {
                component: 'paragraph',
                content: `${copy.progressLabel} · ${bytesDetail}`,
                id: STATUS_TEXT_ELEMENT_ID,
              },
            ]);
            break;
          }
        }
      }
    }
  }

  private handlePromptAvailability(signal: Signal): void {
    if (SetupUca.isSetupPage() && !this.setupCompleted) {
      const {
        targetId = '',
        value,
      } = signal;
      const result = this.extractPayload<PromptAvailabilityResult>(value);
      if (result) {
        const {
          availability,
          percent = 0,
          supported,
        } = result;
        const isDirectReply = Boolean(
          targetId && (targetId === this.id || targetId.endsWith(`:${this.id}`)),
        );
        if (!isDirectReply && !this.availabilityChecked) {
          this.availabilityChecked = true;
          const alreadyDownloaded =
            availability === 'available' || !supported;
          if (alreadyDownloaded) {
            this.prepareCompleted = true;
            this.completeSetup(result);
          } else {
            this.needsModelDownload = true;
            this.maybeRenderSetupDownloadView();
          }
        } else if (
          isDirectReply &&
          this.prepareCompleted &&
          (availability === 'available' ||
            percent === READY_PROGRESS ||
            !supported)
        ) {
          this.completeSetup(result);
        }
      }
    }
  }

  private completeSetup(result: PromptAvailabilityResult): void {
    if (!this.setupCompleted) {
      this.setupCompleted = true;
      const {
        language: bodyLanguage,
      } = this.body ?? {};
      const {
        availability,
        supported,
      } = result;
      const language = this.browserLanguage ?? bodyLanguage;
      const completed: CompletedPayload = {
        availability,
        ...(language && { language }),
        nextPagePath: ONBOARDING_PAGE_PATH,
        progress: READY_PROGRESS,
        status: READY_STATUS,
        supported,
      };
      this.pulse(SignalType.COMPLETED, completed);
    }
  }

  private handleNavigate(signal: Signal): void {
    const {
      value,
    } = signal;
    const {
      path = ONBOARDING_PAGE_PATH,
      status = READY_STATUS,
    } = this.extractPayload<NavigatePayload>(value) ?? {};
    this.pulse(
      PageSignalType.NAVIGATE,
      {
        path,
        status,
      },
      `${this.id}:${PAGE_CAPABILITY_ID}`,
    );
  }
}
