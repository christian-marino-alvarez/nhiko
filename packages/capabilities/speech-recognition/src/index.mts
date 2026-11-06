import { Capability, type Disposition, type Signal } from '@extensio/uca/core';
import {
  __ID__,
  AIM,
  DEFAULT_CONTINUOUS,
  DEFAULT_INTERIM_RESULTS,
  DEFAULT_LANGUAGE,
  MIN_STABLE_DELTA_WORDS,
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
  type DeltaAccumulatorState,
  type NativeSpeechRecognitionConstructor,
  type NativeSpeechRecognitionInstance,
  type SpeechRecognitionErrorEventLike,
  type SpeechRecognitionEventLike,
  type SpeechRecognitionStartOptions,
  type StartPayload,
  type StopPayload,
  type TranscriptDelta,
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

  private static onNativeStart(options: SpeechRecognitionStartOptions): void {
    SpeechRecognitionRuntime.listening = true;
    options.onStart?.();
  }

  private static onNativeEnd(
    recognizer: NativeSpeechRecognitionInstance,
    options: SpeechRecognitionStartOptions,
  ): void {
    SpeechRecognitionRuntime.listening = false;
    if (SpeechRecognitionRuntime.instance === recognizer) {
      SpeechRecognitionRuntime.instance = null;
    }
    options.onEnd?.();
  }

  private static onNativeResult(
    options: SpeechRecognitionStartOptions,
    event: SpeechRecognitionEventLike,
  ): void {
    options.onResult?.(event);
  }

  private static onNativeError(
    options: SpeechRecognitionStartOptions,
    event: SpeechRecognitionErrorEventLike,
  ): void {
    const errCode = String(event?.error ?? 'unknown');
    options.onError?.(errCode);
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

      recognizer.onstart = () => SpeechRecognitionRuntime.onNativeStart(options);
      recognizer.onend = () =>
        SpeechRecognitionRuntime.onNativeEnd(recognizer, options);
      recognizer.onresult = (event) =>
        SpeechRecognitionRuntime.onNativeResult(options, event);
      recognizer.onerror = (event) =>
        SpeechRecognitionRuntime.onNativeError(options, event);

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
          'Crear y compartir mediante pulse el ReadableStream de deltas estables de voz en el ámbito Offscreen',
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
          'Confirmación de inicio junto con el ReadableStream<TranscriptDelta> de deltas estables de voz',
      },
      {
        signal: SignalType.TRANSCRIPT,
        type: DataType.TRANSCRIPT_PAYLOAD,
        schema: transcriptPayloadSchema,
        description:
          'Chunk de delta estable ({ kind: "delta", text, timestamp, owner: "user" })',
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

  private static normalizeWord(word: string): string {
    return word
      .toLowerCase()
      .replace(/[.,!?;:¿¡"'«»()[\]]+/g, '')
      .trim();
  }

  private static splitWords(text: string): string[] {
    const trimmed = text.trim();
    return trimmed ? trimmed.split(/\s+/).filter(Boolean) : [];
  }

  private static resolveAgreedInterimWordIndex(
    previousWords: readonly string[],
    currentWords: readonly string[],
    startIndex: number,
  ): number {
    const completedCurrentCount = Math.max(0, currentWords.length - 1);
    const maxCompare = Math.min(previousWords.length, completedCurrentCount);
    let agreedIndex = startIndex;
    let matching = true;

    for (let i = startIndex; i < maxCompare; i += 1) {
      if (matching) {
        const prevWord = SpeechRecognition.normalizeWord(
          previousWords[i] ?? '',
        );
        const currWord = SpeechRecognition.normalizeWord(currentWords[i] ?? '');
        if (prevWord && prevWord === currWord) {
          agreedIndex = i + 1;
        } else {
          matching = false;
        }
      }
    }

    return agreedIndex;
  }

  public constructor(id: string = __ID__) {
    super(id);
  }

  public override denervate(): void {
    SpeechRecognitionRuntime.stop();
    super.denervate();
  }

  private createDeltaChunk(text: string): TranscriptDelta {
    return {
      kind: 'delta',
      owner: 'user',
      text,
      timestamp: Date.now(),
    };
  }

  private consumeFinalSegment(
    state: DeltaAccumulatorState,
    resultIndex: number,
    finalTranscript: string,
  ): string {
    const finalWords = SpeechRecognition.splitWords(finalTranscript);
    const remainingWords =
      finalWords.length > state.emittedInterimWordCount
        ? finalWords.slice(state.emittedInterimWordCount)
        : [];

    state.processedFinalIndex = resultIndex + 1;
    state.emittedInterimWordCount = 0;
    state.previousInterimWords = [];
    state.latestInterimWords = [];

    return remainingWords.join(' ').trim();
  }

  private consumeInterimSegment(
    state: DeltaAccumulatorState,
    interimTranscript: string,
  ): string {
    const currentWords = SpeechRecognition.splitWords(interimTranscript);
    const startIndex = Math.min(
      state.emittedInterimWordCount,
      currentWords.length,
    );
    const agreedIndex = SpeechRecognition.resolveAgreedInterimWordIndex(
      state.previousInterimWords,
      currentWords,
      startIndex,
    );
    const newlyAgreedCount = agreedIndex - startIndex;
    const shouldEmitInterimDelta = newlyAgreedCount >= MIN_STABLE_DELTA_WORDS;
    const stableSlice = shouldEmitInterimDelta
      ? currentWords.slice(startIndex, agreedIndex).join(' ').trim()
      : '';

    state.emittedInterimWordCount = shouldEmitInterimDelta
      ? agreedIndex
      : startIndex;
    state.previousInterimWords = currentWords;
    state.latestInterimWords = currentWords;

    return stableSlice;
  }

  private extractStableDeltaText(
    state: DeltaAccumulatorState,
    event: SpeechRecognitionEventLike,
  ): string {
    const total = Number(event.results?.length ?? 0);
    if (total < state.processedFinalIndex) {
      state.processedFinalIndex = 0;
    }
    const startIndex = Math.max(
      Number(event.resultIndex ?? 0),
      state.processedFinalIndex,
    );
    const deltaSegments: string[] = [];
    let interimTranscript = '';

    for (let i = startIndex; i < total; i += 1) {
      const result = event.results[i];
      const transcript = result?.[0]?.transcript ?? '';
      if (result?.isFinal) {
        const finalDelta = this.consumeFinalSegment(state, i, transcript);
        if (finalDelta) {
          deltaSegments.push(finalDelta);
        }
      } else {
        interimTranscript = `${interimTranscript} ${transcript}`
          .replace(/\s+/g, ' ')
          .trim();
      }
    }

    if (interimTranscript) {
      const interimDelta = this.consumeInterimSegment(state, interimTranscript);
      if (interimDelta) {
        deltaSegments.push(interimDelta);
      }
    }

    return deltaSegments.join(' ').trim();
  }

  private handleTransformEvent(
    state: DeltaAccumulatorState,
    event: SpeechRecognitionEventLike,
    controller: TransformStreamDefaultController<TranscriptDelta>,
  ): void {
    const stableDeltaText = this.extractStableDeltaText(state, event);

    if (stableDeltaText) {
      controller.enqueue(this.createDeltaChunk(stableDeltaText));
    }
  }

  private flushRemainingDelta(
    state: DeltaAccumulatorState,
    controller: TransformStreamDefaultController<TranscriptDelta>,
  ): void {
    const {
      emittedInterimWordCount,
      latestInterimWords,
    } = state;
    const remainingText =
      latestInterimWords.length > emittedInterimWordCount
        ? latestInterimWords.slice(emittedInterimWordCount).join(' ').trim()
        : '';

    state.emittedInterimWordCount = 0;
    state.previousInterimWords = [];
    state.latestInterimWords = [];

    if (remainingText) {
      controller.enqueue(this.createDeltaChunk(remainingText));
    }
  }

  private createDeltaTransformStream(): TransformStream<
    SpeechRecognitionEventLike,
    TranscriptDelta
  > {
    const state: DeltaAccumulatorState = {
      emittedInterimWordCount: 0,
      latestInterimWords: [],
      previousInterimWords: [],
      processedFinalIndex: 0,
    };

    return new TransformStream<SpeechRecognitionEventLike, TranscriptDelta>({
      transform: (event, controller) =>
        this.handleTransformEvent(state, event, controller),
      flush: (controller) => this.flushRemainingDelta(state, controller),
    });
  }

  private onSpeechRecognitionEnd(
    controller: ReadableStreamDefaultController<SpeechRecognitionEventLike>,
  ): void {
    try {
      controller.close();
    } catch {
      // Ignore already closed controller
    }
  }

  private onSpeechRecognitionError(error: string): void {
    if (error !== 'no-speech' && error !== 'aborted') {
      this.pulse(SignalType.ERROR, {
        error,
      });
    }
  }

  private onSpeechRecognitionResult(
    controller: ReadableStreamDefaultController<SpeechRecognitionEventLike>,
    event: SpeechRecognitionEventLike,
  ): void {
    try {
      controller.enqueue(event);
    } catch {
      // Ignore enqueue on closed stream
    }
  }

  private onSpeechRecognitionStreamStart(
    options: ActiveRecognitionOptions,
    controller: ReadableStreamDefaultController<SpeechRecognitionEventLike>,
  ): void {
    const {
      continuous,
      interimResults,
      lang,
    } = options;

    SpeechRecognitionRuntime.start({
      continuous,
      interimResults,
      lang,
      onEnd: () => this.onSpeechRecognitionEnd(controller),
      onError: (error) => this.onSpeechRecognitionError(error),
      onResult: (event) => this.onSpeechRecognitionResult(controller, event),
    });
  }

  private onSpeechRecognitionStreamCancel(): void {
    SpeechRecognitionRuntime.stop();
  }

  private createTranscriptStream(
    options: ActiveRecognitionOptions,
  ): ReadableStream<TranscriptDelta> {
    const speechRecognitionEventStream =
      new ReadableStream<SpeechRecognitionEventLike>({
        start: (controller) =>
          this.onSpeechRecognitionStreamStart(options, controller),
        cancel: () => this.onSpeechRecognitionStreamCancel(),
      });

    return speechRecognitionEventStream.pipeThrough(
      this.createDeltaTransformStream(),
    );
  }

  private handleStart(signal: Signal): void {
    const {
      value,
    } = signal;
    const {
      continuous: payloadContinuous,
      interimResults: payloadInterimResults,
      lang: payloadLang,
    } = this.extractPayload<StartPayload>(value) ?? {};
    const {
      continuous: bodyContinuous = DEFAULT_CONTINUOUS,
      interimResults: bodyInterimResults = DEFAULT_INTERIM_RESULTS,
      lang: bodyLang = DEFAULT_LANGUAGE,
    } = this.body ?? {};
    const lang = payloadLang ?? bodyLang;
    const continuous = payloadContinuous ?? bodyContinuous;
    const interimResults = payloadInterimResults ?? bodyInterimResults;

    const stream = this.createTranscriptStream({
      continuous,
      interimResults,
      lang,
    });

    this.pulse(SignalType.STARTED, {
      lang,
      listening: true,
      stream,
    });
  }

  private handleStop(signal: Signal): void {
    const {
      value,
    } = signal;
    const {
      abort = false,
    } = this.extractPayload<StopPayload>(value) ?? {};
    const {
      lang = DEFAULT_LANGUAGE,
    } = this.body ?? {};

    if (abort) {
      SpeechRecognitionRuntime.abort();
    } else {
      SpeechRecognitionRuntime.stop();
    }

    this.pulse(SignalType.STOPPED, {
      lang,
      listening: false,
    });
  }
}
