import type { SpeechRecognitionSegmentEvent } from '@nhiko/capability-speech-recognition/types';
import {
  HESITATION_FILLER_HOLD_MS,
  PURE_HESITATION_FILLER_PATTERN,
} from './constants.mts';
import type { SemanticTurnTranscriptDelta } from './types.mts';

export type CleanSegmentEvent =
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

export const normalizeWord = (text: string): string =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

export const splitWords = (text: string): string[] => text.trim().split(/\s+/).filter(Boolean);

export const isPureHesitationFiller = (text: string): boolean => {
  const normalized = normalizeWord(text);
  return normalized.length > 0 && PURE_HESITATION_FILLER_PATTERN.test(normalized);
};

/**
 * Lexical and positional echo cancellation defense over Web Speech segments.
 */
export class EchoCancelTransformer
  implements Transformer<SpeechRecognitionSegmentEvent, CleanSegmentEvent>
{
  private readonly SPEECH_COOLDOWN_MS = 350;
  private readonly MAX_SPOKEN_TEXTS = 6;
  private recentSpokenTexts: string[] = [];
  private isAssistantSpeaking = false;
  private lastSpeechEndTime = 0;
  private hasBargedIn = false;
  private consumedPrefixWords: string[] = [];
  private inFlightRawText = '';
  private lastFinalized = '';

  transform(
    event: SpeechRecognitionSegmentEvent,
    controller: TransformStreamDefaultController<CleanSegmentEvent>,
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
        (existing) => existing.includes(normalized) || normalized.includes(existing),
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
    segment: Extract<SpeechRecognitionSegmentEvent, { kind: 'segment' }>,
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

  private stripAssistantEchoWords(text: string, isInterim: boolean): string {
    const ttsWords = this.getTtsWords();
    const words = splitWords(text);
    const residual = words.filter(
      (word, index) => !this.isEchoWord(word, ttsWords, isInterim && index === words.length - 1),
    );
    return residual.join(' ');
  }

  private isPostTtsResidualEcho(text: string): boolean {
    const normalized = normalizeWord(text);
    const words = splitWords(normalized);
    const latestSpoken = this.recentSpokenTexts[this.recentSpokenTexts.length - 1] ?? '';
    const isEcho =
      words.length >= 4 &&
      latestSpoken.length > 0 &&
      (latestSpoken.endsWith(normalized) || latestSpoken.includes(normalized));
    if (isEcho) {
      console.log(`[SemanticTurn] 🔇 Dropping post-TTS residual echo (${words.length} words).`);
    }
    return isEcho;
  }

  private cancelEcho(text: string, isInterim: boolean): string {
    let result = text;
    const active = this.isEchoActive() && text.length > 0;
    if (active && this.isAssistantSpeaking) {
      result = this.stripAssistantEchoWords(text, isInterim);
    } else if (active && this.isPostTtsResidualEcho(text)) {
      result = '';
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

  private hasFallbackBargeInTokens(userText: string): boolean {
    const normalized = userText.trim().toLowerCase();
    const isStaleFinal = Boolean(
      this.lastFinalized &&
        (this.lastFinalized === normalized || this.lastFinalized.includes(normalized)),
    );
    const ttsWords = this.getTtsWords();
    const nonTtsWords = splitWords(userText)
      .map(normalizeWord)
      .filter((w) => w.length > 1 && !ttsWords.has(w));
    return !isStaleFinal && nonTtsWords.length >= 2;
  }

  private detectFallbackBargeIn(userText: string): boolean {
    const trimmed = userText.trim();
    const isBargeIn = Boolean(
      this.isAssistantSpeaking && trimmed && this.hasFallbackBargeInTokens(trimmed),
    );
    if (isBargeIn) {
      this.isAssistantSpeaking = false;
      this.hasBargedIn = true;
      this.lastSpeechEndTime = Date.now();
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

export interface TurnAccumulatorOptions {
  readonly canSeal: () => boolean;
  readonly onAnalyze: (text: string, isAcousticFinal: boolean) => void;
  readonly onTurnSealed: (candidate: string) => void;
  readonly onSegmentActivity?: (timestamp: number) => void;
}

/**
 * Cognitive turn accumulator combining STT segments, semantic worker endpointing,
 * and Silero VAD physical speech hold.
 */
export class TurnAccumulatorTransformer
  implements Transformer<CleanSegmentEvent, SemanticTurnTranscriptDelta>
{
  private static readonly MAX_PHYSICAL_HOLD_MS = 4000;
  private static readonly LATE_FINAL_DUPLICATE_WINDOW_MS = 2200;

  private controller: TransformStreamDefaultController<SemanticTurnTranscriptDelta> | null = null;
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
  private lastPhysicalSpeechEndedAt = 0;
  private deferredSealPending = false;
  private promotedWords: string[] = [];

  constructor(private readonly options: TurnAccumulatorOptions) {}

  start(controller: TransformStreamDefaultController<SemanticTurnTranscriptDelta>): void {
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
      this.emit({
        delta: '',
        accumulated: pending,
        preview: '',
        isFinal: true,
        timestamp: Date.now(),
      });
    }
    this.controller = null;
  }

  applyDebounceRecommendation(debounceMs: number): void {
    this.pendingDebounceMs = debounceMs;
    if (this.silenceTimer && this.silenceTimerStartTime > 0) {
      const candidate = this.composeCandidate();
      const isPureFiller = isPureHesitationFiller(candidate);
      const anchorTime =
        !this.isPhysicalSpeechActive && this.lastPhysicalSpeechEndedAt > 0 && !isPureFiller
          ? Math.min(this.silenceTimerStartTime, this.lastPhysicalSpeechEndedAt)
          : this.silenceTimerStartTime;
      const elapsed = Date.now() - anchorTime;
      clearTimeout(this.silenceTimer);
      this.silenceTimer = setTimeout(() => this.sealTurn(), Math.max(150, debounceMs - elapsed));
    }
  }

  resetAccumulated(): void {
    this.clearSilenceTimer();
    this.accumulated = '';
    this.preview = '';
    this.lastFinalized = '';
    this.lastSealedAt = 0;
    this.lastPhysicalSpeechEndedAt = 0;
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
      this.lastPhysicalSpeechEndedAt = 0;
      if (this.physicalHoldStartedAt === 0) {
        this.physicalHoldStartedAt = Date.now();
      }
    } else {
      this.physicalHoldStartedAt = 0;
      this.lastPhysicalSpeechEndedAt = Date.now();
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
        `[SemanticTurn] 🔇 Dropping duplicate late final after turn seal (${finalText.length} chars).`,
      );
      this.preview = '';
    } else {
      this.lastFinalized = normalized;
      const delta = (this.accumulated.length > 0 ? ' ' : '') + finalText;
      this.accumulated += delta;
      this.preview = '';
      this.emit({
        delta,
        accumulated: this.accumulated,
        preview: '',
        isFinal: false,
        timestamp: Date.now(),
      });
      this.scheduleSilenceTimer(true);
    }
  }

  private promotePreview(): void {
    const delta = (this.accumulated.length > 0 ? ' ' : '') + this.preview;
    this.accumulated += delta;
    this.promotedWords = splitWords(this.preview).map(normalizeWord);
    this.preview = '';
    this.emit({
      delta,
      accumulated: this.accumulated,
      preview: '',
      isFinal: false,
      timestamp: Date.now(),
    });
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

  private emit(delta: SemanticTurnTranscriptDelta): void {
    const chunk = this.pendingBargeIn ? { ...delta, bargeIn: true } : delta;
    this.pendingBargeIn = false;
    try {
      this.controller?.enqueue(chunk);
    } catch {
      // Ignore closed stream
    }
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
    const priorSilenceMs =
      !this.isPhysicalSpeechActive && this.lastPhysicalSpeechEndedAt > 0
        ? Math.max(0, Date.now() - this.lastPhysicalSpeechEndedAt)
        : 0;
    const rawDebounceMs = isPureFiller
      ? Math.max(this.pendingDebounceMs ?? HESITATION_FILLER_HOLD_MS, HESITATION_FILLER_HOLD_MS)
      : (this.pendingDebounceMs ?? baseDebounce);
    const debounceMs = isPureFiller ? rawDebounceMs : Math.max(250, rawDebounceMs - priorSilenceMs);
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
              `[SemanticTurn] ⚡ Conversational silence confirmed. Sealing turn (${candidate.length} chars)...`,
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
              console.log(`[SemanticTurn] 🔇 Dropping isolated hesitation filler: "${candidate}"`);
            }
            this.accumulated = '';
            this.preview = '';
            this.promotedWords = [];
          }
        }
        this.silenceTimer = null;
        this.silenceTimerStartTime = 0;
        this.lastPhysicalSpeechEndedAt = 0;
        this.pendingDebounceMs = null;
      }
    } else {
      this.silenceTimer = null;
      this.silenceTimerStartTime = 0;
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
