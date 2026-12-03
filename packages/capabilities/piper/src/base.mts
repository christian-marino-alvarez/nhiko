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
  SHORT_SENTENCE_PHONEME_THRESHOLD,
  DEFAULT_SHORT_VITS_NOISE_SCALE,
  DEFAULT_SHORT_VITS_LENGTH_SCALE,
  DEFAULT_SHORT_VITS_NOISE_W,
  PIPER_ASSETS_PATH,
  PIPER_WASM_FILE,
  PIPER_DATA_FILE,
  ORT_WASM_PATH,
  PIPER_VITS_WORKER_PATH,
  MAX_PHONEMIZE_CALLS_BEFORE_RESET,
  NEURAL_VOICE_BY_SUBTAG,
  TRAINED_SPANISH_PHONEME_IDS,
  SPANISH_ALLOPHONE_ID_MAP,
  SPANISH_VOWEL_PHONEME_IDS,
  SPANISH_NON_CONSONANT_BOUNDARY_IDS,
  SPANISH_TAP_R_ID,
  SPANISH_TRILL_R_ID,
  SPANISH_VELAR_STOP_K_ID,
  SPANISH_POST_R_FORTITION_MAP,
  type ModelPunctuationTokens,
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
  PiperStopPayload,
  PiperStreamMetrics,
} from './types.mjs';
import { createPiperPhonemize } from './vendor/piper-phonemize.mjs';
import {
  createPhraseTransformStream,
  resolveInterPhrasePauseSec,
  resolvePhraseVitsScales,
} from './phrase-stream.mts';
import {
  applyEdgeMicroFade,
  ensureLeadingPreRoll,
  joinPcmChunks,
  type PiperVitsWorkerRequest,
  type PiperVitsWorkerResponse,
} from './pcm-postprocess.mts';
import type * as OrtWasm from 'onnxruntime-web/wasm';

export {
  __ID__,
  AIM,
  SignalType,
  DataType,
  DEFAULT_LANGUAGE,
  NEURAL_VOICE_BY_SUBTAG,
};

interface CachedVoiceSession {
  readonly voiceId: string;
  readonly executionMode: 'worker' | 'inline';
  readonly session: OrtWasm.InferenceSession | null;
  readonly config: any;
  readonly punct: ModelPunctuationTokens;
}

interface PendingWorkerRequest {
  readonly generation: number;
  readonly resolve: (response: PiperVitsWorkerResponse) => void;
  readonly reject: (err: Error) => void;
}

export class Piper extends Capability<PiperBody> {
  static readonly __ID__: string = __ID__;
  static readonly AIM: string = AIM;

  private static phonemizeInstance: any = null;
  private static phonemizeWasmBuf: ArrayBuffer | null = null;
  private static phonemizeDataBuf: ArrayBuffer | null = null;
  private static phonemizeCallCount = 0;
  private static preloadPromise: Promise<void> | null = null;
  private static readonly voiceSessionCache: Map<string, CachedVoiceSession> = new Map();
  private static readonly voiceSessionPending: Map<string, Promise<CachedVoiceSession>> = new Map();
  private static vitsWorker: Worker | null = null;
  private static vitsWorkerRequestId = 0;
  private static activeSynthesisGeneration = 0;
  private static readonly vitsWorkerPending: Map<number, PendingWorkerRequest> = new Map();
  private static inlineOrtPromise: Promise<typeof OrtWasm> | null = null;
  private static activeAudioContext: AudioContext | null = null;
  private static masterGainNode: GainNode | null = null;
  private static dspInputNode: GainNode | null = null;
  private static readonly activeSources: Set<AudioBufferSourceNode> = new Set();
  private static nextScheduleTime = 0;
  private static lastInterruptionLatencyMs: number | null = null;
  private static readonly activeStreamAbortControllers = new WeakMap<Piper, AbortController | null>();
  private static phonemizeMutex: Promise<any> = Promise.resolve();
  private static inferenceMutex: Promise<any> = Promise.resolve();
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
        signal: SignalType.SPEAKING,
        type: DataType.STATUS_RESULT,
        schema: piperStatusResultSchema,
        description: 'Notificación de inicio de reproducción física de audio en DAC',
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
    let supported = false;
    try {
      supported =
        typeof WebAssembly === 'object' &&
        typeof WebAssembly.validate === 'function' &&
        WebAssembly.validate(
          new Uint8Array([
            0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00, 0x01, 0x05, 0x01, 0x60,
            0x00, 0x01, 0x7b, 0x03, 0x02, 0x01, 0x00, 0x0a, 0x16, 0x01, 0x14, 0x00,
            0xfd, 0x0c, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
            0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x0b,
          ])
        );
    } catch {
      supported = false;
    }
    return supported;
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

  private static async instantiatePhonemizer(): Promise<void> {
    if (!Piper.phonemizeWasmBuf || !Piper.phonemizeDataBuf) {
      const [wasmBuf, dataBuf] = await Promise.all([
        Piper.fetchBundled(PIPER_ASSETS_PATH + PIPER_WASM_FILE),
        Piper.fetchBundled(PIPER_ASSETS_PATH + PIPER_DATA_FILE),
      ]);
      Piper.phonemizeWasmBuf = wasmBuf;
      Piper.phonemizeDataBuf = dataBuf;
    }
    const wasmCopy = Piper.phonemizeWasmBuf.slice(0);
    const dataRef = Piper.phonemizeDataBuf;
    Piper.phonemizeInstance = await createPiperPhonemize({
      wasmBinary: wasmCopy,
      locateFile: (file: string) => Piper.assetUrl(PIPER_ASSETS_PATH + file),
      getPreloadedPackage: () => dataRef.slice(0),
      print: (output: string) => Piper.phonemizeStdoutHandler?.(output),
      printErr: (err: string) => Piper.phonemizeStderrHandler?.(err),
    });
    Piper.phonemizeCallCount = 0;
  }

  private async preloadRuntimes(): Promise<void> {
    if (!Piper.preloadPromise) {
      Piper.preloadPromise = (async () => {
        console.log('[Piper] 🚀 Cargando Piper Phonemize y ONNX WASM empaquetados...');
        await Piper.instantiatePhonemizer();
        console.log('[Piper] ✅ Piper Phonemize inicializado correctamente.');
      })().catch((err) => {
        Piper.preloadPromise = null;
        throw err;
      });
    }
    return Piper.preloadPromise;
  }

  private static resetVitsWorker(reason: string): void {
    const worker = Piper.vitsWorker;
    Piper.vitsWorker = null;
    if (worker) {
      try {
        worker.terminate();
      } catch {}
    }

    for (const [voiceId, cached] of Piper.voiceSessionCache.entries()) {
      if (cached.executionMode === 'worker') {
        Piper.voiceSessionCache.delete(voiceId);
      }
    }

    const error = new Error(reason);
    for (const pending of Piper.vitsWorkerPending.values()) {
      pending.reject(error);
    }
    Piper.vitsWorkerPending.clear();
  }

  private static getOrCreateVitsWorker(): Worker | null {
    let worker = Piper.vitsWorker;
    if (!worker && typeof Worker === 'function') {
      try {
        const workerUrl = Piper.assetUrl(PIPER_VITS_WORKER_PATH);
        const created = new Worker(workerUrl, { type: 'module' });
        created.onmessage = (event: MessageEvent<PiperVitsWorkerResponse>) => {
          const msg = event.data;
          if (!msg || typeof msg.requestId !== 'number') return;
          const pending = Piper.vitsWorkerPending.get(msg.requestId);
          if (!pending) return;
          Piper.vitsWorkerPending.delete(msg.requestId);
          if (msg.type === 'error') {
            pending.reject(new Error(msg.error));
          } else {
            pending.resolve(msg);
          }
        };
        created.onerror = (event: ErrorEvent) => {
          const message = event?.message || 'Piper VITS Worker runtime error';
          console.error('[Piper] ❌ Error en PiperVitsWorker:', message);
          Piper.resetVitsWorker(message);
        };
        created.onmessageerror = () => {
          console.error('[Piper] ❌ Error deserializando mensaje de PiperVitsWorker');
          Piper.resetVitsWorker('Piper VITS Worker message deserialization error');
        };
        Piper.vitsWorker = created;
        worker = created;
      } catch (err) {
        console.warn('[Piper] ⚠️ No se pudo iniciar PiperVitsWorker; usando ejecución local:', err);
        worker = null;
      }
    }
    return worker;
  }

  private static sendWorkerRequest(
    worker: Worker,
    request: Exclude<PiperVitsWorkerRequest, { type: 'cancel' }>,
  ): Promise<PiperVitsWorkerResponse> {
    const generation = request.type === 'synthesize' ? request.generation : 0;
    return new Promise<PiperVitsWorkerResponse>((resolve, reject) => {
      Piper.vitsWorkerPending.set(request.requestId, { generation, resolve, reject });
      try {
        worker.postMessage(request);
      } catch (err) {
        Piper.vitsWorkerPending.delete(request.requestId);
        reject(err instanceof Error ? err : new Error(String(err)));
      }
    });
  }

  private static cancelPendingWorkerSynthesis(): number {
    const previousGeneration = Piper.activeSynthesisGeneration;
    Piper.activeSynthesisGeneration += 1;

    if (previousGeneration > 0) {
      Piper.postWorkerCancelSignal(previousGeneration);
      Piper.resolveStalePendingWorkerRequests(previousGeneration);
    }

    return Piper.activeSynthesisGeneration;
  }

  private static postWorkerCancelSignal(previousGeneration: number): void {
    if (Piper.vitsWorker) {
      try {
        const cancelMsg: PiperVitsWorkerRequest = {
          type: 'cancel',
          generation: previousGeneration,
        };
        Piper.vitsWorker.postMessage(cancelMsg);
      } catch {}
    }
  }

  private static resolveStalePendingWorkerRequests(previousGeneration: number): void {
    for (const [requestId, pending] of Piper.vitsWorkerPending.entries()) {
      if (pending.generation > 0 && pending.generation <= previousGeneration) {
        Piper.vitsWorkerPending.delete(requestId);
        pending.resolve({ type: 'cancelled', requestId });
      }
    }
  }

  private static loadInlineOrt(): Promise<typeof OrtWasm> {
    if (!Piper.inlineOrtPromise) {
      Piper.inlineOrtPromise = import('onnxruntime-web/wasm');
    }
    return Piper.inlineOrtPromise;
  }

  private async loadVoiceSession(descriptor: NeuralVoiceDescriptor): Promise<CachedVoiceSession> {
    let resolvedSession: CachedVoiceSession;
    const cached = Piper.voiceSessionCache.get(descriptor.id);
    const pending = Piper.voiceSessionPending.get(descriptor.id);

    if (cached) {
      resolvedSession = cached;
    } else if (pending) {
      resolvedSession = await pending;
    } else {
      const loadPromise = (async (): Promise<CachedVoiceSession> => {
        const worker = Piper.getOrCreateVitsWorker();
        if (worker) {
          const requestId = (Piper.vitsWorkerRequestId += 1);
          const [configBuffer] = await Promise.all([
            Piper.fetchBundled(PIPER_ASSETS_PATH + descriptor.configFile),
            Piper.sendWorkerRequest(worker, {
              type: 'init-voice',
              requestId,
              voiceId: descriptor.id,
              voiceName: descriptor.name,
              onnxUrl: Piper.assetUrl(PIPER_ASSETS_PATH + descriptor.onnxFile),
              ortWasmPath: Piper.assetUrl(ORT_WASM_PATH),
            }),
          ]);
          const configText = new TextDecoder('utf-8').decode(configBuffer);
          const config = JSON.parse(configText);
          const punct = this.resolveModelPunctuation(config);
          const voiceSession: CachedVoiceSession = {
            voiceId: descriptor.id,
            executionMode: 'worker',
            session: null,
            config,
            punct,
          };
          Piper.voiceSessionCache.set(descriptor.id, voiceSession);
          return voiceSession;
        }

        console.log(`[Piper] 📥 Inicializando sesión ONNX local para voz "${descriptor.name}" (${descriptor.id})...`);
        const [ort, onnxBuffer, configBuffer] = await Promise.all([
          Piper.loadInlineOrt(),
          Piper.fetchBundled(PIPER_ASSETS_PATH + descriptor.onnxFile),
          Piper.fetchBundled(PIPER_ASSETS_PATH + descriptor.configFile),
        ]);

        const configText = new TextDecoder('utf-8').decode(configBuffer);
        const config = JSON.parse(configText);

        ort.env.wasm.wasmPaths = Piper.assetUrl(ORT_WASM_PATH);
        ort.env.wasm.numThreads = 1;
        ort.env.wasm.proxy = false;

        const session = await ort.InferenceSession.create(new Uint8Array(onnxBuffer), {
          executionProviders: ['wasm'],
          graphOptimizationLevel: 'all',
        });

        const punct = this.resolveModelPunctuation(config);
        const voiceSession: CachedVoiceSession = {
          voiceId: descriptor.id,
          executionMode: 'inline',
          session,
          config,
          punct,
        };
        Piper.voiceSessionCache.set(descriptor.id, voiceSession);
        console.log(`[Piper] ✅ Sesión ONNX local lista para voz "${descriptor.name}".`);
        return voiceSession;
      })();

      Piper.voiceSessionPending.set(descriptor.id, loadPromise);
      try {
        resolvedSession = await loadPromise;
      } finally {
        Piper.voiceSessionPending.delete(descriptor.id);
      }
    }

    return resolvedSession;
  }

  private resolveModelPunctuation(config: any): ModelPunctuationTokens {
    const map = config?.phoneme_id_map ?? {};
    return {
      comma: Array.isArray(map[',']) ? map[','][0] : 8,
      period: Array.isArray(map['.']) ? map['.'][0] : 10,
      question: Array.isArray(map['?']) ? map['?'][0] : 13,
      space: Array.isArray(map[' ']) ? map[' '][0] : 3,
      bos: Array.isArray(map['^']) ? map['^'][0] : 1,
      eos: Array.isArray(map['$']) ? map['$'][0] : 2,
    };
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

  private async warmVoiceSession(
    voiceSession: CachedVoiceSession,
    descriptor: NeuralVoiceDescriptor,
  ): Promise<void> {
    const warmPhonemes = await Piper.phonemizeTextToIds(
      'hola',
      voiceSession.config.espeak?.voice ?? 'es',
      descriptor,
    );
    if (warmPhonemes.length > 0) {
      await this.synthesizePhonemeBlocks(
        voiceSession,
        descriptor,
        [warmPhonemes],
        undefined,
        0,
        false,
      );
    }
  }

  public handleWarm(signal: Signal): void {
    const payload = signal.value as PiperWarmPayload | undefined;
    const targetLangs =
      payload?.languages && payload.languages.length > 0
        ? payload.languages
        : [payload?.lang ?? DEFAULT_LANGUAGE];

    (async () => {
      try {
        const warmedLangs: string[] = [];

        for (const lang of targetLangs) {
          const descriptor = this.resolveDescriptor(lang);
          const [, voiceSession] = await Promise.all([
            this.preloadRuntimes(),
            this.loadVoiceSession(descriptor),
          ]);
          try {
            await this.warmVoiceSession(voiceSession, descriptor);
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
        const [, voiceSession] = await Promise.all([
          this.preloadRuntimes(),
          this.loadVoiceSession(descriptor),
        ]);

        // Pase JIT silencioso de 1 palabra para inicializar kernels ONNX en el Worker sin latencia de turno
        try {
          await this.warmVoiceSession(voiceSession, descriptor);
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

  private static sanitizeSpanishPhonemeIds(rawIds: number[]): number[] {
    // 1. Remapear alófonos/puntuación no convergida y filtrar estrictamente por la lista blanca de 38 IDs entrenados
    //    (eliminando cualquier diacrítico foráneo ̃=141, oclusiva glotal ʔ=109 o marca ː=122 junto a su pad 0).
    const mapped: number[] = [];
    for (let i = 0; i < rawIds.length; i += 1) {
      const orig = rawIds[i];
      const id = SPANISH_ALLOPHONE_ID_MAP.get(orig) ?? orig;
      if (TRAINED_SPANISH_PHONEME_IDS.has(id)) {
        mapped.push(id);
      } else if (i + 1 < rawIds.length && rawIds[i + 1] === 0) {
        i += 1;
      }
    }

    // 2. Sinalefa homosilábica en español: fusionar vocales idénticas átonas contiguas separadas por espacio
    //    [v, 0, 3, 0, v, 0] -> [v, 0] cuando la segunda vocal inicia una palabra polisilábica/plurifonémica
    //    (protegiendo conjunciones/preposiciones monosílabas como "o", "a", "e", ej. "centro o te llama").
    const sinalefaCleaned: number[] = [];
    for (let i = 0; i < mapped.length; i += 1) {
      const curr = mapped[i];
      const nextAfterSecond = i + 6 < mapped.length ? mapped[i + 6] : 2;
      const isSecondStandaloneWord =
        nextAfterSecond === 3 ||
        nextAfterSecond === 8 ||
        nextAfterSecond === 10 ||
        nextAfterSecond === 13 ||
        nextAfterSecond === 2;
      const isLeftStandaloneO =
        curr === 27 && i >= 2 && mapped[i - 2] === 3 && mapped[i - 1] === 0;
      if (
        (curr === 14 || curr === 18 || curr === 27) &&
        !isSecondStandaloneWord &&
        !isLeftStandaloneO &&
        i + 5 < mapped.length &&
        mapped[i + 1] === 0 &&
        mapped[i + 2] === 3 &&
        mapped[i + 3] === 0 &&
        mapped[i + 4] === curr &&
        mapped[i + 5] === 0
      ) {
        sinalefaCleaned.push(curr, 0);
        i += 5;
        continue;
      }
      sinalefaCleaned.push(curr);
    }

    // 3. Refuerzo de R implosiva en coda (`V + ɾ(92) + C` -> `r(30)`) con fortición de aproximantes
    //    sonoras siguientes (`ɣ(68)->ɡ(66)`, `ð(41)->d(17)`, `β(125)->b(15)`), y refuerzo del ataque
    //    velar `k(23) + ɾ(92) + V` -> `k(23) + r(30) + V` ("micrófono", "crédito", "concreto"), donde la
    //    explosión de `/k/` enmascara la vibrante simple haciendo sonar "micófono"/"quédito".
    //    Deja intactas la R intervocálica ("garaje"), grupos `pɾ`/`tɾ`/`bɾ` ("precio") y final ("buscar").
    for (let i = 0; i < sinalefaCleaned.length; i += 1) {
      if (sinalefaCleaned[i] !== SPANISH_TAP_R_ID) {
        continue;
      }
      let prevIdx = i - 1;
      while (
        prevIdx >= 0 &&
        (sinalefaCleaned[prevIdx] === 0 ||
          sinalefaCleaned[prevIdx] === 120 ||
          sinalefaCleaned[prevIdx] === 121)
      ) {
        prevIdx -= 1;
      }
      let nextIdx = i + 1;
      while (
        nextIdx < sinalefaCleaned.length &&
        (sinalefaCleaned[nextIdx] === 0 ||
          sinalefaCleaned[nextIdx] === 120 ||
          sinalefaCleaned[nextIdx] === 121)
      ) {
        nextIdx += 1;
      }
      const prevId = prevIdx >= 0 ? sinalefaCleaned[prevIdx] : 0;
      const nextId = nextIdx < sinalefaCleaned.length ? sinalefaCleaned[nextIdx] : 0;
      const isAfterVowel = SPANISH_VOWEL_PHONEME_IDS.has(prevId);
      const isBeforeConsonant =
        nextId > 0 &&
        !SPANISH_VOWEL_PHONEME_IDS.has(nextId) &&
        !SPANISH_NON_CONSONANT_BOUNDARY_IDS.has(nextId);
      const isVelarKCluster =
        prevId === SPANISH_VELAR_STOP_K_ID && SPANISH_VOWEL_PHONEME_IDS.has(nextId);
      if (isAfterVowel && isBeforeConsonant) {
        Piper.applyPostTapFortition(sinalefaCleaned, i, nextIdx, nextId);
      } else if (isVelarKCluster) {
        sinalefaCleaned[i] = SPANISH_TRILL_R_ID;
      }
    }

    return sinalefaCleaned;
  }

  private static applyPostTapFortition(
    phonemeIds: number[],
    index: number,
    nextIndex: number,
    nextId: number,
  ): void {
    phonemeIds[index] = SPANISH_TRILL_R_ID;
    const hardenedNextId = SPANISH_POST_R_FORTITION_MAP.get(nextId);
    if (hardenedNextId !== undefined) {
      phonemeIds[nextIndex] = hardenedNextId;
    }
  }

  private static runSinglePhonemizeCall(
    text: string,
    espeakVoice: string,
    descriptor: NeuralVoiceDescriptor,
  ): Promise<number[]> {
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

          if (descriptor.postProcessPhonemeIds) {
            ids = descriptor.postProcessPhonemeIds(ids);
          } else if (descriptor.applyAllophoneMap) {
            ids = Piper.sanitizeSpanishPhonemeIds(ids);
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
        Piper.phonemizeCallCount += 1;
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
  }

  private static async phonemizeTextToIds(
    text: string,
    espeakVoice: string,
    descriptor: NeuralVoiceDescriptor,
  ): Promise<number[]> {
    let ids: number[] = [];
    if (Piper.phonemizeInstance) {
      // Serializar llamadas al runtime Emscripten y reciclar preventivamente el heap WASM antes del límite C++ (~79 llamadas)
      ids = await (Piper.phonemizeMutex = Piper.phonemizeMutex.then(async () => {
        if (Piper.phonemizeCallCount >= MAX_PHONEMIZE_CALLS_BEFORE_RESET) {
          await Piper.instantiatePhonemizer();
        }
        try {
          return await Piper.runSinglePhonemizeCall(text, espeakVoice, descriptor);
        } catch (err) {
          console.warn('[Piper] ♻️ Reciclando instancia WASM de piper_phonemize tras fallo de heap y reintentando:', err);
          await Piper.instantiatePhonemizer();
          return await Piper.runSinglePhonemizeCall(text, espeakVoice, descriptor);
        }
      }));
    }
    return ids;
  }

  private static runSerializedInference(
    session: OrtWasm.InferenceSession,
    feeds: Record<string, any>,
  ): Promise<OrtWasm.InferenceSession.ReturnType> {
    const nextRun = Piper.inferenceMutex.then(() => session.run(feeds));
    Piper.inferenceMutex = nextRun.then(
      () => undefined,
      () => undefined,
    );
    return nextRun;
  }

  /**
   * Divide un array de IDs de fonemas en bloques oracionales independientes [1, ..., 2].
   * Evita que secuencias multi-oracionales introduzcan tokens EOS (2) y BOS (1) intermedios
   * dentro de un mismo tensor de inferencia VITS, lo que colapsa el predictor de duración
   * y distorsiona el tono de frases subsiguientes (generando el efecto de acento extranjero/asiático).
   */
  private static splitSentencePhonemeIds(ids: number[]): number[][] {
    const sentences: number[][] = [];
    let current: number[] = [];
    for (let i = 0; i < ids.length; i += 1) {
      current.push(ids[i]);
      if (ids[i] === 2 && current.length > 2) {
        sentences.push(current);
        current = [];
        const step = Piper.consumeTrailingPaddingAndNextBos(ids, i);
        i = step.nextIndex;
        current.push(...step.bosPrefix);
      }
    }
    if (current.length > 2) {
      sentences.push(Piper.ensureSentenceEndsWithEos(current));
    }
    return sentences.length > 0 ? sentences : [ids];
  }

  private static consumeTrailingPaddingAndNextBos(
    ids: number[],
    startIndex: number,
  ): { nextIndex: number; bosPrefix: number[] } {
    let i = startIndex;
    const bosPrefix: number[] = [];
    while (i + 1 < ids.length && ids[i + 1] === 0) {
      i += 1;
    }
    if (i + 1 < ids.length && ids[i + 1] === 1) {
      i = i + 2 < ids.length && ids[i + 2] === 0 ? i + 2 : i + 1;
      bosPrefix.push(1, 0);
    }
    return { nextIndex: i, bosPrefix };
  }

  private static ensureSentenceEndsWithEos(current: number[]): number[] {
    const result = current[current.length - 1] !== 2 ? [...current, 0, 2] : current;
    return result;
  }

  /**
   * Enlaza bloques fonéticos declarativos demasiado cortos (< shortThreshold IDs, sin '?' = question)
   * con el bloque oracional siguiente sustituyendo el cierre [period, 0, eos] + [bos, 0] por una
   * coma prosódica entrenada [comma, 0, space, 0], manteniendo el tensor dentro de la
   * distribución real de entrenamiento del modelo (dinámicamente resuelta desde config.phoneme_id_map).
   */
  private static mergeShortSentencePhonemeBlocks(
    blocks: number[][],
    shortThreshold: number,
    punct: ModelPunctuationTokens,
  ): number[][] {
    const result =
      blocks.length > 1
        ? Piper.reduceMergedSentenceBlocks(blocks, shortThreshold, punct)
        : blocks;
    return result;
  }

  private static reduceMergedSentenceBlocks(
    blocks: number[][],
    shortThreshold: number,
    punct: ModelPunctuationTokens,
  ): number[][] {
    const merged: number[][] = [];
    let acc: number[] | null = null;

    for (let i = 0; i < blocks.length; i += 1) {
      const base: number[] = acc ?? blocks[i];
      const len = base.length;
      const punctBeforeEos = len >= 3 ? base[len - 3] : -1;
      const isQuestion = punctBeforeEos === punct.question;
      const hasNext = i + 1 < blocks.length;

      if (hasNext && len < shortThreshold && !isQuestion) {
        acc = Piper.joinSentenceBlockWithComma(base, blocks[i + 1], punctBeforeEos, punct);
      } else {
        merged.push(base);
        acc = null;
      }
    }

    if (acc) {
      merged.push(acc);
    }
    return merged;
  }

  private static joinSentenceBlockWithComma(
    base: number[],
    next: number[],
    punctBeforeEos: number,
    punct: ModelPunctuationTokens,
  ): number[] {
    const len = base.length;
    const prefixEnd =
      punctBeforeEos === punct.period || punctBeforeEos === punct.comma
        ? len - 3
        : Math.max(0, len - 2);
    let nextStart = 0;
    if (next[0] === punct.bos) {
      nextStart = next[1] === 0 ? 2 : 1;
    }
    return [
      ...base.slice(0, prefixEnd),
      punct.comma,
      0,
      punct.space,
      0,
      ...next.slice(nextStart),
    ];
  }

  private async synthesizePhonemeBlocks(
    voice: CachedVoiceSession,
    descriptor: NeuralVoiceDescriptor,
    sentenceBlocks: ReadonlyArray<ReadonlyArray<number>>,
    speakerId: number | undefined,
    generation: number,
    applyPostProcess: boolean,
    scalesOverride?: readonly [number, number, number],
  ): Promise<Float32Array | null> {
    const baseNoiseScale =
      descriptor.noiseScale ?? voice.config.inference?.noise_scale ?? DEFAULT_VITS_NOISE_SCALE;
    const baseLengthScale =
      descriptor.lengthScale ?? voice.config.inference?.length_scale ?? DEFAULT_VITS_LENGTH_SCALE;
    const baseNoiseW = descriptor.noiseW ?? voice.config.inference?.noise_w ?? DEFAULT_VITS_NOISE_W;
    const scales = scalesOverride ?? ([baseNoiseScale, baseLengthScale, baseNoiseW] as const);
    const shortScales = [
      descriptor.shortNoiseScale ?? DEFAULT_SHORT_VITS_NOISE_SCALE,
      descriptor.shortLengthScale ?? DEFAULT_SHORT_VITS_LENGTH_SCALE,
      descriptor.shortNoiseW ?? DEFAULT_SHORT_VITS_NOISE_W,
    ] as const;
    const shortThreshold = descriptor.shortPhonemeThreshold ?? SHORT_SENTENCE_PHONEME_THRESHOLD;
    const sampleRate = voice.config.audio?.sample_rate ?? descriptor.sampleRate;
    const isMultiSpeaker = (voice.config.num_speakers ?? 1) > 1;
    const effectiveSpeakerId = speakerId ?? descriptor.speakerId;

    const resultPcm =
      voice.executionMode === 'worker'
        ? await this.synthesizeViaVitsWorker(
            voice,
            sentenceBlocks,
            sampleRate,
            shortThreshold,
            scales,
            shortScales,
            effectiveSpeakerId,
            isMultiSpeaker,
            generation,
            applyPostProcess,
          )
        : await this.synthesizeViaInlineSession(
            voice,
            sentenceBlocks,
            sampleRate,
            shortThreshold,
            scales,
            shortScales,
            effectiveSpeakerId,
            isMultiSpeaker,
            applyPostProcess,
          );

    return resultPcm;
  }

  private async synthesizeViaVitsWorker(
    voice: CachedVoiceSession,
    sentenceBlocks: ReadonlyArray<ReadonlyArray<number>>,
    sampleRate: number,
    shortThreshold: number,
    scales: readonly [number, number, number],
    shortScales: readonly [number, number, number],
    effectiveSpeakerId: number | undefined,
    isMultiSpeaker: boolean,
    generation: number,
    applyPostProcess: boolean,
  ): Promise<Float32Array | null> {
    let resultPcm: Float32Array | null = null;
    const worker = Piper.getOrCreateVitsWorker();
    if (!worker) {
      throw new Error('Piper VITS Worker unavailable during synthesis');
    }
    const requestId = (Piper.vitsWorkerRequestId += 1);
    const response = await Piper.sendWorkerRequest(worker, {
      type: 'synthesize',
      requestId,
      generation,
      voiceId: voice.voiceId,
      sentenceBlocks,
      sampleRate,
      shortThreshold,
      bosToken: voice.punct.bos,
      spaceToken: voice.punct.space,
      scales: [scales[0], scales[1], scales[2]],
      shortScales: [shortScales[0], shortScales[1], shortScales[2]],
      speakerId: effectiveSpeakerId,
      isMultiSpeaker,
      applyPostProcess,
    });

    if (response.type === 'synthesize-ok') {
      const pcm = new Float32Array(response.pcmBuffer, 0, response.sampleCount);
      Piper.logWorkerSynthesisIfEnabled(applyPostProcess, response.sentenceCount, response.elapsedMs, pcm.length, sampleRate);
      resultPcm = pcm;
    }
    return resultPcm;
  }

  private static logWorkerSynthesisIfEnabled(
    applyPostProcess: boolean,
    sentenceCount: number,
    elapsedMs: number,
    sampleCount: number,
    sampleRate: number,
  ): void {
    if (applyPostProcess) {
      console.log(
        `[Piper] ⚡ Inferencia VITS [Worker] (${sentenceCount} oraciones, ${elapsedMs.toFixed(0)} ms): ${sampleCount} muestras (${(sampleCount / sampleRate).toFixed(2)}s)`,
      );
    }
  }

  private async synthesizeViaInlineSession(
    voice: CachedVoiceSession,
    sentenceBlocks: ReadonlyArray<ReadonlyArray<number>>,
    sampleRate: number,
    shortThreshold: number,
    scales: readonly [number, number, number],
    shortScales: readonly [number, number, number],
    effectiveSpeakerId: number | undefined,
    isMultiSpeaker: boolean,
    applyPostProcess: boolean,
  ): Promise<Float32Array> {
    if (!voice.session) {
      throw new Error('Inline Piper ONNX session not initialized');
    }
    const ort = await Piper.loadInlineOrt();
    const interSentencePauseSamples = Math.floor(sampleRate * 0.075);
    const pcmChunks: Float32Array[] = [];

    for (const rawSentenceIds of sentenceBlocks) {
      const isShortStandalone = applyPostProcess && rawSentenceIds.length < shortThreshold;
      const sentenceIds =
        isShortStandalone &&
        rawSentenceIds[0] === voice.punct.bos &&
        rawSentenceIds[1] === 0 &&
        rawSentenceIds[2] !== voice.punct.space
          ? [voice.punct.bos, 0, voice.punct.space, 0, ...rawSentenceIds.slice(2)]
          : rawSentenceIds;
      const effectiveScales = isShortStandalone ? shortScales : scales;

      const feeds: Record<string, any> = {
        input: new ort.Tensor(
          'int64',
          new BigInt64Array(sentenceIds.map((id) => BigInt(id))),
          [1, sentenceIds.length],
        ),
        input_lengths: new ort.Tensor('int64', new BigInt64Array([BigInt(sentenceIds.length)]), [1]),
        scales: new ort.Tensor('float32', new Float32Array(effectiveScales), [3]),
      };
      if (isMultiSpeaker && effectiveSpeakerId !== undefined && effectiveSpeakerId !== null) {
        feeds.sid = new ort.Tensor('int64', new BigInt64Array([BigInt(effectiveSpeakerId)]), [1]);
      }

      const results = await Piper.runSerializedInference(voice.session, feeds);
      const outputTensor = results.output ?? Object.values(results)[0];
      if (outputTensor?.data) {
        pcmChunks.push(new Float32Array(outputTensor.data as Float32Array));
      }
    }

    if (pcmChunks.length === 0) {
      throw new Error('Inferencia VITS no produjo datos de audio');
    }

    let resultPcm = pcmChunks[0];
    if (applyPostProcess) {
      const joinedPcm = joinPcmChunks(pcmChunks, interSentencePauseSamples);
      const pcm = ensureLeadingPreRoll(joinedPcm, sampleRate);
      applyEdgeMicroFade(pcm, sampleRate);
      console.log(
        `[Piper] ⚡ Inferencia VITS [Inline] (${sentenceBlocks.length} oraciones): ${pcm.length} muestras (${(pcm.length / sampleRate).toFixed(2)}s)`,
      );
      resultPcm = pcm;
    }
    return resultPcm;
  }

  /** Fonetiza y sintetiza una frase a PCM Float32; devuelve null si la frase no produce fonemas o se cancela. */
  private async synthesize(
    voice: CachedVoiceSession,
    descriptor: NeuralVoiceDescriptor,
    text: string,
    generation: number,
    speakerId?: number,
  ): Promise<Float32Array | null> {
    let resultPcm: Float32Array | null = null;
    const ids = await Piper.phonemizeTextToIds(
      text,
      voice.config.espeak?.voice ?? 'es',
      descriptor,
    );

    if (ids.length === 0) {
      console.warn(`[Piper] ⚠️ 0 fonemas devueltos para frase: "${text}"`);
    } else if (generation === 0 || generation === Piper.activeSynthesisGeneration) {
      console.log(`[Piper] 🔤 Fonemas (${ids.length}): "${text.slice(0, 40)}"`);
      const shortThreshold = descriptor.shortPhonemeThreshold ?? SHORT_SENTENCE_PHONEME_THRESHOLD;
      const rawBlocks = Piper.splitSentencePhonemeIds(ids);
      const sentenceBlocks = Piper.mergeShortSentencePhonemeBlocks(
        rawBlocks,
        shortThreshold,
        voice.punct,
      );
      const baseScales: readonly [number, number, number] = [
        descriptor.noiseScale ?? voice.config.inference?.noise_scale ?? DEFAULT_VITS_NOISE_SCALE,
        descriptor.lengthScale ?? voice.config.inference?.length_scale ?? DEFAULT_VITS_LENGTH_SCALE,
        descriptor.noiseW ?? voice.config.inference?.noise_w ?? DEFAULT_VITS_NOISE_W,
      ];
      const phraseScales = resolvePhraseVitsScales(text, baseScales);
      resultPcm = await this.synthesizePhonemeBlocks(
        voice,
        descriptor,
        sentenceBlocks,
        speakerId,
        generation,
        true,
        phraseScales,
      );
    }

    return resultPcm;
  }

  /**
   * Consume un ReadableStream<string>, lo segmenta en frases y las reproduce en orden
   * con prefetch concurrente real (sintetiza la frase N+1 mientras WebAudio reproduce la N).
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

    const prevController = Piper.activeStreamAbortControllers.get(this);
    if (prevController) {
      try {
        prevController.abort();
      } catch {}
    }
    Piper.stopActivePlayback();
    const streamGeneration = Piper.activeSynthesisGeneration;
    const abortController = new AbortController();
    Piper.activeStreamAbortControllers.set(this, abortController);

    const startedAt = Date.now();
    const spokenPhrases: string[] = [];

    (async () => {
      try {
        const [, voice] = await Promise.all([
          this.preloadRuntimes(),
          this.loadVoiceSession(descriptor),
        ]);
        const sampleRate = voice.config.audio?.sample_rate ?? descriptor.sampleRate;

        interface PrefetchedPhrase {
          readonly text: string;
          readonly pcmPromise: Promise<Float32Array | null>;
        }

        let firstGeminiChunkAt: number | null = null;
        let firstPhraseEmittedAt: number | null = null;
        let firstPhraseSynthStartAt: number | null = null;
        let firstPhraseSynthFinishAt: number | null = null;

        const phraseTransform = createPhraseTransformStream(descriptor.lang, {
          onFirstChunk: () => {
            if (firstGeminiChunkAt === null) {
              firstGeminiChunkAt = performance.now();
            }
          },
          onFirstPhrase: () => {
            if (firstPhraseEmittedAt === null) {
              firstPhraseEmittedAt = performance.now();
            }
          },
        });

        const prefetchTransform = new TransformStream<string, PrefetchedPhrase>(
          {
            transform: (phrase, controller) => {
              if (abortController.signal.aborted) return;
              const text = phrase.trim();
              if (!text) return;
              console.log(`[Piper] 🌊 Prefetch VITS en curso: "${text}"`);
              const isFirstPhrase = spokenPhrases.length === 0 && firstPhraseSynthStartAt === null;
              if (isFirstPhrase) {
                firstPhraseSynthStartAt = performance.now();
              }
              const pcmPromise = this.synthesize(voice, descriptor, text, streamGeneration)
                .then((pcm) => {
                  if (isFirstPhrase && firstPhraseSynthFinishAt === null) {
                    firstPhraseSynthFinishAt = performance.now();
                  }
                  return pcm;
                })
                .catch((err) => {
                  if (!abortController.signal.aborted) {
                    console.warn('[Piper] ⚠️ Error sintetizando frase en prefetch:', err);
                  }
                  return null;
                });
              controller.enqueue({ text, pcmPromise });
            },
          },
          new CountQueuingStrategy({ highWaterMark: 1 }),
          new CountQueuingStrategy({ highWaterMark: 2 }),
        );

        const metrics: PiperStreamMetrics = {
          interSegmentGapsMs: [],
          averageGapMs: 0,
          maxGapMs: 0,
          totalPhrasesSpoken: 0,
          totalPlaybackDurationMs: 0,
        };

        const MAX_AUDIO_LOOKAHEAD_SEC = 2.5;
        let lastSegmentEndedPromise: Promise<void> | null = null;

        const speechWritable = new WritableStream<PrefetchedPhrase>({
          write: async (item) => {
            if (abortController.signal.aborted) return;
            const pcm = await item.pcmPromise;
            if (abortController.signal.aborted) return;

            if (pcm && pcm.length > 0) {
              const audioCtx = Piper.getOrCreateAudioContext();
              // Respetar contrapresión: pausar si la cola programada excede la ventana de lookahead
              while (
                audioCtx &&
                !abortController.signal.aborted &&
                Piper.nextScheduleTime - audioCtx.currentTime > MAX_AUDIO_LOOKAHEAD_SEC
              ) {
                const waitMs = Math.min(
                  250,
                  Math.max(
                    50,
                    (Piper.nextScheduleTime - audioCtx.currentTime - MAX_AUDIO_LOOKAHEAD_SEC) * 1000,
                  ),
                );
                await new Promise((resolve) => setTimeout(resolve, waitMs));
              }

              if (abortController.signal.aborted) return;

              const prevSpokenText =
                spokenPhrases.length > 0 ? spokenPhrases[spokenPhrases.length - 1] : undefined;
              const leadingPauseSec = resolveInterPhrasePauseSec(prevSpokenText, item.text);
              const scheduleResult = await this.schedulePcm(pcm, sampleRate, leadingPauseSec);
              if (!scheduleResult || abortController.signal.aborted) return;
              lastSegmentEndedPromise = scheduleResult.endedPromise;

              if (spokenPhrases.length === 0) {
                this.pulse(SignalType.SPEAKING, {
                  status: 'speaking',
                  timestamp: Date.now(),
                });
                const nowPerf = performance.now();
                const delayMs = Math.max(
                  0,
                  (scheduleResult.startTime - (audioCtx?.currentTime ?? scheduleResult.startTime)) *
                    1000,
                );
                const speechStartPerf = nowPerf + delayMs;
                if (firstGeminiChunkAt !== null) {
                  metrics.firstChunkToSpeechMs = speechStartPerf - firstGeminiChunkAt;
                }
                if (firstPhraseEmittedAt !== null && firstGeminiChunkAt !== null) {
                  metrics.phraseCutLatencyMs = firstPhraseEmittedAt - firstGeminiChunkAt;
                }
                if (firstPhraseSynthFinishAt !== null && firstPhraseSynthStartAt !== null) {
                  metrics.firstPhraseSynthMs =
                    firstPhraseSynthFinishAt - firstPhraseSynthStartAt;
                }
                console.log(
                  `[Piper][Metrics] ⏱️ Tiempo desde primer chunk de Gemini hasta que Nico empieza a hablar: ${(metrics.firstChunkToSpeechMs ?? 0).toFixed(1)} ms` +
                    (metrics.phraseCutLatencyMs
                      ? ` (Corte frase: ${metrics.phraseCutLatencyMs.toFixed(1)} ms | Síntesis VITS: ${metrics.firstPhraseSynthMs?.toFixed(1) ?? 0} ms)`
                      : ''),
                );
              } else {
                metrics.interSegmentGapsMs.push(scheduleResult.gapMs);
                console.log(
                  `[Piper][Metrics] 📏 Silencio entre segmentos ${spokenPhrases.length - 1} y ${spokenPhrases.length}: ${scheduleResult.gapMs.toFixed(1)} ms (pausa prosódica: ${(leadingPauseSec * 1000).toFixed(0)} ms | ${scheduleResult.gapMs < 1 ? '✅ Continuidad perfecta (Gapless sin huecos)' : '⚠️ Esperando inferencia'})`,
                );
              }

              metrics.totalPlaybackDurationMs += scheduleResult.durationSec * 1000;
              spokenPhrases.push(item.text);
            }
          },
        });

        await stream
          .pipeThrough(phraseTransform, { signal: abortController.signal })
          .pipeThrough(prefetchTransform, { signal: abortController.signal })
          .pipeTo(speechWritable, { signal: abortController.signal });

        if (abortController.signal.aborted) return;

        // Esperar al fin exacto de reproducción física en DAC sin polling mediante la promesa onended del último segmento
        const audioCtx = Piper.getOrCreateAudioContext();
        if (
          audioCtx &&
          !abortController.signal.aborted &&
          lastSegmentEndedPromise &&
          Piper.activeSources.size > 0
        ) {
          const remainingMs = Math.max(0, (Piper.nextScheduleTime - audioCtx.currentTime) * 1000) + 150;
          await Promise.race([
            lastSegmentEndedPromise,
            new Promise<void>((resolve) => setTimeout(resolve, remainingMs)),
          ]);
        }

        if (abortController.signal.aborted) return;

        metrics.totalPhrasesSpoken = spokenPhrases.length;
        if (metrics.interSegmentGapsMs.length > 0) {
          const sumGaps = metrics.interSegmentGapsMs.reduce((a, b) => a + b, 0);
          metrics.averageGapMs = sumGaps / metrics.interSegmentGapsMs.length;
          metrics.maxGapMs = Math.max(...metrics.interSegmentGapsMs);
        }

        console.log(
          `[Piper][Metrics] 📊 Resumen de Continuidad de Audio (Sin AudioWorklet):\n` +
            `  - Primer segmento hasta habla: ${metrics.firstChunkToSpeechMs?.toFixed(1) ?? 'N/A'} ms\n` +
            `  - Silencio promedio entre segmentos: ${metrics.averageGapMs.toFixed(1)} ms (máx: ${metrics.maxGapMs.toFixed(1)} ms)\n` +
            `  - Frases reproducidas con continuidad: ${metrics.totalPhrasesSpoken} (${(metrics.totalPlaybackDurationMs / 1000).toFixed(2)}s audio)`,
        );

        this.pulse(SignalType.SPOKEN, {
          status: 'spoken',
          text: spokenPhrases.join(' '),
          lang: descriptor.lang,
          durationMs: Date.now() - startedAt,
          timestamp: Date.now(),
          metrics,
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
      if (Piper.masterGainNode && Piper.activeAudioContext) {
        Piper.masterGainNode.gain.setValueAtTime(1, Piper.activeAudioContext.currentTime);
      }
      this.pulse(SignalType.RESUMED, { status: 'resumed', timestamp: Date.now() });
    })();
  }

  private static stopActivePlayback(interruptedAt?: number): number {
    const stopStart = performance.now();
    Piper.cancelPendingWorkerSynthesis();
    if (Piper.masterGainNode && Piper.activeAudioContext) {
      const now = Piper.activeAudioContext.currentTime;
      Piper.masterGainNode.gain.cancelScheduledValues(now);
      Piper.masterGainNode.gain.setValueAtTime(0, now);
    }
    for (const src of Piper.activeSources) {
      try {
        src.onended = null;
        src.stop(0);
        src.disconnect();
      } catch {}
    }
    Piper.activeSources.clear();
    Piper.nextScheduleTime = 0;
    const stopElapsedMs = performance.now() - stopStart;
    const effectiveInterruptionMs = interruptedAt ? Date.now() - interruptedAt : stopElapsedMs;
    Piper.lastInterruptionLatencyMs = effectiveInterruptionMs;
    console.log(
      `[Piper][Metrics] 🛑 Interrupción: silenciado en ${stopElapsedMs.toFixed(2)} ms (corte instantáneo WebAudio DAC) | Latencia total desde detección: ${effectiveInterruptionMs.toFixed(1)} ms`,
    );
    return stopElapsedMs;
  }

  public handleStop(signal: Signal): void {
    const payload = signal.value as PiperStopPayload | undefined;
    const activeController = Piper.activeStreamAbortControllers.get(this);
    if (activeController) {
      try {
        activeController.abort();
      } catch {}
      Piper.activeStreamAbortControllers.set(this, null);
    }
    const stopElapsedMs = Piper.stopActivePlayback(payload?.interruptedAt);
    this.pulse(SignalType.STOPPED, {
      status: 'stopped',
      timestamp: Date.now(),
      metrics: {
        interruptionLatencyMs: Piper.lastInterruptionLatencyMs ?? stopElapsedMs,
        interSegmentGapsMs: [],
        averageGapMs: 0,
        maxGapMs: 0,
        totalPhrasesSpoken: 0,
        totalPlaybackDurationMs: 0,
      },
    });
  }

  private static getOrCreateAudioContext(): AudioContext | null {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!Piper.activeAudioContext && AudioCtx) {
      // Inicializar sin fijar sampleRate artificial para que el motor de audio nativo del SO
      // (CoreAudio / WASAPI) mantenga su reloj de alta fidelidad (48 kHz) sin degradación.
      Piper.activeAudioContext = new AudioCtx();
    }
    return Piper.activeAudioContext;
  }

  /**
   * Obtiene o inicializa la cadena de audio de estudio persistente conectada directamente a
   * audioCtx.destination (DAC nativo de alta fidelidad), evitando degradación de WebMediaPlayerMS
   * y recreación constante de nodos de filtrado en streaming frase a frase.
   */
  private static ensureAudioGraph(audioCtx: AudioContext): GainNode {
    if (!Piper.masterGainNode || !Piper.dspInputNode) {
      const masterGain = audioCtx.createGain();
      masterGain.gain.value = 1;
      masterGain.connect(audioCtx.destination);
      Piper.masterGainNode = masterGain;

      // Cadena de masterización de estudio calibrada para barítono cálido y sereno (F0 = 75–135 Hz):
      // 1. Filtro subsónico / DC (62 Hz) preservando íntegro el fundamental barítono
      const highpass = audioCtx.createBiquadFilter();
      highpass.type = 'highpass';
      highpass.frequency.value = 62;
      highpass.Q.value = 0.707;

      // 2. Cuerpo y calidez pectoral de estudio (~132 Hz, +1.2 dB)
      const warmBody = audioCtx.createBiquadFilter();
      warmBody.type = 'peaking';
      warmBody.frequency.value = 132;
      warmBody.Q.value = 0.85;
      warmBody.gain.value = 1.2;

      // 3. Limpieza anti-encajonamiento ("boxiness" en 355 Hz)
      const deBox = audioCtx.createBiquadFilter();
      deBox.type = 'peaking';
      deBox.frequency.value = 355;
      deBox.Q.value = 1.25;
      deBox.gain.value = -1.2;

      // 4. Atenuación suave del modo metálico de vocoder HiFi-GAN (~1160 Hz, -2.0 dB) sin recortar audio
      const deScanner = audioCtx.createBiquadFilter();
      deScanner.type = 'peaking';
      deScanner.frequency.value = 1160;
      deScanner.Q.value = 2.0;
      deScanner.gain.value = -2.0;

      // 5. Atenuación suave de aspereza alta (~3.35 kHz, -0.5 dB) preservando ataque de vibrantes (ɾ/r) y grupos kɾ
      const deHarsh = audioCtx.createBiquadFilter();
      deHarsh.type = 'peaking';
      deHarsh.frequency.value = 3350;
      deHarsh.Q.value = 1.5;
      deHarsh.gain.value = -0.5;

      // 6. Filtro anti-aliasing / anti-escáner en agudos (corte limpio a 7.9 kHz antes de resamplear a 48 kHz)
      const lowpass = audioCtx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 7900;
      lowpass.Q.value = 0.707;

      // 7. Control de dinámica y picos (oclusivas y uniformidad de sonoridad entre frases)
      const compressor = audioCtx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 12;
      compressor.ratio.value = 3;
      compressor.attack.value = 0.005;
      compressor.release.value = 0.12;

      const inputGain = audioCtx.createGain();
      inputGain.gain.value = 1;

      inputGain.connect(highpass);
      highpass.connect(warmBody);
      warmBody.connect(deBox);
      deBox.connect(deScanner);
      deScanner.connect(deHarsh);
      deHarsh.connect(lowpass);
      lowpass.connect(compressor);
      compressor.connect(masterGain);

      Piper.dspInputNode = inputGain;
    }

    const now = audioCtx.currentTime;
    Piper.masterGainNode.gain.cancelScheduledValues(now);
    Piper.masterGainNode.gain.setValueAtTime(1, now);
    return Piper.dspInputNode;
  }

  /**
   * Programa un búfer PCM directamente en el AudioContext con precisión temporal de reloj de hardware,
   * garantizando continuidad perfecta (0 ms de silencio entre segmentos consecutivos) si la pre-inferencia
   * ya tiene el PCM listo en memoria, sin incurrir en jitter ni caídas del event loop de JS.
   */
  private async schedulePcm(
    pcm: Float32Array,
    sampleRate: number,
    leadingPauseSec = 0,
  ): Promise<{ startTime: number; durationSec: number; gapMs: number; endedPromise: Promise<void> } | null> {
    let scheduled: { startTime: number; durationSec: number; gapMs: number; endedPromise: Promise<void> } | null = null;
    const audioCtx = Piper.getOrCreateAudioContext();
    if (audioCtx) {
      scheduled = await this.schedulePcmOnContext(audioCtx, pcm, sampleRate, leadingPauseSec);
    }

    return scheduled;
  }

  private async schedulePcmOnContext(
    audioCtx: AudioContext,
    pcm: Float32Array,
    sampleRate: number,
    leadingPauseSec: number,
  ): Promise<{ startTime: number; durationSec: number; gapMs: number; endedPromise: Promise<void> }> {
    if (audioCtx.state === 'suspended') {
      await audioCtx.resume();
    }

    const dspInput = Piper.ensureAudioGraph(audioCtx);
    const durationSec = pcm.length / sampleRate;

    const audioBuffer = audioCtx.createBuffer(1, pcm.length, sampleRate);
    audioBuffer.getChannelData(0).set(pcm);

    const source = audioCtx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(dspInput);

    const now = audioCtx.currentTime;
    const plannedStartTime =
      Piper.nextScheduleTime > 0 ? Piper.nextScheduleTime + Math.max(0, leadingPauseSec) : 0;
    const isFirstInSequence = Piper.nextScheduleTime === 0 || plannedStartTime < now - 0.005;
    const startTime = isFirstInSequence ? now : plannedStartTime;
    const gapMs = !isFirstInSequence
      ? 0
      : plannedStartTime > 0
        ? Math.max(0, (now - plannedStartTime) * 1000)
        : 0;

    let resolveEnded!: () => void;
    const endedPromise = new Promise<void>((resolve) => {
      resolveEnded = resolve;
    });

    source.onended = () => {
      Piper.activeSources.delete(source);
      try {
        source.disconnect();
      } catch {}
      resolveEnded();
    };

    source.start(startTime);
    Piper.nextScheduleTime = startTime + durationSec;
    Piper.activeSources.add(source);

    return { startTime, durationSec, gapMs, endedPromise };
  }

  private async playPcm(pcm: Float32Array, sampleRate: number): Promise<void> {
    const audioCtx = Piper.getOrCreateAudioContext();
    if (audioCtx) {
      Piper.stopActivePlayback();
      await this.waitScheduledPlayback(audioCtx, pcm, sampleRate);
    }
  }

  private async waitScheduledPlayback(
    audioCtx: AudioContext,
    pcm: Float32Array,
    sampleRate: number,
  ): Promise<void> {
    const scheduled = await this.schedulePcm(pcm, sampleRate);
    if (scheduled) {
      const remainingSec = scheduled.startTime + scheduled.durationSec - audioCtx.currentTime;
      const waitMs = Math.max(0, Math.ceil(remainingSec * 1000) + 50);
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }
  }
}
