import * as ort from 'onnxruntime-web/wasm';

/**
 * Worker acústico neuronal dedicado impulsado por Silero VAD v5 (ONNX Runtime Web WASM).
 * Opera 100% local con `vendor/vad/silero_vad.onnx` empaquetado en la extensión (cero red).
 * Recibe ventanas PCM de 512 muestras (32 ms @ 16 kHz) directamente desde AudioWorklet vía MessagePort
 * sobre el flujo `getUserMedia` filtrado por el motor C++ WebRTC AEC3 de Chromium, gobernando:
 * 1. Barge-in acústico determinista (~128 ms) frente a voces neurales VITS 300-epoch.
 * 2. Detección física de inicio y fin de habla del usuario para endpointing sin cortes prematuros.
 */

const MODELS_CACHE_NAME = 'nhiko-models-v1';

declare const __NHIKO_MODELS_BASE_URL__: string | undefined;

export type SileroVadControlMessage =
  | { readonly type: 'connect-worklet' }
  | { readonly type: 'tts-state'; readonly isSpeaking: boolean; readonly timestamp?: number }
  | { readonly type: 'vad-reset' }
  | { readonly type: 'pcm-frame'; readonly frame: Float32Array; readonly rms: number };

export type SileroVadOutputEvent =
  | { readonly type: 'vad-ready' }
  | { readonly type: 'vad-barge-in'; readonly probability: number; readonly rms: number; readonly timestamp: number }
  | { readonly type: 'vad-speech-start'; readonly probability: number; readonly rms: number; readonly timestamp: number }
  | { readonly type: 'vad-speech-end'; readonly timestamp: number };

const CONTEXT_SAMPLES = 64;
const FRAME_SAMPLES = 512;
const MODEL_INPUT_SAMPLES = CONTEXT_SAMPLES + FRAME_SAMPLES; // 576
const STATE_SIZE = 2 * 1 * 128;

// Umbrales calibrados para Piper VITS (300 epochs) + WebRTC AEC3:
// - Primeros 600 ms de reproducción TTS: margen de convergencia del filtro adaptativo FIR de AEC3
const AEC3_CONVERGENCE_WINDOW_MS = 600;
const BARGE_IN_CONVERGENCE_PROB = 0.90;
const BARGE_IN_CONVERGENCE_RMS = 0.050;

// - Régimen estacionario durante TTS (> 600 ms): voz cercana sostenida (~6 frames = 192 ms)
const BARGE_IN_STEADY_PROB = 0.82;
const BARGE_IN_STEADY_RMS = 0.038;
const BARGE_IN_BRIDGE_PROB = 0.62;
const BARGE_IN_BRIDGE_RMS = 0.028;
const BARGE_IN_REQUIRED_FRAMES = 6;

// - Modo escucha normal (sin TTS activo): inicio rápido (64 ms) y cierre estable (256 ms)
const USER_SPEECH_START_PROB = 0.50;
const USER_SPEECH_START_RMS = 0.006;
const USER_SPEECH_START_FRAMES = 2;
const USER_SPEECH_END_PROB = 0.35;
const USER_SPEECH_END_FRAMES = 8;

const MAX_PENDING_FRAMES = 6;

function resolveAssetUrl(relativePath: string): string {
  if (typeof chrome !== 'undefined' && chrome.runtime?.getURL) {
    return chrome.runtime.getURL(relativePath);
  }
  return `/${relativePath}`;
}

if (typeof self !== 'undefined') {
  ort.env.wasm.wasmPaths = resolveAssetUrl('vendor/ort/');
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.proxy = false;
}

let vadSession: ort.InferenceSession | null = null;
let initPromise: Promise<ort.InferenceSession | null> | null = null;

let stateData = new Float32Array(STATE_SIZE);
let contextData = new Float32Array(CONTEXT_SAMPLES);
const inputBuffer = new Float32Array(MODEL_INPUT_SAMPLES);
const srTensor = new ort.Tensor('int64', BigInt64Array.from([16000n]), []);

let isTtsSpeaking = false;
let ttsStartedAt = 0;
let hasEmittedBargeIn = false;
let bargeInScore = 0;

let isUserSpeaking = false;
let speechStartFrames = 0;
let speechSilenceFrames = 0;

let pendingFrameCount = 0;
let frameChain: Promise<void> = Promise.resolve();
let workletPort: MessagePort | null = null;

function resetRecurrentState(): void {
  stateData.fill(0);
  contextData.fill(0);
  bargeInScore = 0;
  speechStartFrames = 0;
  speechSilenceFrames = 0;
}

function resolveVadModelUrl(): string {
  const rawBase =
    typeof __NHIKO_MODELS_BASE_URL__ === 'string' ? __NHIKO_MODELS_BASE_URL__.trim() : '';
  const baseUrl = rawBase.replace(/\/+$/, '');
  return baseUrl ? `${baseUrl}/vad/silero_vad.onnx` : resolveAssetUrl('vendor/vad/silero_vad.onnx');
}

async function fetchVadModelBuffer(modelUrl: string): Promise<ArrayBuffer> {
  const isRemote = modelUrl.startsWith('http://') || modelUrl.startsWith('https://');
  if (isRemote && typeof caches !== 'undefined') {
    const cache = await caches.open(MODELS_CACHE_NAME);
    const cached = await cache.match(modelUrl);
    if (cached && cached.ok) {
      return await cached.arrayBuffer();
    }
    try {
      const resp = await fetch(modelUrl);
      if (!resp.ok) {
        throw new Error(`No se pudo cargar silero_vad.onnx remoto (${resp.status})`);
      }
      await cache.put(modelUrl, resp.clone());
      return await resp.arrayBuffer();
    } catch {
      const localResp = await fetch(resolveAssetUrl('vendor/vad/silero_vad.onnx'));
      if (localResp.ok) {
        return await localResp.arrayBuffer();
      }
      throw new Error(`No se pudo cargar silero_vad.onnx ni en remoto ni en local`);
    }
  }
  const resp = await fetch(modelUrl);
  if (!resp.ok) {
    throw new Error(`No se pudo cargar silero_vad.onnx (${resp.status})`);
  }
  return await resp.arrayBuffer();
}

async function ensureVadSession(): Promise<ort.InferenceSession | null> {
  if (vadSession) return vadSession;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      const modelUrl = resolveVadModelUrl();
      const modelBuf = await fetchVadModelBuffer(modelUrl);
      const session = await ort.InferenceSession.create(new Uint8Array(modelBuf), {
        executionProviders: ['wasm'],
        graphOptimizationLevel: 'all',
      });
      vadSession = session;
      const readyEvent: SileroVadOutputEvent = { type: 'vad-ready' };
      self.postMessage(readyEvent);
      return session;
    } catch (err) {
      initPromise = null;
      return null;
    }
  })();

  return initPromise;
}

async function evaluateFrame(frame: Float32Array, rms: number): Promise<void> {
  const session = await ensureVadSession();
  if (!session || frame.length !== FRAME_SAMPLES) return;

  inputBuffer.set(contextData, 0);
  inputBuffer.set(frame, CONTEXT_SAMPLES);
  contextData.set(frame.subarray(FRAME_SAMPLES - CONTEXT_SAMPLES));

  const inputTensor = new ort.Tensor('float32', inputBuffer, [1, MODEL_INPUT_SAMPLES]);
  const stateTensor = new ort.Tensor('float32', stateData, [2, 1, 128]);

  const results = await session.run({
    input: inputTensor,
    state: stateTensor,
    sr: srTensor,
  });

  const nextState = results.stateN?.data as Float32Array | undefined;
  if (nextState && nextState.length === STATE_SIZE) {
    stateData.set(nextState);
  }

  const prob = Number((results.output?.data as Float32Array | undefined)?.[0] ?? 0);
  const now = Date.now();

  if (isTtsSpeaking) {
    if (hasEmittedBargeIn) return;

    const inConvergence = now - ttsStartedAt < AEC3_CONVERGENCE_WINDOW_MS;
    const reqProb = inConvergence ? BARGE_IN_CONVERGENCE_PROB : BARGE_IN_STEADY_PROB;
    const reqRms = inConvergence ? BARGE_IN_CONVERGENCE_RMS : BARGE_IN_STEADY_RMS;

    if (prob >= reqProb && rms >= reqRms) {
      bargeInScore += 1;
    } else if (!inConvergence && prob >= BARGE_IN_BRIDGE_PROB && rms >= BARGE_IN_BRIDGE_RMS) {
      // Mantiene puntuación durante consonantes fricativas sordas breves (/s/, /f/, /p/)
    } else if (prob < 0.25) {
      bargeInScore = 0;
    } else {
      bargeInScore = Math.max(0, bargeInScore - 1);
    }

    if (bargeInScore >= BARGE_IN_REQUIRED_FRAMES) {
      hasEmittedBargeIn = true;
      isTtsSpeaking = false;
      bargeInScore = 0;
      isUserSpeaking = true;
      speechSilenceFrames = 0;

      const event: SileroVadOutputEvent = {
        type: 'vad-barge-in',
        probability: prob,
        rms,
        timestamp: now,
      };
      self.postMessage(event);
    }
    return;
  }

  // Modo escucha normal del usuario (TTS inactivo)
  if (!isUserSpeaking) {
    if (prob >= USER_SPEECH_START_PROB && rms >= USER_SPEECH_START_RMS) {
      speechStartFrames += 1;
      if (speechStartFrames >= USER_SPEECH_START_FRAMES) {
        isUserSpeaking = true;
        speechStartFrames = 0;
        speechSilenceFrames = 0;
        const event: SileroVadOutputEvent = {
          type: 'vad-speech-start',
          probability: prob,
          rms,
          timestamp: now,
        };
        self.postMessage(event);
      }
    } else {
      speechStartFrames = 0;
    }
  } else {
    if (prob < USER_SPEECH_END_PROB) {
      speechSilenceFrames += 1;
      if (speechSilenceFrames >= USER_SPEECH_END_FRAMES) {
        isUserSpeaking = false;
        speechSilenceFrames = 0;
        speechStartFrames = 0;
        const event: SileroVadOutputEvent = {
          type: 'vad-speech-end',
          timestamp: now,
        };
        self.postMessage(event);
      }
    } else {
      speechSilenceFrames = 0;
    }
  }
}

function enqueuePcmFrame(frame: Float32Array, rms: number): void {
  if (pendingFrameCount >= MAX_PENDING_FRAMES) {
    return;
  }
  pendingFrameCount += 1;
  frameChain = frameChain
    .then(() => evaluateFrame(frame, rms))
    .catch((err) => {
    })
    .finally(() => {
      pendingFrameCount = Math.max(0, pendingFrameCount - 1);
    });
}

self.onmessage = (e: MessageEvent<SileroVadControlMessage>) => {
  const msg = e.data;
  if (!msg || typeof msg.type !== 'string') return;

  if (msg.type === 'connect-worklet' && e.ports?.[0]) {
    if (workletPort) {
      try {
        workletPort.onmessage = null;
        workletPort.close();
      } catch {}
    }
    workletPort = e.ports[0];
    workletPort.onmessage = (portEvent: MessageEvent) => {
      const payload = portEvent.data;
      if (payload?.type === 'pcm-frame' && payload.frame instanceof Float32Array) {
        enqueuePcmFrame(payload.frame, Number(payload.rms ?? 0));
      }
    };
    void ensureVadSession();
    return;
  }

  if (msg.type === 'tts-state') {
    isTtsSpeaking = Boolean(msg.isSpeaking);
    bargeInScore = 0;
    if (isTtsSpeaking) {
      ttsStartedAt = msg.timestamp ?? Date.now();
      hasEmittedBargeIn = false;
      isUserSpeaking = false;
      speechStartFrames = 0;
      speechSilenceFrames = 0;
    } else {
      speechStartFrames = 0;
      speechSilenceFrames = 0;
    }
    return;
  }

  if (msg.type === 'vad-reset') {
    isTtsSpeaking = false;
    hasEmittedBargeIn = false;
    isUserSpeaking = false;
    resetRecurrentState();
    return;
  }

  if (msg.type === 'pcm-frame' && msg.frame instanceof Float32Array) {
    enqueuePcmFrame(msg.frame, Number(msg.rms ?? 0));
  }
};

// Precarga proactiva de la sesión ONNX al instanciar el Worker
void ensureVadSession();

