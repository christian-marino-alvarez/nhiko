import { Uca, type Cooky, type Disposition } from '@christian-marino-alvarez/uca-core';
import { AIM, DEFAULT_TURN_COORDINATOR_BODY, __ID__ } from '../constants.mjs';
import type { TurnCoordinatorBody } from '../types.mjs';

/**
 * Base Turn Coordinator UCA (`@nhiko/uca-turn-coordinator/engine`).
 */
export class TurnCoordinatorUca extends Uca<TurnCoordinatorBody> {
  static readonly __ID__: string = __ID__;
  static readonly AIM: string = AIM;

  protected override catalog(): Cooky {
    return [];
  }

  static override disposition: Disposition<TurnCoordinatorBody> = {
    aim: {
      description: TurnCoordinatorUca.AIM,
      body: {
        ...DEFAULT_TURN_COORDINATOR_BODY,
      },
    },
    reactTo: [],
    inputs: [],
    outputs: [],
  };

  public constructor(id: string = TurnCoordinatorUca.__ID__) {
    super(id);
  }
}

export default TurnCoordinatorUca;
