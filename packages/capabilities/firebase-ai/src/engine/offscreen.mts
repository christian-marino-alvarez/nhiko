import { BaseFirebaseAi } from '../base.mts';
import { OFFSCREEN_FIREBASE_AI_CAPABILITY_ID } from '../constants.mts';

/**
 * Offscreen Document scope implementation of the Firebase AI Logic Capability.
 * Runs in the DOM-enabled Offscreen context with access to `window.LanguageModel` (for
 * hybrid on-device fallback), `IndexedDB` persistence (`firebase/auth/web-extension`),
 * MV3-safe `CustomProvider` / debug App Check, and Web ReadableStream output.
 */
export class OffscreenFirebaseAi extends BaseFirebaseAi {
  public static readonly __ID__: string = OFFSCREEN_FIREBASE_AI_CAPABILITY_ID;
  public static override disposition = BaseFirebaseAi.disposition;

  public constructor(id: string = OFFSCREEN_FIREBASE_AI_CAPABILITY_ID) {
    super(id);
  }
}

export * from '../constants.mts';
export * from '../schema.mts';
export * from '../types.mts';
