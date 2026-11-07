import { type Disposition } from '@christian-marino-alvarez/uca-core';
import { Runtime } from '../index.mts';
import type { Body } from '../types.mts';

/** No unsupported Chrome listeners are registered in this scope. */
export class PagesRuntime extends Runtime {
  static readonly __ID__ = 'pages-runtime';
  static readonly AIM = 'Exponer operaciones de runtime disponibles en páginas';
  static override disposition: Disposition<Body> = {
    aim: { description: PagesRuntime.AIM, body: {} },
    reactTo: [], inputs: [], outputs: [],
  };
  constructor(id: string = PagesRuntime.__ID__) { super(id); }
}

export { SignalType, DataType } from '../types.mts';
