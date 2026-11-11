import { Capability, type Disposition } from '@christian-marino-alvarez/uca-core';
import type { Body } from './types.mts';

/** Common base: scope-specific subclasses declare only supported operations. */
export class Tabs extends Capability<Body> {
  static readonly __ID__: string = 'tabs';
  static readonly AIM: string =
    'Gestionar las pestañas, navegación web y extracción del DOM del navegador';

  static override disposition: Disposition<Body> = {
    aim: { description: Tabs.AIM, body: {} },
    reactTo: [],
    inputs: [],
    outputs: [],
  };

  constructor(id: string = Tabs.__ID__) {
    super(id);
  }
}

export { SignalType, DataType } from './types.mjs';
export * from './schema.mjs';
export * from './constants.mts';

