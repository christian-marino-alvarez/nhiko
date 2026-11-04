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
import { Telemetry } from '@nhiko/capability-telemetry';
import { ViewUca } from '@nhiko/uca-view';
import {
  bodySchema as viewBodySchema,
  eventContextSchema as viewEventContextSchema,
  renderPayloadSchema as viewRenderPayloadSchema,
  updateComponentPayloadSchema as viewUpdateComponentPayloadSchema,
} from '@nhiko/uca-view/schema';
import {
  DataType as ViewDataType,
  SignalType as ViewSignalType,
  type EventContext as ViewEventContext,
  type RenderPayload as ViewRenderPayload,
  type UpdateComponentPayload as ViewUpdateComponentPayload,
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
  ACTION_ELEMENT_ID,
  BROWSER_CAPABILITY_ID,
  buildOnboardingComponents,
  buildOnboardingLimits,
  DEFAULT_AIM_BODY,
  DEFAULT_AIM_DESCRIPTION,
  DEFAULT_LIMITS,
  DEFAULT_NAMESPACE,
  DEFAULT_PURPOSE,
  DEFAULT_SPECIFICATION,
  DEFAULT_STATUS,
  DEFAULT_TITLE,
  MESSAGE_ELEMENT_ID,
  PAGE_CAPABILITY_ID,
  PRESENTING_STATUS,
  READY_STATUS,
  resolveOnboardingCopy,
  ROOT_ELEMENT_ID,
  SETUP_PAGE_PATH,
  STATUS_ICON_ELEMENT_ID,
  STATUS_TEXT_ELEMENT_ID,
  TELEMETRY_CAPABILITY_ID,
  TITLE_ELEMENT_ID,
  VIEW_UCA_ID,
} from './constants.mts';
import {
  bodySchema,
  eventContextSchema,
  presentPayloadSchema,
  readyPayloadSchema,
  renderPayloadSchema,
} from './schema.mts';
import {
  DataType,
  SignalType,
  type Body,
  type PresentPayload,
  type ReadyPayload,
  type RenderPayload,
} from './types.mts';

export class OnboardingUca extends Uca<Body> {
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
    reactTo: OnboardingUca.resolveReactTo(),
    inputs: [
      {
        signal: DispositionSignal.INNERVATED,
        type: DataType.BODY,
        schema: bodySchema,
        description:
          'Inicializar la página de bienvenida (Onboarding) cuando se ejecuta en surface/pages/onboarding/index.html',
        handler: OnboardingUca.prototype.handleInnervated,
      },
      {
        signal: SignalType.RENDER,
        type: DataType.RENDER_PAYLOAD,
        schema: renderPayloadSchema,
        description:
          'Solicitar a Page el montaje de #onboarding-root y delegar a ViewUca la tarjeta de bienvenida con las condiciones de uso y el botón Start',
        handler: OnboardingUca.prototype.handleRender,
      },
      {
        signal: SignalType.READY,
        type: DataType.READY_PAYLOAD,
        schema: readyPayloadSchema,
        description:
          'Habilitar el botón Start y mostrar el estado listo cuando AssistantUca termina el warmup de la sesión',
        handler: OnboardingUca.prototype.handleReady,
      },
      {
        signal: SignalType.PRESENT,
        type: DataType.PRESENT_PAYLOAD,
        schema: presentPayloadSchema,
        description:
          'Reflejar en la tarjeta de bienvenida que Nhiko se ha presentado en la ventana Picture-in-Picture tras pulsar Start',
        handler: OnboardingUca.prototype.handlePresent,
      },
      {
        signal: SignalType.SYNC,
        type: DataType.RENDER_PAYLOAD,
        schema: renderPayloadSchema,
        description:
          'Sincronizar el estado de la página de bienvenida en Session Storage a través de Page',
        handler: OnboardingUca.prototype.handleSync,
      },
      {
        signal: PageSignalType.RENDERED,
        type: PageDataType.BODY,
        schema: pageBodySchema,
        description:
          'Delegar a ViewUca la construcción de la vista una vez que Page ha asegurado el contenedor #onboarding-root',
        handler: OnboardingUca.prototype.handlePageRendered,
      },
      {
        signal: PageSignalType.SYNCED,
        type: PageDataType.RENDER_PAYLOAD,
        schema: pageRenderPayloadSchema,
        description: 'Propagar el cambio de estado sincronizado desde Page',
        handler: OnboardingUca.prototype.handlePageSynced,
      },
      {
        signal: BrowserSignalType.DETECTED,
        type: DataType.BODY,
        schema: bodySchema,
        description:
          'Recibir el idioma configurado del navegador y aplicarlo a la especificación del onboarding',
        handler: OnboardingUca.prototype.handleBrowserDetected,
      },
      {
        signal: BrowserSignalType.CHANGED,
        type: DataType.BODY,
        schema: bodySchema,
        description:
          'Actualizar el idioma de la sesión cuando cambie la configuración de idioma del navegador',
        handler: OnboardingUca.prototype.handleBrowserChanged,
      },
      {
        signal: ViewSignalType.RENDERED,
        type: ViewDataType.BODY,
        schema: viewBodySchema,
        description:
          'Propagar la confirmación cuando ViewUca ha renderizado la tarjeta de bienvenida con el botón Start',
        handler: OnboardingUca.prototype.handleViewRendered,
      },
      {
        signal: ViewSignalType.COMPONENT_UPDATED,
        type: ViewDataType.UPDATE_COMPONENT_PAYLOAD,
        schema: viewUpdateComponentPayloadSchema,
        description:
          'Continuar la cola secuencial de actualizaciones de componentes de la vista de bienvenida',
        handler: OnboardingUca.prototype.handleComponentUpdated,
      },
      {
        signal: ViewSignalType.EVENT,
        type: ViewDataType.EVENT_CONTEXT,
        schema: viewEventContextSchema,
        description:
          'Propagar el clic en el botón Start capturado por ViewUca hacia onboarding.event',
        handler: OnboardingUca.prototype.handleViewEvent,
      },
    ],
    outputs: [
      {
        signal: PageSignalType.RENDER,
        type: PageDataType.RENDER_PAYLOAD,
        schema: pageRenderPayloadSchema,
        description:
          'Solicitar a Page el montaje del contenedor raíz #onboarding-root y su título',
      },
      {
        signal: PageSignalType.SYNC,
        type: PageDataType.RENDER_PAYLOAD,
        schema: pageRenderPayloadSchema,
        description:
          'Ordenar a Page sincronizar su estado en Session Storage',
      },
      {
        signal: PageSignalType.NAVIGATE,
        type: PageDataType.RENDER_PAYLOAD,
        schema: pageRenderPayloadSchema,
        description:
          'Redirigir hacia la página de Setup si la sesión aún requiere verificación del modelo local',
      },
      {
        signal: ViewSignalType.RENDER,
        type: ViewDataType.RENDER_PAYLOAD,
        schema: viewRenderPayloadSchema,
        description:
          'Delegar a ViewUca la construcción de la tarjeta de bienvenida y condiciones de uso de Nhiko',
      },
      {
        signal: ViewSignalType.UPDATE_COMPONENT,
        type: ViewDataType.UPDATE_COMPONENT_PAYLOAD,
        schema: viewUpdateComponentPayloadSchema,
        description:
          'Actualizar los componentes de la tarjeta de bienvenida cuando Nhiko se presenta en Picture-in-Picture',
      },
      {
        signal: SignalType.RENDERED,
        type: DataType.BODY,
        schema: bodySchema,
        description:
          'Confirmación de que la página de bienvenida se ha renderizado',
      },
      {
        signal: SignalType.PRESENTED,
        type: DataType.PRESENT_PAYLOAD,
        schema: presentPayloadSchema,
        description:
          'Confirmación de que la presentación de Nhiko se ha reflejado en la página de bienvenida',
      },
      {
        signal: SignalType.SYNCED,
        type: DataType.RENDER_PAYLOAD,
        schema: renderPayloadSchema,
        description:
          'Notificación de cambio de estado sincronizado en la página de bienvenida',
      },
      {
        signal: SignalType.EVENT,
        type: DataType.EVENT_CONTEXT,
        schema: eventContextSchema,
        description:
          'Evento de interacción del usuario emitido desde la página de bienvenida (clic en Start)',
      },
    ],
  };

  private pendingDemand?: ViewRenderPayload;
  private pendingComponentUpdates: ViewUpdateComponentPayload[] = [];
  private activeComponentUpdate = false;
  private pendingPresentedPayload?: PresentPayload;
  private awaitingBrowserForPageRender = false;
  private browserLanguage?: string;
  private redirectingToSetup = false;
  private warmupReady = false;
  private viewRendered = false;

  private static isOnboardingPage(): boolean {
    let isOnboarding = false;
    if (typeof document !== 'undefined') {
      const pathname = globalThis.location?.pathname ?? '';
      isOnboarding =
        pathname.includes('/surface/pages/onboarding/') ||
        Boolean(document.getElementById(ROOT_ELEMENT_ID));
    }
    return isOnboarding;
  }

  private static resolveReactTo(): string[] {
    let signals: string[] = [];
    const {
      reactTo: pageReactTo = [],
    } = Page.disposition;
    if (OnboardingUca.isOnboardingPage() && pageReactTo.length > 0) {
      const {
        reactTo: telemetryReactTo = [],
      } = Telemetry.disposition;
      const {
        reactTo: browserReactTo = [],
      } = Browser.disposition;
      const {
        reactTo: viewReactTo = [],
      } = ViewUca.disposition;
      signals = [
        ...new Set([
          DispositionSignal.UPDATED,
          SignalType.RENDER,
          SignalType.READY,
          SignalType.PRESENT,
          SignalType.SYNC,
          ...telemetryReactTo.filter((signal) => signal !== '*'),
          ...browserReactTo,
          BrowserSignalType.DETECTED,
          BrowserSignalType.CHANGED,
          ...pageReactTo,
          PageSignalType.RENDERED,
          PageSignalType.SYNCED,
          PageSignalType.NAVIGATED,
          ...viewReactTo.filter(
            (signal) =>
              signal !== DispositionSignal.INNERVATED &&
              signal !== DispositionSignal.UPDATED,
          ),
          ViewSignalType.RENDERED,
          ViewSignalType.COMPONENT_UPDATED,
          ViewSignalType.EVENT,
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
    return overrides ?? buildOnboardingLimits(language);
  }

  private handleInnervated(): void {
    if (OnboardingUca.isOnboardingPage()) {
      this.warmupReady = false;
      this.viewRendered = false;
      this.pendingComponentUpdates = [];
      this.activeComponentUpdate = false;
      this.pendingPresentedPayload = undefined;
      this.awaitingBrowserForPageRender = true;
      this.pulse(
        BrowserSignalType.DETECT,
        {},
        `${this.id}:${BROWSER_CAPABILITY_ID}`,
      );
    }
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
    if (this.awaitingBrowserForPageRender && OnboardingUca.isOnboardingPage()) {
      this.awaitingBrowserForPageRender = false;
      const language = this.browserLanguage ?? this.body?.language;
      const copy = resolveOnboardingCopy(language);
      this.pendingDemand = this.createViewDemand({
        language,
        status: READY_STATUS,
        title: copy.title,
      });
      this.pulse(
        PageSignalType.RENDER,
        {
          rootElementId: this.body?.rootElementId ?? ROOT_ELEMENT_ID,
          status: READY_STATUS,
          title: this.body?.title ?? copy.title,
        },
        `${this.id}:${PAGE_CAPABILITY_ID}`,
      );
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
    const copy = resolveOnboardingCopy(language);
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
        status: incoming.status ?? this.body?.status ?? READY_STATUS,
        title: incoming.title ?? this.body?.title ?? copy.title,
      },
      `${this.id}:${PAGE_CAPABILITY_ID}`,
    );
  }

  private handlePageRendered(): void {
    if (OnboardingUca.isOnboardingPage() && !this.redirectingToSetup) {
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
      rootElementId = ROOT_ELEMENT_ID,
      skeletonText: bodySkeletonText,
    } = this.body ?? {};
    const language =
      overrides?.language ?? this.browserLanguage ?? bodyLanguage;
    const skeletonText = overrides?.skeletonText ?? bodySkeletonText;
    const copy = resolveOnboardingCopy(language);
    const limits = this.resolveLimits(overrides?.limits, language);
    const components =
      overrides?.components ?? buildOnboardingComponents(language);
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
    if (OnboardingUca.isOnboardingPage()) {
      this.viewRendered = true;
      this.pulse(SignalType.RENDERED, {
        ...this.body,
        ...(this.browserLanguage && { language: this.browserLanguage }),
        status: READY_STATUS,
      });
    }
  }

  private handleReady(signal: Signal): void {
    if (OnboardingUca.isOnboardingPage()) {
      const {
        value,
      } = signal;
      const payload = this.extractPayload<ReadyPayload>(value);
      const language =
        payload?.language ?? this.browserLanguage ?? this.body?.language;
      this.warmupReady = true;
      if (this.viewRendered) {
        this.syncActionButtonState(language);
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
      this.pulse(
        ViewSignalType.UPDATE_COMPONENT,
        next,
        `${this.id}:${VIEW_UCA_ID}`,
      );
    } else {
      this.activeComponentUpdate = false;
      if (this.pendingPresentedPayload) {
        const presented = this.pendingPresentedPayload;
        this.pendingPresentedPayload = undefined;
        this.pulse(SignalType.PRESENTED, presented);
      }
    }
  }

  private handleComponentUpdated(): void {
    this.activeComponentUpdate = false;
    this.flushNextComponentUpdate();
  }

  private syncActionButtonState(language?: string): void {
    const copy = resolveOnboardingCopy(language);
    const statusIcon = this.warmupReady ? 'verified_user' : 'hourglass_top';
    const statusText = this.warmupReady
      ? copy.readyStatusLabel
      : copy.loadingStatusLabel;
    const actionIcon = this.warmupReady ? 'rocket_launch' : 'hourglass_top';
    const actionLabel = this.warmupReady
      ? copy.actionLabel
      : copy.loadingActionLabel;

    this.enqueueComponentUpdates([
      {
        component: 'symbol',
        content: statusIcon,
        id: STATUS_ICON_ELEMENT_ID,
        label: statusText,
      },
      {
        component: 'paragraph',
        content: statusText,
        id: STATUS_TEXT_ELEMENT_ID,
      },
      {
        action: 'start',
        component: 'action',
        content: actionLabel,
        disabled: !this.warmupReady,
        icon: actionIcon,
        id: ACTION_ELEMENT_ID,
      },
    ]);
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

  private redirectToSetupPage(): void {
    if (!this.redirectingToSetup) {
      this.redirectingToSetup = true;
      this.pulse(
        PageSignalType.NAVIGATE,
        {
          path: SETUP_PAGE_PATH,
          status: 'loading',
        },
        `${this.id}:${PAGE_CAPABILITY_ID}`,
      );
    }
  }

  private handleViewEvent(signal: Signal): void {
    if (OnboardingUca.isOnboardingPage() && this.warmupReady) {
      const {
        value,
      } = signal;
      const eventContext = this.extractPayload<ViewEventContext>(value);
      if (eventContext) {
        this.pulse(SignalType.EVENT, {
          ...eventContext,
          context: {
            ...(typeof eventContext.context === 'object' &&
            eventContext.context !== null
              ? (eventContext.context as Record<string, unknown>)
              : {}),
            language: this.browserLanguage ?? this.body?.language,
          },
        });
      }
    }
  }

  private handlePresent(signal: Signal): void {
    if (OnboardingUca.isOnboardingPage()) {
      const {
        value,
      } = signal;
      const payload = this.extractPayload<PresentPayload>(value);
      if (payload) {
        const language =
          payload.language ?? this.browserLanguage ?? this.body?.language;
        const copy = resolveOnboardingCopy(language);
        this.pendingPresentedPayload = {
          heading: payload.heading,
          language,
          presentation: payload.presentation,
          speakText: payload.speakText,
          userText: payload.userText,
        };
        this.enqueueComponentUpdates([
          {
            component: 'heading',
            content: payload.heading,
            id: TITLE_ELEMENT_ID,
          },
          {
            component: 'paragraph',
            content: payload.presentation,
            id: MESSAGE_ELEMENT_ID,
          },
          {
            component: 'symbol',
            content: 'auto_awesome',
            id: STATUS_ICON_ELEMENT_ID,
            label: copy.presentingStatusLabel,
          },
          {
            component: 'paragraph',
            content: copy.presentingStatusLabel,
            id: STATUS_TEXT_ELEMENT_ID,
          },
          {
            action: 'presented',
            component: 'action',
            content: copy.presentingActionLabel,
            disabled: true,
            icon: 'auto_awesome',
            id: ACTION_ELEMENT_ID,
          },
        ]);
      }
    }
  }
}
