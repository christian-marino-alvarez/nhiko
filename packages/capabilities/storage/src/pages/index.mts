import { BaseStorage } from '../base.mts';

export class PageStorage extends BaseStorage {
  public constructor(id: string = 'page-storage') {
    super(id);
  }
}

export { PageStorage as Storage };

