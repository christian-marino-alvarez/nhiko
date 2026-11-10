/**
 * AudioWorkletProcessor de captura acústica para Silero VAD v5.
 * Remuestrea con filtrado antialiasing (boxcar averaging) desde la frecuencia nativa
 * del hardware (p. ej. 48 kHz / 44.1 kHz) a 16 kHz, empaqueta ventanas exactas de
 * 512 muestras (32 ms) y las transfiere zero-copy por MessagePort directo al Worker ONNX WASM.
 */

declare abstract class AudioWorkletProcessor {
  readonly port: MessagePort;
  constructor(options?: AudioWorkletNodeOptions);
  abstract process(
    inputs: Float32Array[][],
    outputs: Float32Array[][],
    parameters: Record<string, Float32Array>
  ): boolean;
}

declare function registerProcessor(
  name: string,
  processorCtor: new (options?: AudioWorkletNodeOptions) => AudioWorkletProcessor
): void;

declare const sampleRate: number;

const TARGET_SAMPLE_RATE = 16000;
const FRAME_SAMPLES = 512;

class NhikoVadCaptureProcessor extends AudioWorkletProcessor {
  private workerPort: MessagePort | null = null;
  private readonly frameBuffer = new Float32Array(FRAME_SAMPLES);
  private frameWriteIndex = 0;
  private resamplePhase = 0;
  private accumSum = 0;
  private accumCount = 0;

  constructor() {
    super();
    this.port.onmessage = (event: MessageEvent) => {
      const data = event.data;
      if (data?.type === 'connect-worker' && event.ports?.[0]) {
        this.workerPort = event.ports[0];
      } else if (data?.type === 'reset') {
        this.frameWriteIndex = 0;
        this.resamplePhase = 0;
        this.accumSum = 0;
        this.accumCount = 0;
      }
    };
  }

  process(inputs: Float32Array[][]): boolean {
    const channel = inputs[0]?.[0];
    if (!channel || channel.length === 0) {
      return true;
    }

    const inputRate = typeof sampleRate === 'number' && sampleRate > 0 ? sampleRate : 48000;

    if (inputRate === TARGET_SAMPLE_RATE) {
      for (let i = 0; i < channel.length; i++) {
        this.pushSample16k(channel[i]);
      }
      return true;
    }

    const ratio = inputRate / TARGET_SAMPLE_RATE;
    for (let i = 0; i < channel.length; i++) {
      this.accumSum += channel[i];
      this.accumCount += 1;
      this.resamplePhase += 1;

      if (this.resamplePhase >= ratio) {
        const averaged = this.accumCount > 0 ? this.accumSum / this.accumCount : channel[i];
        this.pushSample16k(averaged);
        this.resamplePhase -= ratio;
        this.accumSum = 0;
        this.accumCount = 0;
      }
    }

    return true;
  }

  private pushSample16k(sample: number): void {
    this.frameBuffer[this.frameWriteIndex++] = sample;
    if (this.frameWriteIndex >= FRAME_SAMPLES) {
      let sumSq = 0;
      const outFrame = new Float32Array(FRAME_SAMPLES);
      for (let i = 0; i < FRAME_SAMPLES; i++) {
        const v = this.frameBuffer[i];
        outFrame[i] = v;
        sumSq += v * v;
      }
      const rms = Math.sqrt(sumSq / FRAME_SAMPLES);
      this.frameWriteIndex = 0;

      const target = this.workerPort ?? this.port;
      target.postMessage(
        {
          type: 'pcm-frame',
          frame: outFrame,
          rms,
        },
        [outFrame.buffer]
      );
    }
  }
}

registerProcessor('nhiko-vad-capture-processor', NhikoVadCaptureProcessor);

export {};

