import * as ort from 'onnxruntime-web/wasm';
import { PROSODY_PAUSE_INTERNAL_SENTENCE_SEC } from '@nhiko/capability-piper/constants';
import {
  applyEdgeMicroFade,
  ensureLeadingPreRoll,
  joinPcmChunks,
  type PiperVitsWorkerRequest,
  type PiperVitsWorkerResponse,
} from '@nhiko/capability-piper/pcm-postprocess';

/**
 * Dedicated MV3 Offscreen Web Worker for Piper VITS ONNX Runtime Web (WASM SIMD).
 * Keeps synchronous ONNX model loading and session.run() synthesis off Offscreen's main thread,
 * supports generation-based cancellation of stale queued phrases on barge-in, and transfers
 * synthesized PCM Float32Array buffers zero-copy back to the AudioContext scheduler.
 */

const MODELS_CACHE_NAME = 'nhiko-models-v1';

const voiceSessions = new Map<string, ort.InferenceSession>();
const pendingVoiceLoads = new Map<string, Promise<ort.InferenceSession>>();

let configuredWasmPath: string | null = null;
let cancelledGeneration = 0;
let inferenceChain: Promise<void> = Promise.resolve();

function configureOrtWasm(ortWasmPath: string): void {
  if (configuredWasmPath !== ortWasmPath) {
    ort.env.wasm.wasmPaths = ortWasmPath;
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.proxy = false;
    configuredWasmPath = ortWasmPath;
  }
}

async function fetchCachedOnnxBuffer(onnxUrl: string): Promise<ArrayBuffer> {
  const isRemote = onnxUrl.startsWith('http://') || onnxUrl.startsWith('https://');
  if (isRemote && typeof caches !== 'undefined') {
    const cache = await caches.open(MODELS_CACHE_NAME);
    const cached = await cache.match(onnxUrl);
    if (cached && cached.ok) {
      return await cached.arrayBuffer();
    }
    try {
      const resp = await fetch(onnxUrl);
      if (!resp.ok) {
        throw new Error(`Remote voice model fetch failed (${resp.status}): ${onnxUrl}`);
      }
      await cache.put(onnxUrl, resp.clone());
      return await resp.arrayBuffer();
    } catch (err) {
      const fileName = onnxUrl.split('/').pop();
      const runtime = typeof chrome !== 'undefined' ? chrome.runtime : undefined;
      if (fileName && runtime?.getURL) {
        const localResp = await fetch(runtime.getURL(`vendor/piper/${fileName}`));
        if (localResp.ok) {
          return await localResp.arrayBuffer();
        }
      }
      throw err;
    }
  }
  const resp = await fetch(onnxUrl);
  if (!resp.ok) {
    throw new Error(`Bundled ONNX voice model not found (${resp.status}): ${onnxUrl}`);
  }
  return await resp.arrayBuffer();
}

async function ensureVoiceSession(
  voiceId: string,
  voiceName: string,
  onnxUrl: string,
  ortWasmPath: string,
): Promise<ort.InferenceSession> {
  const existing = voiceSessions.get(voiceId);
  if (existing) {
    return existing;
  }

  const pending = pendingVoiceLoads.get(voiceId);
  if (pending) {
    return pending;
  }

  const loadPromise = (async (): Promise<ort.InferenceSession> => {
    configureOrtWasm(ortWasmPath);
    const onnxBuffer = await fetchCachedOnnxBuffer(onnxUrl);
    const session = await ort.InferenceSession.create(new Uint8Array(onnxBuffer), {
      executionProviders: ['wasm'],
      graphOptimizationLevel: 'all',
    });
    voiceSessions.set(voiceId, session);
    return session;
  })();

  pendingVoiceLoads.set(voiceId, loadPromise);
  try {
    return await loadPromise;
  } finally {
    pendingVoiceLoads.delete(voiceId);
  }
}

function isRequestCancelled(generation: number): boolean {
  return generation > 0 && generation <= cancelledGeneration;
}

async function runSynthesizeRequest(
  req: Extract<PiperVitsWorkerRequest, { type: 'synthesize' }>,
): Promise<void> {
  if (isRequestCancelled(req.generation)) {
    const cancelled: PiperVitsWorkerResponse = {
      type: 'cancelled',
      requestId: req.requestId,
    };
    self.postMessage(cancelled);
    return;
  }

  const session = voiceSessions.get(req.voiceId);
  if (!session) {
    const missing: PiperVitsWorkerResponse = {
      type: 'error',
      requestId: req.requestId,
      error: `Piper ONNX session not initialized for voice "${req.voiceId}"`,
    };
    self.postMessage(missing);
    return;
  }

  const startedAt = performance.now();
  const pcmChunks: Float32Array[] = [];

  for (const rawSentenceIds of req.sentenceBlocks) {
    if (isRequestCancelled(req.generation)) {
      const cancelled: PiperVitsWorkerResponse = {
        type: 'cancelled',
        requestId: req.requestId,
      };
      self.postMessage(cancelled);
      return;
    }

    const isShortStandalone = req.applyPostProcess && rawSentenceIds.length < req.shortThreshold;
    const sentenceIds =
      isShortStandalone &&
      rawSentenceIds[0] === req.bosToken &&
      rawSentenceIds[1] === 0 &&
      rawSentenceIds[2] !== req.spaceToken
        ? [req.bosToken, 0, req.spaceToken, 0, ...rawSentenceIds.slice(2)]
        : rawSentenceIds;
    const effectiveScales = isShortStandalone ? req.shortScales : req.scales;

    const feeds: Record<string, ort.Tensor> = {
      input: new ort.Tensor(
        'int64',
        new BigInt64Array(sentenceIds.map((id) => BigInt(id))),
        [1, sentenceIds.length],
      ),
      input_lengths: new ort.Tensor('int64', new BigInt64Array([BigInt(sentenceIds.length)]), [1]),
      scales: new ort.Tensor('float32', new Float32Array(effectiveScales), [3]),
    };

    if (req.isMultiSpeaker && req.speakerId !== undefined && req.speakerId !== null) {
      feeds.sid = new ort.Tensor('int64', new BigInt64Array([BigInt(req.speakerId)]), [1]);
    }

    const results = await session.run(feeds);
    const outputTensor = results.output ?? Object.values(results)[0];
    if (outputTensor?.data) {
      pcmChunks.push(new Float32Array(outputTensor.data as Float32Array));
    }
  }

  if (isRequestCancelled(req.generation)) {
    const cancelled: PiperVitsWorkerResponse = {
      type: 'cancelled',
      requestId: req.requestId,
    };
    self.postMessage(cancelled);
    return;
  }

  if (pcmChunks.length === 0) {
    const emptyErr: PiperVitsWorkerResponse = {
      type: 'error',
      requestId: req.requestId,
      error: 'VITS inference produced no audio samples',
    };
    self.postMessage(emptyErr);
    return;
  }

  let pcm: Float32Array;
  if (req.applyPostProcess) {
    const interSentencePauseSamples = Math.floor(
      req.sampleRate * PROSODY_PAUSE_INTERNAL_SENTENCE_SEC,
    );
    const joined = joinPcmChunks(pcmChunks, interSentencePauseSamples);
    pcm = ensureLeadingPreRoll(joined, req.sampleRate);
    applyEdgeMicroFade(pcm, req.sampleRate);
  } else {
    pcm = pcmChunks[0];
  }

  const elapsedMs = performance.now() - startedAt;
  const response: PiperVitsWorkerResponse = {
    type: 'synthesize-ok',
    requestId: req.requestId,
    pcmBuffer: pcm.buffer as ArrayBuffer,
    sampleCount: pcm.length,
    sentenceCount: req.sentenceBlocks.length,
    elapsedMs,
  };
  self.postMessage(response, { transfer: [pcm.buffer] });
}

self.onmessage = (event: MessageEvent<PiperVitsWorkerRequest>) => {
  const msg = event.data;
  if (!msg || typeof msg.type !== 'string') return;

  if (msg.type === 'cancel') {
    if (msg.generation > cancelledGeneration) {
      cancelledGeneration = msg.generation;
    }
    return;
  }

  if (msg.type === 'init-voice') {
    void ensureVoiceSession(msg.voiceId, msg.voiceName, msg.onnxUrl, msg.ortWasmPath)
      .then(() => {
        const ok: PiperVitsWorkerResponse = {
          type: 'init-voice-ok',
          requestId: msg.requestId,
          voiceId: msg.voiceId,
        };
        self.postMessage(ok);
      })
      .catch((err: unknown) => {
        const errorMsg = err instanceof Error ? err.message : String(err);
        const fail: PiperVitsWorkerResponse = {
          type: 'error',
          requestId: msg.requestId,
          error: errorMsg,
        };
        self.postMessage(fail);
      });
    return;
  }

  if (msg.type === 'synthesize') {
    inferenceChain = inferenceChain
      .then(() => runSynthesizeRequest(msg))
      .catch((err: unknown) => {
        const errorMsg = err instanceof Error ? err.message : String(err);
        const fail: PiperVitsWorkerResponse = {
          type: 'error',
          requestId: msg.requestId,
          error: errorMsg,
        };
        self.postMessage(fail);
      });
  }
};
