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
  VAD_WORKER_PATH,
  VAD_WORKLET_PATH,
  VAD_TARGET_SAMPLE_RATE,
} from './constants.mjs';
import {
  sileroVadCheckSuitabilityPayloadSchema,
  sileroVadPreparePayloadSchema,
  sileroVadStartPayloadSchema,
  sileroVadStopPayloadSchema,
  sileroVadSetModePayloadSchema,
  sileroVadSuitabilityResultSchema,
  sileroVadReadyResultSchema,
  sileroVadStartedResultSchema,
  sileroVadStoppedResultSchema,
  sileroVadModeChangedResultSchema,
  sileroVadSpeechEventResultSchema,
  sileroVadErrorResultSchema,
} from './schema.mjs';
import type {
  SileroVadBody,
  SileroVadStartPayload,
  SileroVadSetModePayload,
} from './types.mjs';

export { __ID__, AIM, SignalType, DataType };

interface SileroVadRuntime {
  worker: Worker | null;
  workerReadyPromise: Promise<boolean> | null;
  resolveWorkerReady: ((ready: boolean) => void) | null;
  mediaStream: MediaStream | null;
  requestedDeviceId: string | undefined;
  audioContext: AudioContext | null;
  workletLoaded: boolean;
  micSource: MediaStreamAudioSourceNode | null;
  workletNode: AudioWorkletNode | null;
  silentGain: GainNode | null;
  isCapturing: boolean;
  ttsActive: boolean;
}

const SILERO_VAD_RUNTIME = new WeakMap<SileroVad, SileroVadRuntime>();

function getSileroVadRuntime(instance: SileroVad): SileroVadRuntime {
  let rt = SILERO_VAD_RUNTIME.get(instance);
  if (!rt) {
    rt = {
      worker: null,
      workerReadyPromise: null,
      resolveWorkerReady: null,
      mediaStream: null,
      requestedDeviceId: undefined,
      audioContext: null,
      workletLoaded: false,
      micSource: null,
      workletNode: null,
      silentGain: null,
      isCapturing: false,
      ttsActive: false,
    };
    SILERO_VAD_RUNTIME.set(instance, rt);
  }
  return rt;
}

/**
 * Capability SileroVad (`@nhiko/capability-silero-vad`).
 * Encapsula la captura acústica de micrófono con WebRTC AEC3 (`getUserMedia`),
 * remuestreo antialiasing a 16 kHz en `AudioWorklet` y detección neuronal local
 * de actividad de voz y barge-in mediante `silero_vad.onnx` (v5) en Web Worker WASM.
 */
export class SileroVad extends Capability<SileroVadBody> {
  static readonly __ID__: string = __ID__;
  static readonly AIM: string = AIM;

  static override disposition: Disposition<SileroVadBody> = {
    aim: {
      description: AIM,
      body: {
        status: 'idle',
        isSupported: false,
        ttsActive: false,
      },
    },
    reactTo: [
      SignalType.CHECK_SUITABILITY,
      SignalType.PREPARE,
      SignalType.START,
      SignalType.STOP,
      SignalType.SET_MODE,
    ],
    inputs: [
      {
        signal: SignalType.CHECK_SUITABILITY,
        type: DataType.CHECK_SUITABILITY_PAYLOAD,
        schema: sileroVadCheckSuitabilityPayloadSchema,
        description: 'Verificar disponibilidad de getUserMedia, AudioWorklet y Web Worker WASM',
        handler: SileroVad.prototype.handleCheckSuitability,
      },
      {
        signal: SignalType.PREPARE,
        type: DataType.PREPARE_PAYLOAD,
        schema: sileroVadPreparePayloadSchema,
        description: 'Inicializar y precalentar el Worker local de Silero VAD v5 ONNX WASM',
        handler: SileroVad.prototype.handlePrepare,
      },
      {
        signal: SignalType.START,
        type: DataType.START_PAYLOAD,
        schema: sileroVadStartPayloadSchema,
        description: 'Iniciar captura acústica con AEC3, AudioWorklet 16 kHz y detección Silero VAD',
        handler: SileroVad.prototype.handleStart,
      },
      {
        signal: SignalType.STOP,
        type: DataType.STOP_PAYLOAD,
        schema: sileroVadStopPayloadSchema,
        description: 'Detener captura acústica y liberar AudioWorklet, AudioContext y micrófono',
        handler: SileroVad.prototype.handleStop,
      },
      {
        signal: SignalType.SET_MODE,
        type: DataType.SET_MODE_PAYLOAD,
        schema: sileroVadSetModePayloadSchema,
        description: 'Conmutar modo de umbrales del VAD según estado activo de locución TTS',
        handler: SileroVad.prototype.handleSetMode,
      },
    ],
    outputs: [
      {
        signal: SignalType.SUITABILITY,
        type: DataType.SUITABILITY_RESULT,
        schema: sileroVadSuitabilityResultSchema,
        description: 'Informe de soporte de hardware y APIs de audio para Silero VAD',
      },
      {
        signal: SignalType.READY,
        type: DataType.READY_RESULT,
        schema: sileroVadReadyResultSchema,
        description: 'Confirmación de sesión Silero VAD v5 ONNX inicializada',
      },
      {
        signal: SignalType.STARTED,
        type: DataType.STARTED_RESULT,
        schema: sileroVadStartedResultSchema,
        description: 'Confirmación de pipeline acústico activo',
      },
      {
        signal: SignalType.STOPPED,
        type: DataType.STOPPED_RESULT,
        schema: sileroVadStoppedResultSchema,
        description: 'Confirmación de detención limpia del pipeline acústico',
      },
      {
        signal: SignalType.MODE_CHANGED,
        type: DataType.MODE_CHANGED_RESULT,
        schema: sileroVadModeChangedResultSchema,
        description: 'Confirmación de cambio de modo de guardia TTS en Silero VAD',
      },
      {
        signal: SignalType.SPEECH_START,
        type: DataType.SPEECH_EVENT_RESULT,
        schema: sileroVadSpeechEventResultSchema,
        description: 'Inicio físico de fonación humana detectado por Silero VAD',
      },
      {
        signal: SignalType.SPEECH_END,
        type: DataType.SPEECH_EVENT_RESULT,
        schema: sileroVadSpeechEventResultSchema,
        description: 'Fin físico de fonación humana detectado por Silero VAD',
      },
      {
        signal: SignalType.BARGE_IN,
        type: DataType.SPEECH_EVENT_RESULT,
        schema: sileroVadSpeechEventResultSchema,
        description: 'Interrupción vocal humana confirmada durante locución TTS sobre canal con AEC3',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR_RESULT,
        schema: sileroVadErrorResultSchema,
        description: 'Error del motor acústico Silero VAD',
      },
    ],
  };

  constructor(id: string = SileroVad.__ID__) {
    super(id);
  }

  protected override onInnervated(): void {
    super.onInnervated();
    void this.ensureWorker();
  }

  private static resolveAssetUrl(relativePath: string): string {
    const runtime = (globalThis as any).chrome?.runtime;
    return runtime?.getURL ? runtime.getURL(relativePath) : `/${relativePath}`;
  }

  private ensureWorker(): Promise<boolean> {
    const rt = getSileroVadRuntime(this);
    let result: Promise<boolean>;
    if (rt.worker && rt.workerReadyPromise) {
      result = rt.workerReadyPromise;
    } else if (typeof Worker === 'undefined' || typeof window === 'undefined') {
      result = Promise.resolve(false);
    } else {
      rt.workerReadyPromise = new Promise<boolean>((resolve) => {
        rt.resolveWorkerReady = resolve;
        try {
          const workerUrl = SileroVad.resolveAssetUrl(VAD_WORKER_PATH);
          const instance = new Worker(workerUrl, { type: 'module' });

          instance.onmessage = (event: MessageEvent) => {
            const data = event.data;
            if (data && typeof data.type === 'string') {
              if (data.type === 'vad-ready') {
                rt.resolveWorkerReady?.(true);
                rt.resolveWorkerReady = null;
              } else if (data.type === 'vad-barge-in' && rt.isCapturing) {
                this.pulse(SignalType.BARGE_IN, {
                  probability: Number(data.probability ?? 0),
                  rms: Number(data.rms ?? 0),
                  timestamp: Number(data.timestamp ?? Date.now()),
                });
              } else if (data.type === 'vad-speech-start' && rt.isCapturing) {
                this.pulse(SignalType.SPEECH_START, {
                  probability: Number(data.probability ?? 0),
                  rms: Number(data.rms ?? 0),
                  timestamp: Number(data.timestamp ?? Date.now()),
                });
              } else if (data.type === 'vad-speech-end' && rt.isCapturing) {
                this.pulse(SignalType.SPEECH_END, {
                  timestamp: Number(data.timestamp ?? Date.now()),
                });
              }
            }
          };

          instance.onerror = (err) => {
            console.warn('[SileroVad] ⚠️ Error en Worker ONNX:', err);
            rt.resolveWorkerReady?.(false);
            rt.resolveWorkerReady = null;
          };

          rt.worker = instance;
        } catch (err) {
          console.warn('[SileroVad] ⚠️ No se pudo instanciar SileroVadWorker:', err);
          rt.resolveWorkerReady = null;
          resolve(false);
        }
      });
      result = rt.workerReadyPromise;
    }
    return result;
  }

  private resolveExistingLiveStream(
    rt: ReturnType<typeof getSileroVadRuntime>,
  ): MediaStream | null {
    const liveTracks =
      rt.mediaStream && rt.mediaStream.active
        ? rt.mediaStream.getAudioTracks().filter((track) => track.readyState === 'live')
        : [];
    return liveTracks.length > 0 ? rt.mediaStream : null;
  }

  private async ensureMicrophoneStream(): Promise<MediaStream | null> {
    const rt = getSileroVadRuntime(this);
    let result: MediaStream | null = this.resolveExistingLiveStream(rt);

    if (!result && typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
      try {
        const audioConstraints: MediaTrackConstraints = {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          ...(rt.requestedDeviceId && rt.requestedDeviceId !== 'default'
            ? { deviceId: { exact: rt.requestedDeviceId } }
            : {}),
        };
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: audioConstraints,
        });
        rt.mediaStream = stream;
        result = stream;
      } catch (err) {
        console.warn('[SileroVad] ⚠️ Error solicitando getUserMedia:', err);
      }
    }

    return result;
  }

  private releaseResources(): void {
    const rt = getSileroVadRuntime(this);
    rt.isCapturing = false;
    try {
      rt.workletNode?.port.postMessage({ type: 'reset' });
    } catch { }
    try {
      rt.micSource?.disconnect();
    } catch { }
    try {
      rt.workletNode?.disconnect();
    } catch { }
    try {
      rt.silentGain?.disconnect();
    } catch { }
    rt.micSource = null;
    rt.workletNode = null;
    rt.silentGain = null;

    rt.worker?.postMessage({ type: 'vad-reset' });

    if (rt.audioContext && rt.audioContext.state !== 'closed') {
      void rt.audioContext.close().catch(() => { });
    }
    rt.audioContext = null;
    rt.workletLoaded = false;

    if (rt.mediaStream) {
      try {
        for (const track of rt.mediaStream.getTracks()) {
          track.stop();
        }
      } catch { }
      rt.mediaStream = null;
    }
  }

  public handleCheckSuitability(_signal: Signal): void {
    const AudioCtx =
      typeof window !== 'undefined'
        ? window.AudioContext || (window as any).webkitAudioContext
        : undefined;
    const hasAudioWorklet = Boolean(AudioCtx && typeof AudioWorkletNode !== 'undefined');
    const hasGetUserMedia = Boolean(
      typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia
    );
    const hasWorker = typeof Worker !== 'undefined';
    const supported = hasAudioWorklet && hasGetUserMedia && hasWorker;

    this.pulse(SignalType.SUITABILITY, {
      supported,
      hasAudioWorklet,
      hasGetUserMedia,
      hasWorker,
      recommendation: supported
        ? 'Silero VAD v5 ONNX WASM + AudioWorklet + WebRTC AEC3 disponible.'
        : 'Entorno sin soporte completo de AudioWorklet o getUserMedia.',
    });
  }

  public handlePrepare(_signal: Signal): void {
    void (async () => {
      const ready = await this.ensureWorker();
      if (ready) {
        this.pulse(SignalType.READY, {
          ready: true,
          sampleRate: VAD_TARGET_SAMPLE_RATE,
        });
      } else {
        this.pulse(SignalType.ERROR, {
          error: 'No se pudo inicializar la sesión local Silero VAD v5 ONNX',
          operation: 'silero-vad.prepare',
        });
      }
    })();
  }

  public handleStart(signal: Signal): void {
    const rt = getSileroVadRuntime(this);
    const payload = this.extractPayload<SileroVadStartPayload>(signal.value);
    if (payload?.ttsActive !== undefined) {
      rt.ttsActive = payload.ttsActive;
    }
    if (payload?.deviceId !== undefined) {
      rt.requestedDeviceId = payload.deviceId;
    }

    void (async () => {
      try {
        const workerReady = await this.ensureWorker();
        const stream = await this.ensureMicrophoneStream();
        const AudioCtx =
          typeof window !== 'undefined'
            ? window.AudioContext || (window as any).webkitAudioContext
            : undefined;

        if (!workerReady || !rt.worker || !stream || !AudioCtx) {
          this.releaseResources();
          this.pulse(SignalType.ERROR, {
            error: 'Pipeline acústico Silero VAD no disponible en este contexto',
            operation: 'silero-vad.start',
          });
        } else {
          if (!rt.audioContext || rt.audioContext.state === 'closed') {
            // Frecuencia nativa del hardware para evitar fallos en CoreAudio/WASAPI
            rt.audioContext = new AudioCtx();
            rt.workletLoaded = false;
          }

          if (rt.audioContext.state === 'suspended') {
            await rt.audioContext.resume();
          }

          if (!rt.workletLoaded) {
            const workletUrl = SileroVad.resolveAssetUrl(VAD_WORKLET_PATH);
            await rt.audioContext.audioWorklet.addModule(workletUrl);
            rt.workletLoaded = true;
          }

          if (!rt.isCapturing || !rt.micSource || !rt.workletNode) {
            const micSource = rt.audioContext.createMediaStreamSource(stream);
            const workletNode = new AudioWorkletNode(
              rt.audioContext,
              'nhiko-vad-capture-processor'
            );
            const silentGain = rt.audioContext.createGain();
            silentGain.gain.value = 0;

            const channel = new MessageChannel();
            workletNode.port.postMessage({ type: 'connect-worker' }, [channel.port1]);
            rt.worker.postMessage({ type: 'connect-worklet' }, [channel.port2]);
            rt.worker.postMessage({
              type: 'tts-state',
              isSpeaking: rt.ttsActive,
              timestamp: Date.now(),
            });

            micSource.connect(workletNode);
            workletNode.connect(silentGain);
            silentGain.connect(rt.audioContext.destination);

            rt.micSource = micSource;
            rt.workletNode = workletNode;
            rt.silentGain = silentGain;
            rt.isCapturing = true;
          }

          console.log(
            `[SileroVad] 🛡️ Captura acústica neuronal activa (${rt.audioContext.sampleRate}Hz → ${VAD_TARGET_SAMPLE_RATE}Hz)`
          );

          this.pulse(SignalType.STARTED, {
            started: true,
            hardwareSampleRate: rt.audioContext.sampleRate,
            targetSampleRate: VAD_TARGET_SAMPLE_RATE,
          });
        }
      } catch (err: any) {
        this.releaseResources();
        this.pulse(SignalType.ERROR, {
          error: err?.message ?? String(err),
          operation: 'silero-vad.start',
        });
      }
    })();
  }

  public handleStop(_signal: Signal): void {
    this.releaseResources();
    this.pulse(SignalType.STOPPED, {
      stopped: true,
      timestamp: Date.now(),
    });
  }

  public handleSetMode(signal: Signal): void {
    const rt = getSileroVadRuntime(this);
    const payload = this.extractPayload<SileroVadSetModePayload>(signal.value);
    const nextTtsActive = Boolean(payload?.ttsActive);
    rt.ttsActive = nextTtsActive;
    rt.worker?.postMessage({
      type: 'tts-state',
      isSpeaking: nextTtsActive,
      timestamp: Date.now(),
    });
    this.pulse(SignalType.MODE_CHANGED, {
      ttsActive: nextTtsActive,
      timestamp: Date.now(),
    });
  }
}

export default SileroVad;

