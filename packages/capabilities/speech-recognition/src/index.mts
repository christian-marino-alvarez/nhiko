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
  type DeltaTransformState,
  type NativeSpeechRecognitionConstructor,
  type NativeSpeechRecognitionInstance,
  type RecognitionStreamChunk,
  type SpeechRecognitionErrorEventLike,
  type SpeechRecognitionEventLike,
  type SpeechRecognitionStartOptions,
  type StartPayload,
  type StopPayload,
  type TranscriptDelta,
  type TurnCandidateSnapshot,
  type UncommittedPhraseEvaluation,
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

  private createInitialTransformState(): DeltaTransformState {
    return {
      carriedFinalTranscript: '',
      committedWordCount: 0,
      hasEmittedTurnPrefill: false,
      lastConfidence: 0.9,
      lastDispatchedNormalizedTurn: '',
      lastSeenTotalResults: 0,
      latestInterimTranscript: '',
      previousInterimTranscript: '',
      turnFinalTranscript: '',
      turnItems: new Map(),
      turnResultStartIndex: 0,
    };
  }

  private clearTransformTimers(state: DeltaTransformState): void {
    if (state.silenceTimer !== undefined) {
      clearTimeout(state.silenceTimer);
      state.silenceTimer = undefined;
    }
    if (state.clausePauseTimer !== undefined) {
      clearTimeout(state.clausePauseTimer);
      state.clausePauseTimer = undefined;
    }
  }

  private resetTurnTransformState(state: DeltaTransformState): void {
    state.turnItems.clear();
    state.turnResultStartIndex = state.lastSeenTotalResults;
    state.carriedFinalTranscript = '';
    state.turnFinalTranscript = '';
    state.latestInterimTranscript = '';
    state.previousInterimTranscript = '';
    state.committedWordCount = 0;
    state.hasEmittedTurnPrefill = false;
  }

  private flushTurnAsLast(
    state: DeltaTransformState,
    controller: TransformStreamDefaultController<TranscriptDelta>,
  ): void {
    this.clearTransformTimers(state);
    const fullTurn =
      `${state.turnFinalTranscript} ${state.latestInterimTranscript}`
        .replace(/\s+/g, ' ')
        .trim();
    const normalizedTurn = SpeechRecognition.normalizeForComparison(fullTurn);

    if (fullTurn && normalizedTurn !== state.lastDispatchedNormalizedTurn) {
      const fullWords = fullTurn.split(/\s+/).filter(Boolean);
      const rawDelta =
        state.committedWordCount < fullWords.length
          ? fullWords.slice(state.committedWordCount).join(' ').trim()
          : '';
      const confidence = state.lastConfidence;
      state.lastDispatchedNormalizedTurn = normalizedTurn;
      this.resetTurnTransformState(state);
      controller.enqueue({
        accumulated: fullTurn,
        confidence,
        delta: rawDelta,
        isFinal: true,
        isLast: true,
        transcript: fullTurn,
      });
    } else {
      this.resetTurnTransformState(state);
    }
  }

  private ingestRecognitionEventResults(
    state: DeltaTransformState,
    event: SpeechRecognitionEventLike,
  ): boolean {
    const rawStartIdx = Number(event.resultIndex ?? 0);
    const total = Number(event.results?.length ?? 0);

    if (total < state.turnResultStartIndex) {
      state.carriedFinalTranscript = state.turnFinalTranscript;
      state.turnItems.clear();
      state.turnResultStartIndex = 0;
    }
    state.lastSeenTotalResults = total;

    let hasNewFinalSegment = false;
    for (let i = state.turnResultStartIndex; i < total; i += 1) {
      const itemResult = event.results[i];
      const alt = itemResult?.[0];
      if (itemResult && alt && typeof alt.transcript === 'string') {
        const rawConf =
          typeof alt.confidence === 'number' && alt.confidence > 0
            ? alt.confidence
            : 0.9;
        const cleanedText = alt.transcript.replace(/\s+/g, ' ').trim();
        const wordCount = cleanedText.split(/\s+/).filter(Boolean).length;
        const isLowConfidenceNoise =
          itemResult.isFinal && rawConf < 0.25 && wordCount <= 2;

        if (!isLowConfidenceNoise && cleanedText) {
          const previousItem = state.turnItems.get(i);
          if (
            itemResult.isFinal &&
            (i >= rawStartIdx || !previousItem?.isFinal)
          ) {
            hasNewFinalSegment = true;
          }
          state.turnItems.set(i, {
            confidence: rawConf,
            isFinal: Boolean(itemResult.isFinal),
            text: cleanedText,
          });
        } else {
          state.turnItems.delete(i);
        }
      }
    }

    for (const existingIdx of state.turnItems.keys()) {
      if (existingIdx >= total || existingIdx < state.turnResultStartIndex) {
        state.turnItems.delete(existingIdx);
      }
    }

    return hasNewFinalSegment;
  }

  private assembleTurnCandidate(
    state: DeltaTransformState,
    total: number,
  ): TurnCandidateSnapshot {
    const finalSegments: string[] = state.carriedFinalTranscript
      ? [state.carriedFinalTranscript]
      : [];
    const interimSegments: string[] = [];
    let confidenceSum = 0;
    let confidenceCount = 0;

    for (let i = state.turnResultStartIndex; i < total; i += 1) {
      const entry = state.turnItems.get(i);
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
      state.lastConfidence = confidenceSum / confidenceCount;
    }

    const nextFinalTranscript = finalSegments
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    const nextInterimTranscript = interimSegments
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    const candidateTurn = `${nextFinalTranscript} ${nextInterimTranscript}`
      .replace(/\s+/g, ' ')
      .trim();
    const candidateNorm =
      SpeechRecognition.normalizeForComparison(candidateTurn);
    const isEchoOfDispatchedTurn =
      state.committedWordCount === 0 &&
      Boolean(state.lastDispatchedNormalizedTurn) &&
      candidateNorm === state.lastDispatchedNormalizedTurn;

    return {
      candidateTurn,
      isEchoOfDispatchedTurn,
      nextFinalTranscript,
      nextInterimTranscript,
    };
  }

  private computeUncommittedPhraseState(
    state: DeltaTransformState,
    candidate: TurnCandidateSnapshot,
    hasNewFinalSegment: boolean,
  ): UncommittedPhraseEvaluation {
    const {
      nextFinalTranscript,
      nextInterimTranscript,
    } = candidate;
    state.lastDispatchedNormalizedTurn = '';
    const finalChanged = nextFinalTranscript !== state.turnFinalTranscript;
    state.turnFinalTranscript = nextFinalTranscript;

    const stableInterimPrefix = nextInterimTranscript
      ? SpeechRecognition.resolveStableInterimPrefix(
          finalChanged ? '' : state.previousInterimTranscript,
          nextInterimTranscript,
        )
      : '';
    state.previousInterimTranscript = nextInterimTranscript;
    state.latestInterimTranscript = nextInterimTranscript;

    const stableFull = `${state.turnFinalTranscript} ${stableInterimPrefix}`
      .replace(/\s+/g, ' ')
      .trim();
    const stableWords = stableFull
      ? stableFull.split(/\s+/).filter(Boolean)
      : [];
    const uncommittedWords =
      stableWords.length > state.committedWordCount
        ? stableWords.slice(state.committedWordCount)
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
    const shouldEmitImmediately = Boolean(
      uncommittedText &&
        (hasCompactPhrase || hasPunctuationClause || hasContinuedFinalClause),
    );

    return {
      hasNewFinalSegment,
      shouldEmitImmediately,
      stableWords,
      uncommittedText,
      uncommittedWords,
    };
  }

  private emitOrSchedulePhraseDelta(
    state: DeltaTransformState,
    candidate: TurnCandidateSnapshot,
    evaluation: UncommittedPhraseEvaluation,
    controller: TransformStreamDefaultController<TranscriptDelta>,
  ): void {
    const {
      candidateTurn,
      nextInterimTranscript,
    } = candidate;
    const {
      hasNewFinalSegment,
      shouldEmitImmediately,
      stableWords,
      uncommittedText,
      uncommittedWords,
    } = evaluation;

    if (shouldEmitImmediately) {
      state.hasEmittedTurnPrefill = true;
      state.committedWordCount = stableWords.length;
      controller.enqueue({
        accumulated: candidateTurn,
        confidence: state.lastConfidence,
        delta: uncommittedText,
        isFinal: !nextInterimTranscript && hasNewFinalSegment,
        isLast: false,
        transcript: candidateTurn,
      });
    } else {
      if (!state.hasEmittedTurnPrefill && Boolean(nextInterimTranscript)) {
        state.hasEmittedTurnPrefill = true;
        controller.enqueue({
          accumulated: candidateTurn,
          confidence: state.lastConfidence,
          delta: '',
          isFinal: false,
          isLast: false,
          transcript: candidateTurn,
        });
      }
      if (
        uncommittedWords.length >= MIN_CLAUSE_DELTA_WORDS &&
        Boolean(nextInterimTranscript)
      ) {
        state.clausePauseTimer = setTimeout(() => {
          state.clausePauseTimer = undefined;
          if (stableWords.length > state.committedWordCount) {
            const pausedDelta = stableWords
              .slice(state.committedWordCount)
              .join(' ')
              .trim();
            state.committedWordCount = stableWords.length;
            if (pausedDelta) {
              state.hasEmittedTurnPrefill = true;
              controller.enqueue({
                accumulated: candidateTurn,
                confidence: state.lastConfidence,
                delta: pausedDelta,
                isFinal: false,
                isLast: false,
                transcript: candidateTurn,
              });
            }
          }
        }, CLAUSE_PAUSE_MS);
      }
    }
  }

  private scheduleTurnSilenceFlush(
    state: DeltaTransformState,
    candidate: TurnCandidateSnapshot,
    controller: TransformStreamDefaultController<TranscriptDelta>,
  ): void {
    if (candidate.candidateTurn.length >= 1) {
      const silenceTimeoutMs = candidate.nextInterimTranscript
        ? DEFAULT_INTERIM_SILENCE_MS
        : DEFAULT_SILENCE_MS;
      state.silenceTimer = setTimeout(() => {
        state.silenceTimer = undefined;
        this.flushTurnAsLast(state, controller);
      }, silenceTimeoutMs);
    }
  }

  private handleTransformChunk(
    state: DeltaTransformState,
    chunk: RecognitionStreamChunk,
    controller: TransformStreamDefaultController<TranscriptDelta>,
  ): void {
    if (chunk.kind === 'flush') {
      this.flushTurnAsLast(state, controller);
    } else {
      this.clearTransformTimers(state);
      const total = Number(chunk.event.results?.length ?? 0);
      const hasNewFinalSegment = this.ingestRecognitionEventResults(
        state,
        chunk.event,
      );
      const candidate = this.assembleTurnCandidate(state, total);

      if (candidate.isEchoOfDispatchedTurn) {
        state.turnItems.clear();
        state.turnResultStartIndex = total;
      } else if (candidate.candidateTurn) {
        const evaluation = this.computeUncommittedPhraseState(
          state,
          candidate,
          hasNewFinalSegment,
        );
        this.emitOrSchedulePhraseDelta(
          state,
          candidate,
          evaluation,
          controller,
        );
        this.scheduleTurnSilenceFlush(state, candidate, controller);
      }
    }
  }

  private createDeltaTransformStream(): TransformStream<
    RecognitionStreamChunk,
    TranscriptDelta
  > {
    const state = this.createInitialTransformState();
    return new TransformStream<RecognitionStreamChunk, TranscriptDelta>({
      transform: (chunk, controller) => {
        this.handleTransformChunk(state, chunk, controller);
      },
      flush: (controller) => {
        this.flushTurnAsLast(state, controller);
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
