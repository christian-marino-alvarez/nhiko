import {
  DispositionSignal,
  Uca,
  type CapabilityConstructor,
  type Cooky,
  type Disposition,
  type Signal,
} from '@extensio/uca/core';
import { Telemetry } from '@nhiko/capability-telemetry';
import { Action } from '@nhiko/uca-action';
import { Box } from '@nhiko/uca-box';
import { Card } from '@nhiko/uca-card';
import { Heading } from '@nhiko/uca-heading';
import { Paragraph } from '@nhiko/uca-paragraph';
import { Picture } from '@nhiko/uca-picture';
import { Progress } from '@nhiko/uca-progress';
import { Symbol as SymbolUca } from '@nhiko/uca-symbol';
import {
  __ID__,
  AIM,
  COMPONENT_SEPARATOR,
  CREATED_SIGNALS,
  DEFAULT_LIMITS,
  DEFAULT_PURPOSE,
  EVENT_SIGNALS,
  FALLBACK_COMPONENTS,
  LOADING_FALLBACK_COMPONENTS,
  NHIKO_LOGO_DATA_URI,
  RENDER_SIGNALS,
  ROOT_ELEMENT_ID,
  ROOT_SKELETON_COMPONENT,
  TELEMETRY_CAPABILITY_ID,
  UPDATE_SIGNALS,
  UPDATED_SIGNALS,
  WEB_UCAS,
} from './constants.mts';
import {
  bodySchema,
  errorPayloadSchema,
  eventContextSchema,
  renderPayloadSchema,
  updateComponentPayloadSchema,
} from './schema.mts';
import {
  DataType,
  SignalType,
  type Body,
  type ComponentType,
  type EventContext,
  type RenderPayload,
  type UpdateComponentPayload,
  type ViewComponent,
} from './types.mts';

export class ViewUca extends Uca<Body> {
  public static readonly __ID__: string = __ID__;
  public static readonly AIM: string = AIM;
  public static override purpose: string = DEFAULT_PURPOSE;

  private static readonly primitives: Readonly<Record<ComponentType, typeof Uca>> = {
    action: Action as unknown as typeof Uca,
    box: Box as unknown as typeof Uca,
    card: Card as unknown as typeof Uca,
    heading: Heading as unknown as typeof Uca,
    paragraph: Paragraph as unknown as typeof Uca,
    picture: Picture as unknown as typeof Uca,
    progress: Progress as unknown as typeof Uca,
    symbol: SymbolUca as unknown as typeof Uca,
  };

  public static override disposition: Disposition<Body> = {
    aim: {
      description: ViewUca.AIM,
      body: {
        rootElementId: ROOT_ELEMENT_ID,
        webUcas: [
          ...WEB_UCAS,
        ],
        components: [
          ...FALLBACK_COMPONENTS,
        ],
      },
    },
    limits: {
      rules: DEFAULT_LIMITS,
    },
    reactTo: ViewUca.resolveReactTo(),
    inputs: [
      {
        signal: DispositionSignal.UPDATED,
        type: DataType.BODY,
        schema: bodySchema,
        description:
          'Continuar el flujo de hidratación de las UCAs Web cuando la disposición de ViewUca se actualiza',
        handler: ViewUca.prototype.handleUpdated,
      },
      {
        signal: SignalType.RENDER,
        type: DataType.RENDER_PAYLOAD,
        schema: renderPayloadSchema,
        description:
          'Construir la vista demandada por la UCA padre usando Material Design 3 y las UCAs Web activas',
        handler: ViewUca.prototype.handleRender,
      },
      {
        signal: SignalType.UPDATE_COMPONENT,
        type: DataType.UPDATE_COMPONENT_PAYLOAD,
        schema: updateComponentPayloadSchema,
        description:
          'Actualizar en vivo un componente existente de la vista (valor de progreso, contenido textual o atributos)',
        handler: ViewUca.prototype.handleUpdateComponent,
      },
      ...ViewUca.createPrimitiveCreatedPorts(),
      ...ViewUca.createPrimitiveUpdatedPorts(),
      ...ViewUca.createPrimitiveEventPorts(),
    ],
    outputs: [
      {
        signal: SignalType.RENDERED,
        type: DataType.BODY,
        schema: bodySchema,
        description:
          'Confirmación de que la vista demandada y todas sus UCAs Web han sido creadas en el DOM',
      },
      {
        signal: SignalType.COMPONENT_UPDATED,
        type: DataType.UPDATE_COMPONENT_PAYLOAD,
        schema: updateComponentPayloadSchema,
        description:
          'Confirmación de actualización reactiva de un componente en la vista',
      },
      {
        signal: SignalType.EVENT,
        type: DataType.EVENT_CONTEXT,
        schema: eventContextSchema,
        description:
          'Evento de interacción capturado desde cualquiera de las UCAs Web de la vista',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR,
        schema: errorPayloadSchema,
        description: 'Error emitido durante la construcción de la vista',
      },
    ],
  };

  private pendingComponents: ViewComponent[] = [];
  private activeComponent?: ViewComponent;
  private pendingRenderPayload?: RenderPayload;
  private awaitingRootCreated = false;
  private updatingComponentIds = new Set<string>();
  private viewRenderCompleted = false;

  private static createPrimitiveCreatedPorts(): NonNullable<Disposition<Body>['inputs']> {
    return CREATED_SIGNALS.map((signal) => ({
      signal,
      type: DataType.BODY,
      schema: bodySchema,
      description: 'Confirmación de UCA Web creada y estilizada en el DOM',
      handler: ViewUca.prototype.handlePrimitiveCreated,
    }));
  }

  private static createPrimitiveUpdatedPorts(): NonNullable<Disposition<Body>['inputs']> {
    return UPDATED_SIGNALS.map((signal) => ({
      signal,
      type: DataType.BODY,
      schema: bodySchema,
      description: 'Confirmación de UCA Web actualizada en el DOM',
      handler: ViewUca.prototype.handlePrimitiveUpdated,
    }));
  }

  private static createPrimitiveEventPorts(): NonNullable<Disposition<Body>['inputs']> {
    return EVENT_SIGNALS.map((signal) => ({
      signal,
      type: DataType.EVENT_CONTEXT,
      schema: eventContextSchema,
      description: 'Evento de interacción emitido desde una UCA Web de la vista',
      handler: ViewUca.prototype.handlePrimitiveEvent,
    }));
  }

  private static isExtensionPage(): boolean {
    const hasDocument = typeof document !== 'undefined';
    const isExtensionProtocol = Boolean(
      globalThis.location?.protocol?.endsWith('-extension:'),
    );
    const isOffscreenPage = Boolean(
      globalThis.location?.pathname?.endsWith('/engine/offscreen.html'),
    );
    return hasDocument && isExtensionProtocol && !isOffscreenPage;
  }

  private static resolveReactTo(): string[] {
    let result: string[] = [];
    if (ViewUca.isExtensionPage()) {
      const signals = [
        DispositionSignal.UPDATED,
        SignalType.RENDER,
        SignalType.UPDATE_COMPONENT,
        ...ViewUca.reactToTelemetry(),
        ...ViewUca.reactToPrimitives(),
        ...CREATED_SIGNALS,
        ...UPDATED_SIGNALS,
        ...EVENT_SIGNALS,
      ];
      result = [...new Set(signals)];
    }
    return result;
  }

  private static reactToTelemetry(): string[] {
    const {
      reactTo = [],
    } = Telemetry.disposition;
    return reactTo.filter((signal) => signal !== '*');
  }

  private static reactToPrimitives(): string[] {
    const factories = Object.values(ViewUca.primitives);
    return factories.flatMap((Factory) =>
      (Factory.disposition.reactTo ?? []).filter(
        (signal) => signal !== DispositionSignal.UPDATED,
      ),
    );
  }

  public constructor(id: string = __ID__) {
    super(id);
  }

  protected override catalog(): Cooky {
    const {
      components = FALLBACK_COMPONENTS,
      rootElementId = ROOT_ELEMENT_ID,
    } = this.body ?? {};
    const hasRootComponent = components.some(
      (component) => component.id === rootElementId && component.component === 'box',
    );
    const catalogedComponents = hasRootComponent
      ? components
      : [
          {
            ...ROOT_SKELETON_COMPONENT,
            id: rootElementId,
          },
          ...components,
        ];
    const webUcas = catalogedComponents.map((component) =>
      this.catalogComponent(component),
    );
    return [
      this.catalogTelemetry(),
      ...webUcas,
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

  private catalogComponent(component: ViewComponent): Cooky[number] {
    const {
      component: type,
      id,
      intention,
    } = component;
    const Factory = ViewUca.primitives[type];
    const description = intention ?? Factory.disposition.aim.description;
    const payload = this.createWebUcaPayload(component);
    const disposition = this.createDisposition(
      Factory.disposition,
      description,
      `${type}${COMPONENT_SEPARATOR}${id}`,
      {
        ...payload,
        source: `${this.id}:${type}${COMPONENT_SEPARATOR}${id}`,
      },
    );
    return [
      Factory as unknown as CapabilityConstructor,
      disposition,
    ];
  }

  private handleRender(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<RenderPayload>(value) ?? {};
    this.startViewRender(payload);
  }

  private handleUpdateComponent(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<UpdateComponentPayload>(value);
    if (payload) {
      const {
        component,
        id,
        ...rest
      } = payload;
      this.updatingComponentIds.add(id);
      const targetId = `${this.id}:${component}${COMPONENT_SEPARATOR}${id}`;
      this.pulse(
        UPDATE_SIGNALS[component],
        {
          ...rest,
          elementId: id,
        },
        targetId,
      );
    }
  }

  private startViewRender(payload: RenderPayload): void {
    const {
      components: previousComponents = [],
      language: bodyLanguage,
      rootElementId: bodyRootElementId = ROOT_ELEMENT_ID,
    } = this.body ?? {};
    const {
      components: payloadComponents,
      language: payloadLanguage,
      rootElementId = bodyRootElementId,
      specification: payloadSpecification,
    } = payload;
    const {
      language: specificationLanguage,
    } = payloadSpecification ?? {};
    const language = payloadLanguage ?? specificationLanguage ?? bodyLanguage;
    const resolvedComponents = payloadComponents?.length
      ? payloadComponents
      : this.resolveFallbackComponents();
    const customRootBox = resolvedComponents.find(
      (item) => item.id === rootElementId && item.component === 'box',
    );
    const rootBox: ViewComponent = {
      ...ROOT_SKELETON_COMPONENT,
      ...customRootBox,
      id: rootElementId,
      ...(language && { language }),
      skeleton: false,
    };
    this.pendingComponents = [];
    this.activeComponent = undefined;
    this.pendingRenderPayload = {
      ...payload,
      components: resolvedComponents,
      rootElementId,
    };
    this.awaitingRootCreated = true;
    this.viewRenderCompleted = false;
    for (const previous of previousComponents) {
      if (previous.id !== rootElementId && typeof document !== 'undefined') {
        document.getElementById(previous.id)?.remove();
      }
    }
    const rootNode =
      typeof document !== 'undefined'
        ? document.getElementById(rootElementId)
        : null;
    if (rootNode) {
      rootNode.style.visibility = 'hidden';
    }
    this.pulseComponentRender(rootBox);
  }

  private sanitizeComponent(raw: ViewComponent): ViewComponent {
    const cleaned = Object.fromEntries(
      Object.entries(raw).filter(
        ([, val]) => val !== null && val !== undefined && val !== '',
      ),
    ) as unknown as ViewComponent;
    return this.normalizeComponent(cleaned);
  }

  private normalizeComponent(component: ViewComponent): ViewComponent {
    const {
      rootElementId = ROOT_ELEMENT_ID,
      specification,
    } = this.body ?? {};
    let normalized: ViewComponent = component;
    if (component.id === rootElementId && component.component === 'box') {
      normalized = {
        ...component,
        skeleton: false,
      };
    } else if (component.component === 'picture') {
      const validDataOrUrl =
        component.src?.startsWith('data:image/') ||
        component.src?.startsWith('http');
      normalized = {
        ...component,
        alt: component.alt ?? 'Logotipo de Nhiko',
        src: validDataOrUrl
          ? component.src
          : (specification?.logoSrc ?? NHIKO_LOGO_DATA_URI),
      };
    }
    return normalized;
  }

  private resolveFallbackComponents(): readonly ViewComponent[] {
    const {
      intention = '',
      limits = [],
      specification,
    } = this.body ?? {};
    const combinedText = [
      intention,
      specification?.intention ?? '',
      ...limits,
    ].join(' ');
    const isLoadingStep =
      combinedText.includes('onboarding-progress') ||
      combinedText.includes('step de carga');
    return isLoadingStep ? LOADING_FALLBACK_COMPONENTS : FALLBACK_COMPONENTS;
  }

  private hydrateComponents(
    rawComponents: readonly ViewComponent[],
    payload?: RenderPayload,
  ): void {
    const {
      components: previousComponents = [],
      rootElementId = ROOT_ELEMENT_ID,
    } = this.body ?? {};
    const components = rawComponents.map((component) =>
      this.sanitizeComponent(component),
    );
    if (typeof document !== 'undefined') {
      const rootNode = document.getElementById(rootElementId);
      const existingNodes = rootNode?.querySelectorAll('[id]') ?? [];
      for (const node of Array.from(existingNodes)) {
        node.remove();
      }
      for (const previous of previousComponents) {
        if (previous.id !== rootElementId) {
          document.getElementById(previous.id)?.remove();
        }
      }
    }
    const childComponents = components.filter(
      (item) => !(item.id === rootElementId && item.component === 'box'),
    );
    this.activeComponent = undefined;
    this.viewRenderCompleted = false;
    this.pendingComponents = [
      ...childComponents,
    ];
    this.updateDispositionBody({
      ...(payload?.rootElementId && { rootElementId: payload.rootElementId }),
      ...(payload?.title && { title: payload.title }),
      components: [
        ...components,
      ],
      source: `${this.id}:components`,
    });
  }

  private handleUpdated(): void {
    const {
      source = this.id,
    } = this.body ?? {};
    if (
      source === `${this.id}:components` &&
      !this.activeComponent &&
      this.pendingComponents.length > 0
    ) {
      this.renderNextComponent();
    }
  }

  private renderNextComponent(): void {
    const next = this.pendingComponents.shift();
    this.activeComponent = next;
    if (!next) {
      this.completeViewRender();
    } else {
      queueMicrotask(() => {
        this.pulseComponentRender(next);
      });
    }
  }

  private completeViewRender(): void {
    if (!this.viewRenderCompleted) {
      this.viewRenderCompleted = true;
      const rootElementId = this.body?.rootElementId ?? ROOT_ELEMENT_ID;
      this.revealRootAndEmitRendered(rootElementId);
    }
  }

  private revealRootAndEmitRendered(rootElementId: string): void {
    const {
      components = [],
    } = this.body ?? {};
    if (typeof document !== 'undefined') {
      const rootNode = document.getElementById(rootElementId);
      if (rootNode && rootNode.style.visibility === 'hidden') {
        rootNode.style.removeProperty('visibility');
      }
    }
    this.pulse(SignalType.RENDERED, {
      ...this.body,
      components: components.map((item) =>
        item.id === rootElementId && item.component === 'box'
          ? { ...item, skeleton: false }
          : item,
      ),
    });
  }

  private pulseComponentRender(component: ViewComponent): void {
    const {
      component: type,
      id,
    } = component;
    const payload = this.createWebUcaPayload(component);
    const targetId = `${this.id}:${type}${COMPONENT_SEPARATOR}${id}`;
    this.pulse(RENDER_SIGNALS[type], payload, targetId);
  }

  private createWebUcaPayload(
    component: ViewComponent,
  ): Record<string, unknown> {
    const {
      id,
      parentId,
      ...rest
    } = component;
    const parentTo = !parentId || parentId === 'body' ? undefined : parentId;
    return {
      ...rest,
      elementId: id,
      ...(parentTo && {
        parentTo,
      }),
    };
  }

  private handlePrimitiveCreated(signal: Signal): void {
    const {
      value,
    } = signal;
    const {
      elementId,
    } = this.extractPayload<{ elementId?: string }>(value) ?? {};
    const {
      rootElementId = ROOT_ELEMENT_ID,
    } = this.body ?? {};
    if (this.awaitingRootCreated && elementId === rootElementId) {
      this.awaitingRootCreated = false;
      const deterministicPayload = this.pendingRenderPayload;
      const {
        components: deterministicComponents = this.resolveFallbackComponents(),
      } = deterministicPayload ?? {};
      this.pendingRenderPayload = undefined;
      this.hydrateComponents(deterministicComponents, deterministicPayload);
    } else if (
      this.activeComponent &&
      elementId === this.activeComponent.id
    ) {
      this.activeComponent = undefined;
      this.renderNextComponent();
    } else if (
      elementId &&
      this.updatingComponentIds.has(elementId)
    ) {
      this.handlePrimitiveUpdated(signal);
    }
  }

  private handlePrimitiveUpdated(signal: Signal): void {
    const {
      value,
    } = signal;
    const {
      elementId,
    } = this.extractPayload<{ elementId?: string }>(value) ?? {};
    const {
      components = [],
    } = this.body ?? {};
    if (elementId) {
      this.updatingComponentIds.delete(elementId);
      const matched = components.find((item) => item.id === elementId);
      if (matched) {
        this.pulse(SignalType.COMPONENT_UPDATED, {
          component: matched.component,
          id: matched.id,
        });
      }
    }
  }

  private handlePrimitiveEvent(signal: Signal): void {
    const {
      value,
    } = signal;
    const eventContext = this.extractPayload<EventContext>(value);
    if (eventContext) {
      this.pulse(SignalType.EVENT, eventContext);
    }
  }

  private updateDispositionBody(partial: Partial<Body>): void {
    const {
      aim,
    } = this.disposition;
    this.pulse(this.updateEvent, {
      ...this.disposition,
      aim: {
        ...aim,
        body: {
          ...this.body,
          ...partial,
        },
      },
    });
  }
}
