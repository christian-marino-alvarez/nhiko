import { Capability, type Disposition } from '@christian-marino-alvarez/uca-core';
import type { Body } from './types.mts';

/** Common base: scope-specific subclasses declare only supported operations. */
export class Runtime extends Capability<Body> {
  static readonly __ID__: string = 'runtime';
  static readonly AIM: string =
    'Exponer eventos y operaciones del runtime de la extensión';

  static override disposition: Disposition<Body> = {
    aim: { description: Runtime.AIM, body: {} },
    reactTo: [], inputs: [], outputs: [],
  };

  constructor(id: string = Runtime.__ID__) {
    super(id);
  }

  public static getURL(path: string): string {
    const resolved =
      typeof chrome !== 'undefined' && chrome.runtime?.getURL
        ? chrome.runtime.getURL(path)
        : path;
    return resolved;
  }
}

export { SignalType, DataType } from './types.mjs';
export * from './schema.mjs';
export * from './constants.mts';