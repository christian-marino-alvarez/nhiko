import { SpeechRecognition as BaseSpeechRecognition } from '../speech-recognition.mjs';

/**
 * SpeechRecognition Capability para Pages (`@nhiko/capability-speech-recognition/pages`).
 * Ejecuta en ventanas y páginas visibles de la extensión.
 */
export class SpeechRecognition extends BaseSpeechRecognition {
  static override readonly __ID__: string = 'speech-recognition';
  static override readonly AIM: string =
    'Capturar voz mediante Web Speech API en páginas de la extensión, emitiendo chunks de texto crudo y ReadableStream de deltas estables con el algoritmo de Google';

  constructor(id: string = SpeechRecognition.__ID__) {
    super(id);
  }
}

export { SpeechRecognition as PagesSpeechRecognition };
export { SignalType, DataType } from '../constants.mjs';
export * from '../schema.mjs';
export * from '../types.mjs';
export default SpeechRecognition;
