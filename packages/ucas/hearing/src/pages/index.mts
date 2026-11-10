import type { Cooky } from '@christian-marino-alvarez/uca-core';
import { PagesSileroVad } from '@nhiko/capability-silero-vad/pages';
import { PagesSpeechRecognition } from '@nhiko/capability-speech-recognition/pages';
import { HearingUca as BaseHearingUca } from '../index.mjs';

/**
 * Pages Hearing UCA (`@nhiko/uca-hearing/pages`).
 * Orquesta `PagesSileroVad` y `PagesSpeechRecognition` en páginas visibles.
 */
export class PagesHearingUca extends BaseHearingUca {
  static override readonly __ID__ = 'hearing';

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(PagesSileroVad, {
        source: `${this.id}:${PagesSileroVad.__ID__}`,
      }),
      this.addToCatalog(PagesSpeechRecognition, {
        source: `${this.id}:${PagesSpeechRecognition.__ID__}`,
      }),
    ];
  }

  constructor(id: string = PagesHearingUca.__ID__) {
    super(id);
  }
}

export { PagesHearingUca as HearingUca };
export { SignalType, DataType } from '../constants.mjs';
export * from '../schema.mjs';
export * from '../types.mjs';
export default PagesHearingUca;

