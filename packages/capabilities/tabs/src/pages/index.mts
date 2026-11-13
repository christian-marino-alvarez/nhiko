import { type Disposition } from '@christian-marino-alvarez/uca-core';
import { Tabs } from '../base.mts';
import type { TabsBody } from '../types.mts';

export class PagesTabs extends Tabs {
  static override readonly __ID__ = 'pages-tabs';
  static override readonly AIM = 'Exponer operaciones de tabs disponibles en páginas de extensión';

  static override disposition: Disposition<TabsBody> = {
    aim: { description: PagesTabs.AIM, body: {} },
    reactTo: [],
    inputs: [],
    outputs: [],
  };

  constructor(id: string = PagesTabs.__ID__) {
    super(id);
  }
}

export { SignalType, DataType } from '../types.mts';
