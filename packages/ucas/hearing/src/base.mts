import {
  Uca,
  type Disposition,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import { Runtime } from '@nhiko/capability-runtime';
import {
  SignalType as SileroVadSignalType,
  DataType as SileroVadDataType,
} from '@nhiko/capability-silero-vad/constants';
import type {
  SileroVadModeChangedResult,
  SileroVadSpeechEventResult,
} from '@nhiko/capability-silero-vad/types';
import {
  SignalType as SpeechRecognitionSignalType,
  DataType as SpeechRecognitionDataType,
} from '@nhiko/capability-speech-recognition/constants';
import type {
  SpeechRecognitionSegmentEvent,
  SpeechRecognitionStreamResult,
  SpeechRecognitionErrorResult,
} from '@nhiko/capability-speech-recognition/types';
import {
  __ID__,
  AIM,
  SignalType,
  DataType,
  DEFAULT_LANGUAGE,
  DEFAULT_CONTINUOUS,
  DEFAULT_INTERIM_RESULTS,
  DEFAULT_MAX_ALTERNATIVES,
  REVERB_TAIL_SETTLE_MS,
  STT_WATCHDOG_SPEECH_MS,
  STT_WATCHDOG_MIN_UTTERANCE_MS,
  STT_WATCHDOG_COOLDOWN_MS,
  HESITATION_FILLER_HOLD_MS,
  PURE_HESITATION_FILLER_PATTERN,
} from './constants.mjs';
import {
  hearingStartPayloadSchema,
  hearingStopPayloadSchema,
  hearingAbortPayloadSchema,
  hearingFeedSpokenPayloadSchema,
  hearingFeedStreamPayloadSchema,
  hearingStreamResultSchema,
  hearingStartedResultSchema,
  hearingStoppedResultSchema,
  hearingErrorResultSchema,
} from './schema.mjs';
import type {
  HearingBody,
  HearingStartPayload,
  HearingFeedSpokenPayload,
  HearingFeedStreamPayload,
  TranscriptDelta,
} from './types.mjs';

export { __ID__, AIM, SignalType, DataType };

type CleanSegmentEvent =
  | {
      readonly kind: 'clean';
      readonly final: string;
      readonly interim: string;
      readonly hasFinal: boolean;
      readonly bargeIn: boolean;
      readonly timestamp: number;
    }
  | { readonly kind: 'reset' }
  | { readonly kind: 'discard' };

const normalizeWord = (text: string): string =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

const splitWords = (text: string): string[] => text.trim().split(/\s+/).filter(Boolean);

export const isPureHesitationFiller = (text: string): boolean => {
  const normalized = normalizeWord(text);
  return normalized.length > 0 && PURE_HESITATION_FILLER_PATTERN.test(normalized);
};

/**
 * Defensa en profundidad léxica y posicional sobre segmentos de Web Speech:
 * actúa como red de seguridad secundaria tras la puerta Half-Duplex de Silero VAD + AEC3,
 * y como respaldo autónomo si el entorno carece de AudioWorklet.
 */
class EchoCancelTransformer implements Transformer<SpeechRecognitionSegmentEvent, CleanSegmentEvent> {
  private readonly SPEECH_COOLDOWN_MS = 600;
  private readonly MAX_SPOKEN_TEXTS = 6;
  private recentSpokenTexts: string[] = [];
  private isAssistantSpeaking = false;
  private lastSpeechEndTime = 0;
  private hasBargedIn = false;
  private consumedPrefixWords: string[] = [];
  private inFlightRawText = '';
  private lastFinalized = '';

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

  transform(
    event: SpeechRecognitionSegmentEvent,
    controller: TransformStreamDefaultController<CleanSegmentEvent>
  ): void {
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

  confirmAcousticBargeIn(): void {
    this.isAssistantSpeaking = false;
    this.hasBargedIn = true;
    this.lastSpeechEndTime = Date.now();
    this.resetHypothesis();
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

  isSpeaking(): boolean {
    return this.isAssistantSpeaking;
  }

  private cancelSegmentEcho(
    segment: Extract<SpeechRecognitionSegmentEvent, { kind: 'segment' }>
  ): CleanSegmentEvent {
    const final = segment.hasFinal ? this.stripConsumedPrefix(segment.final) : '';
    let interim = segment.hasFinal ? segment.interim : this.stripConsumedPrefix(segment.interim);
    if (segment.hasFinal) {
      this.consumedPrefixWords = [];
    }

    const cleanFinal = this.cancelEcho(final, false);
    const cleanInterim = this.cancelEcho(interim, true);
    if (this.isEchoActive() && interim.length > 0) {
      const leadingEcho = this.extractEchoPrefixWords(interim);
      if (leadingEcho.length > 0) {
        this.consumedPrefixWords = [...this.consumedPrefixWords, ...leadingEcho];
        interim = splitWords(interim).slice(leadingEcho.length).join(' ');
      }
    }
    this.inFlightRawText = interim;
    const bargeIn = this.detectFallbackBargeIn(cleanFinal || cleanInterim);

    const suppressResidual = this.isAssistantSpeaking && !bargeIn;
    const effectiveFinal = suppressResidual ? '' : cleanFinal;
    const effectiveInterim = suppressResidual ? '' : cleanInterim;

    return {
      kind: 'clean',
      final: effectiveFinal,
      interim: effectiveInterim,
      hasFinal: effectiveFinal.length > 0,
      bargeIn,
      timestamp: segment.timestamp,
    };
  }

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

  private cancelEcho(text: string, isInterim: boolean): string {
    let result = text;
    if (this.isEchoActive() && text.length > 0) {
      if (this.isAssistantSpeaking) {
        const ttsWords = this.getTtsWords();
        const words = splitWords(text);
        const residual = words.filter(
          (word, index) => !this.isEchoWord(word, ttsWords, isInterim && index === words.length - 1)
        );
        result = residual.join(' ');
      } else {
        // Durante el enfriamiento post-TTS: solo suprimir si es un eco de secuencia multi-palabra contigua
        // (nunca borrar palabras sueltas como respuestas breves del usuario que coincidan con vocabulario previo).
        const normalized = normalizeWord(text);
        const words = splitWords(normalized);
        if (
          words.length >= 2 &&
          this.recentSpokenTexts.some((spoken) => spoken.includes(normalized))
        ) {
          result = '';
        }
      }
    }
    return result;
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

  private detectFallbackBargeIn(userText: string): boolean {
    let isBargeIn = false;
    if (this.isAssistantSpeaking && userText && userText.trim()) {
      const normalized = userText.trim().toLowerCase();
      const isStaleFinal = Boolean(
        this.lastFinalized &&
          (this.lastFinalized === normalized || this.lastFinalized.includes(normalized))
      );

      if (!isStaleFinal) {
        const ttsWords = this.getTtsWords();
        const words = splitWords(userText)
          .map(normalizeWord)
          .filter((w) => w.length > 1 && !ttsWords.has(w));

        if (words.length > 0) {
          const hasExplicitStop = words.some(
            (word) => EchoCancelTransformer.INTENTIONAL_STOP_COMMANDS.has(word) && !ttsWords.has(word)
          );
          isBargeIn = hasExplicitStop;

          if (isBargeIn) {
            this.isAssistantSpeaking = false;
            this.hasBargedIn = true;
            this.lastSpeechEndTime = Date.now();
          }
        }
      }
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
  readonly canSeal: () => boolean;
  readonly onAnalyze: (text: string, isAcousticFinal: boolean) => void;
  readonly onTurnSealed: (candidate: string) => void;
  readonly onSegmentActivity?: (timestamp: number) => void;
}

/**
 * Acumulador cognitivo de turno: combina estabilidad de segmentos finales, preview en vivo,
 * endpointing semántico (`semantic-turn.worker.js`) y retención física de fonación (`SileroVad`).
 */
class TurnAccumulatorTransformer implements Transformer<CleanSegmentEvent, TranscriptDelta> {
  private static readonly MAX_PHYSICAL_HOLD_MS = 4000;
  private static readonly LATE_FINAL_DUPLICATE_WINDOW_MS = 2200;

  private controller: TransformStreamDefaultController<TranscriptDelta> | null = null;
  private accumulated = '';
  private preview = '';
  private lastFinalized = '';
  private lastSealedAt = 0;
  private silenceTimer: ReturnType<typeof setTimeout> | null = null;
  private silenceTimerStartTime = 0;
  private pendingDebounceMs: number | null = null;
  private pendingBargeIn = false;
  private isDiscarded = false;
  private isPhysicalSpeechActive = false;
  private physicalHoldStartedAt = 0;
  private deferredSealPending = false;
  private promotedWords: string[] = [];

  constructor(private readonly options: TurnAccumulatorOptions) {}

  start(controller: TransformStreamDefaultController<TranscriptDelta>): void {
    this.controller = controller;
  }

  transform(event: CleanSegmentEvent): void {
    if (event.kind === 'clean') {
      const isDroppedLateFinal = event.hasFinal && this.isLateSealedDuplicate(event.final);
      if ((event.hasFinal && !isDroppedLateFinal) || event.interim.length > 0) {
        this.options.onSegmentActivity?.(event.timestamp);
      }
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
  }

  flush(): void {
    this.clearSilenceTimer();
    const pending = this.composeCandidate();
    if (!this.isDiscarded && pending.length > 0) {
      this.emit({ delta: '', accumulated: pending, preview: '', isFinal: true, timestamp: Date.now() });
    }
    this.controller = null;
  }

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
    this.lastFinalized = '';
    this.lastSealedAt = 0;
    this.promotedWords = [];
    this.deferredSealPending = false;
  }

  emitImmediateBargeIn(): void {
    this.pendingBargeIn = true;
    this.emit({
      delta: '',
      accumulated: this.accumulated,
      preview: this.preview,
      isFinal: false,
      timestamp: Date.now(),
    });
  }

  setPhysicalSpeechActive(active: boolean): void {
    this.isPhysicalSpeechActive = active;
    if (active) {
      if (this.physicalHoldStartedAt === 0) {
        this.physicalHoldStartedAt = Date.now();
      }
    } else {
      this.physicalHoldStartedAt = 0;
      const candidate = this.composeCandidate();
      const words = splitWords(candidate);
      const isPureFiller = isPureHesitationFiller(candidate);
      if (this.deferredSealPending && candidate.length > 0) {
        this.deferredSealPending = false;
        this.clearSilenceTimer();
        this.silenceTimerStartTime = Date.now();
        this.silenceTimer = setTimeout(
          () => this.sealTurn(),
          isPureFiller ? HESITATION_FILLER_HOLD_MS : 220,
        );
      } else if (words.length > 0 && words.length <= 2 && this.silenceTimer && !isPureFiller) {
        // En respuestas breves ("sí", "no", "vale", "adelante"), acelerar sellado a 400ms tras silencio físico
        this.clearSilenceTimer();
        this.silenceTimerStartTime = Date.now();
        this.silenceTimer = setTimeout(() => this.sealTurn(), 400);
      }
    }
  }

  private compactNormalize(text: string): string {
    return text
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]/gu, '');
  }

  private hasHighTokenOverlap(a: string, b: string): boolean {
    const tokensA = splitWords(normalizeWord(a)).filter((w) => w.length >= 2);
    const tokensB = splitWords(normalizeWord(b)).filter((w) => w.length >= 2);
    const minLen = Math.min(tokensA.length, tokensB.length);
    let isOverlap = false;
    if (minLen >= 3) {
      const setB = new Set(tokensB);
      const shared = tokensA.filter((w) => setB.has(w)).length;
      isOverlap = shared / minLen >= 0.65;
    }
    return isOverlap;
  }

  private isLateSealedDuplicate(finalText: string): boolean {
    let isDuplicate = false;
    if (
      this.lastFinalized.length > 0 &&
      this.lastSealedAt > 0 &&
      !this.isPhysicalSpeechActive &&
      Date.now() - this.lastSealedAt <= TurnAccumulatorTransformer.LATE_FINAL_DUPLICATE_WINDOW_MS
    ) {
      const compactFinal = this.compactNormalize(finalText);
      const compactSealed = this.compactNormalize(this.lastFinalized);
      isDuplicate =
        compactFinal.length > 0 &&
        (compactFinal === compactSealed ||
          (compactFinal.length >= 4 &&
            (compactSealed.includes(compactFinal) || compactFinal.includes(compactSealed))) ||
          this.hasHighTokenOverlap(finalText, this.lastFinalized));
    }
    return isDuplicate;
  }

  private commitFinal(finalText: string): void {
    const normalized = finalText.toLowerCase();
    if (finalText.length === 0 && this.preview.length > 0) {
      this.promotePreview();
    } else if (finalText.length === 0) {
      this.preview = '';
    } else if (this.isLateSealedDuplicate(finalText)) {
      console.log(
        `[HearingUca] 🔇 Descartando final tardío duplicado tras sellado (${finalText.length} caracteres).`
      );
      this.preview = '';
    } else {
      this.lastFinalized = normalized;
      const delta = (this.accumulated.length > 0 ? ' ' : '') + finalText;
      this.accumulated += delta;
      this.preview = '';
      this.emit({ delta, accumulated: this.accumulated, preview: '', isFinal: false, timestamp: Date.now() });
      this.scheduleSilenceTimer(true);
    }
  }

  private promotePreview(): void {
    const delta = (this.accumulated.length > 0 ? ' ' : '') + this.preview;
    this.accumulated += delta;
    this.promotedWords = splitWords(this.preview).map(normalizeWord);
    this.preview = '';
    this.emit({ delta, accumulated: this.accumulated, preview: '', isFinal: false, timestamp: Date.now() });
    this.scheduleSilenceTimer(true);
  }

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
    } catch {}
  }

  private scheduleSilenceTimer(isAcousticFinal: boolean): void {
    this.clearSilenceTimer();
    const candidate = this.composeCandidate();
    if (candidate.length > 0) {
      this.options.onAnalyze(candidate, isAcousticFinal);
    }
    const words = splitWords(candidate);
    const isPureFiller = isPureHesitationFiller(candidate);
    const isBriefUtterance =
      words.length > 0 && words.length <= 2 && !this.isPhysicalSpeechActive && !isPureFiller;
    const baseDebounce = isPureFiller
      ? HESITATION_FILLER_HOLD_MS
      : isBriefUtterance
        ? 450
        : isAcousticFinal
          ? 850
          : 1800;
    const debounceMs = isPureFiller
      ? Math.max(this.pendingDebounceMs ?? HESITATION_FILLER_HOLD_MS, HESITATION_FILLER_HOLD_MS)
      : (this.pendingDebounceMs ?? baseDebounce);
    this.silenceTimerStartTime = Date.now();
    this.silenceTimer = setTimeout(() => this.sealTurn(), debounceMs);
  }

  private sealTurn(): void {
    if (this.options.canSeal()) {
      const candidate = this.composeCandidate();
      const shouldHoldForVoice =
        candidate.length > 0 &&
        this.isPhysicalSpeechActive &&
        this.physicalHoldStartedAt > 0 &&
        Date.now() - this.physicalHoldStartedAt < TurnAccumulatorTransformer.MAX_PHYSICAL_HOLD_MS;

      if (shouldHoldForVoice) {
        this.deferredSealPending = true;
        this.silenceTimerStartTime = Date.now();
        this.silenceTimer = setTimeout(() => this.sealTurn(), 350);
      } else {
        this.deferredSealPending = false;
        if (candidate.length > 0) {
          const letterCount = candidate.replace(/[^\p{L}]/gu, '').length;
          const isPureFiller = isPureHesitationFiller(candidate);
          const hasMeaningfulContent =
            (/\p{N}/u.test(candidate) || letterCount >= 2) && !isPureFiller;
          if (hasMeaningfulContent) {
            console.log(
              `[HearingUca] ⚡ Silencio conversacional confirmado. Sellando turno (${candidate.length} caracteres)...`
            );
            this.lastFinalized = candidate.toLowerCase();
            this.lastSealedAt = Date.now();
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
          } else {
            if (isPureFiller) {
              console.log(
                `[HearingUca] 🔇 Descartando muletilla aislada de vacilación: "${candidate}"`
              );
            }
            this.accumulated = '';
            this.preview = '';
            this.promotedWords = [];
          }
        }
        this.silenceTimer = null;
        this.silenceTimerStartTime = 0;
        this.pendingDebounceMs = null;
      }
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
 * Hearing UCA (`@nhiko/uca-hearing`).
 * Orquesta de forma simétrica a `@nhiko/uca-voice` las capacidades `SileroVad` y `SpeechRecognition`,
 * gobernando la puerta Half-Duplex durante la locución TTS, el barge-in acústico neuronal sobre AEC3
 * y la consolidación semántica de turnos con invariante estricto `1 Handler = 1 Pulso`.
 */
export class HearingUca extends Uca<HearingBody> {
  static readonly __ID__: string = __ID__;
  static readonly AIM: string = AIM;

  static override disposition: Disposition<HearingBody> = {
    aim: {
      description: AIM,
      body: {
        status: 'idle',
        vadActive: false,
      },
    },
    reactTo: [
      SignalType.START,
      SignalType.STOP,
      SignalType.ABORT,
      SignalType.FEED_STREAM,
      SignalType.FEED_SPOKEN,
      SileroVadSignalType.STARTED,
      SileroVadSignalType.STOPPED,
      SileroVadSignalType.MODE_CHANGED,
      SileroVadSignalType.SPEECH_START,
      SileroVadSignalType.SPEECH_END,
      SileroVadSignalType.BARGE_IN,
      SileroVadSignalType.ERROR,
      SpeechRecognitionSignalType.STREAM,
      SpeechRecognitionSignalType.STOPPED,
      SpeechRecognitionSignalType.ERROR,
    ],
    inputs: [
      {
        signal: SignalType.START,
        type: DataType.START_PAYLOAD,
        schema: hearingStartPayloadSchema,
        description: 'Iniciar escucha activa coordinando Silero VAD y Web Speech API',
        handler: HearingUca.prototype.handleStart,
      },
      {
        signal: SignalType.STOP,
        type: DataType.STOP_PAYLOAD,
        schema: hearingStopPayloadSchema,
        description: 'Detener escucha activa limpiamente',
        handler: HearingUca.prototype.handleStop,
      },
      {
        signal: SignalType.ABORT,
        type: DataType.ABORT_PAYLOAD,
        schema: hearingAbortPayloadSchema,
        description: 'Abortar escucha activa inmediatamente',
        handler: HearingUca.prototype.handleAbort,
      },
      {
        signal: SignalType.FEED_STREAM,
        type: DataType.FEED_STREAM_PAYLOAD,
        schema: hearingFeedStreamPayloadSchema,
        description: 'Recibir stream de locución del asistente y activar guardia Half-Duplex',
        handler: HearingUca.prototype.handleFeedStream,
      },
      {
        signal: SignalType.FEED_SPOKEN,
        type: DataType.FEED_SPOKEN_PAYLOAD,
        schema: hearingFeedSpokenPayloadSchema,
        description: 'Actualizar estado de locución del asistente para puerta Half-Duplex y eco',
        handler: HearingUca.prototype.handleFeedSpoken,
      },
      {
        signal: SileroVadSignalType.STARTED,
        type: SileroVadDataType.STARTED_RESULT,
        description: 'Reaccionar al arranque de Silero VAD iniciando SpeechRecognition',
        handler: HearingUca.prototype.handleVadStarted,
      },
      {
        signal: SileroVadSignalType.STOPPED,
        type: SileroVadDataType.STOPPED_RESULT,
        description: 'Reaccionar a la parada de Silero VAD deteniendo SpeechRecognition',
        handler: HearingUca.prototype.handleVadStopped,
      },
      {
        signal: SileroVadSignalType.MODE_CHANGED,
        type: SileroVadDataType.MODE_CHANGED_RESULT,
        description: 'Aplicar suspensión o reanudación Half-Duplex en SpeechRecognition tras cambio de modo VAD',
        handler: HearingUca.prototype.handleVadModeChanged,
      },
      {
        signal: SileroVadSignalType.SPEECH_START,
        type: SileroVadDataType.SPEECH_EVENT_RESULT,
        description: 'Registrar inicio físico de fonación en el acumulador de turno',
        handler: HearingUca.prototype.handleVadSpeechStart,
      },
      {
        signal: SileroVadSignalType.SPEECH_END,
        type: SileroVadDataType.SPEECH_EVENT_RESULT,
        description: 'Registrar fin físico de fonación en el acumulador de turno',
        handler: HearingUca.prototype.handleVadSpeechEnd,
      },
      {
        signal: SileroVadSignalType.BARGE_IN,
        type: SileroVadDataType.SPEECH_EVENT_RESULT,
        description: 'Confirmar barge-in acústico neuronal, señalizar stream y reanudar Web Speech',
        handler: HearingUca.prototype.handleVadBargeIn,
      },
      {
        signal: SileroVadSignalType.ERROR,
        type: SileroVadDataType.ERROR_RESULT,
        description: 'Conmutar a escucha directa en SpeechRecognition si Silero VAD falla',
        handler: HearingUca.prototype.handleVadError,
      },
      {
        signal: SpeechRecognitionSignalType.STREAM,
        type: SpeechRecognitionDataType.STREAM_RESULT,
        description: 'Encadenar stream de segmentos de SpeechRecognition al pipeline de eco y turnos',
        handler: HearingUca.prototype.handleSpeechRecognitionStream,
      },
      {
        signal: SpeechRecognitionSignalType.STOPPED,
        type: SpeechRecognitionDataType.STOPPED_RESULT,
        description: 'Notificar detención efectiva de la escucha',
        handler: HearingUca.prototype.handleSpeechRecognitionStopped,
      },
      {
        signal: SpeechRecognitionSignalType.ERROR,
        type: SpeechRecognitionDataType.ERROR_RESULT,
        description: 'Propagar errores fatales de reconocimiento',
        handler: HearingUca.prototype.handleSpeechRecognitionError,
      },
    ],
    outputs: [
      {
        signal: SignalType.STREAM,
        type: DataType.STREAM_RESULT,
        schema: hearingStreamResultSchema,
        description: 'ReadableStream de TranscriptDelta limpio y consolidado por turnos',
      },
      {
        signal: SignalType.STARTED,
        type: DataType.STARTED_RESULT,
        schema: hearingStartedResultSchema,
        description: 'Notificación de escucha activa iniciada',
      },
      {
        signal: SignalType.STOPPED,
        type: DataType.STOPPED_RESULT,
        schema: hearingStoppedResultSchema,
        description: 'Notificación de escucha finalizada',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR_RESULT,
        schema: hearingErrorResultSchema,
        description: 'Error en la orquestación de escucha',
      },
      {
        signal: SileroVadSignalType.START,
        type: SileroVadDataType.START_PAYLOAD,
        description: 'Iniciar captura acústica neuronal en SileroVad',
      },
      {
        signal: SileroVadSignalType.STOP,
        type: SileroVadDataType.STOP_PAYLOAD,
        description: 'Detener captura acústica neuronal en SileroVad',
      },
      {
        signal: SileroVadSignalType.SET_MODE,
        type: SileroVadDataType.SET_MODE_PAYLOAD,
        description: 'Actualizar modo TTS en SileroVad',
      },
      {
        signal: SpeechRecognitionSignalType.START,
        type: SpeechRecognitionDataType.START_PAYLOAD,
        description: 'Iniciar sesión en SpeechRecognition',
      },
      {
        signal: SpeechRecognitionSignalType.STOP,
        type: SpeechRecognitionDataType.STOP_PAYLOAD,
        description: 'Detener sesión en SpeechRecognition',
      },
      {
        signal: SpeechRecognitionSignalType.ABORT,
        type: SpeechRecognitionDataType.ABORT_PAYLOAD,
        description: 'Abortar sesión en SpeechRecognition',
      },
      {
        signal: SpeechRecognitionSignalType.SUSPEND,
        type: SpeechRecognitionDataType.SUSPEND_PAYLOAD,
        description: 'Suspender temporalmente SpeechRecognition durante TTS',
      },
      {
        signal: SpeechRecognitionSignalType.RESUME,
        type: SpeechRecognitionDataType.RESUME_PAYLOAD,
        description: 'Reanudar SpeechRecognition tras TTS o barge-in',
      },
    ],
  };

  private readonly echoCancel = new EchoCancelTransformer();
  private turnAccumulator: TurnAccumulatorTransformer | null = null;
  private semanticWorker: Worker | null = null;
  private workerRequestId: number = 0;

  private isListening: boolean = false;
  private pendingStart: boolean = false;
  private isVadActive: boolean = false;
  private currentVadTtsMode: boolean = false;
  private isWebSpeechSuspended: boolean = false;
  private stopMode: 'stop' | 'abort' = 'stop';
  private resumeTimer: ReturnType<typeof setTimeout> | null = null;
  private vadWatchdogTimer: ReturnType<typeof setTimeout> | null = null;
  private vadSpeechStartedAt: number = 0;
  private lastSegmentAt: number = 0;
  private lastSttWatchdogAt: number = 0;

  private requestedLang: string = DEFAULT_LANGUAGE;
  private requestedContinuous: boolean = DEFAULT_CONTINUOUS;
  private requestedInterimResults: boolean = DEFAULT_INTERIM_RESULTS;
  private requestedMaxAlternatives: number = DEFAULT_MAX_ALTERNATIVES;
  private requestedDeviceId: string | undefined = undefined;

  constructor(id: string = HearingUca.__ID__) {
    super(id);
  }

  protected override onInnervated(): void {
    super.onInnervated();
    this.initSemanticWorker();
  }

  private initSemanticWorker(): void {
    if (typeof Worker !== 'undefined' && typeof window !== 'undefined') {
      try {
        const workerUrl = Runtime.getURL('app/offscreen/workers/semantic-turn.worker.js');

        const worker = new Worker(workerUrl, { type: 'module' });
        worker.onmessage = (e: MessageEvent) => {
          const data = e.data;
          if (data && typeof data.recommendedDebounceMs === 'number') {
            this.turnAccumulator?.applyDebounceRecommendation(data.recommendedDebounceMs);
          }
        };
        this.semanticWorker = worker;
      } catch (err) {
        console.warn('[HearingUca] ⚠️ No se pudo inicializar SemanticTurnWorker:', err);
      }
    }
  }

  private clearResumeTimer(): void {
    if (this.resumeTimer) {
      clearTimeout(this.resumeTimer);
      this.resumeTimer = null;
    }
  }

  private clearVadWatchdogTimer(): void {
    if (this.vadWatchdogTimer) {
      clearTimeout(this.vadWatchdogTimer);
      this.vadWatchdogTimer = null;
    }
  }

  private recordSegmentActivity(timestamp: number): void {
    this.lastSegmentAt = timestamp > 0 ? timestamp : Date.now();
    this.clearVadWatchdogTimer();
  }

  private armVadSttWatchdog(): void {
    this.clearVadWatchdogTimer();
    this.vadSpeechStartedAt = Date.now();
    this.vadWatchdogTimer = setTimeout(() => {
      this.vadWatchdogTimer = null;
      this.triggerSttWatchdogIfStale('speech-active');
    }, STT_WATCHDOG_SPEECH_MS);
  }

  private triggerSttWatchdogIfStale(reason: string): void {
    const now = Date.now();
    const hasStaleSpeech =
      this.isListening &&
      !this.isWebSpeechSuspended &&
      !this.echoCancel.isSpeaking() &&
      this.vadSpeechStartedAt > 0 &&
      this.lastSegmentAt < this.vadSpeechStartedAt &&
      now - this.lastSttWatchdogAt >= STT_WATCHDOG_COOLDOWN_MS;

    if (hasStaleSpeech) {
      this.lastSttWatchdogAt = now;
      console.warn(
        `[HearingUca] 🛟 Watchdog VAD→STT (${reason}): SileroVad detectó voz sin transcripción de Web Speech; reciclando sesión...`
      );
      this.pulse(SpeechRecognitionSignalType.RESUME, {
        force: true,
        reason,
      });
    }
  }

  private requestSemanticAnalysis(text: string, isAcousticFinal: boolean): void {
    if (this.semanticWorker) {
      this.workerRequestId += 1;
      this.semanticWorker.postMessage({
        id: this.workerRequestId,
        text,
        isAcousticFinal,
        lang: this.requestedLang,
      });
    }
  }

  public handleStart(signal: Signal): void {
    const payload = this.extractPayload<HearingStartPayload>(signal.value);
    this.requestedLang = payload?.lang ?? DEFAULT_LANGUAGE;
    this.requestedContinuous = payload?.continuous ?? DEFAULT_CONTINUOUS;
    this.requestedInterimResults = payload?.interimResults ?? DEFAULT_INTERIM_RESULTS;
    this.requestedMaxAlternatives = payload?.maxAlternatives ?? DEFAULT_MAX_ALTERNATIVES;
    this.requestedDeviceId = payload?.deviceId;

    this.clearResumeTimer();
    this.clearVadWatchdogTimer();
    this.vadSpeechStartedAt = 0;
    this.lastSegmentAt = 0;
    this.isListening = true;
    this.pendingStart = true;
    this.isWebSpeechSuspended = false;
    this.currentVadTtsMode = this.currentVadTtsMode || this.echoCancel.isSpeaking();

    this.pulse(SileroVadSignalType.START, {
      ttsActive: this.currentVadTtsMode,
      deviceId: this.requestedDeviceId,
    });
  }

  public handleVadStarted(_signal: Signal): void {
    this.isVadActive = true;
    if (this.pendingStart && this.isListening) {
      this.pulse(SpeechRecognitionSignalType.START, {
        lang: this.requestedLang,
        continuous: this.requestedContinuous,
        interimResults: this.requestedInterimResults,
        maxAlternatives: this.requestedMaxAlternatives,
        skipMicProbe: true,
      });
    }
  }

  public handleVadError(signal: Signal): void {
    console.warn('[HearingUca] ⚠️ SileroVad no disponible, operando con SpeechRecognition + filtro léxico:', signal.value);
    this.isVadActive = false;
    if (this.pendingStart && this.isListening) {
      this.pulse(SpeechRecognitionSignalType.START, {
        lang: this.requestedLang,
        continuous: this.requestedContinuous,
        interimResults: this.requestedInterimResults,
        maxAlternatives: this.requestedMaxAlternatives,
      });
    }
  }

  public handleSpeechRecognitionStream(signal: Signal): void {
    const payload = signal.value as SpeechRecognitionStreamResult | undefined;
    const rawStream = payload?.stream as ReadableStream<SpeechRecognitionSegmentEvent> | undefined;

    if (rawStream) {
      this.pendingStart = false;
      this.echoCancel.resetHypothesis();

      const accumulator = new TurnAccumulatorTransformer({
        canSeal: () => this.isListening && !this.echoCancel.isSpeaking(),
        onAnalyze: (text, isAcousticFinal) => this.requestSemanticAnalysis(text, isAcousticFinal),
        onTurnSealed: (candidate) => this.echoCancel.consumeInFlightHypothesis(candidate),
        onSegmentActivity: (timestamp) => this.recordSegmentActivity(timestamp),
      });
      this.turnAccumulator = accumulator;

      const cleanStream = rawStream
        .pipeThrough(new TransformStream<SpeechRecognitionSegmentEvent, CleanSegmentEvent>(this.echoCancel))
        .pipeThrough(new TransformStream<CleanSegmentEvent, TranscriptDelta>(accumulator));

      this.pulse(SignalType.STREAM, {
        stream: cleanStream,
        lang: payload?.lang ?? this.requestedLang,
      });
    }
  }

  public handleStop(_signal: Signal): void {
    this.isListening = false;
    this.pendingStart = false;
    this.isWebSpeechSuspended = false;
    this.stopMode = 'stop';
    this.clearResumeTimer();
    this.clearVadWatchdogTimer();
    this.vadSpeechStartedAt = 0;

    if (this.isVadActive) {
      this.pulse(SileroVadSignalType.STOP, {});
    } else {
      this.pulse(SpeechRecognitionSignalType.STOP, {});
    }
  }

  public handleAbort(_signal: Signal): void {
    this.isListening = false;
    this.pendingStart = false;
    this.isWebSpeechSuspended = false;
    this.stopMode = 'abort';
    this.clearResumeTimer();
    this.clearVadWatchdogTimer();
    this.vadSpeechStartedAt = 0;

    if (this.isVadActive) {
      this.pulse(SileroVadSignalType.STOP, {});
    } else {
      this.pulse(SpeechRecognitionSignalType.ABORT, {});
    }
  }

  public handleVadStopped(_signal: Signal): void {
    this.isVadActive = false;
    if (!this.isListening) {
      const nextSignal =
        this.stopMode === 'abort'
          ? SpeechRecognitionSignalType.ABORT
          : SpeechRecognitionSignalType.STOP;
      this.pulse(nextSignal, {});
    }
  }

  public handleSpeechRecognitionStopped(_signal: Signal): void {
    this.turnAccumulator = null;
    this.pulse(SignalType.STOPPED, {
      reason: this.stopMode,
    });
  }

  public handleSpeechRecognitionError(signal: Signal): void {
    const payload = signal.value as SpeechRecognitionErrorResult | undefined;
    this.isListening = false;
    this.pendingStart = false;
    this.pulse(SignalType.ERROR, {
      error: payload?.error ?? 'speech-recognition-error',
      message: payload?.message,
    });
  }

  public handleFeedStream(signal: Signal): void {
    const payload = this.extractPayload<HearingFeedStreamPayload>(signal.value);
    const stream = payload?.stream;

    if (stream) {
      this.clearResumeTimer();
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
          if (accumulated) {
            this.echoCancel.recordSpokenPhrase(accumulated);
          }
        }
      })();
    }
  }

  public handleFeedSpoken(signal: Signal): void {
    const payload = this.extractPayload<HearingFeedSpokenPayload>(signal.value);
    if (payload) {
      if (payload.text) {
        this.echoCancel.recordSpokenPhrase(payload.text);
      }
      if (payload.durationMs && payload.durationMs > 0) {
        this.echoCancel.extendSpeechEnd(payload.durationMs);
      }
      if (payload.isSpeaking !== undefined) {
        this.echoCancel.setAssistantSpeaking(payload.isSpeaking);
        if (payload.isSpeaking) {
          this.clearResumeTimer();
          this.clearVadWatchdogTimer();
          this.vadSpeechStartedAt = 0;
          this.turnAccumulator?.resetAccumulated();
        }
        if (this.isVadActive && payload.isSpeaking !== this.currentVadTtsMode) {
          this.currentVadTtsMode = payload.isSpeaking;
          this.pulse(SileroVadSignalType.SET_MODE, { ttsActive: payload.isSpeaking });
        }
      }
    }
  }

  public handleVadModeChanged(signal: Signal): void {
    const payload = signal.value as SileroVadModeChangedResult | undefined;
    const ttsActive = Boolean(payload?.ttsActive);

    if (this.isListening && this.isVadActive) {
      if (ttsActive && !this.isWebSpeechSuspended) {
        this.clearResumeTimer();
        this.clearVadWatchdogTimer();
        this.vadSpeechStartedAt = 0;
        this.isWebSpeechSuspended = true;
        this.pulse(SpeechRecognitionSignalType.SUSPEND, {});
      } else if (!ttsActive && this.isWebSpeechSuspended) {
        this.clearResumeTimer();
        this.resumeTimer = setTimeout(() => {
          this.resumeTimer = null;
          if (this.isListening && !this.echoCancel.isSpeaking() && this.isWebSpeechSuspended) {
            this.isWebSpeechSuspended = false;
            this.pulse(SpeechRecognitionSignalType.RESUME, {});
          }
        }, REVERB_TAIL_SETTLE_MS);
      }
    }
  }

  public handleVadBargeIn(signal: Signal): void {
    const payload = signal.value as SileroVadSpeechEventResult | undefined;
    if (this.isListening && this.echoCancel.isSpeaking()) {
      console.log(
        `[HearingUca] ⚡ Barge-in acústico neuronal confirmado por SileroVad (prob=${(payload?.probability ?? 0).toFixed(2)}, rms=${(payload?.rms ?? 0).toFixed(4)})`
      );
      this.clearResumeTimer();
      this.currentVadTtsMode = false;
      this.echoCancel.confirmAcousticBargeIn();
      this.turnAccumulator?.resetAccumulated();
      this.turnAccumulator?.setPhysicalSpeechActive(true);
      this.turnAccumulator?.emitImmediateBargeIn();

      if (this.isWebSpeechSuspended) {
        this.isWebSpeechSuspended = false;
        this.pulse(SpeechRecognitionSignalType.RESUME, {});
      }
    }
  }

  public handleVadSpeechStart(_signal: Signal): void {
    this.turnAccumulator?.setPhysicalSpeechActive(true);
    if (this.isListening && !this.isWebSpeechSuspended && !this.echoCancel.isSpeaking()) {
      this.armVadSttWatchdog();
    }
  }

  public handleVadSpeechEnd(_signal: Signal): void {
    this.turnAccumulator?.setPhysicalSpeechActive(false);
    this.clearVadWatchdogTimer();
    const speechDurationMs = this.vadSpeechStartedAt > 0 ? Date.now() - this.vadSpeechStartedAt : 0;
    if (speechDurationMs >= STT_WATCHDOG_MIN_UTTERANCE_MS) {
      this.triggerSttWatchdogIfStale('speech-ended-empty');
    }
    this.vadSpeechStartedAt = 0;
  }
}

export default HearingUca;
