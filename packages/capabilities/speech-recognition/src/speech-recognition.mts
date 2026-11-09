import {
  Capability,
  onDispositionEqual,
  type Disposition,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import {
  __ID__,
  AIM,
  SignalType,
  DataType,
  DEFAULT_LANGUAGE,
  DEFAULT_CONTINUOUS,
  DEFAULT_INTERIM_RESULTS,
  DEFAULT_MAX_ALTERNATIVES,
} from './constants.mjs';
import {
  speechRecognitionStartPayloadSchema,
  speechRecognitionStopPayloadSchema,
  speechRecognitionAbortPayloadSchema,
  speechRecognitionRawChunkResultSchema,
  speechRecognitionStreamResultSchema,
  speechRecognitionStartedResultSchema,
  speechRecognitionStoppedResultSchema,
  speechRecognitionErrorResultSchema,
} from './schema.mjs';
import type {
  SpeechRecognitionBody,
  SpeechRecognitionStartPayload,
  TranscriptDelta,
} from './types.mjs';

export interface SpeechRecognitionResultLike {
  readonly isFinal: boolean;
  readonly length: number;
  [index: number]: { readonly transcript: string; readonly confidence?: number };
}

export interface SpeechRecognitionResultListLike {
  readonly length: number;
  [index: number]: SpeechRecognitionResultLike;
}

export interface SpeechRecognitionEventLike {
  readonly resultIndex: number;
  readonly results: SpeechRecognitionResultListLike;
}

/**
 * Capability SpeechRecognition (`@nhiko/capability-speech-recognition`).
 * Proporciona reconocimiento de voz continuo emitiendo dos salidas principales:
 * 1. Output chunk de texto crudo de cada evento de reconocimiento.
 * 2. Output stream (ReadableStream) que expide chunks de texto de deltas estables
 *    usando el algoritmo de Google (Local-Agreement prefix stabilization).
 */
export class SpeechRecognition extends Capability<SpeechRecognitionBody> {
  static readonly __ID__ = __ID__;
  static readonly AIM = AIM;

  static override disposition: Disposition<SpeechRecognitionBody> = {
    aim: {
      description: SpeechRecognition.AIM,
      body: {},
    },
    reactTo: [SignalType.START, SignalType.STOP, SignalType.ABORT],
    inputs: [
      {
        signal: SignalType.START,
        type: DataType.START_PAYLOAD,
        schema: speechRecognitionStartPayloadSchema,
        description: 'Iniciar captura de voz con Web Speech API',
        handler: SpeechRecognition.prototype.handleStart,
      },
      {
        signal: SignalType.STOP,
        type: DataType.STOP_PAYLOAD,
        schema: speechRecognitionStopPayloadSchema,
        description: 'Detener captura de voz limpiamente y cerrar stream',
        handler: SpeechRecognition.prototype.handleStop,
      },
      {
        signal: SignalType.ABORT,
        type: DataType.ABORT_PAYLOAD,
        schema: speechRecognitionAbortPayloadSchema,
        description: 'Abortar captura de voz inmediatamente',
        handler: SpeechRecognition.prototype.handleAbort,
      },
    ],
    outputs: [
      {
        signal: SignalType.CHUNK,
        type: DataType.RAW_CHUNK_RESULT,
        schema: speechRecognitionRawChunkResultSchema,
        description: 'Chunk de texto crudo de cada evento de reconocimiento',
      },
      {
        signal: SignalType.STREAM,
        type: DataType.STREAM_RESULT,
        schema: speechRecognitionStreamResultSchema,
        description:
          'ReadableStream de deltas de texto estable con el algoritmo de Google',
      },
      {
        signal: SignalType.STARTED,
        type: DataType.STARTED_RESULT,
        schema: speechRecognitionStartedResultSchema,
        description: 'Sesión de reconocimiento iniciada',
      },
      {
        signal: SignalType.STOPPED,
        type: DataType.STOPPED_RESULT,
        schema: speechRecognitionStoppedResultSchema,
        description: 'Sesión de reconocimiento finalizada',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR_RESULT,
        schema: speechRecognitionErrorResultSchema,
        description: 'Error del motor de reconocimiento Web Speech API',
      },
    ],
  };

  private streamController: ReadableStreamDefaultController<TranscriptDelta> | null =
    null;
  private recognizerInstance: any = null;
  private shouldKeepListening: boolean = false;
  private accumulatedStableText: string = '';
  private previousInterimWords: string[] = [];
  private committedInterimWords: string[] = [];
  private processedFinalIndex: number = 0;

  constructor(id: string = SpeechRecognition.__ID__) {
    super(id);
  }

  // --- Handlers de entrada (1 Handler = 1 Pulso / Mutación Atómica) ---

  private handleStart(signal: Signal): void {
    const payload = this.extractPayload<SpeechRecognitionStartPayload>(signal.value);

    const lang = payload?.lang ?? DEFAULT_LANGUAGE;
    // Siempre continuous true para evitar desconexiones y permitir escucha ininterrumpida
    const continuous = true;
    const interimResults = payload?.interimResults ?? DEFAULT_INTERIM_RESULTS;
    const maxAlternatives = payload?.maxAlternatives ?? DEFAULT_MAX_ALTERNATIVES;

    this.shouldKeepListening = true;
    const recognizer = this.initRecognizer(lang, continuous, interimResults, maxAlternatives);
    if (!recognizer) {
      this.shouldKeepListening = false;
      this.updateDisposition({
        status: 'error',
        lastError: 'SpeechRecognition API is not supported in this environment',
      });
      return;
    }

    this.resetAccumulator();
    const stream = this.createStableStream();

    try {
      recognizer.start();
      this.updateDisposition({
        status: 'listening',
        lang,
        continuous: true,
        interimResults,
      });

      // Emitir el stream de deltas estables
      this.pulse(SignalType.STREAM, {
        stream,
        lang,
      });
    } catch (err: any) {
      this.shouldKeepListening = false;
      this.closeStream();
      this.updateDisposition({
        status: 'error',
        lastError: err?.message || 'Error al iniciar SpeechRecognition',
      });
    }
  }

  private handleStop(_signal: Signal): void {
    this.shouldKeepListening = false;
    if (this.recognizerInstance) {
      try {
        this.recognizerInstance.stop();
      } catch {
        // Ignorar si ya estaba detenido
      }
    }

    this.flushPendingDeltas();
    this.closeStream();

    this.updateDisposition({
      status: 'stopped',
    });
  }

  private handleAbort(_signal: Signal): void {
    this.shouldKeepListening = false;
    if (this.recognizerInstance) {
      try {
        this.recognizerInstance.abort();
      } catch {
        // Ignorar si ya estaba abortado
      }
    }

    this.closeStream();
    this.resetAccumulator();

    this.updateDisposition({
      status: 'stopped',
    });
  }

  // --- Reacciones Encadenadas Desacopladas con Decoradores ---

  @onDispositionEqual('status', 'listening')
  private onRecognitionStarted(): void {
    this.pulse(SignalType.STARTED, {
      lang: this.body?.lang ?? DEFAULT_LANGUAGE,
      continuous: this.body?.continuous ?? DEFAULT_CONTINUOUS,
      interimResults: this.body?.interimResults ?? DEFAULT_INTERIM_RESULTS,
    });
  }

  @onDispositionEqual('status', 'stopped')
  private onRecognitionStopped(): void {
    this.pulse(SignalType.STOPPED, {
      reason: 'stopped',
    });
  }

  @onDispositionEqual('status', 'error')
  private onRecognitionError(): void {
    this.pulse(SignalType.ERROR, {
      error: this.body?.lastError ?? 'SpeechRecognition error',
      message: this.body?.lastError,
    });
  }

  // --- Métodos privados y ciclo de vida de Web Speech API ---

  private initRecognizer(
    lang: string,
    continuous: boolean,
    interimResults: boolean,
    maxAlternatives: number
  ): any {
    if (this.recognizerInstance) {
      try {
        this.recognizerInstance.abort();
      } catch {
        // Ignorar
      }
    }

    const SpeechRecognitionClass =
      (globalThis as any).SpeechRecognition ||
      (globalThis as any).webkitSpeechRecognition;

    if (!SpeechRecognitionClass) {
      return null;
    }

    const recognizer = new SpeechRecognitionClass();
    recognizer.lang = lang;
    // Siempre continuous true para evitar desconexiones
    recognizer.continuous = true;
    recognizer.interimResults = interimResults;
    recognizer.maxAlternatives = maxAlternatives;

    recognizer.onresult = (event: SpeechRecognitionEventLike) => {
      this.handleRecognitionResult(event);
    };

    recognizer.onerror = (event: any) => {
      const errorMsg = event?.error || 'speech-recognition-error';
      // Errores benignos de silencio o desconexión transitoria en Chromium
      if (
        this.shouldKeepListening &&
        (errorMsg === 'no-speech' ||
          errorMsg === 'aborted' ||
          errorMsg === 'network' ||
          errorMsg === 'audio-capture')
      ) {
        return;
      }
      console.warn('[SpeechRecognition] Error en captura de voz:', errorMsg);
      this.closeStream();
      this.shouldKeepListening = false;
      this.updateDisposition({
        status: 'error',
        lastError: String(errorMsg),
      });
    };

    recognizer.onend = () => {
      if (this.shouldKeepListening) {
        console.log(
          '[SpeechRecognition] Ciclo cerrado por el navegador (silencio/límite). Reiniciando sesión fresca...'
        );
        const pendingWords = this.extractUncommittedInterimWords();
        if (pendingWords.length > 0) {
          this.commitFinalWords(pendingWords);
        }
        setTimeout(() => {
          this.restartSession();
        }, 150);
        return;
      }

      this.flushPendingDeltas();
      this.closeStream();
      this.updateDisposition({ status: 'stopped' });
    };

    this.recognizerInstance = recognizer;
    return recognizer;
  }

  private restartSession(): void {
    if (!this.shouldKeepListening) return;

    if (this.recognizerInstance) {
      try {
        this.recognizerInstance.onend = null;
        this.recognizerInstance.onerror = null;
        this.recognizerInstance.onresult = null;
        this.recognizerInstance.abort();
      } catch {
        // Ignorar si ya terminó
      }
      this.recognizerInstance = null;
    }

    // Una nueva instancia de SpeechRecognition inicia su propio event.results desde el índice 0
    this.processedFinalIndex = 0;
    this.resetInterimTracking();

    const lang = this.body?.lang ?? DEFAULT_LANGUAGE;
    const interimResults = this.body?.interimResults ?? DEFAULT_INTERIM_RESULTS;
    const maxAlternatives = DEFAULT_MAX_ALTERNATIVES;

    const recognizer = this.initRecognizer(
      lang,
      true,
      interimResults,
      maxAlternatives
    );
    if (!recognizer) {
      console.warn(
        '[SpeechRecognition] No se pudo instanciar SpeechRecognition en reinicio continuo'
      );
      return;
    }

    try {
      recognizer.start();
      console.log(
        '[SpeechRecognition] Sesión de escucha continua reiniciada correctamente.'
      );
    } catch (err) {
      console.warn(
        '[SpeechRecognition] Error al iniciar recognizer reiniciado, programando reintento...',
        err
      );
      if (this.shouldKeepListening) {
        setTimeout(() => this.restartSession(), 250);
      }
    }
  }

  private handleRecognitionResult(event: SpeechRecognitionEventLike): void {
    const results = event.results;
    if (!results || results.length === 0) return;

    this.processFinalizedSegments(results, event.resultIndex);
    this.processInterimSegment(results);
  }

  private processFinalizedSegments(
    results: SpeechRecognitionResultListLike,
    resultIndex: number
  ): void {
    const startIndex = Math.max(resultIndex ?? 0, this.processedFinalIndex);
    for (let i = startIndex; i < results.length; i++) {
      const result = results[i];
      if (result && result.isFinal && result[0]) {
        this.commitFinalizedSegment(result[0].transcript);
        this.processedFinalIndex = i + 1;
      }
    }
  }

  private commitFinalizedSegment(finalTranscript: string): void {
    const finalWords = this.tokenizeWords(finalTranscript);
    if (finalWords.length === 0) {
      this.resetInterimTracking();
      return;
    }

    const remainingWords = this.resolveRemainingFinalWords(
      finalWords,
      this.committedInterimWords
    );

    this.commitFinalWords(remainingWords);
  }

  private resolveRemainingFinalWords(
    finalWords: string[],
    committedWords: string[]
  ): string[] {
    if (committedWords.length === 0) {
      return finalWords;
    }

    // 1. Intentar coincidencia contigua completa
    const contiguousIndex = this.findCommittedWordsIndex(
      finalWords,
      committedWords
    );
    if (contiguousIndex !== -1) {
      return finalWords.slice(contiguousIndex + committedWords.length);
    }

    // 2. Si Chromium insertó o saltó palabras intermedias no contiguas, anclarse en la última palabra ya emitida
    for (let c = committedWords.length - 1; c >= 0; c--) {
      const targetWord = committedWords[c];
      const matchIdx = this.findLastWordIndex(finalWords, targetWord);
      if (matchIdx !== -1 && matchIdx < finalWords.length - 1) {
        return finalWords.slice(matchIdx + 1);
      }
    }

    // 3. Si la última palabra emitida ya era la última palabra de finalWords, no queda nada por emitir
    const lastCommitted = committedWords[committedWords.length - 1];
    if (
      lastCommitted &&
      this.normalizeWord(finalWords[finalWords.length - 1]) ===
        this.normalizeWord(lastCommitted)
    ) {
      return [];
    }

    return [];
  }

  private findLastWordIndex(words: string[], target: string): number {
    const normTarget = this.normalizeWord(target);
    for (let i = words.length - 1; i >= 0; i--) {
      if (this.normalizeWord(words[i]) === normTarget) {
        return i;
      }
    }
    return -1;
  }

  private findCommittedWordsIndex(
    finalWords: string[],
    committedWords: string[]
  ): number {
    if (committedWords.length === 0) return 0;
    const k = committedWords.length;

    for (let i = 0; i <= finalWords.length - k; i++) {
      let allMatch = true;
      for (let j = 0; j < k; j++) {
        if (
          this.normalizeWord(finalWords[i + j]) !==
          this.normalizeWord(committedWords[j])
        ) {
          allMatch = false;
          break;
        }
      }
      if (allMatch) {
        return i;
      }
    }

    return -1;
  }

  private commitFinalWords(words: string[]): void {
    let delta = '';
    if (words.length > 0) {
      delta = this.formatDeltaChunk(
        this.accumulatedStableText,
        words,
        false
      );
      this.accumulatedStableText += delta;
    }

    this.resetInterimTracking();

    if (delta.trim().length > 0) {
      const deltaChunk: TranscriptDelta = {
        delta,
        accumulated: this.accumulatedStableText,
        isFinal: true,
        timestamp: Date.now(),
      };
      this.emitDelta(deltaChunk);
    }
  }

  private processInterimSegment(
    results: SpeechRecognitionResultListLike
  ): void {
    const activeIndex = results.length - 1;
    if (activeIndex >= this.processedFinalIndex) {
      const activeResult = results[activeIndex];
      if (activeResult && !activeResult.isFinal && activeResult[0]) {
        this.stabilizeInterimPrefix(activeResult[0].transcript);
      }
    }
  }

  private stabilizeInterimPrefix(interimTranscript: string): void {
    const currentWords = this.tokenizeWords(interimTranscript);
    if (currentWords.length === 0) return;

    const stableWords = this.computeStableWordPrefix(
      this.previousInterimWords,
      currentWords
    );
    this.previousInterimWords = currentWords;

    if (stableWords.length > this.committedInterimWords.length) {
      const newWords = stableWords.slice(this.committedInterimWords.length);
      const delta = this.formatDeltaChunk(
        this.accumulatedStableText,
        newWords,
        true
      );
      this.accumulatedStableText += delta;
      this.committedInterimWords.push(...newWords);

      if (delta.trim().length > 0) {
        const deltaChunk: TranscriptDelta = {
          delta,
          accumulated: this.accumulatedStableText,
          isFinal: false,
          timestamp: Date.now(),
        };
        this.emitDelta(deltaChunk);
      }
    }
  }

  private emitDelta(deltaChunk: TranscriptDelta): void {
    // 1. Enviar delta al ReadableStream
    if (this.streamController) {
      this.streamController.enqueue(deltaChunk);
    }

    // 2. Emitir pulso CHUNK conteniendo exclusivamente el nuevo delta
    this.pulse(SignalType.CHUNK, {
      delta: deltaChunk.delta,
      text: deltaChunk.delta,
      accumulated: deltaChunk.accumulated,
      isFinal: deltaChunk.isFinal,
      timestamp: deltaChunk.timestamp,
    });
  }

  // --- Algoritmo de Google para Cadenas de Texto Estable (Local-Agreement) ---

  private createStableStream(): ReadableStream<TranscriptDelta> {
    return new ReadableStream<TranscriptDelta>({
      start: (controller) => {
        this.streamController = controller;
      },
      cancel: () => {
        this.streamController = null;
        this.resetAccumulator();
      },
    });
  }

  private closeStream(): void {
    if (this.streamController) {
      try {
        this.streamController.close();
      } catch {
        // Ignorar si ya fue cerrado
      }
      this.streamController = null;
    }
  }

  private resetInterimTracking(): void {
    this.previousInterimWords = [];
    this.committedInterimWords = [];
  }

  private resetAccumulator(): void {
    this.accumulatedStableText = '';
    this.resetInterimTracking();
    this.processedFinalIndex = 0;
  }

  private normalizeWord(word: string | undefined): string {
    if (!word) return '';
    return word.toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
  }

  private tokenizeWords(text: string): string[] {
    if (!text) return [];
    return text.trim().split(/\s+/).filter((w) => w.length > 0);
  }

  private computeStableWordPrefix(
    prevWords: string[],
    currWords: string[]
  ): string[] {
    const maxSearch = Math.min(prevWords.length, currWords.length);
    let agreedCount = 0;

    while (
      agreedCount < maxSearch &&
      this.normalizeWord(prevWords[agreedCount]) ===
        this.normalizeWord(currWords[agreedCount])
    ) {
      agreedCount++;
    }

    const completedWordBoundary = Math.max(0, currWords.length - 1);
    const stableCount = Math.min(agreedCount, completedWordBoundary);

    return currWords.slice(0, stableCount);
  }

  private formatDeltaChunk(
    currentAccumulated: string,
    words: string[],
    trailingSpace: boolean = true
  ): string {
    if (words.length === 0) return '';
    const text = words.join(' ');
    const needsLeadingSpace =
      currentAccumulated.length > 0 && !currentAccumulated.endsWith(' ');
    const leading = needsLeadingSpace ? ' ' : '';
    const trailing = trailingSpace ? ' ' : '';
    return `${leading}${text}${trailing}`;
  }

  private extractUncommittedInterimWords(): string[] {
    return this.previousInterimWords.slice(this.committedInterimWords.length);
  }

  private flushPendingDeltas(): void {
    const pendingWords = this.extractUncommittedInterimWords();
    this.commitFinalWords(pendingWords);
    this.resetAccumulator();
  }
}

export { SignalType, DataType } from './constants.mjs';
export default SpeechRecognition;
