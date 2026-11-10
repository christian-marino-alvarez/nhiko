import { type Cooky } from '@christian-marino-alvarez/uca-core';
import { DEFAULT_UCA_ID } from '../constants.mts';
import { OffscreenVoiceUca } from '../engine/offscreen.mts';
import { PagesWebSpeech } from '@nhiko/capability-web-speech';

export class PagesVoiceUca extends OffscreenVoiceUca {
  public static override readonly __ID__: string = DEFAULT_UCA_ID;

  public constructor(id: string = DEFAULT_UCA_ID) {
    super(id);
  }

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(PagesWebSpeech),
    ];
  }
}

export { PagesVoiceUca as VoiceUca };
export default PagesVoiceUca;

