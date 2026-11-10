import {
  Capability,
  type Disposition,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import {
  __ID__,
  AIM,
  SignalType,
  DataType,
  DEFAULT_LANGUAGE,
  DEFAULT_VITS_NOISE_SCALE,
  DEFAULT_VITS_LENGTH_SCALE,
  DEFAULT_VITS_NOISE_W,
  PIPER_ASSETS_PATH,
  PIPER_WASM_FILE,
  PIPER_DATA_FILE,
  ORT_WASM_PATH,
  NEURAL_VOICE_BY_SUBTAG,
  SPANISH_ALLOPHONE_ID_MAP,
  type NeuralVoiceDescriptor,
} from './constants.mjs';
import {
  piperBodySchema,
  piperCheckSuitabilityPayloadSchema,
  piperPreloadPayloadSchema,
  piperCreateSessionPayloadSchema,
  piperWarmPayloadSchema,
  piperPreparePayloadSchema,
  piperVoicesPayloadSchema,
  piperLanguagesPayloadSchema,
  piperStreamPayloadSchema,
  piperStopPayloadSchema,
  piperPausePayloadSchema,
  piperResumePayloadSchema,
  piperSuitabilityResultSchema,
  piperPreloadedResultSchema,
  piperSessionCreatedResultSchema,
  piperWarmedResultSchema,
  piperReadyResultSchema,
  piperVoicesResultSchema,
  piperLanguagesResultSchema,
  piperStatusResultSchema,
  piperErrorResultSchema,
} from './schema.mjs';
import type {
  PiperBody,
  PiperCheckSuitabilityPayload,
  PiperPreloadPayload,
  PiperCreateSessionPayload,
  PiperWarmPayload,
  PiperPreparePayload,
  PiperVoicesPayload,
  PiperLanguagesPayload,
  PiperStreamPayload,
} from './types.mjs';
import { createPiperPhonemize } from './vendor/piper-phonemize.mjs';
import { createPhraseTransformStream } from './phrase-stream.mts';
import * as ort from 'onnxruntime-web/wasm';

export {
  __ID__,
  AIM,
  SignalType,
  DataType,
  DEFAULT_LANGUAGE,
  NEURAL_VOICE_BY_SUBTAG,
};

interface CachedVoiceSession {
  readonly session: ort.InferenceSession;
  readonly config: any;
}

export class Piper extends Capability<PiperBody> {
  static readonly __ID__: string = __ID__;
  static readonly AIM: string = AIM;

  private static phonemizeInstance: any = null;
  private static phonemizePromise: Promise<any> | null = null;
  private static preloadPromise: Promise<void> | null = null;
  private static readonly voiceSessionCache: Map<string, CachedVoiceSession> = new Map();
  private static activeAudioContext: AudioContext | null = null;
  private static activeSource: AudioBufferSourceNode | null = null;
  private activeStreamAbortController: AbortController | null = null;
  private static phonemizeMutex: Promise<any> = Promise.resolve();
  private static phonemizeStdoutHandler: ((output: string) => void) | null = null;
  private static phonemizeStderrHandler: ((err: string) => void) | null = null;

  static override disposition: Disposition<PiperBody> = {
    aim: {
      description: AIM,
      body: {
        status: 'idle',
        isSupported: false,
        hasWasmSimd: false,
        isPreloaded: false,
      },
    },
    reactTo: [
      SignalType.CHECK_SUITABILITY,
      SignalType.PRELOAD,
      SignalType.CREATE_SESSION,
      SignalType.WARM,
      SignalType.PREPARE,
      SignalType.VOICES,
      SignalType.LANGUAGES,
      SignalType.STREAM,
      SignalType.STOP,
      SignalType.PAUSE,
      SignalType.RESUME,
    ],
    inputs: [
      {
        signal: SignalType.CHECK_SUITABILITY,
        type: DataType.CHECK_SUITABILITY_PAYLOAD,
        schema: piperCheckSuitabilityPayloadSchema,
        description: 'Verificar soporte de WebAssembly SIMD y AudioContext en Offscreen',
        handler: Piper.prototype.handleCheckSuitability,
      },
      {
        signal: SignalType.PRELOAD,
        type: DataType.PRELOAD_PAYLOAD,
        schema: piperPreloadPayloadSchema,
        description: 'Cargar runtimes WebAssembly y fonetizador empaquetados en la extensión',
        handler: Piper.prototype.handlePreload,
      },
      {
        signal: SignalType.CREATE_SESSION,
        type: DataType.CREATE_SESSION_PAYLOAD,
        schema: piperCreateSessionPayloadSchema,
        description: 'Crear sesión de inferencia ONNX para el modelo de voz',
        handler: Piper.prototype.handleCreateSession,
      },
      {
        signal: SignalType.WARM,
        type: DataType.WARM_PAYLOAD,
        schema: piperWarmPayloadSchema,
        description: 'Precalentar sesión de inferencia con pase JIT silencioso para los idiomas indicados',
        handler: Piper.prototype.handleWarm,
      },
      {
        signal: SignalType.PREPARE,
        type: DataType.PREPARE_PAYLOAD,
        schema: piperPreparePayloadSchema,
        description: 'Orquestar preparación completa de Piper (preload + sesión + warmup)',
        handler: Piper.prototype.handlePrepare,
      },
      {
        signal: SignalType.VOICES,
        type: DataType.VOICES_PAYLOAD,
        schema: piperVoicesPayloadSchema,
        description: 'Consultar catálogo de voces neuronales disponibles',
        handler: Piper.prototype.handleVoices,
      },
      {
        signal: SignalType.LANGUAGES,
        type: DataType.LANGUAGES_PAYLOAD,
        schema: piperLanguagesPayloadSchema,
        description: 'Consultar idiomas soportados por Piper',
        handler: Piper.prototype.handleLanguages,
      },
      {
        signal: SignalType.STREAM,
        type: DataType.STREAM_PAYLOAD,
        schema: piperStreamPayloadSchema,
        description: 'Sintetizar en tiempo real un ReadableStream de texto, frase a frase con precarga de la siguiente',
        handler: Piper.prototype.handleStream,
      },
      {
        signal: SignalType.STOP,
        type: DataType.STOP_PAYLOAD,
        schema: piperStopPayloadSchema,
        description: 'Detener locución activa en curso',
        handler: Piper.prototype.handleStop,
      },
      {
        signal: SignalType.PAUSE,
        type: DataType.PAUSE_PAYLOAD,
        schema: piperPausePayloadSchema,
        description: 'Pausar la reproducción suspendiendo el AudioContext',
        handler: Piper.prototype.handlePause,
      },
      {
        signal: SignalType.RESUME,
        type: DataType.RESUME_PAYLOAD,
        schema: piperResumePayloadSchema,
        description: 'Reanudar la reproducción pausada',
        handler: Piper.prototype.handleResume,
      },
    ],
    outputs: [
      {
        signal: SignalType.SUITABILITY,
        type: DataType.SUITABILITY_RESULT,
        schema: piperSuitabilityResultSchema,
        description: 'Informe de idoneidad y soporte de WASM SIMD',
      },
      {
        signal: SignalType.PRELOADED,
        type: DataType.PRELOADED_RESULT,
        schema: piperPreloadedResultSchema,
        description: 'Confirmación de runtimes WASM precargados',
      },
      {
        signal: SignalType.SESSION_CREATED,
        type: DataType.SESSION_CREATED_RESULT,
        schema: piperSessionCreatedResultSchema,
        description: 'Confirmación de sesión ONNX creada con éxito',
      },
      {
        signal: SignalType.WARMED,
        type: DataType.WARMED_RESULT,
        schema: piperWarmedResultSchema,
        description: 'Confirmación de kernels precalentados para idiomas seleccionados',
      },
      {
        signal: SignalType.READY,
        type: DataType.READY_RESULT,
        schema: piperReadyResultSchema,
        description: 'Confirmación de Piper preparado y listo para sintetizar',
      },
      {
        signal: SignalType.VOICES_RESULT,
        type: DataType.VOICES_RESULT,
        schema: piperVoicesResultSchema,
        description: 'Lista de voces neuronales disponibles',
      },
      {
        signal: SignalType.LANGUAGES_RESULT,
        type: DataType.LANGUAGES_RESULT,
        schema: piperLanguagesResultSchema,
        description: 'Lista de idiomas soportados',
      },
      {
        signal: SignalType.SPOKEN,
        type: DataType.STATUS_RESULT,
        schema: piperStatusResultSchema,
        description: 'Notificación de locución completada con éxito',
      },
      {
        signal: SignalType.STOPPED,
        type: DataType.STATUS_RESULT,
        schema: piperStatusResultSchema,
        description: 'Notificación de locución cancelada',
      },
      {
        signal: SignalType.PAUSED,
        type: DataType.STATUS_RESULT,
        schema: piperStatusResultSchema,
        description: 'Notificación de locución pausada',
      },
      {
        signal: SignalType.RESUMED,
        type: DataType.STATUS_RESULT,
        schema: piperStatusResultSchema,
        description: 'Notificación de locución reanudada',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR_RESULT,
        schema: piperErrorResultSchema,
        description: 'Notificación de error en Piper',
      },
    ],
  };

  constructor(id: string = Piper.__ID__) {
    super(id);
  }

  private static checkWasmSimdSupport(): boolean {
    try {
      return (
        typeof WebAssembly === 'object' &&
        typeof WebAssembly.validate === 'function' &&
        WebAssembly.validate(
          new Uint8Array([
            0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00, 0x01, 0x05, 0x01, 0x60,
            0x00, 0x01, 0x7b, 0x03, 0x02, 0x01, 0x00, 0x0a, 0x16, 0x01, 0x14, 0x00,
            0xfd, 0x0c, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
            0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x0b,
          ])
        )
      );
    } catch {
      return false;
    }
  }

  private resolveDescriptor(lang?: string): NeuralVoiceDescriptor {
    const rawLang = (lang ?? DEFAULT_LANGUAGE).toLowerCase();
    const subtag = rawLang.split(/[-_]/)[0];
    return NEURAL_VOICE_BY_SUBTAG[subtag] ?? NEURAL_VOICE_BY_SUBTAG['es'];
  }

  /** Resuelve un recurso empaquetado en la extensión (sin red). */
  private static assetUrl(relativePath: string): string {
    const runtime = (globalThis as any).chrome?.runtime;
    return runtime?.getURL ? runtime.getURL(relativePath) : `/${relativePath}`;
  }

  private static async fetchBundled(relativePath: string): Promise<ArrayBuffer> {
    const url = Piper.assetUrl(relativePath);
    const resp = await fetch(url);
    if (!resp.ok) {
      throw new Error(`Recurso empaquetado no encontrado (${resp.status}): ${relativePath}`);
    }
    return await resp.arrayBuffer();
  }

  private async preloadRuntimes(): Promise<void> {
    if (Piper.preloadPromise) return Piper.preloadPromise;

    Piper.preloadPromise = (async () => {
      console.log('[Piper] 🚀 Cargando Piper Phonemize y ONNX WASM empaquetados...');
      const [phonemizeWasmBuf, phonemizeDataBuf] = await Promise.all([
        Piper.fetchBundled(PIPER_ASSETS_PATH + PIPER_WASM_FILE),
        Piper.fetchBundled(PIPER_ASSETS_PATH + PIPER_DATA_FILE),
      ]);

      Piper.phonemizeInstance = await createPiperPhonemize({
        wasmBinary: phonemizeWasmBuf,
        locateFile: (file: string) => Piper.assetUrl(PIPER_ASSETS_PATH + file),
        getPreloadedPackage: () => phonemizeDataBuf.slice(0),
        print: (output: string) => Piper.phonemizeStdoutHandler?.(output),
        printErr: (err: string) => Piper.phonemizeStderrHandler?.(err),
      });

      console.log('[Piper] ✅ Piper Phonemize inicializado correctamente.');
    })().catch((err) => {
      Piper.preloadPromise = null;
      throw err;
    });
    return Piper.preloadPromise;
  }

  private async loadVoiceSession(descriptor: NeuralVoiceDescriptor): Promise<CachedVoiceSession> {
    const cached = Piper.voiceSessionCache.get(descriptor.id);
    if (cached) return cached;

    console.log(`[Piper] 📥 Inicializando sesión ONNX para voz "${descriptor.name}" (${descriptor.id})...`);

    const [onnxBuffer, configBuffer] = await Promise.all([
      Piper.fetchBundled(PIPER_ASSETS_PATH + descriptor.onnxFile),
      Piper.fetchBundled(PIPER_ASSETS_PATH + descriptor.configFile),
    ]);

    const configText = new TextDecoder('utf-8').decode(configBuffer);
    const config = JSON.parse(configText);

    ort.env.wasm.wasmPaths = Piper.assetUrl(ORT_WASM_PATH);
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.proxy = false;

    const sessionOptions: any = {
      executionProviders: ['wasm'],
      graphOptimizationLevel: 'all',
    };

    const session = await ort.InferenceSession.create(new Uint8Array(onnxBuffer), sessionOptions);

    const voiceSession: CachedVoiceSession = { session, config };
    Piper.voiceSessionCache.set(descriptor.id, voiceSession);
    console.log(`[Piper] ✅ Sesión ONNX lista para voz "${descriptor.name}".`);
    return voiceSession;
  }

  public handleCheckSuitability(signal: Signal): void {
    const payload = signal.value as PiperCheckSuitabilityPayload | undefined;
    const lang = payload?.lang ?? DEFAULT_LANGUAGE;
    const hasWasmSimd = Piper.checkWasmSimdSupport();
    const hasAudioContext = typeof AudioContext !== 'undefined' || typeof (globalThis as any).webkitAudioContext !== 'undefined';
    const supported = hasWasmSimd && hasAudioContext;
    const descriptor = this.resolveDescriptor(lang);

    this.pulse(SignalType.SUITABILITY, {
      supported,
      hasWasmSimd,
      voiceId: descriptor.id,
      sampleRate: descriptor.sampleRate,
      speakerId: descriptor.speakerId ?? 0,
      recommendation: supported
        ? `Piper VITS WASM SIMD disponible con voz local (${descriptor.name}).`
        : 'WASM SIMD no soportado en esta máquina.',
    });
  }

  public handlePreload(_signal: Signal): void {
    (async () => {
      try {
        await this.preloadRuntimes();
        this.pulse(SignalType.PRELOADED, {
          preloaded: true,
          runtimes: ['piper_phonemize.wasm', 'ort-wasm-simd.wasm'],
        });
      } catch (err: any) {
        console.error('[Piper] ❌ Error en precarga de runtimes:', err);
        this.pulse(SignalType.ERROR, {
          error: err?.message ?? String(err),
          operation: 'piper.preload',
        });
      }
    })();
  }

  public handleCreateSession(signal: Signal): void {
    const payload = signal.value as PiperCreateSessionPayload | undefined;
    const descriptor = this.resolveDescriptor(payload?.lang);
    (async () => {
      try {
        await this.loadVoiceSession(descriptor);
        this.pulse(SignalType.SESSION_CREATED, {
          created: true,
          voiceId: descriptor.id,
          sampleRate: descriptor.sampleRate,
        });
      } catch (err: any) {
        console.error('[Piper] ❌ Error creando sesión ONNX:', err);
        this.pulse(SignalType.ERROR, {
          error: err?.message ?? String(err),
          operation: 'piper.create-session',
        });
      }
    })();
  }

  public handleWarm(signal: Signal): void {
    const payload = signal.value as PiperWarmPayload | undefined;
    const targetLangs =
      payload?.languages && payload.languages.length > 0
        ? payload.languages
        : [payload?.lang ?? DEFAULT_LANGUAGE];

    (async () => {
      try {
        await this.preloadRuntimes();
        const warmedLangs: string[] = [];

        for (const lang of targetLangs) {
          const descriptor = this.resolveDescriptor(lang);
          const voiceSession = await this.loadVoiceSession(descriptor);
          try {
            const warmPhonemes = await Piper.phonemizeTextToIds(
              'hola',
              voiceSession.config.espeak?.voice ?? 'es',
              descriptor.applyAllophoneMap ?? false
            );
            if (warmPhonemes.length > 0) {
              const feeds: Record<string, any> = {
                input: new ort.Tensor(
                  'int64',
                  new BigInt64Array(warmPhonemes.map((id) => BigInt(id))),
                  [1, warmPhonemes.length]
                ),
                input_lengths: new ort.Tensor(
                  'int64',
                  new BigInt64Array([BigInt(warmPhonemes.length)]),
                  [1]
                ),
                scales: new ort.Tensor('float32', new Float32Array([0.5, 1.0, 0.7]), [3]),
              };
              const isMultiSpeaker = (voiceSession.config.num_speakers ?? 1) > 1;
              if (
                isMultiSpeaker &&
                descriptor.speakerId !== undefined &&
                descriptor.speakerId !== null
              ) {
                feeds.sid = new ort.Tensor(
                  'int64',
                  new BigInt64Array([BigInt(descriptor.speakerId)]),
                  [1]
                );
              }
              await voiceSession.session.run(feeds);
            }
          } catch (warmErr) {
            console.warn(`[Piper] Precalentamiento JIT omitido para ${lang}:`, warmErr);
          }
          warmedLangs.push(descriptor.lang);
        }

        this.pulse(SignalType.WARMED, {
          warmed: true,
          languages: warmedLangs,
        });
      } catch (err: any) {
        console.error('[Piper] ❌ Error en precalentamiento:', err);
        this.pulse(SignalType.ERROR, {
          error: err?.message ?? String(err),
          operation: 'piper.warm',
        });
      }
    })();
  }

  public handleVoices(signal: Signal): void {
    const payload = signal.value as PiperVoicesPayload | undefined;
    const filterLang = payload?.lang?.toLowerCase();

    let list = Object.values(NEURAL_VOICE_BY_SUBTAG).map((v) => ({
      id: v.id,
      name: v.name,
      lang: v.lang,
      sampleRate: v.sampleRate,
      speakerId: v.speakerId,
    }));

    if (filterLang) {
      list = list.filter((v) => v.lang.toLowerCase().startsWith(filterLang));
    }

    this.pulse(SignalType.VOICES_RESULT, {
      voices: list,
    });
  }

  public handleLanguages(_signal: Signal): void {
    const langs = Array.from(
      new Set(Object.values(NEURAL_VOICE_BY_SUBTAG).map((v) => v.lang))
    );
    this.pulse(SignalType.LANGUAGES_RESULT, {
      languages: langs,
    });
  }

  public handlePrepare(signal: Signal): void {
    const payload = signal.value as PiperPreparePayload | undefined;
    const descriptor = this.resolveDescriptor(payload?.lang);
    const hasWasmSimd = Piper.checkWasmSimdSupport();

    if (!hasWasmSimd) {
      this.pulse(SignalType.ERROR, {
        error: 'WASM SIMD no soportado',
        operation: 'piper.prepare',
      });
      return;
    }

    (async () => {
      try {
        await this.preloadRuntimes();
        const voiceSession = await this.loadVoiceSession(descriptor);

        // Pase JIT silencioso de 1 palabra para inicializar kernels ONNX sin latencia de turno
        try {
          const warmPhonemes = await Piper.phonemizeTextToIds('hola', voiceSession.config.espeak?.voice ?? 'es', descriptor.applyAllophoneMap ?? false);
          if (warmPhonemes.length > 0) {
            const feeds: Record<string, any> = {
              input: new ort.Tensor('int64', new BigInt64Array(warmPhonemes.map((id) => BigInt(id))), [1, warmPhonemes.length]),
              input_lengths: new ort.Tensor('int64', new BigInt64Array([BigInt(warmPhonemes.length)]), [1]),
              scales: new ort.Tensor('float32', new Float32Array([0.5, 1.0, 0.7]), [3]),
            };
            const isMultiSpeaker = (voiceSession.config.num_speakers ?? 1) > 1;
            if (isMultiSpeaker && descriptor.speakerId !== undefined && descriptor.speakerId !== null) {
              feeds.sid = new ort.Tensor('int64', new BigInt64Array([BigInt(descriptor.speakerId)]), [1]);
            }
            await voiceSession.session.run(feeds);
          }
        } catch (warmErr) {
          console.warn('[Piper] Precalentamiento JIT omitido:', warmErr);
        }

        this.pulse(SignalType.READY, {
          ready: true,
          voiceId: descriptor.id,
          sampleRate: descriptor.sampleRate,
          speakerId: descriptor.speakerId ?? 0,
        });
      } catch (err: any) {
        console.error('[Piper] ❌ Error preparando modelo Piper:', err);
        this.pulse(SignalType.ERROR, {
          error: err?.message ?? String(err),
          operation: 'piper.prepare',
        });
      }
    })();
  }

  private static async phonemizeTextToIds(text: string, espeakVoice: string, applyAllophoneMap: boolean): Promise<number[]> {
    if (!Piper.phonemizeInstance) return [];

    // Serializar llamadas al runtime Emscripten para que stdout/print y callMain no colisionen
    return (Piper.phonemizeMutex = Piper.phonemizeMutex.then(() => {
      return new Promise<number[]>((resolve, reject) => {
        let resolved = false;

        Piper.phonemizeStdoutHandler = (output: string) => {
          try {
            const parsed = JSON.parse(output);
            let ids: number[] = [];
            if (Array.isArray(parsed.phoneme_ids)) {
              ids = parsed.phoneme_ids;
            } else if (Array.isArray(parsed)) {
              for (const item of parsed) {
                if (item?.phoneme_ids) {
                  ids.push(...item.phoneme_ids);
                }
              }
            }

            if (applyAllophoneMap) {
              ids = ids.map((id) => SPANISH_ALLOPHONE_ID_MAP.get(id) ?? id);
            }

            if (!resolved) {
              resolved = true;
              Piper.phonemizeStdoutHandler = null;
              Piper.phonemizeStderrHandler = null;
              resolve(ids);
            }
          } catch {
            // Ignorar líneas no JSON emitidas por espeak
          }
        };

        Piper.phonemizeStderrHandler = (errText: string) => {
          console.warn('[Piper] phonemize stderr:', errText);
        };

        const payload = JSON.stringify([{ text: text.trim() }]);
        try {
          Piper.phonemizeInstance.callMain([
            '-l',
            espeakVoice,
            '--input',
            payload,
            '--espeak_data',
            '/espeak-ng-data',
          ]);
          if (!resolved) {
            resolved = true;
            Piper.phonemizeStdoutHandler = null;
            Piper.phonemizeStderrHandler = null;
            resolve([]);
          }
        } catch (err) {
          if (!resolved) {
            resolved = true;
            Piper.phonemizeStdoutHandler = null;
            Piper.phonemizeStderrHandler = null;
            reject(err);
          }
        }
      });
    }));
  }

  /** Fonetiza y sintetiza una frase a PCM Float32; devuelve null si la frase no produce fonemas. */
  private async synthesize(
    voice: CachedVoiceSession,
    descriptor: NeuralVoiceDescriptor,
    text: string,
    speakerId?: number,
  ): Promise<Float32Array | null> {
    const ids = await Piper.phonemizeTextToIds(
      text,
      voice.config.espeak?.voice ?? 'es',
      descriptor.applyAllophoneMap ?? false,
    );
    if (ids.length === 0) {
      console.warn(`[Piper] ⚠️ 0 fonemas devueltos para frase: "${text}"`);
      return null;
    }

    console.log(`[Piper] 🔤 Fonemas (${ids.length}): "${text.slice(0, 40)}"`);

    const noiseScale = voice.config.inference?.noise_scale ?? DEFAULT_VITS_NOISE_SCALE;
    const lengthScale = DEFAULT_VITS_LENGTH_SCALE;
    const noiseW = voice.config.inference?.noise_w ?? DEFAULT_VITS_NOISE_W;

    const feeds: Record<string, any> = {
      input: new ort.Tensor('int64', new BigInt64Array(ids.map((id) => BigInt(id))), [1, ids.length]),
      input_lengths: new ort.Tensor('int64', new BigInt64Array([BigInt(ids.length)]), [1]),
      scales: new ort.Tensor('float32', new Float32Array([noiseScale, lengthScale, noiseW]), [3]),
    };
    const isMultiSpeaker = (voice.config.num_speakers ?? 1) > 1;
    const effectiveSpeakerId = speakerId ?? descriptor.speakerId;
    if (isMultiSpeaker && effectiveSpeakerId !== undefined && effectiveSpeakerId !== null) {
      feeds.sid = new ort.Tensor('int64', new BigInt64Array([BigInt(effectiveSpeakerId)]), [1]);
    }

    const results = await voice.session.run(feeds);
    const outputTensor = results.output ?? Object.values(results)[0];
    if (!outputTensor || !outputTensor.data) {
      throw new Error('Inferencia VITS no produjo datos de audio');
    }
    const pcm = new Float32Array(outputTensor.data as Float32Array);
    console.log(`[Piper] ⚡ Inferencia VITS: ${pcm.length} muestras (${(pcm.length / (voice.config.audio?.sample_rate ?? descriptor.sampleRate)).toFixed(2)}s)`);
    return pcm;
  }

  /**
   * Consume un ReadableStream<string>, lo segmenta en frases y las reproduce en orden.
   * Mientras suena una frase se lee y sintetiza la siguiente para no dejar silencios.
   * Emite exactamente 1 pulso: piper.spoken al terminar (o piper.error si el motor no arranca).
   */
  public handleStream(signal: Signal): void {
    const raw = signal.value as PiperStreamPayload | ReadableStream<string> | undefined;
    const stream = raw instanceof ReadableStream ? raw : raw?.stream;
    if (!stream) {
      console.warn('[Piper] ⚠️ handleStream invocado sin ReadableStream');
      return;
    }

    const lang = raw instanceof ReadableStream ? undefined : raw?.lang;
    const descriptor = this.resolveDescriptor(lang);

    if (this.activeStreamAbortController) {
      try {
        this.activeStreamAbortController.abort();
      } catch {}
    }
    const abortController = new AbortController();
    this.activeStreamAbortController = abortController;

    const startedAt = Date.now();
    const spokenPhrases: string[] = [];

    (async () => {
      try {
        await this.preloadRuntimes();
        const voice = await this.loadVoiceSession(descriptor);

        const phraseTransform = createPhraseTransformStream();
        const speechWritable = new WritableStream<string>({
          write: async (phrase) => {
            if (abortController.signal.aborted) return;
            const text = phrase.trim();
            if (!text) return;

            console.log(`[Piper] 🌊 Procesando frase desde TransformStream: "${text}"`);
            const pcm = await this.synthesize(voice, descriptor, text);
            if (abortController.signal.aborted) return;

            if (pcm && pcm.length > 0) {
              await this.playPcm(pcm, voice.config.audio?.sample_rate ?? descriptor.sampleRate);
              spokenPhrases.push(text);
              await new Promise((resolve) => setTimeout(resolve, 120));
            }
          },
        });

        await stream
          .pipeThrough(phraseTransform, { signal: abortController.signal })
          .pipeTo(speechWritable, { signal: abortController.signal });

        if (abortController.signal.aborted) return;

        console.log(`[Piper] ✅ Stream completado (${spokenPhrases.length} frases): "${spokenPhrases.join(' ')}"`);

        this.pulse(SignalType.SPOKEN, {
          status: 'spoken',
          text: spokenPhrases.join(' '),
          lang: descriptor.lang,
          durationMs: Date.now() - startedAt,
          timestamp: Date.now(),
        });
      } catch (err: any) {
        if (
          err?.name === 'AbortError' ||
          err?.message?.includes('aborted') ||
          err?.message?.includes('abort')
        ) {
          console.log('[Piper] ⏹️ Stream de Piper abortado o finalizado limpiamente.');
          return;
        }
        console.error('[Piper] ❌ Error en handleStream:', err);
        this.pulse(SignalType.ERROR, {
          error: err?.message ?? String(err),
          operation: 'piper.stream',
        });
      }
    })();
  }

  public handlePause(_signal: Signal): void {
    (async () => {
      await Piper.activeAudioContext?.suspend().catch(() => {});
      this.pulse(SignalType.PAUSED, { status: 'paused', timestamp: Date.now() });
    })();
  }

  public handleResume(_signal: Signal): void {
    (async () => {
      await Piper.activeAudioContext?.resume().catch(() => {});
      this.pulse(SignalType.RESUMED, { status: 'resumed', timestamp: Date.now() });
    })();
  }

  public handleStop(_signal: Signal): void {
    if (this.activeStreamAbortController) {
      try {
        this.activeStreamAbortController.abort();
      } catch {}
      this.activeStreamAbortController = null;
    }
    if (Piper.activeSource) {
      try {
        Piper.activeSource.stop();
        Piper.activeSource.disconnect();
      } catch {}
      Piper.activeSource = null;
    }
    this.pulse(SignalType.STOPPED, {
      status: 'stopped',
      timestamp: Date.now(),
    });
  }

  private static getOrCreateAudioContext(): AudioContext | null {
    if (!Piper.activeAudioContext) {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) {
        // Inicializar sin fijar sampleRate artificial para que el motor de audio nativo del SO
        // (CoreAudio / WASAPI) no falle y haga el remuestreo de los buffers internamente.
        Piper.activeAudioContext = new AudioCtx();
      }
    }
    return Piper.activeAudioContext;
  }

  private async playPcm(pcm: Float32Array, sampleRate: number): Promise<void> {
    const audioCtx = Piper.getOrCreateAudioContext();
    if (!audioCtx) return;
    if (audioCtx.state === 'suspended') {
      await audioCtx.resume();
    }

    const durationSec = pcm.length / sampleRate;
    console.log(
      `[Piper] 🔊 Reproduciendo audio PCM: ${durationSec.toFixed(2)}s | sampleRate: ${sampleRate}Hz | AudioContext: ${audioCtx.sampleRate}Hz (estado: ${audioCtx.state})`
    );

    const audioBuffer = audioCtx.createBuffer(1, pcm.length, sampleRate);
    audioBuffer.getChannelData(0).set(pcm);

    const source = audioCtx.createBufferSource();
    source.buffer = audioBuffer;

    const lowpass = audioCtx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 7800;

    const warmthShelf = audioCtx.createBiquadFilter();
    warmthShelf.type = 'lowshelf';
    warmthShelf.frequency.value = 180;
    warmthShelf.gain.value = 2.5;

    source.connect(warmthShelf);
    warmthShelf.connect(lowpass);
    lowpass.connect(audioCtx.destination);

    Piper.activeSource = source;

    const maxPlaybackMs = Math.ceil(durationSec * 1000) + 800;
    return new Promise<void>((resolve) => {
      let settled = false;
      const finishPlayback = () => {
        if (!settled) {
          settled = true;
          clearTimeout(safetyTimer);
          if (Piper.activeSource === source) {
            Piper.activeSource = null;
          }
          resolve();
        }
      };
      // Si el contexto está suspendido (pausa), se re-arma el temporizador en lugar de dar la frase por terminada
      const armSafety = (): ReturnType<typeof setTimeout> =>
        setTimeout(() => {
          if (audioCtx.state === 'suspended') {
            safetyTimer = armSafety();
            return;
          }
          finishPlayback();
        }, maxPlaybackMs);
      let safetyTimer = armSafety();
      source.onended = () => {
        finishPlayback();
      };
      source.start();
    });
  }
}
