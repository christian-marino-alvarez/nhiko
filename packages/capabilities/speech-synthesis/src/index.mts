import { Capability, type Disposition, type Signal } from '@extensio/uca/core';
import {
  __ID__,
  AIM,
  DEFAULT_LANGUAGE,
  DEFAULT_PITCH,
  DEFAULT_RATE,
  DEFAULT_VOLUME,
  ENHANCED_VOICE_TOKENS,
  FEMALE_VOICE_KEYWORDS,
  GOOGLE_VOICE_TOKENS,
  MALE_VOICE_KEYWORDS_BY_LOCALE,
  ROBOTIC_VOICE_TOKENS,
} from './constants.mts';
import {
  errorPayloadSchema,
  speakPayloadSchema,
  statusPayloadSchema,
  stopPayloadSchema,
  streamPayloadSchema,
} from './schema.mts';
import {
  DataType,
  SignalType,
  type Body,
  type SpeakPayload,
  type StreamPayload,
} from './types.mts';

interface SpeechSynthesisRuntimeOptions {
  readonly lang: string;
  readonly rate: number;
  readonly pitch: number;
  readonly volume: number;
}

class SpeechSynthesisRuntime {
  private static voicesReadyPromise?: Promise<SpeechSynthesisVoice[]>;
  private static readonly activeUtterances = new Set<SpeechSynthesisUtterance>();

  private static resolveSynth(): SpeechSynthesis | undefined {
    const scope = globalThis as typeof globalThis & {
      speechSynthesis?: SpeechSynthesis;
    };
    return scope.speechSynthesis;
  }

  public static resolveBrowserLanguage(preferredLang?: string): string {
    const trimmedPreferred = preferredLang?.trim() ?? '';
    const nav = globalThis.navigator as Navigator | undefined;
    const browserPrimary =
      nav?.language?.trim() ||
      nav?.languages?.find((item) => Boolean(item?.trim()))?.trim() ||
      DEFAULT_LANGUAGE;
    return trimmedPreferred || browserPrimary;
  }

  public static isSupported(): boolean {
    return (
      Boolean(SpeechSynthesisRuntime.resolveSynth()) &&
      typeof SpeechSynthesisUtterance !== 'undefined'
    );
  }

  public static ensureVoicesLoaded(): Promise<SpeechSynthesisVoice[]> {
    const synth = SpeechSynthesisRuntime.resolveSynth();
    let resultPromise: Promise<SpeechSynthesisVoice[]>;

    if (!synth) {
      resultPromise = Promise.resolve([]);
    } else {
      const currentVoices = synth.getVoices();
      if (currentVoices.length > 0) {
        resultPromise = Promise.resolve(currentVoices);
      } else if (SpeechSynthesisRuntime.voicesReadyPromise) {
        resultPromise = SpeechSynthesisRuntime.voicesReadyPromise;
      } else {
        const pending = new Promise<SpeechSynthesisVoice[]>((resolve) => {
          let settled = false;
          const finish = () => {
            if (!settled) {
              settled = true;
              resolve(synth.getVoices());
            }
          };
          const timer = setTimeout(finish, 600);
          const onVoicesChanged = () => {
            clearTimeout(timer);
            try {
              synth.removeEventListener?.('voiceschanged', onVoicesChanged);
            } catch {
              // Ignore removeEventListener errors
            }
            finish();
          };
          if (typeof synth.addEventListener === 'function') {
            synth.addEventListener('voiceschanged', onVoicesChanged);
          } else {
            synth.onvoiceschanged = onVoicesChanged;
          }
        }).finally(() => {
          SpeechSynthesisRuntime.voicesReadyPromise = undefined;
        });

        SpeechSynthesisRuntime.voicesReadyPromise = pending;
        resultPromise = pending;
      }
    }

    return resultPromise;
  }

  private static containsToken(
    haystack: string,
    tokens: readonly string[],
  ): boolean {
    let found = false;
    for (const token of tokens) {
      if (!found && haystack.includes(token)) {
        found = true;
      }
    }
    return found;
  }

  private static scoreVoiceCandidate(
    voice: SpeechSynthesisVoice,
    normalizedTargetLang: string,
    targetPrimarySubtag: string,
    browserNormalizedLang: string,
  ): number {
    const voiceLang = voice.lang.trim().toLowerCase().replace(/_/g, '-');
    const voiceSubtag = voiceLang.split('-')[0] || '';
    let score = -1000;

    if (voiceSubtag === targetPrimarySubtag) {
      score = 50;
      const descriptor = `${voice.name} ${voice.voiceURI}`.toLowerCase();

      // 1. Exact locale match (e.g., es-ES, en-US) & browser locale match
      if (voiceLang === normalizedTargetLang) {
        score += 90;
      } else if (voiceLang === browserNormalizedLang) {
        score += 75;
      }

      // 2. Quality Tier: Neural / Enhanced / Premium / Cloud Network vs Legacy Compact OS Voices
      const isGoogleVoice = SpeechSynthesisRuntime.containsToken(
        descriptor,
        GOOGLE_VOICE_TOKENS,
      );
      const isEnhancedQuality = SpeechSynthesisRuntime.containsToken(
        descriptor,
        ENHANCED_VOICE_TOKENS,
      );
      const isRoboticNovelty = SpeechSynthesisRuntime.containsToken(
        descriptor,
        ROBOTIC_VOICE_TOKENS,
      );
      const isCloudNeuralVoice = voice.localService === false;

      if (isRoboticNovelty) {
        score -= 500;
      } else if (isEnhancedQuality) {
        score += 400;
      } else if (isGoogleVoice || isCloudNeuralVoice) {
        score += 340;
      } else {
        // Standard pre-installed local OS voice without Enhanced/Premium pack (concatenative/robotic)
        score -= 120;
      }

      // 3. Gender preference within the quality tier
      const localeMaleTokens =
        MALE_VOICE_KEYWORDS_BY_LOCALE[targetPrimarySubtag] ?? [];
      const commonMaleTokens = MALE_VOICE_KEYWORDS_BY_LOCALE.common ?? [];
      const isExplicitMale =
        SpeechSynthesisRuntime.containsToken(descriptor, commonMaleTokens) ||
        SpeechSynthesisRuntime.containsToken(descriptor, localeMaleTokens);
      const isExplicitFemale = SpeechSynthesisRuntime.containsToken(
        descriptor,
        FEMALE_VOICE_KEYWORDS,
      );

      if (isExplicitMale) {
        score += isEnhancedQuality || isGoogleVoice || isCloudNeuralVoice ? 140 : 40;
      }
      if (isExplicitFemale) {
        score -= 80;
      }

      if (isGoogleVoice && !isExplicitFemale) {
        score += 60;
      }

      if (voice.default) {
        score += 10;
      }
    }

    return score;
  }

  public static resolveBestVoice(
    lang: string,
    availableVoices?: readonly SpeechSynthesisVoice[],
  ): SpeechSynthesisVoice | undefined {
    const synth = SpeechSynthesisRuntime.resolveSynth();
    const voices =
      availableVoices && availableVoices.length > 0
        ? availableVoices
        : synth
          ? synth.getVoices()
          : [];
    const effectiveLang = SpeechSynthesisRuntime.resolveBrowserLanguage(lang);
    const normalizedLang = effectiveLang.toLowerCase().replace(/_/g, '-');
    const primarySubtag = normalizedLang.split('-')[0] || 'es';
    const browserNormalizedLang = SpeechSynthesisRuntime.resolveBrowserLanguage()
      .toLowerCase()
      .replace(/_/g, '-');

    let bestVoice: SpeechSynthesisVoice | undefined;
    let bestScore = -999;

    for (const voice of voices) {
      const score = SpeechSynthesisRuntime.scoreVoiceCandidate(
        voice,
        normalizedLang,
        primarySubtag,
        browserNormalizedLang,
      );
      if (score > bestScore) {
        bestScore = score;
        bestVoice = voice;
      }
    }

    return bestVoice;
  }

  public static async speakUtterance(
    text: string,
    options: SpeechSynthesisRuntimeOptions,
    callbacks?: {
      onStart?: () => void;
      onEnd?: () => void;
      onError?: (error: string) => void;
    },
  ): Promise<void> {
    const synth = SpeechSynthesisRuntime.resolveSynth();
    const trimmed = text.trim();
    let resultPromise: Promise<void>;

    if (!synth || typeof SpeechSynthesisUtterance === 'undefined' || !trimmed) {
      callbacks?.onStart?.();
      callbacks?.onEnd?.();
      resultPromise = Promise.resolve();
    } else {
      const voices = await SpeechSynthesisRuntime.ensureVoicesLoaded();
      const effectiveLang = SpeechSynthesisRuntime.resolveBrowserLanguage(
        options.lang,
      );
      const selectedVoice = SpeechSynthesisRuntime.resolveBestVoice(
        effectiveLang,
        voices,
      );

      resultPromise = new Promise<void>((resolve) => {
        let settled = false;
        let hasStarted = false;
        let idleTicksAfterStart = 0;
        let utteranceRef: SpeechSynthesisUtterance | undefined;
        let watchdogTimer: ReturnType<typeof setInterval> | undefined;
        let maxDurationTimer: ReturnType<typeof setTimeout> | undefined;

        const clearTimers = () => {
          if (watchdogTimer !== undefined) {
            clearInterval(watchdogTimer);
            watchdogTimer = undefined;
          }
          if (maxDurationTimer !== undefined) {
            clearTimeout(maxDurationTimer);
            maxDurationTimer = undefined;
          }
        };

        const finish = () => {
          if (!settled) {
            settled = true;
            clearTimers();
            if (utteranceRef) {
              SpeechSynthesisRuntime.activeUtterances.delete(utteranceRef);
              utteranceRef.onstart = null;
              utteranceRef.onend = null;
              utteranceRef.onerror = null;
              utteranceRef = undefined;
            }
            callbacks?.onEnd?.();
            resolve();
          }
        };

        try {
          const utterance = new SpeechSynthesisUtterance(trimmed);
          utteranceRef = utterance;
          SpeechSynthesisRuntime.activeUtterances.add(utterance);
          utterance.lang = selectedVoice?.lang || effectiveLang;
          utterance.rate = options.rate;
          utterance.pitch = options.pitch;
          utterance.volume = options.volume;
          if (selectedVoice) {
            utterance.voice = selectedVoice;
          }
          utterance.onstart = () => {
            hasStarted = true;
            idleTicksAfterStart = 0;
            callbacks?.onStart?.();
          };
          utterance.onend = () => {
            finish();
          };
          utterance.onerror = (event: SpeechSynthesisErrorEvent) => {
            const errCode = String(event?.error ?? 'unknown');
            if (errCode !== 'interrupted' && errCode !== 'canceled') {
              callbacks?.onError?.(errCode);
            }
            finish();
          };

          if (synth.paused) {
            try {
              synth.resume();
            } catch {
              // Ignore resume errors
            }
          }

          const estimatedDurationMs = Math.max(12000, trimmed.length * 140);
          maxDurationTimer = setTimeout(() => {
            finish();
          }, estimatedDurationMs);

          watchdogTimer = setInterval(() => {
            if (synth.paused) {
              try {
                synth.resume();
              } catch {
                // Ignore resume errors
              }
            }
            if (hasStarted && !synth.speaking && !synth.pending) {
              idleTicksAfterStart += 1;
              if (idleTicksAfterStart >= 2) {
                finish();
              }
            } else {
              idleTicksAfterStart = 0;
            }
          }, 250);

          synth.speak(utterance);
        } catch (error) {
          callbacks?.onError?.(
            error instanceof Error ? error.message : String(error),
          );
          finish();
        }
      });
    }

    return resultPromise;
  }

  public static cancel(): void {
    const synth = SpeechSynthesisRuntime.resolveSynth();
    SpeechSynthesisRuntime.activeUtterances.clear();
    if (synth && (synth.speaking || synth.pending || synth.paused)) {
      try {
        synth.cancel();
      } catch {
        // Ignore cancel errors
      }
    }
  }
}

export class SpeechSynthesis extends Capability<Body> {
  public static readonly __ID__: string = __ID__;
  public static readonly AIM: string = AIM;

  public static override disposition: Disposition<Body> = {
    aim: {
      description: SpeechSynthesis.AIM,
      body: {
        lang: SpeechSynthesisRuntime.resolveBrowserLanguage(DEFAULT_LANGUAGE),
        pitch: DEFAULT_PITCH,
        rate: DEFAULT_RATE,
        volume: DEFAULT_VOLUME,
      },
    },
    reactTo: SpeechSynthesis.resolveReactTo(),
    inputs: [
      {
        signal: SignalType.SPEAK,
        type: DataType.SPEAK_PAYLOAD,
        schema: speakPayloadSchema,
        description:
          'Sintetizar y pronunciar una locución de texto mediante SpeechSynthesis con voz masculina mejorada según el idioma del navegador',
        handler: SpeechSynthesis.prototype.handleSpeak,
      },
      {
        signal: SignalType.STREAM,
        type: DataType.STREAM_PAYLOAD,
        schema: streamPayloadSchema,
        description:
          'Consumir un ReadableStream<string> de deltas de texto, transformarlo en frases hablables mediante TransformStream y pronunciarlas secuencialmente en un WritableStream',
        handler: SpeechSynthesis.prototype.handleStream,
      },
      {
        signal: SignalType.STOP,
        type: DataType.STOP_PAYLOAD,
        schema: stopPayloadSchema,
        description: 'Detener y cancelar inmediatamente cualquier locución activa',
        handler: SpeechSynthesis.prototype.handleStop,
      },
    ],
    outputs: [
      {
        signal: SignalType.STARTED,
        type: DataType.STATUS_PAYLOAD,
        schema: statusPayloadSchema,
        description: 'Confirmación de que Nhiko ha comenzado a hablar',
      },
      {
        signal: SignalType.SPOKEN,
        type: DataType.STATUS_PAYLOAD,
        schema: statusPayloadSchema,
        description:
          'Confirmación de que Nhiko ha finalizado la locución completa del texto o del stream',
      },
      {
        signal: SignalType.STOPPED,
        type: DataType.STATUS_PAYLOAD,
        schema: statusPayloadSchema,
        description: 'Confirmación de que la locución ha sido detenida',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR_PAYLOAD,
        schema: errorPayloadSchema,
        description: 'Error emitido por SpeechSynthesis durante la locución',
      },
    ],
  };

  private activeStreamAbortController?: AbortController;
  private playbackSequenceId = 0;

  private static isOffscreenScope(): boolean {
    const hasDoc = typeof document !== 'undefined';
    const isOffscreen = Boolean(
      globalThis.location?.pathname?.endsWith('/engine/offscreen.html'),
    );
    return hasDoc && isOffscreen;
  }

  private static resolveReactTo(): string[] {
    let signals: string[] = [];
    if (SpeechSynthesis.isOffscreenScope()) {
      signals = [
        SignalType.SPEAK,
        SignalType.STREAM,
        SignalType.STOP,
      ];
    }
    return signals;
  }

  public constructor(id: string = __ID__) {
    super(id);
  }

  protected override onInnervated(): void {
    if (SpeechSynthesis.isOffscreenScope()) {
      void SpeechSynthesisRuntime.ensureVoicesLoaded();
    }
  }

  public override denervate(): void {
    this.playbackSequenceId += 1;
    this.activeStreamAbortController?.abort();
    this.activeStreamAbortController = undefined;
    SpeechSynthesisRuntime.cancel();
    super.denervate();
  }

  private resolveVoiceOptions(payload?: {
    lang?: string;
    rate?: number;
    pitch?: number;
    volume?: number;
  }): SpeechSynthesisRuntimeOptions {
    const preferredLang = payload?.lang ?? this.body?.lang;
    return {
      lang: SpeechSynthesisRuntime.resolveBrowserLanguage(preferredLang),
      pitch: payload?.pitch ?? this.body?.pitch ?? DEFAULT_PITCH,
      rate: payload?.rate ?? this.body?.rate ?? DEFAULT_RATE,
      volume: payload?.volume ?? this.body?.volume ?? DEFAULT_VOLUME,
    };
  }

  private static findClauseBoundaryIndex(buffer: string): number {
    let boundaryIndex = -1;
    const newlineIndex = buffer.indexOf('\n');
    if (newlineIndex >= 0) {
      boundaryIndex = newlineIndex + 1;
    } else {
      const sentenceMatch = /^[\s\S]*?[.!?;](\s+|$)/.exec(buffer);
      if (sentenceMatch && sentenceMatch[0].trim().length >= 36) {
        boundaryIndex = sentenceMatch[0].length;
      }
    }
    return boundaryIndex;
  }

  private createPhraseTransformStream(): TransformStream<string, string> {
    let buffer = '';
    return new TransformStream<string, string>({
      transform: (chunk, controller) => {
        const text = String(chunk ?? '');
        if (text) {
          buffer += text;
          let boundary = SpeechSynthesis.findClauseBoundaryIndex(buffer);
          while (boundary > 0) {
            const phrase = buffer.slice(0, boundary).trim();
            buffer = buffer.slice(boundary);
            if (phrase) {
              controller.enqueue(phrase);
            }
            boundary = SpeechSynthesis.findClauseBoundaryIndex(buffer);
          }
        }
      },
      flush: (controller) => {
        const remaining = buffer.trim();
        buffer = '';
        if (remaining) {
          controller.enqueue(remaining);
        }
      },
    });
  }

  private handleSpeak(signal: Signal): void {
    const {
      source: replyTo,
      value,
    } = signal;
    const payload = this.extractPayload<SpeakPayload>(value);
    const text = payload?.text?.trim() ?? '';
    if (text) {
      const options = this.resolveVoiceOptions(payload);
      const readable = new ReadableStream<string>({
        start: (controller) => {
          controller.enqueue(text);
          controller.close();
        },
      });
      void this.consumeSpeechStream(
        readable,
        options,
        Boolean(payload?.enqueue),
        replyTo,
      );
    }
  }

  private handleStream(signal: Signal): void {
    const {
      source: replyTo,
      value,
    } = signal;
    const payload = this.extractPayload<StreamPayload>(value);
    const stream = payload?.stream;
    if (stream instanceof ReadableStream) {
      const options = this.resolveVoiceOptions(payload);
      void this.consumeSpeechStream(stream, options, false, replyTo);
    }
  }

  private async consumeSpeechStream(
    sourceStream: ReadableStream<string>,
    options: SpeechSynthesisRuntimeOptions,
    enqueue: boolean,
    replyTo?: string,
  ): Promise<void> {
    if (!enqueue) {
      this.playbackSequenceId += 1;
      this.activeStreamAbortController?.abort();
      SpeechSynthesisRuntime.cancel();
    }
    const currentSeq = this.playbackSequenceId;
    const abortController = new AbortController();
    this.activeStreamAbortController = abortController;
    let startedEmitted = false;
    let fullText = '';

    const emitStartedOnce = (firstPhrase: string) => {
      if (!startedEmitted && this.playbackSequenceId === currentSeq) {
        startedEmitted = true;
        this.pulse(
          SignalType.STARTED,
          {
            lang: options.lang,
            speaking: true,
            text: firstPhrase,
          },
          replyTo,
        );
      }
    };

    const phraseTransform = this.createPhraseTransformStream();
    const speechWritable = new WritableStream<string>({
      write: async (phrase) => {
        const trimmed = phrase.trim();
        if (
          trimmed &&
          !abortController.signal.aborted &&
          this.playbackSequenceId === currentSeq
        ) {
          fullText = fullText ? `${fullText} ${trimmed}` : trimmed;
          emitStartedOnce(trimmed);
          await SpeechSynthesisRuntime.speakUtterance(trimmed, options, {
            onError: (error) => {
              if (this.playbackSequenceId === currentSeq) {
                this.pulse(
                  SignalType.ERROR,
                  {
                    error,
                  },
                  replyTo,
                );
              }
            },
          });
        }
      },
    });

    try {
      await sourceStream
        .pipeThrough(phraseTransform, { signal: abortController.signal })
        .pipeTo(speechWritable, { signal: abortController.signal });
    } catch {
      // Stream cancelled or aborted
    } finally {
      if (
        this.playbackSequenceId === currentSeq &&
        !abortController.signal.aborted
      ) {
        if (this.activeStreamAbortController === abortController) {
          this.activeStreamAbortController = undefined;
        }
        this.pulse(
          SignalType.SPOKEN,
          {
            lang: options.lang,
            speaking: false,
            ...(fullText ? { text: fullText } : {}),
          },
          replyTo,
        );
      }
    }
  }

  private handleStop(signal: Signal): void {
    const {
      source: replyTo,
    } = signal;
    this.playbackSequenceId += 1;
    this.activeStreamAbortController?.abort();
    this.activeStreamAbortController = undefined;
    SpeechSynthesisRuntime.cancel();
    this.pulse(
      SignalType.STOPPED,
      {
        lang: SpeechSynthesisRuntime.resolveBrowserLanguage(this.body?.lang),
        speaking: false,
      },
      replyTo,
    );
  }
}
