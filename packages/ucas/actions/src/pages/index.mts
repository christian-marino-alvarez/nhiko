import { type Cooky } from '@christian-marino-alvarez/uca-core';
import { Communication } from '@nhiko/capability-communication/pages';
import { BaseActionsUca } from '../base.mts';

export class PagesActionsUca extends BaseActionsUca {
  public static override readonly __ID__: string = 'pages-actions';

  public constructor(id: string = PagesActionsUca.__ID__) {
    super(id);
  }

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(Communication, { source: `${this.id}:${Communication.__ID__}` }),
    ];
  }
}

export { PagesActionsUca as ActionsUca };
export default PagesActionsUca;
