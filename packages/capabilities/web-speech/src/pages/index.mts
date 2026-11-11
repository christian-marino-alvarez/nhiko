import { DEFAULT_CAPABILITY_ID, SignalType } from '../constants.mts';
import { OffscreenWebSpeech } from '../engine/offscreen.mts';

export class PagesWebSpeech extends OffscreenWebSpeech {
  public static override readonly __ID__: string = DEFAULT_CAPABILITY_ID;

  public constructor(id: string = DEFAULT_CAPABILITY_ID) {
    super(id);
  }
}

export { PagesWebSpeech as WebSpeech };
export { SignalType };
export * from '../types.mts';
export * from '../schema.mts';
export default PagesWebSpeech;
