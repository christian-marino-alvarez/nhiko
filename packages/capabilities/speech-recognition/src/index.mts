import { Capability, type Disposition, type Signal } from '@extensio/uca/core';
import {
  __ID__,
  AIM,
  CLAUSE_PAUSE_MS,
  DEFAULT_CONTINUOUS,
  DEFAULT_INTERIM_RESULTS,
  DEFAULT_INTERIM_SILENCE_MS,
  DEFAULT_LANGUAGE,
  DEFAULT_SILENCE_MS,
  MIN_CLAUSE_DELTA_WORDS,
  MIN_PHRASE_DELTA_CHARS,
  MIN_PHRASE_DELTA_WORDS,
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
  type ActiveRecognitionOptions,
  type Body,
  type NativeSpeechRecognitionConstructor,
  type NativeSpeechRecognitionInstance,
  type RecognitionStreamChunk,
  type SpeechRecognitionErrorEventLike,
  type SpeechRecognitionEventLike,
  type SpeechRecognitionStartOptions,
  type StartPayload,
  type StopPayload,
  type TranscriptDelta,
  type TurnItemResult,
} from './types.mts';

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

  public static start(options: SpeechRecognitionStartOptions): void {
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
        options.onResult?.(event);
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
  private rawStreamController?: ReadableStreamDefaultController<RecognitionStreamChunk>;
  private pendingInitialStream?: ReadableStream<TranscriptDelta>;
  private activeOptions?: ActiveRecognitionOptions;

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

  private static resolveStableInterimPrefix(
    previousInterim: string,
    currentInterim: string,
  ): string {
    const prevWords = previousInterim.trim().split(/\s+/).filter(Boolean);
    const currWords = currentInterim.trim().split(/\s+/).filter(Boolean);
    let agreedCount = 0;
    const maxCompare = Math.min(prevWords.length, currWords.length);
    let matching = true;

    for (let i = 0; i < maxCompare; i += 1) {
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

    const completedWordCount = Math.max(0, currWords.length - 1);
    const stableWordCount = Math.min(agreedCount, completedWordCount);
    return stableWordCount >= 1
      ? currWords.slice(0, stableWordCount).join(' ')
      : '';
  }

  public constructor(id: string = __ID__) {
    super(id);
  }

  public override denervate(): void {
    this.shouldKeepListening = false;
    this.hasEmittedStartedForCycle = false;
    this.pendingInitialStream = undefined;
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
    RecognitionStreamChunk,
    TranscriptDelta
  > {
    const turnItems = new Map<number, TurnItemResult>();
    let turnResultStartIndex = 0;
    let lastSeenTotalResults = 0;
    let carriedFinalTranscript = '';
    let turnFinalTranscript = '';
    let latestInterimTranscript = '';
    let previousInterimTranscript = '';
    let committedWordCount = 0;
    let lastDispatchedNormalizedTurn = '';
    let lastConfidence = 0.9;
    let silenceTimer: ReturnType<typeof setTimeout> | undefined;
    let clausePauseTimer: ReturnType<typeof setTimeout> | undefined;

    const clearTimers = () => {
      if (silenceTimer !== undefined) {
        clearTimeout(silenceTimer);
        silenceTimer = undefined;
      }
      if (clausePauseTimer !== undefined) {
        clearTimeout(clausePauseTimer);
        clausePauseTimer = undefined;
      }
    };

    const resetTurnState = () => {
      turnItems.clear();
      turnResultStartIndex = lastSeenTotalResults;
      carriedFinalTranscript = '';
      turnFinalTranscript = '';
      latestInterimTranscript = '';
      previousInterimTranscript = '';
      committedWordCount = 0;
    };

    const flushTurnAsLast = (
      controller: TransformStreamDefaultController<TranscriptDelta>,
    ) => {
      clearTimers();
      const fullTurn = `${turnFinalTranscript} ${latestInterimTranscript}`
        .replace(/\s+/g, ' ')
        .trim();
      const normalizedTurn =
        SpeechRecognition.normalizeForComparison(fullTurn);

      if (fullTurn && normalizedTurn !== lastDispatchedNormalizedTurn) {
        const fullWords = fullTurn.split(/\s+/).filter(Boolean);
        const rawDelta =
          committedWordCount < fullWords.length
            ? fullWords.slice(committedWordCount).join(' ').trim()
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

    return new TransformStream<RecognitionStreamChunk, TranscriptDelta>({
      transform: (chunk, controller) => {
        if (chunk.kind === 'flush') {
          flushTurnAsLast(controller);
        } else {
          clearTimers();
          const {
            event,
          } = chunk;
          const rawStartIdx = Number(event.resultIndex ?? 0);
          const total = Number(event.results?.length ?? 0);

          if (total < turnResultStartIndex) {
            carriedFinalTranscript = turnFinalTranscript;
            turnItems.clear();
            turnResultStartIndex = 0;
          }
          lastSeenTotalResults = total;

          let hasNewFinalSegment = false;
          for (let i = turnResultStartIndex; i < total; i += 1) {
            const itemResult = event.results[i];
            const alt = itemResult?.[0];
            if (itemResult && alt && typeof alt.transcript === 'string') {
              const rawConf =
                typeof alt.confidence === 'number' && alt.confidence > 0
                  ? alt.confidence
                  : 0.9;
              const cleanedText = alt.transcript.replace(/\s+/g, ' ').trim();
              const wordCount = cleanedText
                .split(/\s+/)
                .filter(Boolean).length;
              const isLowConfidenceNoise =
                itemResult.isFinal && rawConf < 0.25 && wordCount <= 2;

              if (!isLowConfidenceNoise && cleanedText) {
                const previousItem = turnItems.get(i);
                if (
                  itemResult.isFinal &&
                  (i >= rawStartIdx || !previousItem?.isFinal)
                ) {
                  hasNewFinalSegment = true;
                }
                turnItems.set(i, {
                  confidence: rawConf,
                  isFinal: Boolean(itemResult.isFinal),
                  text: cleanedText,
                });
              } else {
                turnItems.delete(i);
              }
            }
          }

          for (const existingIdx of turnItems.keys()) {
            if (existingIdx >= total || existingIdx < turnResultStartIndex) {
              turnItems.delete(existingIdx);
            }
          }

          const finalSegments: string[] = carriedFinalTranscript
            ? [carriedFinalTranscript]
            : [];
          const interimSegments: string[] = [];
          let confidenceSum = 0;
          let confidenceCount = 0;

          for (let i = turnResultStartIndex; i < total; i += 1) {
            const entry = turnItems.get(i);
            if (entry) {
              confidenceSum += entry.confidence;
              confidenceCount += 1;
              if (entry.isFinal) {
                finalSegments.push(entry.text);
              } else {
                interimSegments.push(entry.text);
              }
            }
          }

          if (confidenceCount > 0) {
            lastConfidence = confidenceSum / confidenceCount;
          }

          const nextFinalTranscript = finalSegments
            .join(' ')
            .replace(/\s+/g, ' ')
            .trim();
          const nextInterimTranscript = interimSegments
            .join(' ')
            .replace(/\s+/g, ' ')
            .trim();
          const candidateTurn =
            `${nextFinalTranscript} ${nextInterimTranscript}`
              .replace(/\s+/g, ' ')
              .trim();
          const candidateNorm =
            SpeechRecognition.normalizeForComparison(candidateTurn);
          const isEchoOfDispatchedTurn =
            committedWordCount === 0 &&
            Boolean(lastDispatchedNormalizedTurn) &&
            candidateNorm === lastDispatchedNormalizedTurn;

          if (isEchoOfDispatchedTurn) {
            turnItems.clear();
            turnResultStartIndex = total;
          } else if (candidateTurn) {
            lastDispatchedNormalizedTurn = '';
            const finalChanged = nextFinalTranscript !== turnFinalTranscript;
            turnFinalTranscript = nextFinalTranscript;

            const stableInterimPrefix = nextInterimTranscript
              ? SpeechRecognition.resolveStableInterimPrefix(
                  finalChanged ? '' : previousInterimTranscript,
                  nextInterimTranscript,
                )
              : '';
            previousInterimTranscript = nextInterimTranscript;
            latestInterimTranscript = nextInterimTranscript;

            const stableFull =
              `${turnFinalTranscript} ${stableInterimPrefix}`
                .replace(/\s+/g, ' ')
                .trim();
            const stableWords = stableFull
              ? stableFull.split(/\s+/).filter(Boolean)
              : [];
            const uncommittedWords =
              stableWords.length > committedWordCount
                ? stableWords.slice(committedWordCount)
                : [];
            const uncommittedText = uncommittedWords.join(' ').trim();

            const hasCompactPhrase =
              uncommittedWords.length >= MIN_PHRASE_DELTA_WORDS ||
              (uncommittedWords.length >= 3 &&
                uncommittedText.length >= MIN_PHRASE_DELTA_CHARS);
            const hasPunctuationClause =
              uncommittedWords.length >= MIN_CLAUSE_DELTA_WORDS &&
              /[.,;?!]$/.test(uncommittedText);
            const hasContinuedFinalClause =
              hasNewFinalSegment &&
              Boolean(nextInterimTranscript) &&
              uncommittedWords.length >= MIN_CLAUSE_DELTA_WORDS;

            if (
              uncommittedText &&
              (hasCompactPhrase ||
                hasPunctuationClause ||
                hasContinuedFinalClause)
            ) {
              committedWordCount = stableWords.length;
              controller.enqueue({
                accumulated: candidateTurn,
                confidence: lastConfidence,
                delta: uncommittedText,
                isFinal: !nextInterimTranscript && hasNewFinalSegment,
                isLast: false,
                transcript: candidateTurn,
              });
            } else if (
              uncommittedWords.length >= MIN_CLAUSE_DELTA_WORDS &&
              Boolean(nextInterimTranscript)
            ) {
              clausePauseTimer = setTimeout(() => {
                clausePauseTimer = undefined;
                if (stableWords.length > committedWordCount) {
                  const pausedDelta = stableWords
                    .slice(committedWordCount)
                    .join(' ')
                    .trim();
                  committedWordCount = stableWords.length;
                  if (pausedDelta) {
                    controller.enqueue({
                      accumulated: candidateTurn,
                      confidence: lastConfidence,
                      delta: pausedDelta,
                      isFinal: false,
                      isLast: false,
                      transcript: candidateTurn,
                    });
                  }
                }
              }, CLAUSE_PAUSE_MS);
            }

            if (candidateTurn.length >= 1) {
              const silenceTimeoutMs = nextInterimTranscript
                ? DEFAULT_INTERIM_SILENCE_MS
                : DEFAULT_SILENCE_MS;
              silenceTimer = setTimeout(() => {
                silenceTimer = undefined;
                flushTurnAsLast(controller);
              }, silenceTimeoutMs);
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
    const rawReadable = new ReadableStream<RecognitionStreamChunk>({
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

  private handleStop(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<StopPayload>(value);
    this.shouldKeepListening = false;
    this.hasEmittedStartedForCycle = false;
    this.pendingInitialStream = undefined;
    if (this.restartTimer !== undefined) {
      clearTimeout(this.restartTimer);
      this.restartTimer = undefined;
    }
    if (payload?.abort) {
      this.closeRawStream();
      SpeechRecognitionRuntime.abort();
    } else if (SpeechRecognitionRuntime.isListening()) {
      SpeechRecognitionRuntime.stop();
    } else {
      this.closeRawStream();
    }
  }

  private startRecognitionSession(
    initialStream?: ReadableStream<TranscriptDelta>,
  ): void {
    if (initialStream) {
      this.pendingInitialStream = initialStream;
    }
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
        onEnd: this.onRecognitionEnd.bind(this),
        onError: this.onRecognitionError.bind(this),
        onResult: this.onRecognitionResult.bind(this),
        onStart: this.onRecognitionStart.bind(this),
      });
    }
  }

  private onRecognitionStart(): void {
    if (!this.hasEmittedStartedForCycle) {
      this.hasEmittedStartedForCycle = true;
      const lang =
        this.activeOptions?.lang ?? this.body?.lang ?? DEFAULT_LANGUAGE;
      const initialStream = this.pendingInitialStream;
      this.pendingInitialStream = undefined;
      this.pulse(SignalType.STARTED, {
        lang,
        listening: true,
        ...(initialStream ? { stream: initialStream } : {}),
      });
    }
  }

  private onRecognitionResult(event: SpeechRecognitionEventLike): void {
    if (this.rawStreamController) {
      try {
        this.rawStreamController.enqueue({
          event,
          kind: 'result',
        });
      } catch {
        // Ignore enqueue on closed stream
      }
    }
  }

  private onRecognitionError(error: string): void {
    if (error !== 'no-speech' && error !== 'aborted') {
      this.pulse(SignalType.ERROR, {
        error,
      });
    }
  }

  private onRecognitionEnd(): void {
    if (this.rawStreamController) {
      try {
        this.rawStreamController.enqueue({
          kind: 'flush',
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
      const lang =
        this.activeOptions?.lang ?? this.body?.lang ?? DEFAULT_LANGUAGE;
      this.hasEmittedStartedForCycle = false;
      this.pendingInitialStream = undefined;
      this.closeRawStream();
      this.pulse(SignalType.STOPPED, {
        lang,
        listening: false,
      });
    }
  }
}
