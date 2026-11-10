import { SileroVad as BaseSileroVad } from '../index.mjs';
import { __OFFSCREEN_REASONS__ } from '../constants.mjs';

/**
 * Offscreen SileroVad Capability (`@nhiko/capability-silero-vad/engine/offscreen`).
 */
export class OffscreenSileroVad extends BaseSileroVad {
  static override readonly __ID__: string = 'offscreen-silero-vad';
  static override readonly AIM: string =
    'Detectar actividad de voz humana y barge-in acústico en tiempo real en Offscreen mediante Silero VAD v5 ONNX WASM local sobre getUserMedia con WebRTC AEC3';
  public static readonly __OFFSCREEN_REASONS__ = __OFFSCREEN_REASONS__;

  constructor(id: string = OffscreenSileroVad.__ID__) {
    super(id);
  }
}

export { SignalType, DataType } from '../constants.mjs';
export * from '../schema.mjs';
export * from '../types.mjs';
export default OffscreenSileroVad;

