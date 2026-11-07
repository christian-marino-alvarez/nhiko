import { type Disposition } from '@christian-marino-alvarez/uca-core';
import { Runtime } from '../index.mts';
import type { Body } from '../types.mts';

/** No unsupported Chrome listeners are registered in this scope. */
export class OffscreenRuntime extends Runtime {
  static readonly __ID__ = 'offscreen-runtime';
  static readonly AIM = 'Exponer operaciones de runtime disponibles en offscreen';
  static override disposition: Disposition<Body> = {
    aim: { description: OffscreenRuntime.AIM, body: {} },
    reactTo: [], inputs: [], outputs: [],
  };
  constructor(id: string = OffscreenRuntime.__ID__) { super(id); }
}

export { SignalType, DataType } from '../types.mts';

