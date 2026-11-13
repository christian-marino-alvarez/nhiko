import { type Disposition } from '@christian-marino-alvarez/uca-core';
import { Tabs } from '../base.mts';
import type { TabsBody } from '../types.mts';

export class OffscreenTabs extends Tabs {
  static override readonly __ID__ = 'offscreen-tabs';
  static override readonly AIM = 'Exponer operaciones de tabs en el entorno offscreen';

  static override disposition: Disposition<TabsBody> = {
    aim: { description: OffscreenTabs.AIM, body: {} },
    reactTo: [],
    inputs: [],
    outputs: [],
  };

  constructor(id: string = OffscreenTabs.__ID__) {
    super(id);
  }
}

export { SignalType, DataType } from '../types.mts';
