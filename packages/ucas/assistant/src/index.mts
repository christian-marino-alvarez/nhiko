import { Prompt } from '@nhiko/capability-prompt';
import {
  availabilityResultSchema as promptAvailabilityResultSchema,
  errorPayloadSchema as promptErrorPayloadSchema,
  inferPayloadSchema as promptInferPayloadSchema,
  inferResultSchema as promptInferResultSchema,
  preparePayloadSchema as promptPreparePayloadSchema,
  streamResultSchema as promptStreamResultSchema,
} from '@nhiko/capability-prompt/schema';
import {
  DataType as PromptDataType,
  SignalType as PromptSignalType,
  type InferResult as PromptInferResult,
  type StreamResult as PromptStreamResult,
} from '@nhiko/capability-prompt/types';
import { SpeechRecognition } from '@nhiko/capability-speech-recognition';
import {
  errorPayloadSchema as speechRecognitionErrorPayloadSchema,
  startPayloadSchema as speechRecognitionStartPayloadSchema,
  statusPayloadSchema as speechRecognitionStatusPayloadSchema,
  stopPayloadSchema as speechRecognitionStopPayloadSchema,
  transcriptPayloadSchema as speechRecognitionTranscriptPayloadSchema,
} from '@nhiko/capability-speech-recognition/schema';
import {
  DataType as SpeechRecognitionDataType,
  SignalType as SpeechRecognitionSignalType,
  type StatusPayload as SpeechRecognitionStatusPayload,
  type TranscriptPayload as SpeechRecognitionTranscriptPayload,
} from '@nhiko/capability-speech-recognition/types';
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
  SPEECH_RECOGNITION_CAPABILITY_ID,
  TELEMETRY_CAPABILITY_ID,
} from './constants.mts';
import {
  assistantResponseSchema,
  bodySchema,
  errorPayloadSchema,
  interactPayloadSchema,
  introducePayloadSchema,
  listeningPayloadSchema,
  listenPayloadSchema,
  preparePayloadSchema,
  presentedPayloadSchema,
  readyPayloadSchema,
  respondedPayloadSchema,
  stopListeningPayloadSchema,
} from './schema.mts';
import {
  DataType,
  SignalType,
  type Body,
  type InteractPayload,
  type IntroducePayload,
  type ListenPayload,
  type PreparePayload,
  type PresentedPayload,
  type StopListeningPayload,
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
        signal: SignalType.LISTEN,
        type: DataType.LISTEN_PAYLOAD,
        schema: listenPayloadSchema,
        description:
          'Iniciar la escucha de la voz del participante mediante SpeechRecognition',
        handler: AssistantUca.prototype.handleListen,
      },
      {
        signal: SignalType.STOP_LISTENING,
        type: DataType.STOP_LISTENING_PAYLOAD,
        schema: stopListeningPayloadSchema,
        description:
          'Detener la escucha de la voz del participante en SpeechRecognition',
        handler: AssistantUca.prototype.handleStopListening,
      },
      {
        signal: SpeechRecognitionSignalType.STARTED,
        type: SpeechRecognitionDataType.STATUS_PAYLOAD,
        schema: speechRecognitionStatusPayloadSchema,
        description:
          'Confirmar que SpeechRecognition está escuchando activamente al participante',
        handler: AssistantUca.prototype.handleSpeechRecognitionStarted,
      },
      {
        signal: SpeechRecognitionSignalType.TRANSCRIPT,
        type: SpeechRecognitionDataType.TRANSCRIPT_PAYLOAD,
        schema: speechRecognitionTranscriptPayloadSchema,
        description:
          'Recibir la transcripción de voz del participante desde SpeechRecognition y lanzar la respuesta de Nhiko en streaming cuando es final',
        handler: AssistantUca.prototype.handleSpeechRecognitionTranscript,
      },
      {
        signal: SpeechRecognitionSignalType.STOPPED,
        type: SpeechRecognitionDataType.STATUS_PAYLOAD,
        schema: speechRecognitionStatusPayloadSchema,
        description:
          'Confirmar que SpeechRecognition ha detenido la escucha del participante',
        handler: AssistantUca.prototype.handleSpeechRecognitionStopped,
      },
      {
        signal: SpeechRecognitionSignalType.ERROR,
        type: SpeechRecognitionDataType.ERROR_PAYLOAD,
        schema: speechRecognitionErrorPayloadSchema,
        description:
          'Gestionar errores emitidos por SpeechRecognition durante la escucha del participante',
        handler: AssistantUca.prototype.handleSpeechRecognitionError,
      },
      {
        signal: PromptSignalType.AVAILABILITY,
        type: PromptDataType.AVAILABILITY_RESULT,
        schema: promptAvailabilityResultSchema,
        description:
          'Confirmar la disponibilidad y precalentamiento de la sesión de LanguageModel durante assistant.prepare y disparar la generación en streaming de la presentación inicial de Nhiko',
        handler: AssistantUca.prototype.handlePromptAvailability,
      },
      {
        signal: PromptSignalType.STREAMED,
        type: PromptDataType.STREAM_RESULT,
        schema: promptStreamResultSchema,
        description:
          'Consumir en streaming el ReadableStream<string> de la capacidad Prompt para leer progresivamente la respuesta de Nhiko ({ speakText, actions })',
        handler: AssistantUca.prototype.handlePromptStreamed,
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
        signal: PromptSignalType.STREAM,
        type: PromptDataType.INFER_PAYLOAD,
        schema: promptInferPayloadSchema,
        description:
          'Solicitar a la capacidad Prompt la generación en streaming de la respuesta de Nhiko con el esquema { speakText, actions }',
      },
      {
        signal: PromptSignalType.INFER,
        type: PromptDataType.INFER_PAYLOAD,
        schema: promptInferPayloadSchema,
        description:
          'Enviar la configuración ontológica de Nhiko y el esquema { speakText, actions } a la capacidad Prompt',
      },
      {
        signal: SpeechRecognitionSignalType.START,
        type: SpeechRecognitionDataType.START_PAYLOAD,
        schema: speechRecognitionStartPayloadSchema,
        description:
          'Solicitar a SpeechRecognition iniciar la escucha de la voz del participante',
      },
      {
        signal: SpeechRecognitionSignalType.STOP,
        type: SpeechRecognitionDataType.STOP_PAYLOAD,
        schema: speechRecognitionStopPayloadSchema,
        description:
          'Solicitar a SpeechRecognition detener la escucha de la voz del participante',
      },
      {
        signal: SignalType.LISTENING,
        type: DataType.LISTENING_PAYLOAD,
        schema: listeningPayloadSchema,
        description:
          'Notificar el estado activo de escucha de voz del participante',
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

  private static isActiveScope(): boolean {
    const hasDocument = typeof document !== 'undefined';
    const isExtensionProtocol = Boolean(
      globalThis.location?.protocol?.endsWith('-extension:'),
    );
    return hasDocument && isExtensionProtocol;
  }

  private static resolveReactTo(): string[] {
    let signals: string[] = [];
    if (AssistantUca.isActiveScope()) {
      const {
        reactTo: telemetryReactTo = [],
      } = Telemetry.disposition;
      const {
        reactTo: promptReactTo = [],
      } = Prompt.disposition;
      const {
        reactTo: speechRecognitionReactTo = [],
      } = SpeechRecognition.disposition;
      if (AssistantUca.isOffscreenScope()) {
        signals = [
          ...new Set([
            DispositionSignal.INNERVATED,
            DispositionSignal.UPDATED,
            SignalType.PREPARE,
            SignalType.INTRODUCE,
            SignalType.INTERACT,
            SignalType.LISTEN,
            SignalType.STOP_LISTENING,
            ...telemetryReactTo.filter((signal) => signal !== '*'),
            ...promptReactTo,
            PromptSignalType.AVAILABILITY,
            PromptSignalType.STREAMED,
            PromptSignalType.FIRST_CHUNK,
            PromptSignalType.INFERRED,
            PromptSignalType.ERROR,
            ...speechRecognitionReactTo,
            SpeechRecognitionSignalType.STARTED,
            SpeechRecognitionSignalType.TRANSCRIPT,
            SpeechRecognitionSignalType.STOPPED,
            SpeechRecognitionSignalType.ERROR,
          ]),
        ];
      } else {
        signals = [
          ...new Set([
            SignalType.LISTEN,
            SignalType.STOP_LISTENING,
            ...telemetryReactTo.filter((signal) => signal !== '*'),
            ...speechRecognitionReactTo,
            SpeechRecognitionSignalType.STARTED,
            SpeechRecognitionSignalType.TRANSCRIPT,
            SpeechRecognitionSignalType.STOPPED,
            SpeechRecognitionSignalType.ERROR,
          ]),
        ];
      }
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
      this.catalogSpeechRecognition(),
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

  private catalogSpeechRecognition(): Cooky[number] {
    const {
      language = DEFAULT_LANGUAGE,
    } = this.body ?? {};
    const disposition = this.createDisposition(
      SpeechRecognition.disposition,
      SpeechRecognition.AIM,
      SPEECH_RECOGNITION_CAPABILITY_ID,
      {
        lang: language,
      },
    );
    return [
      SpeechRecognition as unknown as CapabilityConstructor,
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
      const language = this.activeLanguage;
      const contextText = this.body?.context ?? DEFAULT_CONTEXT;
      const fallback = resolveFallbackPresentation(language);
      const limits = buildPresentationLimits(language);

      this.pulse(
        PromptSignalType.STREAM,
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
        PromptSignalType.STREAM,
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
    if (payload?.userText && AssistantUca.isOffscreenScope()) {
      const language =
        payload.language ?? this.body?.language ?? this.activeLanguage;
      this.preparingPresentation = false;
      this.activeLanguage = language;
      this.activeUserText = payload.userText;
      this.pendingMode = 'interact';
      const limits = buildPresentationLimits(language);

      this.pulse(
        PromptSignalType.STREAM,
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

  private handleListen(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<ListenPayload>(value);
    const language =
      payload?.language ?? this.body?.language ?? this.activeLanguage;
    this.activeLanguage = language;

    this.pulse(
      SpeechRecognitionSignalType.START,
      {
        ...(payload?.continuous !== undefined && {
          continuous: payload.continuous,
        }),
        ...(payload?.interimResults !== undefined && {
          interimResults: payload.interimResults,
        }),
        lang: language,
      },
      `${this.id}:${SPEECH_RECOGNITION_CAPABILITY_ID}`,
    );
  }

  private handleStopListening(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<StopListeningPayload>(value);

    this.pulse(
      SpeechRecognitionSignalType.STOP,
      {
        ...(payload?.abort !== undefined && { abort: payload.abort }),
      },
      `${this.id}:${SPEECH_RECOGNITION_CAPABILITY_ID}`,
    );
  }

  private handleSpeechRecognitionStarted(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<SpeechRecognitionStatusPayload>(value);

    this.pulse(SignalType.LISTENING, {
      language: payload?.lang ?? this.activeLanguage,
      listening: true,
    });
  }

  private handleSpeechRecognitionStopped(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<SpeechRecognitionStatusPayload>(value);

    this.pulse(SignalType.LISTENING, {
      language: payload?.lang ?? this.activeLanguage,
      listening: false,
    });
  }

  private handleSpeechRecognitionTranscript(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload =
      this.extractPayload<SpeechRecognitionTranscriptPayload>(value);
    const transcript = payload?.transcript?.trim() ?? '';
    if (payload?.isFinal && transcript) {
      const language = this.activeLanguage;
      this.activeUserText = transcript;
      if (AssistantUca.isOffscreenScope()) {
        this.preparingPresentation = false;
        this.pendingMode = 'interact';
        const limits = buildPresentationLimits(language);

        this.pulse(
          PromptSignalType.STREAM,
          {
            context: {
              assistantName: ASSISTANT_NAME,
              environment: '100% local on-device browser extension',
              language,
              role: 'Personal real estate advisor (asesor inmobiliario personal)',
              situation:
                'El participante acaba de hablar por voz y solicita asistencia inmobiliaria a Nhiko',
              userText: transcript,
            },
            imagination: this.body?.imagination ?? DEFAULT_IMAGINATION,
            intention:
              'Responder con calma, rigor y empatía a lo que el participante acaba de decir por voz en speakText e indicar en actions las acciones que Nhiko debe realizar',
            limits,
            outputSchema: assistantResponseSchema,
            purpose: this.purpose,
            systemInstruction: DEFAULT_SYSTEM_INSTRUCTION,
          },
          `${this.id}:${PROMPT_CAPABILITY_ID}`,
        );
      } else {
        this.pulse(SignalType.INTERACT, {
          context:
            'El participante acaba de hablar por voz y solicita asistencia inmobiliaria a Nhiko',
          language,
          userText: transcript,
        });
      }
    }
  }

  private handleSpeechRecognitionError(_signal: Signal): void {
    this.pulse(SignalType.LISTENING, {
      language: this.activeLanguage,
      listening: false,
    });
  }

  private async handlePromptStreamed(signal: Signal): Promise<void> {
    const {
      value,
    } = signal;
    const result = this.extractPayload<PromptStreamResult>(value);
    const stream = result?.stream;
    if (stream instanceof ReadableStream) {
      const reader = stream.getReader();
      let accumulated = '';
      let streamFailed = false;
      try {
        let reading = true;
        while (reading) {
          const { done, value: chunk } = await reader.read();
          if (done) {
            reading = false;
          } else if (chunk) {
            accumulated += String(chunk);
          }
        }
      } catch {
        streamFailed = true;
      } finally {
        try {
          reader.releaseLock();
        } catch {
          // Ignore lock release errors
        }
      }

      if (streamFailed || !accumulated.trim()) {
        this.applyFallbackResponse();
      } else {
        this.finalizeStreamedResponse(accumulated);
      }
    } else {
      this.applyFallbackResponse();
    }
  }

  private finalizeStreamedResponse(rawOutput: string): void {
    const cleaned = rawOutput
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(cleaned);
    } catch {
      parsedJson = undefined;
    }
    const parsed = assistantResponseSchema.safeParse(parsedJson);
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

  private applyFallbackResponse(): void {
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
    this.applyFallbackResponse();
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
