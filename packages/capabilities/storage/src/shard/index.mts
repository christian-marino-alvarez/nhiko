import { BaseStorage } from '../base.mts';

export class ShardStorage extends BaseStorage {
  public constructor(id: string = 'shard-storage') {
    super(id);
  }
}

export { ShardStorage as Storage };

