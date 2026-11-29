import { BaseStorage } from '../base.mts';

export class EngineStorage extends BaseStorage {
  public constructor(id: string = 'engine-storage') {
    super(id);
  }
}

export { EngineStorage as Storage };

