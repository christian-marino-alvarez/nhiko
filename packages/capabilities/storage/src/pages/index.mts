import { BaseStorage } from '../base.mts';

export class PageStorage extends BaseStorage {
  public constructor() {
    super('page-storage');
  }
}

export { PageStorage as Storage };

