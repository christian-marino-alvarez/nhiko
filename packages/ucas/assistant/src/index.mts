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
  type TranscriptDelta as SpeechRecognitionTranscriptDelta,
  type TranscriptPayload as SpeechRecognitionTranscriptPayload,
} from '@nhiko/capability-speech-recognition/types';
import { SpeechSynthesis } from '@nhiko/capability-speech-synthesis';
import {
  errorPayloadSchema as speechSynthesisErrorPayloadSchema,
  speakPayloadSchema as speechSynthesisSpeakPayloadSchema,
  statusPayloadSchema as speechSynthesisStatusPayloadSchema,
  stopPayloadSchema as speechSynthesisStopPayloadSchema,
  streamPayloadSchema as speechSynthesisStreamPayloadSchema,
} from '@nhiko/capability-speech-synthesis/schema';
import {
  DataType as SpeechSynthesisDataType,
  SignalType as SpeechSynthesisSignalType,
} from '@nhiko/capability-speech-synthesis/types';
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
  resolveBrowserLanguage,
  resolveFallbackPresentation,
  SPEECH_RECOGNITION_CAPABILITY_ID,
  SPEECH_SYNTHESIS_CAPABILITY_ID,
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
          'Iniciar la escucha de la voz del participante mediante SpeechRecognition y conectar su ReadableStream de deltas con Prompt',
        handler: AssistantUca.prototype.handleListen,
      },
      {
        signal: SignalType.STOP_LISTENING,
        type: DataType.STOP_LISTENING_PAYLOAD,
        schema: stopListeningPayloadSchema,
        description:
          'Detener la escucha de la voz del participante en SpeechRecognition y cancelar la síntesis de voz activa',
        handler: AssistantUca.prototype.handleStopListening,
      },
      {
        signal: SpeechRecognitionSignalType.STARTED,
        type: SpeechRecognitionDataType.STATUS_PAYLOAD,
        schema: speechRecognitionStatusPayloadSchema,
        description:
          'Confirmar que SpeechRecognition está escuchando y conectar su ReadableStream<TranscriptDelta> al WritableStream hacia Prompt',
        handler: AssistantUca.prototype.handleSpeechRecognitionStarted,
      },
      {
        signal: SpeechRecognitionSignalType.TRANSCRIPT,
        type: SpeechRecognitionDataType.TRANSCRIPT_PAYLOAD,
        schema: speechRecognitionTranscriptPayloadSchema,
        description:
          'Recibir deltas de transcripción de voz del participante desde SpeechRecognition cuando no existe consumo directo por ReadableStream',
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
        signal: SpeechSynthesisSignalType.STARTED,
        type: SpeechSynthesisDataType.STATUS_PAYLOAD,
        schema: speechSynthesisStatusPayloadSchema,
        description:
          'Confirmar que SpeechSynthesis ha iniciado la locución en streaming de speakText',
        handler: AssistantUca.prototype.handleSpeechSynthesisStarted,
      },
      {
        signal: SpeechSynthesisSignalType.SPOKEN,
        type: SpeechSynthesisDataType.STATUS_PAYLOAD,
        schema: speechSynthesisStatusPayloadSchema,
        description:
          'Confirmar que SpeechSynthesis ha completado la locución de speakText y reanudar la escucha si procede',
        handler: AssistantUca.prototype.handleSpeechSynthesisSpoken,
      },
      {
        signal: SpeechSynthesisSignalType.STOPPED,
        type: SpeechSynthesisDataType.STATUS_PAYLOAD,
        schema: speechSynthesisStatusPayloadSchema,
        description:
          'Confirmar que SpeechSynthesis ha detenido la locución activa',
        handler: AssistantUca.prototype.handleSpeechSynthesisStopped,
      },
      {
        signal: SpeechSynthesisSignalType.ERROR,
        type: SpeechSynthesisDataType.ERROR_PAYLOAD,
        schema: speechSynthesisErrorPayloadSchema,
        description:
          'Gestionar errores emitidos por SpeechSynthesis durante la locución',
        handler: AssistantUca.prototype.handleSpeechSynthesisError,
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
          'Consumir en streaming el ReadableStream<string> de la capacidad Prompt transformando speakText en un ReadableStream de deltas hacia SpeechSynthesis',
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
          'Enviar deltas de voz (isLast: false) o solicitar la generación en streaming de la respuesta de Nhiko (isLast: true) con el esquema { speakText, actions }',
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
          'Solicitar a SpeechRecognition iniciar la escucha y el ReadableStream de transcripciones',
      },
      {
        signal: SpeechRecognitionSignalType.STOP,
        type: SpeechRecognitionDataType.STOP_PAYLOAD,
        schema: speechRecognitionStopPayloadSchema,
        description:
          'Solicitar a SpeechRecognition detener la escucha de la voz del participante',
      },
      {
        signal: SpeechSynthesisSignalType.SPEAK,
        type: SpeechSynthesisDataType.SPEAK_PAYLOAD,
        schema: speechSynthesisSpeakPayloadSchema,
        description:
          'Solicitar a SpeechSynthesis pronunciar un texto completo de Nhiko',
      },
      {
        signal: SpeechSynthesisSignalType.STREAM,
        type: SpeechSynthesisDataType.STREAM_PAYLOAD,
        schema: speechSynthesisStreamPayloadSchema,
        description:
          'Entregar a SpeechSynthesis un ReadableStream<string> con los deltas de speakText extraídos en vivo desde Prompt',
      },
      {
        signal: SpeechSynthesisSignalType.STOP,
        type: SpeechSynthesisDataType.STOP_PAYLOAD,
        schema: speechSynthesisStopPayloadSchema,
        description:
          'Solicitar a SpeechSynthesis detener inmediatamente cualquier locución activa',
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

  private activeLanguage: string = resolveBrowserLanguage();
  private activeUserText?: string;
  private pendingMode: 'prepare' | 'introduce' | 'interact' = 'introduce';
  private cachedPresentation?: PresentedPayload;
  private preparingPresentation = false;
  private activePromptGenerationId = 0;
  private consumingTranscriptStream = false;
  private shouldResumeListeningAfterSpeech = false;
  private isSpeaking = false;
  private isProcessingTurn = false;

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
    if (AssistantUca.isActiveScope() && AssistantUca.isOffscreenScope()) {
      const {
        reactTo: telemetryReactTo = [],
      } = Telemetry.disposition;
      const {
        reactTo: promptReactTo = [],
      } = Prompt.disposition;
      const {
        reactTo: speechRecognitionReactTo = [],
      } = SpeechRecognition.disposition;
      const {
        reactTo: speechSynthesisReactTo = [],
      } = SpeechSynthesis.disposition;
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
          ...speechSynthesisReactTo,
          SpeechSynthesisSignalType.STARTED,
          SpeechSynthesisSignalType.SPOKEN,
          SpeechSynthesisSignalType.STOPPED,
          SpeechSynthesisSignalType.ERROR,
        ]),
      ];
    }
    return signals;
  }

  private static extractPartialSpeakText(rawJsonBuffer: string): {
    text: string;
    completed: boolean;
  } {
    const keyMatch = /"speakText"\s*:\s*"/.exec(rawJsonBuffer);
    let extracted = '';
    let completed = false;
    if (keyMatch) {
      const startIdx = keyMatch.index + keyMatch[0].length;
      let decoded = '';
      let index = startIdx;
      let closed = false;
      while (index < rawJsonBuffer.length && !closed) {
        const ch = rawJsonBuffer[index];
        if (ch === '\\') {
          if (index + 1 >= rawJsonBuffer.length) {
            closed = true;
          } else {
            const next = rawJsonBuffer[index + 1];
            if (next === '"' || next === '\\' || next === '/') {
              decoded += next;
              index += 2;
            } else if (next === 'n') {
              decoded += ' ';
              index += 2;
            } else if (next === 'r' || next === 't') {
              decoded += ' ';
              index += 2;
            } else if (next === 'u') {
              if (index + 6 <= rawJsonBuffer.length) {
                const hex = rawJsonBuffer.slice(index + 2, index + 6);
                const code = Number.parseInt(hex, 16);
                decoded += Number.isNaN(code)
                  ? ''
                  : String.fromCharCode(code);
                index += 6;
              } else {
                closed = true;
              }
            } else {
              decoded += next ?? '';
              index += 2;
            }
          }
        } else if (ch === '"') {
          closed = true;
          completed = true;
        } else {
          decoded += ch;
          index += 1;
        }
      }
      extracted = decoded;
    }
    return {
      completed,
      text: extracted,
    };
  }

  public constructor(id: string = __ID__) {
    super(id);
  }

  protected override catalog(): Cooky {
    return [
      this.catalogTelemetry(),
      this.catalogPrompt(),
      this.catalogSpeechRecognition(),
      this.catalogSpeechSynthesis(),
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
      language = resolveBrowserLanguage(),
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
      language = resolveBrowserLanguage(),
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

  private catalogSpeechSynthesis(): Cooky[number] {
    const {
      language = resolveBrowserLanguage(),
    } = this.body ?? {};
    const disposition = this.createDisposition(
      SpeechSynthesis.disposition,
      SpeechSynthesis.AIM,
      SPEECH_SYNTHESIS_CAPABILITY_ID,
      {
        lang: language,
      },
    );
    return [
      SpeechSynthesis as unknown as CapabilityConstructor,
      disposition,
    ];
  }

  private handleInnervated(): void {
    if (AssistantUca.isOffscreenScope()) {
      const language = resolveBrowserLanguage(this.body?.language);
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
    const language = resolveBrowserLanguage(
      payload?.language ?? this.body?.language,
    );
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
      const language = this.activeLanguage;
      const fallback = resolveFallbackPresentation(language);
      const actions = [...fallback.actions];
      const userText = this.activeUserText;

      const presentedPayload: PresentedPayload = {
        actions,
        heading: fallback.heading,
        language,
        presentation: fallback.speakText,
        speakText: fallback.speakText,
        ...(userText !== undefined ? { userText } : {}),
      };
      this.cachedPresentation = presentedPayload;

      this.updateDispositionBody({
        actions,
        heading: fallback.heading,
        language,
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
    const language = resolveBrowserLanguage(
      payload?.language ?? this.body?.language,
    );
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
          isLast: true,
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
          accumulated: payload.userText,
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
          delta: payload.userText,
          imagination: this.body?.imagination ?? DEFAULT_IMAGINATION,
          intention:
            'Responder con calma, rigor y empatía a la consulta del usuario en speakText e indicar en actions las acciones que Nhiko debe realizar',
          isLast: true,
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
    this.shouldResumeListeningAfterSpeech = true;
    this.isProcessingTurn = false;

    if (this.cachedPresentation && !this.isSpeaking && this.pendingMode !== 'interact') {
      this.pulse(
        SpeechSynthesisSignalType.SPEAK,
        {
          lang: language,
          text: this.cachedPresentation.speakText,
        },
        `${this.id}:${SPEECH_SYNTHESIS_CAPABILITY_ID}`,
      );
    } else {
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
  }

  private handleStopListening(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<StopListeningPayload>(value);
    this.shouldResumeListeningAfterSpeech = false;
    this.consumingTranscriptStream = false;
    this.isProcessingTurn = false;
    this.activeUserText = undefined;

    if (this.isSpeaking) {
      this.isSpeaking = false;
      this.pulse(
        SpeechSynthesisSignalType.STOP,
        {
          reason: 'stop-listening',
        },
        `${this.id}:${SPEECH_SYNTHESIS_CAPABILITY_ID}`,
      );
    } else {
      this.pulse(
        SpeechRecognitionSignalType.STOP,
        {
          ...(payload?.abort !== undefined && { abort: payload.abort }),
        },
        `${this.id}:${SPEECH_RECOGNITION_CAPABILITY_ID}`,
      );
    }
  }

  private dispatchTranscriptDeltaToPrompt(
    deltaPayload: SpeechRecognitionTranscriptDelta,
  ): void {
    const delta = deltaPayload.delta?.trim() ?? '';
    const accumulated =
      deltaPayload.accumulated?.trim() || deltaPayload.transcript?.trim() || '';
    const isLast = Boolean(deltaPayload.isLast ?? deltaPayload.isFinal);

    if (accumulated && (delta || isLast)) {
      const language = this.activeLanguage;
      const limits = buildPresentationLimits(language);
      if (isLast) {
        this.activeUserText = accumulated;
        this.preparingPresentation = false;
        this.pendingMode = 'interact';
        this.isProcessingTurn = true;
      }

      this.pulse(
        PromptSignalType.STREAM,
        {
          accumulated,
          context: {
            assistantName: ASSISTANT_NAME,
            environment: '100% local on-device browser extension',
            isLastDelta: isLast,
            language,
            role: 'Personal real estate advisor (asesor inmobiliario personal)',
            situation: isLast
              ? 'El participante ha terminado su frase por voz y solicita respuesta hablada en speakText'
              : 'Delta parcial de transcripción de voz en curso; el participante aún sigue hablando',
            userText: accumulated,
          },
          delta: delta || accumulated,
          imagination: this.body?.imagination ?? DEFAULT_IMAGINATION,
          intention:
            'Responder con calma, rigor y empatía a lo que el participante acaba de decir por voz en speakText e indicar en actions las acciones que Nhiko debe realizar',
          isLast,
          limits,
          outputSchema: assistantResponseSchema,
          purpose: this.purpose,
          systemInstruction: DEFAULT_SYSTEM_INSTRUCTION,
        },
        `${this.id}:${PROMPT_CAPABILITY_ID}`,
      );
    }
  }

  private bindSpeechRecognitionStream(
    stream: ReadableStream<SpeechRecognitionTranscriptDelta>,
  ): void {
    this.consumingTranscriptStream = true;
    const writable = new WritableStream<SpeechRecognitionTranscriptDelta>({
      write: (deltaPayload) => {
        if (!this.isSpeaking && !this.isProcessingTurn) {
          this.dispatchTranscriptDeltaToPrompt(deltaPayload);
        }
      },
      close: () => {
        this.consumingTranscriptStream = false;
      },
      abort: () => {
        this.consumingTranscriptStream = false;
      },
    });

    void stream.pipeTo(writable).catch(() => {
      this.consumingTranscriptStream = false;
    });
  }

  private handleSpeechRecognitionStarted(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<SpeechRecognitionStatusPayload>(value);
    if (payload?.stream instanceof ReadableStream) {
      this.bindSpeechRecognitionStream(payload.stream);
    }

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
    this.consumingTranscriptStream = false;

    this.pulse(SignalType.LISTENING, {
      language: payload?.lang ?? this.activeLanguage,
      listening: false,
      ...(this.shouldResumeListeningAfterSpeech && this.activeUserText
        ? { userText: this.activeUserText }
        : {}),
    });
  }

  private handleSpeechRecognitionTranscript(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload =
      this.extractPayload<SpeechRecognitionTranscriptPayload>(value);
    if (!this.isSpeaking && payload) {
      const accumulated =
        payload.accumulated?.trim() || payload.transcript?.trim() || '';
      const isLast = Boolean(payload.isLast ?? payload.isFinal);
      if (accumulated && !this.isProcessingTurn) {
        this.activeUserText = accumulated;
      }
      if (!this.consumingTranscriptStream && !this.isProcessingTurn) {
        this.dispatchTranscriptDeltaToPrompt(payload);
      } else if (isLast && accumulated) {
        this.isProcessingTurn = true;
        this.pulse(
          SpeechRecognitionSignalType.STOP,
          {
            abort: false,
          },
          `${this.id}:${SPEECH_RECOGNITION_CAPABILITY_ID}`,
        );
      }
    }
  }

  private handleSpeechRecognitionError(_signal: Signal): void {
    this.consumingTranscriptStream = false;
    this.pulse(SignalType.LISTENING, {
      language: this.activeLanguage,
      listening: false,
    });
  }

  private handleSpeechSynthesisStarted(_signal: Signal): void {
    this.isSpeaking = true;
    if (this.shouldResumeListeningAfterSpeech) {
      this.pulse(
        SpeechRecognitionSignalType.STOP,
        {
          abort: true,
        },
        `${this.id}:${SPEECH_RECOGNITION_CAPABILITY_ID}`,
      );
    }
  }

  private handleSpeechSynthesisSpoken(_signal: Signal): void {
    this.isSpeaking = false;
    this.isProcessingTurn = false;
    if (this.shouldResumeListeningAfterSpeech) {
      this.pulse(
        SpeechRecognitionSignalType.START,
        {
          lang: this.activeLanguage,
        },
        `${this.id}:${SPEECH_RECOGNITION_CAPABILITY_ID}`,
      );
    }
  }

  private handleSpeechSynthesisStopped(_signal: Signal): void {
    this.isSpeaking = false;
    this.isProcessingTurn = false;
    if (this.shouldResumeListeningAfterSpeech) {
      this.pulse(
        SpeechRecognitionSignalType.STOP,
        {
          abort: true,
        },
        `${this.id}:${SPEECH_RECOGNITION_CAPABILITY_ID}`,
      );
    }
  }

  private handleSpeechSynthesisError(_signal: Signal): void {
    this.isSpeaking = false;
    this.isProcessingTurn = false;
    if (this.shouldResumeListeningAfterSpeech) {
      this.pulse(
        SpeechRecognitionSignalType.START,
        {
          lang: this.activeLanguage,
        },
        `${this.id}:${SPEECH_RECOGNITION_CAPABILITY_ID}`,
      );
    }
  }

  private createSpeakTextDeltaTransformStream(
    onRawDelta: (chunk: string) => void,
  ): TransformStream<string, string> {
    let rawAccumulated = '';
    let emittedSpeakTextLength = 0;
    let completedFlushed = false;

    return new TransformStream<string, string>({
      transform: (chunk, controller) => {
        const textChunk = String(chunk ?? '');
        if (textChunk) {
          rawAccumulated += textChunk;
          onRawDelta(textChunk);
          const {
            completed,
            text: currentSpeakText,
          } = AssistantUca.extractPartialSpeakText(rawAccumulated);
          if (currentSpeakText.length > emittedSpeakTextLength) {
            const speakDelta = currentSpeakText.slice(emittedSpeakTextLength);
            emittedSpeakTextLength = currentSpeakText.length;
            if (speakDelta) {
              controller.enqueue(completed ? `${speakDelta}\n` : speakDelta);
              if (completed) {
                completedFlushed = true;
              }
            }
          } else if (
            completed &&
            !completedFlushed &&
            emittedSpeakTextLength > 0
          ) {
            completedFlushed = true;
            controller.enqueue('\n');
          }
        }
      },
    });
  }

  private handlePromptStreamed(signal: Signal): void {
    const {
      value,
    } = signal;
    const result = this.extractPayload<PromptStreamResult>(value);
    const stream = result?.stream;
    this.activePromptGenerationId += 1;
    const generationId = this.activePromptGenerationId;
    const modeAtStart = this.pendingMode;

    if (stream instanceof ReadableStream) {
      let accumulatedJson = '';
      const speakDeltaTransform = this.createSpeakTextDeltaTransformStream(
        (rawDelta) => {
          accumulatedJson += rawDelta;
        },
      );
      const speakDeltaStream = stream.pipeThrough(speakDeltaTransform);

      if (modeAtStart === 'interact' || modeAtStart === 'introduce') {
        const [speechBranch, completionBranch] = speakDeltaStream.tee();
        this.pulse(
          SpeechSynthesisSignalType.STREAM,
          {
            lang: this.activeLanguage,
            stream: speechBranch,
          },
          `${this.id}:${SPEECH_SYNTHESIS_CAPABILITY_ID}`,
        );
        void this.consumeCompletionStream(
          completionBranch,
          generationId,
          () => accumulatedJson,
        );
      } else {
        void this.consumeCompletionStream(
          speakDeltaStream,
          generationId,
          () => accumulatedJson,
        );
      }
    } else {
      this.applyFallbackResponse();
    }
  }

  private async consumeCompletionStream(
    stream: ReadableStream<string>,
    generationId: number,
    getAccumulatedJson: () => string,
  ): Promise<void> {
    let streamFailed = false;
    const noopWritable = new WritableStream<string>({
      write: () => {
        // Speak deltas are consumed in parallel by SpeechSynthesis
      },
    });

    try {
      await stream.pipeTo(noopWritable);
    } catch {
      streamFailed = true;
    }

    if (this.activePromptGenerationId === generationId) {
      const accumulated = getAccumulatedJson();
      if (streamFailed || !accumulated.trim()) {
        this.applyFallbackResponse();
      } else {
        this.finalizeStreamedResponse(accumulated);
      }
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
    this.isProcessingTurn = false;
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
