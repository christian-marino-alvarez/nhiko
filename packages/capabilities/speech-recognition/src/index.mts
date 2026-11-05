import { Capability, type Disposition, type Signal } from '@extensio/uca/core';
import {
  __ID__,
  AIM,
  DEFAULT_CONTINUOUS,
  DEFAULT_INTERIM_RESULTS,
  DEFAULT_LANGUAGE,
  DEFAULT_SILENCE_MS,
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
  type TranscriptDelta,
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

interface RawRecognitionSnapshot {
  readonly finalSegmentDelta: string;
  readonly interimTranscript: string;
  readonly hasNewFinalSegment: boolean;
  readonly confidence: number;
  readonly flushOnly?: boolean;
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
    onSnapshot?: (snapshot: RawRecognitionSnapshot) => void;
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
        // Canonical Google Web Speech API accumulation algorithm:
        // Loop from event.resultIndex to event.results.length, accumulating
        // newly finalized blocks into finalSegmentDelta and rebuilding
        // interimTranscript from scratch on every tick.
        const startIdx = Number(event.resultIndex ?? 0);
        const total = Number(event.results?.length ?? 0);
        let finalSegmentDelta = '';
        let interimTranscript = '';
        let hasNewFinalSegment = false;
        let confidenceSum = 0;
        let confidenceCount = 0;

        for (let i = startIdx; i < total; i += 1) {
          const item = event.results[i];
          const alt = item?.[0];
          if (item && alt && typeof alt.transcript === 'string') {
            const rawConf =
              typeof alt.confidence === 'number' && alt.confidence > 0
                ? alt.confidence
                : 0.9;
            const wordCount = alt.transcript
              .trim()
              .split(/\s+/)
              .filter(Boolean).length;
            const isLowConfidenceNoise =
              item.isFinal && rawConf < 0.25 && wordCount <= 2;

            if (!isLowConfidenceNoise) {
              confidenceSum += rawConf;
              confidenceCount += 1;
              if (item.isFinal) {
                finalSegmentDelta += alt.transcript;
                hasNewFinalSegment = true;
              } else {
                interimTranscript += alt.transcript;
              }
            }
          }
        }

        if (finalSegmentDelta || interimTranscript) {
          options.onSnapshot?.({
            confidence:
              confidenceCount > 0 ? confidenceSum / confidenceCount : 0.9,
            finalSegmentDelta,
            hasNewFinalSegment,
            interimTranscript,
          });
        }
      };

      recognizer.onerror = (event: SpeechRecognitionErrorEventLike) => {
        const errCode = String(event?.error ?? 'unknown');
        options.onError?.(errCode);
      };

      try {
        SpeechRecognitionRuntime.instance = recognizer;
        recognizer.start();
      } catch (error) {
        SpeechRecognitionRuntime.instance = null;
        SpeechRecognitionRuntime.listening = false;
        const message = error instanceof Error ? error.message : String(error);
        options.onError?.(message);
      }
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
          'Iniciar la escucha y el ReadableStream de transcripciones y deltas en tiempo real en el ámbito Offscreen',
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
          'Confirmación de que el micrófono está activo junto con el ReadableStream<TranscriptDelta> de deltas de voz',
      },
      {
        signal: SignalType.TRANSCRIPT,
        type: DataType.TRANSCRIPT_PAYLOAD,
        schema: transcriptPayloadSchema,
        description:
          'Delta de transcripción parcial (isLast: false) o cierre de intervención (isLast: true) de la voz del participante',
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
  private hasEmittedStartedForCycle = false;
  private restartTimer?: ReturnType<typeof setTimeout>;
  private rawStreamController?: ReadableStreamDefaultController<RawRecognitionSnapshot>;
  private activeOptions?: {
    lang: string;
    continuous: boolean;
    interimResults: boolean;
  };

  private static isOffscreenScope(): boolean {
    const hasDoc = typeof document !== 'undefined';
    const isOffscreen = Boolean(
      globalThis.location?.pathname?.endsWith('/engine/offscreen.html'),
    );
    return hasDoc && isOffscreen;
  }

  private static resolveReactTo(): string[] {
    let signals: string[] = [];
    if (SpeechRecognition.isOffscreenScope()) {
      signals = [
        SignalType.START,
        SignalType.STOP,
      ];
    }
    return signals;
  }

  private static normalizeForComparison(text: string): string {
    return text
      .toLowerCase()
      .replace(/[.,!?;:¿¡"'«»()[\]]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  private static computeStableWordPrefix(
    previousInterim: string,
    currentInterim: string,
  ): string {
    const prevWords = previousInterim.trim().split(/\s+/).filter(Boolean);
    const currWords = currentInterim.trim().split(/\s+/).filter(Boolean);
    let agreedCount = 0;
    const maxSafeCompare = Math.min(
      prevWords.length,
      Math.max(0, currWords.length - 1),
    );
    let matching = true;

    for (let i = 0; i < maxSafeCompare; i += 1) {
      if (matching) {
        const w1 = SpeechRecognition.normalizeForComparison(prevWords[i] ?? '');
        const w2 = SpeechRecognition.normalizeForComparison(currWords[i] ?? '');
        if (w1 && w1 === w2) {
          agreedCount += 1;
        } else {
          matching = false;
        }
      }
    }

    return agreedCount >= 1 ? currWords.slice(0, agreedCount).join(' ') : '';
  }

  public constructor(id: string = __ID__) {
    super(id);
  }

  public override denervate(): void {
    this.shouldKeepListening = false;
    this.hasEmittedStartedForCycle = false;
    if (this.restartTimer !== undefined) {
      clearTimeout(this.restartTimer);
      this.restartTimer = undefined;
    }
    this.closeRawStream();
    SpeechRecognitionRuntime.stop();
    super.denervate();
  }

  private closeRawStream(): void {
    if (this.rawStreamController) {
      try {
        this.rawStreamController.close();
      } catch {
        // Ignore already closed controller errors
      }
      this.rawStreamController = undefined;
    }
  }

  private createDeltaTransformStream(): TransformStream<
    RawRecognitionSnapshot,
    TranscriptDelta
  > {
    // Google Canonical Accumulator + Local-Agreement Stable Prefix Delta state
    let turnFinalTranscript = '';
    let latestInterimTranscript = '';
    let previousInterimTranscript = '';
    let committedLength = 0;
    let lastDispatchedNormalizedTurn = '';
    let lastConfidence = 0.9;
    let silenceTimer: ReturnType<typeof setTimeout> | undefined;

    const clearSilenceTimer = () => {
      if (silenceTimer !== undefined) {
        clearTimeout(silenceTimer);
        silenceTimer = undefined;
      }
    };

    const resetTurnState = () => {
      turnFinalTranscript = '';
      latestInterimTranscript = '';
      previousInterimTranscript = '';
      committedLength = 0;
    };

    const flushTurnAsLast = (
      controller: TransformStreamDefaultController<TranscriptDelta>,
    ) => {
      clearSilenceTimer();
      const fullTurn = `${turnFinalTranscript} ${latestInterimTranscript}`
        .replace(/\s+/g, ' ')
        .trim();
      const normalizedTurn =
        SpeechRecognition.normalizeForComparison(fullTurn);

      if (fullTurn && normalizedTurn !== lastDispatchedNormalizedTurn) {
        const rawDelta =
          committedLength < fullTurn.length
            ? fullTurn.slice(committedLength).trim()
            : '';
        lastDispatchedNormalizedTurn = normalizedTurn;
        resetTurnState();
        controller.enqueue({
          accumulated: fullTurn,
          confidence: lastConfidence,
          delta: rawDelta,
          isFinal: true,
          isLast: true,
          transcript: fullTurn,
        });
      } else {
        resetTurnState();
      }
    };

    return new TransformStream<RawRecognitionSnapshot, TranscriptDelta>({
      transform: (snapshot, controller) => {
        if (snapshot.flushOnly) {
          flushTurnAsLast(controller);
        } else {
          clearSilenceTimer();
          lastConfidence = snapshot.confidence;

          // Ignore late trailing final echo of an already dispatched turn
          const candidatePiece =
            `${snapshot.finalSegmentDelta} ${snapshot.interimTranscript}`
              .replace(/\s+/g, ' ')
              .trim();
          const candidateNorm =
            SpeechRecognition.normalizeForComparison(candidatePiece);
          const isEchoOfDispatchedTurn =
            !turnFinalTranscript &&
            !latestInterimTranscript &&
            Boolean(lastDispatchedNormalizedTurn) &&
            candidateNorm === lastDispatchedNormalizedTurn;

          if (!isEchoOfDispatchedTurn) {
            if (snapshot.finalSegmentDelta) {
              turnFinalTranscript =
                `${turnFinalTranscript} ${snapshot.finalSegmentDelta}`
                  .replace(/\s+/g, ' ')
                  .trim();
              latestInterimTranscript = '';
              previousInterimTranscript = '';
            }

            if (snapshot.interimTranscript) {
              lastDispatchedNormalizedTurn = '';
              const nextInterim = snapshot.interimTranscript
                .replace(/\s+/g, ' ')
                .trim();
              const stableInterimPrefix =
                SpeechRecognition.computeStableWordPrefix(
                  previousInterimTranscript,
                  nextInterim,
                );
              previousInterimTranscript = nextInterim;
              latestInterimTranscript = nextInterim;

              const stableFull =
                `${turnFinalTranscript} ${stableInterimPrefix}`
                  .replace(/\s+/g, ' ')
                  .trim();
              const liveAccumulated =
                `${turnFinalTranscript} ${latestInterimTranscript}`
                  .replace(/\s+/g, ' ')
                  .trim();

              if (stableFull.length > committedLength) {
                const delta = stableFull.slice(committedLength).trim();
                committedLength = stableFull.length;
                if (delta) {
                  controller.enqueue({
                    accumulated: liveAccumulated,
                    confidence: lastConfidence,
                    delta,
                    isFinal: false,
                    isLast: false,
                    transcript: liveAccumulated,
                  });
                }
              }
            } else if (
              snapshot.hasNewFinalSegment &&
              turnFinalTranscript.length > committedLength
            ) {
              const delta = turnFinalTranscript.slice(committedLength).trim();
              committedLength = turnFinalTranscript.length;
              if (delta) {
                controller.enqueue({
                  accumulated: turnFinalTranscript,
                  confidence: lastConfidence,
                  delta,
                  isFinal: true,
                  isLast: false,
                  transcript: turnFinalTranscript,
                });
              }
            }

            const activeTurnText =
              `${turnFinalTranscript} ${latestInterimTranscript}`
                .replace(/\s+/g, ' ')
                .trim();
            if (activeTurnText.length >= 2) {
              silenceTimer = setTimeout(() => {
                silenceTimer = undefined;
                flushTurnAsLast(controller);
              }, DEFAULT_SILENCE_MS);
            }
          }
        }
      },
      flush: (controller) => {
        flushTurnAsLast(controller);
      },
    });
  }

  private createTranscriptStreamPipeline(): ReadableStream<TranscriptDelta> {
    this.closeRawStream();
    const rawReadable = new ReadableStream<RawRecognitionSnapshot>({
      start: (controller) => {
        this.rawStreamController = controller;
      },
      cancel: () => {
        this.rawStreamController = undefined;
      },
    });

    const deltaTransform = this.createDeltaTransformStream();
    const transformedStream = rawReadable.pipeThrough(deltaTransform);
    const [consumerBranch, pulseBranch] = transformedStream.tee();

    const pulseWritable = new WritableStream<TranscriptDelta>({
      write: (deltaPayload) => {
        this.pulse(SignalType.TRANSCRIPT, deltaPayload);
      },
    });

    void pulseBranch.pipeTo(pulseWritable).catch(() => {
      // Ignore stream close
    });

    return consumerBranch;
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
      this.hasEmittedStartedForCycle = false;
      const stream = this.createTranscriptStreamPipeline();
      this.startRecognitionSession(stream);
    }
  }

  private startRecognitionSession(
    initialStream?: ReadableStream<TranscriptDelta>,
  ): void {
    if (this.activeOptions) {
      const {
        continuous,
        interimResults,
        lang,
      } = this.activeOptions;

      SpeechRecognitionRuntime.start({
        continuous,
        interimResults,
        lang,
        onEnd: () => {
          if (this.rawStreamController) {
            try {
              this.rawStreamController.enqueue({
                confidence: 0.9,
                finalSegmentDelta: '',
                flushOnly: true,
                hasNewFinalSegment: false,
                interimTranscript: '',
              });
            } catch {
              // Ignore enqueue on closed stream
            }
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
            }, 180);
          } else {
            this.hasEmittedStartedForCycle = false;
            this.closeRawStream();
            this.pulse(SignalType.STOPPED, {
              lang,
              listening: false,
            });
          }
        },
        onError: (error) => {
          if (error !== 'no-speech' && error !== 'aborted') {
            this.pulse(SignalType.ERROR, {
              error,
            });
          }
        },
        onSnapshot: (snapshot) => {
          if (this.rawStreamController) {
            try {
              this.rawStreamController.enqueue(snapshot);
            } catch {
              // Ignore enqueue on closed stream
            }
          }
        },
        onStart: () => {
          if (!this.hasEmittedStartedForCycle) {
            this.hasEmittedStartedForCycle = true;
            this.pulse(SignalType.STARTED, {
              lang,
              listening: true,
              ...(initialStream ? { stream: initialStream } : {}),
            });
          }
        },
      });
    }
  }

  private handleStop(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<StopPayload>(value);
    this.shouldKeepListening = false;
    this.hasEmittedStartedForCycle = false;
    if (this.restartTimer !== undefined) {
      clearTimeout(this.restartTimer);
      this.restartTimer = undefined;
    }
    this.closeRawStream();
    if (payload?.abort) {
      SpeechRecognitionRuntime.abort();
    } else {
      SpeechRecognitionRuntime.stop();
    }
  }
}
