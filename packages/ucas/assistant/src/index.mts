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
  buildAssistantSystemInstruction,
  DEFAULT_AIM_BODY,
  DEFAULT_AIM_DESCRIPTION,
  DEFAULT_CONTEXT,
  DEFAULT_IMAGINATION,
  DEFAULT_LIMITS,
  DEFAULT_PURPOSE,
  DEFAULT_SESSION_SNAPSHOT,
  INACTIVITY_GREETING_RESET_MS,
  PROMPT_CAPABILITY_ID,
  resolveBrowserLanguage,
  resolveSessionPresentation,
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
          'Aplicar la presentación de respaldo de Nhiko si la capacidad Prompt falla o no está disponible',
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

  private static stripRedundantGreetingPrefix(
    text: string,
    shouldStrip: boolean,
  ): string {
    let result = text;
    if (shouldStrip && result) {
      let cleaned = result.trimStart();
      let changed = true;
      while (changed && cleaned) {
        changed = false;
        const greetingMatch =
          /^[¡!¿?\s]*(?:hola(?:\s+de\s+nuevo)?|buenos\s+d[ií]as|buenas\s+tardes|buenas\s+noches|buenas|bienvenid[oa])(?:\s+[a-záéíóúñü]+)?\s*[,.!:;¡!]\s*/i.exec(
            cleaned,
          );
        if (greetingMatch && greetingMatch[0].length < cleaned.length) {
          cleaned = cleaned.slice(greetingMatch[0].length).trimStart();
          changed = true;
        }
        const selfIntroMatch =
          /^[¡!¿?\s]*(?:soy\s+nhiko|me\s+llamo\s+nhiko)\s*[,.!:;¡!]\s*/i.exec(
            cleaned,
          );
        if (selfIntroMatch && selfIntroMatch[0].length < cleaned.length) {
          cleaned = cleaned.slice(selfIntroMatch[0].length).trimStart();
          changed = true;
        }
      }
      if (cleaned && cleaned !== result.trimStart()) {
        const firstChar = cleaned.charAt(0);
        result =
          firstChar === '¿' && cleaned.length > 1
            ? `¿${cleaned.charAt(1).toUpperCase()}${cleaned.slice(2)}`
            : `${firstChar.toUpperCase()}${cleaned.slice(1)}`;
      }
    }
    return result;
  }

  private static startsWithPotentialGreeting(text: string): boolean {
    return /^[¡!¿?\s]*(?:h(?:o(?:l(?:a)?)?)?|buen(?:o|a)?|soy\s+nhiko)/i.test(
      text.trimStart(),
    );
  }

  private static normalizeEnumToken(raw: unknown): string {
    return typeof raw === 'string'
      ? raw
          .trim()
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[\s-]+/g, '_')
      : '';
  }

  private static parseSpokenNumberToken(raw: string): number | undefined {
    const tokenMap: Readonly<Record<string, number>> = {
      cinco: 5,
      cinq: 5,
      cuatro: 4,
      deux: 2,
      diez: 10,
      dois: 2,
      dos: 2,
      drei: 3,
      due: 2,
      duas: 2,
      four: 4,
      funf: 5,
      nueve: 9,
      ocho: 8,
      one: 1,
      quatre: 4,
      quattro: 4,
      quatro: 4,
      seis: 6,
      siete: 7,
      three: 3,
      tre: 3,
      tres: 3,
      trois: 3,
      two: 2,
      um: 1,
      uma: 1,
      un: 1,
      una: 1,
      uno: 1,
      vier: 4,
      zwei: 2,
    };
    const normalized = AssistantUca.normalizeEnumToken(raw);
    return tokenMap[normalized];
  }

  private static coerceOptionalNumber(raw: unknown): number | undefined {
    let parsed: number | undefined;
    if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
      parsed = raw;
    } else if (typeof raw === 'string' && raw.trim()) {
      const trimmed = raw.trim();
      const spokenDirect = AssistantUca.parseSpokenNumberToken(trimmed);
      if (spokenDirect !== undefined) {
        parsed = spokenDirect;
      } else {
        const numeric = Number(
          trimmed
            .replace(/\./g, '')
            .replace(',', '.')
            .replace(/[^\d.]/g, ''),
        );
        if (Number.isFinite(numeric) && numeric > 0) {
          parsed = numeric;
        } else {
          const words = trimmed.split(/\s+/);
          for (const word of words) {
            if (parsed === undefined) {
              const candidate = AssistantUca.parseSpokenNumberToken(
                word.replace(/[.,!?;:¡¿"']/g, ''),
              );
              if (candidate !== undefined) {
                parsed = candidate;
              }
            }
          }
        }
      }
    }
    return parsed;
  }

  private static extractFallbackRequirement(
    userText: string | undefined,
    snapshot: SessionSnapshot,
  ): NonNullable<SnapshotUpdated['requisitos']>[number] | undefined {
    let extracted:
      | NonNullable<SnapshotUpdated['requisitos']>[number]
      | undefined;
    const raw = (userText ?? '').trim();
    if (raw) {
      const explicitBedroomMatch =
        /\b(\d+|un|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|one|two|three|four|five)\s*(?:o\s*(?:\d+|dos|tres|cuatro|cinco|seis)\s*)?(?:habitaci[oó]n(?:es)?|dormitorios?|cuartos?|alcoba(?:s)?|bedrooms?|chambres?|zimmer|camere|quartos?)\b/i.exec(
          raw,
        ) ??
        /\b(?:habitaci[oó]n(?:es)?|dormitorios?|cuartos?)\s*(?:de\s+|:\s*)?(\d+|un|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)\b/i.exec(
          raw,
        );
      let numeroHabitaciones = explicitBedroomMatch?.[1]
        ? AssistantUca.coerceOptionalNumber(explicitBedroomMatch[1])
        : undefined;

      const lastSpeakText = snapshot.lastIteration?.speakText ?? '';
      const askedForBathrooms = /(?:ba[ñn]os?|aseos?|bathrooms?|salles?\s+de\s+bain)/i.test(
        lastSpeakText,
      );
      const askedForBedrooms =
        !askedForBathrooms &&
        /(?:cu[aá]ntas\s+habitaciones|cu[aá]ntos\s+dormitorios|n[uú]mero\s+de\s+habitaciones|habitaciones|dormitorios|cuartos|alcoba|bedrooms?|chambres?|zimmer|camere|quartos?)/i.test(
          lastSpeakText,
        );
      const isStandaloneRoomCountReply =
        !askedForBathrooms &&
        /^[¡!¿?\s]*(?:(?:quiero|busco|prefiero|me\s+gustar[ií]a|necesito)(?:\s+que\s+tenga|\s+un\s+piso\s+de|\s+una\s+casa\s+de|\s+algo\s+de)?\s+)?(?:de\s+|con\s+|unas?\s+|al\s+menos\s+|m[ií]nimo\s+|pues\s+|entre\s+|que\s+tenga\s+|ser[ií]an?\s+|como\s+m[ií]nimo\s+)?(\d+|un|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)(?:\s*(?:o|y|a)\s*(?:\d+|dos|tres|cuatro|cinco|seis))?(?:\s+como\s+m[ií]nimo|\s+por\s+lo\s+menos|\s+me\s+vale|\s+estar[ií]a\s+bien)?[.,!?;:¡¿\s]*$/i.test(
          raw,
        );
      const hasIncompleteRequirementMissingBedrooms = Boolean(
        !askedForBathrooms &&
          snapshot.requisitos.length > 0 &&
          snapshot.requisitos.some(
            (req) => req.numeroHabitaciones === undefined,
          ) &&
          /\b(?:quiero\s+que\s+tenga|que\s+tenga|con\s+al\s+menos|al\s+menos|m[ií]nimo|de\s+unas?|con\s+unas?)\s+(\d+|un|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)\b/i.test(
            raw,
          ),
      );
      if (
        numeroHabitaciones === undefined &&
        (askedForBedrooms ||
          isStandaloneRoomCountReply ||
          hasIncompleteRequirementMissingBedrooms)
      ) {
        const contextualBedroomMatch =
          /\b(\d+|un|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|one|two|three|four|five)\b/i.exec(
            raw,
          );
        const candidateNum = contextualBedroomMatch?.[1]
          ? AssistantUca.coerceOptionalNumber(contextualBedroomMatch[1])
          : undefined;
        if (
          candidateNum !== undefined &&
          candidateNum >= 1 &&
          candidateNum <= 12
        ) {
          numeroHabitaciones = candidateNum;
        }
      }

      const explicitBathroomMatch =
        /\b(\d+|un|uno|una|dos|tres|cuatro|cinco)\s*(?:ba[ñn]os?|aseos?)\b/i.exec(
          raw,
        );
      let numeroBanos = explicitBathroomMatch?.[1]
        ? AssistantUca.coerceOptionalNumber(explicitBathroomMatch[1])
        : undefined;
      if (numeroBanos === undefined && askedForBathrooms) {
        const contextualBathroomMatch =
          /\b(\d+|un|uno|una|dos|tres|cuatro|cinco)\b/i.exec(raw);
        const candidateBanos = contextualBathroomMatch?.[1]
          ? AssistantUca.coerceOptionalNumber(contextualBathroomMatch[1])
          : undefined;
        if (
          candidateBanos !== undefined &&
          candidateBanos >= 1 &&
          candidateBanos <= 10
        ) {
          numeroBanos = candidateBanos;
        }
      }

      const explicitMetrosMatch =
        /\b(\d{2,4})\s*(?:metros?(?:\s+cuadrados?)?|m2|m²)\b/i.exec(raw);
      const metros = explicitMetrosMatch?.[1]
        ? AssistantUca.coerceOptionalNumber(explicitMetrosMatch[1])
        : undefined;

      const hasCompra = /\b(?:comprar|compra)\b/i.test(raw);
      const hasAlquiler = /\b(?:alquilar|alquiler)\b/i.test(raw);
      const operacion = hasCompra
        ? ('compra' as const)
        : hasAlquiler
          ? ('alquiler' as const)
          : undefined;

      const candidate = {
        ...(operacion ? { operacion } : {}),
        ...(metros !== undefined ? { metros } : {}),
        ...(numeroHabitaciones !== undefined ? { numeroHabitaciones } : {}),
        ...(numeroBanos !== undefined ? { numeroBanos } : {}),
      };
      if (Object.keys(candidate).length > 0) {
        extracted = candidate;
      }
    }
    return extracted;
  }

  private static extractFallbackUserName(
    userText: string | undefined,
    snapshot: SessionSnapshot,
  ): string | undefined {
    let extracted: string | undefined;
    const raw = (userText ?? '').trim();
    if (raw) {
      const explicitMatch =
        /(?:me\s+llamo|mi\s+nombre\s+es|soy)\s+([a-záéíóúñü]{2,20})/i.exec(
          raw,
        );
      const askedForName = Boolean(
        !snapshot.userName &&
          snapshot.lastIteration?.speakText &&
          /(?:c[oó]mo\s+te\s+llamas|what\s+is\s+your\s+name|comment\s+tu\s+t|wie\s+hei|come\s+ti\s+chiami|como\s+voc[eê]\s+se\s+chama)/i.test(
            snapshot.lastIteration.speakText,
          ),
      );
      let candidate = explicitMatch?.[1]?.trim();
      if (!candidate && askedForName) {
        const stripped = raw
          .replace(
            /^[¡!¿?\s]*(?:hola|buenos\s+d[ií]as|buenas\s+tardes|buenas\s+noches|buenas|pues|eh|nada)\s*[,.!]?\s*/i,
            '',
          )
          .replace(/[.,!?;:¡¿"']/g, '')
          .trim();
        const tokens = stripped.split(/\s+/).filter(Boolean);
        if (tokens.length >= 1 && tokens.length <= 2) {
          const firstWord = tokens[0] ?? '';
          const nonNameStopWords = new Set([
            'hola',
            'nhiko',
            'piso',
            'casa',
            'comprar',
            'compra',
            'alquilar',
            'alquiler',
            'busco',
            'quiero',
            'si',
            'sí',
            'no',
            'vale',
            'ok',
          ]);
          if (
            /^[a-záéíóúñü]{2,20}$/i.test(firstWord) &&
            !nonNameStopWords.has(firstWord.toLowerCase())
          ) {
            candidate = firstWord;
          }
        }
      }
      if (candidate && candidate.toLowerCase() !== 'nhiko') {
        extracted = `${candidate.charAt(0).toUpperCase()}${candidate.slice(1).toLowerCase()}`;
      }
    }
    return extracted;
  }

  private static sanitizeHousingRequirement(
    rawItem: unknown,
  ): SnapshotUpdated['requisitos'] extends (infer T)[] | undefined
    ? T | undefined
    : never {
    let result:
      | NonNullable<SnapshotUpdated['requisitos']>[number]
      | undefined;
    if (rawItem && typeof rawItem === 'object') {
      const record = rawItem as Record<string, unknown>;
      const opToken = AssistantUca.normalizeEnumToken(record.operacion);
      const operacion =
        opToken === 'compra' || opToken === 'comprar'
          ? ('compra' as const)
          : opToken === 'alquiler' || opToken === 'alquilar'
            ? ('alquiler' as const)
            : undefined;
      const zona =
        typeof record.zona === 'string' && record.zona.trim()
          ? record.zona.trim()
          : undefined;
      const provincia =
        typeof record.provincia === 'string' && record.provincia.trim()
          ? record.provincia.trim()
          : undefined;
      const barrio =
        typeof record.barrio === 'string' && record.barrio.trim()
          ? record.barrio.trim()
          : undefined;
      const validTypes = new Set([
        'piso',
        'atico',
        'duplex',
        'estudio',
        'chalet',
        'adosado',
        'bajo',
        'loft',
      ]);
      const rawTypes = Array.isArray(record.tiposVivienda)
        ? record.tiposVivienda
        : typeof record.tiposVivienda === 'string'
          ? [record.tiposVivienda]
          : [];
      const tiposVivienda = rawTypes
        .map((item) => AssistantUca.normalizeEnumToken(item))
        .filter((item): item is NonNullable<
          NonNullable<SnapshotUpdated['requisitos']>[number]['tiposVivienda']
        >[number] => validTypes.has(item));
      const metros = AssistantUca.coerceOptionalNumber(
        record.metros ?? record.superficie ?? record.m2,
      );
      const numeroHabitaciones = AssistantUca.coerceOptionalNumber(
        record.numeroHabitaciones ??
          record.habitaciones ??
          record.dormitorios ??
          record.bedrooms ??
          record.rooms,
      );
      const numeroBanos = AssistantUca.coerceOptionalNumber(
        record.numeroBanos ?? record.banos ?? record.baños ?? record.bathrooms,
      );
      const presupuestoMax = AssistantUca.coerceOptionalNumber(
        record.presupuestoMax ?? record.presupuesto ?? record.precioMax,
      );
      const presupuestoMin = AssistantUca.coerceOptionalNumber(
        record.presupuestoMin ?? record.precioMin,
      );
      const estadoToken = AssistantUca.normalizeEnumToken(record.estado);
      const estado:
        | 'obra_nueva'
        | 'buen_estado'
        | 'a_reformar'
        | undefined =
        estadoToken === 'obra_nueva'
          ? ('obra_nueva' as const)
          : estadoToken === 'buen_estado'
            ? ('buen_estado' as const)
            : estadoToken === 'a_reformar'
              ? ('a_reformar' as const)
              : undefined;
      const validExtras = new Set([
        'garaje',
        'terraza',
        'ascensor',
        'piscina',
        'trastero',
        'exterior',
        'amueblado',
        'aire_acondicionado',
        'calefaccion',
        'jardin',
        'balcon',
      ]);
      const rawExtras = Array.isArray(record.extras)
        ? record.extras
        : typeof record.extras === 'string'
          ? [record.extras]
          : [];
      const extras = rawExtras
        .map((item) => AssistantUca.normalizeEnumToken(item))
        .filter((item): item is NonNullable<
          NonNullable<SnapshotUpdated['requisitos']>[number]['extras']
        >[number] => validExtras.has(item));

      const candidate = {
        ...(operacion ? { operacion } : {}),
        ...(zona ? { zona } : {}),
        ...(provincia ? { provincia } : {}),
        ...(barrio ? { barrio } : {}),
        ...(tiposVivienda.length > 0 ? { tiposVivienda } : {}),
        ...(metros !== undefined ? { metros } : {}),
        ...(numeroHabitaciones !== undefined ? { numeroHabitaciones } : {}),
        ...(numeroBanos !== undefined ? { numeroBanos } : {}),
        ...(presupuestoMax !== undefined ? { presupuestoMax } : {}),
        ...(presupuestoMin !== undefined ? { presupuestoMin } : {}),
        ...(estado ? { estado } : {}),
        ...(extras.length > 0 ? { extras } : {}),
      };
      if (Object.keys(candidate).length > 0) {
        result = candidate;
      }
    }
    return result;
  }

  private static extractResilientSnapshotUpdated(
    parsedJson: unknown,
    userText: string | undefined,
    currentSnapshot: SessionSnapshot,
  ): SnapshotUpdated {
    const rawRoot =
      parsedJson && typeof parsedJson === 'object'
        ? (parsedJson as Record<string, unknown>)
        : {};
    const rawUpdate =
      rawRoot.snapshotUpdated && typeof rawRoot.snapshotUpdated === 'object'
        ? (rawRoot.snapshotUpdated as Record<string, unknown>)
        : {};

    const llmUserName =
      typeof rawUpdate.userName === 'string' && rawUpdate.userName.trim()
        ? rawUpdate.userName.trim()
        : undefined;
    const fallbackUserName = AssistantUca.extractFallbackUserName(
      userText,
      currentSnapshot,
    );
    const rawResolvedUserName =
      llmUserName && llmUserName.toLowerCase() !== 'nhiko'
        ? llmUserName
        : fallbackUserName;
    const resolvedUserName = rawResolvedUserName
      ? rawResolvedUserName
          .split(/\s+/)
          .filter(Boolean)
          .map(
            (token) =>
              `${token.charAt(0).toUpperCase()}${token.slice(1).toLowerCase()}`,
          )
          .join(' ')
      : undefined;

    const rawRequisitos = Array.isArray(rawUpdate.requisitos)
      ? rawUpdate.requisitos
      : [];
    const sanitizedRequisitos = rawRequisitos
      .map((item) => AssistantUca.sanitizeHousingRequirement(item))
      .filter(
        (
          item,
        ): item is NonNullable<SnapshotUpdated['requisitos']>[number] =>
          Boolean(item),
      );
    const fallbackRequirement = AssistantUca.extractFallbackRequirement(
      userText,
      currentSnapshot,
    );
    if (fallbackRequirement) {
      if (sanitizedRequisitos.length === 0) {
        sanitizedRequisitos.push(fallbackRequirement);
      } else {
        const lastIdx = sanitizedRequisitos.length - 1;
        const lastReq = sanitizedRequisitos[lastIdx];
        if (lastReq) {
          sanitizedRequisitos[lastIdx] = {
            ...lastReq,
            ...fallbackRequirement,
          };
        }
      }
    }

    const language =
      typeof rawUpdate.language === 'string' && rawUpdate.language.trim()
        ? rawUpdate.language.trim()
        : undefined;

    return {
      ...(language ? { language } : {}),
      ...(resolvedUserName ? { userName: resolvedUserName } : {}),
      ...(sanitizedRequisitos.length > 0
        ? { requisitos: sanitizedRequisitos }
        : {}),
    };
  }

  private buildPromptSessionSnapshot(): SessionSnapshot {
    const shouldStripGreeting = Boolean(
      this.sessionSnapshot.presentacion && this.sessionSnapshot.saludo.value,
    );
    const lastIteration = this.sessionSnapshot.lastIteration;
    return {
      ...this.sessionSnapshot,
      ...(lastIteration
        ? {
            lastIteration: {
              ...lastIteration,
              speakText: AssistantUca.stripRedundantGreetingPrefix(
                lastIteration.speakText,
                shouldStripGreeting,
              ),
            },
          }
        : {}),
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

  private refreshCachedPresentation(language: string): PresentedPayload {
    const sessionCopy = resolveSessionPresentation(
      language,
      this.sessionSnapshot,
    );
    const actions = [...sessionCopy.actions];
    const presented: PresentedPayload = {
      actions,
      heading: sessionCopy.heading,
      language,
      presentation: sessionCopy.speakText,
      speakText: sessionCopy.speakText,
      ...(this.userName !== undefined ? { userName: this.userName } : {}),
      ...(this.activeUserText !== undefined
        ? { userText: this.activeUserText }
        : {}),
    };
    this.cachedPresentation = presented;
    return presented;
  }

  private applyHydratedSnapshot(snapshot: SessionSnapshot): void {
    this.sessionSnapshot = snapshot;
    if (snapshot.language) {
      this.activeLanguage = resolveBrowserLanguage(snapshot.language);
    }
    this.userName = snapshot.userName;
    this.refreshCachedPresentation(this.activeLanguage);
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
      actions = [],
      heading,
      language = this.activeLanguage,
      presentation,
      source,
      speakText,
      status,
      userName = this.userName,
      userText,
    } = this.body ?? {};

    if (source === `${this.id}:self` && speakText) {
      const fallback = resolveSessionPresentation(
        language,
        this.sessionSnapshot,
      );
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
            ...(userName !== undefined ? { userName } : {}),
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
      (this.pendingMode === 'prepare' || this.pendingMode === 'introduce')
    ) {
      this.preparingPresentation = false;
      const language = this.activeLanguage;
      const presentedPayload = this.refreshCachedPresentation(language);

      this.updateDispositionBody({
        actions: presentedPayload.actions,
        heading: presentedPayload.heading,
        language,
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
      const presented = this.refreshCachedPresentation(this.activeLanguage);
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
      this.preparingPresentation = false;
      this.completeWarmupIfModelsReady();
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
    const fallback = resolveSessionPresentation(language, this.sessionSnapshot);
    this.activeLanguage = language;
    this.activeUserText = payload?.userText;

    if (
      this.isPromptPrepared &&
      this.isSpeechSynthesisReady &&
      this.cachedPresentation
    ) {
      const readyPayload = this.refreshCachedPresentation(language);
      this.pulse(SignalType.PRESENTED, readyPayload);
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
            sessionSnapshot: this.buildPromptSessionSnapshot(),
            situation: contextText,
            userText: this.activeUserText ?? fallback.defaultUserText,
          },
          imagination: this.body?.imagination ?? DEFAULT_IMAGINATION,
          isLast: true,
          outputSchema: assistantResponseSchema,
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
          isLast: true,
          outputSchema: assistantResponseSchema,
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

    const shouldSpeakInitialGreeting =
      !this.isSpeaking &&
      (!this.hasSpokenOpeningInPipSession ||
        (this.pendingMode !== 'interact' &&
          (!this.sessionSnapshot.presentacion ||
            !this.sessionSnapshot.saludo.value)));

    if (shouldSpeakInitialGreeting) {
      this.hasSpokenOpeningInPipSession = true;
      const presented = this.refreshCachedPresentation(language);
      this.pendingGreetingSync = true;
      this.activeGreetingText = presented.speakText;
      const greetingStream = new ReadableStream<string>({
        start: (controller) => {
          controller.enqueue(presented.speakText);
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

    if (this.isRecognitionActive && accumulated && (delta || isLast)) {
      const language = this.activeLanguage;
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
            sessionSnapshot: this.buildPromptSessionSnapshot(),
            userText: accumulated,
          },
          delta,
          imagination: this.body?.imagination ?? DEFAULT_IMAGINATION,
          isLast,
          outputSchema: assistantResponseSchema,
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
    onRawDelta: (chunk: string) => void,
  ): TransformStream<string, string> {
    let rawAccumulated = '';
    let emittedSpeakTextLength = 0;
    let completedFlushed = false;
    const shouldStripGreeting = Boolean(
      this.pendingMode === 'interact' &&
        this.sessionSnapshot.presentacion &&
        this.sessionSnapshot.saludo.value,
    );

    return new TransformStream<string, string>({
      transform: (chunk, controller) => {
        const textChunk = String(chunk ?? '');
        if (textChunk) {
          rawAccumulated += textChunk;
          onRawDelta(textChunk);
          const {
            completed,
            text: rawSpeakText,
          } = AssistantUca.extractPartialSpeakText(rawAccumulated);
          const waitingForGreetingClause =
            shouldStripGreeting &&
            emittedSpeakTextLength === 0 &&
            !completed &&
            rawSpeakText.length < 48 &&
            AssistantUca.startsWithPotentialGreeting(rawSpeakText) &&
            AssistantUca.stripRedundantGreetingPrefix(
              rawSpeakText,
              shouldStripGreeting,
            ) === rawSpeakText;

          if (!waitingForGreetingClause) {
            const currentSpeakText = AssistantUca.stripRedundantGreetingPrefix(
              rawSpeakText,
              shouldStripGreeting,
            );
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

  private dispatchSessionTurnUpdate(
    speakText: string,
    snapshotUpdated: SnapshotUpdated | undefined,
  ): void {
    const fallback = resolveSessionPresentation(
      this.activeLanguage,
      this.sessionSnapshot,
    );
    const isPresentation = this.pendingMode !== 'interact';
    const actions = [...fallback.actions];
    const userText = this.activeUserText;

    this.pendingTurnDisposition = {
      actions,
      heading: fallback.heading,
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
    const fallback = resolveSessionPresentation(
      this.activeLanguage,
      this.sessionSnapshot,
    );
    const shouldStripGreeting = Boolean(
      this.pendingMode === 'interact' &&
        this.sessionSnapshot.presentacion &&
        this.sessionSnapshot.saludo.value,
    );
    const partialExtracted =
      AssistantUca.extractPartialSpeakText(rawOutput).text.trim();
    const rawSpeakText = parsed.success
      ? parsed.data.speakText.trim() || partialExtracted || fallback.speakText
      : partialExtracted || fallback.speakText;
    const speakText =
      AssistantUca.stripRedundantGreetingPrefix(
        rawSpeakText,
        shouldStripGreeting,
      ).trim() || rawSpeakText;
    const snapshotUpdated = AssistantUca.extractResilientSnapshotUpdated(
      parsed.success ? parsed.data : parsedJson,
      this.activeUserText,
      this.sessionSnapshot,
    );

    this.dispatchSessionTurnUpdate(speakText, snapshotUpdated);
  }

  private applyFallbackResponse(): void {
    this.preparingPresentation = false;
    const fallback = resolveSessionPresentation(
      this.activeLanguage,
      this.sessionSnapshot,
    );
    const actions = [...fallback.actions];
    const userText = this.activeUserText;

    this.cachedPresentation = {
      actions,
      heading: fallback.heading,
      language: this.activeLanguage,
      presentation: fallback.speakText,
      speakText: fallback.speakText,
      ...(this.userName !== undefined ? { userName: this.userName } : {}),
      ...(userText !== undefined ? { userText } : {}),
    };

    this.updateDispositionBody({
      actions,
      heading: fallback.heading,
      language: this.activeLanguage,
      presentation: fallback.speakText,
      snapshot: this.sessionSnapshot,
      source: `${this.id}:self`,
      speakText: fallback.speakText,
      status: this.pendingMode,
      ...(this.userName !== undefined ? { userName: this.userName } : {}),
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
    const fallback = resolveSessionPresentation(
      this.activeLanguage,
      this.sessionSnapshot,
    );
    const shouldStripGreeting = Boolean(
      this.pendingMode === 'interact' &&
        this.sessionSnapshot.presentacion &&
        this.sessionSnapshot.saludo.value,
    );
    const rawSpeakText = parsed.success
      ? parsed.data.speakText.trim() || fallback.speakText
      : fallback.speakText;
    const speakText =
      AssistantUca.stripRedundantGreetingPrefix(
        rawSpeakText,
        shouldStripGreeting,
      ).trim() || rawSpeakText;
    const snapshotUpdated = AssistantUca.extractResilientSnapshotUpdated(
      parsed.success ? parsed.data : result?.data,
      this.activeUserText,
      this.sessionSnapshot,
    );

    this.dispatchSessionTurnUpdate(speakText, snapshotUpdated);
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
