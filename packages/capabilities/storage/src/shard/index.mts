import { BaseStorage } from '../base.mts';

export class ShardStorage extends BaseStorage {
  public constructor() {
    super('shard-storage');
  }
}

export { ShardStorage as Storage };

