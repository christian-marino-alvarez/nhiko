import { type Disposition } from '@christian-marino-alvarez/uca-core';
import { Tabs } from '../index.mts';
import type { Body } from '../types.mts';

export class OffscreenTabs extends Tabs {
  static override readonly __ID__ = 'offscreen-tabs';
  static override readonly AIM = 'Exponer operaciones de tabs en el entorno offscreen';

  static override disposition: Disposition<Body> = {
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

