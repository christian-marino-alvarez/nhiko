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

  private worker: Worker | null = null;
  private workerReadyPromise: Promise<boolean> | null = null;
  private resolveWorkerReady: ((ready: boolean) => void) | null = null;
  private mediaStream: MediaStream | null = null;
  private requestedDeviceId: string | undefined = undefined;
  private audioContext: AudioContext | null = null;
  private workletLoaded: boolean = false;
  private micSource: MediaStreamAudioSourceNode | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private silentGain: GainNode | null = null;
  private isCapturing: boolean = false;
  private ttsActive: boolean = false;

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
    if (this.worker && this.workerReadyPromise) {
      return this.workerReadyPromise;
    }

    if (typeof Worker === 'undefined' || typeof window === 'undefined') {
      return Promise.resolve(false);
    }

    this.workerReadyPromise = new Promise<boolean>((resolve) => {
      this.resolveWorkerReady = resolve;
      try {
        const workerUrl = SileroVad.resolveAssetUrl(VAD_WORKER_PATH);
        const instance = new Worker(workerUrl, { type: 'module' });

        instance.onmessage = (event: MessageEvent) => {
          const data = event.data;
          if (data && typeof data.type === 'string') {
            if (data.type === 'vad-ready') {
              this.resolveWorkerReady?.(true);
              this.resolveWorkerReady = null;
            } else if (data.type === 'vad-barge-in' && this.isCapturing) {
              this.pulse(SignalType.BARGE_IN, {
                probability: Number(data.probability ?? 0),
                rms: Number(data.rms ?? 0),
                timestamp: Number(data.timestamp ?? Date.now()),
              });
            } else if (data.type === 'vad-speech-start' && this.isCapturing) {
              this.pulse(SignalType.SPEECH_START, {
                probability: Number(data.probability ?? 0),
                rms: Number(data.rms ?? 0),
                timestamp: Number(data.timestamp ?? Date.now()),
              });
            } else if (data.type === 'vad-speech-end' && this.isCapturing) {
              this.pulse(SignalType.SPEECH_END, {
                timestamp: Number(data.timestamp ?? Date.now()),
              });
            }
          }
        };

        instance.onerror = (err) => {
          console.warn('[SileroVad] ⚠️ Error en Worker ONNX:', err);
          this.resolveWorkerReady?.(false);
          this.resolveWorkerReady = null;
        };

        this.worker = instance;
      } catch (err) {
        console.warn('[SileroVad] ⚠️ No se pudo instanciar SileroVadWorker:', err);
        this.resolveWorkerReady = null;
        resolve(false);
      }
    });

    return this.workerReadyPromise;
  }

  private async ensureMicrophoneStream(): Promise<MediaStream | null> {
    let result: MediaStream | null = null;
    if (this.mediaStream && this.mediaStream.active) {
      const liveTracks = this.mediaStream
        .getAudioTracks()
        .filter((track) => track.readyState === 'live');
      if (liveTracks.length > 0) {
        result = this.mediaStream;
      }
    }

    if (!result && typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
      try {
        const audioConstraints: MediaTrackConstraints = {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          ...(this.requestedDeviceId && this.requestedDeviceId !== 'default'
            ? { deviceId: { exact: this.requestedDeviceId } }
            : {}),
        };
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: audioConstraints,
        });
        this.mediaStream = stream;
        result = stream;
      } catch (err) {
        console.warn('[SileroVad] ⚠️ Error solicitando getUserMedia:', err);
      }
    }

    return result;
  }

  private releaseResources(): void {
    this.isCapturing = false;
    try {
      this.workletNode?.port.postMessage({ type: 'reset' });
    } catch {}
    try {
      this.micSource?.disconnect();
    } catch {}
    try {
      this.workletNode?.disconnect();
    } catch {}
    try {
      this.silentGain?.disconnect();
    } catch {}
    this.micSource = null;
    this.workletNode = null;
    this.silentGain = null;

    this.worker?.postMessage({ type: 'vad-reset' });

    if (this.audioContext && this.audioContext.state !== 'closed') {
      void this.audioContext.close().catch(() => {});
    }
    this.audioContext = null;
    this.workletLoaded = false;

    if (this.mediaStream) {
      try {
        for (const track of this.mediaStream.getTracks()) {
          track.stop();
        }
      } catch {}
      this.mediaStream = null;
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
    const payload = this.extractPayload<SileroVadStartPayload>(signal.value);
    if (payload?.ttsActive !== undefined) {
      this.ttsActive = payload.ttsActive;
    }
    if (payload?.deviceId !== undefined) {
      this.requestedDeviceId = payload.deviceId;
    }

    void (async () => {
      try {
        const workerReady = await this.ensureWorker();
        const stream = await this.ensureMicrophoneStream();
        const AudioCtx =
          typeof window !== 'undefined'
            ? window.AudioContext || (window as any).webkitAudioContext
            : undefined;

        if (!workerReady || !this.worker || !stream || !AudioCtx) {
          this.releaseResources();
          this.pulse(SignalType.ERROR, {
            error: 'Pipeline acústico Silero VAD no disponible en este contexto',
            operation: 'silero-vad.start',
          });
        } else {
          if (!this.audioContext || this.audioContext.state === 'closed') {
            // Frecuencia nativa del hardware para evitar fallos en CoreAudio/WASAPI
            this.audioContext = new AudioCtx();
            this.workletLoaded = false;
          }

          if (this.audioContext.state === 'suspended') {
            await this.audioContext.resume();
          }

          if (!this.workletLoaded) {
            const workletUrl = SileroVad.resolveAssetUrl(VAD_WORKLET_PATH);
            await this.audioContext.audioWorklet.addModule(workletUrl);
            this.workletLoaded = true;
          }

          if (!this.isCapturing || !this.micSource || !this.workletNode) {
            const micSource = this.audioContext.createMediaStreamSource(stream);
            const workletNode = new AudioWorkletNode(
              this.audioContext,
              'nhiko-vad-capture-processor'
            );
            const silentGain = this.audioContext.createGain();
            silentGain.gain.value = 0;

            const channel = new MessageChannel();
            workletNode.port.postMessage({ type: 'connect-worker' }, [channel.port1]);
            this.worker.postMessage({ type: 'connect-worklet' }, [channel.port2]);
            this.worker.postMessage({
              type: 'tts-state',
              isSpeaking: this.ttsActive,
              timestamp: Date.now(),
            });

            micSource.connect(workletNode);
            workletNode.connect(silentGain);
            silentGain.connect(this.audioContext.destination);

            this.micSource = micSource;
            this.workletNode = workletNode;
            this.silentGain = silentGain;
            this.isCapturing = true;
          }

          console.log(
            `[SileroVad] 🛡️ Captura acústica neuronal activa (${this.audioContext.sampleRate}Hz → ${VAD_TARGET_SAMPLE_RATE}Hz)`
          );

          this.pulse(SignalType.STARTED, {
            started: true,
            hardwareSampleRate: this.audioContext.sampleRate,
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
    const payload = this.extractPayload<SileroVadSetModePayload>(signal.value);
    const nextTtsActive = Boolean(payload?.ttsActive);
    this.ttsActive = nextTtsActive;
    this.worker?.postMessage({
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

