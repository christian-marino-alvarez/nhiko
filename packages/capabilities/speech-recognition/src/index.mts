import { SpeechRecognition as SpeechRecognitionDriver } from '@extensio/driver-speech-recognition';
import { Capability, type Disposition, type Signal } from '@extensio/uca/core';
import {
  __ID__,
  AIM,
  DEFAULT_CONTINUOUS,
  DEFAULT_INTERIM_RESULTS,
  DEFAULT_LANGUAGE,
} from './constants.mts';
import {
  errorPayloadSchema,
  startPayloadSchema,
  statusPayloadSchema,
  stopPayloadSchema,
  transcriptPayloadSchema,
} from './schema.mts';
import {
  DataType,
  SignalType,
  type Body,
  type StartPayload,
  type StopPayload,
} from './types.mts';

export class SpeechRecognition extends Capability<Body> {
  public static readonly __ID__: string = __ID__;
  public static readonly AIM: string = AIM;

  public static override disposition: Disposition<Body> = {
    aim: {
      description: SpeechRecognition.AIM,
      body: {
        lang: DEFAULT_LANGUAGE,
        continuous: DEFAULT_CONTINUOUS,
        interimResults: DEFAULT_INTERIM_RESULTS,
      },
    },
    reactTo: SpeechRecognition.resolveReactTo(),
    inputs: [
      {
        signal: SignalType.START,
        type: DataType.START_PAYLOAD,
        schema: startPayloadSchema,
        description: 'Iniciar la escucha y transcripción de voz en tiempo real',
        handler: SpeechRecognition.prototype.handleStart,
      },
      {
        signal: SignalType.STOP,
        type: DataType.STOP_PAYLOAD,
        schema: stopPayloadSchema,
        description: 'Detener o abortar la escucha de voz',
        handler: SpeechRecognition.prototype.handleStop,
      },
    ],
    outputs: [
      {
        signal: SignalType.STARTED,
        type: DataType.STATUS_PAYLOAD,
        schema: statusPayloadSchema,
        description: 'Confirmación de que el micrófono y la escucha de voz están activos',
      },
      {
        signal: SignalType.TRANSCRIPT,
        type: DataType.TRANSCRIPT_PAYLOAD,
        schema: transcriptPayloadSchema,
        description: 'Transcripción parcial o final de la voz del usuario',
      },
      {
        signal: SignalType.STOPPED,
        type: DataType.STATUS_PAYLOAD,
        schema: statusPayloadSchema,
        description: 'Confirmación de que la escucha de voz se ha detenido',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR_PAYLOAD,
        schema: errorPayloadSchema,
        description: 'Error emitido por SpeechRecognition durante la escucha',
      },
    ],
  };

  private shouldKeepListening = false;
  private lastInterimTranscript = '';
  private lastEmittedFinalTranscript = '';
  private silenceDebounceTimer?: ReturnType<typeof setTimeout>;
  private restartTimer?: ReturnType<typeof setTimeout>;
  private activeOptions?: {
    lang: string;
    continuous: boolean;
    interimResults: boolean;
  };

  private static isActiveDomScope(): boolean {
    if (typeof document === 'undefined') {
      return false;
    }
    if (!globalThis.location?.protocol?.endsWith('-extension:')) {
      return false;
    }
    return !globalThis.location?.pathname?.endsWith('/engine/offscreen.html');
  }

  private static resolveReactTo(): string[] {
    if (!SpeechRecognition.isActiveDomScope()) {
      return [];
    }
    return [
      SignalType.START,
      SignalType.STOP,
    ];
  }

  public constructor(id: string = __ID__) {
    super(id);
  }

  public override denervate(): void {
    this.shouldKeepListening = false;
    this.clearSilenceDebounce();
    if (this.restartTimer !== undefined) {
      clearTimeout(this.restartTimer);
      this.restartTimer = undefined;
    }
    SpeechRecognitionDriver.stop();
    super.denervate();
  }

  private clearSilenceDebounce(): void {
    if (this.silenceDebounceTimer !== undefined) {
      clearTimeout(this.silenceDebounceTimer);
      this.silenceDebounceTimer = undefined;
    }
  }

  private handleStart(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<StartPayload>(value);
    const lang = payload?.lang ?? this.body?.lang ?? DEFAULT_LANGUAGE;
    const continuous = payload?.continuous ?? this.body?.continuous ?? DEFAULT_CONTINUOUS;
    const interimResults =
      payload?.interimResults ?? this.body?.interimResults ?? DEFAULT_INTERIM_RESULTS;

    this.shouldKeepListening = true;
    this.activeOptions = { lang, continuous, interimResults };
    if (SpeechRecognitionDriver.isListening()) {
      return;
    }
    this.startRecognitionSession();
  }

  private startRecognitionSession(): void {
    if (!this.activeOptions) {
      return;
    }
    const { lang, continuous, interimResults } = this.activeOptions;
    this.lastInterimTranscript = '';
    this.clearSilenceDebounce();

    try {
      console.info(
        `[Nhiko:SpeechRecognition] Iniciando escucha de micrófono (lang="${lang}", continuous=${continuous})...`,
      );
      SpeechRecognitionDriver.start({
        lang,
        continuous,
        interimResults,
        onStart: () => {
          console.info('[Nhiko:SpeechRecognition] Micrófono activo — escuchando voz del usuario.');
          this.pulse(SignalType.STARTED, {
            listening: true,
            lang,
          });
        },
        onEnd: () => {
          this.clearSilenceDebounce();
          if (this.lastInterimTranscript.trim()) {
            const flushed = this.lastInterimTranscript.trim();
            this.lastInterimTranscript = '';
            if (flushed !== this.lastEmittedFinalTranscript) {
              this.lastEmittedFinalTranscript = flushed;
              console.info(
                `[Nhiko:SpeechRecognition] Volcando transcripción pendiente al cerrar turno: "${flushed}"`,
              );
              this.pulse(SignalType.TRANSCRIPT, {
                transcript: flushed,
                isFinal: true,
                confidence: 0.85,
              });
            }
          }

          this.pulse(SignalType.STOPPED, {
            listening: false,
            lang,
          });

          if (this.shouldKeepListening && this.target) {
            if (this.restartTimer !== undefined) {
              clearTimeout(this.restartTimer);
            }
            this.restartTimer = setTimeout(() => {
              this.restartTimer = undefined;
              if (this.shouldKeepListening && this.target) {
                console.info('[Nhiko:SpeechRecognition] Reanudando escucha continua automáticamente...');
                this.startRecognitionSession();
              }
            }, 250);
          }
        },
        onResult: (result) => {
          this.clearSilenceDebounce();
          const trimmed = result.transcript.trim();
          if (result.isFinal) {
            this.lastInterimTranscript = '';
            if (!trimmed || trimmed === this.lastEmittedFinalTranscript) {
              return;
            }
            this.lastEmittedFinalTranscript = trimmed;
            console.info(
              `[Nhiko:SpeechRecognition] Transcripción FINAL: "${trimmed}" (confidence=${result.confidence.toFixed(2)})`,
            );
            this.pulse(SignalType.TRANSCRIPT, {
              ...result,
              transcript: trimmed,
            });
          } else {
            this.lastInterimTranscript = trimmed;
            this.lastEmittedFinalTranscript = '';
            console.info(`[Nhiko:SpeechRecognition] Transcripción parcial: "${trimmed}"`);
            this.pulse(SignalType.TRANSCRIPT, result);

            if (trimmed.length >= 2) {
              this.silenceDebounceTimer = setTimeout(() => {
                this.silenceDebounceTimer = undefined;
                const pending = this.lastInterimTranscript.trim();
                if (pending && pending !== this.lastEmittedFinalTranscript) {
                  this.lastInterimTranscript = '';
                  this.lastEmittedFinalTranscript = pending;
                  console.info(
                    `[Nhiko:SpeechRecognition] Silencio detectado (950ms) — confirmando transcripción FINAL anticipada: "${pending}"`,
                  );
                  this.pulse(SignalType.TRANSCRIPT, {
                    transcript: pending,
                    isFinal: true,
                    confidence: 0.9,
                  });
                }
              }, 950);
            }
          }
        },
        onError: (error) => {
          if (error === 'no-speech' || error === 'aborted') {
            console.info(`[Nhiko:SpeechRecognition] Evento de silencio/pausa (${error})`);
            return;
          }
          console.warn(`[Nhiko:SpeechRecognition] Error en reconocimiento de voz: ${error}`);
          this.pulse(SignalType.ERROR, {
            error,
          });
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error('[Nhiko:SpeechRecognition] Excepción al iniciar SpeechRecognition:', message);
      this.pulse(SignalType.ERROR, {
        error: message,
      });
    }
  }

  private handleStop(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<StopPayload>(value);
    this.shouldKeepListening = false;
    this.lastInterimTranscript = '';
    this.clearSilenceDebounce();
    if (this.restartTimer !== undefined) {
      clearTimeout(this.restartTimer);
      this.restartTimer = undefined;
    }
    console.info('[Nhiko:SpeechRecognition] Deteniendo escucha de voz.');
    if (payload?.abort) {
      SpeechRecognitionDriver.abort();
    } else {
      SpeechRecognitionDriver.stop();
    }
  }
}

