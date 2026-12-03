import { Capability, type Signal } from '@christian-marino-alvarez/uca-core';
import {
  DEFAULT_LANG,
  DEFAULT_PITCH,
  DEFAULT_PREFERRED_VOICE,
  DEFAULT_RATE,
  DEFAULT_VOLUME,
  MAX_PHRASE_LENGTH_CHARS,
  MIN_PHRASE_LENGTH_CHARS,
  OFFSCREEN_CAPABILITY_ID,
  WATCHDOG_INTERVAL_MS,
  SignalType,
  __OFFSCREEN_REASONS__,
} from '../constants.mts';
import type {
  VoiceDescriptor,
  WebSpeechBody,
  WebSpeechConfig,
  WebSpeechErrorPayload,
  WebSpeechPausedPayload,
  WebSpeechResumedPayload,
  WebSpeechSetupCompletedPayload,
  WebSpeechSetupPayload,
  WebSpeechSpeakPayload,
  WebSpeechSpokenPayload,
  WebSpeechStoppedPayload,
  WebSpeechStreamPayload,
  WebSpeechSuitabilityPayload,
  WebSpeechVoicesResultPayload,
} from '../types.mts';

const NOVELTY_OR_ROBOTIC_REGEX =
  /bad news|bahh|bells|boing|cellos|deranged|good news|hysterical|pipe organ|trinoids|whisper|zarvox|albert|fred|junior|kathy|ralph|bubbles|organ|compact/i;

const GOOGLE_ADVANCED_REGEX =
  /google|wavenet|neural2|journey|studio/i;

const ENHANCED_REGEX =
  /enhanced|premium|neural|natural|siri|mejorada|alta calidad/i;

const NETWORK_REGEX =
  /google|online|network/i;

export interface PhraseExtractionResult {
  phrases: string[];
  remaining: string;
}

interface WebSpeechRuntime {
  config: WebSpeechConfig;
  selectedVoice?: VoiceDescriptor;
  nativeVoice?: SpeechSynthesisVoice;
  activeUtterances: Set<SpeechSynthesisUtterance>;
  isManuallyPaused: boolean;
  watchdogTimer?: ReturnType<typeof setInterval>;
  activeStreamAbortController?: AbortController;
}

const WEB_SPEECH_RUNTIME = new WeakMap<OffscreenWebSpeech, WebSpeechRuntime>();

function getWebSpeechRuntime(instance: OffscreenWebSpeech): WebSpeechRuntime {
  let rt = WEB_SPEECH_RUNTIME.get(instance);
  if (!rt) {
    rt = {
      config: {
        lang: DEFAULT_LANG,
        preferredVoice: DEFAULT_PREFERRED_VOICE,
        rate: DEFAULT_RATE,
        pitch: DEFAULT_PITCH,
        volume: DEFAULT_VOLUME,
      },
      activeUtterances: new Set<SpeechSynthesisUtterance>(),
      isManuallyPaused: false,
    };
    WEB_SPEECH_RUNTIME.set(instance, rt);
  }
  return rt;
}

export class OffscreenWebSpeech extends Capability<WebSpeechBody> {
  public static readonly __ID__: string = OFFSCREEN_CAPABILITY_ID;
  public static readonly __OFFSCREEN_REASONS__ = __OFFSCREEN_REASONS__;

  public static override disposition = {
    aim: {
      description:
        'Sintetizar voz hablada nativa mediante Web Speech API procesando streams de texto en tiempo real con selección de voces de alta calidad en Offscreen',
      body: {
        configured: false,
        lang: DEFAULT_LANG,
        rate: DEFAULT_RATE,
        pitch: DEFAULT_PITCH,
        volume: DEFAULT_VOLUME,
        speaking: false,
        paused: false,
        queueLength: 0,
      } as WebSpeechBody,
    },
    inputs: [
      {
        signal: SignalType.SETUP,
        type: SignalType.SETUP,
        handler: OffscreenWebSpeech.prototype.handleSetup,
      },
      {
        signal: SignalType.STREAM,
        type: SignalType.STREAM,
        handler: OffscreenWebSpeech.prototype.handleStream,
      },
      {
        signal: SignalType.SPEAK,
        type: SignalType.SPEAK,
        handler: OffscreenWebSpeech.prototype.handleSpeak,
      },
      {
        signal: SignalType.STOP,
        type: SignalType.STOP,
        handler: OffscreenWebSpeech.prototype.handleStop,
      },
      {
        signal: SignalType.PAUSE,
        type: SignalType.PAUSE,
        handler: OffscreenWebSpeech.prototype.handlePause,
      },
      {
        signal: SignalType.RESUME,
        type: SignalType.RESUME,
        handler: OffscreenWebSpeech.prototype.handleResume,
      },
      {
        signal: SignalType.VOICES,
        type: SignalType.VOICES,
        handler: OffscreenWebSpeech.prototype.handleVoices,
      },
      {
        signal: SignalType.CHECK_SUITABILITY,
        type: SignalType.CHECK_SUITABILITY,
        handler: OffscreenWebSpeech.prototype.handleCheckSuitability,
      },
    ],
    outputs: [
      { signal: SignalType.SETUP_COMPLETED, type: SignalType.SETUP_COMPLETED },
      { signal: SignalType.SUITABILITY, type: SignalType.SUITABILITY },
      { signal: SignalType.VOICES_RESULT, type: SignalType.VOICES_RESULT },
      { signal: SignalType.SPOKEN, type: SignalType.SPOKEN },
      { signal: SignalType.STOPPED, type: SignalType.STOPPED },
      { signal: SignalType.PAUSED, type: SignalType.PAUSED },
      { signal: SignalType.RESUMED, type: SignalType.RESUMED },
      { signal: SignalType.STARTED, type: SignalType.STARTED },
      { signal: SignalType.ERROR, type: SignalType.ERROR },
    ],
    reactTo: [
      SignalType.SETUP,
      SignalType.STREAM,
      SignalType.SPEAK,
      SignalType.STOP,
      SignalType.PAUSE,
      SignalType.RESUME,
      SignalType.VOICES,
      SignalType.CHECK_SUITABILITY,
    ],
  };

  public constructor(id: string = OFFSCREEN_CAPABILITY_ID) {
    super(id);
  }

  protected override onInnervated(): void {
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      this.loadSystemVoices().catch(() => {});
    }
  }

  protected override onDenervated(): void {
    this.cancelAll();
  }

  // --------------------------------------------------
  // Port Handlers (Strict Invariant: 1 Handler = 1 Pulse)
  // --------------------------------------------------

  /**
   * Configures synthesis settings and checks available system voices,
   * prioritizing enhanced / high-quality voices.
   * Emits exactly 1 pulse: SETUP_COMPLETED (or ERROR).
   */
  public async handleSetup(signal: Signal): Promise<void> {
    const rt = getWebSpeechRuntime(this);
    try {
      const payload = Capability.extractPayload<WebSpeechSetupPayload>(signal.value) ?? {};
      const targetLang = payload.lang ?? rt.config.lang ?? DEFAULT_LANG;
      const preferredVoice = payload.preferredVoice ?? rt.config.preferredVoice;

      rt.config = {
        preferredVoice,
        lang: targetLang,
        rate: payload.rate ?? rt.config.rate ?? DEFAULT_RATE,
        pitch: payload.pitch ?? rt.config.pitch ?? DEFAULT_PITCH,
        volume: payload.volume ?? rt.config.volume ?? DEFAULT_VOLUME,
        localOnly: payload.localOnly ?? rt.config.localOnly ?? false,
      };

      const systemVoices = await this.loadSystemVoices();
      const selection = this.selectBestVoice(systemVoices, targetLang, preferredVoice);

      rt.selectedVoice = selection.selectedVoice;
      rt.nativeVoice = selection.nativeVoice;

      const response: WebSpeechSetupCompletedPayload = {
        selectedVoice: rt.selectedVoice,
        lang: rt.config.lang!,
        rate: rt.config.rate!,
        pitch: rt.config.pitch!,
        volume: rt.config.volume!,
        totalVoicesAvailable: systemVoices.length,
      };

      this.pulse(SignalType.SETUP_COMPLETED, response);
    } catch (error) {
      this.emitError(error, 'SETUP_FAILED');
    }
  }

  /**
   * Consumes an incoming ReadableStream of text chunks via TransformStream and WritableStream.
   * Transforms raw chunks into speakable phrases and writes them sequentially into speech synthesis.
   * Emits exactly 1 pulse: SPOKEN (or ERROR) when the full stream completes.
   */
  public async handleStream(signal: Signal): Promise<void> {
    const rt = getWebSpeechRuntime(this);
    try {
      const rawPayload = Capability.extractPayload<WebSpeechStreamPayload | ReadableStream<string>>(
        signal.value
      );

      const stream =
        rawPayload instanceof ReadableStream
          ? rawPayload
          : rawPayload && 'stream' in rawPayload
            ? rawPayload.stream
            : undefined;

      if (!stream) {
        throw new Error('ReadableStream not provided in stream payload');
      }

      if (rt.activeStreamAbortController) {
        rt.activeStreamAbortController.abort();
      }
      const abortController = new AbortController();
      rt.activeStreamAbortController = abortController;

      const streamStartTime = Date.now();
      let fullAccumulatedText = '';

      const phraseTransform = this.createPhraseTransformStream();
      const speechWritable = this.createSpeechWritableStream((phrase) => {
        fullAccumulatedText += (fullAccumulatedText.length > 0 ? ' ' : '') + phrase;
      });

      await stream
        .pipeThrough(phraseTransform, { signal: abortController.signal })
        .pipeTo(speechWritable, { signal: abortController.signal });

      const spokenPayload: WebSpeechSpokenPayload = {
        text: fullAccumulatedText,
        voice: rt.nativeVoice?.name ?? rt.selectedVoice?.name,
        lang: rt.config.lang!,
        durationMs: Date.now() - streamStartTime,
        timestamp: Date.now(),
      };

      this.pulse(SignalType.SPOKEN, spokenPayload);
    } catch (error: any) {
      if (
        error?.name === 'AbortError' ||
        error?.message?.includes('aborted') ||
        error?.message?.includes('abort')
      ) {
        console.log('[OffscreenWebSpeech] ⏹️ Stream de voz finalizado o abortado limpiamente.');
      } else {
        this.emitError(error, 'STREAM_FAILED');
      }
    }
  }

  /**
   * Speaks a discrete text directly.
   * Emits exactly 1 pulse: SPOKEN (or ERROR).
   */
  public async handleSpeak(signal: Signal): Promise<void> {
    try {
      const payload = Capability.extractPayload<WebSpeechSpeakPayload>(signal.value);
      if (!payload || !payload.text || payload.text.trim().length === 0) {
        throw new Error('Text payload is required for speak');
      }

      if (!payload.enqueue) {
        this.cancelAll();
      }

      const spokenResult = await this.playPhrase(payload.text, {
        lang: payload.lang,
        rate: payload.rate,
        pitch: payload.pitch,
        volume: payload.volume,
        voice: payload.voice,
      });

      this.pulse(SignalType.SPOKEN, spokenResult);
    } catch (error) {
      this.emitError(error, 'SPEAK_FAILED');
    }
  }

  /**
   * Stops playback immediately, clears queues and cancels any ongoing stream.
   * Emits exactly 1 pulse: STOPPED.
   */
  public handleStop(_signal: Signal): void {
    this.cancelAll();
    const stoppedPayload: WebSpeechStoppedPayload = {
      timestamp: Date.now(),
    };
    this.pulse(SignalType.STOPPED, stoppedPayload);
  }

  /**
   * Pauses current playback.
   * Emits exactly 1 pulse: PAUSED.
   */
  public handlePause(_signal: Signal): void {
    const rt = getWebSpeechRuntime(this);
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.pause();
    }
    rt.isManuallyPaused = true;
    const pausedPayload: WebSpeechPausedPayload = {
      timestamp: Date.now(),
    };
    this.pulse(SignalType.PAUSED, pausedPayload);
  }

  /**
   * Resumes paused playback.
   * Emits exactly 1 pulse: RESUMED.
   */
  public handleResume(_signal: Signal): void {
    const rt = getWebSpeechRuntime(this);
    rt.isManuallyPaused = false;
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.resume();
    }
    const resumedPayload: WebSpeechResumedPayload = {
      timestamp: Date.now(),
    };
    this.pulse(SignalType.RESUMED, resumedPayload);
  }

  /**
   * Queries and returns system voices ranked by quality.
   * Emits exactly 1 pulse: VOICES_RESULT (or ERROR).
   */
  public async handleVoices(signal: Signal): Promise<void> {
    const rt = getWebSpeechRuntime(this);
    try {
      const payload = Capability.extractPayload<{ lang?: string; preferredVoice?: string }>(
        signal.value
      );
      const targetLang = payload?.lang ?? rt.config.lang ?? DEFAULT_LANG;
      const preferred = payload?.preferredVoice ?? rt.config.preferredVoice;

      const systemVoices = await this.loadSystemVoices();
      const selection = this.selectBestVoice(systemVoices, targetLang, preferred);

      const response: WebSpeechVoicesResultPayload = {
        voices: selection.rankedVoices,
        selectedVoice: selection.selectedVoice,
      };

      this.pulse(SignalType.VOICES_RESULT, response);
    } catch (error) {
      this.emitError(error, 'VOICES_QUERY_FAILED');
    }
  }

  /**
   * Checks browser suitability for SpeechSynthesis and available voices.
   * Emits exactly 1 pulse: SUITABILITY (or ERROR).
   */
  public async handleCheckSuitability(_signal: Signal): Promise<void> {
    const rt = getWebSpeechRuntime(this);
    try {
      const supported =
        typeof window !== 'undefined' &&
        'speechSynthesis' in window &&
        'SpeechSynthesisUtterance' in window;

      let totalVoices = 0;
      let enhancedVoices = 0;
      let bestVoice: VoiceDescriptor | undefined;

      if (supported) {
        const voices = await this.loadSystemVoices();
        totalVoices = voices.length;
        const selection = this.selectBestVoice(voices, rt.config.lang ?? DEFAULT_LANG);
        bestVoice = selection.selectedVoice;
        enhancedVoices = selection.rankedVoices.filter((v) => v.isEnhanced).length;
      }

      const payload: WebSpeechSuitabilityPayload = {
        supported,
        totalVoices,
        enhancedVoices,
        bestVoice,
      };

      this.pulse(SignalType.SUITABILITY, payload);
    } catch (error) {
      this.emitError(error, 'SUITABILITY_CHECK_FAILED');
    }
  }

  // --------------------------------------------------
  // Web Streams Pipeline: TransformStream & WritableStream
  // --------------------------------------------------

  /**
   * Creates a TransformStream that takes incoming text chunks, accumulates them,
   * and enqueues reproducible speakable phrases downstream.
   */
  public createPhraseTransformStream(): TransformStream<string, string> {
    let buffer = '';
    return new TransformStream<string, string>({
      transform: (chunk, controller) => {
        if (!chunk || typeof chunk !== 'string') return;
        buffer += chunk;
        const { phrases, remaining } = this.extractSpeakablePhrases(buffer, false);
        buffer = remaining;
        for (const phrase of phrases) {
          controller.enqueue(phrase);
        }
      },
      flush: (controller) => {
        const { phrases } = this.extractSpeakablePhrases(buffer, true);
        for (const phrase of phrases) {
          controller.enqueue(phrase);
        }
        buffer = '';
      },
    });
  }

  /**
   * Creates a WritableStream that receives speakable phrases and plays them
   * sequentially with SpeechSynthesisUtterance, naturally respecting backpressure.
   */
  public createSpeechWritableStream(
    onPhraseSpoken?: (phrase: string) => void
  ): WritableStream<string> {
    return new WritableStream<string>({
      write: async (phrase) => {
        await this.playPhrase(phrase);
        onPhraseSpoken?.(phrase);
      },
    });
  }

  // --------------------------------------------------
  // Reproducible Phrase Chunker
  // --------------------------------------------------

  public extractSpeakablePhrases(
    buffer: string,
    isFinal: boolean = false
  ): PhraseExtractionResult {
    const phrases: string[] = [];
    let remaining = buffer;

    while (remaining.length > 0) {
      const sentenceStep = this.tryConsumeSentencePhrase(remaining, isFinal);
      if (sentenceStep.status === 'consumed' && sentenceStep.phrase) {
        phrases.push(sentenceStep.phrase);
        remaining = sentenceStep.nextRemaining;
        continue;
      }
      if (sentenceStep.status === 'wait') {
        break;
      }

      const clauseStep = this.tryConsumeClausePhrase(remaining);
      if (clauseStep) {
        phrases.push(clauseStep.phrase);
        remaining = clauseStep.nextRemaining;
        continue;
      }

      const fallbackStep = this.tryConsumeWhitespacePhrase(remaining);
      if (fallbackStep) {
        phrases.push(fallbackStep.phrase);
        remaining = fallbackStep.nextRemaining;
        continue;
      }

      break;
    }

    const finalChunk = isFinal ? remaining.trim() : '';
    if (finalChunk.length > 0) {
      phrases.push(finalChunk);
      remaining = '';
    }

    return { phrases, remaining };
  }

  private tryConsumeSentencePhrase(
    remaining: string,
    isFinal: boolean
  ): { status: 'consumed' | 'wait' | 'none'; phrase?: string; nextRemaining: string } {
    let result: { status: 'consumed' | 'wait' | 'none'; phrase?: string; nextRemaining: string } = {
      status: 'none',
      nextRemaining: remaining,
    };
    const sentenceMatch = remaining.match(/^([\s\S]*?[.!?])(?:\s+|$)([\s\S]*)$/);
    const candidate = sentenceMatch ? sentenceMatch[1].trim() : '';
    const rest = sentenceMatch ? sentenceMatch[2] : '';

    if (candidate.length > 0 && candidate.length < 18 && rest.length > 0 && !isFinal) {
      result = this.tryConsumeShortSentenceCombo(candidate, rest, remaining);
    } else if (candidate.length > 0) {
      result = { status: 'consumed', phrase: candidate, nextRemaining: rest };
    }

    return result;
  }

  private tryConsumeShortSentenceCombo(
    candidate: string,
    rest: string,
    remaining: string
  ): { status: 'consumed' | 'wait'; phrase?: string; nextRemaining: string } {
    let result: { status: 'consumed' | 'wait'; phrase?: string; nextRemaining: string } = {
      status: 'wait',
      nextRemaining: remaining,
    };
    const nextMatch = rest.match(/^([\s\S]*?[.!?])(?:\s+|$)([\s\S]*)$/);
    if (nextMatch) {
      result = {
        status: 'consumed',
        phrase: `${candidate} ${nextMatch[1].trim()}`,
        nextRemaining: nextMatch[2],
      };
    }
    return result;
  }

  private tryConsumeClausePhrase(
    remaining: string
  ): { phrase: string; nextRemaining: string } | null {
    let result: { phrase: string; nextRemaining: string } | null = null;
    const clauseMatch = remaining.length >= MIN_PHRASE_LENGTH_CHARS
      ? remaining.match(/^([\s\S]*?[,;:\n])(?:\s+)([\s\S]*)$/)
      : null;
    const candidate = clauseMatch ? clauseMatch[1].trim() : '';
    if (clauseMatch && candidate.length >= MIN_PHRASE_LENGTH_CHARS / 2) {
      result = { phrase: candidate, nextRemaining: clauseMatch[2] };
    }
    return result;
  }

  private tryConsumeWhitespacePhrase(
    remaining: string
  ): { phrase: string; nextRemaining: string } | null {
    let result: { phrase: string; nextRemaining: string } | null = null;
    const spaceIdx = remaining.length >= MAX_PHRASE_LENGTH_CHARS
      ? remaining.lastIndexOf(' ', MAX_PHRASE_LENGTH_CHARS)
      : -1;
    const candidate = spaceIdx > MIN_PHRASE_LENGTH_CHARS ? remaining.slice(0, spaceIdx).trim() : '';
    if (candidate.length > 0) {
      result = { phrase: candidate, nextRemaining: remaining.slice(spaceIdx + 1) };
    }
    return result;
  }

  // --------------------------------------------------
  // Voice Evaluation & Prioritization
  // --------------------------------------------------

  public scoreVoice(
    voice: SpeechSynthesisVoice,
    targetLang: string = DEFAULT_LANG,
    preferredVoice?: string
  ): { score: number; isEnhanced: boolean } {
    const rt = getWebSpeechRuntime(this);
    let score = 0;
    const name = voice.name.toLowerCase();
    const uri = (voice.voiceURI || '').toLowerCase();
    const voiceLang = voice.lang.toLowerCase().replace('_', '-');
    const target = targetLang.toLowerCase().replace('_', '-');
    const targetPrefix = target.split('-')[0];

    const isGoogle = GOOGLE_ADVANCED_REGEX.test(name) || GOOGLE_ADVANCED_REGEX.test(uri);
    const isEnhancedTier = ENHANCED_REGEX.test(name) || ENHANCED_REGEX.test(uri);
    const isEnhanced = isGoogle || isEnhancedTier;

    // 1. Preferencia explícita o por defecto (Google)
    const pref = preferredVoice || rt.config.preferredVoice;
    if (pref && (name.includes(pref.toLowerCase()) || uri.includes(pref.toLowerCase()))) {
      score += 1000;
    }

    // 2. Prioridad máxima para voces avanzadas/red de Google (menos robóticas, solo si no forzamos localOnly)
    if (isGoogle && !rt.config.localOnly) {
      score += 600;
    }

    // 3. Voces mejoradas del sistema operativo (Siri / Neural / Premium)
    if (isEnhancedTier) {
      score += 450;
    }

    // 4. Coincidencia de idioma
    if (voiceLang === target) {
      score += 300;
    } else if (voiceLang.startsWith(targetPrefix)) {
      score += 180;
    } else {
      score -= 500;
    }

    // 5. Penalizar severamente voces robóticas / novedades de macOS
    if (NOVELTY_OR_ROBOTIC_REGEX.test(name)) {
      score -= 800;
    }

    // 6-7. Ajuste por voz local no mejorada vs voz remota/red
    score += this.computeVoiceServiceScoreAdjustment(
      voice.localService,
      isEnhancedTier,
      Boolean(rt.config.localOnly)
    );

    if (voice.default) {
      score += 50;
    }

    return { score, isEnhanced };
  }

  private computeVoiceServiceScoreAdjustment(
    localService: boolean,
    isEnhancedTier: boolean,
    localOnly: boolean
  ): number {
    let delta = 0;
    if (localService && !isEnhancedTier) {
      delta -= 300;
    } else if (!localService) {
      delta += localOnly ? -5000 : 200;
    }
    return delta;
  }

  public toVoiceDescriptor(
    voice: SpeechSynthesisVoice,
    targetLang: string = DEFAULT_LANG,
    preferredVoice?: string
  ): VoiceDescriptor {
    const { score, isEnhanced } = this.scoreVoice(voice, targetLang, preferredVoice);
    return {
      name: voice.name,
      lang: voice.lang,
      default: voice.default,
      localService: voice.localService,
      voiceURI: voice.voiceURI,
      score,
      isEnhanced,
    };
  }

  public async loadSystemVoices(timeoutMs: number = 800): Promise<SpeechSynthesisVoice[]> {
    let result: SpeechSynthesisVoice[] = [];
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      const immediate = window.speechSynthesis.getVoices();
      result =
        immediate && immediate.length > 0
          ? immediate
          : await this.waitForSystemVoicesChanged(timeoutMs);
    }
    return result;
  }

  private waitForSystemVoicesChanged(timeoutMs: number): Promise<SpeechSynthesisVoice[]> {
    return new Promise<SpeechSynthesisVoice[]>((resolve) => {
      let resolved = false;
      const cleanup = () => {
        if (window.speechSynthesis) {
          window.speechSynthesis.onvoiceschanged = null;
        }
      };

      const timer = setTimeout(() => {
        if (!resolved) {
          resolved = true;
          cleanup();
          resolve(window.speechSynthesis?.getVoices() ?? []);
        }
      }, timeoutMs);

      window.speechSynthesis.onvoiceschanged = () => {
        if (!resolved) {
          resolved = true;
          clearTimeout(timer);
          const voices = window.speechSynthesis?.getVoices() ?? [];
          cleanup();
          resolve(voices);
        }
      };
    });
  }

  public selectBestVoice(
    voices: SpeechSynthesisVoice[],
    targetLang: string = DEFAULT_LANG,
    preferredVoice?: string
  ): {
    selectedVoice?: VoiceDescriptor;
    rankedVoices: VoiceDescriptor[];
    nativeVoice?: SpeechSynthesisVoice;
  } {
    let outcome: {
      selectedVoice?: VoiceDescriptor;
      rankedVoices: VoiceDescriptor[];
      nativeVoice?: SpeechSynthesisVoice;
    } = { rankedVoices: [] };

    if (voices && voices.length > 0) {
      const rt = getWebSpeechRuntime(this);
      const candidates = this.resolveCandidateVoices(voices, Boolean(rt.config.localOnly));

      const descriptors = candidates.map((v) => this.toVoiceDescriptor(v, targetLang, preferredVoice));
      const rankedIndices = descriptors
        .map((d, index) => ({ descriptor: d, index }))
        .sort((a, b) => b.descriptor.score - a.descriptor.score);

      const best = rankedIndices[0];
      outcome = {
        selectedVoice: best ? best.descriptor : undefined,
        rankedVoices: rankedIndices.map((item) => item.descriptor),
        nativeVoice: best ? candidates[best.index] : undefined,
      };
    }

    return outcome;
  }

  private resolveCandidateVoices(
    voices: SpeechSynthesisVoice[],
    localOnly: boolean
  ): SpeechSynthesisVoice[] {
    const localCandidates = localOnly ? voices.filter((v) => v.localService) : [];
    const candidates = localCandidates.length > 0 ? localCandidates : voices;
    return candidates;
  }

  // --------------------------------------------------
  // Text Sanitization for Speech Synthesis
  // --------------------------------------------------

  public sanitizeForSpeech(text: string): string {
    return text
      // Eliminar emojis y pictogramas Unicode
      .replace(
        /[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F700}-\u{1F77F}\u{1F780}-\u{1F7FF}\u{1F800}-\u{1F8FF}\u{1F900}-\u{1F9FF}\u{1FA00}-\u{1FA6F}\u{1FA70}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu,
        ''
      )
      // Eliminar formato Markdown: negritas, cursivas, encabezados, backticks, tachado
      .replace(/[*_#`~]/g, '')
      // Eliminar acotaciones, notas o traducciones incidentales entre paréntesis (completas o sin cerrar al final del chunk)
      .replace(/\s*\([^)]*(?:\)|$)/g, '')
      // Eliminar corchetes, llaves y barras
      .replace(/[[\]{}\\]/g, '')
      // Limpiar viñetas o guiones de lista sueltos
      .replace(/(?:^|\s+)[\-•·–—]+(?:\s+|$)/g, ' ')
      // Normalizar espacios múltiples
      .replace(/\s+/g, ' ')
      .trim();
  }

  // --------------------------------------------------
  // Direct Phrase Playback (Pure execution, zero pulses)
  // --------------------------------------------------

  protected playPhrase(
    text: string,
    overrides?: {
      lang?: string;
      rate?: number;
      pitch?: number;
      volume?: number;
      voice?: string;
    }
  ): Promise<WebSpeechSpokenPayload> {
    const rt = getWebSpeechRuntime(this);
    return new Promise<WebSpeechSpokenPayload>((resolve, reject) => {
      const sanitized = this.sanitizeForSpeech(text);
      const trimmed = sanitized;
      if (trimmed.length === 0) {
        resolve({
          text: '',
          lang: rt.config.lang ?? DEFAULT_LANG,
          durationMs: 0,
          timestamp: Date.now(),
        });
        return;
      }

      if (typeof window === 'undefined' || !window.speechSynthesis) {
        resolve({
          text: trimmed,
          lang: rt.config.lang ?? DEFAULT_LANG,
          durationMs: 0,
          timestamp: Date.now(),
        });
        return;
      }

      const utterance = new SpeechSynthesisUtterance(trimmed);
      const lang = overrides?.lang ?? rt.config.lang ?? DEFAULT_LANG;
      utterance.lang = lang;
      utterance.rate = overrides?.rate ?? rt.config.rate ?? DEFAULT_RATE;
      utterance.pitch = overrides?.pitch ?? rt.config.pitch ?? DEFAULT_PITCH;
      utterance.volume = overrides?.volume ?? rt.config.volume ?? DEFAULT_VOLUME;

      if (!rt.nativeVoice && typeof window !== 'undefined' && window.speechSynthesis) {
        const availableVoices = window.speechSynthesis.getVoices();
        if (availableVoices.length > 0) {
          const selection = this.selectBestVoice(availableVoices, lang);
          rt.nativeVoice = selection.nativeVoice;
          rt.selectedVoice = selection.selectedVoice;
        }
      }

      if (rt.nativeVoice) {
        utterance.voice = rt.nativeVoice;
      }

      rt.activeUtterances.add(utterance);
      this.startWatchdog();

      const startTime = Date.now();

      utterance.onstart = () => {
        console.log(`[OffscreenWebSpeech] 🔊 Locución iniciada con voz '${utterance.voice?.name ?? 'sistema'}' (${utterance.lang}):`, trimmed.slice(0, 50));
      };

      utterance.onend = () => {
        rt.activeUtterances.delete(utterance);
        if (rt.activeUtterances.size === 0) {
          this.stopWatchdog();
        }
        resolve({
          text: trimmed,
          voice: utterance.voice?.name ?? rt.selectedVoice?.name,
          lang: utterance.lang,
          durationMs: Date.now() - startTime,
          timestamp: Date.now(),
        });
      };

      utterance.onerror = (event: SpeechSynthesisErrorEvent) => {
        rt.activeUtterances.delete(utterance);
        if (rt.activeUtterances.size === 0) {
          this.stopWatchdog();
        }
        if (event.error === 'canceled' || event.error === 'interrupted') {
          resolve({
            text: trimmed,
            voice: utterance.voice?.name ?? rt.selectedVoice?.name,
            lang: utterance.lang,
            durationMs: Date.now() - startTime,
            timestamp: Date.now(),
          });
          return;
        }

        console.warn(
          `[OffscreenWebSpeech] ⚠️ Error en locución ('${event.error}') con voz '${utterance.voice?.name ?? 'desconocida'}': "${trimmed.slice(0, 50)}"`
        );

        // Si falló una voz remota en red (ej: Google español con error 'network' o 'synthesis-failed'),
        // reintentar inmediatamente con una voz local offline del sistema operativo
        if (utterance.voice && !utterance.voice.localService) {
          const availableVoices = window.speechSynthesis.getVoices();
          const targetPrefix = lang.split('-')[0].toLowerCase();
          const fallbackLocalVoice = availableVoices.find(
            (v) =>
              v.localService &&
              v.lang.toLowerCase().startsWith(targetPrefix) &&
              !NOVELTY_OR_ROBOTIC_REGEX.test(v.name.toLowerCase())
          );

          if (fallbackLocalVoice) {
            console.log(
              `[OffscreenWebSpeech] 🔄 Conmutando a voz local del sistema: '${fallbackLocalVoice.name}' (${fallbackLocalVoice.lang})`
            );
            rt.nativeVoice = fallbackLocalVoice;
            rt.selectedVoice = this.toVoiceDescriptor(fallbackLocalVoice, lang);
            const retryUtterance = new SpeechSynthesisUtterance(trimmed);
            retryUtterance.voice = fallbackLocalVoice;
            retryUtterance.lang = fallbackLocalVoice.lang;
            retryUtterance.rate = utterance.rate;
            retryUtterance.pitch = utterance.pitch;
            retryUtterance.volume = utterance.volume;

            retryUtterance.onstart = () => {
              console.log(
                `[OffscreenWebSpeech] 🔊 Locución fallback iniciada con voz '${fallbackLocalVoice.name}':`,
                trimmed.slice(0, 50)
              );
            };
            retryUtterance.onend = () => {
              rt.activeUtterances.delete(retryUtterance);
              if (rt.activeUtterances.size === 0) this.stopWatchdog();
              resolve({
                text: trimmed,
                voice: fallbackLocalVoice.name,
                lang: fallbackLocalVoice.lang,
                durationMs: Date.now() - startTime,
                timestamp: Date.now(),
              });
            };
            retryUtterance.onerror = (retryEvent) => {
              rt.activeUtterances.delete(retryUtterance);
              if (rt.activeUtterances.size === 0) this.stopWatchdog();
              console.warn(
                `[OffscreenWebSpeech] ⚠️ Error en voz fallback local ('${retryEvent.error}'):`,
                trimmed.slice(0, 50)
              );
              // Resolver de forma segura para no interrumpir el pipeline del stream
              resolve({
                text: trimmed,
                voice: fallbackLocalVoice.name,
                lang: fallbackLocalVoice.lang,
                durationMs: Date.now() - startTime,
                timestamp: Date.now(),
              });
            };

            rt.activeUtterances.add(retryUtterance);
            try {
              window.speechSynthesis.speak(retryUtterance);
              return;
            } catch (err) {
              console.warn('[OffscreenWebSpeech] ⚠️ Excepción al hablar con voz fallback:', err);
            }
          }
        }

        // Si no hay voz local disponible o el error fue irrecuperable, resolver de forma segura para no tumbar el stream
        resolve({
          text: trimmed,
          voice: utterance.voice?.name ?? rt.selectedVoice?.name,
          lang: utterance.lang,
          durationMs: Date.now() - startTime,
          timestamp: Date.now(),
        });
      };

      window.speechSynthesis.speak(utterance);

      // Desatascar cola de Chromium si se encuentra en pausa espuria
      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
      }
    });
  }

  // --------------------------------------------------
  // Chromium Bug Protections & Cleanups
  // --------------------------------------------------

  protected startWatchdog(): void {
    const rt = getWebSpeechRuntime(this);
    if (!rt.watchdogTimer) {
      rt.watchdogTimer = setInterval(() => {
        if (
          typeof window !== 'undefined' &&
          window.speechSynthesis &&
          window.speechSynthesis.speaking &&
          window.speechSynthesis.paused &&
          !rt.isManuallyPaused
        ) {
          window.speechSynthesis.resume();
        }
      }, WATCHDOG_INTERVAL_MS);
    }
  }

  protected stopWatchdog(): void {
    const rt = getWebSpeechRuntime(this);
    if (rt.watchdogTimer) {
      clearInterval(rt.watchdogTimer);
      rt.watchdogTimer = undefined;
    }
  }

  protected cancelAll(): void {
    const rt = getWebSpeechRuntime(this);
    if (rt.activeStreamAbortController) {
      rt.activeStreamAbortController.abort();
      rt.activeStreamAbortController = undefined;
    }

    rt.isManuallyPaused = false;
    this.stopWatchdog();

    if (typeof window !== 'undefined' && window.speechSynthesis && window.speechSynthesis.speaking) {
      window.speechSynthesis.cancel();
    }
    rt.activeUtterances.clear();
  }

  protected emitError(err: unknown, code?: string, text?: string): void {
    const errorPayload: WebSpeechErrorPayload = {
      error: err instanceof Error ? err.message : String(err),
      code,
      text,
    };
    this.pulse(SignalType.ERROR, errorPayload);
  }
}

export { OffscreenWebSpeech as WebSpeech };
export { SignalType } from '../constants.mts';
export * from '../types.mts';
export * from '../schema.mts';
export default OffscreenWebSpeech;
