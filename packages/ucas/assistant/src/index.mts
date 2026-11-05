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
  buildAssistantSystemInstruction,
  DEFAULT_ACTIONS,
  DEFAULT_AIM_BODY,
  DEFAULT_AIM_DESCRIPTION,
  DEFAULT_CONTEXT,
  DEFAULT_IMAGINATION,
  DEFAULT_INTERACTION_INTENTION,
  DEFAULT_LIMITS,
  DEFAULT_PERSONALITY,
  DEFAULT_PRESENTATION_INTENTION,
  DEFAULT_PURPOSE,
  DEFAULT_SESSION_SNAPSHOT,
  INACTIVITY_GREETING_RESET_MS,
  PROMPT_CAPABILITY_ID,
  resolveBrowserLanguage,
  SESSION_CAPABILITY_ID,
  SESSION_SNAPSHOT_STORAGE_KEY,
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
  type AssistantAction,
  type Body,
  type InteractPayload,
  type IntroducePayload,
  type ListenPayload,
  type PreparePayload,
  type PresentedPayload,
  type SessionSnapshot,
  type SnapshotUpdated,
  type StopListeningPayload,
} from './types.mts';

interface PendingTurnDisposition {
  readonly actions: AssistantAction[];
  readonly heading: string;
  readonly isPresentation: boolean;
  readonly language: string;
  readonly mode: 'prepare' | 'introduce' | 'interact';
  readonly speakText: string;
  readonly userText?: string;
}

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
          'Consumir en streaming el ReadableStream<string> de la capacidad Prompt transformando speakText en un ReadableStream de deltas hacia SpeechSynthesis',
        handler: AssistantUca.prototype.handlePromptStreamed,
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

  private activeLanguage: string = resolveBrowserLanguage();
  private activeUserText?: string;
  private sessionSnapshot: SessionSnapshot = {
    ...DEFAULT_SESSION_SNAPSHOT,
    language: resolveBrowserLanguage(),
  };
  private userName?: string;
  private pendingTurnDisposition?: PendingTurnDisposition;
  private pendingGreetingSync = false;
  private activeGreetingText?: string;
  private pendingMode: 'prepare' | 'introduce' | 'interact' = 'introduce';
  private cachedPresentation?: PresentedPayload;
  private isPromptPrepared = false;
  private isSpeechSynthesisReady = false;
  private preparingPresentation = false;
  private activePromptGenerationId = 0;
  private consumingTranscriptStream = false;
  private transcriptStreamAbortController?: AbortController;
  private isRecognitionActive = false;
  private shouldResumeListeningAfterSpeech = false;
  private hasSpokenOpeningInPipSession = false;
  private isSpeaking = false;
  private isProcessingTurn = false;
  private hasPrefilledCurrentTurn = false;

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
          ...speechRecognitionReactTo,
          SpeechRecognitionSignalType.STARTED,
          SpeechRecognitionSignalType.TRANSCRIPT,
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
    return {
      ...this.sessionSnapshot,
    };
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
      this.catalogSession(),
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

  private catalogSession(): Cooky[number] {
    const {
      language = resolveBrowserLanguage(),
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
      language = resolveBrowserLanguage(),
    } = this.body ?? {};
    const disposition = this.createDisposition(
      Prompt.disposition,
      Prompt.AIM,
      PROMPT_CAPABILITY_ID,
      {
        imagination,
        language,
        systemInstruction: buildAssistantSystemInstruction(language),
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

  private applyHydratedSnapshot(snapshot: SessionSnapshot): void {
    this.sessionSnapshot = snapshot;
    if (snapshot.language) {
      this.activeLanguage = resolveBrowserLanguage(snapshot.language);
    }
    this.userName = snapshot.userName;
  }

  private handleSessionState(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<SessionStatePayload>(value);
    if (payload?.snapshot) {
      this.applyHydratedSnapshot(payload.snapshot);
    }
  }

  private handleSessionExpired(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<SessionStatePayload>(value);
    if (payload?.snapshot) {
      this.applyHydratedSnapshot(payload.snapshot);
    }
  }

  private handleSessionError(_signal: Signal): void {
    // Non-fatal session storage error
  }

  private handleSessionUpdated(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<SessionStatePayload>(value);
    if (payload?.snapshot) {
      this.applyHydratedSnapshot(payload.snapshot);
    }

    const pending = this.pendingTurnDisposition;
    this.pendingTurnDisposition = undefined;
    if (pending) {
      if (pending.isPresentation) {
        this.cachedPresentation = {
          actions: pending.actions,
          heading: pending.heading,
          language: pending.language,
          presentation: pending.speakText,
          speakText: pending.speakText,
          ...(this.userName !== undefined ? { userName: this.userName } : {}),
          ...(pending.userText !== undefined
            ? { userText: pending.userText }
            : {}),
        };
      }
      this.updateDispositionBody({
        actions: pending.actions,
        heading: pending.heading,
        language: pending.language,
        presentation: pending.speakText,
        snapshot: this.sessionSnapshot,
        source: `${this.id}:self`,
        speakText: pending.speakText,
        status: pending.mode,
        ...(this.userName !== undefined ? { userName: this.userName } : {}),
        ...(pending.userText !== undefined
          ? { userText: pending.userText }
          : {}),
      });
    }
  }

  private handleInnervated(): void {
    if (AssistantUca.isOffscreenScope()) {
      const language = resolveBrowserLanguage(this.body?.language);
      this.activeLanguage = language;
      if (!this.isPromptPrepared && !this.preparingPresentation) {
        this.preparingPresentation = true;
        this.pendingMode = 'prepare';
        this.activeUserText = undefined;
        this.pulse(
          PromptSignalType.PREPARE,
          {
            outputSchema: assistantResponseSchema,
            systemInstruction: buildAssistantSystemInstruction(language),
          },
          `${this.id}:${PROMPT_CAPABILITY_ID}`,
        );
      }
    }
  }

  private handleUpdated(): void {
    const {
      actions = [...DEFAULT_ACTIONS],
      heading = ASSISTANT_NAME,
      language = this.activeLanguage,
      presentation,
      source,
      speakText,
      status,
      userName = this.userName,
      userText,
    } = this.body ?? {};

    if (source === `${this.id}:self` && speakText) {
      switch (status) {
        case 'prepare':
          this.pulse(SignalType.READY, {
            actions,
            heading,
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
            ...(userName !== undefined ? { userName } : {}),
            ...(userText !== undefined ? { userText } : {}),
          });
          break;

        case 'introduce':
          this.pulse(SignalType.PRESENTED, {
            actions,
            heading,
            language,
            presentation: presentation ?? speakText,
            speakText,
            ...(userName !== undefined ? { userName } : {}),
            ...(userText !== undefined ? { userText } : {}),
          });
          break;

        default:
          break;
      }
    }
  }

  private completeWarmupIfModelsReady(): void {
    if (
      this.isPromptPrepared &&
      this.isSpeechSynthesisReady &&
      this.cachedPresentation &&
      (this.pendingMode === 'prepare' || this.pendingMode === 'introduce')
    ) {
      this.preparingPresentation = false;
      const presentedPayload = this.cachedPresentation;

      this.updateDispositionBody({
        actions: presentedPayload.actions,
        heading: presentedPayload.heading,
        language: presentedPayload.language,
        presentation: presentedPayload.presentation,
        snapshot: this.sessionSnapshot,
        source: `${this.id}:self`,
        speakText: presentedPayload.speakText,
        status: this.pendingMode,
        ...(this.userName !== undefined ? { userName: this.userName } : {}),
        ...(this.activeUserText !== undefined
          ? { userText: this.activeUserText }
          : {}),
      });
    }
  }

  private handlePrepare(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<PreparePayload>(value);
    const language = resolveBrowserLanguage(
      payload?.language ?? this.body?.language ?? this.sessionSnapshot.language,
    );
    this.activeLanguage = language;

    if (
      this.isPromptPrepared &&
      this.isSpeechSynthesisReady &&
      this.cachedPresentation
    ) {
      const presented = this.cachedPresentation;
      this.pulse(SignalType.READY, {
        actions: presented.actions,
        heading: presented.heading,
        language: this.activeLanguage,
        presentation: presented.presentation,
        ready: true,
        speakText: presented.speakText,
      });
    } else if (!this.isPromptPrepared && !this.preparingPresentation) {
      this.preparingPresentation = true;
      this.pendingMode = 'prepare';
      this.activeUserText = undefined;

      this.pulse(
        PromptSignalType.PREPARE,
        {
          outputSchema: assistantResponseSchema,
          systemInstruction: buildAssistantSystemInstruction(language),
        },
        `${this.id}:${PROMPT_CAPABILITY_ID}`,
      );
    } else if (this.isPromptPrepared && !this.isSpeechSynthesisReady) {
      this.pendingMode = 'prepare';
      this.pulse(
        SpeechSynthesisSignalType.PREPARE,
        {
          lang: language,
        },
        `${this.id}:${SPEECH_SYNTHESIS_CAPABILITY_ID}`,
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
      this.isPromptPrepared = true;
      if (!this.cachedPresentation) {
        const language = this.activeLanguage;
        this.pulse(
          PromptSignalType.INFER,
          {
            context: {
              language,
              sessionSnapshot: this.buildPromptSessionSnapshot(),
            },
            imagination: this.body?.imagination ?? DEFAULT_IMAGINATION,
            intention: DEFAULT_PRESENTATION_INTENTION,
            outputSchema: assistantResponseSchema,
            personality: this.body?.personality ?? DEFAULT_PERSONALITY,
            purpose: this.purpose,
            systemInstruction: buildAssistantSystemInstruction(language),
          },
          `${this.id}:${PROMPT_CAPABILITY_ID}`,
        );
      } else {
        this.preparingPresentation = false;
        this.completeWarmupIfModelsReady();
      }
    }
  }

  private handleSpeechSynthesisReady(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<SpeechSynthesisReadyPayload>(value);
    if (payload?.ready) {
      this.isSpeechSynthesisReady = true;
      this.completeWarmupIfModelsReady();
    }
  }

  private handleIntroduce(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<IntroducePayload>(value);
    const language = resolveBrowserLanguage(
      payload?.language ?? this.body?.language ?? this.sessionSnapshot.language,
    );
    const contextText =
      payload?.context ?? this.body?.context ?? DEFAULT_CONTEXT;
    this.activeLanguage = language;
    this.activeUserText = payload?.userText;

    if (
      this.isPromptPrepared &&
      this.isSpeechSynthesisReady &&
      this.cachedPresentation
    ) {
      this.pulse(SignalType.PRESENTED, this.cachedPresentation);
    } else if (
      this.preparingPresentation ||
      (this.isPromptPrepared && !this.isSpeechSynthesisReady)
    ) {
      this.pendingMode = 'introduce';
      if (this.isPromptPrepared && !this.isSpeechSynthesisReady) {
        this.pulse(
          SpeechSynthesisSignalType.PREPARE,
          {
            lang: language,
          },
          `${this.id}:${SPEECH_SYNTHESIS_CAPABILITY_ID}`,
        );
      }
    } else {
      this.pendingMode = 'introduce';

      this.pulse(
        PromptSignalType.STREAM,
        {
          context: {
            language,
            sessionSnapshot: this.buildPromptSessionSnapshot(),
            situation: contextText,
            ...(this.activeUserText ? { userText: this.activeUserText } : {}),
          },
          imagination: this.body?.imagination ?? DEFAULT_IMAGINATION,
          intention: DEFAULT_PRESENTATION_INTENTION,
          isLast: true,
          outputSchema: assistantResponseSchema,
          personality: this.body?.personality ?? DEFAULT_PERSONALITY,
          purpose: this.purpose,
          systemInstruction: buildAssistantSystemInstruction(language),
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
      const language = resolveBrowserLanguage(
        payload.language ?? this.body?.language ?? this.activeLanguage,
      );
      this.preparingPresentation = false;
      this.activeLanguage = language;
      this.activeUserText = payload.userText;
      this.pendingMode = 'interact';

      this.pulse(
        PromptSignalType.STREAM,
        {
          accumulated: payload.userText,
          context: {
            sessionSnapshot: this.buildPromptSessionSnapshot(),
            ...(payload.context ? { situation: payload.context } : {}),
            userText: payload.userText,
          },
          delta: payload.userText,
          imagination: this.body?.imagination ?? DEFAULT_IMAGINATION,
          intention: DEFAULT_INTERACTION_INTENTION,
          isLast: true,
          outputSchema: assistantResponseSchema,
          personality: this.body?.personality ?? DEFAULT_PERSONALITY,
          purpose: this.purpose,
          systemInstruction: buildAssistantSystemInstruction(language),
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
    const language = resolveBrowserLanguage(
      payload?.language ?? this.body?.language ?? this.activeLanguage,
    );
    this.activeLanguage = language;
    this.shouldResumeListeningAfterSpeech = true;
    this.isProcessingTurn = false;

    const greetingSpeakText = this.cachedPresentation?.speakText?.trim() ?? '';
    const shouldSpeakInitialGreeting =
      Boolean(greetingSpeakText) &&
      !this.isSpeaking &&
      (!this.hasSpokenOpeningInPipSession ||
        (this.pendingMode !== 'interact' &&
          (!this.sessionSnapshot.presentacion ||
            !this.sessionSnapshot.saludo.value)));

    if (shouldSpeakInitialGreeting) {
      this.hasSpokenOpeningInPipSession = true;
      this.pendingGreetingSync = true;
      this.activeGreetingText = greetingSpeakText;
      const greetingStream = new ReadableStream<string>({
        start: (controller) => {
          controller.enqueue(greetingSpeakText);
          controller.close();
        },
      });
      this.pulse(
        SpeechSynthesisSignalType.STREAM,
        {
          lang: language,
          stream: greetingStream,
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
    this.hasSpokenOpeningInPipSession = false;
    this.transcriptStreamAbortController?.abort();
    this.transcriptStreamAbortController = undefined;
    this.consumingTranscriptStream = false;
    this.isRecognitionActive = false;
    this.isProcessingTurn = false;
    this.hasPrefilledCurrentTurn = false;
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
          abort: payload?.abort ?? true,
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
    const shouldPrefillEnvelope =
      !isLast && !delta && !this.hasPrefilledCurrentTurn;

    if (
      this.isRecognitionActive &&
      accumulated &&
      (delta || isLast || shouldPrefillEnvelope)
    ) {
      const language = this.activeLanguage;
      if (isLast) {
        this.hasPrefilledCurrentTurn = false;
        this.activeUserText = accumulated;
        this.preparingPresentation = false;
        this.pendingMode = 'interact';
        this.isProcessingTurn = true;
      } else {
        this.hasPrefilledCurrentTurn = true;
      }

      this.pulse(
        PromptSignalType.STREAM,
        {
          accumulated,
          context: {
            sessionSnapshot: this.buildPromptSessionSnapshot(),
            userText: accumulated,
          },
          delta,
          imagination: this.body?.imagination ?? DEFAULT_IMAGINATION,
          intention: DEFAULT_INTERACTION_INTENTION,
          isLast,
          outputSchema: assistantResponseSchema,
          personality: this.body?.personality ?? DEFAULT_PERSONALITY,
          purpose: this.purpose,
          systemInstruction: buildAssistantSystemInstruction(language),
        },
        `${this.id}:${PROMPT_CAPABILITY_ID}`,
      );
    }
  }

  private bindSpeechRecognitionStream(
    stream: ReadableStream<SpeechRecognitionTranscriptDelta>,
  ): void {
    this.transcriptStreamAbortController?.abort();
    const controller = new AbortController();
    this.transcriptStreamAbortController = controller;
    this.consumingTranscriptStream = true;
    const writable = new WritableStream<SpeechRecognitionTranscriptDelta>({
      write: (deltaPayload) => {
        if (
          this.isRecognitionActive &&
          !this.isSpeaking &&
          !this.isProcessingTurn &&
          !controller.signal.aborted
        ) {
          this.dispatchTranscriptDeltaToPrompt(deltaPayload);
        }
      },
      close: () => {
        if (this.transcriptStreamAbortController === controller) {
          this.consumingTranscriptStream = false;
        }
      },
      abort: () => {
        if (this.transcriptStreamAbortController === controller) {
          this.consumingTranscriptStream = false;
        }
      },
    });

    void stream.pipeTo(writable, { signal: controller.signal }).catch(() => {
      if (this.transcriptStreamAbortController === controller) {
        this.consumingTranscriptStream = false;
      }
    });
  }

  private handleSpeechRecognitionStarted(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<SpeechRecognitionStatusPayload>(value);
    this.isRecognitionActive = true;
    this.hasPrefilledCurrentTurn = false;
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
    this.transcriptStreamAbortController?.abort();
    this.transcriptStreamAbortController = undefined;
    this.isRecognitionActive = false;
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
    if (this.isRecognitionActive && !this.isSpeaking && payload) {
      const accumulated =
        payload.accumulated?.trim() || payload.transcript?.trim() || '';
      const isLast = Boolean(payload.isLast ?? payload.isFinal);
      if (accumulated && !this.isProcessingTurn) {
        this.activeUserText = accumulated;
      }
      if (!this.consumingTranscriptStream && !this.isProcessingTurn) {
        this.dispatchTranscriptDeltaToPrompt(payload);
      } else if (isLast && accumulated) {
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
    this.transcriptStreamAbortController?.abort();
    this.transcriptStreamAbortController = undefined;
    this.isRecognitionActive = false;
    this.consumingTranscriptStream = false;
    this.pulse(SignalType.LISTENING, {
      language: this.activeLanguage,
      listening: false,
    });
  }

  private handleSpeechSynthesisStarted(_signal: Signal): void {
    this.isSpeaking = true;

    if (this.shouldResumeListeningAfterSpeech && this.isRecognitionActive) {
      this.pulse(
        SpeechRecognitionSignalType.STOP,
        {
          abort: true,
        },
        `${this.id}:${SPEECH_RECOGNITION_CAPABILITY_ID}`,
      );
    } else if (this.pendingGreetingSync) {
      this.pendingGreetingSync = false;
      const greetingText =
        this.activeGreetingText ?? this.cachedPresentation?.speakText ?? '';
      this.activeGreetingText = undefined;
      this.pulse(
        SessionSignalType.UPDATE,
        {
          isPresentation: true,
          language: this.activeLanguage,
          snapshotUpdated: {
            presentacion: true,
            saludo: true,
          },
          speakText: greetingText,
        },
        `${this.id}:${SESSION_CAPABILITY_ID}`,
      );
    }
  }

  private handleSpeechSynthesisSpoken(_signal: Signal): void {
    this.isSpeaking = false;
    this.isProcessingTurn = false;
    this.pendingGreetingSync = false;
    this.activeGreetingText = undefined;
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
    this.pendingGreetingSync = false;
    this.activeGreetingText = undefined;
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
    this.pendingGreetingSync = false;
    this.activeGreetingText = undefined;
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
    onRawDelta?: (chunk: string) => void,
  ): TransformStream<string, string> {
    let rawAccumulated = '';
    let emittedSpeakTextLength = 0;
    let completedFlushed = false;

    return new TransformStream<string, string>({
      transform: (chunk, controller) => {
        const textChunk = String(chunk ?? '');
        if (textChunk && !completedFlushed) {
          rawAccumulated += textChunk;
          onRawDelta?.(textChunk);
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
                controller.terminate();
              }
            }
          } else if (
            completed &&
            !completedFlushed &&
            emittedSpeakTextLength > 0
          ) {
            completedFlushed = true;
            controller.enqueue('\n');
            controller.terminate();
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
      if (modeAtStart === 'interact' || modeAtStart === 'introduce') {
        const [rawSpeechBranch, rawCompletionBranch] = stream.tee();
        const speakDeltaTransform = this.createSpeakTextDeltaTransformStream();
        const speechStream = rawSpeechBranch.pipeThrough(speakDeltaTransform);
        this.pulse(
          SpeechSynthesisSignalType.STREAM,
          {
            lang: this.activeLanguage,
            stream: speechStream,
          },
          `${this.id}:${SPEECH_SYNTHESIS_CAPABILITY_ID}`,
        );
        void this.consumeCompletionStream(rawCompletionBranch, generationId);
      } else {
        void this.consumeCompletionStream(stream, generationId);
      }
    } else {
      this.preparingPresentation = false;
      this.isProcessingTurn = false;
      this.pulse(SignalType.ERROR, {
        error: 'Invalid stream payload received from Prompt capability',
      });
    }
  }

  private async consumeCompletionStream(
    stream: ReadableStream<string>,
    generationId: number,
  ): Promise<void> {
    let streamFailed = false;
    let accumulatedJson = '';
    let speakTextCompletedAt = 0;
    const reader = stream.getReader();

    try {
      let reading = true;
      while (reading) {
        const remainingPostSpeakMs =
          speakTextCompletedAt > 0
            ? Math.max(120, 1800 - (Date.now() - speakTextCompletedAt))
            : 4500;
        let timeoutId: ReturnType<typeof setTimeout> | undefined;
        const readResult = await Promise.race([
          reader.read(),
          new Promise<{ done: true; value: undefined }>((resolve) => {
            timeoutId = setTimeout(() => {
              resolve({ done: true, value: undefined });
            }, remainingPostSpeakMs);
          }),
        ]);
        if (timeoutId !== undefined) {
          clearTimeout(timeoutId);
        }
        if (readResult.done) {
          reading = false;
          void reader.cancel().catch(() => {
            // Ignore cancel errors on timed-out or completed stream
          });
        } else {
          const textChunk = String(readResult.value ?? '');
          if (textChunk) {
            accumulatedJson += textChunk;
            if (
              speakTextCompletedAt === 0 &&
              AssistantUca.extractPartialSpeakText(accumulatedJson).completed
            ) {
              speakTextCompletedAt = Date.now();
            }
            if (accumulatedJson.length >= 1200) {
              reading = false;
              void reader.cancel().catch(() => {
                // Ignore cancel errors on length cutoff
              });
            }
          }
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

    if (this.activePromptGenerationId === generationId) {
      if (streamFailed || !accumulatedJson.trim()) {
        this.preparingPresentation = false;
        this.isProcessingTurn = false;
        this.pulse(SignalType.ERROR, {
          error: 'Prompt stream finished without a valid response',
        });
      } else {
        this.finalizeStreamedResponse(accumulatedJson);
      }
    }
  }

  private dispatchSessionTurnUpdate(
    speakText: string,
    snapshotUpdated: SnapshotUpdated | undefined,
  ): void {
    const isPresentation = this.pendingMode !== 'interact';
    const actions = [...DEFAULT_ACTIONS];
    const userText = this.activeUserText;

    this.pendingTurnDisposition = {
      actions,
      heading: ASSISTANT_NAME,
      isPresentation,
      language: this.activeLanguage,
      mode: this.pendingMode,
      speakText,
      ...(userText !== undefined ? { userText } : {}),
    };

    this.pulse(
      SessionSignalType.UPDATE,
      {
        isPresentation,
        language: this.activeLanguage,
        ...(snapshotUpdated !== undefined ? { snapshotUpdated } : {}),
        speakText,
        ...(userText !== undefined ? { userText } : {}),
      },
      `${this.id}:${SESSION_CAPABILITY_ID}`,
    );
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
    const partialExtracted =
      AssistantUca.extractPartialSpeakText(rawOutput).text.trim();
    const speakText = parsed.success
      ? parsed.data.speakText.trim() || partialExtracted
      : partialExtracted;
    const snapshotUpdated = parsed.success
      ? parsed.data.snapshotUpdated
      : undefined;

    if (speakText) {
      this.dispatchSessionTurnUpdate(speakText, snapshotUpdated);
    } else {
      this.isProcessingTurn = false;
      this.pulse(SignalType.ERROR, {
        error: 'Prompt response did not contain speakText',
      });
    }
  }

  private handlePromptInferred(signal: Signal): void {
    const {
      value,
    } = signal;
    const result = this.extractPayload<PromptInferResult>(value);
    const parsed = assistantResponseSchema.safeParse(result?.data);
    const speakText = parsed.success ? parsed.data.speakText.trim() : '';
    const snapshotUpdated = parsed.success
      ? parsed.data.snapshotUpdated
      : undefined;

    if (this.pendingMode === 'prepare' && speakText) {
      const userNameFromDelta = snapshotUpdated?.userName?.trim();
      if (userNameFromDelta) {
        this.userName = userNameFromDelta;
      }
      this.cachedPresentation = {
        actions: [...DEFAULT_ACTIONS],
        heading: ASSISTANT_NAME,
        language: this.activeLanguage,
        presentation: speakText,
        speakText,
        ...(this.userName !== undefined ? { userName: this.userName } : {}),
        ...(this.activeUserText !== undefined
          ? { userText: this.activeUserText }
          : {}),
      };
      this.completeWarmupIfModelsReady();
    } else if (speakText) {
      this.preparingPresentation = false;
      this.dispatchSessionTurnUpdate(speakText, snapshotUpdated);
    } else {
      this.preparingPresentation = false;
      this.isProcessingTurn = false;
      this.pulse(SignalType.ERROR, {
        error: 'Prompt inference did not return a valid AssistantResponse',
      });
    }
  }

  private handlePromptError(signal: Signal): void {
    const {
      value,
    } = signal;
    const errorPayload = this.extractPayload<{ readonly error?: string }>(value);
    this.preparingPresentation = false;
    this.isProcessingTurn = false;
    this.pulse(SignalType.ERROR, {
      error: errorPayload?.error ?? 'Prompt inference error',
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
