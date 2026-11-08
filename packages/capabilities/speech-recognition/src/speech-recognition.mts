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
  private accumulatedStableText: string = '';
  private previousInterimWords: string[] = [];
  private committedInterimWordCount: number = 0;

  constructor(id: string = SpeechRecognition.__ID__) {
    super(id);
  }

  // --- Handlers de entrada (1 Handler = 1 Pulso / Mutación Atómica) ---

  private handleStart(signal: Signal): void {
    const payload = this.extractPayload<SpeechRecognitionStartPayload>(signal.value);

    const lang = payload?.lang ?? DEFAULT_LANGUAGE;
    const continuous = payload?.continuous ?? DEFAULT_CONTINUOUS;
    const interimResults = payload?.interimResults ?? DEFAULT_INTERIM_RESULTS;
    const maxAlternatives = payload?.maxAlternatives ?? DEFAULT_MAX_ALTERNATIVES;

    const recognizer = this.initRecognizer(lang, continuous, interimResults, maxAlternatives);
    if (!recognizer) {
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
        continuous,
        interimResults,
      });

      // Emitir el stream de deltas estables
      this.pulse(SignalType.STREAM, {
        stream,
        lang,
      });
    } catch (err: any) {
      this.closeStream();
      this.updateDisposition({
        status: 'error',
        lastError: err?.message || 'Error al iniciar SpeechRecognition',
      });
    }
  }

  private handleStop(_signal: Signal): void {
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
    recognizer.continuous = continuous;
    recognizer.interimResults = interimResults;
    recognizer.maxAlternatives = maxAlternatives;

    recognizer.onresult = (event: SpeechRecognitionEventLike) => {
      this.handleRecognitionResult(event);
    };

    recognizer.onerror = (event: any) => {
      const errorMsg = event?.error || 'speech-recognition-error';
      if (errorMsg === 'no-speech' && this.body?.continuous) {
        return;
      }
      this.closeStream();
      this.updateDisposition({
        status: 'error',
        lastError: String(errorMsg),
      });
    };

    recognizer.onend = () => {
      if (this.body?.status === 'listening' && !this.body?.continuous) {
        this.flushPendingDeltas();
        this.closeStream();
        this.updateDisposition({ status: 'stopped' });
      }
    };

    this.recognizerInstance = recognizer;
    return recognizer;
  }

  private handleRecognitionResult(event: SpeechRecognitionEventLike): void {
    let rawText = '';
    let isFinal = false;
    let confidence: number | undefined;

    for (let i = event.resultIndex; i < event.results.length; i++) {
      const res = event.results[i];
      if (!res || !res[0]) continue;
      rawText += res[0].transcript;
      isFinal = res.isFinal;
      confidence = res[0].confidence;
    }

    // 1. Output de chunk de texto crudo de cada evento de reconocimiento
    this.pulse(SignalType.CHUNK, {
      text: rawText,
      raw: rawText,
      isFinal,
      resultIndex: event.resultIndex,
      confidence,
      timestamp: Date.now(),
    });

    // 2. Aplicar algoritmo de Google para alimentar el ReadableStream de deltas estables
    if (isFinal) {
      this.processFinalSnapshot(rawText);
    } else {
      this.processInterimSnapshot(rawText);
    }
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

  private resetAccumulator(): void {
    this.accumulatedStableText = '';
    this.previousInterimWords = [];
    this.committedInterimWordCount = 0;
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

  private processInterimSnapshot(interimText: string): void {
    const currWords = this.tokenizeWords(interimText);
    if (currWords.length === 0) return;

    const stableWords = this.computeStableWordPrefix(
      this.previousInterimWords,
      currWords
    );
    this.previousInterimWords = currWords;

    if (stableWords.length > this.committedInterimWordCount) {
      const newWords = stableWords.slice(this.committedInterimWordCount);
      const delta = this.formatDeltaChunk(
        this.accumulatedStableText,
        newWords,
        true
      );
      this.accumulatedStableText += delta;
      this.committedInterimWordCount = stableWords.length;

      const deltaChunk: TranscriptDelta = {
        delta,
        accumulated: this.accumulatedStableText,
        isFinal: false,
        timestamp: Date.now(),
      };

      if (this.streamController) {
        this.streamController.enqueue(deltaChunk);
      }
    }
  }

  private processFinalSnapshot(finalText: string): void {
    const finalWords = this.tokenizeWords(finalText);
    const remainingWords = finalWords.slice(this.committedInterimWordCount);

    let delta = '';
    if (remainingWords.length > 0) {
      delta = this.formatDeltaChunk(
        this.accumulatedStableText,
        remainingWords,
        false
      );
      this.accumulatedStableText += delta;
    }

    this.previousInterimWords = [];
    this.committedInterimWordCount = 0;

    if (delta.length > 0 && this.streamController) {
      const deltaChunk: TranscriptDelta = {
        delta,
        accumulated: this.accumulatedStableText,
        isFinal: true,
        timestamp: Date.now(),
      };
      this.streamController.enqueue(deltaChunk);
    }
  }

  private flushPendingDeltas(): void {
    const remainingWords = this.previousInterimWords.slice(
      this.committedInterimWordCount
    );

    if (remainingWords.length > 0) {
      const delta = this.formatDeltaChunk(
        this.accumulatedStableText,
        remainingWords,
        false
      );
      this.accumulatedStableText += delta;

      this.previousInterimWords = [];
      this.committedInterimWordCount = 0;

      if (this.streamController) {
        const deltaChunk: TranscriptDelta = {
          delta,
          accumulated: this.accumulatedStableText,
          isFinal: true,
          timestamp: Date.now(),
        };
        this.streamController.enqueue(deltaChunk);
      }
    }

    this.resetAccumulator();
  }
}

export { SignalType, DataType } from './constants.mjs';
export default SpeechRecognition;
