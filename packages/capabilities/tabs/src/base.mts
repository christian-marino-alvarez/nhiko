import { Capability, type Disposition } from '@christian-marino-alvarez/uca-core';
import type { TabsBody } from './types.mts';
import { __ID__, AIM } from './constants.mts';

/**
 * Base abstracta para la capability Tabs (`@nhiko/capability-tabs`).
 * Facade de la API `chrome.tabs` para gestión y observación de pestañas en extensiones.
 */
export class Tabs extends Capability<TabsBody> {
  static readonly __ID__: string = __ID__;
  static readonly AIM: string = AIM;

  static override disposition: Disposition<TabsBody> = {
    aim: { description: AIM, body: {} },
    reactTo: [],
    inputs: [],
    outputs: [],
  };

  constructor(id: string = Tabs.__ID__) {
    super(id);
  }
}

export { SignalType, DataType } from './types.mts';
export * from './schema.mts';
export * from './constants.mts';
