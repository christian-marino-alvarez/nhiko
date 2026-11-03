import { Prompt } from '@nhiko/capability-prompt';
import {
  abortPayloadSchema as promptAbortPayloadSchema,
  availabilityPayloadSchema as promptAvailabilityPayloadSchema,
  downloadPayloadSchema as promptDownloadPayloadSchema,
  downloadProgressPayloadSchema as promptDownloadProgressPayloadSchema,
  errorPayloadSchema as promptErrorPayloadSchema,
  inferPayloadSchema,
  inferResultSchema,
  inferStreamPayloadSchema,
  streamChunkPayloadSchema as promptStreamChunkPayloadSchema,
} from '@nhiko/capability-prompt/schema';
import {
  DataType as PromptDataType,
  SignalType as PromptSignalType,
  type AvailabilityPayload as PromptAvailabilityPayload,
  type DownloadProgressPayload as PromptDownloadProgressPayload,
  type ErrorPayload as PromptErrorPayload,
  type InferResult,
  type StreamChunkPayload as PromptStreamChunkPayload,
} from '@nhiko/capability-prompt/types';
import { SpeechRecognition } from '@nhiko/capability-speech-recognition';
import {
  errorPayloadSchema as listenErrorPayloadSchema,
  startPayloadSchema as listenStartPayloadSchema,
  stopPayloadSchema as listenStopPayloadSchema,
  transcriptPayloadSchema,
} from '@nhiko/capability-speech-recognition/schema';
import {
  DataType as SpeechRecognitionDataType,
  SignalType as SpeechRecognitionSignalType,
  type ErrorPayload as ListenErrorPayload,
  type TranscriptPayload,
} from '@nhiko/capability-speech-recognition/types';
import { SpeechSynthesis } from '@nhiko/capability-speech-synthesis';
import {
  errorPayloadSchema as speakErrorPayloadSchema,
  speakPayloadSchema,
  spokenPayloadSchema,
  stopPayloadSchema as speakStopPayloadSchema,
} from '@nhiko/capability-speech-synthesis/schema';
import {
  DataType as SpeechSynthesisDataType,
  SignalType as SpeechSynthesisSignalType,
  type ErrorPayload as SpeakErrorPayload,
  type SpokenPayload,
} from '@nhiko/capability-speech-synthesis/types';
import {
  Uca,
  type CapabilityConstructor,
  type Cooky,
  type Disposition,
  type Signal,
} from '@extensio/uca/core';
import {
  __ID__,
  ALLOWED_REAL_ESTATE_SITES,
  ASSISTANT_LIMITS,
  ASSISTANT_MEMORY_STORAGE_KEY,
  ASSISTANT_SUMMARIZER_CONTEXT,
  ASSISTANT_SYSTEM_INSTRUCTION,
  DEFAULT_AIM_DESCRIPTION,
  DEFAULT_CONTEXT,
  DEFAULT_IMAGINATION,
  DEFAULT_LANGUAGE,
  DEFAULT_PURPOSE,
  PROMPT_CAPABILITY_ID,
  REAL_ESTATE_SEARCH_KEYWORDS,
  REFLEX_COMMANDS,
  REFLEX_STOP_PATTERNS,
  SESSION_GREETING,
  SPEECH_RECOGNITION_CAPABILITY_ID,
  SPEECH_SYNTHESIS_CAPABILITY_ID,
} from './constants.mts';
import {
  assistantInferenceSchema,
  assistantStatePayloadSchema,
  commandPayloadSchema,
  downloadProgressPayloadSchema,
  errorPayloadSchema,
  pageSnapshotPayloadSchema,
  requestDownloadPayloadSchema,
  resolvedPayloadSchema,
  startListeningPayloadSchema,
  streamPayloadSchema,
} from './schema.mts';
import {
  DataType,
  SignalType,
  type AssistantInference,
  type Body,
  type CommandAction,
  type CommandPayload,
  type DomAction,
  type ExtraFeature,
  type PageSnapshotPayload,
  type StartListeningPayload,
  type StreamPayload,
} from './types.mts';

const ORDINAL_INDEX_MAP: Record<string, number> = {
  primer: 1,
  primero: 1,
  primera: 1,
  segundo: 2,
  segunda: 2,
  tercer: 3,
  tercero: 3,
  tercera: 3,
  cuarto: 4,
  cuarta: 4,
  quinto: 5,
  quinta: 5,
  sexto: 6,
  sexta: 6,
};

export class AssistantUca extends Uca<Body> {
  public static readonly __ID__: string = __ID__;
  public static override purpose: string = DEFAULT_PURPOSE;

  public static override disposition: Disposition<Body> = {
    aim: {
      description: DEFAULT_AIM_DESCRIPTION,
      body: {
        context: DEFAULT_CONTEXT,
        imagination: DEFAULT_IMAGINATION,
      },
    },
    reactTo: AssistantUca.resolveReactTo(),
    inputs: [
      {
        signal: SignalType.COMMAND,
        type: DataType.COMMAND_PAYLOAD,
        schema: commandPayloadSchema,
        description: 'Interpretar un comando de voz del usuario mediante vía refleja o Prompt API',
        handler: AssistantUca.prototype.handleCommand,
      },
      {
        signal: SignalType.STREAM,
        type: DataType.STREAM_PAYLOAD,
        schema: streamPayloadSchema,
        description: 'Conectar el ReadableStream de transcripciones enviado desde la Page a la Prompt API en Offscreen',
        handler: AssistantUca.prototype.handleStream,
      },
      {
        signal: SignalType.START_LISTENING,
        type: DataType.START_LISTENING_PAYLOAD,
        schema: startListeningPayloadSchema,
        description: 'Iniciar la escucha de SpeechRecognition en la Page tras pulsar el botón Start',
        handler: AssistantUca.prototype.handleStartListening,
      },
      {
        signal: SignalType.STOP_LISTENING,
        type: DataType.START_LISTENING_PAYLOAD,
        schema: startListeningPayloadSchema,
        description: 'Pausar la escucha de SpeechRecognition en la Page mientras el asistente habla (anti-eco)',
        handler: AssistantUca.prototype.handleStopListening,
      },
      {
        signal: SignalType.REQUEST_DOWNLOAD,
        type: DataType.REQUEST_DOWNLOAD_PAYLOAD,
        schema: requestDownloadPayloadSchema,
        description: 'Iniciar o verificar la descarga del modelo local Gemini Nano desde la Page',
        handler: AssistantUca.prototype.handleRequestDownload,
      },
      {
        signal: SignalType.PAGE_SNAPSHOT,
        type: DataType.PAGE_SNAPSHOT_PAYLOAD,
        schema: pageSnapshotPayloadSchema,
        description: 'Recibir en Offscreen el resumen ultraligero (<100 tokens) del DOM indexado por el Shard',
        handler: AssistantUca.prototype.handlePageSnapshot,
      },
      {
        signal: PromptSignalType.AVAILABILITY,
        type: PromptDataType.AVAILABILITY_PAYLOAD,
        schema: promptAvailabilityPayloadSchema,
        description: 'Reaccionar al estado de disponibilidad del modelo local Gemini Nano',
        handler: AssistantUca.prototype.handlePromptAvailability,
      },
      {
        signal: PromptSignalType.DOWNLOAD_PROGRESS,
        type: PromptDataType.DOWNLOAD_PROGRESS_PAYLOAD,
        schema: promptDownloadProgressPayloadSchema,
        description: 'Propagar el porcentaje de descarga del modelo hacia la barra de progreso centrada de la Page',
        handler: AssistantUca.prototype.handlePromptDownloadProgress,
      },
      {
        signal: SpeechRecognitionSignalType.TRANSCRIPT,
        type: SpeechRecognitionDataType.TRANSCRIPT_PAYLOAD,
        schema: transcriptPayloadSchema,
        description: 'Recibir la transcripción en vivo de SpeechRecognition',
        handler: AssistantUca.prototype.handleTranscript,
      },
      {
        signal: PromptSignalType.STREAM_CHUNK,
        type: PromptDataType.STREAM_CHUNK_PAYLOAD,
        schema: promptStreamChunkPayloadSchema,
        description: 'Recibir un fragmento (alpha/frase) en vivo de spokenResponse desde el stream de Prompt y locutarlo inmediatamente antes de terminar el stream',
        handler: AssistantUca.prototype.handlePromptStreamChunk,
      },
      {
        signal: PromptSignalType.INFERRED,
        type: PromptDataType.INFER_RESULT,
        schema: inferResultSchema,
        description: 'Recibir la resolución estructurada del comando de voz desde la Prompt API',
        handler: AssistantUca.prototype.handlePromptInferred,
      },
      {
        signal: SpeechSynthesisSignalType.STARTED,
        type: SpeechSynthesisDataType.SPOKEN_PAYLOAD,
        schema: spokenPayloadSchema,
        description: 'Pausar la escucha de voz y activar el modo speaking del oscilador KITT mientras el asistente habla',
        handler: AssistantUca.prototype.handleSpeechStarted,
      },
      {
        signal: SpeechSynthesisSignalType.SPOKEN,
        type: SpeechSynthesisDataType.SPOKEN_PAYLOAD,
        schema: spokenPayloadSchema,
        description: 'Reanudar la escucha de voz y volver el oscilador KITT a modo listening al terminar de hablar',
        handler: AssistantUca.prototype.handleSpeechSpoken,
      },
      {
        signal: PromptSignalType.ERROR,
        type: PromptDataType.ERROR_PAYLOAD,
        schema: promptErrorPayloadSchema,
        description: 'Propagar errores de inferencia o validación de schema de la Prompt API al Guardián',
        handler: AssistantUca.prototype.handleCapabilityError,
      },
      {
        signal: SpeechRecognitionSignalType.ERROR,
        type: SpeechRecognitionDataType.ERROR_PAYLOAD,
        schema: listenErrorPayloadSchema,
        description: 'Propagar errores de reconocimiento de voz al Guardián',
        handler: AssistantUca.prototype.handleCapabilityError,
      },
      {
        signal: SpeechSynthesisSignalType.ERROR,
        type: SpeechSynthesisDataType.ERROR_PAYLOAD,
        schema: speakErrorPayloadSchema,
        description: 'Propagar errores de síntesis de voz al Guardián',
        handler: AssistantUca.prototype.handleCapabilityError,
      },
    ],
    outputs: [
      {
        signal: SpeechRecognitionSignalType.START,
        type: SpeechRecognitionDataType.START_PAYLOAD,
        schema: listenStartPayloadSchema,
        description: 'Iniciar o reanudar la escucha de voz del usuario',
      },
      {
        signal: SpeechRecognitionSignalType.STOP,
        type: SpeechRecognitionDataType.STOP_PAYLOAD,
        schema: listenStopPayloadSchema,
        description: 'Pausar o detener la escucha de voz del usuario',
      },
      {
        signal: PromptSignalType.DOWNLOAD,
        type: PromptDataType.DOWNLOAD_PAYLOAD,
        schema: promptDownloadPayloadSchema,
        description: 'Solicitar descarga o verificación del modelo local Gemini Nano',
      },
      {
        signal: PromptSignalType.INFER,
        type: PromptDataType.INFER_PAYLOAD,
        schema: inferPayloadSchema,
        description: 'Solicitar inferencia cognitiva de comando de voz y evaluación de pisos a la Prompt API',
      },
      {
        signal: PromptSignalType.INFER_STREAM,
        type: PromptDataType.INFER_STREAM_PAYLOAD,
        schema: inferStreamPayloadSchema,
        description: 'Conectar un ReadableStream de transcripciones a la Prompt API en Offscreen',
      },
      {
        signal: PromptSignalType.ABORT,
        type: PromptDataType.ABORT_PAYLOAD,
        schema: promptAbortPayloadSchema,
        description: 'Cancelar la inferencia en curso si el usuario interrumpe por voz',
      },
      {
        signal: SpeechSynthesisSignalType.SPEAK,
        type: SpeechSynthesisDataType.SPEAK_PAYLOAD,
        schema: speakPayloadSchema,
        description: 'Locutar por voz la respuesta del asistente al usuario',
      },
      {
        signal: SpeechSynthesisSignalType.STOP,
        type: SpeechSynthesisDataType.STOP_PAYLOAD,
        schema: speakStopPayloadSchema,
        description: 'Interrumpir la síntesis de voz cuando el usuario pide parar',
      },
      {
        signal: SignalType.DOWNLOAD_PROGRESS,
        type: DataType.DOWNLOAD_PROGRESS_PAYLOAD,
        schema: downloadProgressPayloadSchema,
        description: 'Emitir el progreso de descarga del modelo (0-100%) hacia la Page',
      },
      {
        signal: SignalType.TRANSCRIPT,
        type: SpeechRecognitionDataType.TRANSCRIPT_PAYLOAD,
        schema: transcriptPayloadSchema,
        description: 'Emitir la transcripción capturada en la Page para que se envíe por el ReadableStream a Offscreen',
      },
      {
        signal: SignalType.STATE,
        type: DataType.STATE_PAYLOAD,
        schema: assistantStatePayloadSchema,
        description: 'Emitir el estado actual del asistente (idle, listening, thinking, speaking) para el oscilador KITT',
      },
      {
        signal: SignalType.RESOLVED,
        type: DataType.RESOLVED_PAYLOAD,
        schema: resolvedPayloadSchema,
        description: 'Emitir la acción clasificada, puntuación del piso y respuesta hablada del asistente',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR_PAYLOAD,
        schema: errorPayloadSchema,
        description: 'Emitir errores de validación Zod o de capacidades de voz/IA hacia el Guardián',
      },
    ],
  };

  private latestPageSnapshot?: PageSnapshotPayload;

  private static isOffscreenContext(): boolean {
    return (
      typeof document !== 'undefined' &&
      Boolean(globalThis.location?.pathname?.endsWith('/engine/offscreen.html'))
    );
  }

  private static resolveReactTo(): string[] {
    const promptReactTo = AssistantUca.reactToPrompt();
    if (promptReactTo.length === 0) {
      return [];
    }
    return [
      SignalType.COMMAND,
      SignalType.STREAM,
      SignalType.START_LISTENING,
      SignalType.STOP_LISTENING,
      SignalType.REQUEST_DOWNLOAD,
      SignalType.PAGE_SNAPSHOT,
      ...AssistantUca.reactToSpeechRecognition(),
      ...promptReactTo,
      ...AssistantUca.reactToSpeechSynthesis(),
    ];
  }

  private static reactToSpeechRecognition(): string[] {
    const {
      reactTo = [],
    } = SpeechRecognition.disposition;
    if (reactTo.length === 0) {
      return [];
    }
    return [
      ...reactTo,
      SpeechRecognitionSignalType.STARTED,
      SpeechRecognitionSignalType.TRANSCRIPT,
      SpeechRecognitionSignalType.STOPPED,
      SpeechRecognitionSignalType.ERROR,
    ];
  }

  private static reactToPrompt(): string[] {
    const {
      reactTo = [],
    } = Prompt.disposition;
    if (reactTo.length === 0) {
      return [];
    }
    return [
      ...reactTo,
      PromptSignalType.AVAILABILITY,
      PromptSignalType.DOWNLOAD_PROGRESS,
      PromptSignalType.STREAM_CHUNK,
      PromptSignalType.INFERRED,
      PromptSignalType.ERROR,
    ];
  }

  private static reactToSpeechSynthesis(): string[] {
    const {
      reactTo = [],
    } = SpeechSynthesis.disposition;
    if (reactTo.length === 0) {
      return [];
    }
    return [
      ...reactTo,
      SpeechSynthesisSignalType.STARTED,
      SpeechSynthesisSignalType.SPOKEN,
      SpeechSynthesisSignalType.ERROR,
    ];
  }

  public constructor(id: string = __ID__) {
    super(id);
  }

  protected override catalog(): Cooky {
    const speechRecognition = this.catalogSpeechRecognition();
    const prompt = this.catalogPrompt();
    const speechSynthesis = this.catalogSpeechSynthesis();
    return [
      speechRecognition,
      prompt,
      speechSynthesis,
    ];
  }

  private catalogSpeechRecognition(): Cooky[number] {
    const disposition = this.createDisposition(
      SpeechRecognition.disposition,
      SpeechRecognition.AIM,
      SPEECH_RECOGNITION_CAPABILITY_ID,
      {
        lang: DEFAULT_LANGUAGE,
      },
    );
    return [
      SpeechRecognition as unknown as CapabilityConstructor,
      disposition,
    ];
  }

  private catalogPrompt(): Cooky[number] {
    const disposition = this.createDisposition(
      Prompt.disposition,
      Prompt.AIM,
      PROMPT_CAPABILITY_ID,
      {
        imagination: DEFAULT_IMAGINATION,
        systemInstruction: ASSISTANT_SYSTEM_INSTRUCTION,
        storageKey: ASSISTANT_MEMORY_STORAGE_KEY,
        summarizerContext: ASSISTANT_SUMMARIZER_CONTEXT,
        streamFieldName: 'spokenResponse',
        memoryFieldName: 'memorySummary',
        warmupSchema: assistantInferenceSchema,
        warmupPrompt: '{"transcript":"busca pisos en Madrid"}',
      },
    );
    return [
      Prompt as unknown as CapabilityConstructor,
      disposition,
    ];
  }

  private catalogSpeechSynthesis(): Cooky[number] {
    const disposition = this.createDisposition(
      SpeechSynthesis.disposition,
      SpeechSynthesis.AIM,
      SPEECH_SYNTHESIS_CAPABILITY_ID,
      {
        lang: DEFAULT_LANGUAGE,
        preloadText: SESSION_GREETING,
      },
    );
    return [
      SpeechSynthesis as unknown as CapabilityConstructor,
      disposition,
    ];
  }

  private handlePageSnapshot(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<PageSnapshotPayload>(value);
    if (!payload) {
      return;
    }
    this.latestPageSnapshot = payload;
  }

  private handleRequestDownload(): void {
    console.info('[Nhiko:AssistantUca] Solicitando descarga/verificación del modelo a Prompt...');
    this.pulse(PromptSignalType.DOWNLOAD, {
      imagination: DEFAULT_IMAGINATION,
    });
  }

  private handlePromptAvailability(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<PromptAvailabilityPayload>(value);
    if (!payload) {
      return;
    }
    console.info(`[Nhiko:AssistantUca] Disponibilidad recibida de Prompt: "${payload.availability}"`);
    if (payload.availability === 'available') {
      this.pulse(SignalType.DOWNLOAD_PROGRESS, {
        loaded: 1,
        percent: 100,
      });
      if (AssistantUca.isOffscreenContext()) {
        this.pulse(SignalType.STATE, {
          mode: 'idle',
          caption: 'MODELO IA LISTO',
        });
      }
    } else if (
      !AssistantUca.isOffscreenContext() &&
      (payload.availability === 'downloadable' || payload.availability === 'downloading')
    ) {
      this.pulse(PromptSignalType.DOWNLOAD, {
        imagination: DEFAULT_IMAGINATION,
      });
    }
  }

  private handlePromptDownloadProgress(signal: Signal): void {
    const {
      value,
    } = signal;
    const rawPayload = this.extractPayload<PromptDownloadProgressPayload>(value);
    const parsed = downloadProgressPayloadSchema.safeParse(rawPayload);
    if (!parsed.success) {
      return;
    }
    console.info(`[Nhiko:AssistantUca] Progreso de descarga/pre-warm: ${parsed.data.percent}%`);
    this.pulse(SignalType.DOWNLOAD_PROGRESS, parsed.data);
    if (AssistantUca.isOffscreenContext()) {
      this.pulse(SignalType.STATE, {
        mode: parsed.data.percent >= 100 ? 'idle' : 'thinking',
        caption:
          parsed.data.percent >= 100
            ? 'MODELO IA LISTO'
            : `CARGANDO MODELO IA (${parsed.data.percent}%)...`,
      });
    }
  }

  private handleStartListening(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<StartListeningPayload>(value);
    console.info('[Nhiko:AssistantUca] Iniciando escucha de SpeechRecognition...');
    this.pulse(SpeechRecognitionSignalType.START, {
      lang: payload?.lang ?? DEFAULT_LANGUAGE,
    });
    this.pulse(SignalType.STATE, {
      mode: 'listening',
      caption: 'ESCUCHANDO COMANDOS DE VOZ...',
    });
  }

  private handleStopListening(): void {
    console.info('[Nhiko:AssistantUca] Pausando SpeechRecognition en Page (anti-eco mientras habla)...');
    this.pulse(SpeechRecognitionSignalType.STOP, {
      abort: true,
    });
  }

  private handleStream(signal: Signal): void {
    const {
      value,
    } = signal;
    const rawPayload = this.extractPayload<StreamPayload>(value);
    const parsed = streamPayloadSchema.safeParse(rawPayload);
    if (!parsed.success) {
      this.pulse(SignalType.ERROR, {
        source: __ID__,
        error: 'Invalid Assistant stream payload',
        context: {
          issues: parsed.error.issues,
        },
      });
      return;
    }

    const payload = parsed.data;
    console.info(
      '[Nhiko:AssistantUca] ReadableStream recibido en Offscreen -> presentando a Nhiko en la sesión y conectando vía filtro reflejo (<5ms) a Prompt (prompt.infer-stream)...',
    );
    Prompt.saveConversationTurn(
      {
        user: '[Inicio de sesión]',
        assistant: SESSION_GREETING,
        action: 'chat',
      },
      {
        storageKey: ASSISTANT_MEMORY_STORAGE_KEY,
        summarizerContext: ASSISTANT_SUMMARIZER_CONTEXT,
      },
    );
    this.pulse(SignalType.STATE, {
      mode: 'speaking',
      caption: SESSION_GREETING,
    });
    this.pulse(SpeechSynthesisSignalType.SPEAK, {
      text: SESSION_GREETING,
      lang: DEFAULT_LANGUAGE,
    });

    const filteredStream = payload.stream.pipeThrough(
      new TransformStream<unknown, unknown>({
        transform: (chunk, controller) => {
          const record =
            typeof chunk === 'object' && chunk !== null
              ? (chunk as Record<string, unknown>)
              : undefined;
          const cleanText =
            typeof chunk === 'string'
              ? chunk.trim()
              : typeof record?.transcript === 'string'
                ? record.transcript.trim()
                : '';

          if (!cleanText) {
            return;
          }

          if (REFLEX_STOP_PATTERNS.test(cleanText)) {
            console.info(`[Nhiko:AssistantUca] Vía Refleja (<5ms): comando de parada "${cleanText}"`);
            this.pulse(SpeechSynthesisSignalType.STOP, {
              reason: 'user-stop',
            });
            this.pulse(PromptSignalType.ABORT, {});
            this.pulse(SignalType.STATE, {
              mode: 'listening',
              caption: 'INTERRUMPIDO POR EL USUARIO',
            });
            return;
          }

          const domReflex = AssistantUca.resolveDirectDomAction(cleanText);
          if (domReflex) {
            console.info(
              `[Nhiko:AssistantUca] Interacción DOM directa (<5ms) para "${cleanText}":`,
              domReflex.domAction,
            );
            Prompt.saveConversationTurn(
              {
                user: cleanText,
                assistant: domReflex.spokenResponse,
                action: domReflex.action,
              },
              {
                storageKey: ASSISTANT_MEMORY_STORAGE_KEY,
                summarizerContext: ASSISTANT_SUMMARIZER_CONTEXT,
              },
            );
            this.pulse(SignalType.STATE, {
              mode: 'speaking',
              caption: domReflex.spokenResponse,
            });
            this.pulse(SpeechSynthesisSignalType.SPEAK, {
              text: domReflex.spokenResponse,
              lang: DEFAULT_LANGUAGE,
            });
            this.pulse(SignalType.RESOLVED, {
              transcript: cleanText,
              action: domReflex.action,
              navigationType: 'none',
              domAction: domReflex.domAction,
              spokenResponse: domReflex.spokenResponse,
            });
            return;
          }

          const reflexMatch = REFLEX_COMMANDS.find(({ pattern }) =>
            pattern.test(cleanText),
          );
          if (reflexMatch) {
            console.info(
              `[Nhiko:AssistantUca] Vía Refleja (<5ms) para "${cleanText}" -> "${reflexMatch.spokenResponse}"`,
            );
            Prompt.saveConversationTurn(
              {
                user: cleanText,
                assistant: reflexMatch.spokenResponse,
                action: reflexMatch.action,
              },
              {
                storageKey: ASSISTANT_MEMORY_STORAGE_KEY,
                summarizerContext: ASSISTANT_SUMMARIZER_CONTEXT,
              },
            );
            this.pulse(SignalType.STATE, {
              mode: 'speaking',
              caption: reflexMatch.spokenResponse,
            });
            this.pulse(SpeechSynthesisSignalType.SPEAK, {
              text: reflexMatch.spokenResponse,
              lang: DEFAULT_LANGUAGE,
            });
            this.pulse(SignalType.RESOLVED, {
              transcript: cleanText,
              action: reflexMatch.action,
              navigationType: reflexMatch.navigationType,
              spokenResponse: reflexMatch.spokenResponse,
            });
            return;
          }

          const directNav = AssistantUca.resolveDirectNavigation(cleanText);
          if (directNav) {
            console.info(
              `[Nhiko:AssistantUca] Navegación directa (<5ms) para "${cleanText}":`,
              directNav,
            );
            Prompt.saveConversationTurn(
              {
                user: cleanText,
                assistant: directNav.spokenResponse,
                action: directNav.action,
              },
              {
                storageKey: ASSISTANT_MEMORY_STORAGE_KEY,
                summarizerContext: ASSISTANT_SUMMARIZER_CONTEXT,
              },
            );
            this.pulse(SignalType.STATE, {
              mode: 'speaking',
              caption: directNav.spokenResponse,
            });
            this.pulse(SpeechSynthesisSignalType.SPEAK, {
              text: directNav.spokenResponse,
              lang: DEFAULT_LANGUAGE,
            });
            this.pulse(SignalType.RESOLVED, {
              transcript: cleanText,
              action: directNav.action,
              navigationType: directNav.navigationType,
              targetUrl: directNav.targetUrl,
              searchQuery: directNav.searchQuery,
              spokenResponse: directNav.spokenResponse,
            });
            return;
          }

          this.pulse(SignalType.STATE, {
            mode: 'thinking',
            caption: cleanText,
          });
          controller.enqueue(chunk);
        },
      }),
    );

    const activePropertyData = payload.propertyData ?? this.latestPageSnapshot;

    this.pulse(PromptSignalType.INFER_STREAM, {
      id: `stream:${Date.now()}`,
      stream: filteredStream,
      purpose: AssistantUca.purpose,
      intention: DEFAULT_AIM_DESCRIPTION,
      limits: [...ASSISTANT_LIMITS],
      imagination: DEFAULT_IMAGINATION,
      context: {
        ...(activePropertyData && { propertyData: activePropertyData }),
        ...(payload.requirements && { requirements: payload.requirements }),
      },
      outputSchema: assistantInferenceSchema,
    });
  }

  private handleTranscript(signal: Signal): void {
    const {
      value,
    } = signal;
    const rawPayload = this.extractPayload<TranscriptPayload>(value);
    const parsed = transcriptPayloadSchema.safeParse(rawPayload);
    if (!parsed.success) {
      this.pulse(SignalType.ERROR, {
        source: SPEECH_RECOGNITION_CAPABILITY_ID,
        error: 'Invalid SpeechRecognition transcript payload',
        context: {
          issues: parsed.error.issues,
        },
      });
      return;
    }

    const payload = parsed.data;
    const transcript = payload.transcript.trim();
    if (!transcript) {
      return;
    }

    // When running in the Extension Page, emit SignalType.TRANSCRIPT so Page enqueues it into the ReadableStream to Offscreen
    if (!AssistantUca.isOffscreenContext()) {
      this.pulse(SignalType.TRANSCRIPT, payload);
      this.pulse(SignalType.STATE, {
        mode: payload.isFinal ? 'thinking' : 'listening',
        caption: transcript,
      });
      return;
    }

    if (REFLEX_STOP_PATTERNS.test(transcript)) {
      this.pulse(SpeechSynthesisSignalType.STOP, {
        reason: 'barge-in',
      });
      this.pulse(PromptSignalType.ABORT, {});
      return;
    }

    if (!payload.isFinal) {
      return;
    }

    this.processVoiceCommand({
      transcript,
    });
  }

  private handleCommand(signal: Signal): void {
    const {
      value,
    } = signal;
    const rawPayload = this.extractPayload<CommandPayload>(value);
    const parsed = commandPayloadSchema.safeParse(rawPayload);
    if (!parsed.success) {
      this.pulse(SignalType.ERROR, {
        source: __ID__,
        error: 'Invalid Assistant command payload',
        context: {
          issues: parsed.error.issues,
        },
      });
      return;
    }
    this.processVoiceCommand(parsed.data);
  }

  private static resolveDirectDomAction(cleanText: string):
    | {
        action: CommandAction;
        domAction: DomAction;
        spokenResponse: string;
      }
    | undefined {
    // 1. Scroll commands
    if (/^(?:baja|bajar|desplaza(?:\s+hacia)?\s+abajo|m[aá]s\s+abajo)$/i.test(cleanText)) {
      return {
        action: 'navigate',
        domAction: {
          operation: 'scroll',
          scrollDirection: 'down',
        },
        spokenResponse: 'Desplazando la vista hacia abajo para examinar más datos.',
      };
    }
    if (/^(?:sube|subir|desplaza(?:\s+hacia)?\s+arriba|m[aá]s\s+arriba)$/i.test(cleanText)) {
      return {
        action: 'navigate',
        domAction: {
          operation: 'scroll',
          scrollDirection: 'up',
        },
        spokenResponse: 'Subiendo hacia la parte superior de la página.',
      };
    }

    // 2. Open Nth listing ("abre el primer piso", "entra en el segundo anuncio", "haz clic en el piso 3")
    const openListingMatch = cleanText.match(
      /^(?:abre|abrir|entra\s+en|ve\s+al?|ver|haz\s+clic\s+en|pulsa\s+en|selecciona)\s+(?:el\s+|la\s+)?(?:(primer|primero|primera|segundo|segunda|tercer|tercero|tercera|cuarto|cuarta|quinto|quinta|sexto|sexta)\s+(?:piso|anuncio|inmueble|vivienda|resultado)|(?:piso|anuncio|inmueble|vivienda|resultado)\s+(?:n[uú]mero\s+)?(\d+))$/i,
    );
    if (openListingMatch) {
      const ordinalWord = openListingMatch[1]?.toLowerCase();
      const numericIndex = openListingMatch[2]
        ? Number(openListingMatch[2])
        : ordinalWord
          ? ORDINAL_INDEX_MAP[ordinalWord]
          : undefined;

      if (numericIndex && numericIndex >= 1 && numericIndex <= 50) {
        return {
          action: 'evaluate',
          domAction: {
            operation: 'open_listing',
            listingIndex: numericIndex,
          },
          spokenResponse: `Abriendo el anuncio número ${numericIndex} para analizar sus características con detalle.`,
        };
      }
    }

    // 3. Sort listings ("ordena por los más baratos", "ordena por más recientes", "ordena por más grandes")
    if (/\b(?:ordena|ordenar|ordenados?)\b/i.test(cleanText)) {
      if (/\b(?:baratos?|menor\s+precio|precio\s+m[aá]s\s+bajo|econ[oó]micos?)\b/i.test(cleanText)) {
        return {
          action: 'sort',
          domAction: {
            operation: 'sort_listings',
            sortBy: 'price_asc',
          },
          spokenResponse: 'Ordenando los pisos de menor a mayor precio para revisar las opciones más ajustadas.',
        };
      }
      if (/\b(?:caros?|mayor\s+precio|precio\s+m[aá]s\s+alto)\b/i.test(cleanText)) {
        return {
          action: 'sort',
          domAction: {
            operation: 'sort_listings',
            sortBy: 'price_desc',
          },
          spokenResponse: 'Ordenando los anuncios de mayor a menor precio.',
        };
      }
      if (/\b(?:recientes?|[uú]ltimos?|nuevos?|novedades)\b/i.test(cleanText)) {
        return {
          action: 'sort',
          domAction: {
            operation: 'sort_listings',
            sortBy: 'recent',
          },
          spokenResponse: 'Ordenando el listado por los anuncios publicados más recientemente.',
        };
      }
      if (/\b(?:grandes?|m[aá]s\s+metros|superficie|tama[ñn]o)\b/i.test(cleanText)) {
        return {
          action: 'sort',
          domAction: {
            operation: 'sort_listings',
            sortBy: 'size_desc',
          },
          spokenResponse: 'Ordenando las viviendas de mayor a menor superficie.',
        };
      }
    }

    // 4. Apply filters ("filtra hasta 300.000 euros con 3 habitaciones y terraza", "filtra con ascensor y garaje")
    if (/^(?:filtra|filtrar|pon\s+filtro|aplica\s+filtro|solo\s+pisos\s+con)\b/i.test(cleanText)) {
      const priceMatch = cleanText.match(
        /(?:hasta|m[aá]ximo|menos\s+de)\s+(\d{1,3}(?:[.\s]?\d{3})*|\d+)\s*(?:mil\b|€|euros?)?/i,
      );
      let maxPrice: number | undefined;
      if (priceMatch?.[1]) {
        const rawNum = Number(priceMatch[1].replace(/[.\s]/g, ''));
        if (!Number.isNaN(rawNum) && rawNum > 0) {
          maxPrice =
            /\bmil\b/i.test(priceMatch[0]) && rawNum < 1000
              ? rawNum * 1000
              : rawNum;
        }
      }

      const roomsMatch = cleanText.match(
        /(\d+)\s*(?:o\s+m[aá]s\s+)?(?:habitaciones|hab\b|dormitorios)/i,
      );
      const minRooms = roomsMatch?.[1] ? Number(roomsMatch[1]) : undefined;

      const sqmMatch = cleanText.match(
        /(\d+)\s*(?:metros|m2|m²)/i,
      );
      const minSqm = sqmMatch?.[1] ? Number(sqmMatch[1]) : undefined;

      const extras: ExtraFeature[] = [];
      if (/\b(?:terraza|balc[oó]n)\b/i.test(cleanText)) extras.push('terrace');
      if (/\bascensor\b/i.test(cleanText)) extras.push('elevator');
      if (/\b(?:garaje|parking|aparcamiento)\b/i.test(cleanText)) extras.push('garage');
      if (/\bpiscina\b/i.test(cleanText)) extras.push('pool');
      if (/\bexterior\b/i.test(cleanText)) extras.push('exterior');
      if (/\baire\s+acondicionado\b/i.test(cleanText)) extras.push('air_conditioning');

      if (maxPrice || minRooms || minSqm || extras.length > 0) {
        const summaryParts: string[] = [];
        if (maxPrice) summaryParts.push(`hasta ${maxPrice} euros`);
        if (minRooms) summaryParts.push(`mínimo ${minRooms} habitaciones`);
        if (minSqm) summaryParts.push(`desde ${minSqm} metros`);
        if (extras.length > 0) summaryParts.push(`con ${extras.join(', ')}`);

        return {
          action: 'filter',
          domAction: {
            operation: 'apply_filters',
            filters: {
              ...(maxPrice && { maxPrice }),
              ...(minRooms && { minRooms }),
              ...(minSqm && { minSqm }),
              ...(extras.length > 0 && { extras }),
            },
          },
          spokenResponse: `Aplicando los filtros en la página ${summaryParts.join(', ')}.`,
        };
      }
    }

    // 5. Direct click on visible UI controls ("haz clic en ver mapa", "pulsa en aceptar cookies", "ver fotos")
    const clickMatch = cleanText.match(
      /^(?:haz\s+clic\s+en|clica\s+en|pulsa(?:\s+en|\s+el\s+bot[oó]n)?|dale\s+a(?:l\s+bot[oó]n)?)\s+(.+)$/i,
    );
    if (clickMatch?.[1]) {
      const targetLabel = clickMatch[1]
        .replace(/^(?:el\s+bot[oó]n\s+(?:de\s+)?|el\s+enlace\s+(?:de\s+)?)/i, '')
        .replace(/[.,;!?]+$/g, '')
        .trim();
      if (targetLabel) {
        return {
          action: 'navigate',
          domAction: {
            operation: 'click_element',
            targetLabel,
          },
          spokenResponse: `Pulsando sobre ${targetLabel} en la página.`,
        };
      }
    }

    return undefined;
  }

  private static resolveDirectNavigation(cleanText: string):
    | {
        action: 'navigate' | 'chat';
        navigationType: 'open_url' | 'search_google' | 'none';
        targetUrl?: string;
        searchQuery?: string;
        spokenResponse: string;
      }
    | undefined {
    const searchMatch = cleanText.match(
      /^(?:busca(?:r)?\s+en\s+google|buscar?\s+en\s+internet|b[uú]scame\s+en\s+google)\s+(.+)$/i,
    );
    if (searchMatch?.[1]) {
      const query = searchMatch[1].replace(/[.,;!?]+$/g, '').trim();
      if (query) {
        if (!REAL_ESTATE_SEARCH_KEYWORDS.test(query)) {
          return {
            action: 'chat',
            navigationType: 'none',
            spokenResponse:
              'Disculpa, como asesor inmobiliario solo puedo realizar búsquedas sobre pisos, precios por zona y características de viviendas. Si quieres, dime qué barrio o tipo de piso te interesa.',
          };
        }
        return {
          action: 'navigate',
          navigationType: 'search_google',
          searchQuery: query,
          spokenResponse: `Voy a buscar ${query} en Google para revisar los datos con calma.`,
        };
      }
    }

    const directPropertySearchMatch = cleanText.match(
      /^(?:busca(?:r)?|b[uú]scame|mu[eé]strame|ense[ñn]a(?:me)?|quiero\s+ver|ver)\s+((?:pisos?|viviendas?|casas?|[aá]ticos?|estudios?|d[uú]plex|alquiler(?:es)?)\s+.+)$/i,
    );
    if (directPropertySearchMatch?.[1]) {
      const query = directPropertySearchMatch[1].replace(/[.,;!?]+$/g, '').trim();
      if (query) {
        return {
          action: 'navigate',
          navigationType: 'search_google',
          searchQuery: `${query} Idealista Fotocasa`,
          spokenResponse: `Vamos a revisar con calma las opciones de ${query}.`,
        };
      }
    }

    const openMatch = cleanText.match(
      /^(?:abre|abrir|ir\s+a|ve\s+a|entra\s+en|navega\s+a)\s+(?:la\s+p[aá]gina\s+(?:de\s+)?|la\s+web\s+(?:de\s+)?|el\s+portal\s+(?:de\s+)?)?([a-z0-9.-]+(?:\s+maps)?)$/i,
    );
    if (openMatch?.[1]) {
      const site = openMatch[1].replace(/[.,;!?]+$/g, '').trim();
      if (site) {
        if (!ALLOWED_REAL_ESTATE_SITES.test(site)) {
          return {
            action: 'chat',
            navigationType: 'none',
            spokenResponse:
              'Disculpa, solo puedo abrir portales inmobiliarios y herramientas de análisis de vivienda como Idealista, Fotocasa, Pisos.com, Habitaclia o el Catastro. Dime cuál de ellos prefieres que revisemos.',
          };
        }
        return {
          action: 'navigate',
          navigationType: 'open_url',
          targetUrl: site,
          spokenResponse: `Abriendo ${site} para revisar las viviendas disponibles.`,
        };
      }
    }
    return undefined;
  }

  private processVoiceCommand(payload: CommandPayload): void {
    const cleanText = payload.transcript.trim();

    if (REFLEX_STOP_PATTERNS.test(cleanText)) {
      this.pulse(SpeechSynthesisSignalType.STOP, {
        reason: 'user-stop',
      });
      this.pulse(PromptSignalType.ABORT, {});
      this.pulse(SignalType.STATE, {
        mode: 'listening',
        caption: 'INTERRUMPIDO POR EL USUARIO',
      });
      return;
    }

    const domReflex = AssistantUca.resolveDirectDomAction(cleanText);
    if (domReflex) {
      Prompt.saveConversationTurn(
        {
          user: cleanText,
          assistant: domReflex.spokenResponse,
          action: domReflex.action,
        },
        {
          storageKey: ASSISTANT_MEMORY_STORAGE_KEY,
          summarizerContext: ASSISTANT_SUMMARIZER_CONTEXT,
        },
      );
      this.pulse(SignalType.STATE, {
        mode: 'speaking',
        caption: domReflex.spokenResponse,
      });
      this.pulse(SpeechSynthesisSignalType.SPEAK, {
        text: domReflex.spokenResponse,
        lang: DEFAULT_LANGUAGE,
      });
      this.pulse(SignalType.RESOLVED, {
        transcript: cleanText,
        action: domReflex.action,
        navigationType: 'none',
        domAction: domReflex.domAction,
        spokenResponse: domReflex.spokenResponse,
      });
      return;
    }

    // Nivel 1: Vía Refleja (Patrones directos instantáneos < 10ms)
    const reflexMatch = REFLEX_COMMANDS.find(({ pattern }) => pattern.test(cleanText));
    if (reflexMatch) {
      Prompt.saveConversationTurn(
        {
          user: cleanText,
          assistant: reflexMatch.spokenResponse,
          action: reflexMatch.action,
        },
        {
          storageKey: ASSISTANT_MEMORY_STORAGE_KEY,
          summarizerContext: ASSISTANT_SUMMARIZER_CONTEXT,
        },
      );
      this.pulse(SignalType.STATE, {
        mode: 'speaking',
        caption: reflexMatch.spokenResponse,
      });
      this.pulse(SpeechSynthesisSignalType.SPEAK, {
        text: reflexMatch.spokenResponse,
        lang: DEFAULT_LANGUAGE,
      });
      this.pulse(SignalType.RESOLVED, {
        transcript: cleanText,
        action: reflexMatch.action,
        navigationType: reflexMatch.navigationType,
        spokenResponse: reflexMatch.spokenResponse,
      });
      return;
    }

    const directNav = AssistantUca.resolveDirectNavigation(cleanText);
    if (directNav) {
      Prompt.saveConversationTurn(
        {
          user: cleanText,
          assistant: directNav.spokenResponse,
          action: directNav.action,
        },
        {
          storageKey: ASSISTANT_MEMORY_STORAGE_KEY,
          summarizerContext: ASSISTANT_SUMMARIZER_CONTEXT,
        },
      );
      this.pulse(SignalType.STATE, {
        mode: 'speaking',
        caption: directNav.spokenResponse,
      });
      this.pulse(SpeechSynthesisSignalType.SPEAK, {
        text: directNav.spokenResponse,
        lang: DEFAULT_LANGUAGE,
      });
      this.pulse(SignalType.RESOLVED, {
        transcript: cleanText,
        action: directNav.action,
        navigationType: directNav.navigationType,
        targetUrl: directNav.targetUrl,
        searchQuery: directNav.searchQuery,
        spokenResponse: directNav.spokenResponse,
      });
      return;
    }

    // Nivel 2: Vía Cognitiva (Prompt API local Gemini Nano)
    this.pulse(SignalType.STATE, {
      mode: 'thinking',
      caption: cleanText,
    });
    const activePropertyData = payload.propertyData ?? this.latestPageSnapshot;
    this.pulse(PromptSignalType.INFER, {
      id: `command:${Date.now()}`,
      purpose: AssistantUca.purpose,
      intention: DEFAULT_AIM_DESCRIPTION,
      limits: [...ASSISTANT_LIMITS],
      imagination: DEFAULT_IMAGINATION,
      context: {
        transcript: cleanText,
        ...(activePropertyData && { propertyData: activePropertyData }),
        ...(payload.requirements && { requirements: payload.requirements }),
      },
      outputSchema: assistantInferenceSchema,
    });
  }

  private handlePromptStreamChunk(signal: Signal): void {
    const {
      value,
    } = signal;
    const rawPayload = this.extractPayload<PromptStreamChunkPayload>(value);
    const parsed = promptStreamChunkPayloadSchema.safeParse(rawPayload);
    if (!parsed.success) {
      return;
    }
    const chunk = parsed.data;
    console.info(
      `[Nhiko:AssistantUca] Locutando en vivo fragmento #${chunk.chunkIndex} del stream de Prompt (antes de stream ended): "${chunk.text}"`,
    );
    this.pulse(SignalType.STATE, {
      mode: 'speaking',
      caption: chunk.accumulatedText,
    });
    this.pulse(SpeechSynthesisSignalType.SPEAK, {
      text: chunk.text,
      lang: DEFAULT_LANGUAGE,
      enqueue: chunk.chunkIndex > 0,
    });
  }

  private handlePromptInferred(signal: Signal): void {
    const {
      value,
    } = signal;
    const result = this.extractPayload<InferResult>(value);
    const parsed = assistantInferenceSchema.safeParse(result?.data);
    if (!parsed.success) {
      console.error(
        '[Nhiko:AssistantUca] La inferencia recibida de Prompt no superó assistantInferenceSchema:',
        parsed.error.issues,
      );
      this.pulse(SignalType.ERROR, {
        source: PROMPT_CAPABILITY_ID,
        error: 'Assistant inference response failed Zod schema validation',
        context: {
          ...result?.context,
          issues: parsed.error.issues,
        },
      });
      return;
    }
    const inference: AssistantInference = parsed.data;
    console.info(
      `[Nhiko:AssistantUca] Respuesta del modelo validada (action="${inference.action}", alreadySpoken=${Boolean(result?.alreadySpoken)}): "${inference.spokenResponse}"`,
    );
    if (!result?.alreadySpoken) {
      this.pulse(SignalType.STATE, {
        mode: 'speaking',
        caption: inference.spokenResponse,
      });
      this.pulse(SpeechSynthesisSignalType.SPEAK, {
        text: inference.spokenResponse,
        lang: DEFAULT_LANGUAGE,
      });
    }
    this.pulse(SignalType.RESOLVED, {
      spokenResponse: inference.spokenResponse,
      transcript: String(result?.context?.transcript ?? ''),
      action: inference.action,
      score: inference.score,
      navigationType: inference.navigationType,
      targetUrl: inference.targetUrl,
      searchQuery: inference.searchQuery,
      domAction: inference.domAction,
      memorySummary: inference.memorySummary,
      updatedRequirements: inference.updatedRequirements,
    });
  }

  private handleCapabilityError(signal: Signal): void {
    const {
      source,
      property,
      value,
    } = signal;
    const payload = this.extractPayload<
      PromptErrorPayload | ListenErrorPayload | SpeakErrorPayload
    >(value);
    const errorMsg = payload?.error ?? 'Unknown capability error in AssistantUca';
    console.error(`[Nhiko:AssistantUca] Error desde "${source || property}":`, errorMsg);
    if (property === SpeechSynthesisSignalType.ERROR) {
      this.pulse(SignalType.STATE, {
        mode: 'listening',
        caption: 'ESCUCHANDO...',
      });
    }
    this.pulse(SignalType.ERROR, {
      source: source || property,
      error: errorMsg,
      context:
        payload && 'context' in payload && payload.context
          ? payload.context
          : undefined,
    });
  }

  private handleSpeechStarted(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<SpokenPayload>(value);
    if (!AssistantUca.isOffscreenContext()) {
      this.pulse(SpeechRecognitionSignalType.STOP, {});
    }
    this.pulse(SignalType.STATE, {
      mode: 'speaking',
      caption: payload?.text ?? 'HABLANDO...',
    });
  }

  private handleSpeechSpoken(): void {
    if (!AssistantUca.isOffscreenContext()) {
      this.pulse(SpeechRecognitionSignalType.START, {
        lang: DEFAULT_LANGUAGE,
      });
    }
    this.pulse(SignalType.STATE, {
      mode: 'listening',
      caption: 'ESCUCHANDO...',
    });
  }
}
