import type { Cooky } from '@christian-marino-alvarez/uca-core';
import { OffscreenSileroVad } from '@nhiko/capability-silero-vad/engine/offscreen';
import { OffscreenSpeechRecognition } from '@nhiko/capability-speech-recognition/engine/offscreen';
import { HearingUca as BaseHearingUca } from '../index.mjs';

/**
 * Offscreen Hearing UCA (`@nhiko/uca-hearing/engine/offscreen`).
 * Orquesta `OffscreenSileroVad` y `OffscreenSpeechRecognition` en el documento Offscreen.
 */
export class OffscreenHearingUca extends BaseHearingUca {
  static override readonly __ID__ = 'offscreen-hearing';

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(OffscreenSileroVad, {
        source: `${this.id}:${OffscreenSileroVad.__ID__}`,
      }),
      this.addToCatalog(OffscreenSpeechRecognition, {
        source: `${this.id}:${OffscreenSpeechRecognition.__ID__}`,
      }),
    ];
  }

  constructor(id: string = OffscreenHearingUca.__ID__) {
    super(id);
  }
}

export { SignalType, DataType } from '../constants.mjs';
export * from '../schema.mjs';
export * from '../types.mjs';
export default OffscreenHearingUca;

