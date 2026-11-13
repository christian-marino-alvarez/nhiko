import { BaseStorage } from '../base.mts';

export class EngineStorage extends BaseStorage {
  public constructor() {
    super('engine-storage');
  }
}

export { EngineStorage as Storage };

