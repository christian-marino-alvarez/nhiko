import { SileroVad as BaseSileroVad } from '../index.mjs';

/**
 * Pages SileroVad Capability (`@nhiko/capability-silero-vad/pages`).
 */
export class PagesSileroVad extends BaseSileroVad {
  static override readonly __ID__: string = 'silero-vad';

  constructor(id: string = PagesSileroVad.__ID__) {
    super(id);
  }
}

export { PagesSileroVad as SileroVad };
export { SignalType, DataType } from '../constants.mjs';
export * from '../schema.mjs';
export * from '../types.mjs';
export default PagesSileroVad;

