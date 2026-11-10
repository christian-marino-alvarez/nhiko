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
  speechRecognitionFeedSpokenPayloadSchema,
  speechRecognitionFeedStreamPayloadSchema,
  speechRecognitionRawChunkResultSchema,
  speechRecognitionStreamResultSchema,
  speechRecognitionStartedResultSchema,
  speechRecognitionStoppedResultSchema,
  speechRecognitionErrorResultSchema,
} from './schema.mjs';
import type {
  SpeechRecognitionBody,
  SpeechRecognitionStartPayload,
  SpeechRecognitionFeedSpokenPayload,
  SpeechRecognitionFeedStreamPayload,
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
    reactTo: [
      SignalType.START,
      SignalType.STOP,
      SignalType.ABORT,
      SignalType.FEED_SPOKEN,
      SignalType.FEED_STREAM,
    ],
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
      {
        signal: SignalType.FEED_STREAM,
        type: DataType.FEED_STREAM_PAYLOAD,
        schema: speechRecognitionFeedStreamPayloadSchema,
        description:
          'Recibir ReadableStream del asistente para filtrado continuo de autoescucha en tiempo real',
        handler: (SpeechRecognition.prototype as any).handleFeedStream,
      },
      {
        signal: SignalType.FEED_SPOKEN,
        type: DataType.FEED_SPOKEN_PAYLOAD,
        schema: speechRecognitionFeedSpokenPayloadSchema,
        description:
          'Alimentar frases habladas por el asistente para filtrado de autoescucha en stream',
        handler: (SpeechRecognition.prototype as any).handleFeedSpoken,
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
  private readonly SILENCE_DEBOUNCE_DEFAULT_MS = 1300;
  private readonly SILENCE_DEBOUNCE_SUSPENDED_MS = 2800;
  private recognizerInstance: any = null;
  private shouldKeepListening: boolean = false;
  private accumulatedStableText: string = '';
  private previousInterimWords: string[] = [];
  private committedInterimWords: string[] = [];
  private processedFinalIndex: number = 0;
  private lastFinalizedTranscript: string = '';
  private lastEmittedPreview: string = '';

  // --- Estado y Cancelación de Autoescucha / Eco del Asistente ---
  private lastSpeechEndTime: number = 0;
  private isAssistantSpeaking: boolean = false;
  private readonly SPEECH_COOLDOWN_MS = 2200;
  private readonly ECHO_WINDOW_MS = 6000;
  private recentSpokenTexts: string[] = [];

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

  private handleFeedStream(signal: Signal): void {
    const payload = this.extractPayload<SpeechRecognitionFeedStreamPayload>(signal.value);
    const stream = payload?.stream;
    if (!stream) return;

    this.isAssistantSpeaking = true;

    void (async () => {
      let accumulated = '';
      try {
        const reader = stream.getReader();
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          const chunk = String(value ?? '');
          accumulated += chunk;
          this.recordSpokenPhrase(accumulated);
        }
      } catch (err) {
        console.warn('[SpeechRecognition] Error consumiendo feed-stream del modelo:', err);
      } finally {
        this.isAssistantSpeaking = false;
        this.lastSpeechEndTime = Date.now();
      }
    })();
  }

  private handleFeedSpoken(signal: Signal): void {
    const payload = this.extractPayload<SpeechRecognitionFeedSpokenPayload>(signal.value);
    if (!payload) return;

    if (payload.text) {
      this.recordSpokenPhrase(payload.text);
    }
    if (payload.isSpeaking !== undefined) {
      this.isAssistantSpeaking = payload.isSpeaking;
      if (!payload.isSpeaking) {
        this.lastSpeechEndTime = Date.now();
      }
    }
    if (payload.durationMs && payload.durationMs > 0) {
      this.lastSpeechEndTime = Date.now() + payload.durationMs;
    }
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
          this.commitFinalWords(pendingWords, false);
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
      '[SpeechRecognition] 🎯 Segmento acústico final recibido de Chromium:',
      finalTranscript
    );
    const normalized = finalTranscript.trim().toLowerCase();
    if (this.lastFinalizedTranscript && this.lastFinalizedTranscript === normalized) {
      console.log('[SpeechRecognition] ⏭️ Ignorando segmento final duplicado ya emitido por silencio:', finalTranscript);
      this.resetInterimTracking(false);
      return;
    }

    const finalWords = this.tokenizeWords(finalTranscript);
    if (finalWords.length === 0) {
      this.resetInterimTracking(false);
      return;
    }

    const remainingWords = this.resolveRemainingFinalWords(
      finalWords,
      this.committedInterimWords
    );

    // Consolidar palabras de este bloque acústico como deltas estables (isTurnFinal: false)
    // El turno conversacional completo se sellará únicamente cuando transcurra el silencio
    this.commitFinalWords(remainingWords, false);
    this.scheduleSilenceTimer();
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
    for (let i = words.length - 1; i >= 0; i--) {
      if (this.wordsMatchOrStem(words[i], target)) {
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

  private commitFinalWords(words: string[], isTurnFinal: boolean = true): void {
    let delta = '';
    if (words.length > 0) {
      delta = this.formatDeltaChunk(
        this.accumulatedStableText,
        words,
        false
      );
      this.accumulatedStableText += delta;
    }

    this.resetInterimTracking(isTurnFinal);

    const finalAccumulated = this.accumulatedStableText;
    if (finalAccumulated.trim().length > 0 || delta.trim().length > 0) {
      const deltaChunk: TranscriptDelta = {
        delta,
        accumulated: finalAccumulated,
        preview: '',
        isFinal: isTurnFinal,
        timestamp: Date.now(),
      };
      this.emitDelta(deltaChunk);
      if (isTurnFinal) {
        this.accumulatedStableText = '';
      }
    }
  }

  private processInterimSegment(
    results: SpeechRecognitionResultListLike
  ): void {
    let combinedInterim = '';
    for (let i = this.processedFinalIndex; i < results.length; i++) {
      const result = results[i];
      if (result && !result.isFinal && result[0]) {
        combinedInterim += (combinedInterim ? ' ' : '') + result[0].transcript;
      }
    }

    if (combinedInterim.trim().length > 0) {
      this.stabilizeInterimPrefix(combinedInterim);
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
    // Enviar delta exclusivamente al ReadableStream
    if (this.streamController) {
      this.streamController.enqueue(deltaChunk);
    }
  }

  // --- Algoritmo de Google para Cadenas de Texto Estable (Local-Agreement) ---

  private createStableStream(): ReadableStream<TranscriptDelta> {
    const rawStream = new ReadableStream<TranscriptDelta>({
      start: (controller) => {
        this.streamController = controller;
      },
      cancel: () => {
        this.streamController = null;
        this.resetAccumulator();
      },
    });

    return rawStream.pipeThrough(this.createEchoFilterTransformStream());
  }

  private createEchoFilterTransformStream(): TransformStream<
    TranscriptDelta,
    TranscriptDelta
  > {
    return new TransformStream<TranscriptDelta, TranscriptDelta>({
      transform: (chunk, controller) => {
        // Evaluar eco exclusivamente en el nuevo texto incremental aportado (delta) o en preview.
        // Nunca descartar por chunk.accumulated porque el historial conversacional acumulado
        // no debe invalidar nuevos aportes del usuario que no son eco.
        if (chunk.delta && this.isEchoOfAssistant(chunk.delta)) {
          console.log(
            '[SpeechRecognition] 🛑 Filtro anti-eco en stream descartó delta por eco del asistente:',
            chunk.delta
          );
          return;
        }

        if (chunk.preview && this.isEchoOfAssistant(chunk.preview)) {
          if (!chunk.delta) {
            return;
          }
          controller.enqueue({
            ...chunk,
            preview: '',
          });
          return;
        }

        controller.enqueue(chunk);
      },
    });
  }

  private recordSpokenPhrase(text: string): void {
    const normalized = this.normalizeForEchoCheck(text);
    if (!normalized) return;

    const existingIndex = this.recentSpokenTexts.findIndex(
      (existing) => existing.includes(normalized) || normalized.includes(existing)
    );
    if (existingIndex !== -1) {
      if (normalized.length > this.recentSpokenTexts[existingIndex].length) {
        this.recentSpokenTexts[existingIndex] = normalized;
      }
    } else {
      this.recentSpokenTexts.push(normalized);
      if (this.recentSpokenTexts.length > 6) {
        this.recentSpokenTexts.shift();
      }
    }
  }

  private normalizeForEchoCheck(text: string): string {
    return text
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9\s]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  private isEchoOfAssistant(text: string): boolean {
    if (
      Date.now() - this.lastSpeechEndTime > this.ECHO_WINDOW_MS &&
      !this.isAssistantSpeaking
    ) {
      return false;
    }

    const candidate = this.normalizeForEchoCheck(text);
    if (!candidate || candidate.length === 0) return false;

    // Ruido irrelevante de 1 letra
    if (candidate.length < 2) return true;

    const candidateWords = candidate.split(' ').filter(Boolean);

    for (const spoken of this.recentSpokenTexts) {
      // 1. Coincidencia directa de subcadena
      if (spoken.includes(candidate)) {
        return true;
      }
      // 2. Si el candidato tiene 1 a 3 palabras y todas están presentes en lo que el asistente habló recientemente
      if (
        candidateWords.length <= 3 &&
        candidateWords.every((word) => spoken.includes(word))
      ) {
        return true;
      }
      // 3. Solapamiento porcentual (>= 75%) para frases de 4 o más palabras
      if (candidateWords.length >= 4) {
        const matchCount = candidateWords.filter((word) =>
          spoken.includes(word)
        ).length;
        if (matchCount / candidateWords.length >= 0.75) {
          return true;
        }
      }
    }
    return false;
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

  private resetInterimTracking(clearSilenceTimer: boolean = true): void {
    if (clearSilenceTimer && this.silenceTimer) {
      clearTimeout(this.silenceTimer);
      this.silenceTimer = null;
    }
    this.previousInterimWords = [];
    this.committedInterimWords = [];
  }

  private resolveAdaptiveSilenceDebounce(currentText: string): number {
    const tokens = this.tokenizeWords(currentText);
    if (tokens.length === 0) {
      return this.SILENCE_DEBOUNCE_DEFAULT_MS;
    }

    const lastToken = this.normalizeWord(tokens[tokens.length - 1]);

    // Palabras o conectores que indican pensamiento suspendido o frase incompleta
    const CONTINUATION_WORDS = new Set([
      'que', 'y', 'o', 'pero', 'porque', 'por', 'para', 'de', 'en', 'a',
      'con', 'sin', 'sobre', 'tras', 'hacia', 'desde', 'hasta', 'como',
      'si', 'cuando', 'donde', 'quien', 'cual', 'cuyo',
      'me', 'te', 'se', 'nos', 'os', 'le', 'les', 'lo', 'la', 'los', 'las',
      'mi', 'tu', 'su', 'mis', 'tus', 'sus',
      'un', 'una', 'unos', 'unas', 'el', 'la', 'los', 'las',
      'este', 'esta', 'estos', 'estas', 'ese', 'esa', 'esos', 'esas',
      'gustaria', 'quiero', 'quisiera', 'necesito', 'puedo', 'podrias',
      'ayuda', 'ayudar', 'ayudes', 'buscar', 'hacer', 'decir', 'ver'
    ]);

    if (CONTINUATION_WORDS.has(lastToken)) {
      return this.SILENCE_DEBOUNCE_SUSPENDED_MS;
    }

    return this.SILENCE_DEBOUNCE_DEFAULT_MS;
  }

  private scheduleSilenceTimer(): void {
    if (this.silenceTimer) {
      clearTimeout(this.silenceTimer);
    }

    const pendingWords = this.extractUncommittedInterimWords();
    const candidateText = (this.accumulatedStableText + ' ' + pendingWords.join(' ')).trim();
    const debounceMs = this.resolveAdaptiveSilenceDebounce(candidateText);

    this.silenceTimer = setTimeout(() => {
      this.flushSilenceTurn();
    }, debounceMs);
  }

  private flushSilenceTurn(): void {
    if (!this.shouldKeepListening) return;
    const pendingWords = this.extractUncommittedInterimWords();
    const hasText = this.accumulatedStableText.trim().length > 0 || pendingWords.length > 0;
    if (hasText) {
      const fullTurnText = (this.accumulatedStableText + ' ' + pendingWords.join(' ')).trim().toLowerCase();
      console.log(`[SpeechRecognition] ⚡ Silencio conversacional detectado. Sellando turno conversacional completo (${fullTurnText.length} caracteres)...`);
      this.lastFinalizedTranscript = fullTurnText;
      this.commitFinalWords(pendingWords, true);
    }
  }

  private resetAccumulator(): void {
    this.accumulatedStableText = '';
    this.resetInterimTracking(true);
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

  /**
   * Determina si dos tokens coinciden exactamente o comparten la misma raíz/prefijo (morfología verbal o derivativa).
   * Ej: 'ayuda' y 'ayudaras' comparten 'ayuda', evitando que una mutación de tiempo verbal rompa el anclaje.
   */
  private wordsMatchOrStem(wordA: string | undefined, wordB: string | undefined): boolean {
    const a = this.normalizeWord(wordA);
    const b = this.normalizeWord(wordB);
    if (!a || !b) return false;
    if (a === b) return true;
    const minLen = Math.min(a.length, b.length);
    // Para palabras de al menos 4 caracteres, admitir que una sea prefijo de la otra (raíz común)
    if (minLen >= 4 && (a.startsWith(b) || b.startsWith(a))) {
      return true;
    }
    return false;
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
          this.wordsMatchOrStem(currCandidates[agreed], prevCandidates[agreed])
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
      this.wordsMatchOrStem(prevWords[agreedCount], currWords[agreedCount])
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
    this.commitFinalWords(pendingWords, true);
    this.resetAccumulator();
  }
}

export { SignalType, DataType } from './constants.mjs';
export default SpeechRecognition;
