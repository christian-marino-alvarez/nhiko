import type { Cooky } from '@christian-marino-alvarez/uca-core';
import { OffscreenStorage } from '@nhiko/capability-storage/engine/offscreen';
import { OFFSCREEN_ID } from '../constants.mjs';
import { NavigationSessionUca } from './index.mjs';

export class OffscreenNavigationSessionUca extends NavigationSessionUca {
  static override readonly __ID__: string = OFFSCREEN_ID;

  protected override catalog(): Cooky {
    return [this.addToCatalog(OffscreenStorage)];
  }

  public constructor(id: string = OffscreenNavigationSessionUca.__ID__) {
    super(id);
  }
}

export default OffscreenNavigationSessionUca;
