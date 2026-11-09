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
  private silenceTimer: any = null;
  private readonly SILENCE_DEBOUNCE_MS = 1400;
  private recognizerInstance: any = null;
  private shouldKeepListening: boolean = false;
  private accumulatedStableText: string = '';
  private previousInterimWords: string[] = [];
  private committedInterimWords: string[] = [];
  private processedFinalIndex: number = 0;
  private lastFinalizedTranscript: string = '';
  private lastEmittedPreview: string = '';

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
    console.log(
      '[SpeechRecognition] 🎯 Segmento final recibido de Chromium:',
      finalTranscript
    );
    const normalized = finalTranscript.trim().toLowerCase();
    if (this.lastFinalizedTranscript && this.lastFinalizedTranscript === normalized) {
      console.log('[SpeechRecognition] ⏭️ Ignorando segmento final duplicado ya emitido por silencio:', finalTranscript);
      this.resetInterimTracking();
      return;
    }
    this.lastFinalizedTranscript = normalized;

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

    // 2. Si Chromium insertó o saltó palabras intermedias no contiguas, anclarse en la palabra coincidente más reciente
    for (let c = committedWords.length - 1; c >= 0; c--) {
      const targetWord = committedWords[c];
      const matchIdx = this.findLastWordIndex(finalWords, targetWord);
      if (matchIdx !== -1) {
        if (matchIdx >= finalWords.length - 1) {
          return [];
        }
        return finalWords.slice(matchIdx + 1);
      }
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

    const finalAccumulated = this.accumulatedStableText;
    if (finalAccumulated.trim().length > 0 || delta.trim().length > 0) {
      const deltaChunk: TranscriptDelta = {
        delta,
        accumulated: finalAccumulated,
        preview: '',
        isFinal: true,
        timestamp: Date.now(),
      };
      this.emitDelta(deltaChunk);
      this.accumulatedStableText = '';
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

  private extractUncommittedPreview(currentWords: string[]): string {
    if (this.committedInterimWords.length === 0) {
      return currentWords.join(' ');
    }
    const lastCommitted =
      this.committedInterimWords[this.committedInterimWords.length - 1];
    if (!lastCommitted) return currentWords.join(' ');
    const anchorIdx = this.findLastWordIndex(currentWords, lastCommitted);
    if (anchorIdx !== -1 && anchorIdx < currentWords.length - 1) {
      return currentWords.slice(anchorIdx + 1).join(' ');
    }
    return '';
  }

  private stabilizeInterimPrefix(interimTranscript: string): void {
    const currentWords = this.tokenizeWords(interimTranscript);
    if (currentWords.length === 0) return;

    const newWords = this.computeNewlyStabilizedWords(
      this.previousInterimWords,
      currentWords
    );
    this.previousInterimWords = currentWords;

    if (newWords.length > 0) {
      this.scheduleSilenceTimer();
      const delta = this.formatDeltaChunk(
        this.accumulatedStableText,
        newWords,
        true
      );
      this.accumulatedStableText += delta;
      this.committedInterimWords.push(...newWords);

      const preview = this.extractUncommittedPreview(currentWords);
      this.lastEmittedPreview = preview;

      if (delta.trim().length > 0 || preview.length > 0) {
        const deltaChunk: TranscriptDelta = {
          delta,
          accumulated: this.accumulatedStableText,
          preview,
          isFinal: false,
          timestamp: Date.now(),
        };
        this.emitDelta(deltaChunk);
      }
    } else {
      // Proyección en vivo de palabras provisionales (Zero-Latency Visual Preview)
      const preview = this.extractUncommittedPreview(currentWords);
      if (preview.length > 0 && preview !== this.lastEmittedPreview) {
        this.scheduleSilenceTimer();
        this.lastEmittedPreview = preview;
        const previewChunk: TranscriptDelta = {
          delta: '',
          accumulated: this.accumulatedStableText,
          preview,
          isFinal: false,
          timestamp: Date.now(),
        };
        this.emitDelta(previewChunk);
      }
    }
  }

  private emitDelta(deltaChunk: TranscriptDelta): void {
    // 1. Enviar delta al ReadableStream
    if (this.streamController) {
      this.streamController.enqueue(deltaChunk);
    }

    // 2. Emitir pulso CHUNK conteniendo el delta y preview
    this.pulse(SignalType.CHUNK, {
      delta: deltaChunk.delta,
      text: deltaChunk.delta,
      accumulated: deltaChunk.accumulated,
      preview: deltaChunk.preview,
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
    if (this.silenceTimer) {
      clearTimeout(this.silenceTimer);
      this.silenceTimer = null;
    }
    this.previousInterimWords = [];
    this.committedInterimWords = [];
  }

  private scheduleSilenceTimer(): void {
    if (this.silenceTimer) {
      clearTimeout(this.silenceTimer);
    }
    this.silenceTimer = setTimeout(() => {
      this.flushSilenceTurn();
    }, this.SILENCE_DEBOUNCE_MS);
  }

  private flushSilenceTurn(): void {
    if (!this.shouldKeepListening) return;
    const pendingWords = this.extractUncommittedInterimWords();
    const hasText = this.accumulatedStableText.trim().length > 0 || pendingWords.length > 0;
    if (hasText) {
      console.log('[SpeechRecognition] ⚡ Silencio activo detectado (1400ms). Sellando turno anticipado sin esperar a Chromium...');
      const fullTurnText = (this.accumulatedStableText + ' ' + pendingWords.join(' ')).trim().toLowerCase();
      this.lastFinalizedTranscript = fullTurnText;
      this.commitFinalWords(pendingWords);
      this.resetInterimTracking();
    }
  }

  private resetAccumulator(): void {
    this.accumulatedStableText = '';
    this.resetInterimTracking();
    this.processedFinalIndex = 0;
  }

  private normalizeWord(word: string | undefined): string {
    if (!word) return '';
    return word
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/^chr/g, 'cr')
      .replace(/^ch/g, 'c')
      .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
  }

  private tokenizeWords(text: string): string[] {
    if (!text) return [];
    return text.trim().split(/\s+/).filter((w) => w.length > 0);
  }

  private computeNewlyStabilizedWords(
    prevWords: string[],
    currWords: string[]
  ): string[] {
    if (currWords.length === 0) return [];

    // 1. Si ya se han consolidado palabras, anclarse a partir de la última palabra consolidada en currWords
    if (this.committedInterimWords.length > 0) {
      let anchorIdx = -1;
      let prevAnchorIdx = -1;

      for (let c = this.committedInterimWords.length - 1; c >= 0; c--) {
        const target = this.committedInterimWords[c];
        const matchCurr = this.findLastWordIndex(currWords, target);
        const matchPrev = this.findLastWordIndex(prevWords, target);
        if (matchCurr !== -1 && matchPrev !== -1) {
          anchorIdx = matchCurr;
          prevAnchorIdx = matchPrev;
          break;
        }
      }

      if (anchorIdx !== -1 && prevAnchorIdx !== -1) {
        const currCandidates = currWords.slice(anchorIdx + 1);
        const prevCandidates = prevWords.slice(prevAnchorIdx + 1);
        const maxSearch = Math.min(currCandidates.length, prevCandidates.length);
        let agreed = 0;

        while (
          agreed < maxSearch &&
          this.normalizeWord(currCandidates[agreed]) ===
            this.normalizeWord(prevCandidates[agreed])
        ) {
          agreed++;
        }

        if (agreed > 0) {
          return currCandidates.slice(0, agreed);
        }
        return [];
      }
    }

    // 2. Fallback: acuerdo directo desde el inicio
    const maxSearch = Math.min(prevWords.length, currWords.length);
    let agreedCount = 0;

    while (
      agreedCount < maxSearch &&
      this.normalizeWord(prevWords[agreedCount]) ===
        this.normalizeWord(currWords[agreedCount])
    ) {
      agreedCount++;
    }

    if (agreedCount > this.committedInterimWords.length) {
      return currWords.slice(this.committedInterimWords.length, agreedCount);
    }

    return [];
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
