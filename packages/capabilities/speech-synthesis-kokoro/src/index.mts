import { Capability, type Disposition, type Signal } from '@extensio/uca/core';
import {
  __ID__,
  AIM,
  CACHE_STORAGE_NAME,
  DEFAULT_LANGUAGE,
  DEFAULT_PITCH,
  DEFAULT_RATE,
  DEFAULT_VOLUME,
  ENHANCED_VOICE_TOKENS,
  ESPEAK_TO_MISAKI_REPLACEMENTS,
  FEMALE_VOICE_KEYWORDS,
  GOOGLE_VOICE_TOKENS,
  KOKORO_MAX_STYLE_TOKENS,
  KOKORO_MODEL_URL,
  KOKORO_SAMPLE_RATE,
  KOKORO_STYLE_DIM,
  KOKORO_VOCAB,
  KOKORO_VOICE_BY_SUBTAG,
  MALE_VOICE_KEYWORDS_BY_LOCALE,
  ORT_WASM_BASE_URL,
  ORT_WASM_JSEP_URL,
  ORT_WASM_SIMD_URL,
  PIPER_DATA_URL,
  PIPER_WASM_URL,
  ROBOTIC_VOICE_TOKENS,
  SPANISH_IPA_ALLOPHONE_MAP,
  type KokoroVoiceDescriptor,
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
import { InferenceSession, Tensor, env as ortEnv } from './vendor/ort-webgpu.mjs';
import { createPiperPhonemize } from './vendor/piper-phonemize.mjs';

interface SpeechSynthesisRuntimeOptions {
  readonly lang: string;
  readonly rate: number;
  readonly pitch: number;
  readonly volume: number;
}

interface PrefetchedPhraseItem {
  readonly phrase: string;
  readonly audioPromise: Promise<{
    pcm: Float32Array;
    sampleRate: number;
  } | null>;
}

class SpeechSynthesisKokoroRuntime {
  private static voicesReadyPromise?: Promise<SpeechSynthesisVoice[]>;
  private static readonly activeUtterances = new Set<SpeechSynthesisUtterance>();
  private static audioCtx: AudioContext | null = null;
  private static activeAudioSource: AudioBufferSourceNode | null = null;
  private static playbackGeneration = 0;

  private static piperWasmBuffer: ArrayBuffer | null = null;
  private static piperDataBlobUrl: string | null = null;
  private static ortWasmBlobUrl: string | null = null;
  private static ortJsepBlobUrl: string | null = null;
  private static kokoroSession: InferenceSession | null = null;
  private static kokoroSessionPromise: Promise<InferenceSession | null> | null =
    null;
  private static readonly voiceStyleVectors = new Map<string, Float32Array>();
  private static readonly warmupPromises = new Map<string, Promise<boolean>>();
  private static readonly synthesizedPcmCache = new Map<
    string,
    { pcm: Float32Array; sampleRate: number }
  >();
  private static synthesisChain: Promise<unknown> = Promise.resolve();

  private static resolveSynth(): SpeechSynthesis | undefined {
    const scope = globalThis as typeof globalThis & {
      speechSynthesis?: SpeechSynthesis;
    };
    return scope.speechSynthesis;
  }

  private static getAudioContext(): AudioContext | null {
    let ctx: AudioContext | null = null;
    if (typeof globalThis.AudioContext !== 'undefined') {
      if (
        !SpeechSynthesisKokoroRuntime.audioCtx ||
        SpeechSynthesisKokoroRuntime.audioCtx.state === 'closed'
      ) {
        SpeechSynthesisKokoroRuntime.audioCtx = new globalThis.AudioContext({
          sampleRate: KOKORO_SAMPLE_RATE,
        });
      }
      ctx = SpeechSynthesisKokoroRuntime.audioCtx;
    }
    return ctx;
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
      typeof globalThis.AudioContext !== 'undefined' ||
      (Boolean(SpeechSynthesisKokoroRuntime.resolveSynth()) &&
        typeof SpeechSynthesisUtterance !== 'undefined')
    );
  }

  private static resolveVoiceDescriptor(lang?: string): KokoroVoiceDescriptor {
    const effectiveLang =
      SpeechSynthesisKokoroRuntime.resolveBrowserLanguage(lang);
    const subtag =
      effectiveLang.toLowerCase().replace(/_/g, '-').split('-')[0] || 'es';
    return KOKORO_VOICE_BY_SUBTAG[subtag] ?? KOKORO_VOICE_BY_SUBTAG.es!;
  }

  public static normalizeTextForSpeech(text: string, lang: string): string {
    const subtag = lang.toLowerCase().replace(/_/g, '-').split('-')[0] || 'es';
    let normalized = text
      .replace(/\bNhiko\b/gi, 'Niko')
      .replace(/[¡¿]/g, '')
      .replace(/!{2,}/g, '!')
      .replace(/\?{2,}/g, '?')
      .replace(/(\d)\.(\d{3})(?:\.(\d{3}))?\b/g, '$1$2$3');

    if (subtag === 'es') {
      normalized = normalized
        .replace(/€\s*\/\s*mes\b/gi, ' euros al mes ')
        .replace(/\b1\s*€/g, ' un euro ')
        .replace(/€/g, ' euros ')
        .replace(
          /(?:\b|(?<=\s|\d))m(?:²|2)(?=\s|[.,;:?!)]|$)/gi,
          ' metros cuadrados ',
        )
        .replace(/\b(?:habs?|habit)\.(?=\s|[.,;:?!)]|$)/gi, ' habitaciones ')
        .replace(/\bdorms?\.(?=\s|[.,;:?!)]|$)/gi, ' dormitorios ');
    }

    return normalized.replace(/\s+/g, ' ').trim();
  }

  private static async fetchCachedBuffer(
    url: string,
    contentType = 'application/octet-stream',
  ): Promise<ArrayBuffer> {
    const cache =
      typeof caches !== 'undefined'
        ? await caches.open(CACHE_STORAGE_NAME).catch(() => null)
        : null;
    const cachedHit = cache ? await cache.match(url) : undefined;
    let resultBuffer: ArrayBuffer;

    if (cachedHit) {
      resultBuffer = await cachedHit.arrayBuffer();
    } else {
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(
          `HTTP ${response.status} fetching Kokoro asset: ${url}`,
        );
      }
      resultBuffer = await response.arrayBuffer();
      if (cache) {
        await cache
          .put(
            url,
            new Response(resultBuffer.slice(0), {
              headers: { 'content-type': contentType },
            }),
          )
          .catch(() => {
            // Ignore cache quota errors
          });
      }
    }
    return resultBuffer;
  }

  private static async ensureRuntimeAssets(): Promise<void> {
    if (!SpeechSynthesisKokoroRuntime.piperWasmBuffer) {
      SpeechSynthesisKokoroRuntime.piperWasmBuffer =
        await SpeechSynthesisKokoroRuntime.fetchCachedBuffer(
          PIPER_WASM_URL,
          'application/wasm',
        );
    }
    if (!SpeechSynthesisKokoroRuntime.piperDataBlobUrl) {
      const dataBuf = await SpeechSynthesisKokoroRuntime.fetchCachedBuffer(
        PIPER_DATA_URL,
        'application/octet-stream',
      );
      SpeechSynthesisKokoroRuntime.piperDataBlobUrl = URL.createObjectURL(
        new Blob([dataBuf], { type: 'application/octet-stream' }),
      );
    }
    if (!SpeechSynthesisKokoroRuntime.ortWasmBlobUrl) {
      try {
        const ortBuf = await SpeechSynthesisKokoroRuntime.fetchCachedBuffer(
          ORT_WASM_SIMD_URL,
          'application/wasm',
        );
        SpeechSynthesisKokoroRuntime.ortWasmBlobUrl = URL.createObjectURL(
          new Blob([ortBuf], { type: 'application/wasm' }),
        );
      } catch {
        // Fallback to ORT CDN path if SIMD blob fails
      }
    }
    if (!SpeechSynthesisKokoroRuntime.ortJsepBlobUrl) {
      try {
        const jsepBuf = await SpeechSynthesisKokoroRuntime.fetchCachedBuffer(
          ORT_WASM_JSEP_URL,
          'application/wasm',
        );
        SpeechSynthesisKokoroRuntime.ortJsepBlobUrl = URL.createObjectURL(
          new Blob([jsepBuf], { type: 'application/wasm' }),
        );
      } catch {
        // Fallback to standard SIMD wasm if JSEP blob fails
      }
    }

    ortEnv.allowLocalModels = false;
    ortEnv.wasm.numThreads = 1;
    ortEnv.wasm.proxy = false;
    const effectiveJsepUrl =
      SpeechSynthesisKokoroRuntime.ortJsepBlobUrl ??
      SpeechSynthesisKokoroRuntime.ortWasmBlobUrl;
    if (effectiveJsepUrl) {
      ortEnv.wasm.wasmPaths = {
        'ort-wasm-simd.jsep.wasm': effectiveJsepUrl,
        'ort-wasm-simd.wasm': effectiveJsepUrl,
        'ort-wasm.wasm': effectiveJsepUrl,
      };
    } else {
      ortEnv.wasm.wasmPaths = ORT_WASM_BASE_URL;
    }
  }

  private static async ensureKokoroSession(): Promise<InferenceSession | null> {
    let sessionPromise: Promise<InferenceSession | null>;
    if (SpeechSynthesisKokoroRuntime.kokoroSession) {
      sessionPromise = Promise.resolve(
        SpeechSynthesisKokoroRuntime.kokoroSession,
      );
    } else if (SpeechSynthesisKokoroRuntime.kokoroSessionPromise) {
      sessionPromise = SpeechSynthesisKokoroRuntime.kokoroSessionPromise;
    } else {
      const pending = (async (): Promise<InferenceSession | null> => {
        let createdSession: InferenceSession | null = null;
        try {
          await SpeechSynthesisKokoroRuntime.ensureRuntimeAssets();
          const modelBuf = await SpeechSynthesisKokoroRuntime.fetchCachedBuffer(
            KOKORO_MODEL_URL,
            'application/octet-stream',
          );
          const navWithGpu = globalThis.navigator as
            | (Navigator & { gpu?: unknown })
            | undefined;
          const hasWebGpu = Boolean(navWithGpu?.gpu);
          if (hasWebGpu) {
            try {
              createdSession = await InferenceSession.create(modelBuf, {
                executionProviders: ['webgpu', 'wasm'],
              });
            } catch {
              createdSession = await InferenceSession.create(modelBuf, {
                executionProviders: ['wasm'],
              });
            }
          } else {
            createdSession = await InferenceSession.create(modelBuf, {
              executionProviders: ['wasm'],
            });
          }
          SpeechSynthesisKokoroRuntime.kokoroSession = createdSession;
        } catch {
          createdSession = null;
        } finally {
          SpeechSynthesisKokoroRuntime.kokoroSessionPromise = null;
        }
        return createdSession;
      })();
      SpeechSynthesisKokoroRuntime.kokoroSessionPromise = pending;
      sessionPromise = pending;
    }
    return sessionPromise;
  }

  private static async ensureVoiceStyleVector(
    descriptor: KokoroVoiceDescriptor,
  ): Promise<Float32Array | null> {
    const existing = SpeechSynthesisKokoroRuntime.voiceStyleVectors.get(
      descriptor.id,
    );
    let styleVector: Float32Array | null = existing ?? null;
    if (!styleVector) {
      try {
        const primaryBuf = await SpeechSynthesisKokoroRuntime.fetchCachedBuffer(
          descriptor.primaryVoiceUrl,
          'application/octet-stream',
        );
        const primaryArray = new Float32Array(primaryBuf);
        if (descriptor.secondaryVoiceUrl && descriptor.secondaryWeight > 0) {
          const secondaryBuf =
            await SpeechSynthesisKokoroRuntime.fetchCachedBuffer(
              descriptor.secondaryVoiceUrl,
              'application/octet-stream',
            );
          const secondaryArray = new Float32Array(secondaryBuf);
          const length = Math.min(primaryArray.length, secondaryArray.length);
          const blended = new Float32Array(length);
          const w1 = descriptor.primaryWeight;
          const w2 = descriptor.secondaryWeight;
          for (let i = 0; i < length; i += 1) {
            blended[i] = primaryArray[i]! * w1 + secondaryArray[i]! * w2;
          }
          styleVector = blended;
        } else {
          styleVector = new Float32Array(primaryArray);
        }
        SpeechSynthesisKokoroRuntime.voiceStyleVectors.set(
          descriptor.id,
          styleVector,
        );
      } catch {
        styleVector = null;
      }
    }
    return styleVector;
  }

  private static normalizeIpaForKokoro(rawIpa: string, subtag: string): string {
    let ipa = rawIpa.replace(/([.!?;:,])(?=\S)/g, '$1 ');
    for (const [pattern, replacement] of ESPEAK_TO_MISAKI_REPLACEMENTS) {
      ipa = ipa.replace(pattern, replacement);
    }
    if (subtag === 'es') {
      let mapped = '';
      for (const ch of ipa) {
        mapped += SPANISH_IPA_ALLOPHONE_MAP[ch] ?? ch;
      }
      ipa = mapped;
    }
    return ipa.replace(/\s+/g, ' ').trim();
  }

  private static splitTextIntoKokoroSentences(text: string): string[] {
    const rawParts = text
      .split(/(?<=[.!?])\s+/)
      .map((part) => part.trim())
      .filter((part) => part.length > 0);
    return rawParts.length > 0 ? rawParts : [text];
  }

  private static async phonemizeToKokoroTokenIds(
    text: string,
    espeakVoice: string,
    lang: string,
  ): Promise<number[]> {
    await SpeechSynthesisKokoroRuntime.ensureRuntimeAssets();
    const subtag = lang.toLowerCase().replace(/_/g, '-').split('-')[0] || 'es';
    const normalizedText = SpeechSynthesisKokoroRuntime.normalizeTextForSpeech(
      text,
      lang,
    );
    const inputPayload = JSON.stringify([{ text: normalizedText }]);

    return new Promise<number[]>((resolve, reject) => {
      let resolved = false;
      createPiperPhonemize({
        locateFile: (file: string) => {
          let resolvedPath = file;
          if (
            file.endsWith('.data') &&
            SpeechSynthesisKokoroRuntime.piperDataBlobUrl
          ) {
            resolvedPath = SpeechSynthesisKokoroRuntime.piperDataBlobUrl;
          } else if (file.endsWith('.wasm')) {
            resolvedPath = PIPER_WASM_URL;
          }
          return resolvedPath;
        },
        print: (output: string) => {
          if (!resolved) {
            try {
              const parsed = JSON.parse(output) as {
                phonemes?: string[];
              };
              if (Array.isArray(parsed.phonemes)) {
                resolved = true;
                const rawIpa = parsed.phonemes.join('');
                const cleanIpa =
                  SpeechSynthesisKokoroRuntime.normalizeIpaForKokoro(
                    rawIpa,
                    subtag,
                  );
                const innerIds: number[] = [];
                for (const ch of cleanIpa) {
                  const id = KOKORO_VOCAB[ch];
                  if (id !== undefined && innerIds.length < KOKORO_MAX_STYLE_TOKENS) {
                    innerIds.push(id);
                  }
                }
                resolve(innerIds.length > 0 ? [0, ...innerIds, 0] : []);
              }
            } catch {
              // Ignore non-JSON stdout lines
            }
          }
        },
        printErr: (errText: string) => {
          if (!resolved && errText.toLowerCase().includes('error')) {
            resolved = true;
            reject(new Error(errText));
          }
        },
        wasmBinary: SpeechSynthesisKokoroRuntime.piperWasmBuffer
          ? SpeechSynthesisKokoroRuntime.piperWasmBuffer.slice(0)
          : undefined,
      })
        .then((moduleInstance) => {
          moduleInstance.callMain([
            '-l',
            espeakVoice,
            '--input',
            inputPayload,
            '--espeak_data',
            '/espeak-ng-data',
          ]);
          if (!resolved) {
            resolved = true;
            resolve([]);
          }
        })
        .catch((err) => {
          if (!resolved) {
            resolved = true;
            reject(err);
          }
        });
    });
  }

  public static async preloadNeuralModel(lang?: string): Promise<boolean> {
    const descriptor =
      SpeechSynthesisKokoroRuntime.resolveVoiceDescriptor(lang);
    let resultPromise: Promise<boolean>;

    if (
      SpeechSynthesisKokoroRuntime.kokoroSession &&
      SpeechSynthesisKokoroRuntime.voiceStyleVectors.has(descriptor.id)
    ) {
      resultPromise = Promise.resolve(true);
    } else {
      const existing = SpeechSynthesisKokoroRuntime.warmupPromises.get(
        descriptor.id,
      );
      if (existing) {
        resultPromise = existing;
      } else {
        const pending = (async (): Promise<boolean> => {
          let loadedOk = false;
          try {
            const [session, styleVector] = await Promise.all([
              SpeechSynthesisKokoroRuntime.ensureKokoroSession(),
              SpeechSynthesisKokoroRuntime.ensureVoiceStyleVector(descriptor),
            ]);
            if (session && styleVector) {
              try {
                const warmIds =
                  await SpeechSynthesisKokoroRuntime.phonemizeToKokoroTokenIds(
                    'hola',
                    descriptor.espeakVoice,
                    descriptor.lang,
                  );
                if (warmIds.length > 2) {
                  const numTokens = Math.min(
                    Math.max(warmIds.length - 2, 0),
                    KOKORO_MAX_STYLE_TOKENS,
                  );
                  const styleOffset = numTokens * KOKORO_STYLE_DIM;
                  const styleSlice = styleVector.slice(
                    styleOffset,
                    styleOffset + KOKORO_STYLE_DIM,
                  );
                  await session.run({
                    input_ids: new Tensor(
                      'int64',
                      BigInt64Array.from(warmIds.map((id) => BigInt(id))),
                      [1, warmIds.length],
                    ),
                    speed: new Tensor(
                      'float32',
                      new Float32Array([descriptor.baseSpeed]),
                      [1],
                    ),
                    style: new Tensor('float32', styleSlice, [
                      1,
                      KOKORO_STYLE_DIM,
                    ]),
                  });
                }
              } catch {
                // Ignore warm-up pass warning
              }
              loadedOk = true;
            }
          } catch {
            loadedOk = false;
          } finally {
            SpeechSynthesisKokoroRuntime.warmupPromises.delete(descriptor.id);
          }
          return loadedOk;
        })();
        SpeechSynthesisKokoroRuntime.warmupPromises.set(descriptor.id, pending);
        resultPromise = pending;
      }
    }
    return resultPromise;
  }

  private static trimRawPcmSilence(
    pcm: Float32Array,
    sampleRate: number,
  ): Float32Array {
    let trimmedResult = pcm;
    if (pcm.length >= sampleRate * 0.05) {
      const threshold = 0.0035;
      const padLeadSamples = Math.round(sampleRate * 0.014);
      const padTailSamples = Math.round(sampleRate * 0.032);
      let startIdx = 0;
      while (startIdx < pcm.length && Math.abs(pcm[startIdx]!) < threshold) {
        startIdx += 1;
      }
      startIdx = Math.max(0, startIdx - padLeadSamples);

      let endIdx = pcm.length - 1;
      while (endIdx > startIdx && Math.abs(pcm[endIdx]!) < threshold) {
        endIdx -= 1;
      }
      endIdx = Math.min(pcm.length, endIdx + padTailSamples);

      if (endIdx > startIdx) {
        const out = pcm.slice(startIdx, endIdx);
        const fadeInLen = Math.min(
          Math.round(sampleRate * 0.008),
          out.length >> 3,
        );
        const fadeOutLen = Math.min(
          Math.round(sampleRate * 0.018),
          out.length >> 3,
        );
        for (let i = 0; i < fadeInLen; i += 1) {
          out[i] = out[i]! * (i / fadeInLen);
        }
        for (let i = 0; i < fadeOutLen; i += 1) {
          const tailIdx = out.length - 1 - i;
          out[tailIdx] = out[tailIdx]! * (i / fadeOutLen);
        }
        trimmedResult = out;
      }
    }
    return trimmedResult;
  }

  public static async synthesizeWithKokoro(
    text: string,
    options: SpeechSynthesisRuntimeOptions,
  ): Promise<{ pcm: Float32Array; sampleRate: number } | null> {
    const descriptor = SpeechSynthesisKokoroRuntime.resolveVoiceDescriptor(
      options.lang,
    );
    const normalized = SpeechSynthesisKokoroRuntime.normalizeTextForSpeech(
      text,
      options.lang,
    );
    const effectiveSpeed = Number(
      (descriptor.baseSpeed * (options.rate || DEFAULT_RATE)).toFixed(2),
    );
    let resultPromise: Promise<{ pcm: Float32Array; sampleRate: number } | null>;

    if (!normalized) {
      resultPromise = Promise.resolve(null);
    } else {
      const cacheKey = `${descriptor.id}::${effectiveSpeed}::${normalized}`;
      const cached =
        SpeechSynthesisKokoroRuntime.synthesizedPcmCache.get(cacheKey);
      if (cached) {
        resultPromise = Promise.resolve({
          pcm: cached.pcm.slice(0),
          sampleRate: cached.sampleRate,
        });
      } else {
        const runSynthesis = async (): Promise<{
          pcm: Float32Array;
          sampleRate: number;
        } | null> => {
          let synthesized: { pcm: Float32Array; sampleRate: number } | null =
            null;
          const cachedAfterWait =
            SpeechSynthesisKokoroRuntime.synthesizedPcmCache.get(cacheKey);
          if (cachedAfterWait) {
            synthesized = {
              pcm: cachedAfterWait.pcm.slice(0),
              sampleRate: cachedAfterWait.sampleRate,
            };
          } else {
            const ready = await Promise.race<boolean>([
              SpeechSynthesisKokoroRuntime.preloadNeuralModel(options.lang),
              new Promise<boolean>((resolve) => {
                setTimeout(() => resolve(false), 3500);
              }),
            ]);
            const session = ready
              ? SpeechSynthesisKokoroRuntime.kokoroSession
              : null;
            const styleVector = ready
              ? SpeechSynthesisKokoroRuntime.voiceStyleVectors.get(
                  descriptor.id,
                )
              : undefined;

            if (session && styleVector) {
              const sentenceTexts =
                SpeechSynthesisKokoroRuntime.splitTextIntoKokoroSentences(
                  normalized,
                );
              const sentenceBuffers: Float32Array[] = [];

              for (const sentenceText of sentenceTexts) {
                const tokenIds =
                  await SpeechSynthesisKokoroRuntime.phonemizeToKokoroTokenIds(
                    sentenceText,
                    descriptor.espeakVoice,
                    options.lang,
                  );
                if (tokenIds.length > 2) {
                  const numTokens = Math.min(
                    Math.max(tokenIds.length - 2, 0),
                    KOKORO_MAX_STYLE_TOKENS,
                  );
                  const styleOffset = numTokens * KOKORO_STYLE_DIM;
                  const styleSlice = styleVector.slice(
                    styleOffset,
                    styleOffset + KOKORO_STYLE_DIM,
                  );
                  const results = await session.run({
                    input_ids: new Tensor(
                      'int64',
                      BigInt64Array.from(tokenIds.map((id) => BigInt(id))),
                      [1, tokenIds.length],
                    ),
                    speed: new Tensor(
                      'float32',
                      new Float32Array([effectiveSpeed]),
                      [1],
                    ),
                    style: new Tensor('float32', styleSlice, [
                      1,
                      KOKORO_STYLE_DIM,
                    ]),
                  });
                  const outputTensor = results.waveform ?? results.output;
                  if (outputTensor?.data) {
                    const rawPcm =
                      outputTensor.data instanceof Float32Array
                        ? outputTensor.data
                        : new Float32Array(outputTensor.data);
                    sentenceBuffers.push(
                      SpeechSynthesisKokoroRuntime.trimRawPcmSilence(
                        rawPcm,
                        KOKORO_SAMPLE_RATE,
                      ),
                    );
                  }
                }
              }

              if (sentenceBuffers.length > 0) {
                const pauseSamples = Math.round(KOKORO_SAMPLE_RATE * 0.145);
                const totalLength =
                  sentenceBuffers.reduce((acc, buf) => acc + buf.length, 0) +
                  Math.max(0, sentenceBuffers.length - 1) * pauseSamples;
                const combinedPcm = new Float32Array(totalLength);
                let writeOffset = 0;
                for (let i = 0; i < sentenceBuffers.length; i += 1) {
                  const buf = sentenceBuffers[i]!;
                  combinedPcm.set(buf, writeOffset);
                  writeOffset += buf.length;
                  if (i < sentenceBuffers.length - 1) {
                    writeOffset += pauseSamples;
                  }
                }

                if (SpeechSynthesisKokoroRuntime.synthesizedPcmCache.size > 48) {
                  const oldestKey =
                    SpeechSynthesisKokoroRuntime.synthesizedPcmCache
                      .keys()
                      .next().value;
                  if (oldestKey) {
                    SpeechSynthesisKokoroRuntime.synthesizedPcmCache.delete(
                      oldestKey,
                    );
                  }
                }
                SpeechSynthesisKokoroRuntime.synthesizedPcmCache.set(cacheKey, {
                  pcm: combinedPcm.slice(0),
                  sampleRate: KOKORO_SAMPLE_RATE,
                });
                synthesized = {
                  pcm: combinedPcm,
                  sampleRate: KOKORO_SAMPLE_RATE,
                };
              }
            }
          }
          return synthesized;
        };

        const nextSynthesis = SpeechSynthesisKokoroRuntime.synthesisChain.then(
          runSynthesis,
          runSynthesis,
        );
        SpeechSynthesisKokoroRuntime.synthesisChain = nextSynthesis.catch(
          () => null,
        );
        resultPromise = nextSynthesis;
      }
    }
    return resultPromise;
  }

  public static async playPcmBuffer(
    pcm: Float32Array,
    sampleRate: number,
    options: SpeechSynthesisRuntimeOptions,
    generation: number,
    callbacks?: {
      onStart?: () => void;
      onEnd?: () => void;
    },
  ): Promise<boolean> {
    const ctx = SpeechSynthesisKokoroRuntime.getAudioContext();
    let played = false;

    if (ctx && generation === SpeechSynthesisKokoroRuntime.playbackGeneration) {
      if (ctx.state === 'suspended') {
        await ctx.resume().catch(() => {
          // Ignore resume errors
        });
      }

      if (generation === SpeechSynthesisKokoroRuntime.playbackGeneration) {
        if (SpeechSynthesisKokoroRuntime.activeAudioSource) {
          try {
            SpeechSynthesisKokoroRuntime.activeAudioSource.onended = null;
            SpeechSynthesisKokoroRuntime.activeAudioSource.stop();
          } catch {
            // Ignore stop errors
          }
          SpeechSynthesisKokoroRuntime.activeAudioSource = null;
        }

        const audioBuffer = ctx.createBuffer(1, pcm.length, sampleRate);
        audioBuffer.getChannelData(0).set(pcm);

        callbacks?.onStart?.();
        await new Promise<void>((resolve) => {
          const source = ctx.createBufferSource();
          source.buffer = audioBuffer;
          source.playbackRate.value = 1.0;
          SpeechSynthesisKokoroRuntime.activeAudioSource = source;

          const studioLowpass = ctx.createBiquadFilter();
          studioLowpass.type = 'lowpass';
          studioLowpass.frequency.value = 10800;
          studioLowpass.Q.value = 0.707;

          const gainNode = ctx.createGain();
          gainNode.gain.value = options.volume * 0.92;

          source
            .connect(studioLowpass)
            .connect(gainNode)
            .connect(ctx.destination);

          source.onended = () => {
            if (SpeechSynthesisKokoroRuntime.activeAudioSource === source) {
              SpeechSynthesisKokoroRuntime.activeAudioSource = null;
            }
            callbacks?.onEnd?.();
            resolve();
          };

          source.start(0);
        });
        played = true;
      }
    }

    return played;
  }

  public static ensureVoicesLoaded(): Promise<SpeechSynthesisVoice[]> {
    const synth = SpeechSynthesisKokoroRuntime.resolveSynth();
    let resultPromise: Promise<SpeechSynthesisVoice[]>;

    if (!synth) {
      resultPromise = Promise.resolve([]);
    } else {
      const currentVoices = synth.getVoices();
      if (currentVoices.length > 0) {
        resultPromise = Promise.resolve(currentVoices);
      } else if (SpeechSynthesisKokoroRuntime.voicesReadyPromise) {
        resultPromise = SpeechSynthesisKokoroRuntime.voicesReadyPromise;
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
          SpeechSynthesisKokoroRuntime.voicesReadyPromise = undefined;
        });

        SpeechSynthesisKokoroRuntime.voicesReadyPromise = pending;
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

      if (voiceLang === normalizedTargetLang) {
        score += 90;
      } else if (voiceLang === browserNormalizedLang) {
        score += 75;
      }

      const isOnline =
        typeof globalThis.navigator === 'undefined' ||
        globalThis.navigator.onLine !== false;
      const isGoogleVoice = SpeechSynthesisKokoroRuntime.containsToken(
        descriptor,
        GOOGLE_VOICE_TOKENS,
      );
      const isEnhancedQuality = SpeechSynthesisKokoroRuntime.containsToken(
        descriptor,
        ENHANCED_VOICE_TOKENS,
      );
      const isRoboticNovelty = SpeechSynthesisKokoroRuntime.containsToken(
        descriptor,
        ROBOTIC_VOICE_TOKENS,
      );
      const isCloudNeuralVoice = voice.localService === false;

      if (isRoboticNovelty) {
        score -= 500;
      } else if (!isOnline && isCloudNeuralVoice) {
        score -= 400;
      } else if (isGoogleVoice && isOnline) {
        score += 600;
      } else if (isEnhancedQuality) {
        score += 400;
      } else if (isCloudNeuralVoice && isOnline) {
        score += 340;
      } else {
        score -= 120;
      }

      const localeMaleTokens =
        MALE_VOICE_KEYWORDS_BY_LOCALE[targetPrimarySubtag] ?? [];
      const commonMaleTokens = MALE_VOICE_KEYWORDS_BY_LOCALE.common ?? [];
      const isExplicitMale =
        SpeechSynthesisKokoroRuntime.containsToken(
          descriptor,
          commonMaleTokens,
        ) ||
        SpeechSynthesisKokoroRuntime.containsToken(
          descriptor,
          localeMaleTokens,
        );
      const isExplicitFemale = SpeechSynthesisKokoroRuntime.containsToken(
        descriptor,
        FEMALE_VOICE_KEYWORDS,
      );

      if (isExplicitMale) {
        score +=
          isEnhancedQuality || isGoogleVoice || isCloudNeuralVoice ? 120 : 40;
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
    const synth = SpeechSynthesisKokoroRuntime.resolveSynth();
    const voices =
      availableVoices && availableVoices.length > 0
        ? availableVoices
        : synth
          ? synth.getVoices()
          : [];
    const effectiveLang =
      SpeechSynthesisKokoroRuntime.resolveBrowserLanguage(lang);
    const normalizedLang = effectiveLang.toLowerCase().replace(/_/g, '-');
    const primarySubtag = normalizedLang.split('-')[0] || 'es';
    const browserNormalizedLang =
      SpeechSynthesisKokoroRuntime.resolveBrowserLanguage()
        .toLowerCase()
        .replace(/_/g, '-');

    let bestVoice: SpeechSynthesisVoice | undefined;
    let bestScore = -999;

    for (const voice of voices) {
      const score = SpeechSynthesisKokoroRuntime.scoreVoiceCandidate(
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

  public static async speakWithWebSpeechFallback(
    trimmed: string,
    options: SpeechSynthesisRuntimeOptions,
    callbacks?: {
      onStart?: () => void;
      onEnd?: () => void;
      onError?: (error: string) => void;
    },
  ): Promise<void> {
    const synth = SpeechSynthesisKokoroRuntime.resolveSynth();
    let resultPromise: Promise<void>;

    if (!synth || typeof SpeechSynthesisUtterance === 'undefined' || !trimmed) {
      callbacks?.onStart?.();
      callbacks?.onEnd?.();
      resultPromise = Promise.resolve();
    } else {
      const voices = await SpeechSynthesisKokoroRuntime.ensureVoicesLoaded();
      const effectiveLang = SpeechSynthesisKokoroRuntime.resolveBrowserLanguage(
        options.lang,
      );
      const selectedVoice = SpeechSynthesisKokoroRuntime.resolveBestVoice(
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
              SpeechSynthesisKokoroRuntime.activeUtterances.delete(
                utteranceRef,
              );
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
          SpeechSynthesisKokoroRuntime.activeUtterances.add(utterance);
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

  public static async playPrefetchedOrFallback(
    text: string,
    prefetchedAudio: { pcm: Float32Array; sampleRate: number } | null,
    options: SpeechSynthesisRuntimeOptions,
    callbacks?: {
      onStart?: () => void;
      onEnd?: () => void;
      onError?: (error: string) => void;
    },
  ): Promise<void> {
    const trimmed = text.trim();
    const generation = SpeechSynthesisKokoroRuntime.playbackGeneration;

    if (!trimmed) {
      callbacks?.onStart?.();
      callbacks?.onEnd?.();
    } else {
      let playedWithKokoro = false;
      if (
        prefetchedAudio &&
        generation === SpeechSynthesisKokoroRuntime.playbackGeneration
      ) {
        try {
          playedWithKokoro = await SpeechSynthesisKokoroRuntime.playPcmBuffer(
            prefetchedAudio.pcm,
            prefetchedAudio.sampleRate,
            options,
            generation,
            callbacks,
          );
        } catch {
          playedWithKokoro = false;
        }
      }

      if (
        !playedWithKokoro &&
        generation === SpeechSynthesisKokoroRuntime.playbackGeneration
      ) {
        await SpeechSynthesisKokoroRuntime.speakWithWebSpeechFallback(
          trimmed,
          options,
          callbacks,
        );
      }
    }
  }

  public static cancel(): void {
    SpeechSynthesisKokoroRuntime.playbackGeneration += 1;
    if (SpeechSynthesisKokoroRuntime.activeAudioSource) {
      try {
        SpeechSynthesisKokoroRuntime.activeAudioSource.onended = null;
        SpeechSynthesisKokoroRuntime.activeAudioSource.stop();
      } catch {
        // Ignore stop errors
      }
      SpeechSynthesisKokoroRuntime.activeAudioSource = null;
    }
    const synth = SpeechSynthesisKokoroRuntime.resolveSynth();
    SpeechSynthesisKokoroRuntime.activeUtterances.clear();
    if (synth && (synth.speaking || synth.pending || synth.paused)) {
      try {
        synth.cancel();
      } catch {
        // Ignore cancel errors
      }
    }
  }
}

export class SpeechSynthesisKokoro extends Capability<Body> {
  public static readonly __ID__: string = __ID__;
  public static readonly AIM: string = AIM;

  public static override disposition: Disposition<Body> = {
    aim: {
      description: SpeechSynthesisKokoro.AIM,
      body: {
        lang: SpeechSynthesisKokoroRuntime.resolveBrowserLanguage(
          DEFAULT_LANGUAGE,
        ),
        pitch: DEFAULT_PITCH,
        rate: DEFAULT_RATE,
        volume: DEFAULT_VOLUME,
      },
    },
    reactTo: SpeechSynthesisKokoro.resolveReactTo(),
    inputs: [
      {
        signal: SignalType.SPEAK,
        type: DataType.SPEAK_PAYLOAD,
        schema: speakPayloadSchema,
        description:
          'Sintetizar y pronunciar una locución de texto a 24 kHz mediante Kokoro-82M v1.0 (StyleTTS 2 + ISTFTNet ONNX con aceleración WebGPU/WASM) con respaldo automático en las voces neurales de Google Chrome',
        handler: SpeechSynthesisKokoro.prototype.handleSpeak,
      },
      {
        signal: SignalType.STREAM,
        type: DataType.STREAM_PAYLOAD,
        schema: streamPayloadSchema,
        description:
          'Consumir un ReadableStream<string> de deltas de texto, pre-sintetizar las frases en paralelo (pipelining lookahead) con Kokoro-82M v1.0 a 24 kHz y reproducirlas sin pausas de inferencia',
        handler: SpeechSynthesisKokoro.prototype.handleStream,
      },
      {
        signal: SignalType.STOP,
        type: DataType.STOP_PAYLOAD,
        schema: stopPayloadSchema,
        description: 'Detener y cancelar inmediatamente cualquier locución activa',
        handler: SpeechSynthesisKokoro.prototype.handleStop,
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
    if (SpeechSynthesisKokoro.isOffscreenScope()) {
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
    if (SpeechSynthesisKokoro.isOffscreenScope()) {
      void SpeechSynthesisKokoroRuntime.ensureVoicesLoaded();
      void SpeechSynthesisKokoroRuntime.preloadNeuralModel(this.body?.lang);
    }
  }

  public override denervate(): void {
    this.playbackSequenceId += 1;
    this.activeStreamAbortController?.abort();
    this.activeStreamAbortController = undefined;
    SpeechSynthesisKokoroRuntime.cancel();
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
      lang: SpeechSynthesisKokoroRuntime.resolveBrowserLanguage(preferredLang),
      pitch: payload?.pitch ?? this.body?.pitch ?? DEFAULT_PITCH,
      rate: payload?.rate ?? this.body?.rate ?? DEFAULT_RATE,
      volume: payload?.volume ?? this.body?.volume ?? DEFAULT_VOLUME,
    };
  }

  private static findClauseBoundaryIndex(
    buffer: string,
    isFirstPhrase: boolean,
  ): number {
    let boundaryIndex = -1;
    const minSentenceChars = isFirstPhrase ? 12 : 34;
    const newlineIndex = buffer.indexOf('\n');
    if (newlineIndex >= 0) {
      boundaryIndex = newlineIndex + 1;
    } else {
      const sentenceMatch = /^[\s\S]*?[.!?;](\s+|$)/.exec(buffer);
      if (sentenceMatch && sentenceMatch[0].trim().length >= minSentenceChars) {
        boundaryIndex = sentenceMatch[0].length;
      } else if (buffer.length >= 68) {
        const clauseMatch = /^[\s\S]{36,}?[,;:](\s+|$)/.exec(buffer);
        if (clauseMatch) {
          boundaryIndex = clauseMatch[0].length;
        }
      }
    }
    return boundaryIndex;
  }

  private createPhraseTransformStream(): TransformStream<string, string> {
    let buffer = '';
    let isFirstPhrase = true;
    return new TransformStream<string, string>({
      transform: (chunk, controller) => {
        const text = String(chunk ?? '');
        if (text) {
          buffer += text;
          let boundary = SpeechSynthesisKokoro.findClauseBoundaryIndex(
            buffer,
            isFirstPhrase,
          );
          while (boundary > 0) {
            const phrase = buffer.slice(0, boundary).trim();
            buffer = buffer.slice(boundary);
            if (phrase) {
              isFirstPhrase = false;
              controller.enqueue(phrase);
            }
            boundary = SpeechSynthesisKokoro.findClauseBoundaryIndex(
              buffer,
              isFirstPhrase,
            );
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

  private createPrefetchTransformStream(
    options: SpeechSynthesisRuntimeOptions,
    sequenceId: number,
  ): TransformStream<string, PrefetchedPhraseItem> {
    return new TransformStream<string, PrefetchedPhraseItem>(
      {
        transform: (phrase, controller) => {
          const trimmed = phrase.trim();
          if (trimmed && this.playbackSequenceId === sequenceId) {
            const audioPromise =
              SpeechSynthesisKokoroRuntime.synthesizeWithKokoro(
                trimmed,
                options,
              ).catch(() => null);
            controller.enqueue({
              audioPromise,
              phrase: trimmed,
            });
          }
        },
      },
      new CountQueuingStrategy({ highWaterMark: 4 }),
      new CountQueuingStrategy({ highWaterMark: 4 }),
    );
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
      SpeechSynthesisKokoroRuntime.cancel();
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
    const prefetchTransform = this.createPrefetchTransformStream(
      options,
      currentSeq,
    );
    const speechWritable = new WritableStream<PrefetchedPhraseItem>({
      write: async (item) => {
        if (
          item.phrase &&
          !abortController.signal.aborted &&
          this.playbackSequenceId === currentSeq
        ) {
          fullText = fullText ? `${fullText} ${item.phrase}` : item.phrase;
          const prefetchedAudio = await item.audioPromise;
          if (
            !abortController.signal.aborted &&
            this.playbackSequenceId === currentSeq
          ) {
            await SpeechSynthesisKokoroRuntime.playPrefetchedOrFallback(
              item.phrase,
              prefetchedAudio,
              options,
              {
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
                onStart: () => {
                  emitStartedOnce(item.phrase);
                },
              },
            );
          }
        }
      },
    });

    try {
      await sourceStream
        .pipeThrough(phraseTransform, { signal: abortController.signal })
        .pipeThrough(prefetchTransform, { signal: abortController.signal })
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
    SpeechSynthesisKokoroRuntime.cancel();
    this.pulse(
      SignalType.STOPPED,
      {
        lang: SpeechSynthesisKokoroRuntime.resolveBrowserLanguage(
          this.body?.lang,
        ),
        speaking: false,
      },
      replyTo,
    );
  }
}

export { SpeechSynthesisKokoro as SpeechSynthesis };

