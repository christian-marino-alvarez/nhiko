import { SpeechRecognition as BaseSpeechRecognition } from '../speech-recognition.mjs';
import { __OFFSCREEN_REASONS__ } from '../constants.mjs';

/**
 * Offscreen SpeechRecognition Capability (`@nhiko/capability-speech-recognition/engine/offscreen`).
 * Ejecuta en el documento Offscreen con capacidades de audio y SpeechRecognition.
 */
export class OffscreenSpeechRecognition extends BaseSpeechRecognition {
  static override readonly __ID__: string = 'offscreen-speech-recognition';
  static override readonly AIM: string =
    'Capturar voz mediante Web Speech API en documento Offscreen, emitiendo chunks de texto crudo y ReadableStream de deltas estables con el algoritmo de Google';
  public static readonly __OFFSCREEN_REASONS__ = __OFFSCREEN_REASONS__;

  constructor(id: string = OffscreenSpeechRecognition.__ID__) {
    super(id);
  }
}

export { SignalType, DataType } from '../constants.mjs';
export * from '../schema.mjs';
export * from '../types.mjs';
export default OffscreenSpeechRecognition;
