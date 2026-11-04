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

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence?: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike | undefined;
}

interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike | undefined;
  };
}

interface SpeechRecognitionErrorEventLike extends Event {
  error?: string;
}

interface NativeSpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives?: number;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type NativeSpeechRecognitionConstructor = new () => NativeSpeechRecognitionInstance;

class SpeechRecognitionRuntime {
  private static instance: NativeSpeechRecognitionInstance | null = null;
  private static listening = false;

  private static resolveConstructor():
    | NativeSpeechRecognitionConstructor
    | undefined {
    const scope = globalThis as typeof globalThis & {
      SpeechRecognition?: NativeSpeechRecognitionConstructor;
      webkitSpeechRecognition?: NativeSpeechRecognitionConstructor;
    };
    return scope.SpeechRecognition ?? scope.webkitSpeechRecognition;
  }

  public static isSupported(): boolean {
    return Boolean(SpeechRecognitionRuntime.resolveConstructor());
  }

  public static isListening(): boolean {
    return SpeechRecognitionRuntime.listening;
  }

  public static start(options: {
    lang: string;
    continuous: boolean;
    interimResults: boolean;
    onStart?: () => void;
    onEnd?: () => void;
    onResult?: (result: {
      transcript: string;
      isFinal: boolean;
      confidence: number;
    }) => void;
    onError?: (error: string) => void;
  }): void {
    const Ctor = SpeechRecognitionRuntime.resolveConstructor();
    if (!Ctor) {
      options.onError?.('speech-recognition-not-supported');
    } else {
      SpeechRecognitionRuntime.abort();
      const recognizer = new Ctor();
      recognizer.lang = options.lang;
      recognizer.continuous = options.continuous;
      recognizer.interimResults = options.interimResults;
      recognizer.maxAlternatives = 1;

      recognizer.onstart = () => {
        SpeechRecognitionRuntime.listening = true;
        options.onStart?.();
      };

      recognizer.onend = () => {
        SpeechRecognitionRuntime.listening = false;
        if (SpeechRecognitionRuntime.instance === recognizer) {
          SpeechRecognitionRuntime.instance = null;
        }
        options.onEnd?.();
      };

      recognizer.onresult = (event: SpeechRecognitionEventLike) => {
        const startIdx = Number(event.resultIndex ?? 0);
        const total = Number(event.results?.length ?? 0);
        for (let i = startIdx; i < total; i += 1) {
          const item = event.results[i];
          const alt = item?.[0];
          if (item && alt && typeof alt.transcript === 'string') {
            options.onResult?.({
              confidence:
                typeof alt.confidence === 'number' && alt.confidence > 0
                  ? alt.confidence
                  : 0.9,
              isFinal: Boolean(item.isFinal),
              transcript: alt.transcript,
            });
          }
        }
      };

      recognizer.onerror = (event: SpeechRecognitionErrorEventLike) => {
        const errCode = String(event?.error ?? 'unknown');
        options.onError?.(errCode);
      };

      SpeechRecognitionRuntime.instance = recognizer;
      recognizer.start();
    }
  }

  public static stop(): void {
    const active = SpeechRecognitionRuntime.instance;
    SpeechRecognitionRuntime.instance = null;
    SpeechRecognitionRuntime.listening = false;
    if (active) {
      try {
        active.stop();
      } catch {
        // Ignore stop errors
      }
    }
  }

  public static abort(): void {
    const active = SpeechRecognitionRuntime.instance;
    SpeechRecognitionRuntime.instance = null;
    SpeechRecognitionRuntime.listening = false;
    if (active) {
      try {
        active.abort();
      } catch {
        // Ignore abort errors
      }
    }
  }
}

export class SpeechRecognition extends Capability<Body> {
  public static readonly __ID__: string = __ID__;
  public static readonly AIM: string = AIM;

  public static override disposition: Disposition<Body> = {
    aim: {
      description: SpeechRecognition.AIM,
      body: {
        continuous: DEFAULT_CONTINUOUS,
        interimResults: DEFAULT_INTERIM_RESULTS,
        lang: DEFAULT_LANGUAGE,
      },
    },
    reactTo: SpeechRecognition.resolveReactTo(),
    inputs: [
      {
        signal: SignalType.START,
        type: DataType.START_PAYLOAD,
        schema: startPayloadSchema,
        description:
          'Iniciar la escucha y transcripción de la voz del participante en tiempo real',
        handler: SpeechRecognition.prototype.handleStart,
      },
      {
        signal: SignalType.STOP,
        type: DataType.STOP_PAYLOAD,
        schema: stopPayloadSchema,
        description: 'Detener o abortar la escucha de voz del participante',
        handler: SpeechRecognition.prototype.handleStop,
      },
    ],
    outputs: [
      {
        signal: SignalType.STARTED,
        type: DataType.STATUS_PAYLOAD,
        schema: statusPayloadSchema,
        description:
          'Confirmación de que el micrófono y la escucha de voz están activos',
      },
      {
        signal: SignalType.TRANSCRIPT,
        type: DataType.TRANSCRIPT_PAYLOAD,
        schema: transcriptPayloadSchema,
        description:
          'Transcripción parcial o final de la voz del participante',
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
    const hasDoc = typeof document !== 'undefined';
    const isExt = Boolean(
      globalThis.location?.protocol?.endsWith('-extension:'),
    );
    return hasDoc && isExt;
  }

  private static resolveReactTo(): string[] {
    let signals: string[] = [];
    if (SpeechRecognition.isActiveDomScope()) {
      signals = [
        SignalType.START,
        SignalType.STOP,
      ];
    }
    return signals;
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
    SpeechRecognitionRuntime.stop();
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
    const continuous =
      payload?.continuous ?? this.body?.continuous ?? DEFAULT_CONTINUOUS;
    const interimResults =
      payload?.interimResults ??
      this.body?.interimResults ??
      DEFAULT_INTERIM_RESULTS;

    this.shouldKeepListening = true;
    this.activeOptions = {
      continuous,
      interimResults,
      lang,
    };
    if (!SpeechRecognitionRuntime.isListening()) {
      this.startRecognitionSession();
    }
  }

  private startRecognitionSession(): void {
    if (this.activeOptions) {
      const {
        continuous,
        interimResults,
        lang,
      } = this.activeOptions;
      this.lastInterimTranscript = '';
      this.clearSilenceDebounce();

      try {
        SpeechRecognitionRuntime.start({
          continuous,
          interimResults,
          lang,
          onEnd: () => {
            this.clearSilenceDebounce();
            const flushed = this.lastInterimTranscript.trim();
            this.lastInterimTranscript = '';
            if (flushed && flushed !== this.lastEmittedFinalTranscript) {
              this.lastEmittedFinalTranscript = flushed;
              this.pulse(SignalType.TRANSCRIPT, {
                confidence: 0.85,
                isFinal: true,
                transcript: flushed,
              });
            } else {
              this.pulse(SignalType.STOPPED, {
                lang,
                listening: false,
              });
            }

            if (this.shouldKeepListening && this.target) {
              if (this.restartTimer !== undefined) {
                clearTimeout(this.restartTimer);
              }
              this.restartTimer = setTimeout(() => {
                this.restartTimer = undefined;
                if (this.shouldKeepListening && this.target) {
                  this.startRecognitionSession();
                }
              }, 250);
            }
          },
          onError: (error) => {
            if (error !== 'no-speech' && error !== 'aborted') {
              this.pulse(SignalType.ERROR, {
                error,
              });
            }
          },
          onResult: (result) => {
            this.clearSilenceDebounce();
            const trimmed = result.transcript.trim();
            if (result.isFinal) {
              this.lastInterimTranscript = '';
              if (trimmed && trimmed !== this.lastEmittedFinalTranscript) {
                this.lastEmittedFinalTranscript = trimmed;
                this.pulse(SignalType.TRANSCRIPT, {
                  ...result,
                  transcript: trimmed,
                });
              }
            } else {
              this.lastInterimTranscript = trimmed;
              this.lastEmittedFinalTranscript = '';
              this.pulse(SignalType.TRANSCRIPT, result);

              if (trimmed.length >= 2) {
                this.silenceDebounceTimer = setTimeout(() => {
                  this.silenceDebounceTimer = undefined;
                  const pending = this.lastInterimTranscript.trim();
                  if (pending && pending !== this.lastEmittedFinalTranscript) {
                    this.lastInterimTranscript = '';
                    this.lastEmittedFinalTranscript = pending;
                    this.pulse(SignalType.TRANSCRIPT, {
                      confidence: 0.9,
                      isFinal: true,
                      transcript: pending,
                    });
                  }
                }, 950);
              }
            }
          },
          onStart: () => {
            this.pulse(SignalType.STARTED, {
              lang,
              listening: true,
            });
          },
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        this.pulse(SignalType.ERROR, {
          error: message,
        });
      }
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
    if (payload?.abort) {
      SpeechRecognitionRuntime.abort();
    } else {
      SpeechRecognitionRuntime.stop();
    }
  }
}

