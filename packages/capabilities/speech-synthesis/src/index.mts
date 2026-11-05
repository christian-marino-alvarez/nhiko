import { Capability, type Disposition, type Signal } from '@extensio/uca/core';
import {
  __ID__,
  AIM,
  CACHE_STORAGE_NAME,
  DEFAULT_LANGUAGE,
  DEFAULT_PITCH,
  DEFAULT_RATE,
  DEFAULT_REGION_BY_SUBTAG,
  DEFAULT_VITS_LENGTH_SCALE,
  DEFAULT_VITS_NOISE_SCALE,
  DEFAULT_VITS_NOISE_W,
  DEFAULT_VOLUME,
  ENHANCED_VOICE_TOKENS,
  FEMALE_VOICE_KEYWORDS,
  FIRST_PHRASE_MIN_CHARS,
  GOOGLE_VOICE_TOKENS,
  MALE_VOICE_KEYWORDS_BY_LOCALE,
  NEURAL_VOICE_BY_SUBTAG,
  ORT_WASM_BASE_URL,
  ORT_WASM_SIMD_URL,
  PIPER_DATA_URL,
  PIPER_WASM_URL,
  ROBOTIC_VOICE_TOKENS,
  SPANISH_ALLOPHONE_ID_MAP,
  type NeuralVoiceDescriptor,
} from './constants.mts';
import {
  errorPayloadSchema,
  preparePayloadSchema,
  readyPayloadSchema,
  speakPayloadSchema,
  statusPayloadSchema,
  stopPayloadSchema,
  streamPayloadSchema,
} from './schema.mts';
import {
  DataType,
  SignalType,
  type Body,
  type PreparePayload,
  type ReadyPayload,
  type SpeakPayload,
  type StreamPayload,
} from './types.mts';
import { InferenceSession, Tensor, env as ortEnv } from './vendor/ort-wasm.mjs';
import { createPiperPhonemize } from './vendor/piper-phonemize.mjs';

interface SpeechSynthesisRuntimeOptions {
  readonly lang: string;
  readonly rate: number;
  readonly pitch: number;
  readonly volume: number;
}

interface PrefetchedPiperItem {
  readonly phrase: string;
  readonly audioPromise: Promise<{
    pcm: Float32Array;
    sampleRate: number;
  } | null>;
}

interface PiperModelConfig {
  readonly audio: {
    readonly sample_rate: number;
    readonly quality?: string;
  };
  readonly espeak: {
    readonly voice: string;
  };
  readonly inference: {
    readonly noise_scale: number;
    readonly length_scale: number;
    readonly noise_w: number;
  };
  readonly speaker_id_map?: Record<string, number>;
}

interface LoadedPiperVoice {
  readonly session: InferenceSession;
  readonly config: PiperModelConfig;
  readonly descriptor: NeuralVoiceDescriptor;
}

type NativeSpeechSynthesis = NonNullable<typeof window.speechSynthesis>;

class SpeechSynthesisRuntime {
  private static voicesReadyPromise?: Promise<SpeechSynthesisVoice[]>;
  private static readonly activeUtterances = new Set<SpeechSynthesisUtterance>();
  private static audioCtx: AudioContext | null = null;
  private static activeAudioSource: AudioBufferSourceNode | null = null;
  private static playbackGeneration = 0;

  private static piperWasmBuffer: ArrayBuffer | null = null;
  private static piperDataBuffer: ArrayBuffer | null = null;
  private static piperDataBlobUrl: string | null = null;
  private static ortWasmBlobUrl: string | null = null;
  private static readonly voiceSessions = new Map<string, LoadedPiperVoice>();
  private static readonly warmupPromises = new Map<string, Promise<boolean>>();
  private static readonly synthesizedPcmCache = new Map<
    string,
    { pcm: Float32Array; sampleRate: number }
  >();
  private static readonly inFlightSynthesis = new Map<
    string,
    Promise<{ pcm: Float32Array; sampleRate: number } | null>
  >();
  private static synthesisChain: Promise<unknown> = Promise.resolve();

  private static resolveSynth(): NativeSpeechSynthesis | undefined {
    const scope = globalThis as typeof globalThis & {
      speechSynthesis?: NativeSpeechSynthesis;
    };
    return scope.speechSynthesis;
  }

  private static getAudioContext(): AudioContext | null {
    let ctx: AudioContext | null = null;
    if (typeof globalThis.AudioContext !== 'undefined') {
      if (
        !SpeechSynthesisRuntime.audioCtx ||
        SpeechSynthesisRuntime.audioCtx.state === 'closed'
      ) {
        SpeechSynthesisRuntime.audioCtx = new globalThis.AudioContext();
      }
      ctx = SpeechSynthesisRuntime.audioCtx;
    }
    return ctx;
  }

  public static resolveBrowserLanguage(preferredLang?: string): string {
    const trimmedPreferred = preferredLang?.trim() ?? '';
    const nav = globalThis.navigator as Navigator | undefined;
    const browserLanguages = Array.isArray(nav?.languages)
      ? nav.languages.map((item) => item?.trim() ?? '').filter(Boolean)
      : [];
    const rawCandidate =
      trimmedPreferred ||
      nav?.language?.trim() ||
      browserLanguages[0] ||
      DEFAULT_LANGUAGE;
    const normalized = rawCandidate.replace(/_/g, '-');
    const parts = normalized.split('-');
    const primary = (parts[0] || 'es').toLowerCase();
    let resolved = normalized;

    if (parts.length === 1) {
      const regionalMatch = browserLanguages
        .map((item) => item.replace(/_/g, '-'))
        .find(
          (item) =>
            item.toLowerCase().startsWith(`${primary}-`) && item.length >= 4,
        );
      resolved =
        regionalMatch ?? DEFAULT_REGION_BY_SUBTAG[primary] ?? DEFAULT_LANGUAGE;
    } else if (parts[1]) {
      resolved = `${primary}-${parts[1].toUpperCase()}`;
    }

    return resolved;
  }

  public static isSupported(): boolean {
    return (
      typeof globalThis.AudioContext !== 'undefined' ||
      (Boolean(SpeechSynthesisRuntime.resolveSynth()) &&
        typeof SpeechSynthesisUtterance !== 'undefined')
    );
  }

  private static resolveNeuralDescriptor(
    lang?: string,
  ): NeuralVoiceDescriptor | undefined {
    const effectiveLang = SpeechSynthesisRuntime.resolveBrowserLanguage(lang);
    const subtag =
      effectiveLang.toLowerCase().replace(/_/g, '-').split('-')[0] || 'es';
    return NEURAL_VOICE_BY_SUBTAG[subtag] ?? NEURAL_VOICE_BY_SUBTAG.es;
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

  private static sanitizePhonemeIds(rawIds: number[], subtag: string): number[] {
    let result: number[] = rawIds;
    if (rawIds.length > 0 && subtag === 'es') {
      result = rawIds.map((id) => SPANISH_ALLOPHONE_ID_MAP.get(id) ?? id);
    }
    return result;
  }

  private static splitPhonemeIdsIntoSentences(
    rawIds: number[],
    subtag: string,
  ): number[][] {
    const sentences: number[][] = [];
    if (rawIds.length > 0) {
      let current: number[] = [];
      for (let i = 0; i < rawIds.length; i += 1) {
        const rawId = rawIds[i]!;
        const id =
          subtag === 'es'
            ? (SPANISH_ALLOPHONE_ID_MAP.get(rawId) ?? rawId)
            : rawId;
        current.push(id);
        if (id === 2) {
          if (current.length > 3) {
            if (current[0] !== 1) {
              current.unshift(1, 0);
            }
            sentences.push(current);
          }
          current = [];
        }
      }
      if (current.length > 2) {
        if (current[0] !== 1) {
          current.unshift(1, 0);
        }
        if (current[current.length - 1] !== 2) {
          current.push(2);
        }
        sentences.push(current);
      }
    }
    return sentences;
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
        throw new Error(`HTTP ${response.status} fetching neural asset: ${url}`);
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
    const wasmTask = !SpeechSynthesisRuntime.piperWasmBuffer
      ? SpeechSynthesisRuntime.fetchCachedBuffer(
          PIPER_WASM_URL,
          'application/wasm',
        ).then((buf) => {
          SpeechSynthesisRuntime.piperWasmBuffer = buf;
        })
      : Promise.resolve();

    const dataTask =
      !SpeechSynthesisRuntime.piperDataBuffer ||
      !SpeechSynthesisRuntime.piperDataBlobUrl
        ? SpeechSynthesisRuntime.fetchCachedBuffer(
            PIPER_DATA_URL,
            'application/octet-stream',
          ).then((dataBuf) => {
            SpeechSynthesisRuntime.piperDataBuffer = dataBuf;
            if (!SpeechSynthesisRuntime.piperDataBlobUrl) {
              SpeechSynthesisRuntime.piperDataBlobUrl = URL.createObjectURL(
                new Blob([dataBuf], { type: 'application/octet-stream' }),
              );
            }
          })
        : Promise.resolve();

    const ortTask = !SpeechSynthesisRuntime.ortWasmBlobUrl
      ? SpeechSynthesisRuntime.fetchCachedBuffer(
          ORT_WASM_SIMD_URL,
          'application/wasm',
        )
          .then((ortBuf) => {
            SpeechSynthesisRuntime.ortWasmBlobUrl = URL.createObjectURL(
              new Blob([ortBuf], { type: 'application/wasm' }),
            );
          })
          .catch(() => {
            // Fallback to ORT CDN path if SIMD blob fails
          })
      : Promise.resolve();

    await Promise.all([wasmTask, dataTask, ortTask]);

    ortEnv.allowLocalModels = false;
    ortEnv.wasm.numThreads = 1;
    ortEnv.wasm.proxy = false;
    if (SpeechSynthesisRuntime.ortWasmBlobUrl) {
      ortEnv.wasm.wasmPaths = {
        'ort-wasm-simd.wasm': SpeechSynthesisRuntime.ortWasmBlobUrl,
        'ort-wasm.wasm': SpeechSynthesisRuntime.ortWasmBlobUrl,
      };
    } else {
      ortEnv.wasm.wasmPaths = ORT_WASM_BASE_URL;
    }
  }

  private static async phonemizeText(
    text: string,
    espeakVoice: string,
    lang: string,
  ): Promise<number[]> {
    await SpeechSynthesisRuntime.ensureRuntimeAssets();
    const subtag = lang.toLowerCase().replace(/_/g, '-').split('-')[0] || 'es';
    const normalizedText = SpeechSynthesisRuntime.normalizeTextForSpeech(
      text,
      lang,
    );
    const inputPayload = JSON.stringify([{ text: normalizedText }]);

    return new Promise<number[]>((resolve, reject) => {
      let resolved = false;
      createPiperPhonemize({
        getPreloadedPackage: () =>
          SpeechSynthesisRuntime.piperDataBuffer
            ? SpeechSynthesisRuntime.piperDataBuffer.slice(0)
            : null,
        locateFile: (file: string) => {
          let resolvedPath = file;
          if (file.endsWith('.data') && SpeechSynthesisRuntime.piperDataBlobUrl) {
            resolvedPath = SpeechSynthesisRuntime.piperDataBlobUrl;
          } else if (file.endsWith('.wasm')) {
            resolvedPath = PIPER_WASM_URL;
          }
          return resolvedPath;
        },
        print: (output: string) => {
          if (!resolved) {
            try {
              const parsed = JSON.parse(output) as { phoneme_ids?: number[] };
              if (Array.isArray(parsed.phoneme_ids)) {
                resolved = true;
                resolve(
                  SpeechSynthesisRuntime.sanitizePhonemeIds(
                    parsed.phoneme_ids,
                    subtag,
                  ),
                );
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
        wasmBinary: SpeechSynthesisRuntime.piperWasmBuffer
          ? SpeechSynthesisRuntime.piperWasmBuffer.slice(0)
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
    const descriptor = SpeechSynthesisRuntime.resolveNeuralDescriptor(lang);
    let resultPromise: Promise<boolean>;

    if (!descriptor) {
      resultPromise = Promise.resolve(false);
    } else if (SpeechSynthesisRuntime.voiceSessions.has(descriptor.id)) {
      resultPromise = Promise.resolve(true);
    } else {
      const existing = SpeechSynthesisRuntime.warmupPromises.get(descriptor.id);
      if (existing) {
        resultPromise = existing;
      } else {
        const pending = (async (): Promise<boolean> => {
          let loadedOk = false;
          try {
            const [, configBuf, onnxBuf] = await Promise.all([
              SpeechSynthesisRuntime.ensureRuntimeAssets(),
              SpeechSynthesisRuntime.fetchCachedBuffer(
                descriptor.configUrl,
                'application/json',
              ),
              SpeechSynthesisRuntime.fetchCachedBuffer(
                descriptor.onnxUrl,
                'application/octet-stream',
              ),
            ]);
            const config = JSON.parse(
              new TextDecoder().decode(configBuf),
            ) as PiperModelConfig;
            const session = await InferenceSession.create(onnxBuf);
            SpeechSynthesisRuntime.voiceSessions.set(descriptor.id, {
              config,
              descriptor,
              session,
            });

            // Silent 1-word JIT warm-up pass so WASM & ONNX kernels compile ahead of speech
            try {
              const warmIds = await SpeechSynthesisRuntime.phonemizeText(
                'hola',
                config.espeak?.voice || 'es',
                descriptor.lang,
              );
              if (warmIds.length > 0) {
                const bigWarmIds = BigInt64Array.from(
                  warmIds.map((id) => BigInt(id)),
                );
                const warmFeeds: Record<string, Tensor> = {
                  input: new Tensor('int64', bigWarmIds, [
                    1,
                    bigWarmIds.length,
                  ]),
                  input_lengths: new Tensor(
                    'int64',
                    BigInt64Array.from([BigInt(bigWarmIds.length)]),
                    [1],
                  ),
                  scales: new Tensor(
                    'float32',
                    new Float32Array([0.5, 1.0, 0.65]),
                    [3],
                  ),
                };
                if (
                  config.speaker_id_map &&
                  Object.keys(config.speaker_id_map).length > 0
                ) {
                  warmFeeds.sid = new Tensor(
                    'int64',
                    BigInt64Array.from([0n]),
                    [1],
                  );
                }
                await session.run(warmFeeds);
              }
            } catch {
              // Ignore warm-up pass warning
            }
            loadedOk = true;
          } catch {
            loadedOk = false;
          } finally {
            SpeechSynthesisRuntime.warmupPromises.delete(descriptor.id);
          }
          return loadedOk;
        })();
        SpeechSynthesisRuntime.warmupPromises.set(descriptor.id, pending);
        resultPromise = pending;
      }
    }
    return resultPromise;
  }

  public static async prepareVoiceEngine(
    lang?: string,
    rate = DEFAULT_RATE,
  ): Promise<ReadyPayload> {
    const effectiveLang = SpeechSynthesisRuntime.resolveBrowserLanguage(lang);
    const [voices, piperLoaded] = await Promise.all([
      SpeechSynthesisRuntime.ensureVoicesLoaded(),
      SpeechSynthesisRuntime.preloadNeuralModel(effectiveLang),
    ]);
    let payload: ReadyPayload;

    if (piperLoaded) {
      const descriptor =
        SpeechSynthesisRuntime.resolveNeuralDescriptor(effectiveLang);
      if (effectiveLang.toLowerCase().startsWith('es')) {
        await Promise.all([
          SpeechSynthesisRuntime.synthesizeWithPiper(
            'Hola, soy Nhiko.',
            effectiveLang,
            rate,
          ),
          SpeechSynthesisRuntime.synthesizeWithPiper(
            'Voy a ayudarte a encontrar piso, pero antes de empezar, ¿cómo te llamas?',
            effectiveLang,
            rate,
          ),
        ]).catch(() => {
          // Ignore greeting pre-synthesis errors
        });
      }
      payload = {
        engine: 'piper',
        lang: effectiveLang,
        ready: true,
        ...(descriptor?.id ? { voiceId: descriptor.id } : {}),
      };
    } else {
      const fallbackVoice = SpeechSynthesisRuntime.resolveBestVoice(
        effectiveLang,
        voices,
      );
      if (fallbackVoice || SpeechSynthesisRuntime.isSupported()) {
        payload = {
          engine: 'webspeech',
          lang: effectiveLang,
          ready: true,
          ...(fallbackVoice?.name ? { voiceId: fallbackVoice.name } : {}),
        };
      } else {
        payload = {
          engine: 'none',
          lang: effectiveLang,
          ready: false,
        };
      }
    }

    return payload;
  }

  private static trimRawPcmSilence(
    pcm: Float32Array,
    sampleRate: number,
  ): Float32Array {
    let trimmedResult = pcm;
    if (pcm.length >= sampleRate * 0.05) {
      const threshold = 0.005;
      const padSamples = Math.round(sampleRate * 0.012);
      let startIdx = 0;
      while (startIdx < pcm.length && Math.abs(pcm[startIdx]!) < threshold) {
        startIdx += 1;
      }
      startIdx = Math.max(0, startIdx - padSamples);

      let endIdx = pcm.length - 1;
      while (endIdx > startIdx && Math.abs(pcm[endIdx]!) < threshold) {
        endIdx -= 1;
      }
      endIdx = Math.min(pcm.length, endIdx + padSamples * 2);

      if (endIdx > startIdx) {
        const out = pcm.slice(startIdx, endIdx);
        const fadeInLen = Math.min(
          Math.round(sampleRate * 0.006),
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

  public static async synthesizeWithPiper(
    text: string,
    lang: string,
    rate = DEFAULT_RATE,
  ): Promise<{ pcm: Float32Array; sampleRate: number } | null> {
    const descriptor = SpeechSynthesisRuntime.resolveNeuralDescriptor(lang);
    const normalized = SpeechSynthesisRuntime.normalizeTextForSpeech(
      text,
      lang,
    );
    const effectiveRate = rate > 0 ? rate : DEFAULT_RATE;
    let resultPromise: Promise<{ pcm: Float32Array; sampleRate: number } | null>;

    if (!descriptor || !normalized) {
      resultPromise = Promise.resolve(null);
    } else {
      const cacheKey = `${descriptor.id}::${effectiveRate.toFixed(2)}::${normalized}`;
      const cached = SpeechSynthesisRuntime.synthesizedPcmCache.get(cacheKey);
      const inFlight = SpeechSynthesisRuntime.inFlightSynthesis.get(cacheKey);
      if (cached) {
        resultPromise = Promise.resolve({
          pcm: cached.pcm.slice(0),
          sampleRate: cached.sampleRate,
        });
      } else if (inFlight) {
        resultPromise = inFlight.then((res) =>
          res ? { pcm: res.pcm.slice(0), sampleRate: res.sampleRate } : null,
        );
      } else {
        const runSynthesis = async (): Promise<{
          pcm: Float32Array;
          sampleRate: number;
        } | null> => {
          let synthesized: { pcm: Float32Array; sampleRate: number } | null =
            null;
          const cachedAfterWait =
            SpeechSynthesisRuntime.synthesizedPcmCache.get(cacheKey);
          if (cachedAfterWait) {
            synthesized = {
              pcm: cachedAfterWait.pcm.slice(0),
              sampleRate: cachedAfterWait.sampleRate,
            };
          } else {
            // Wait up to 30s if model is downloading on first install or loading from Cache Storage;
            // once cached in Cache Storage, preloadNeuralModel resolves in ~300ms.
            const ready = await Promise.race<boolean>([
              SpeechSynthesisRuntime.preloadNeuralModel(lang),
              new Promise<boolean>((resolve) => {
                setTimeout(() => resolve(false), 30000);
              }),
            ]);
            const loaded = ready
              ? SpeechSynthesisRuntime.voiceSessions.get(descriptor.id)
              : undefined;

            if (loaded) {
              const { config, session } = loaded;
              const sampleRate =
                config.audio.sample_rate || descriptor.sampleRate || 22050;
              const subtag =
                lang.toLowerCase().replace(/_/g, '-').split('-')[0] || 'es';
              const phonemeIds = await SpeechSynthesisRuntime.phonemizeText(
                normalized,
                config.espeak?.voice || subtag,
                lang,
              );
              const sentences =
                SpeechSynthesisRuntime.splitPhonemeIdsIntoSentences(
                  phonemeIds,
                  subtag,
                );

              if (sentences.length > 0) {
                const noiseScale =
                  config.inference?.noise_scale ?? DEFAULT_VITS_NOISE_SCALE;
                const baseLengthScale =
                  DEFAULT_VITS_LENGTH_SCALE *
                  (config.inference?.length_scale ?? 1.0);
                const lengthScale = baseLengthScale / effectiveRate;
                const noiseW = DEFAULT_VITS_NOISE_W;
                const scales = new Float32Array([
                  noiseScale,
                  lengthScale,
                  noiseW,
                ]);
                const sentenceBuffers: Float32Array[] = [];

                for (const sentenceIds of sentences) {
                  const bigPhonemeIds = BigInt64Array.from(
                    sentenceIds.map((id) => BigInt(id)),
                  );
                  const inputLengths = BigInt64Array.from([
                    BigInt(bigPhonemeIds.length),
                  ]);
                  const feeds: Record<string, Tensor> = {
                    input: new Tensor('int64', bigPhonemeIds, [
                      1,
                      bigPhonemeIds.length,
                    ]),
                    input_lengths: new Tensor('int64', inputLengths, [1]),
                    scales: new Tensor('float32', scales, [3]),
                  };
                  if (
                    config.speaker_id_map &&
                    Object.keys(config.speaker_id_map).length > 0
                  ) {
                    feeds.sid = new Tensor(
                      'int64',
                      BigInt64Array.from([0n]),
                      [1],
                    );
                  }
                  const results = await session.run(feeds);
                  const outputTensor = results.output;
                  if (outputTensor?.data) {
                    const rawSentencePcm =
                      outputTensor.data instanceof Float32Array
                        ? outputTensor.data
                        : new Float32Array(outputTensor.data);
                    sentenceBuffers.push(
                      SpeechSynthesisRuntime.trimRawPcmSilence(
                        rawSentencePcm,
                        sampleRate,
                      ),
                    );
                  }
                }

                if (sentenceBuffers.length > 0) {
                  const pauseSamples = Math.round(sampleRate * 0.155);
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

                  if (SpeechSynthesisRuntime.synthesizedPcmCache.size > 48) {
                    const oldestKey =
                      SpeechSynthesisRuntime.synthesizedPcmCache
                        .keys()
                        .next().value;
                    if (oldestKey) {
                      SpeechSynthesisRuntime.synthesizedPcmCache.delete(
                        oldestKey,
                      );
                    }
                  }
                  SpeechSynthesisRuntime.synthesizedPcmCache.set(cacheKey, {
                    pcm: combinedPcm.slice(0),
                    sampleRate,
                  });
                  synthesized = {
                    pcm: combinedPcm,
                    sampleRate,
                  };
                }
              }
            }
          }
          return synthesized;
        };

        const nextSynthesis = SpeechSynthesisRuntime.synthesisChain
          .then(runSynthesis, runSynthesis)
          .finally(() => {
            SpeechSynthesisRuntime.inFlightSynthesis.delete(cacheKey);
          });
        SpeechSynthesisRuntime.inFlightSynthesis.set(cacheKey, nextSynthesis);
        SpeechSynthesisRuntime.synthesisChain = nextSynthesis.catch(() => null);
        resultPromise = nextSynthesis;
      }
    }
    return resultPromise;
  }

  private static async playPcmBuffer(
    pcm: Float32Array,
    sampleRate: number,
    options: SpeechSynthesisRuntimeOptions,
    generation: number,
    callbacks?: {
      onStart?: () => void;
      onEnd?: () => void;
    },
  ): Promise<boolean> {
    const ctx = SpeechSynthesisRuntime.getAudioContext();
    let played = false;

    if (ctx && generation === SpeechSynthesisRuntime.playbackGeneration) {
      if (ctx.state === 'suspended') {
        await ctx.resume().catch(() => {
          // Ignore resume errors
        });
      }

      if (
        ctx.state === 'running' &&
        generation === SpeechSynthesisRuntime.playbackGeneration
      ) {
        if (SpeechSynthesisRuntime.activeAudioSource) {
          try {
            SpeechSynthesisRuntime.activeAudioSource.onended = null;
            SpeechSynthesisRuntime.activeAudioSource.stop();
          } catch {
            // Ignore stop errors
          }
          SpeechSynthesisRuntime.activeAudioSource = null;
        }

        const audioBuffer = ctx.createBuffer(1, pcm.length, sampleRate);
        audioBuffer.getChannelData(0).set(pcm);

        callbacks?.onStart?.();
        await new Promise<void>((resolve) => {
          let settled = false;
          const source = ctx.createBufferSource();
          source.buffer = audioBuffer;
          source.playbackRate.value = 1.0;
          SpeechSynthesisRuntime.activeAudioSource = source;

          const antiMetallicLowpass = ctx.createBiquadFilter();
          antiMetallicLowpass.type = 'lowpass';
          antiMetallicLowpass.frequency.value = 7800;
          antiMetallicLowpass.Q.value = 0.707;

          const gainNode = ctx.createGain();
          gainNode.gain.value = options.volume * 0.9;

          source
            .connect(antiMetallicLowpass)
            .connect(gainNode)
            .connect(ctx.destination);

          const maxPlaybackMs =
            Math.ceil((pcm.length / sampleRate) * 1000) + 800;
          const finishPlayback = () => {
            if (!settled) {
              settled = true;
              clearTimeout(safetyTimer);
              if (SpeechSynthesisRuntime.activeAudioSource === source) {
                SpeechSynthesisRuntime.activeAudioSource = null;
              }
              callbacks?.onEnd?.();
              resolve();
            }
          };
          const safetyTimer = setTimeout(finishPlayback, maxPlaybackMs);

          source.onended = () => {
            finishPlayback();
          };

          source.start(0);
        });
        played = true;
      }
    }

    return played;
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

      // 2. Fallback Quality & Cross-PC Consistency Tier (Option 1):
      // Prioritize Chrome's built-in Google Neural Voices FIRST when online so every PC
      // (Windows, macOS, Linux, ChromeOS) uses the exact same fallback voice, falling back
      // to OS Enhanced/Neural voices or local voices when offline.
      const isOnline =
        typeof globalThis.navigator === 'undefined' ||
        globalThis.navigator.onLine !== false;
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
      } else if (!isOnline && isCloudNeuralVoice) {
        score -= 400;
      } else if (isGoogleVoice && isOnline) {
        score += 620;
      } else if (!isCloudNeuralVoice && isEnhancedQuality) {
        score += 600;
      } else if (!isCloudNeuralVoice) {
        score += 500;
      } else if (isEnhancedQuality) {
        score += 420;
      } else if (isCloudNeuralVoice && isOnline) {
        score += 340;
      } else {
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

  private static async speakWithWebSpeechFallback(
    trimmed: string,
    options: SpeechSynthesisRuntimeOptions,
    callbacks?: {
      onStart?: () => void;
      onEnd?: () => void;
      onError?: (error: string) => void;
    },
  ): Promise<void> {
    const synth = SpeechSynthesisRuntime.resolveSynth();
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
      const localVoices = voices.filter((v) => v.localService !== false);
      const localFallbackVoice = SpeechSynthesisRuntime.resolveBestVoice(
        effectiveLang,
        localVoices,
      );

      resultPromise = new Promise<void>((resolve) => {
        let settled = false;
        let hasStarted = false;
        let retriedWithLocalVoice = false;
        let idleTicksAfterStart = 0;
        let utteranceRef: SpeechSynthesisUtterance | undefined;
        let startWatchdogTimer: ReturnType<typeof setTimeout> | undefined;
        let watchdogTimer: ReturnType<typeof setInterval> | undefined;
        let maxDurationTimer: ReturnType<typeof setTimeout> | undefined;

        const clearTimers = () => {
          if (startWatchdogTimer !== undefined) {
            clearTimeout(startWatchdogTimer);
            startWatchdogTimer = undefined;
          }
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
            if (!hasStarted) {
              hasStarted = true;
              callbacks?.onStart?.();
            }
            callbacks?.onEnd?.();
            resolve();
          }
        };

        const launchUtterance = (voiceToUse?: SpeechSynthesisVoice) => {
          if (!settled) {
            if (utteranceRef) {
              SpeechSynthesisRuntime.activeUtterances.delete(utteranceRef);
              utteranceRef.onstart = null;
              utteranceRef.onend = null;
              utteranceRef.onerror = null;
              utteranceRef = undefined;
            }
            try {
              if (synth.speaking || synth.pending) {
                synth.cancel();
              }
            } catch {
              // Ignore cancel errors
            }

            const utterance = new SpeechSynthesisUtterance(trimmed);
            utteranceRef = utterance;
            SpeechSynthesisRuntime.activeUtterances.add(utterance);
            utterance.lang = voiceToUse?.lang || effectiveLang;
            utterance.rate = options.rate;
            utterance.pitch = options.pitch;
            utterance.volume = options.volume;
            if (voiceToUse) {
              utterance.voice = voiceToUse;
            }
            utterance.onstart = () => {
              hasStarted = true;
              idleTicksAfterStart = 0;
              if (startWatchdogTimer !== undefined) {
                clearTimeout(startWatchdogTimer);
                startWatchdogTimer = undefined;
              }
              callbacks?.onStart?.();
            };
            utterance.onend = () => {
              finish();
            };
            utterance.onerror = (event: SpeechSynthesisErrorEvent) => {
              const errCode = String(event?.error ?? 'unknown');
              if (
                !hasStarted &&
                !retriedWithLocalVoice &&
                errCode !== 'interrupted' &&
                errCode !== 'canceled'
              ) {
                retriedWithLocalVoice = true;
                launchUtterance(localFallbackVoice);
              } else {
                if (errCode !== 'interrupted' && errCode !== 'canceled') {
                  callbacks?.onError?.(errCode);
                }
                finish();
              }
            };

            if (synth.paused) {
              try {
                synth.resume();
              } catch {
                // Ignore resume errors
              }
            }

            if (startWatchdogTimer !== undefined) {
              clearTimeout(startWatchdogTimer);
            }
            startWatchdogTimer = setTimeout(() => {
              if (!settled && !hasStarted) {
                if (!retriedWithLocalVoice) {
                  retriedWithLocalVoice = true;
                  launchUtterance(
                    voiceToUse !== localFallbackVoice
                      ? localFallbackVoice
                      : undefined,
                  );
                } else {
                  finish();
                }
              }
            }, 900);

            synth.speak(utterance);
          }
        };

        try {
          const estimatedDurationMs = Math.max(8000, trimmed.length * 120);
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

          launchUtterance(selectedVoice ?? localFallbackVoice);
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
    const generation = SpeechSynthesisRuntime.playbackGeneration;

    if (!trimmed) {
      callbacks?.onStart?.();
      callbacks?.onEnd?.();
    } else {
      let playedWithNeuralVits = false;
      if (
        prefetchedAudio &&
        generation === SpeechSynthesisRuntime.playbackGeneration
      ) {
        try {
          playedWithNeuralVits = await SpeechSynthesisRuntime.playPcmBuffer(
            prefetchedAudio.pcm,
            prefetchedAudio.sampleRate,
            options,
            generation,
            callbacks,
          );
        } catch {
          playedWithNeuralVits = false;
        }
      }

      if (
        !playedWithNeuralVits &&
        generation === SpeechSynthesisRuntime.playbackGeneration
      ) {
        await SpeechSynthesisRuntime.speakWithWebSpeechFallback(
          trimmed,
          options,
          callbacks,
        );
      }
    }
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
    const trimmed = text.trim();
    const piperAudio = trimmed
      ? await SpeechSynthesisRuntime.synthesizeWithPiper(
          trimmed,
          options.lang,
          options.rate,
        ).catch(() => null)
      : null;
    await SpeechSynthesisRuntime.playPrefetchedOrFallback(
      trimmed,
      piperAudio,
      options,
      callbacks,
    );
  }

  public static cancel(): void {
    SpeechSynthesisRuntime.playbackGeneration += 1;
    if (SpeechSynthesisRuntime.activeAudioSource) {
      try {
        SpeechSynthesisRuntime.activeAudioSource.onended = null;
        SpeechSynthesisRuntime.activeAudioSource.stop();
      } catch {
        // Ignore stop errors
      }
      SpeechSynthesisRuntime.activeAudioSource = null;
    }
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
        lang: SpeechSynthesisRuntime.resolveBrowserLanguage(),
        pitch: DEFAULT_PITCH,
        rate: DEFAULT_RATE,
        volume: DEFAULT_VOLUME,
      },
    },
    reactTo: SpeechSynthesis.resolveReactTo(),
    inputs: [
      {
        signal: SignalType.PREPARE,
        type: DataType.PREPARE_PAYLOAD,
        schema: preparePayloadSchema,
        description:
          'Precalentar y verificar el modelo neural Piper VITS ONNX en RAM o habilitar el fallback avanzado de Google Chrome antes de permitir la entrada en sesión',
        handler: SpeechSynthesis.prototype.handlePrepare,
      },
      {
        signal: SignalType.SPEAK,
        type: DataType.SPEAK_PAYLOAD,
        schema: speakPayloadSchema,
        description:
          'Sintetizar y pronunciar una locución de texto mediante Piper VITS Neural ONNX (Opción 2) con respaldo automático en las voces neurales de Google Chrome (Opción 1)',
        handler: SpeechSynthesis.prototype.handleSpeak,
      },
      {
        signal: SignalType.STREAM,
        type: DataType.STREAM_PAYLOAD,
        schema: streamPayloadSchema,
        description:
          'Consumir un ReadableStream<string> de deltas de texto, transformarlo en oraciones completas mediante TransformStream y pronunciarlas sin cortes con Piper VITS Neural ONNX o fallback de Chrome',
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
        signal: SignalType.READY,
        type: DataType.READY_PAYLOAD,
        schema: readyPayloadSchema,
        description:
          'Confirmación de que el motor de síntesis de voz (Piper VITS ONNX o fallback avanzado de Google Chrome) está cargado y listo para entrar en sesión',
      },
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
        SignalType.PREPARE,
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
      const lang = SpeechSynthesisRuntime.resolveBrowserLanguage(
        this.body?.lang,
      );
      void SpeechSynthesisRuntime.prepareVoiceEngine(
        lang,
        this.body?.rate ?? DEFAULT_RATE,
      ).then((readyPayload) => {
        this.pulse(SignalType.READY, readyPayload);
      });
    }
  }

  private handlePrepare(signal: Signal): void {
    const {
      source: replyTo,
      value,
    } = signal;
    const payload = this.extractPayload<PreparePayload>(value);
    const lang = SpeechSynthesisRuntime.resolveBrowserLanguage(
      payload?.lang ?? this.body?.lang,
    );
    void SpeechSynthesisRuntime.prepareVoiceEngine(
      lang,
      this.body?.rate ?? DEFAULT_RATE,
    ).then((readyPayload) => {
      this.pulse(SignalType.READY, readyPayload, replyTo);
    });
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

  private static findClauseBoundaryIndex(
    buffer: string,
    isFirstPhrase: boolean,
  ): number {
    let boundaryIndex = -1;
    const newlineIndex = buffer.indexOf('\n');
    if (newlineIndex >= 0) {
      boundaryIndex = newlineIndex + 1;
    } else {
      const sentencePattern = isFirstPhrase
        ? new RegExp(`^[\\s\\S]{${FIRST_PHRASE_MIN_CHARS},}?[.!?;](\\s+|$)`)
        : /^[\s\S]{36,}?[.!?;](\s+|$)/;
      const sentenceMatch = sentencePattern.exec(buffer);
      if (sentenceMatch) {
        boundaryIndex = sentenceMatch[0].length;
      } else if (buffer.length >= 75) {
        const clauseMatch = /^[\s\S]{38,}?[,;:](\s+|$)/.exec(buffer);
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
          let boundary = SpeechSynthesis.findClauseBoundaryIndex(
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
            boundary = SpeechSynthesis.findClauseBoundaryIndex(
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
  ): TransformStream<string, PrefetchedPiperItem> {
    return new TransformStream<string, PrefetchedPiperItem>(
      {
        transform: (phrase, controller) => {
          const trimmed = phrase.trim();
          if (trimmed && this.playbackSequenceId === sequenceId) {
            const audioPromise = SpeechSynthesisRuntime.synthesizeWithPiper(
              trimmed,
              options.lang,
              options.rate,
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
    const prefetchTransform = this.createPrefetchTransformStream(
      options,
      currentSeq,
    );
    const speechWritable = new WritableStream<PrefetchedPiperItem>({
      write: async (item) => {
        if (
          item.phrase &&
          !abortController.signal.aborted &&
          this.playbackSequenceId === currentSeq
        ) {
          fullText = fullText ? `${fullText} ${item.phrase}` : item.phrase;
          let prefetchedAudio = await item.audioPromise;
          if (
            !prefetchedAudio &&
            !abortController.signal.aborted &&
            this.playbackSequenceId === currentSeq
          ) {
            prefetchedAudio = await SpeechSynthesisRuntime.synthesizeWithPiper(
              item.phrase,
              options.lang,
              options.rate,
            ).catch(() => null);
          }
          if (
            !abortController.signal.aborted &&
            this.playbackSequenceId === currentSeq
          ) {
            await SpeechSynthesisRuntime.playPrefetchedOrFallback(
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
        if (fullText && !startedEmitted) {
          emitStartedOnce(fullText);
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
