import { type Cooky } from '@christian-marino-alvarez/uca-core';
import { Communication } from '@nhiko/capability-communication/engine/offscreen';
import { OffscreenDom } from '@nhiko/capability-dom/engine/offscreen';
import { BasePageInteractionUca } from '../base.mts';

export class OffscreenPageInteractionUca extends BasePageInteractionUca {
  public static override readonly __ID__: string = 'offscreen-page-interaction';

  public constructor(id: string = OffscreenPageInteractionUca.__ID__) {
    super(id);
  }

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(Communication, { source: `${this.id}:${Communication.__ID__}` }),
      this.addToCatalog(OffscreenDom, { source: `${this.id}:${OffscreenDom.__ID__}` }),
    ];
  }
}

export { OffscreenPageInteractionUca as PageInteractionUca };
export default OffscreenPageInteractionUca;
