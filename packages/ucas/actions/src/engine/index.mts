import { type Cooky } from '@christian-marino-alvarez/uca-core';
import { Communication } from '@nhiko/capability-communication/engine';
import { BaseActionsUca } from '../base.mts';

export class EngineActionsUca extends BaseActionsUca {
  public static override readonly __ID__: string = 'engine-actions';

  public constructor(id: string = EngineActionsUca.__ID__) {
    super(id);
  }

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(Communication, { source: `${this.id}:${Communication.__ID__}` }),
    ];
  }
}

export { EngineActionsUca as ActionsUca };
export default EngineActionsUca;
