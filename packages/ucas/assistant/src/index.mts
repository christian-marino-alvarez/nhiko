import { Prompt } from '@nhiko/capability-prompt';
import {
  errorPayloadSchema as promptErrorPayloadSchema,
  inferPayloadSchema as promptInferPayloadSchema,
  inferResultSchema as promptInferResultSchema,
  preparePayloadSchema as promptPreparePayloadSchema,
} from '@nhiko/capability-prompt/schema';
import {
  DataType as PromptDataType,
  SignalType as PromptSignalType,
  type ErrorPayload as PromptErrorPayload,
  type InferResult as PromptInferResult,
} from '@nhiko/capability-prompt/types';
import { Telemetry } from '@nhiko/capability-telemetry';
import {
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
        signal: PromptSignalType.INFERRED,
        type: PromptDataType.INFER_RESULT,
        schema: promptInferResultSchema,
        description:
          'Recibir la respuesta estructurada { speakText, actions } generada por el modelo local desde la capacidad Prompt y emitir assistant.presented / assistant.responded',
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

  private static isDomScope(): boolean {
    return typeof document !== 'undefined';
  }

  private static resolveReactTo(): string[] {
    if (!AssistantUca.isDomScope()) {
      return [];
    }
    const {
      reactTo: telemetryReactTo = [],
    } = Telemetry.disposition;
    const {
      reactTo: promptReactTo = [],
    } = Prompt.disposition;
    const signals = [
      SignalType.PREPARE,
      SignalType.INTRODUCE,
      SignalType.INTERACT,
      ...telemetryReactTo.filter((signal) => signal !== '*'),
      ...promptReactTo,
      PromptSignalType.INFERRED,
      PromptSignalType.ERROR,
    ];
    return [...new Set(signals)];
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

  private handlePrepare(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<PreparePayload>(value);
    const language =
      payload?.language ?? this.body?.language ?? DEFAULT_LANGUAGE;
    this.activeLanguage = language;
    if (this.cachedPresentation) {
      this.pulse(SignalType.READY, {
        language: this.activeLanguage,
        ready: true,
      });
      return;
    }
    if (this.preparingPresentation) {
      return;
    }
    this.preparingPresentation = true;
    this.pendingMode = 'prepare';
    const fallback = resolveFallbackPresentation(language);
    this.activeUserText = fallback.defaultUserText;
    const limits = buildPresentationLimits(language);

    this.pulse(
      PromptSignalType.INFER,
      {
        context: {
          assistantName: ASSISTANT_NAME,
          environment: '100% local on-device browser extension',
          language,
          role: 'Personal real estate advisor (asesor inmobiliario personal)',
          situation: DEFAULT_CONTEXT,
          userText: this.activeUserText,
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
    this.activeUserText = payload?.userText ?? fallback.defaultUserText;

    if (this.cachedPresentation) {
      const readyPayload: PresentedPayload = {
        ...this.cachedPresentation,
        userText: this.activeUserText,
      };
      this.pulse(SignalType.PRESENTED, readyPayload);
      return;
    }

    if (this.preparingPresentation) {
      this.pendingMode = 'introduce';
      return;
    }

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
          userText: this.activeUserText,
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

  private handleInteract(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<InteractPayload>(value);
    if (!payload?.userText) {
      return;
    }
    const language =
      payload.language ?? this.body?.language ?? this.activeLanguage;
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
          situation: payload.context ?? 'Consulta directa del usuario en la ventana Picture-in-Picture',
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

  private handlePromptInferred(signal: Signal): void {
    const {
      value,
    } = signal;
    const result = this.extractPayload<PromptInferResult>(value);
    const parsed = assistantResponseSchema.safeParse(result?.data);
    this.preparingPresentation = false;
    if (!parsed.success) {
      if (this.pendingMode === 'prepare') {
        const fallback = resolveFallbackPresentation(this.activeLanguage);
        this.cachedPresentation = {
          actions: [...fallback.actions],
          heading: fallback.heading,
          language: this.activeLanguage,
          presentation: fallback.speakText,
          speakText: fallback.speakText,
          userText: this.activeUserText ?? fallback.defaultUserText,
        };
        this.pulse(SignalType.READY, {
          language: this.activeLanguage,
          ready: true,
        });
        return;
      }
      this.emitFallbackPresentation(this.activeLanguage);
      return;
    }
    const fallback = resolveFallbackPresentation(this.activeLanguage);
    const {
      speakText,
      actions,
    } = parsed.data;
    const normalizedActions =
      actions.length > 0 ? actions : [...fallback.actions];
    const userText = this.activeUserText ?? fallback.defaultUserText;

    const presentedPayload: PresentedPayload = {
      actions: normalizedActions,
      heading: fallback.heading,
      language: this.activeLanguage,
      presentation: speakText,
      speakText,
      userText,
    };
    this.cachedPresentation = presentedPayload;

    this.updateDispositionBody({
      actions: normalizedActions,
      heading: fallback.heading,
      language: this.activeLanguage,
      presentation: speakText,
      speakText,
      userText,
    });

    if (this.pendingMode === 'prepare') {
      this.pulse(SignalType.READY, {
        language: this.activeLanguage,
        ready: true,
      });
      return;
    }

    if (this.pendingMode === 'interact') {
      this.pulse(SignalType.RESPONDED, {
        actions: normalizedActions,
        language: this.activeLanguage,
        speakText,
        userText,
      });
      return;
    }

    this.pulse(SignalType.PRESENTED, presentedPayload);
  }

  private handlePromptError(signal: Signal): void {
    this.preparingPresentation = false;
    const {
      value,
    } = signal;
    const errorPayload = this.extractPayload<PromptErrorPayload>(value);
    if (errorPayload?.error) {
      this.pulse(SignalType.ERROR, {
        context: errorPayload.context,
        error: errorPayload.error,
      });
    }
    if (this.pendingMode === 'prepare') {
      const fallback = resolveFallbackPresentation(this.activeLanguage);
      this.cachedPresentation = {
        actions: [...fallback.actions],
        heading: fallback.heading,
        language: this.activeLanguage,
        presentation: fallback.speakText,
        speakText: fallback.speakText,
        userText: this.activeUserText ?? fallback.defaultUserText,
      };
      this.pulse(SignalType.READY, {
        language: this.activeLanguage,
        ready: true,
      });
      return;
    }
    this.emitFallbackPresentation(this.activeLanguage);
  }

  private emitFallbackPresentation(language?: string): void {
    const resolvedLanguage = language ?? this.activeLanguage ?? DEFAULT_LANGUAGE;
    const fallback = resolveFallbackPresentation(resolvedLanguage);
    const actions = [...fallback.actions];
    const userText = this.activeUserText ?? fallback.defaultUserText;
    this.updateDispositionBody({
      actions,
      heading: fallback.heading,
      language: resolvedLanguage,
      presentation: fallback.speakText,
      speakText: fallback.speakText,
      userText,
    });
    this.pulse(SignalType.PRESENTED, {
      actions,
      heading: fallback.heading,
      language: resolvedLanguage,
      presentation: fallback.speakText,
      speakText: fallback.speakText,
      userText,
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
