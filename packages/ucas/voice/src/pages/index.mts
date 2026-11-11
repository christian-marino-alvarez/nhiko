import { type Cooky } from '@christian-marino-alvarez/uca-core';
import { DEFAULT_UCA_ID, PAGES_VOICE_DRIVER } from '../constants.mts';
import { OffscreenVoiceUca } from '../engine/offscreen.mts';
import { PagesWebSpeech } from '@nhiko/capability-web-speech/pages';

export class PagesVoiceUca extends OffscreenVoiceUca {
  public static override readonly __ID__: string = DEFAULT_UCA_ID;

  /** En páginas solo existe Web Speech: Piper requiere el documento Offscreen (AUDIO_PLAYBACK). */
  public static override disposition = {
    ...OffscreenVoiceUca.disposition,
    aim: {
      ...OffscreenVoiceUca.disposition.aim,
      body: { ...OffscreenVoiceUca.disposition.aim.body, driver: PAGES_VOICE_DRIVER },
    },
  };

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

