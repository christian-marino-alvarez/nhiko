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
import { Session } from '@nhiko/capability-session';
import {
  errorPayloadSchema as sessionErrorPayloadSchema,
  getPayloadSchema as sessionGetPayloadSchema,
  statePayloadSchema as sessionStatePayloadSchema,
  updatePayloadSchema as sessionUpdatePayloadSchema,
} from '@nhiko/capability-session/schema';
import {
  DataType as SessionDataType,
  SignalType as SessionSignalType,
  type StatePayload as SessionStatePayload,
} from '@nhiko/capability-session/types';
import { SpeechRecognition } from '@nhiko/capability-speech-recognition';
import {
  errorPayloadSchema as speechRecognitionErrorPayloadSchema,
  startPayloadSchema as speechRecognitionStartPayloadSchema,
  statusPayloadSchema as speechRecognitionStatusPayloadSchema,
  stopPayloadSchema as speechRecognitionStopPayloadSchema,
} from '@nhiko/capability-speech-recognition/schema';
import {
  DataType as SpeechRecognitionDataType,
  SignalType as SpeechRecognitionSignalType,
  type StatusPayload as SpeechRecognitionStatusPayload,
  type TranscriptPayload as SpeechRecognitionTranscriptPayload,
} from '@nhiko/capability-speech-recognition/types';
import { SpeechSynthesis } from '@nhiko/capability-speech-synthesis';
import {
  errorPayloadSchema as speechSynthesisErrorPayloadSchema,
  preparePayloadSchema as speechSynthesisPreparePayloadSchema,
  readyPayloadSchema as speechSynthesisReadyPayloadSchema,
  speakPayloadSchema as speechSynthesisSpeakPayloadSchema,
  statusPayloadSchema as speechSynthesisStatusPayloadSchema,
  stopPayloadSchema as speechSynthesisStopPayloadSchema,
  streamPayloadSchema as speechSynthesisStreamPayloadSchema,
} from '@nhiko/capability-speech-synthesis/schema';
import {
  DataType as SpeechSynthesisDataType,
  SignalType as SpeechSynthesisSignalType,
  type ReadyPayload as SpeechSynthesisReadyPayload,
} from '@nhiko/capability-speech-synthesis/types';
import { StreamTransformer } from '@nhiko/capability-stream-transformer';
import {
  errorResultSchema as streamTransformerErrorResultSchema,
  transformPayloadSchema as streamTransformerTransformPayloadSchema,
  transformResultSchema as streamTransformerTransformResultSchema,
} from '@nhiko/capability-stream-transformer/schema';
import {
  DataType as StreamTransformerDataType,
  Mode as StreamTransformerMode,
  SignalType as StreamTransformerSignalType,
  type ErrorResult as StreamTransformerErrorResult,
  type TransformResult as StreamTransformerResult,
} from '@nhiko/capability-stream-transformer/types';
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
  DEFAULT_ACTIONS,
  DEFAULT_AIM_BODY,
  DEFAULT_AIM_DESCRIPTION,
  DEFAULT_CONTEXT,
  DEFAULT_IMAGINATION,
  DEFAULT_INTERACTION_INTENTION,
  DEFAULT_LANGUAGE,
  DEFAULT_LIMITS,
  DEFAULT_OUTPUT_FORMAT_INSTRUCTION,
  DEFAULT_PERSONALITY,
  DEFAULT_PRESENTATION_INTENTION,
  DEFAULT_PURPOSE,
  DEFAULT_SESSION_SNAPSHOT,
  INACTIVITY_GREETING_RESET_MS,
  PROMPT_CAPABILITY_ID,
  SESSION_CAPABILITY_ID,
  SESSION_SNAPSHOT_STORAGE_KEY,
  SPEECH_RECOGNITION_CAPABILITY_ID,
  SPEECH_SYNTHESIS_CAPABILITY_ID,
  STREAM_TRANSFORMER_CAPABILITY_ID,
  TELEMETRY_CAPABILITY_ID,
  VOICE_TURN_BUFFER_HIGH_WATER_MARK,
  VOICE_TURN_SILENCE_MS,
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
  Status,
  type AssistantResponse,
  type Body,
  type InteractPayload,
  type IntroducePayload,
  type ListenPayload,
  type PreparePayload,
  type PromptDeltaChunk,
  type SessionSnapshot,
  type StopListeningPayload,
  type VoiceTurnStreamState,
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
          'Precalentar la sesión de LanguageModel y preparar la presentación contextualizada de Nhiko según el SessionSnapshot activo',
        handler: AssistantUca.prototype.handlePrepare,
      },
      {
        signal: SignalType.INTRODUCE,
        type: DataType.INTRODUCE_PAYLOAD,
        schema: introducePayloadSchema,
        description:
          'Solicitar a la capacidad Prompt la inferencia inicial para que el asistente se presente como Nhiko devolviendo { speakText, snapshotUpdated }',
        handler: AssistantUca.prototype.handleIntroduce,
      },
      {
        signal: SignalType.INTERACT,
        type: DataType.INTERACT_PAYLOAD,
        schema: interactPayloadSchema,
        description:
          'Procesar el texto del usuario apoyándose en el SessionSnapshot activo y generar la respuesta de Nhiko con { speakText, snapshotUpdated }',
        handler: AssistantUca.prototype.handleInteract,
      },
      {
        signal: SignalType.LISTEN,
        type: DataType.LISTEN_PAYLOAD,
        schema: listenPayloadSchema,
        description:
          'Iniciar la escucha de la voz del participante mediante SpeechRecognition o pronunciar el saludo inicial/de reencuentro si saludo.value es false',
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
        signal: SessionSignalType.STATE,
        type: SessionDataType.STATE_PAYLOAD,
        schema: sessionStatePayloadSchema,
        description:
          'Hidratar el SessionSnapshot en AssistantUca cuando la capacidad Session carga el estado desde localStorage',
        handler: AssistantUca.prototype.handleSessionState,
      },
      {
        signal: SessionSignalType.UPDATED,
        type: SessionDataType.STATE_PAYLOAD,
        schema: sessionStatePayloadSchema,
        description:
          'Recibir el SessionSnapshot persistido por la capacidad Session tras aplicar snapshotUpdated o generar el resumen y actualizar la disposición',
        handler: AssistantUca.prototype.handleSessionUpdated,
      },
      {
        signal: SessionSignalType.EXPIRED,
        type: SessionDataType.STATE_PAYLOAD,
        schema: sessionStatePayloadSchema,
        description:
          'Actualizar el SessionSnapshot cuando vence el timer de 15 minutos de inactividad y saludo.value pasa a false',
        handler: AssistantUca.prototype.handleSessionExpired,
      },
      {
        signal: SessionSignalType.ERROR,
        type: SessionDataType.ERROR_PAYLOAD,
        schema: sessionErrorPayloadSchema,
        description:
          'Gestionar errores reportados por la capacidad Session',
        handler: AssistantUca.prototype.handleSessionError,
      },
      {
        signal: SpeechRecognitionSignalType.STARTED,
        type: SpeechRecognitionDataType.STATUS_PAYLOAD,
        schema: speechRecognitionStatusPayloadSchema,
        description:
          'Recibir el ReadableStream<TranscriptDelta> de SpeechRecognition, encadenarlo al TransformStream de turno de voz y compartirlo con Prompt',
        handler: AssistantUca.prototype.handleSpeechRecognitionStarted,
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
        signal: SpeechSynthesisSignalType.READY,
        type: SpeechSynthesisDataType.READY_PAYLOAD,
        schema: speechSynthesisReadyPayloadSchema,
        description:
          'Confirmar que el motor de síntesis de voz (Piper VITS ONNX o fallback avanzado de Google Chrome) está cargado y listo antes de despachar assistant.ready',
        handler: AssistantUca.prototype.handleSpeechSynthesisReady,
      },
      {
        signal: SpeechSynthesisSignalType.STARTED,
        type: SpeechSynthesisDataType.STATUS_PAYLOAD,
        schema: speechSynthesisStatusPayloadSchema,
        description:
          'Confirmar que SpeechSynthesis ha iniciado la locución de speakText, pausar SpeechRecognition o registrar el saludo en Session',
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
          'Confirmar la disponibilidad y precalentamiento de la sesión de LanguageModel durante assistant.prepare y despachar assistant.ready',
        handler: AssistantUca.prototype.handlePromptAvailability,
      },
      {
        signal: PromptSignalType.STREAMED,
        type: PromptDataType.STREAM_RESULT,
        schema: promptStreamResultSchema,
        description:
          'Recibir el ReadableStream<string> de la capacidad Prompt y delegar su parseo y validación chunk a chunk a StreamTransformer',
        handler: AssistantUca.prototype.handlePromptStreamed,
      },
      {
        signal: StreamTransformerSignalType.TRANSFORMED,
        type: StreamTransformerDataType.TRANSFORM_RESULT,
        schema: streamTransformerTransformResultSchema,
        description:
          'Consumir chunk a chunk el ReadableStream ya formateado y validado con assistantResponseSchema emitido por StreamTransformer',
        handler: AssistantUca.prototype.handleStreamTransformed,
      },
      {
        signal: StreamTransformerSignalType.ERROR,
        type: StreamTransformerDataType.UNKNOWN,
        schema: streamTransformerErrorResultSchema,
        description:
          'Gestionar errores emitidos por StreamTransformer durante el parseo o validación del stream',
        handler: AssistantUca.prototype.handleStreamTransformerError,
      },
      {
        signal: PromptSignalType.INFERRED,
        type: PromptDataType.INFER_RESULT,
        schema: promptInferResultSchema,
        description:
          'Recibir la respuesta estructurada { speakText, snapshotUpdated } generada por el modelo local desde la capacidad Prompt y enviarla a Session',
        handler: AssistantUca.prototype.handlePromptInferred,
      },
      {
        signal: PromptSignalType.ERROR,
        type: PromptDataType.ERROR,
        schema: promptErrorPayloadSchema,
        description:
          'Notificar un error en AssistantUca cuando la capacidad Prompt falla o no está disponible',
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
          'Enviar deltas de voz (isLast: false) o solicitar la generación en streaming de la respuesta de Nhiko (isLast: true) con el esquema { speakText, snapshotUpdated }',
      },
      {
        signal: PromptSignalType.INFER,
        type: PromptDataType.INFER_PAYLOAD,
        schema: promptInferPayloadSchema,
        description:
          'Enviar la configuración ontológica de Nhiko y el esquema { speakText, snapshotUpdated } a la capacidad Prompt',
      },
      {
        signal: StreamTransformerSignalType.TRANSFORM,
        type: StreamTransformerDataType.TRANSFORM_PAYLOAD,
        schema: streamTransformerTransformPayloadSchema,
        description:
          'Solicitar a StreamTransformer parsear y validar chunk a chunk el ReadableStream<string> de Prompt según assistantResponseSchema',
      },
      {
        signal: SessionSignalType.GET,
        type: SessionDataType.GET_PAYLOAD,
        schema: sessionGetPayloadSchema,
        description:
          'Consultar a la capacidad Session el SessionSnapshot actual persistido en localStorage',
      },
      {
        signal: SessionSignalType.UPDATE,
        type: SessionDataType.UPDATE_PAYLOAD,
        schema: sessionUpdatePayloadSchema,
        description:
          'Solicitar a la capacidad Session fusionar snapshotUpdated y lastIteration en el SessionSnapshot y persistirlo en localStorage',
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
        signal: SpeechSynthesisSignalType.PREPARE,
        type: SpeechSynthesisDataType.PREPARE_PAYLOAD,
        schema: speechSynthesisPreparePayloadSchema,
        description:
          'Solicitar a SpeechSynthesis precalentar y verificar el modelo de voz (Piper VITS ONNX o fallback avanzado de Google Chrome)',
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
        reactTo: sessionReactTo = [],
      } = Session.disposition;
      const {
        reactTo: promptReactTo = [],
      } = Prompt.disposition;
      const {
        reactTo: streamTransformerReactTo = [],
      } = StreamTransformer.disposition;
      const {
        reactTo: speechRecognitionReactTo = [],
      } = SpeechRecognition.disposition;
      const {
        reactTo: speechSynthesisReactTo = [],
      } = SpeechSynthesis.disposition;
      signals = [
        ...new Set([
          DispositionSignal.UPDATED,
          SignalType.PREPARE,
          SignalType.INTRODUCE,
          SignalType.INTERACT,
          SignalType.LISTEN,
          SignalType.STOP_LISTENING,
          ...telemetryReactTo.filter((signal) => signal !== '*'),
          ...sessionReactTo,
          SessionSignalType.STATE,
          SessionSignalType.UPDATED,
          SessionSignalType.EXPIRED,
          SessionSignalType.ERROR,
          ...promptReactTo,
          PromptSignalType.AVAILABILITY,
          PromptSignalType.STREAMED,
          PromptSignalType.FIRST_CHUNK,
          PromptSignalType.INFERRED,
          PromptSignalType.ERROR,
          ...streamTransformerReactTo,
          StreamTransformerSignalType.TRANSFORMED,
          StreamTransformerSignalType.ERROR,
          ...speechRecognitionReactTo,
          SpeechRecognitionSignalType.STARTED,
          SpeechRecognitionSignalType.STOPPED,
          SpeechRecognitionSignalType.ERROR,
          ...speechSynthesisReactTo,
          SpeechSynthesisSignalType.READY,
          SpeechSynthesisSignalType.STARTED,
          SpeechSynthesisSignalType.SPOKEN,
          SpeechSynthesisSignalType.STOPPED,
          SpeechSynthesisSignalType.ERROR,
        ]),
      ];
    }
    return signals;
  }

  private buildPromptSessionSnapshot(): SessionSnapshot {
    const {
      snapshot = {
        ...DEFAULT_SESSION_SNAPSHOT,
        language: this.resolveLanguage(),
      },
    } = this.body ?? {};
    return snapshot;
  }

  private resolveLanguage(preferred?: string): string {
    const {
      language: bodyLanguage = '',
      snapshot,
    } = this.body ?? {};
    const {
      language: snapshotLanguage = '',
    } = snapshot ?? {};
    return (
      preferred?.trim() ||
      bodyLanguage.trim() ||
      snapshotLanguage.trim() ||
      DEFAULT_LANGUAGE
    );
  }

  private buildPresentationLimits(language?: string): readonly string[] {
    const activeLanguage = this.resolveLanguage(language);
    return [
      ...DEFAULT_LIMITS,
      `Expresar íntegramente speakText en el idioma correspondiente al identificador regional "${activeLanguage}"`,
    ];
  }

  private buildSystemInstruction(language?: string): string {
    const {
      personality = DEFAULT_PERSONALITY,
    } = this.body ?? {};
    const rules = this.buildPresentationLimits(language)
      .map((rule, index) => `${index + 1}. ${rule}.`)
      .join('\n');
    return [
      `PROPÓSITO: ${this.purpose}`,
      `PERSONALIDAD: ${JSON.stringify(personality)}`,
      `INTENCIÓN: ${DEFAULT_INTERACTION_INTENTION}`,
      `LÍMITES ONTOLÓGICOS:\n${rules}`,
      DEFAULT_OUTPUT_FORMAT_INSTRUCTION,
    ].join('\n\n');
  }

  public constructor(id: string = __ID__) {
    super(id);
  }

  protected override catalog(): Cooky {
    return [
      this.catalogTelemetry(),
      this.catalogSession(),
      this.catalogPrompt(),
      this.catalogStreamTransformer(),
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

  private catalogSession(): Cooky[number] {
    const {
      language = DEFAULT_LANGUAGE,
    } = this.body ?? {};
    const disposition = this.createDisposition(
      Session.disposition,
      Session.AIM,
      SESSION_CAPABILITY_ID,
      {
        inactivityTimeoutMs: INACTIVITY_GREETING_RESET_MS,
        language,
        storageKey: SESSION_SNAPSHOT_STORAGE_KEY,
      },
    );
    return [
      Session as unknown as CapabilityConstructor,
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
        systemInstruction: this.buildSystemInstruction(language),
      },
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
      {
        schema: assistantResponseSchema,
      },
    );
    return [
      StreamTransformer as unknown as CapabilityConstructor,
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

  private catalogSpeechSynthesis(): Cooky[number] {
    const {
      language = DEFAULT_LANGUAGE,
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

  private handleSessionState(signal: Signal): void {
    const {
      value,
    } = signal;
    const {
      snapshot,
    } = this.extractPayload<SessionStatePayload>(value) ?? {};
    const {
      language: bodyLanguage = DEFAULT_LANGUAGE,
      preparing = false,
      promptReady = false,
    } = this.body ?? {};
    const {
      language: snapshotLanguage = '',
      userName,
    } = snapshot ?? {};
    const language =
      snapshotLanguage.trim() || bodyLanguage.trim() || DEFAULT_LANGUAGE;
    const shouldWarmup =
      AssistantUca.isOffscreenScope() && !promptReady && !preparing;

    this.updateDispositionBody({
      language,
      ...(shouldWarmup
        ? {
            preparing: true,
            status: Status.WARMING_PROMPT,
            userText: undefined,
          }
        : {
            status: Status.SESSION_HYDRATED,
          }),
      ...(snapshot ? { snapshot } : {}),
      source: this.id,
      ...(userName !== undefined ? { userName } : {}),
    });
  }

  private handleSessionExpired(signal: Signal): void {
    const {
      value,
    } = signal;
    const {
      snapshot,
    } = this.extractPayload<SessionStatePayload>(value) ?? {};
    if (snapshot) {
      const {
        language: snapshotLanguage = '',
        userName,
      } = snapshot;
      this.updateDispositionBody({
        language: snapshotLanguage.trim() || this.resolveLanguage(),
        snapshot,
        source: this.id,
        status: Status.SESSION_EXPIRED,
        ...(userName !== undefined ? { userName } : {}),
      });
    }
  }

  private handleSessionError(_signal: Signal): void {
    // Non-fatal session storage error
  }

  private handleSessionUpdated(signal: Signal): void {
    const {
      value,
    } = signal;
    const {
      snapshot: currentSnapshot,
      status: currentStatus = Status.IDLE,
    } = this.body ?? {};
    const {
      snapshot = currentSnapshot,
    } = this.extractPayload<SessionStatePayload>(value) ?? {};
    const {
      language: snapshotLanguage = '',
      userName,
    } = snapshot ?? {};
    const nextStatus =
      currentStatus === Status.SYNCING_INTRODUCE
        ? Status.PRESENTED
        : currentStatus === Status.SYNCING_INTERACT
          ? Status.RESPONDED
          : Status.SESSION_SYNCED;

    this.updateDispositionBody({
      language: snapshotLanguage.trim() || this.resolveLanguage(),
      ...(snapshot ? { snapshot } : {}),
      snapshotUpdated: undefined,
      source: this.id,
      status: nextStatus,
      ...(userName !== undefined ? { userName } : {}),
    });
  }

  private handleUpdated(): void {
    const {
      source,
      status,
    } = this.body ?? {};

    if (source === this.id) {
      switch (status) {
        case Status.WARMING_PROMPT:
        case Status.WARMING_INFER:
        case Status.STREAMING_INTRODUCE:
        case Status.STREAMING_INTERACT:
        case Status.SHARING_TRANSCRIPT_STREAM:
          this.handlePromptStatusUpdated();
          break;

        case Status.SYNCING_INTRODUCE:
        case Status.SYNCING_INTERACT:
        case Status.SYNCING_GREETING:
          this.handleSessionStatusUpdated();
          break;

        case Status.WARMING_SPEECH:
        case Status.SPEAKING_GREETING:
        case Status.SPEAKING_INTRODUCE:
        case Status.SPEAKING_INTERACT:
        case Status.STOPPING_SPEECH:
          this.handleSpeechSynthesisStatusUpdated();
          break;

        case Status.STARTING_LISTEN:
        case Status.STOPPING_LISTEN:
        case Status.PAUSING_LISTEN_FOR_SPEECH:
          this.handleSpeechRecognitionStatusUpdated();
          break;

        case Status.READY:
        case Status.PRESENTED:
        case Status.RESPONDED:
        case Status.LISTENING_STARTED:
        case Status.LISTENING_STOPPED:
        case Status.ERROR:
          this.handleAssistantStatusUpdated();
          break;

        default:
          break;
      }
    }
  }

  private handlePromptStatusUpdated(): void {
    const {
      status,
    } = this.body ?? {};

    switch (status) {
      case Status.WARMING_PROMPT:
        this.pulseWarmingPrompt();
        break;

      case Status.WARMING_INFER:
      case Status.STREAMING_INTRODUCE:
        this.pulsePresentationStream();
        break;

      case Status.STREAMING_INTERACT:
        this.pulseInteractionStream();
        break;

      case Status.SHARING_TRANSCRIPT_STREAM:
        this.pulseTranscriptStream();
        break;

      default:
        break;
    }
  }

  private handleSessionStatusUpdated(): void {
    this.pulseSessionUpdate();
  }

  private handleSpeechSynthesisStatusUpdated(): void {
    const {
      status,
    } = this.body ?? {};

    switch (status) {
      case Status.WARMING_SPEECH:
        this.pulseWarmingSpeech();
        break;

      case Status.SPEAKING_GREETING:
      case Status.SPEAKING_INTRODUCE:
      case Status.SPEAKING_INTERACT:
        this.pulseSpeechStream();
        break;

      case Status.STOPPING_SPEECH:
        this.pulseStopSpeech();
        break;

      default:
        break;
    }
  }

  private handleSpeechRecognitionStatusUpdated(): void {
    const {
      status,
    } = this.body ?? {};

    switch (status) {
      case Status.STARTING_LISTEN:
        this.pulseStartListening();
        break;

      case Status.STOPPING_LISTEN:
      case Status.PAUSING_LISTEN_FOR_SPEECH:
        this.pulseStopListening();
        break;

      default:
        break;
    }
  }

  private handleAssistantStatusUpdated(): void {
    const {
      status,
    } = this.body ?? {};

    switch (status) {
      case Status.READY:
        this.pulseReady();
        break;

      case Status.PRESENTED:
        this.pulsePresented();
        break;

      case Status.RESPONDED:
        this.pulseResponded();
        break;

      case Status.LISTENING_STARTED:
      case Status.LISTENING_STOPPED:
        this.pulseListeningState();
        break;

      case Status.ERROR:
        this.pulseError();
        break;

      default:
        break;
    }
  }

  private pulseWarmingPrompt(): void {
    const {
      language = DEFAULT_LANGUAGE,
    } = this.body ?? {};
    this.pulse(
      PromptSignalType.PREPARE,
      {
        outputSchema: assistantResponseSchema,
        systemInstruction: this.buildSystemInstruction(language),
      },
      `${this.id}:${PROMPT_CAPABILITY_ID}`,
    );
  }

  private pulsePresentationStream(): void {
    const {
      context = DEFAULT_CONTEXT,
      imagination = DEFAULT_IMAGINATION,
      language = DEFAULT_LANGUAGE,
      personality = DEFAULT_PERSONALITY,
      status = Status.IDLE,
      userText,
    } = this.body ?? {};
    const isIntroduce = status === Status.STREAMING_INTRODUCE;

    this.pulse(
      PromptSignalType.STREAM,
      {
        context: {
          language,
          sessionSnapshot: this.buildPromptSessionSnapshot(),
          ...(isIntroduce ? { situation: context } : {}),
          ...(isIntroduce && userText ? { userText } : {}),
        },
        imagination,
        intention: DEFAULT_PRESENTATION_INTENTION,
        isLast: true,
        outputSchema: assistantResponseSchema,
        personality,
        purpose: this.purpose,
        systemInstruction: this.buildSystemInstruction(language),
      },
      `${this.id}:${PROMPT_CAPABILITY_ID}`,
    );
  }

  private pulseTranscriptStream(): void {
    const {
      imagination = DEFAULT_IMAGINATION,
      language = DEFAULT_LANGUAGE,
      personality = DEFAULT_PERSONALITY,
      transcriptStream,
    } = this.body ?? {};

    if (transcriptStream instanceof ReadableStream) {
      this.pulse(
        PromptSignalType.STREAM,
        {
          context: {
            sessionSnapshot: this.buildPromptSessionSnapshot(),
          },
          imagination,
          intention: DEFAULT_INTERACTION_INTENTION,
          outputSchema: assistantResponseSchema,
          personality,
          purpose: this.purpose,
          stream: transcriptStream,
          systemInstruction: this.buildSystemInstruction(language),
        },
        `${this.id}:${PROMPT_CAPABILITY_ID}`,
      );
    }
  }

  private pulseInteractionStream(): void {
    const {
      context = DEFAULT_CONTEXT,
      imagination = DEFAULT_IMAGINATION,
      language = DEFAULT_LANGUAGE,
      personality = DEFAULT_PERSONALITY,
      userText = '',
    } = this.body ?? {};

    if (userText) {
      this.pulse(
        PromptSignalType.STREAM,
        {
          accumulated: userText,
          context: {
            sessionSnapshot: this.buildPromptSessionSnapshot(),
            situation: context,
            userText,
          },
          delta: userText,
          imagination,
          intention: DEFAULT_INTERACTION_INTENTION,
          isLast: true,
          outputSchema: assistantResponseSchema,
          personality,
          purpose: this.purpose,
          systemInstruction: this.buildSystemInstruction(language),
        },
        `${this.id}:${PROMPT_CAPABILITY_ID}`,
      );
    }
  }

  private pulseWarmingSpeech(): void {
    const {
      language = DEFAULT_LANGUAGE,
    } = this.body ?? {};
    this.pulse(
      SpeechSynthesisSignalType.PREPARE,
      {
        lang: language,
      },
      `${this.id}:${SPEECH_SYNTHESIS_CAPABILITY_ID}`,
    );
  }

  private pulseReady(): void {
    const {
      actions = [...DEFAULT_ACTIONS],
      heading = ASSISTANT_NAME,
      language = DEFAULT_LANGUAGE,
      presentation,
      speakText,
    } = this.body ?? {};
    if (presentation || speakText) {
      const readyText = presentation ?? speakText ?? '';
      this.pulse(SignalType.READY, {
        actions,
        heading,
        language,
        presentation: readyText,
        ready: true,
        speakText: speakText ?? readyText,
      });
    }
  }

  private pulseSessionUpdate(): void {
    const {
      language = DEFAULT_LANGUAGE,
      presentation = '',
      snapshotUpdated,
      speakText = '',
      status = Status.IDLE,
      userText,
    } = this.body ?? {};

    if (status === Status.SYNCING_GREETING) {
      this.pulse(
        SessionSignalType.UPDATE,
        {
          isPresentation: true,
          language,
          snapshotUpdated: {
            presentacion: true,
            saludo: true,
          },
          speakText: presentation || speakText,
        },
        `${this.id}:${SESSION_CAPABILITY_ID}`,
      );
    } else if (speakText) {
      this.pulse(
        SessionSignalType.UPDATE,
        {
          isPresentation: status === Status.SYNCING_INTRODUCE,
          language,
          ...(snapshotUpdated !== undefined ? { snapshotUpdated } : {}),
          speakText,
          ...(userText !== undefined ? { userText } : {}),
        },
        `${this.id}:${SESSION_CAPABILITY_ID}`,
      );
    }
  }

  private pulsePresented(): void {
    const {
      actions = [...DEFAULT_ACTIONS],
      heading = ASSISTANT_NAME,
      language = DEFAULT_LANGUAGE,
      presentation,
      speakText,
      userName,
      userText,
    } = this.body ?? {};
    if (speakText || presentation) {
      const presentedText = speakText ?? presentation ?? '';
      this.pulse(SignalType.PRESENTED, {
        actions,
        heading,
        language,
        presentation: presentation ?? presentedText,
        speakText: presentedText,
        ...(userName !== undefined ? { userName } : {}),
        ...(userText !== undefined ? { userText } : {}),
      });
    }
  }

  private pulseResponded(): void {
    const {
      actions = [...DEFAULT_ACTIONS],
      language = DEFAULT_LANGUAGE,
      speakText,
      userName,
      userText,
    } = this.body ?? {};
    if (speakText) {
      this.pulse(SignalType.RESPONDED, {
        actions,
        language,
        speakText,
        ...(userName !== undefined ? { userName } : {}),
        ...(userText !== undefined ? { userText } : {}),
      });
    }
  }

  private pulseSpeechStream(): void {
    const {
      language = DEFAULT_LANGUAGE,
      presentation,
      speakText,
    } = this.body ?? {};
    const spokenText = (speakText ?? presentation ?? '').trim();
    if (spokenText) {
      const speechStream = new ReadableStream<string>({
        start: (controller) => {
          controller.enqueue(spokenText);
          controller.close();
        },
      });
      this.pulse(
        SpeechSynthesisSignalType.STREAM,
        {
          lang: language,
          stream: speechStream,
        },
        `${this.id}:${SPEECH_SYNTHESIS_CAPABILITY_ID}`,
      );
    }
  }

  private pulseStartListening(): void {
    const {
      language = DEFAULT_LANGUAGE,
    } = this.body ?? {};
    this.pulse(
      SpeechRecognitionSignalType.START,
      {
        lang: language,
      },
      `${this.id}:${SPEECH_RECOGNITION_CAPABILITY_ID}`,
    );
  }

  private pulseStopListening(): void {
    this.pulse(
      SpeechRecognitionSignalType.STOP,
      {
        abort: true,
      },
      `${this.id}:${SPEECH_RECOGNITION_CAPABILITY_ID}`,
    );
  }

  private pulseStopSpeech(): void {
    this.pulse(
      SpeechSynthesisSignalType.STOP,
      {
        reason: 'stop-listening',
      },
      `${this.id}:${SPEECH_SYNTHESIS_CAPABILITY_ID}`,
    );
  }

  private pulseListeningState(): void {
    const {
      autoListen = false,
      language = DEFAULT_LANGUAGE,
      status = Status.IDLE,
      userText,
    } = this.body ?? {};
    const isListening = status === Status.LISTENING_STARTED;

    this.pulse(SignalType.LISTENING, {
      language,
      listening: isListening,
      ...(!isListening && autoListen && userText ? { userText } : {}),
    });
  }

  private pulseError(): void {
    const {
      context = DEFAULT_CONTEXT,
    } = this.body ?? {};
    this.pulse(SignalType.ERROR, {
      error: context || 'Assistant error',
    });
  }

  private handlePrepare(signal: Signal): void {
    const {
      value,
    } = signal;
    const {
      language: payloadLanguage,
    } = this.extractPayload<PreparePayload>(value) ?? {};
    const {
      preparing = false,
      presentation = '',
      promptReady = false,
      speechReady = false,
    } = this.body ?? {};
    const language = this.resolveLanguage(payloadLanguage);

    if (promptReady && speechReady && presentation) {
      this.updateDispositionBody({
        language,
        preparing: false,
        source: this.id,
        status: Status.READY,
      });
    } else if (!promptReady && !preparing) {
      this.updateDispositionBody({
        language,
        preparing: true,
        source: this.id,
        status: Status.WARMING_PROMPT,
        userText: undefined,
      });
    } else if (promptReady && !speechReady) {
      this.updateDispositionBody({
        language,
        source: this.id,
        status: Status.WARMING_SPEECH,
      });
    }
  }

  private handlePromptAvailability(signal: Signal): void {
    const {
      targetId = '',
    } = signal;
    const {
      preparing = false,
      presentation = '',
      speechReady = false,
    } = this.body ?? {};
    const isDirectReply = Boolean(
      targetId && (targetId === this.id || targetId.endsWith(`:${this.id}`)),
    );
    if (isDirectReply && preparing) {
      if (!presentation) {
        this.updateDispositionBody({
          promptReady: true,
          source: this.id,
          status: Status.WARMING_INFER,
        });
      } else if (speechReady) {
        this.updateDispositionBody({
          preparing: false,
          promptReady: true,
          source: this.id,
          status: Status.READY,
        });
      } else {
        this.updateDispositionBody({
          promptReady: true,
          source: this.id,
          status: Status.WARMING_SPEECH,
        });
      }
    }
  }

  private handleSpeechSynthesisReady(signal: Signal): void {
    const {
      value,
    } = signal;
    const {
      ready = false,
    } = this.extractPayload<SpeechSynthesisReadyPayload>(value) ?? {};
    const {
      presentation = '',
      promptReady = false,
    } = this.body ?? {};
    if (ready) {
      const canCompleteWarmup = Boolean(promptReady && presentation);
      this.updateDispositionBody({
        ...(canCompleteWarmup ? { preparing: false } : {}),
        source: this.id,
        speechReady: true,
        status: canCompleteWarmup ? Status.READY : Status.SPEECH_READY,
      });
    }
  }

  private handleIntroduce(signal: Signal): void {
    const {
      value,
    } = signal;
    const {
      context: bodyContext = DEFAULT_CONTEXT,
      preparing = false,
      presentation = '',
      promptReady = false,
      speechReady = false,
    } = this.body ?? {};
    const {
      context = bodyContext,
      language: payloadLanguage,
      userText,
    } = this.extractPayload<IntroducePayload>(value) ?? {};
    const language = this.resolveLanguage(payloadLanguage);

    if (promptReady && speechReady && presentation) {
      this.updateDispositionBody({
        context,
        language,
        source: this.id,
        speakText: presentation,
        status: Status.PRESENTED,
        ...(userText !== undefined ? { userText } : {}),
      });
    } else if (promptReady && !speechReady) {
      this.updateDispositionBody({
        context,
        language,
        source: this.id,
        status: Status.WARMING_SPEECH,
        ...(userText !== undefined ? { userText } : {}),
      });
    } else if (!preparing) {
      this.updateDispositionBody({
        context,
        language,
        source: this.id,
        status: Status.STREAMING_INTRODUCE,
        ...(userText !== undefined ? { userText } : {}),
      });
    }
  }

  private handleInteract(signal: Signal): void {
    const {
      value,
    } = signal;
    const {
      context,
      language: payloadLanguage,
      userText = '',
    } = this.extractPayload<InteractPayload>(value) ?? {};
    if (userText && AssistantUca.isOffscreenScope()) {
      const language = this.resolveLanguage(payloadLanguage);
      this.updateDispositionBody({
        ...(context ? { context } : {}),
        language,
        preparing: false,
        processingTurn: true,
        source: this.id,
        status: Status.STREAMING_INTERACT,
        userText,
      });
    }
  }

  private handleListen(signal: Signal): void {
    const {
      value,
    } = signal;
    const {
      language: payloadLanguage,
    } = this.extractPayload<ListenPayload>(value) ?? {};
    const {
      openingSpoken = false,
      presentation = '',
      speaking = false,
      speakText = '',
      status = Status.IDLE,
    } = this.body ?? {};
    const language = this.resolveLanguage(payloadLanguage);
    const greetingSpeakText = presentation.trim() || speakText.trim();
    const {
      presentacion = false,
      saludo = { value: false },
    } = this.buildPromptSessionSnapshot();
    const {
      value: saludoValue = false,
    } = saludo;
    const shouldSpeakInitialGreeting =
      Boolean(greetingSpeakText) &&
      !speaking &&
      (!openingSpoken ||
        (status !== Status.RESPONDED && (!presentacion || !saludoValue)));

    if (shouldSpeakInitialGreeting) {
      this.updateDispositionBody({
        autoListen: true,
        greetingSyncPending: true,
        language,
        openingSpoken: true,
        processingTurn: false,
        source: this.id,
        speakText: greetingSpeakText,
        status: Status.SPEAKING_GREETING,
      });
    } else {
      this.updateDispositionBody({
        autoListen: true,
        language,
        processingTurn: false,
        source: this.id,
        status: Status.STARTING_LISTEN,
      });
    }
  }

  private handleStopListening(_signal: Signal): void {
    const {
      speaking = false,
    } = this.body ?? {};
    this.updateDispositionBody({
      autoListen: false,
      greetingSyncPending: false,
      listening: false,
      openingSpoken: false,
      processingTurn: false,
      source: this.id,
      speaking: false,
      status: speaking ? Status.STOPPING_SPEECH : Status.STOPPING_LISTEN,
      turnPrefilled: false,
      userText: undefined,
    });
  }

  private clearVoiceTurnSilenceTimer(state: VoiceTurnStreamState): void {
    if (state.silenceTimer !== undefined) {
      clearTimeout(state.silenceTimer);
      state.silenceTimer = undefined;
    }
  }

  private onVoiceTurnSilenceTimeout(
    state: VoiceTurnStreamState,
    controller: TransformStreamDefaultController<PromptDeltaChunk>,
  ): void {
    state.silenceTimer = undefined;
    const accumulated = state.accumulated.trim();
    state.accumulated = '';

    if (accumulated) {
      controller.enqueue({
        accumulated,
        delta: '',
        isLast: true,
      });
      controller.terminate();
      this.updateDispositionBody({
        listening: false,
        preparing: false,
        processingTurn: true,
        source: this.id,
        status: Status.PAUSING_LISTEN_FOR_SPEECH,
        transcriptStream: undefined,
        turnPrefilled: false,
        userText: accumulated,
      });
    }
  }

  private scheduleVoiceTurnSilenceTimeout(
    state: VoiceTurnStreamState,
    controller: TransformStreamDefaultController<PromptDeltaChunk>,
  ): void {
    this.clearVoiceTurnSilenceTimer(state);
    state.silenceTimer = setTimeout(
      () => this.onVoiceTurnSilenceTimeout(state, controller),
      VOICE_TURN_SILENCE_MS,
    );
  }

  private shareVoiceTurnStreamWithPrompt(state: VoiceTurnStreamState): void {
    if (!state.isSharedWithPrompt) {
      state.isSharedWithPrompt = true;
      this.updateDispositionBody({
        preparing: false,
        source: this.id,
        status: Status.SHARING_TRANSCRIPT_STREAM,
        turnPrefilled: true,
      });
    }
  }

  private handleVoiceTurnDeltaChunk(
    state: VoiceTurnStreamState,
    chunk: SpeechRecognitionTranscriptPayload,
    controller: TransformStreamDefaultController<PromptDeltaChunk>,
  ): void {
    const {
      listening = false,
      processingTurn = false,
      speaking = false,
    } = this.body ?? {};
    const {
      text: rawText = '',
    } = chunk ?? {};
    const delta = rawText.trim();

    if (listening && !speaking && !processingTurn && delta) {
      state.accumulated = `${state.accumulated} ${delta}`
        .replace(/\s+/g, ' ')
        .trim();
      controller.enqueue({
        accumulated: state.accumulated,
        delta,
        isLast: false,
      });
      this.scheduleVoiceTurnSilenceTimeout(state, controller);
      this.shareVoiceTurnStreamWithPrompt(state);
    }
  }

  private flushVoiceTurnDeltaStream(
    state: VoiceTurnStreamState,
    controller: TransformStreamDefaultController<PromptDeltaChunk>,
  ): void {
    this.clearVoiceTurnSilenceTimer(state);
    const accumulated = state.accumulated.trim();
    state.accumulated = '';

    if (accumulated) {
      controller.enqueue({
        accumulated,
        delta: '',
        isLast: true,
      });
    }
  }

  private createPromptDeltaStream(
    speechStream: ReadableStream<SpeechRecognitionTranscriptPayload>,
  ): ReadableStream<PromptDeltaChunk> {
    const state: VoiceTurnStreamState = {
      accumulated: '',
      isSharedWithPrompt: false,
    };
    const voiceTurnTransform = new TransformStream<
      SpeechRecognitionTranscriptPayload,
      PromptDeltaChunk
    >(
      {
        transform: (chunk, controller) =>
          this.handleVoiceTurnDeltaChunk(state, chunk, controller),
        flush: (controller) =>
          this.flushVoiceTurnDeltaStream(state, controller),
      },
      undefined,
      { highWaterMark: VOICE_TURN_BUFFER_HIGH_WATER_MARK },
    );

    return speechStream.pipeThrough(voiceTurnTransform);
  }

  private handleSpeechRecognitionStarted(signal: Signal): void {
    const {
      value,
    } = signal;
    const {
      lang = this.resolveLanguage(),
      stream,
    } = this.extractPayload<SpeechRecognitionStatusPayload>(value) ?? {};
    const promptDeltaStream =
      stream instanceof ReadableStream
        ? this.createPromptDeltaStream(stream)
        : undefined;

    this.updateDispositionBody({
      language: lang,
      listening: true,
      source: this.id,
      status: Status.LISTENING_STARTED,
      transcriptStream: promptDeltaStream,
      turnPrefilled: false,
      userText: undefined,
    });
  }

  private handleSpeechRecognitionStopped(signal: Signal): void {
    const {
      value,
    } = signal;
    const {
      lang = this.resolveLanguage(),
    } = this.extractPayload<SpeechRecognitionStatusPayload>(value) ?? {};
    this.updateDispositionBody({
      language: lang,
      listening: false,
      source: this.id,
      status: Status.LISTENING_STOPPED,
      transcriptStream: undefined,
    });
  }

  private handleSpeechRecognitionError(_signal: Signal): void {
    this.updateDispositionBody({
      listening: false,
      source: this.id,
      status: Status.LISTENING_STOPPED,
    });
  }

  private handleSpeechSynthesisStarted(_signal: Signal): void {
    const {
      autoListen = false,
      greetingSyncPending = false,
      listening = false,
    } = this.body ?? {};
    if (autoListen && listening) {
      this.updateDispositionBody({
        source: this.id,
        speaking: true,
        status: Status.PAUSING_LISTEN_FOR_SPEECH,
      });
    } else if (greetingSyncPending) {
      this.updateDispositionBody({
        greetingSyncPending: false,
        source: this.id,
        speaking: true,
        status: Status.SYNCING_GREETING,
      });
    } else {
      this.updateDispositionBody({
        source: this.id,
        speaking: true,
        status: Status.SPEECH_STARTED,
      });
    }
  }

  private handleSpeechSynthesisSpoken(_signal: Signal): void {
    const {
      autoListen = false,
    } = this.body ?? {};
    this.updateDispositionBody({
      greetingSyncPending: false,
      processingTurn: false,
      source: this.id,
      speaking: false,
      status: autoListen ? Status.STARTING_LISTEN : Status.SPEECH_FINISHED,
    });
  }

  private handleSpeechSynthesisStopped(_signal: Signal): void {
    const {
      autoListen = false,
      listening = false,
    } = this.body ?? {};
    this.updateDispositionBody({
      greetingSyncPending: false,
      processingTurn: false,
      source: this.id,
      speaking: false,
      status:
        autoListen && listening ? Status.STOPPING_LISTEN : Status.SPEECH_STOPPED,
    });
  }

  private handleSpeechSynthesisError(_signal: Signal): void {
    const {
      autoListen = false,
    } = this.body ?? {};
    this.updateDispositionBody({
      greetingSyncPending: false,
      processingTurn: false,
      source: this.id,
      speaking: false,
      status: autoListen ? Status.STARTING_LISTEN : Status.SPEECH_ERROR,
    });
  }

  private handlePromptStreamed(signal: Signal): void {
    const {
      value,
    } = signal;
    const {
      context,
      stream,
      streamId,
    } = this.extractPayload<PromptStreamResult>(value) ?? {};

    if (stream instanceof ReadableStream) {
      this.pulse(
        StreamTransformerSignalType.TRANSFORM,
        {
          context,
          maxAttempts: 0,
          mode: StreamTransformerMode.ENTRIES,
          stream,
          streamId,
        },
        `${this.id}:${STREAM_TRANSFORMER_CAPABILITY_ID}`,
      );
    } else {
      this.updateDispositionBody({
        context: 'Invalid stream payload received from Prompt capability',
        preparing: false,
        processingTurn: false,
        source: this.id,
        status: Status.ERROR,
      });
    }
  }

  private async handleStreamTransformed(signal: Signal): Promise<void> {
    const {
      value,
    } = signal;
    const {
      stream,
    } =
      this.extractPayload<
        StreamTransformerResult<Partial<AssistantResponse>>
      >(value) ?? {};

    if (stream instanceof ReadableStream) {
      const writable = this.createInferenceWritable();
      try {
        await stream.pipeTo(writable);
        this.finalizeStreamedInference();
      } catch (error) {
        this.updateDispositionBody({
          context: String(error),
          preparing: false,
          processingTurn: false,
          source: this.id,
          status: Status.ERROR,
        });
      }
    } else {
      this.updateDispositionBody({
        context:
          'Invalid transformed stream payload received from StreamTransformer',
        preparing: false,
        processingTurn: false,
        source: this.id,
        status: Status.ERROR,
      });
    }
  }

  private createInferenceWritable(): WritableStream<
    Partial<AssistantResponse>
  > {
    return new WritableStream<Partial<AssistantResponse>>({
      write: (chunk) => {
        this.hydrateInferenceChunk(chunk);
      },
    });
  }

  private hydrateInferenceChunk(chunk: Partial<AssistantResponse>): void {
    const {
      snapshotUpdated,
      speakText: rawSpeakText = '',
    } = chunk ?? {};
    const {
      preparing = false,
      status = Status.IDLE,
    } = this.body ?? {};
    const speakText = rawSpeakText.trim();
    const isWarmup = Boolean(
      preparing ||
        status === Status.WARMING_INFER ||
        status === Status.WARMING_CHUNK,
    );
    const isIntroduce =
      status === Status.STREAMING_INTRODUCE ||
      status === Status.SPEAKING_INTRODUCE ||
      status === Status.CHUNK_INTRODUCE;

    if (speakText) {
      this.updateDispositionBody({
        actions: [...DEFAULT_ACTIONS],
        heading: ASSISTANT_NAME,
        ...(!isWarmup && isIntroduce ? { openingSpoken: true } : {}),
        ...(isWarmup || isIntroduce ? { presentation: speakText } : {}),
        source: this.id,
        speakText,
        status: isWarmup
          ? Status.WARMING_CHUNK
          : isIntroduce
            ? Status.SPEAKING_INTRODUCE
            : Status.SPEAKING_INTERACT,
      });
    } else if (snapshotUpdated !== undefined) {
      const {
        userName: rawUserName = '',
      } = snapshotUpdated;
      const userNameFromDelta = rawUserName.trim();
      this.updateDispositionBody({
        snapshotUpdated,
        source: this.id,
        status: isWarmup
          ? Status.WARMING_CHUNK
          : isIntroduce
            ? Status.CHUNK_INTRODUCE
            : Status.CHUNK_INTERACT,
        ...(userNameFromDelta ? { userName: userNameFromDelta } : {}),
      });
    }
  }

  private finalizeStreamedInference(): void {
    const {
      preparing = false,
      speechReady = false,
      speakText: rawSpeakText = '',
      status = Status.IDLE,
    } = this.body ?? {};
    const speakText = rawSpeakText.trim();
    const isWarmup = Boolean(
      preparing ||
        status === Status.WARMING_INFER ||
        status === Status.WARMING_CHUNK,
    );
    const isIntroduce =
      status === Status.STREAMING_INTRODUCE ||
      status === Status.SPEAKING_INTRODUCE ||
      status === Status.CHUNK_INTRODUCE;

    if (isWarmup && speakText) {
      const canCompleteWarmup = Boolean(speechReady);
      this.updateDispositionBody({
        actions: [...DEFAULT_ACTIONS],
        heading: ASSISTANT_NAME,
        ...(canCompleteWarmup ? { preparing: false } : {}),
        presentation: speakText,
        promptReady: true,
        source: this.id,
        speakText,
        status: canCompleteWarmup ? Status.READY : Status.WARMING_SPEECH,
      });
    } else if (speakText) {
      this.updateDispositionBody({
        actions: [...DEFAULT_ACTIONS],
        heading: ASSISTANT_NAME,
        preparing: false,
        ...(isIntroduce ? { presentation: speakText } : {}),
        source: this.id,
        status: isIntroduce
          ? Status.SYNCING_INTRODUCE
          : Status.SYNCING_INTERACT,
      });
    } else {
      this.updateDispositionBody({
        context:
          'Prompt stream did not produce a valid speakText in AssistantResponse',
        preparing: false,
        processingTurn: false,
        source: this.id,
        status: Status.ERROR,
      });
    }
  }

  private handleStreamTransformerError(signal: Signal): void {
    const {
      value,
    } = signal;
    const {
      error = 'Stream transformation error',
    } = this.extractPayload<StreamTransformerErrorResult>(value) ?? {};
    this.updateDispositionBody({
      context: String(error),
      preparing: false,
      processingTurn: false,
      source: this.id,
      status: Status.ERROR,
    });
  }

  private handlePromptInferred(signal: Signal): void {
    const {
      value,
    } = signal;
    const {
      data,
    } = this.extractPayload<PromptInferResult>(value) ?? {};
    const {
      preparing = false,
      speechReady = false,
      status = Status.IDLE,
    } = this.body ?? {};
    const parsed = assistantResponseSchema.safeParse(data);
    const {
      snapshotUpdated,
      speakText: rawSpeakText = '',
    } = parsed.success ? parsed.data : {};
    const {
      userName: rawUserName = '',
    } = snapshotUpdated ?? {};
    const speakText = rawSpeakText.trim();
    const userNameFromDelta = rawUserName.trim();
    const isWarmup = Boolean(preparing || status === Status.WARMING_INFER);

    if (isWarmup && speakText) {
      const canCompleteWarmup = Boolean(speechReady);
      this.updateDispositionBody({
        actions: [...DEFAULT_ACTIONS],
        heading: ASSISTANT_NAME,
        ...(canCompleteWarmup ? { preparing: false } : {}),
        presentation: speakText,
        promptReady: true,
        source: this.id,
        speakText,
        status: canCompleteWarmup ? Status.READY : Status.WARMING_SPEECH,
        ...(userNameFromDelta ? { userName: userNameFromDelta } : {}),
      });
    } else if (speakText) {
      const isIntroduce = status === Status.STREAMING_INTRODUCE;
      this.updateDispositionBody({
        actions: [...DEFAULT_ACTIONS],
        heading: ASSISTANT_NAME,
        preparing: false,
        ...(isIntroduce ? { presentation: speakText } : {}),
        ...(snapshotUpdated !== undefined ? { snapshotUpdated } : {}),
        source: this.id,
        speakText,
        status: isIntroduce
          ? Status.SYNCING_INTRODUCE
          : Status.SYNCING_INTERACT,
        ...(userNameFromDelta ? { userName: userNameFromDelta } : {}),
      });
    } else {
      this.updateDispositionBody({
        context: 'Prompt inference did not return a valid AssistantResponse',
        preparing: false,
        processingTurn: false,
        source: this.id,
        status: Status.ERROR,
      });
    }
  }

  private handlePromptError(signal: Signal): void {
    const {
      value,
    } = signal;
    const {
      error = 'Prompt inference error',
    } = this.extractPayload<{ readonly error?: string }>(value) ?? {};
    this.updateDispositionBody({
      context: error,
      preparing: false,
      processingTurn: false,
      source: this.id,
      status: Status.ERROR,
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
