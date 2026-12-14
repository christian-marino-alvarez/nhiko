import { StreamTransformer as BaseStreamTransformer } from './index.mjs';

/**
 * Offscreen StreamTransformer Capability (`@nhiko/capability-stream-transformer`).
 * Ejecuta en el contexto DOM del documento Offscreen.
 */
export class OffscreenStreamTransformer extends BaseStreamTransformer {
  static override readonly __ID__: string = 'offscreen-stream-transformer';
  static override readonly AIM: string = 'Transformar streams de texto o JSON en objetos validados en el documento Offscreen';

  constructor(id: string = OffscreenStreamTransformer.__ID__) {
    super(id);
  }
}

export { createObservedTextStream } from '../schema-json-stream.mjs';
export { SignalType, DataType } from '../constants.mjs';
export default OffscreenStreamTransformer;
