import { BaseFirebaseAi } from '../base.mts';
import { FIREBASE_AI_CAPABILITY_ID } from '../constants.mts';

/**
 * Engine (Service Worker) scope implementation of the Firebase AI Logic Capability.
 * Note: Cloud-only inference (`only_in_cloud`) operates in Service Workers; hybrid Chrome
 * on-device inference requires `OffscreenFirebaseAi` where `window.LanguageModel` exists.
 */
export class EngineFirebaseAi extends BaseFirebaseAi {
  public static readonly __ID__: string = FIREBASE_AI_CAPABILITY_ID;
  public static override disposition = BaseFirebaseAi.disposition;

  public constructor(id: string = FIREBASE_AI_CAPABILITY_ID) {
    super(id);
  }
}

export * from '../constants.mts';
export * from '../schema.mts';
export * from '../types.mts';
