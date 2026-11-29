import { BaseStorage } from '../base.mts';

export class OffscreenStorage extends BaseStorage {
  public constructor(id: string = 'offscreen-storage') {
    super(id);
  }
}

export { OffscreenStorage as Storage };

