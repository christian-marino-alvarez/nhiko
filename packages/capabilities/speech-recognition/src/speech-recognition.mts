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

// --- Pipeline de reconocimiento: eventos → segmentos → cancelación de eco → turnos (deltas) ---

interface RecognitionResultSnapshot {
  readonly transcript: string;
  readonly isFinal: boolean;
}

type PipelineControlEvent = { readonly kind: 'reset' } | { readonly kind: 'discard' };

type RecognitionEvent =
  | {
      readonly kind: 'result';
      readonly results: RecognitionResultSnapshot[];
      readonly timestamp: number;
    }
  | PipelineControlEvent;

type SegmentEvent =
  | {
      readonly kind: 'segment';
      readonly final: string;
      readonly interim: string;
      readonly hasFinal: boolean;
      readonly timestamp: number;
    }
  | PipelineControlEvent;

type CleanSegmentEvent =
  | {
      readonly kind: 'clean';
      readonly final: string;
      readonly interim: string;
      readonly hasFinal: boolean;
      readonly bargeIn: boolean;
      readonly timestamp: number;
    }
  | PipelineControlEvent;

const normalizeWord = (text: string): string =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

const splitWords = (text: string): string[] => text.trim().split(/\s+/).filter(Boolean);

/**
 * Etapa 1 — Algoritmo canónico de Google: un único recorrido de `event.results`
 * desde el último índice final procesado, separando el segmento final nuevo de la
 * hipótesis provisional en curso. `reset` (nueva sesión de Chromium) reinicia los índices.
 */
class SegmentTransformer implements Transformer<RecognitionEvent, SegmentEvent> {
  private processedFinalIndex = 0;

  transform(event: RecognitionEvent, controller: TransformStreamDefaultController<SegmentEvent>): void {
    if (event.kind === 'result') {
      controller.enqueue(this.splitSegments(event.results, event.timestamp));
    } else {
      if (event.kind === 'reset') {
        this.processedFinalIndex = 0;
      }
      controller.enqueue(event);
    }
  }

  private splitSegments(results: RecognitionResultSnapshot[], timestamp: number): SegmentEvent {
    let final = '';
    let interim = '';
    for (let i = this.processedFinalIndex; i < results.length; i++) {
      const result = results[i];
      if (result.isFinal) {
        final += result.transcript;
        this.processedFinalIndex = i + 1;
      } else {
        interim += result.transcript;
      }
    }
    return {
      kind: 'segment',
      final: final.trim(),
      interim: interim.trim(),
      hasFinal: final.trim().length > 0,
      timestamp,
    };
  }
}

/**
 * Etapa 2 — Cancelación de eco y detección de barge-in.
 * - Prefijo consumido (por posición): palabras de la hipótesis en vuelo ya contabilizadas
 *   (selladas en un turno por silencio o identificadas como eco en un barge-in).
 * - Vocabulario TTS: mientras el asistente habla (o en su cola acústica) se elimina toda
 *   palabra pronunciada por él. Lo que sobrevive es voz del usuario.
 * - Si sobrevive alguna palabra con el TTS activo → `bargeIn: true`.
 * Instancia persistente: su estado de TTS es alimentado por `feed-stream` / `feed-spoken`.
 */
class EchoCancelTransformer implements Transformer<SegmentEvent, CleanSegmentEvent> {
  private readonly SPEECH_COOLDOWN_MS = 600;
  private readonly MAX_SPOKEN_TEXTS = 6;
  private recentSpokenTexts: string[] = [];
  private isAssistantSpeaking = false;
  private lastSpeechEndTime = 0;
  // Tras un barge-in el TTS está parado: no se cancela vocabulario, sólo el prefijo de eco por posición
  private hasBargedIn = false;
  private consumedPrefixWords: string[] = [];
  private inFlightRawText = '';
  private lastFinalized = '';

  transform(event: SegmentEvent, controller: TransformStreamDefaultController<CleanSegmentEvent>): void {
    if (event.kind === 'segment') {
      controller.enqueue(this.cancelSegmentEcho(event));
    } else {
      this.resetHypothesis();
      controller.enqueue(event);
    }
  }

  beginAssistantSpeech(): void {
    this.isAssistantSpeaking = true;
    this.hasBargedIn = false;
    this.resetHypothesis();
  }

  setAssistantSpeaking(isSpeaking: boolean): void {
    this.isAssistantSpeaking = isSpeaking;
    if (!isSpeaking) {
      this.lastSpeechEndTime = Date.now();
    } else {
      this.resetHypothesis();
    }
  }

  extendSpeechEnd(durationMs: number): void {
    this.lastSpeechEndTime = Date.now() + durationMs;
  }

  recordSpokenPhrase(text: string): void {
    const normalized = normalizeWord(text);
    if (normalized) {
      const existingIndex = this.recentSpokenTexts.findIndex(
        (existing) => existing.includes(normalized) || normalized.includes(existing)
      );
      if (existingIndex !== -1) {
        if (normalized.length > this.recentSpokenTexts[existingIndex].length) {
          this.recentSpokenTexts[existingIndex] = normalized;
        }
      } else {
        this.recentSpokenTexts.push(normalized);
        if (this.recentSpokenTexts.length > this.MAX_SPOKEN_TEXTS) {
          this.recentSpokenTexts.shift();
        }
      }
    }
  }

  /** La hipótesis en vuelo fue sellada como turno: su final tardío de Chromium no es voz nueva. */
  consumeInFlightHypothesis(sealedText?: string): void {
    if (sealedText) {
      this.lastFinalized = sealedText.trim().toLowerCase();
    }
    this.consumedPrefixWords = [
      ...this.consumedPrefixWords,
      ...splitWords(this.inFlightRawText).map(normalizeWord),
    ];
    this.inFlightRawText = '';
  }

  resetHypothesis(): void {
    this.consumedPrefixWords = [];
    this.inFlightRawText = '';
  }

  private cancelSegmentEcho(segment: Extract<SegmentEvent, { kind: 'segment' }>): CleanSegmentEvent {
    // Si el asistente está hablando y NO es un barge-in verificado, suprimimos el texto antes de procesar prefijos
    // para evitar que el audio de los altavoces contamine inFlightRawText o consumedPrefixWords.
    const isSpeaking = this.isAssistantSpeaking;

    // El prefijo consumido pertenece a la hipótesis en vuelo: si acaba de finalizar, se aplica al final
    const final = segment.hasFinal ? this.stripConsumedPrefix(segment.final) : '';
    let interim = segment.hasFinal ? segment.interim : this.stripConsumedPrefix(segment.interim);
    if (segment.hasFinal) {
      this.consumedPrefixWords = [];
    }

    const cleanFinal = this.cancelEcho(final, false);
    const cleanInterim = this.cancelEcho(interim, true);
    if (this.isEchoActive() && interim.length > 0) {
      // Consolidar por posición las palabras iniciales de eco detectadas en la hipótesis en vuelo
      // para que no revivan cuando expire SPEECH_COOLDOWN_MS o llegue el isFinal tardío de Chromium
      const leadingEcho = this.extractEchoPrefixWords(interim);
      if (leadingEcho.length > 0) {
        this.consumedPrefixWords = [...this.consumedPrefixWords, ...leadingEcho];
        interim = splitWords(interim).slice(leadingEcho.length).join(' ');
      }
    }
    this.inFlightRawText = interim;
    const bargeIn = this.detectBargeIn(cleanFinal || cleanInterim, segment.hasFinal);

    // Si el asistente está hablando o en enfriamiento acústico y NO se ha detectado un barge-in legítimo
    // (comando explícito o frase >= 3 palabras distintas al TTS), cualquier texto acústico es residuo/fuga
    // de los altavoces hacia el micrófono y DEBE suprimirse por completo tanto en final como en interim
    // para evitar acumulación errónea en TurnAccumulatorTransformer o interrupción espuria de la locución.
    const effectiveFinal = (this.isAssistantSpeaking || (!bargeIn && this.isEchoActive())) && !bargeIn ? '' : cleanFinal;
    const effectiveInterim = (this.isAssistantSpeaking || (!bargeIn && this.isEchoActive())) && !bargeIn ? '' : cleanInterim;

    if ((this.isAssistantSpeaking || this.isEchoActive()) && !bargeIn && (cleanFinal || cleanInterim)) {
      console.log(
        `[SpeechRecognition] 🛡️ Supresión activa de eco de altavoces: final="${cleanFinal}", interim="${cleanInterim}"`
      );
    }

    return {
      kind: 'clean',
      final: effectiveFinal,
      interim: effectiveInterim,
      hasFinal: effectiveFinal.length > 0,
      bargeIn,
      timestamp: segment.timestamp,
    };
  }

  /**
   * Elimina por posición las palabras iniciales ya contabilizadas. Si la hipótesis
   * no comparte prefijo, es un resultado nuevo y el prefijo se descarta.
   */
  private stripConsumedPrefix(text: string): string {
    const words = splitWords(text);
    const prefix = this.consumedPrefixWords;
    let matched = 0;
    while (
      matched < prefix.length &&
      matched < words.length &&
      normalizeWord(words[matched]) === prefix[matched]
    ) {
      matched++;
    }
    if (prefix.length > 0 && matched === 0 && words.length > 0) {
      this.consumedPrefixWords = [];
    }
    return words.slice(matched).join(' ');
  }

  /**
   * @param isInterim La última palabra de una hipótesis provisional aún se está decodificando
   *   (Chromium emite "por" → "portu" → "portugalete"): si es prefijo de una palabra del TTS, es eco.
   */
  private cancelEcho(text: string, isInterim: boolean): string {
    let result = text;
    if (this.isEchoActive() && text.length > 0) {
      const ttsWords = this.getTtsWords();
      const words = splitWords(text);
      const residual = words.filter(
        (word, index) => !this.isEchoWord(word, ttsWords, isInterim && index === words.length - 1)
      );
      if (residual.length < words.length) {
        console.log(`[SpeechRecognition] 🔇 Eco cancelado: "${text}" → "${residual.join(' ')}"`);
      }
      result = residual.join(' ');
    }
    return result;
  }

  isSpeaking(): boolean {
    return this.isAssistantSpeaking;
  }

  private isEchoActive(): boolean {
    return (
      this.isAssistantSpeaking ||
      (!this.hasBargedIn && Date.now() - this.lastSpeechEndTime <= this.SPEECH_COOLDOWN_MS)
    );
  }

  private isEchoWord(word: string, ttsWords: Set<string>, isDecodingWord: boolean): boolean {
    const normalized = normalizeWord(word);
    const isPartialTtsWord =
      isDecodingWord && [...ttsWords].some((ttsWord) => ttsWord.startsWith(normalized));
    return normalized.length <= 1 || ttsWords.has(normalized) || isPartialTtsWord;
  }

  private static readonly INTENTIONAL_STOP_COMMANDS = new Set([
    'para',
    'parate',
    'espera',
    'esperate',
    'stop',
    'alto',
    'callate',
    'calla',
    'silencio',
    'basta',
    'corta',
  ]);

  private detectBargeIn(userText: string, isAcousticFinal: boolean): boolean {
    if (!this.isAssistantSpeaking || !userText || !userText.trim()) {
      return false;
    }

    // Si este texto ya fue confirmado y sellado previamente como turno del usuario,
    // el segmento final tardío que entrega Chromium NO es una interrupción nueva.
    const normalized = userText.trim().toLowerCase();
    if (this.lastFinalized && (this.lastFinalized === normalized || this.lastFinalized.includes(normalized))) {
      return false;
    }

    const ttsWords = this.getTtsWords();

    // Palabras del usuario filtrando aquellas que pertenezcan al vocabulario del asistente
    const words = splitWords(userText)
      .map(normalizeWord)
      .filter((w) => w.length > 1 && !ttsWords.has(w));

    if (words.length === 0) {
      return false;
    }

    // 1. Comando explícito e intencional de interrupción ("para", "espera", "stop", etc.)
    // Crucial: el comando NO debe coincidir con palabras que el asistente acaba de decir
    // (ej. si el asistente dijo "me quedo a la espera", "espera" es parte del habla del asistente y NO un barge-in)
    const hasExplicitStop = words.some((word) =>
      EchoCancelTransformer.INTENTIONAL_STOP_COMMANDS.has(word) && !ttsWords.has(word)
    );

    // 2. Frase sustancial del usuario (al menos 3 palabras completas genuinas del usuario que no son del TTS)
    const hasSubstantialPhrase = words.length >= 3;

    const isBargeIn = hasExplicitStop || hasSubstantialPhrase;

    if (isBargeIn) {
      console.log(
        `[SpeechRecognition] ⚡ Barge-in legítimo detectado (${hasExplicitStop ? 'comando' : 'frase >= 3 palabras'}): "${userText}"`
      );
      this.isAssistantSpeaking = false;
      this.hasBargedIn = true;
      this.lastSpeechEndTime = Date.now();
    } else {
      console.log(
        `[SpeechRecognition] 🛡️ Ignorando residuo acústico durante locución (< 3 palabras sin comando de parada o palabras del TTS): "${userText}"`
      );
    }

    return isBargeIn;
  }

  private extractEchoPrefixWords(rawText: string): string[] {
    const ttsWords = this.getTtsWords();
    const words = splitWords(rawText).map(normalizeWord);
    const firstUserIndex = words.findIndex((word) => word.length > 1 && !ttsWords.has(word));
    return firstUserIndex === -1 ? words : words.slice(0, firstUserIndex);
  }

  private getTtsWords(): Set<string> {
    return new Set(splitWords(this.recentSpokenTexts.join(' ')));
  }
}

interface TurnAccumulatorOptions {
  /** Permite sellar el turno (sólo mientras se mantiene la escucha). */
  readonly canSeal: () => boolean;
  /** Solicita análisis semántico del texto candidato (Worker ONNX). */
  readonly onAnalyze: (text: string, isAcousticFinal: boolean) => void;
  /** Notifica que la hipótesis en vuelo quedó sellada en un turno. */
  readonly onTurnSealed: (candidate: string) => void;
}

/**
 * Etapa 3 — Acumulador de turno: buffer de texto estable, preview en vivo y cierre de turno
 * por silencio (endpointing semántico). Emite `TranscriptDelta` hacia el Assistant.
 * El flag `bargeIn` de la etapa anterior viaja en el primer delta emitido para ese evento.
 */
class TurnAccumulatorTransformer implements Transformer<CleanSegmentEvent, TranscriptDelta> {
  private controller: TransformStreamDefaultController<TranscriptDelta> | null = null;
  private accumulated = '';
  private preview = '';
  private lastFinalized = '';
  private silenceTimer: ReturnType<typeof setTimeout> | null = null;
  private silenceTimerStartTime = 0;
  private pendingDebounceMs: number | null = null;
  private pendingBargeIn = false;
  private isDiscarded = false;
  // Palabras del preview promovidas al buffer cuando Chromium entregó un final vacío tras la limpieza;
  // se eliminan del inicio de la siguiente hipótesis para no duplicarlas
  private promotedWords: string[] = [];

  constructor(private readonly options: TurnAccumulatorOptions) {}

  start(controller: TransformStreamDefaultController<TranscriptDelta>): void {
    this.controller = controller;
  }

  transform(event: CleanSegmentEvent): void {
    if (event.kind === 'clean') {
      this.pendingBargeIn = event.bargeIn;
      if (event.hasFinal) {
        const finalText = this.stripPromotedWords(event.final);
        this.promotedWords = [];
        this.commitFinal(finalText);
      }
      this.updatePreview(this.stripPromotedWords(event.interim));
      this.flushPendingBargeIn();
    } else if (event.kind === 'discard') {
      this.discard();
    }
    // 'reset' (nueva sesión de Chromium): el turno en curso se conserva
  }

  flush(): void {
    this.clearSilenceTimer();
    const pending = this.composeCandidate();
    if (!this.isDiscarded && pending.length > 0) {
      this.emit({ delta: '', accumulated: pending, preview: '', isFinal: true, timestamp: Date.now() });
    }
    this.controller = null;
  }

  /** Recomendación de debounce del Worker semántico: reprograma el temporizador en curso. */
  applyDebounceRecommendation(debounceMs: number): void {
    this.pendingDebounceMs = debounceMs;
    if (this.silenceTimer && this.silenceTimerStartTime > 0) {
      const elapsed = Date.now() - this.silenceTimerStartTime;
      clearTimeout(this.silenceTimer);
      this.silenceTimer = setTimeout(() => this.sealTurn(), Math.max(50, debounceMs - elapsed));
    }
  }

  resetAccumulated(): void {
    this.clearSilenceTimer();
    this.accumulated = '';
    this.preview = '';
    this.promotedWords = [];
  }

  private commitFinal(finalText: string): void {
    const normalized = finalText.toLowerCase();
    if (finalText.length === 0 && this.preview.length > 0) {
      // Chromium re-decodificó el final y quedó cubierto por eco/prefijo consumido:
      // el preview ya limpio contiene voz del usuario y no debe perderse
      this.promotePreview();
    } else if (finalText.length === 0) {
      // Segmento final compuesto íntegramente por eco o ya sellado
      this.preview = '';
    } else if (this.lastFinalized && this.lastFinalized === normalized) {
      console.log('[SpeechRecognition] ⏭️ Ignorando segmento final duplicado ya emitido:', finalText);
      this.preview = '';
    } else {
      console.log('[SpeechRecognition] 🎯 Segmento acústico final recibido de Chromium:', finalText);
      this.lastFinalized = normalized;
      const delta = (this.accumulated.length > 0 ? ' ' : '') + finalText;
      this.accumulated += delta;
      this.preview = '';
      this.emit({ delta, accumulated: this.accumulated, preview: '', isFinal: false, timestamp: Date.now() });
      this.scheduleSilenceTimer(true);
    }
  }

  private promotePreview(): void {
    console.log('[SpeechRecognition] ⚠️ Final vacío tras limpieza: se conserva el preview del usuario:', this.preview);
    const delta = (this.accumulated.length > 0 ? ' ' : '') + this.preview;
    this.accumulated += delta;
    this.promotedWords = splitWords(this.preview).map(normalizeWord);
    this.preview = '';
    this.emit({ delta, accumulated: this.accumulated, preview: '', isFinal: false, timestamp: Date.now() });
    this.scheduleSilenceTimer(true);
  }

  /** Elimina del inicio del texto las palabras ya promovidas; si no comparten prefijo, se olvidan. */
  private stripPromotedWords(text: string): string {
    const words = splitWords(text);
    let matched = 0;
    while (
      matched < this.promotedWords.length &&
      matched < words.length &&
      normalizeWord(words[matched]) === this.promotedWords[matched]
    ) {
      matched++;
    }
    if (this.promotedWords.length > 0 && matched === 0 && words.length > 0) {
      this.promotedWords = [];
    }
    return words.slice(matched).join(' ');
  }

  private updatePreview(interimText: string): void {
    if (interimText.length > 0 && interimText !== this.preview) {
      this.preview = interimText;
      this.emit({
        delta: '',
        accumulated: this.accumulated,
        preview: interimText,
        isFinal: false,
        timestamp: Date.now(),
      });
      this.scheduleSilenceTimer(false);
    }
  }

  private flushPendingBargeIn(): void {
    if (this.pendingBargeIn) {
      this.emit({
        delta: '',
        accumulated: this.accumulated,
        preview: this.preview,
        isFinal: false,
        timestamp: Date.now(),
      });
    }
  }

  private emit(delta: TranscriptDelta): void {
    const chunk = this.pendingBargeIn ? { ...delta, bargeIn: true } : delta;
    this.pendingBargeIn = false;
    try {
      this.controller?.enqueue(chunk);
    } catch {
      // Stream ya cerrado
    }
  }

  private scheduleSilenceTimer(isAcousticFinal: boolean): void {
    this.clearSilenceTimer();
    const candidate = this.composeCandidate();
    if (candidate.length > 0) {
      this.options.onAnalyze(candidate, isAcousticFinal);
    }
    // Si Chromium ya confirmó acústicamente, 850ms de pausa pos-oración. Si sigue en interim, 1800ms.
    const debounceMs = this.pendingDebounceMs ?? (isAcousticFinal ? 850 : 1800);
    this.silenceTimerStartTime = Date.now();
    this.silenceTimer = setTimeout(() => this.sealTurn(), debounceMs);
  }

  private sealTurn(): void {
    if (this.options.canSeal()) {
      const candidate = this.composeCandidate();
      if (candidate.length > 0) {
        console.log(
          `[SpeechRecognition] ⚡ Silencio conversacional detectado. Sellando turno (${candidate.length} caracteres)...`
        );
        this.lastFinalized = candidate.toLowerCase();
        this.emit({
          delta: this.preview,
          accumulated: candidate,
          preview: '',
          isFinal: true,
          timestamp: Date.now(),
        });
        this.accumulated = '';
        this.preview = '';
        this.promotedWords = [];
        this.options.onTurnSealed(candidate);
      }
      this.silenceTimer = null;
      this.silenceTimerStartTime = 0;
      this.pendingDebounceMs = null;
    }
  }

  private discard(): void {
    this.clearSilenceTimer();
    this.accumulated = '';
    this.preview = '';
    this.isDiscarded = true;
  }

  private clearSilenceTimer(): void {
    if (this.silenceTimer) {
      clearTimeout(this.silenceTimer);
    }
    this.silenceTimer = null;
    this.silenceTimerStartTime = 0;
  }

  private composeCandidate(): string {
    return (this.accumulated + (this.preview ? ' ' + this.preview : '')).trim();
  }
}

/**
 * Capability SpeechRecognition (`@nhiko/capability-speech-recognition`).
 * Proporciona reconocimiento de voz continuo emitiendo dos salidas principales:
 * 1. Output chunk de texto crudo de cada evento de reconocimiento.
 * 2. Output stream (ReadableStream) que expide deltas estables mediante un pipeline de streams:
 *    eventos de Chromium → segmentos (Google) → cancelación de eco + barge-in → acumulador de turno.
 *    El barge-in viaja dentro del propio stream (`TranscriptDelta.bargeIn`).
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

  private sourceController: ReadableStreamDefaultController<RecognitionEvent> | null = null;
  private recognizerInstance: any = null;
  private shouldKeepListening: boolean = false;
  private activeMediaStream: MediaStream | null = null;

  // Etapa de eco persistente entre sesiones: conserva el vocabulario y estado del TTS
  private readonly echoCancel = new EchoCancelTransformer();
  // Acumulador del pipeline activo (uno por stream emitido)
  private turnAccumulator: TurnAccumulatorTransformer | null = null;

  private semanticWorker: Worker | null = null;
  private workerRequestId: number = 0;

  constructor(id: string = SpeechRecognition.__ID__) {
    super(id);
  }

  protected override onInnervated(): void {
    super.onInnervated();
    this.initSemanticWorker();
  }

  private initSemanticWorker(): void {
    if (typeof Worker !== 'undefined' && typeof window !== 'undefined') {
      try {
        const workerUrl =
          typeof chrome !== 'undefined' && chrome.runtime?.getURL
            ? chrome.runtime.getURL('app/offscreen/workers/semantic-turn.worker.js')
            : './workers/semantic-turn.worker.js';

        const worker = new Worker(workerUrl, { type: 'module' });
        worker.onmessage = (e: MessageEvent) => {
          const data = e.data;
          if (data && typeof data.recommendedDebounceMs === 'number') {
            console.log(
              `[SpeechRecognition] 🧠 ONNX WASM Worker: [${data.isComplete ? 'CLOSED' : 'SUSPENDED'}] ` +
              `(${data.recommendedDebounceMs}ms | conf: ${(data.confidence * 100).toFixed(0)}%) - "${data.reason}"`
            );
            this.turnAccumulator?.applyDebounceRecommendation(data.recommendedDebounceMs);
          }
        };
        this.semanticWorker = worker;
      } catch (err) {
        console.warn('[SpeechRecognition] ⚠️ No se pudo inicializar SemanticTurnWorker:', err);
      }
    }
  }

  /**
   * Asegura la adquisición activa del hardware de micrófono en el documento (especialmente Offscreen).
   * En Chrome MV3 Offscreen documents, webkitSpeechRecognition requiere que el documento
   * mantenga un MediaStream activo mediante getUserMedia para enrutar el hardware de audio.
   */
  private async ensureMicrophoneStream(): Promise<MediaStream | null> {
    if (this.activeMediaStream && this.activeMediaStream.active) {
      const activeTracks = this.activeMediaStream.getAudioTracks().filter((t) => t.readyState === 'live');
      if (activeTracks.length > 0) {
        return this.activeMediaStream;
      }
    }

    if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
      try {
        console.log('[SpeechRecognition] 🎤 Solicitando y activando flujo de hardware del micrófono (getUserMedia)...');
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        this.activeMediaStream = stream;
        const tracks = stream.getAudioTracks();
        console.log(
          `[SpeechRecognition] ✅ Flujo de micrófono activado exitosamente: ${tracks.length} pista(s) de audio (${tracks.map((t) => t.label || 'default').join(', ')})`
        );
        return stream;
      } catch (err) {
        console.warn('[SpeechRecognition] ⚠️ Error al obtener flujo de micrófono con getUserMedia:', err);
      }
    }
    return null;
  }

  private releaseMicrophoneStream(): void {
    if (this.activeMediaStream) {
      try {
        for (const track of this.activeMediaStream.getTracks()) {
          track.stop();
        }
        console.log('[SpeechRecognition] 🔇 Pistas de micrófono liberadas limpiamente');
      } catch {
        // Ignorar
      }
      this.activeMediaStream = null;
    }
  }

  // --- Handlers de entrada (1 Handler = 1 Pulso / Mutación Atómica) ---

  private async handleStart(signal: Signal): Promise<void> {
    const payload = this.extractPayload<SpeechRecognitionStartPayload>(signal.value);

    const lang = payload?.lang ?? DEFAULT_LANGUAGE;
    // Siempre continuous true para evitar desconexiones y permitir escucha ininterrumpida
    const continuous = true;
    const interimResults = payload?.interimResults ?? DEFAULT_INTERIM_RESULTS;
    const maxAlternatives = payload?.maxAlternatives ?? DEFAULT_MAX_ALTERNATIVES;

    // Asegurar y cebar el hardware de micrófono antes de lanzar el reconocedor
    await this.ensureMicrophoneStream();

    this.shouldKeepListening = true;
    const recognizer = this.initRecognizer(lang, continuous, interimResults, maxAlternatives);
    if (!recognizer) {
      this.shouldKeepListening = false;
      this.releaseMicrophoneStream();
      this.updateDisposition({
        status: 'error',
        lastError: 'SpeechRecognition API is not supported in this environment',
      });
      return;
    }

    const stream = this.createRecognitionPipeline();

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
      this.releaseMicrophoneStream();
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

    this.releaseMicrophoneStream();

    // Al cerrar la fuente, el acumulador emite en su flush() el turno pendiente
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

    this.releaseMicrophoneStream();
    this.discardStream();

    this.updateDisposition({
      status: 'stopped',
    });
  }

  private handleFeedStream(signal: Signal): void {
    const payload = this.extractPayload<SpeechRecognitionFeedStreamPayload>(signal.value);
    const stream = payload?.stream;
    if (!stream) return;

    this.echoCancel.beginAssistantSpeech();
    this.turnAccumulator?.resetAccumulated();

    void (async () => {
      let accumulated = '';
      try {
        const reader = stream.getReader();
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          accumulated += String(value ?? '');
          this.echoCancel.recordSpokenPhrase(accumulated);
        }
      } catch {
        // En abortos o sustitución rápida de turnos el reader puede ser cancelado;
        // registramos lo acumulado hasta el momento para no perder la memoria de eco
        if (accumulated) {
          this.echoCancel.recordSpokenPhrase(accumulated);
        }
      }
      // El fin del stream de tokens NO implica fin de la locución física:
      // WebSpeech sigue reproduciendo su cola de frases varios segundos después.
      // El TTS se da por terminado sólo vía feed-spoken { isSpeaking: false }
      // (emitido al completar/abortar la reproducción en Voice) o por barge-in.
    })();
  }

  private handleFeedSpoken(signal: Signal): void {
    const payload = this.extractPayload<SpeechRecognitionFeedSpokenPayload>(signal.value);
    if (!payload) return;

    if (payload.text) {
      this.echoCancel.recordSpokenPhrase(payload.text);
    }
    if (payload.isSpeaking !== undefined) {
      this.echoCancel.setAssistantSpeaking(payload.isSpeaking);
      if (payload.isSpeaking) {
        this.turnAccumulator?.resetAccumulated();
      }
    }
    if (payload.durationMs && payload.durationMs > 0) {
      this.echoCancel.extendSpeechEnd(payload.durationMs);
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

  // --- Pipeline de streams ---

  /**
   * Fuente de eventos de Chromium encadenada a las etapas del pipeline:
   * RecognitionEvent → SegmentTransformer → EchoCancelTransformer → TurnAccumulatorTransformer → TranscriptDelta
   */
  private createRecognitionPipeline(): ReadableStream<TranscriptDelta> {
    const source = new ReadableStream<RecognitionEvent>({
      start: (controller) => {
        this.sourceController = controller;
      },
      cancel: () => {
        this.sourceController = null;
      },
    });

    this.echoCancel.resetHypothesis();
    const accumulator = new TurnAccumulatorTransformer({
      canSeal: () => this.shouldKeepListening && !this.echoCancel.isSpeaking(),
      onAnalyze: (text, isAcousticFinal) => this.requestSemanticAnalysis(text, isAcousticFinal),
      onTurnSealed: (candidate) => this.echoCancel.consumeInFlightHypothesis(candidate),
    });
    this.turnAccumulator = accumulator;

    return source
      .pipeThrough(new TransformStream<RecognitionEvent, SegmentEvent>(new SegmentTransformer()))
      .pipeThrough(new TransformStream<SegmentEvent, CleanSegmentEvent>(this.echoCancel))
      .pipeThrough(new TransformStream<CleanSegmentEvent, TranscriptDelta>(accumulator));
  }

  private enqueueRecognitionEvent(event: RecognitionEvent): void {
    try {
      this.sourceController?.enqueue(event);
    } catch {
      // Fuente ya cerrada
    }
  }

  private snapshotResults(results: SpeechRecognitionResultListLike): RecognitionResultSnapshot[] {
    return Array.from({ length: results?.length ?? 0 }, (_, i) => ({
      transcript: results[i]?.[0]?.transcript ?? '',
      isFinal: Boolean(results[i]?.isFinal),
    }));
  }

  private requestSemanticAnalysis(text: string, isAcousticFinal: boolean): void {
    if (this.semanticWorker) {
      this.workerRequestId++;
      this.semanticWorker.postMessage({
        id: this.workerRequestId,
        text,
        isAcousticFinal,
        lang: this.body?.lang ?? DEFAULT_LANGUAGE,
      });
    }
  }

  private closeStream(): void {
    if (this.sourceController) {
      try {
        this.sourceController.close();
      } catch {
        // Ignorar si ya fue cerrado
      }
      this.sourceController = null;
    }
    this.turnAccumulator = null;
  }

  /** Cierra el stream descartando el turno pendiente (abort / error fatal). */
  private discardStream(): void {
    this.enqueueRecognitionEvent({ kind: 'discard' });
    this.closeStream();
  }

  // --- Ciclo de vida de Web Speech API ---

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
    recognizer.continuous = continuous;
    recognizer.interimResults = interimResults;
    recognizer.maxAlternatives = maxAlternatives;

    // Diagnósticos detallados del ciclo de vida de captura de audio y voz
    recognizer.onstart = () => {
      console.log('[SpeechRecognition] 🎙️ Sesión de reconocimiento iniciada (onstart)');
    };

    recognizer.onaudiostart = () => {
      console.log('[SpeechRecognition] 🔊 Flujo de audio recibido por el reconocedor (onaudiostart)');
    };

    recognizer.onsoundstart = () => {
      console.log('[SpeechRecognition] 🎵 Sonido detectado en la captura (onsoundstart)');
    };

    recognizer.onspeechstart = () => {
      console.log('[SpeechRecognition] 🗣️ Voz humana detectada (onspeechstart)');
    };

    recognizer.onspeechend = () => {
      console.log('[SpeechRecognition] 🛑 Fin de voz detectada (onspeechend)');
    };

    recognizer.onaudioend = () => {
      console.log('[SpeechRecognition] 🔇 Fin de flujo de audio (onaudioend)');
    };

    recognizer.onresult = (event: SpeechRecognitionEventLike) => {
      this.enqueueRecognitionEvent({
        kind: 'result',
        results: this.snapshotResults(event.results),
        timestamp: Date.now(),
      });
    };

    recognizer.onerror = (event: any) => {
      const errorMsg = event?.error || 'speech-recognition-error';
      console.warn('[SpeechRecognition] Evento onerror recibido:', errorMsg);

      // Errores benignos de silencio o desconexión transitoria en Chromium
      if (
        this.shouldKeepListening &&
        (errorMsg === 'no-speech' ||
          errorMsg === 'aborted' ||
          errorMsg === 'network')
      ) {
        return;
      }

      if (errorMsg === 'audio-capture') {
        console.warn(
          '[SpeechRecognition] ⚠️ Error audio-capture: Chromium no tiene acceso al hardware de audio. Reintentando activación...'
        );
        if (this.shouldKeepListening) {
          void (async () => {
            this.releaseMicrophoneStream();
            await this.ensureMicrophoneStream();
            void this.restartSession();
          })();
          return;
        }
      }

      console.warn('[SpeechRecognition] Error fatal en captura de voz:', errorMsg);
      this.releaseMicrophoneStream();
      this.discardStream();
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
        setTimeout(() => {
          void this.restartSession();
        }, 150);
      } else {
        this.releaseMicrophoneStream();
        this.closeStream();
        this.updateDisposition({ status: 'stopped' });
      }
    };

    this.recognizerInstance = recognizer;
    return recognizer;
  }

  private async restartSession(): Promise<void> {
    if (!this.shouldKeepListening) return;

    if (this.recognizerInstance) {
      try {
        this.recognizerInstance.onstart = null;
        this.recognizerInstance.onaudiostart = null;
        this.recognizerInstance.onsoundstart = null;
        this.recognizerInstance.onspeechstart = null;
        this.recognizerInstance.onspeechend = null;
        this.recognizerInstance.onaudioend = null;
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
    this.enqueueRecognitionEvent({ kind: 'reset' });

    // Asegurar y verificar el hardware de micrófono antes de lanzar la nueva sesión
    await this.ensureMicrophoneStream();
    if (!this.shouldKeepListening) return;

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
        setTimeout(() => void this.restartSession(), 250);
      }
    }
  }
}

export { SignalType, DataType } from './constants.mjs';
export default SpeechRecognition;
