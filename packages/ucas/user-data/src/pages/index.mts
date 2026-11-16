import { type Cooky } from '@christian-marino-alvarez/uca-core';
import { Communication } from '@nhiko/capability-communication/pages';
import { PageStorage } from '@nhiko/capability-storage/pages';
import { BaseUserDataUca } from '../base.mts';

export class PagesUserDataUca extends BaseUserDataUca {
  public static override readonly __ID__: string = 'pages-user-data';

  public constructor(id: string = PagesUserDataUca.__ID__) {
    super(id);
  }

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(Communication, { source: `${this.id}:${Communication.__ID__}` }),
      this.addToCatalog(PageStorage),
    ];
  }
}

export { PagesUserDataUca as UserDataUca };
export default PagesUserDataUca;
