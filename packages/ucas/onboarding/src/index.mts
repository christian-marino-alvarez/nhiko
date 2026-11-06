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
  ACTION_ELEMENT_ID,
  BROWSER_CAPABILITY_ID,
  DEFAULT_AIM_BODY,
  DEFAULT_AIM_DESCRIPTION,
  DEFAULT_COMPONENTS,
  DEFAULT_LIMITS,
  DEFAULT_LOCALE,
  DEFAULT_NAMESPACE,
  DEFAULT_PURPOSE,
  DEFAULT_SPECIFICATION,
  DEFAULT_STATUS,
  DEFAULT_TITLE,
  ENGINE_ICON_ELEMENT_ID,
  ENGINE_LABEL_ELEMENT_ID,
  MESSAGE_ELEMENT_ID,
  ONBOARDING_COPY_BY_LOCALE,
  PAGE_CAPABILITY_ID,
  PRESENTING_STATUS,
  PRIVACY_ICON_ELEMENT_ID,
  PRIVACY_LABEL_ELEMENT_ID,
  READY_STATUS,
  ROOT_ELEMENT_ID,
  SETUP_PAGE_PATH,
  STATUS_ICON_ELEMENT_ID,
  STATUS_TEXT_ELEMENT_ID,
  TELEMETRY_CAPABILITY_ID,
  TITLE_ELEMENT_ID,
  VIEW_UCA_ID,
  type OnboardingCopy,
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
        signal: PageSignalType.RENDERED,
        type: PageDataType.BODY,
        schema: pageBodySchema,
        description:
          'Delegar a ViewUca la construcción de la vista una vez que Page ha asegurado el contenedor #onboarding-root',
        handler: OnboardingUca.prototype.handlePageRendered,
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
  private awaitingBrowserForPageRender = true;
  private browserLanguage?: string;
  private redirectingToSetup = false;
  private warmupReady = false;
  private viewRendered = false;

  private isPresentedView = false;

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
          ...telemetryReactTo.filter((signal) => signal !== '*'),
          ...browserReactTo,
          BrowserSignalType.DETECTED,
          BrowserSignalType.CHANGED,
          ...pageReactTo,
          PageSignalType.RENDERED,
          PageSignalType.NAVIGATED,
          ...viewReactTo.filter(
            (signal) => signal !== DispositionSignal.UPDATED,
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
    return overrides ?? this.buildOnboardingLimits(language);
  }

  private resolveOnboardingCopy(language?: string): OnboardingCopy {
    const normalized = language?.trim().toLowerCase() ?? DEFAULT_LOCALE;
    const locale = normalized.split('-')[0] || DEFAULT_LOCALE;
    return (
      ONBOARDING_COPY_BY_LOCALE[locale] ??
      ONBOARDING_COPY_BY_LOCALE[DEFAULT_LOCALE]
    );
  }

  private buildOnboardingLimits(language?: string): readonly string[] {
    const copy = this.resolveOnboardingCopy(language);
    return [
      DEFAULT_LIMITS[0],
      DEFAULT_LIMITS[1],
      `Dentro de la tarjeta incluir en orden: picture#onboarding-logo centrado, insignias (${copy.privacyBadge} y ${copy.engineBadge}), heading#onboarding-title ("${copy.readyHeading}"), paragraph#onboarding-message ("${copy.readyMessage}") y action#onboarding-action (inicialmente "${copy.loadingActionLabel}" durante warmup y "${copy.actionLabel}" cuando esté listo)`,
    ];
  }

  private buildOnboardingComponents(language?: string): readonly ViewComponent[] {
    const copy = this.resolveOnboardingCopy(language);
    const localizedById: Readonly<Record<string, Partial<ViewComponent>>> = {
      [ACTION_ELEMENT_ID]: { content: copy.loadingActionLabel },
      [ENGINE_ICON_ELEMENT_ID]: { label: copy.engineBadge },
      [ENGINE_LABEL_ELEMENT_ID]: { content: copy.engineBadge },
      [MESSAGE_ELEMENT_ID]: { content: copy.readyMessage },
      [PRIVACY_ICON_ELEMENT_ID]: { label: copy.privacyBadge },
      [PRIVACY_LABEL_ELEMENT_ID]: { content: copy.privacyBadge },
      [STATUS_ICON_ELEMENT_ID]: { label: copy.loadingStatusLabel },
      [STATUS_TEXT_ELEMENT_ID]: { content: copy.loadingStatusLabel },
      [TITLE_ELEMENT_ID]: { content: copy.readyHeading },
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
    if (this.awaitingBrowserForPageRender && OnboardingUca.isOnboardingPage()) {
      this.awaitingBrowserForPageRender = false;
      const language = this.browserLanguage ?? bodyLanguage;
      const copy = this.resolveOnboardingCopy(language);
      this.pendingDemand = this.createViewDemand({
        language,
        status: READY_STATUS,
        title: copy.title,
      });
      this.pulse(
        PageSignalType.RENDER,
        {
          rootElementId,
          status: READY_STATUS,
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
      status: bodyStatus = READY_STATUS,
      title: bodyTitle,
    } = this.body ?? {};
    const incoming = this.extractPayload<RenderPayload>(value) ?? {};
    const {
      language = this.browserLanguage ?? bodyLanguage,
      rootElementId = bodyRootElementId,
      status = bodyStatus,
      title: incomingTitle,
    } = incoming;
    const copy = this.resolveOnboardingCopy(language);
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
    const copy = this.resolveOnboardingCopy(language);
    const limits = this.resolveLimits(overrideLimits, language);
    const components =
      overrideComponents ?? this.buildOnboardingComponents(language);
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
    if (OnboardingUca.isOnboardingPage()) {
      const {
        language: bodyLanguage,
      } = this.body ?? {};
      this.viewRendered = true;
      if (this.warmupReady) {
        const language = this.browserLanguage ?? bodyLanguage;
        this.syncActionButtonState(language);
      }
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
      const {
        language: bodyLanguage,
      } = this.body ?? {};
      const {
        language = this.browserLanguage ?? bodyLanguage,
      } = this.extractPayload<ReadyPayload>(value) ?? {};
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
      queueMicrotask(() => {
        this.pulse(
          ViewSignalType.UPDATE_COMPONENT,
          next,
          `${this.id}:${VIEW_UCA_ID}`,
        );
      });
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
    const copy = this.resolveOnboardingCopy(language);
    const statusIcon = this.warmupReady ? 'verified_user' : 'hourglass_top';
    const statusText = this.warmupReady
      ? copy.readyStatusLabel
      : copy.loadingStatusLabel;
    const actionIcon = this.warmupReady ? 'rocket_launch' : 'hourglass_top';
    const actionLabel = this.warmupReady
      ? copy.actionLabel
      : copy.loadingActionLabel;
    const resetCopyUpdates: ViewUpdateComponentPayload[] = this.isPresentedView
      ? [
          {
            component: 'heading',
            content: copy.readyHeading,
            id: TITLE_ELEMENT_ID,
          },
          {
            component: 'paragraph',
            content: copy.readyMessage,
            id: MESSAGE_ELEMENT_ID,
          },
        ]
      : [];
    this.isPresentedView = false;

    this.enqueueComponentUpdates([
      ...resetCopyUpdates,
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
      const {
        language: bodyLanguage,
      } = this.body ?? {};
      const eventContext = this.extractPayload<ViewEventContext>(value);
      if (eventContext) {
        const {
          context,
        } = eventContext;
        this.pulse(SignalType.EVENT, {
          ...eventContext,
          context: {
            ...(typeof context === 'object' && context !== null
              ? (context as Record<string, unknown>)
              : {}),
            language: this.browserLanguage ?? bodyLanguage,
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
      const {
        language: bodyLanguage,
      } = this.body ?? {};
      const payload = this.extractPayload<PresentPayload>(value);
      if (payload) {
        const {
          heading,
          language = this.browserLanguage ?? bodyLanguage,
          presentation,
          speakText,
          userText,
        } = payload;
        const copy = this.resolveOnboardingCopy(language);
        this.isPresentedView = true;
        this.pendingPresentedPayload = {
          heading,
          language,
          presentation,
          speakText,
          userText,
        };
        this.enqueueComponentUpdates([
          {
            component: 'heading',
            content: heading,
            id: TITLE_ELEMENT_ID,
          },
          {
            component: 'paragraph',
            content: presentation,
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
