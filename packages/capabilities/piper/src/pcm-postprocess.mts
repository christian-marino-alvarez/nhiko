import { MIN_PCM_LEADING_PREROLL_SEC } from './constants.mts';

export type PiperVitsWorkerRequest =
  | {
      readonly type: 'init-voice';
      readonly requestId: number;
      readonly voiceId: string;
      readonly voiceName: string;
      readonly onnxUrl: string;
      readonly ortWasmPath: string;
    }
  | {
      readonly type: 'synthesize';
      readonly requestId: number;
      readonly generation: number;
      readonly voiceId: string;
      readonly sentenceBlocks: ReadonlyArray<ReadonlyArray<number>>;
      readonly sampleRate: number;
      readonly shortThreshold: number;
      readonly bosToken: number;
      readonly spaceToken: number;
      readonly scales: readonly [number, number, number];
      readonly shortScales: readonly [number, number, number];
      readonly speakerId?: number;
      readonly isMultiSpeaker: boolean;
      readonly applyPostProcess: boolean;
    }
  | {
      readonly type: 'cancel';
      readonly generation: number;
    };

export type PiperVitsWorkerResponse =
  | {
      readonly type: 'init-voice-ok';
      readonly requestId: number;
      readonly voiceId: string;
    }
  | {
      readonly type: 'synthesize-ok';
      readonly requestId: number;
      readonly pcmBuffer: ArrayBuffer;
      readonly sampleCount: number;
      readonly sentenceCount: number;
      readonly elapsedMs: number;
    }
  | {
      readonly type: 'cancelled';
      readonly requestId: number;
    }
  | {
      readonly type: 'error';
      readonly requestId: number;
      readonly error: string;
    };

export function joinPcmChunks(
  pcmChunks: ReadonlyArray<Float32Array>,
  interSentencePauseSamples: number,
): Float32Array {
  let totalSamples = 0;
  for (let i = 0; i < pcmChunks.length; i += 1) {
    totalSamples += pcmChunks[i].length;
    if (i < pcmChunks.length - 1) {
      totalSamples += interSentencePauseSamples;
    }
  }

  const joined = new Float32Array(totalSamples);
  let offset = 0;
  for (let i = 0; i < pcmChunks.length; i += 1) {
    joined.set(pcmChunks[i], offset);
    offset += pcmChunks[i].length;
    if (i < pcmChunks.length - 1) {
      offset += interSentencePauseSamples;
    }
  }
  return joined;
}

export function ensureLeadingPreRoll(pcm: Float32Array, sampleRate: number): Float32Array {
  const minPreRollSamples = Math.floor(sampleRate * MIN_PCM_LEADING_PREROLL_SEC);
  let firstActive = 0;
  while (firstActive < pcm.length && Math.abs(pcm[firstActive]) < 0.012) {
    firstActive += 1;
  }

  let output = pcm;
  if (firstActive < pcm.length && firstActive < minPreRollSamples) {
    const padSamples = minPreRollSamples - firstActive;
    const padded = new Float32Array(pcm.length + padSamples);
    padded.set(pcm, padSamples);
    output = padded;
  }
  return output;
}

export function applyEdgeMicroFade(pcm: Float32Array, sampleRate: number): void {
  if (pcm.length >= 32) {
    let lastActive = pcm.length - 1;
    while (lastActive > 0 && Math.abs(pcm[lastActive]) < 0.005) {
      pcm[lastActive] = 0;
      lastActive -= 1;
    }

    const attackSamples = Math.min(Math.floor(sampleRate * 0.006), Math.floor(pcm.length / 4));
    for (let i = 0; i < attackSamples; i += 1) {
      const gain = 0.5 * (1 - Math.cos((Math.PI * i) / attackSamples));
      pcm[i] *= gain;
    }

    const releaseDurationSec = 0.032;
    const releaseSamples = Math.min(
      Math.floor(sampleRate * releaseDurationSec),
      Math.floor(pcm.length / 3),
    );
    const startRelease = Math.max(0, lastActive - releaseSamples + 1);

    for (let i = 0; i < releaseSamples; i += 1) {
      const idx = startRelease + i;
      if (idx < pcm.length) {
        const gain = 0.5 * (1 + Math.cos((Math.PI * i) / releaseSamples));
        pcm[idx] *= gain;
      }
    }

    for (let i = lastActive + 1; i < pcm.length; i += 1) {
      pcm[i] = 0;
    }
  }
}
