import {
  DispositionSignal,
  Uca,
  type CapabilityConstructor,
  type Cooky,
  type Disposition,
  type Signal,
} from '@extensio/uca/core';
import { Browser } from '@nhiko/capability-browser';
import {
  SignalType as BrowserSignalType,
  type BrowserContext,
} from '@nhiko/capability-browser/types';
import { Material } from '@nhiko/capability-material';
import {
  SignalType as MaterialSignalType,
  type Dimensions,
  type MaterialModel,
} from '@nhiko/capability-material/types';
import { Memory } from '@nhiko/capability-memory';
import {
  SignalType as MemorySignalType,
  type FoundResult as MemoryFoundResult,
} from '@nhiko/capability-memory/types';
import { Prompt } from '@nhiko/capability-prompt';
import {
  SignalType as PromptSignalType,
  type InferResult,
  type StreamResult as PromptStreamResult,
} from '@nhiko/capability-prompt/types';
import { StreamTransformer } from '@nhiko/capability-stream-transformer';
import {
  Mode as StreamTransformerMode,
  SignalType as StreamTransformerSignalType,
  type TransformResult as StreamTransformerResult,
} from '@nhiko/capability-stream-transformer/types';
import { Telemetry } from '@nhiko/capability-telemetry';
import { Access } from '@nhiko/uca-access';
import { Action } from '@nhiko/uca-action';
import { Box } from '@nhiko/uca-box';
import { Card } from '@nhiko/uca-card';
import { Chip } from '@nhiko/uca-chip';
import { Choice } from '@nhiko/uca-choice';
import { Dialog } from '@nhiko/uca-dialog';
import { Heading } from '@nhiko/uca-heading';
import { Input } from '@nhiko/uca-input';
import { List } from '@nhiko/uca-list';
import { Moment } from '@nhiko/uca-moment';
import { Paragraph } from '@nhiko/uca-paragraph';
import { Picture } from '@nhiko/uca-picture';
import { Progress } from '@nhiko/uca-progress';
import { Quantity } from '@nhiko/uca-quantity';
import { Range } from '@nhiko/uca-range';
import { Separator } from '@nhiko/uca-separator';
import { Slider } from '@nhiko/uca-slider';
import { Status } from '@nhiko/uca-status';
import { Symbol as SymbolUca } from '@nhiko/uca-symbol';
import { Toast } from '@nhiko/uca-toast';
import { Toggle } from '@nhiko/uca-toggle';
import {
  __ID__,
  AIM,
  BROWSER_CAPABILITY_ID,
  COMPONENT_SEPARATOR,
  CREATED_SIGNALS,
  DEFAULT_LIMITS,
  DEFAULT_PURPOSE,
  EVENT_SIGNALS,
  FALLBACK_COMPONENTS,
  LOADING_FALLBACK_COMPONENTS,
  MATERIAL_CAPABILITY_ID,
  MEMORY_CAPABILITY_ID,
  NHIKO_LOGO_DATA_URI,
  PROMPT_CAPABILITY_ID,
  RENDER_SIGNALS,
  ROOT_ELEMENT_ID,
  ROOT_SKELETON_COMPONENT,
  STREAM_TRANSFORMER_CAPABILITY_ID,
  TELEMETRY_CAPABILITY_ID,
  UPDATE_SIGNALS,
  UPDATED_SIGNALS,
  WEB_UCAS,
} from './constants.mts';
import {
  bodySchema,
  componentSchema,
  compositionSchema,
  errorPayloadSchema,
  eventContextSchema,
  renderPayloadSchema,
  streamComponentSchema,
  updateComponentPayloadSchema,
} from './schema.mts';
import {
  DataType,
  SignalType,
  type Body,
  type ComponentType,
  type Composition,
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
    access: Access as unknown as typeof Uca,
    action: Action as unknown as typeof Uca,
    box: Box as unknown as typeof Uca,
    card: Card as unknown as typeof Uca,
    chip: Chip as unknown as typeof Uca,
    choice: Choice as unknown as typeof Uca,
    dialog: Dialog as unknown as typeof Uca,
    heading: Heading as unknown as typeof Uca,
    input: Input as unknown as typeof Uca,
    list: List as unknown as typeof Uca,
    moment: Moment as unknown as typeof Uca,
    paragraph: Paragraph as unknown as typeof Uca,
    picture: Picture as unknown as typeof Uca,
    progress: Progress as unknown as typeof Uca,
    quantity: Quantity as unknown as typeof Uca,
    range: Range as unknown as typeof Uca,
    separator: Separator as unknown as typeof Uca,
    slider: Slider as unknown as typeof Uca,
    status: Status as unknown as typeof Uca,
    symbol: SymbolUca as unknown as typeof Uca,
    toast: Toast as unknown as typeof Uca,
    toggle: Toggle as unknown as typeof Uca,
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
          'Construir la vista demandada por la UCA padre usando Prompt API en streaming, Material Design 3 y las UCAs Web',
        handler: ViewUca.prototype.handleRender,
      },
      {
        signal: SignalType.UPDATE_COMPONENT,
        type: DataType.UPDATE_COMPONENT_PAYLOAD,
        schema: updateComponentPayloadSchema,
        description:
          'Actualizar en vivo un componente existente de la vista (valor de progreso, contenido textual, atributos o skeleton)',
        handler: ViewUca.prototype.handleUpdateComponent,
      },
      {
        signal: BrowserSignalType.DETECTED,
        type: DataType.BODY,
        schema: bodySchema,
        description:
          'Recibir el contexto del navegador (idioma y dimensiones del viewport) y consultar el modelo espacial de Material Design 3',
        handler: ViewUca.prototype.handleBrowserDetected,
      },
      {
        signal: BrowserSignalType.CHANGED,
        type: DataType.BODY,
        schema: bodySchema,
        description:
          'Actualizar el idioma o dimensiones cuando cambie la configuración del navegador',
        handler: ViewUca.prototype.handleBrowserChanged,
      },
      {
        signal: MemorySignalType.FOUND,
        type: DataType.BODY,
        schema: bodySchema,
        description:
          'Hidratar instantáneamente la vista desde la plantilla cacheada cuando existe en Memory o continuar con Material y Prompt en caso de miss',
        handler: ViewUca.prototype.handleMemoryFound,
      },
      {
        signal: MemorySignalType.SAVED,
        type: DataType.BODY,
        schema: bodySchema,
        description:
          'Emitir view.rendered una vez persistida la plantilla de componentes en Memory',
        handler: ViewUca.prototype.handleMemorySaved,
      },
      {
        signal: MaterialSignalType.PROVIDED,
        type: DataType.BODY,
        schema: bodySchema,
        description:
          'Recibir el modelo espacial de Material Design 3 y disparar el stream de inferencia en la Prompt API',
        handler: ViewUca.prototype.handleMaterialProvided,
      },
      {
        signal: PromptSignalType.STREAMED,
        type: DataType.BODY,
        schema: bodySchema,
        description:
          'Canalizar el stream JSON de la Prompt API hacia StreamTransformer en modo ITEMS',
        handler: ViewUca.prototype.handlePromptStreamed,
      },
      {
        signal: PromptSignalType.INFERRED,
        type: DataType.BODY,
        schema: bodySchema,
        description:
          'Recibir el árbol de componentes inferido por la Prompt API e hidratar las UCAs Web',
        handler: ViewUca.prototype.handlePromptInferred,
      },
      {
        signal: PromptSignalType.ERROR,
        type: DataType.ERROR,
        schema: errorPayloadSchema,
        description:
          'Aplicar la composición de respaldo si la Prompt API no está disponible o falla',
        handler: ViewUca.prototype.handlePromptError,
      },
      {
        signal: StreamTransformerSignalType.TRANSFORMED,
        type: DataType.BODY,
        schema: bodySchema,
        description:
          'Consumir el ReadableStream de componentes validados progresivamente e hidratar cada UCA Web al vuelo',
        handler: ViewUca.prototype.handleStreamTransformed,
      },
      {
        signal: StreamTransformerSignalType.ERROR,
        type: DataType.ERROR,
        schema: errorPayloadSchema,
        description:
          'Aplicar la composición de respaldo si el stream falla sin producir componentes',
        handler: ViewUca.prototype.handleStreamError,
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
  private requestedComponents?: readonly ViewComponent[];
  private pendingRenderPayload?: RenderPayload;
  private awaitingRootSkeletonCreated = false;
  private awaitingRootSkeletonCleared = false;
  private updatingComponentIds = new Set<string>();
  private streamCompleted = true;
  private skeletonActive = false;
  private fallbackApplied = false;
  private hydratedFromMemory = false;
  private viewRenderCompleted = false;
  private browserContext?: BrowserContext;
  private awaitingBrowserForMaterial = false;

  private static createPrimitiveCreatedPorts(): NonNullable<Disposition<Body>['inputs']> {
    return CREATED_SIGNALS.map((signal) => ({
      signal,
      type: DataType.BODY,
      schema: bodySchema,
      description: 'Confirmación de UCA Web creada y estilizado en el DOM',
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
        ...ViewUca.reactToBrowser(),
        ...ViewUca.reactToMemory(),
        ...ViewUca.reactToMaterial(),
        ...ViewUca.reactToPrompt(),
        ...ViewUca.reactToStreamTransformer(),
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

  private static reactToBrowser(): string[] {
    const {
      reactTo = [],
    } = Browser.disposition;
    return [
      ...reactTo,
      BrowserSignalType.DETECTED,
      BrowserSignalType.CHANGED,
    ];
  }

  private static reactToMemory(): string[] {
    const {
      reactTo = [],
    } = Memory.disposition;
    return [
      ...reactTo,
      MemorySignalType.FOUND,
      MemorySignalType.SAVED,
    ];
  }

  private static reactToMaterial(): string[] {
    const {
      reactTo = [],
    } = Material.disposition;
    return [
      ...reactTo,
      MaterialSignalType.PROVIDED,
    ];
  }

  private static reactToPrompt(): string[] {
    const {
      reactTo = [],
    } = Prompt.disposition;
    return [
      ...reactTo,
      PromptSignalType.INFERRED,
      PromptSignalType.STREAMED,
      PromptSignalType.FIRST_CHUNK,
      PromptSignalType.ERROR,
    ];
  }

  private static reactToStreamTransformer(): string[] {
    const {
      reactTo = [],
    } = StreamTransformer.disposition;
    return [
      ...reactTo,
      StreamTransformerSignalType.TRANSFORMED,
      StreamTransformerSignalType.ERROR,
    ];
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
      this.catalogBrowser(),
      this.catalogMemory(),
      this.catalogMaterial(),
      this.catalogPrompt(),
      this.catalogStreamTransformer(),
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

  private catalogMemory(): Cooky[number] {
    const disposition = this.createDisposition(
      Memory.disposition,
      Memory.AIM,
      MEMORY_CAPABILITY_ID,
    );
    return [
      Memory as unknown as CapabilityConstructor,
      disposition,
    ];
  }

  private catalogMaterial(): Cooky[number] {
    const disposition = this.createDisposition(
      Material.disposition,
      Material.AIM,
      MATERIAL_CAPABILITY_ID,
    );
    return [
      Material as unknown as CapabilityConstructor,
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

  private catalogStreamTransformer(): Cooky[number] {
    const disposition = this.createDisposition(
      StreamTransformer.disposition,
      StreamTransformer.AIM,
      STREAM_TRANSFORMER_CAPABILITY_ID,
    );
    return [
      StreamTransformer as unknown as CapabilityConstructor,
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
    this.requestMaterialDesign(payload);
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

  private requestMaterialDesign(payload: RenderPayload): void {
    const rootElementId =
      payload.rootElementId ??
      this.body?.rootElementId ??
      ROOT_ELEMENT_ID;
    const language =
      payload.language ??
      payload.specification?.language ??
      this.browserContext?.browser.language ??
      this.body?.language;
    const skeletonText =
      payload.skeletonText ??
      this.body?.skeletonText;
    const hasDeterministicComponents = Boolean(payload.components?.length);
    const customRootBox = payload.components?.find(
      (item) => item.id === rootElementId && item.component === 'box',
    );
    const rootSkeleton: ViewComponent = {
      ...ROOT_SKELETON_COMPONENT,
      ...customRootBox,
      id: rootElementId,
      ...(language && { language }),
      skeleton: hasDeterministicComponents ? false : true,
      ...(skeletonText && { skeletonText }),
    };
    this.pendingComponents = [];
    this.activeComponent = undefined;
    this.requestedComponents = hasDeterministicComponents
      ? payload.components
      : undefined;
    this.pendingRenderPayload = hasDeterministicComponents
      ? payload
      : undefined;
    this.awaitingRootSkeletonCreated = true;
    this.awaitingRootSkeletonCleared = false;
    this.streamCompleted = false;
    this.skeletonActive = !hasDeterministicComponents;
    this.fallbackApplied = false;
    this.hydratedFromMemory = false;
    this.viewRenderCompleted = false;
    this.awaitingBrowserForMaterial = !hasDeterministicComponents;
    const previousComponents = this.body?.components ?? [];
    for (const previous of previousComponents) {
      if (previous.id !== rootElementId && typeof document !== 'undefined') {
        document.getElementById(previous.id)?.remove();
      }
    }
    if (hasDeterministicComponents && payload.components) {
      const rootNode =
        typeof document !== 'undefined'
          ? document.getElementById(rootElementId)
          : null;
      if (rootNode) {
        rootNode.style.visibility = 'hidden';
      }
      this.pulseComponentRender(rootSkeleton);
    } else {
      this.updateDispositionBody({
        components: [
          rootSkeleton,
        ],
        intention:
          payload.intention ??
          payload.specification?.intention ??
          this.body?.intention,
        ...(language && { language }),
        limits:
          payload.limits ??
          payload.specification?.limits ??
          this.body?.limits,
        purpose:
          payload.purpose ??
          payload.specification?.purpose ??
          this.body?.purpose,
        rootElementId,
        ...(skeletonText && { skeletonText }),
        source: `${this.id}:render`,
        specification: payload.specification ?? this.body?.specification,
        title:
          payload.title ??
          payload.specification?.title ??
          this.body?.title,
      });
    }
  }

  private handleBrowserDetected(signal: Signal): void {
    const {
      value,
    } = signal;
    const context = this.extractPayload<BrowserContext>(value);
    if (context) {
      this.browserContext = context;
    }
    const detectedLanguage = context?.browser?.language;
    const currentLanguage = this.body?.language;
    const languageChanged = Boolean(
      detectedLanguage && detectedLanguage !== currentLanguage,
    );
    if (languageChanged && detectedLanguage) {
      this.updateDispositionBody({
        language: detectedLanguage,
        source: `${this.id}:browser-detected`,
      });
    } else if (this.awaitingBrowserForMaterial) {
      this.awaitingBrowserForMaterial = false;
      this.requestMemoryTemplate(detectedLanguage ?? currentLanguage);
    }
  }

  private requestMemoryTemplate(language?: string): void {
    this.pulse(
      MemorySignalType.GET,
      {
        intention: this.body?.intention,
        language: language ?? this.body?.language,
        limits: this.body?.limits,
        purpose: this.body?.purpose,
        rootElementId: this.body?.rootElementId ?? ROOT_ELEMENT_ID,
      },
      `${this.id}:${MEMORY_CAPABILITY_ID}`,
    );
  }

  private handleMemoryFound(signal: Signal): void {
    const {
      value,
    } = signal;
    const result = this.extractPayload<MemoryFoundResult>(value);
    const cachedComponents = result?.template?.components as
      | readonly ViewComponent[]
      | undefined;
    if (result?.hit && cachedComponents?.length) {
      this.hydratedFromMemory = true;
      this.hydrateComponents(cachedComponents);
    } else if (this.requestedComponents?.length) {
      const directComponents = this.requestedComponents;
      this.requestedComponents = undefined;
      this.hydrateComponents(directComponents);
    } else {
      const dimensions = this.resolveViewportDimensions(this.browserContext);
      this.pulse(
        MaterialSignalType.QUERY,
        {
          dimensions,
        },
        `${this.id}:${MATERIAL_CAPABILITY_ID}`,
      );
    }
  }

  private handleMemorySaved(): void {
    const rootElementId = this.body?.rootElementId ?? ROOT_ELEMENT_ID;
    this.revealRootAndEmitRendered(rootElementId);
  }

  private handleBrowserChanged(signal: Signal): void {
    const {
      value,
    } = signal;
    const context = this.extractPayload<BrowserContext>(value);
    if (context) {
      this.browserContext = context;
      const detectedLanguage = context.browser.language;
      if (detectedLanguage && detectedLanguage !== this.body?.language) {
        this.updateDispositionBody({
          language: detectedLanguage,
          source: `${this.id}:browser-changed`,
        });
      }
    }
  }

  private handleMaterialProvided(signal: Signal): void {
    const {
      value,
    } = signal;
    const model = this.extractPayload<MaterialModel>(value);
    const design = model
      ? {
          canonicalLayouts: model.canonicalLayouts,
          spatialPrinciples: model.spatialPrinciples,
          windowSizeRule: model.windowSizeRule,
        }
      : undefined;
    this.dispatchPromptStream(design);
  }

  private dispatchPromptStream(design?: Record<string, unknown>): void {
    const {
      intention = ViewUca.AIM,
      language = this.browserContext?.browser.language,
      limits = DEFAULT_LIMITS,
      purpose = ViewUca.purpose,
      rootElementId = ROOT_ELEMENT_ID,
      specification,
      webUcas = WEB_UCAS,
    } = this.body ?? {};
    const {
      logoSrc: _logoSrc,
      ...promptSpecification
    } = specification ?? {};
    const languageRule = language
      ? `Asignar los textos visibles de los componentes (heading, paragraph, action, status, chip, label) en el idioma configurado del navegador (${language})`
      : undefined;
    this.pulse(
      PromptSignalType.STREAM,
      {
        context: {
          browser: this.browserContext?.browser,
          design,
          language,
          rootElementId,
          specification: promptSpecification,
          webUcas,
        },
        intention,
        limits: [
          ...DEFAULT_LIMITS,
          ...(languageRule ? [languageRule] : []),
          ...limits,
        ],
        outputSchema: compositionSchema,
        purpose,
      },
      `${this.id}:${PROMPT_CAPABILITY_ID}`,
    );
  }

  private handlePromptStreamed(signal: Signal): void {
    const {
      value,
    } = signal;
    const {
      request,
      stream,
      streamId,
    } = this.extractPayload<PromptStreamResult>(value) ?? {};
    if (!stream) {
      this.handlePromptError();
    } else {
      this.pulse(
        StreamTransformerSignalType.TRANSFORM,
        {
          context: request?.context,
          maxAttempts: 0,
          mode: StreamTransformerMode.ITEMS,
          schema: streamComponentSchema,
          stream,
          streamId,
        },
        `${this.id}:${STREAM_TRANSFORMER_CAPABILITY_ID}`,
      );
    }
  }

  private async handleStreamTransformed(signal: Signal): Promise<void> {
    const {
      value,
    } = signal;
    const {
      stream,
    } =
      this.extractPayload<StreamTransformerResult<ViewComponent>>(value) ?? {};
    if (!stream) {
      this.handlePromptError();
    } else {
      try {
        const writable = this.createComponentWritable();
        await stream.pipeTo(writable);
        this.finalizeStream();
      } catch {
        this.handleStreamError();
      }
    }
  }

  private createComponentWritable(): WritableStream<ViewComponent> {
    return new WritableStream<ViewComponent>({
      write: (component) => {
        this.enqueueStreamedComponent(component);
      },
    });
  }

  private sanitizeStreamComponent(raw: ViewComponent): ViewComponent {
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
        skeleton: this.skeletonActive,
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

  private enqueueStreamedComponent(rawComponent: ViewComponent): void {
    const component = this.sanitizeStreamComponent(rawComponent);
    const {
      components = [],
      rootElementId = ROOT_ELEMENT_ID,
    } = this.body ?? {};
    const filtered = components.filter((item) => item.id !== component.id);
    if (!(component.id === rootElementId && component.component === 'box')) {
      this.pendingComponents.push(component);
    }
    this.updateDispositionBody({
      components: [
        ...filtered,
        component,
      ],
      source: `${this.id}:stream-component`,
    });
  }

  private finalizeStream(): void {
    this.streamCompleted = true;
    const {
      components = [],
      rootElementId = ROOT_ELEMENT_ID,
    } = this.body ?? {};
    const nonRootComponents = components.filter(
      (item) => item.id !== rootElementId,
    );
    if (nonRootComponents.length === 0) {
      this.applyFallbackComponents();
    } else if (!this.activeComponent && this.pendingComponents.length === 0) {
      this.completeViewRender();
    }
  }

  private handlePromptInferred(signal: Signal): void {
    const {
      value,
    } = signal;
    const result = this.extractPayload<InferResult>(value);
    const composition = result?.data as Composition | undefined;
    const components = composition?.components?.length
      ? composition.components
      : this.resolveFallbackComponents();
    this.hydrateComponents(components);
  }

  private handlePromptError(): void {
    this.streamCompleted = true;
    this.applyFallbackComponents();
  }

  private handleStreamError(): void {
    this.streamCompleted = true;
    const {
      components = [],
      rootElementId = ROOT_ELEMENT_ID,
    } = this.body ?? {};
    const nonRootComponents = components.filter(
      (item) => item.id !== rootElementId,
    );
    if (nonRootComponents.length === 0) {
      this.applyFallbackComponents();
    } else if (!this.activeComponent && this.pendingComponents.length === 0) {
      this.completeViewRender();
    }
  }

  private applyFallbackComponents(): void {
    if (!this.fallbackApplied) {
      this.fallbackApplied = true;
      this.hydrateComponents(this.resolveFallbackComponents());
    }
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
      this.sanitizeStreamComponent(component),
    );
    if (typeof document !== 'undefined') {
      const rootNode = document.getElementById(rootElementId);
      const existingNodes = rootNode?.querySelectorAll('[id]') ?? [];
      for (const node of Array.from(existingNodes)) {
        if (!node.classList.contains('uca-skeleton')) {
          node.remove();
        }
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
    this.streamCompleted = true;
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
      components = [],
      language,
      rootElementId = ROOT_ELEMENT_ID,
      source = this.id,
    } = this.body ?? {};
    switch (source) {
      case `${this.id}:render`: {
        const rootSkeleton = components.find(
          (item) => item.id === rootElementId && item.component === 'box',
        );
        if (rootSkeleton) {
          this.pulseComponentRender(rootSkeleton);
        }
        break;
      }
      case `${this.id}:browser-detected`: {
        if (this.awaitingBrowserForMaterial) {
          this.awaitingBrowserForMaterial = false;
          this.requestMemoryTemplate(language);
        } else if (this.skeletonActive && !this.body?.skeletonText && language) {
          this.pulse(
            UPDATE_SIGNALS.box,
            {
              elementId: rootElementId,
              language,
              skeleton: true,
            },
            `${this.id}:box${COMPONENT_SEPARATOR}${rootElementId}`,
          );
        }
        break;
      }
      case `${this.id}:browser-changed`: {
        if (this.skeletonActive && !this.body?.skeletonText && language) {
          this.pulse(
            UPDATE_SIGNALS.box,
            {
              elementId: rootElementId,
              language,
              skeleton: true,
            },
            `${this.id}:box${COMPONENT_SEPARATOR}${rootElementId}`,
          );
        }
        break;
      }
      case `${this.id}:components`:
      case `${this.id}:stream-component`: {
        if (!this.activeComponent && this.pendingComponents.length > 0) {
          this.renderNextComponent();
        }
        break;
      }
      default: {
        break;
      }
    }
  }

  private renderNextComponent(): void {
    const next = this.pendingComponents.shift();
    this.activeComponent = next;
    if (!next) {
      if (this.streamCompleted) {
        this.completeViewRender();
      }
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
      if (this.skeletonActive) {
        this.skeletonActive = false;
        this.awaitingRootSkeletonCleared = true;
        this.pulse(
          UPDATE_SIGNALS.box,
          {
            elementId: rootElementId,
            skeleton: false,
          },
          `${this.id}:box${COMPONENT_SEPARATOR}${rootElementId}`,
        );
      } else {
        this.finalizeRenderedState(rootElementId);
      }
    }
  }

  private finalizeRenderedState(rootElementId: string): void {
    const {
      components = [],
      intention,
      language = this.browserContext?.browser.language,
      limits,
      purpose,
      title,
    } = this.body ?? {};
    if (!this.hydratedFromMemory && components.length > 1) {
      this.pulse(
        MemorySignalType.SAVE,
        {
          components: components.map((item) =>
            item.id === rootElementId && item.component === 'box'
              ? { ...item, skeleton: false }
              : item,
          ),
          intention,
          language,
          limits,
          purpose,
          rootElementId,
          title,
        },
        `${this.id}:${MEMORY_CAPABILITY_ID}`,
      );
    } else {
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
      skeleton,
    } = component;
    const rootElementId = this.body?.rootElementId ?? ROOT_ELEMENT_ID;
    if (id === rootElementId && type === 'box' && skeleton === false) {
      this.skeletonActive = false;
    }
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
    const created = this.extractPayload<{ elementId?: string }>(value);
    const rootElementId = this.body?.rootElementId ?? ROOT_ELEMENT_ID;
    if (
      this.awaitingRootSkeletonCreated &&
      created?.elementId === rootElementId
    ) {
      this.awaitingRootSkeletonCreated = false;
      if (this.pendingRenderPayload?.components?.length) {
        const deterministicPayload = this.pendingRenderPayload;
        const deterministicComponents = deterministicPayload.components ?? [];
        this.pendingRenderPayload = undefined;
        this.hydrateComponents(deterministicComponents, deterministicPayload);
      } else {
        this.pulse(
          BrowserSignalType.DETECT,
          {},
          `${this.id}:${BROWSER_CAPABILITY_ID}`,
        );
      }
    } else if (
      this.activeComponent &&
      created?.elementId === this.activeComponent.id
    ) {
      this.activeComponent = undefined;
      this.renderNextComponent();
    } else if (
      (this.awaitingRootSkeletonCleared &&
        created?.elementId === rootElementId) ||
      (created?.elementId && this.updatingComponentIds.has(created.elementId))
    ) {
      this.handlePrimitiveUpdated(signal);
    }
  }

  private handlePrimitiveUpdated(signal: Signal): void {
    const {
      value,
    } = signal;
    const updated = this.extractPayload<{ elementId?: string }>(value);
    const rootElementId = this.body?.rootElementId ?? ROOT_ELEMENT_ID;
    if (updated?.elementId) {
      this.updatingComponentIds.delete(updated.elementId);
    }
    if (
      this.awaitingRootSkeletonCleared &&
      updated?.elementId === rootElementId
    ) {
      this.awaitingRootSkeletonCleared = false;
      this.finalizeRenderedState(rootElementId);
    } else if (updated?.elementId) {
      const matched = this.body?.components?.find(
        (item) => item.id === updated.elementId,
      );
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

  private resolveViewportDimensions(context?: BrowserContext): Dimensions {
    const viewport = context?.viewport ?? this.browserContext?.viewport;
    const width =
      viewport?.width ??
      (typeof window !== 'undefined' ? window.innerWidth || 1280 : 1280);
    const height =
      viewport?.height ??
      (typeof window !== 'undefined' ? window.innerHeight || 800 : 800);
    return {
      height,
      width,
    };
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
