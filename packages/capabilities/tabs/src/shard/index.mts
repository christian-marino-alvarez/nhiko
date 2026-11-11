import { type Disposition } from '@christian-marino-alvarez/uca-core';
import { Tabs } from '../index.mts';
import type { Body } from '../types.mts';

export class ShardTabs extends Tabs {
  static override readonly __ID__ = 'shard-tabs';
  static override readonly AIM = 'Exponer operaciones de tabs disponibles en content scripts';

  static override disposition: Disposition<Body> = {
    aim: { description: ShardTabs.AIM, body: {} },
    reactTo: [],
    inputs: [],
    outputs: [],
  };

  constructor(id: string = ShardTabs.__ID__) {
    super(id);
  }
}

export { SignalType, DataType } from '../types.mts';

