import { type Disposition } from '@christian-marino-alvarez/uca-core';
import { Runtime } from '../index.mts';
import type { Body } from '../types.mts';

/** No unsupported Chrome listeners are registered in this scope. */
export class ShardRuntime extends Runtime {
  static readonly __ID__ = 'shard-runtime';
  static readonly AIM = 'Exponer operaciones de runtime disponibles en content scripts';
  static override disposition: Disposition<Body> = {
    aim: { description: ShardRuntime.AIM, body: {} },
    reactTo: [], inputs: [], outputs: [],
  };
  constructor(id: string = ShardRuntime.__ID__) { super(id); }
}

export { SignalType, DataType } from '../types.mts';
