import { Prompt } from '@nhiko/capability-prompt';
import {
  availabilityResultSchema as promptAvailabilityResultSchema,
  errorPayloadSchema as promptErrorPayloadSchema,
  inferPayloadSchema as promptInferPayloadSchema,
  inferResultSchema as promptInferResultSchema,
  preparePayloadSchema as promptPreparePayloadSchema,
} from '@nhiko/capability-prompt/schema';
import {
  DataType as PromptDataType,
  SignalType as PromptSignalType,
  type InferResult as PromptInferResult,
} from '@nhiko/capability-prompt/types';
import { Telemetry } from '@nhiko/capability-telemetry';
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
  ASSISTANT_NAME,
  buildPresentationLimits,
  DEFAULT_AIM_BODY,
  DEFAULT_AIM_DESCRIPTION,
  DEFAULT_CONTEXT,
  DEFAULT_IMAGINATION,
  DEFAULT_LANGUAGE,
  DEFAULT_LIMITS,
  DEFAULT_PURPOSE,
  DEFAULT_SYSTEM_INSTRUCTION,
  PROMPT_CAPABILITY_ID,
  resolveFallbackPresentation,
  TELEMETRY_CAPABILITY_ID,
} from './constants.mts';
import {
  assistantResponseSchema,
  bodySchema,
  errorPayloadSchema,
  interactPayloadSchema,
  introducePayloadSchema,
  preparePayloadSchema,
  presentedPayloadSchema,
  readyPayloadSchema,
  respondedPayloadSchema,
} from './schema.mts';
import {
  DataType,
  SignalType,
  type Body,
  type InteractPayload,
  type IntroducePayload,
  type PreparePayload,
  type PresentedPayload,
} from './types.mts';

export class AssistantUca extends Uca<Body> {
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
    reactTo: AssistantUca.resolveReactTo(),
    inputs: [
      {
        signal: DispositionSignal.INNERVATED,
        type: DataType.BODY,
        schema: bodySchema,
        description:
          'Iniciar el precalentamiento de la sesión de LanguageModel en segundo plano al activarse AssistantUca en el ámbito Offscreen',
        handler: AssistantUca.prototype.handleInnervated,
      },
      {
        signal: DispositionSignal.UPDATED,
        type: DataType.BODY,
        schema: bodySchema,
        description:
          'Despachar la señal de salida correspondiente (assistant.ready, assistant.presented o assistant.responded) una vez sincronizada la disposición',
        handler: AssistantUca.prototype.handleUpdated,
      },
      {
        signal: SignalType.PREPARE,
        type: DataType.PREPARE_PAYLOAD,
        schema: preparePayloadSchema,
        description:
          'Precalentar la sesión de LanguageModel y pre-generar en segundo plano la presentación inicial de Nhiko para que esté lista instantáneamente al pulsar Start',
        handler: AssistantUca.prototype.handlePrepare,
      },
      {
        signal: SignalType.INTRODUCE,
        type: DataType.INTRODUCE_PAYLOAD,
        schema: introducePayloadSchema,
        description:
          'Solicitar a la capacidad Prompt la inferencia inicial para que el asistente se presente como Nhiko devolviendo { speakText, actions }',
        handler: AssistantUca.prototype.handleIntroduce,
      },
      {
        signal: SignalType.INTERACT,
        type: DataType.INTERACT_PAYLOAD,
        schema: interactPayloadSchema,
        description:
          'Procesar el texto del usuario y generar la respuesta de Nhiko con { speakText, actions }',
        handler: AssistantUca.prototype.handleInteract,
      },
      {
        signal: PromptSignalType.AVAILABILITY,
        type: PromptDataType.AVAILABILITY_RESULT,
        schema: promptAvailabilityResultSchema,
        description:
          'Confirmar la disponibilidad y precalentamiento de la sesión de LanguageModel durante assistant.prepare y dejar lista la presentación inicial de Nhiko',
        handler: AssistantUca.prototype.handlePromptAvailability,
      },
      {
        signal: PromptSignalType.INFERRED,
        type: PromptDataType.INFER_RESULT,
        schema: promptInferResultSchema,
        description:
          'Recibir la respuesta estructurada { speakText, actions } generada por el modelo local desde la capacidad Prompt y actualizar la disposición',
        handler: AssistantUca.prototype.handlePromptInferred,
      },
      {
        signal: PromptSignalType.ERROR,
        type: PromptDataType.ERROR,
        schema: promptErrorPayloadSchema,
        description:
          'Aplicar la presentación de respaldo de Nhiko con { speakText, actions } si la capacidad Prompt falla o no está disponible',
        handler: AssistantUca.prototype.handlePromptError,
      },
    ],
    outputs: [
      {
        signal: PromptSignalType.PREPARE,
        type: PromptDataType.PREPARE_PAYLOAD,
        schema: promptPreparePayloadSchema,
        description:
          'Solicitar a la capacidad Prompt la creación y precalentamiento de la sesión de LanguageModel',
      },
      {
        signal: PromptSignalType.INFER,
        type: PromptDataType.INFER_PAYLOAD,
        schema: promptInferPayloadSchema,
        description:
          'Enviar la configuración ontológica de Nhiko y el esquema { speakText, actions } a la capacidad Prompt',
      },
      {
        signal: SignalType.READY,
        type: DataType.READY_PAYLOAD,
        schema: readyPayloadSchema,
        description:
          'Confirmar que el precalentamiento de la sesión y la presentación inicial de Nhiko están listos para habilitar el botón Start en OnboardingUca',
      },
      {
        signal: SignalType.PRESENTED,
        type: DataType.PRESENTED_PAYLOAD,
        schema: presentedPayloadSchema,
        description:
          'Emitir la presentación inicial de Nhiko con speakText (para speechSynth y PiP) y el array actions',
      },
      {
        signal: SignalType.RESPONDED,
        type: DataType.RESPONDED_PAYLOAD,
        schema: respondedPayloadSchema,
        description:
          'Emitir la respuesta de Nhiko ante una consulta del usuario con speakText y actions',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR_PAYLOAD,
        schema: errorPayloadSchema,
        description: 'Notificar un error ocurrido en AssistantUca',
      },
    ],
  };

  private activeLanguage: string = DEFAULT_LANGUAGE;
  private activeUserText?: string;
  private pendingMode: 'prepare' | 'introduce' | 'interact' = 'introduce';
  private cachedPresentation?: PresentedPayload;
  private preparingPresentation = false;

  private static isOffscreenScope(): boolean {
    return (
      typeof document !== 'undefined' &&
      Boolean(globalThis.location?.pathname?.endsWith('/engine/offscreen.html'))
    );
  }

  private static resolveReactTo(): string[] {
    let signals: string[] = [];
    if (AssistantUca.isOffscreenScope()) {
      const {
        reactTo: telemetryReactTo = [],
      } = Telemetry.disposition;
      const {
        reactTo: promptReactTo = [],
      } = Prompt.disposition;
      signals = [
        ...new Set([
          DispositionSignal.INNERVATED,
          DispositionSignal.UPDATED,
          SignalType.PREPARE,
          SignalType.INTRODUCE,
          SignalType.INTERACT,
          ...telemetryReactTo.filter((signal) => signal !== '*'),
          ...promptReactTo,
          PromptSignalType.AVAILABILITY,
          PromptSignalType.STREAMED,
          PromptSignalType.FIRST_CHUNK,
          PromptSignalType.INFERRED,
          PromptSignalType.ERROR,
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
      this.catalogPrompt(),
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

  private catalogPrompt(): Cooky[number] {
    const {
      imagination = DEFAULT_IMAGINATION,
      language = DEFAULT_LANGUAGE,
    } = this.body ?? {};
    const disposition = this.createDisposition(
      Prompt.disposition,
      Prompt.AIM,
      PROMPT_CAPABILITY_ID,
      {
        imagination,
        language,
        systemInstruction: DEFAULT_SYSTEM_INSTRUCTION,
      },
    );
    return [
      Prompt as unknown as CapabilityConstructor,
      disposition,
    ];
  }

  private handleInnervated(): void {
    if (AssistantUca.isOffscreenScope()) {
      const language = this.body?.language ?? DEFAULT_LANGUAGE;
      this.activeLanguage = language;
      if (!this.cachedPresentation && !this.preparingPresentation) {
        this.preparingPresentation = true;
        this.pendingMode = 'prepare';
        this.activeUserText = undefined;
        this.pulse(
          PromptSignalType.PREPARE,
          {
            outputSchema: assistantResponseSchema,
            systemInstruction: DEFAULT_SYSTEM_INSTRUCTION,
          },
          `${this.id}:${PROMPT_CAPABILITY_ID}`,
        );
      }
    }
  }

  private handleUpdated(): void {
    const {
      actions = [],
      heading,
      language = this.activeLanguage,
      presentation,
      source,
      speakText,
      status,
      userText,
    } = this.body ?? {};

    if (source === `${this.id}:self` && speakText) {
      const fallback = resolveFallbackPresentation(language);
      switch (status) {
        case 'prepare':
          this.pulse(SignalType.READY, {
            actions,
            heading: heading ?? fallback.heading,
            language,
            presentation: presentation ?? speakText,
            ready: true,
            speakText,
          });
          break;

        case 'interact':
          this.pulse(SignalType.RESPONDED, {
            actions,
            language,
            speakText,
            userText: userText ?? fallback.defaultUserText,
          });
          break;

        case 'introduce':
          this.pulse(SignalType.PRESENTED, {
            actions,
            heading: heading ?? fallback.heading,
            language,
            presentation: presentation ?? speakText,
            speakText,
            ...(userText !== undefined ? { userText } : {}),
          });
          break;

        default:
          break;
      }
    }
  }

  private handlePrepare(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<PreparePayload>(value);
    const language =
      payload?.language ?? this.body?.language ?? DEFAULT_LANGUAGE;
    this.activeLanguage = language;

    if (this.cachedPresentation) {
      if (this.cachedPresentation.language !== this.activeLanguage) {
        const fallback = resolveFallbackPresentation(this.activeLanguage);
        this.cachedPresentation = {
          actions: [...fallback.actions],
          heading: fallback.heading,
          language: this.activeLanguage,
          presentation: fallback.speakText,
          speakText: fallback.speakText,
        };
      }
      this.pulse(SignalType.READY, {
        actions: this.cachedPresentation.actions,
        heading: this.cachedPresentation.heading,
        language: this.activeLanguage,
        presentation: this.cachedPresentation.presentation,
        ready: true,
        speakText: this.cachedPresentation.speakText,
      });
    } else if (!this.preparingPresentation) {
      this.preparingPresentation = true;
      this.pendingMode = 'prepare';
      this.activeUserText = undefined;

      this.pulse(
        PromptSignalType.PREPARE,
        {
          outputSchema: assistantResponseSchema,
          systemInstruction: DEFAULT_SYSTEM_INSTRUCTION,
        },
        `${this.id}:${PROMPT_CAPABILITY_ID}`,
      );
    }
  }

  private handlePromptAvailability(signal: Signal): void {
    const isDirectReply = Boolean(
      signal.targetId &&
        (signal.targetId === this.id ||
          signal.targetId.endsWith(`:${this.id}`)),
    );
    if (
      isDirectReply &&
      this.preparingPresentation &&
      (this.pendingMode === 'prepare' || this.pendingMode === 'introduce')
    ) {
      this.preparingPresentation = false;
      const fallback = resolveFallbackPresentation(this.activeLanguage);
      const actions = [...fallback.actions];
      const userText = this.activeUserText;

      this.cachedPresentation = {
        actions,
        heading: fallback.heading,
        language: this.activeLanguage,
        presentation: fallback.speakText,
        speakText: fallback.speakText,
        ...(userText !== undefined ? { userText } : {}),
      };

      this.updateDispositionBody({
        actions,
        heading: fallback.heading,
        language: this.activeLanguage,
        presentation: fallback.speakText,
        source: `${this.id}:self`,
        speakText: fallback.speakText,
        status: this.pendingMode,
        ...(userText !== undefined ? { userText } : {}),
      });
    }
  }

  private handleIntroduce(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<IntroducePayload>(value);
    const language =
      payload?.language ?? this.body?.language ?? DEFAULT_LANGUAGE;
    const contextText =
      payload?.context ?? this.body?.context ?? DEFAULT_CONTEXT;
    const fallback = resolveFallbackPresentation(language);
    this.activeLanguage = language;
    this.activeUserText = payload?.userText;

    if (this.cachedPresentation) {
      if (this.cachedPresentation.language !== language) {
        this.cachedPresentation = {
          actions: [...fallback.actions],
          heading: fallback.heading,
          language,
          presentation: fallback.speakText,
          speakText: fallback.speakText,
        };
      }
      const readyPayload: PresentedPayload = {
        ...this.cachedPresentation,
        ...(this.activeUserText !== undefined
          ? { userText: this.activeUserText }
          : {}),
      };
      this.pulse(SignalType.PRESENTED, readyPayload);
    } else if (this.preparingPresentation) {
      this.pendingMode = 'introduce';
    } else {
      this.pendingMode = 'introduce';
      const limits = buildPresentationLimits(language);

      this.pulse(
        PromptSignalType.INFER,
        {
          context: {
            assistantName: ASSISTANT_NAME,
            environment: '100% local on-device browser extension',
            language,
            role: 'Personal real estate advisor (asesor inmobiliario personal)',
            situation: contextText,
            userText: this.activeUserText ?? fallback.defaultUserText,
          },
          imagination: this.body?.imagination ?? DEFAULT_IMAGINATION,
          intention: this.disposition.aim.description,
          limits,
          outputSchema: assistantResponseSchema,
          purpose: this.purpose,
          systemInstruction: DEFAULT_SYSTEM_INSTRUCTION,
        },
        `${this.id}:${PROMPT_CAPABILITY_ID}`,
      );
    }
  }

  private handleInteract(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<InteractPayload>(value);
    if (payload?.userText) {
      const language =
        payload.language ?? this.body?.language ?? this.activeLanguage;
      this.preparingPresentation = false;
      this.activeLanguage = language;
      this.activeUserText = payload.userText;
      this.pendingMode = 'interact';
      const limits = buildPresentationLimits(language);

      this.pulse(
        PromptSignalType.INFER,
        {
          context: {
            assistantName: ASSISTANT_NAME,
            environment: '100% local on-device browser extension',
            language,
            role: 'Personal real estate advisor (asesor inmobiliario personal)',
            situation:
              payload.context ??
              'Consulta directa del usuario en la ventana Picture-in-Picture',
            userText: payload.userText,
          },
          imagination: this.body?.imagination ?? DEFAULT_IMAGINATION,
          intention:
            'Responder con calma, rigor y empatía a la consulta del usuario en speakText e indicar en actions las acciones que Nhiko debe realizar',
          limits,
          outputSchema: assistantResponseSchema,
          purpose: this.purpose,
          systemInstruction: DEFAULT_SYSTEM_INSTRUCTION,
        },
        `${this.id}:${PROMPT_CAPABILITY_ID}`,
      );
    }
  }

  private handlePromptInferred(signal: Signal): void {
    const {
      value,
    } = signal;
    const result = this.extractPayload<PromptInferResult>(value);
    const parsed = assistantResponseSchema.safeParse(result?.data);
    this.preparingPresentation = false;
    const fallback = resolveFallbackPresentation(this.activeLanguage);
    const speakText = parsed.success
      ? parsed.data.speakText
      : fallback.speakText;
    const actions =
      parsed.success && parsed.data.actions.length > 0
        ? parsed.data.actions
        : [...fallback.actions];
    const userText = this.activeUserText;

    const presentedPayload: PresentedPayload = {
      actions,
      heading: fallback.heading,
      language: this.activeLanguage,
      presentation: speakText,
      speakText,
      ...(userText !== undefined ? { userText } : {}),
    };
    this.cachedPresentation = presentedPayload;

    this.updateDispositionBody({
      actions,
      heading: fallback.heading,
      language: this.activeLanguage,
      presentation: speakText,
      source: `${this.id}:self`,
      speakText,
      status: this.pendingMode,
      ...(userText !== undefined ? { userText } : {}),
    });
  }

  private handlePromptError(_signal: Signal): void {
    this.preparingPresentation = false;
    const fallback = resolveFallbackPresentation(this.activeLanguage);
    const actions = [...fallback.actions];
    const userText = this.activeUserText;

    this.cachedPresentation = {
      actions,
      heading: fallback.heading,
      language: this.activeLanguage,
      presentation: fallback.speakText,
      speakText: fallback.speakText,
      ...(userText !== undefined ? { userText } : {}),
    };

    this.updateDispositionBody({
      actions,
      heading: fallback.heading,
      language: this.activeLanguage,
      presentation: fallback.speakText,
      source: `${this.id}:self`,
      speakText: fallback.speakText,
      status: this.pendingMode,
      ...(userText !== undefined ? { userText } : {}),
    });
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
