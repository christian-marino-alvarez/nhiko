import { type Cooky } from '@christian-marino-alvarez/uca-core';
import { Communication } from '@nhiko/capability-communication/pages';
import { PagesDom } from '@nhiko/capability-dom/pages';
import { BasePageInteractionUca } from '../base.mts';

export class PagesPageInteractionUca extends BasePageInteractionUca {
  public static override readonly __ID__: string = 'pages-page-interaction';

  public constructor(id: string = PagesPageInteractionUca.__ID__) {
    super(id);
  }

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(Communication, { source: `${this.id}:${Communication.__ID__}` }),
      this.addToCatalog(PagesDom, { source: `${this.id}:${PagesDom.__ID__}` }),
    ];
  }
}

export { PagesPageInteractionUca as PageInteractionUca };
export default PagesPageInteractionUca;
