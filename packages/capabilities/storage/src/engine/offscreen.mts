import { BaseStorage } from '../base.mts';

export class OffscreenStorage extends BaseStorage {
  public constructor() {
    super('offscreen-storage');
  }
}

export { OffscreenStorage as Storage };

