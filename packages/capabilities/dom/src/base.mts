import { Capability, type Disposition } from '@christian-marino-alvarez/uca-core';
import type { DomBody } from './types.mts';
import { DEFAULT_DOM_BODY } from './constants.mts';

/**
 * Base DOM Capability (`@nhiko/capability-dom`).
 * Proporciona la capacidad de interactuar directamente con los elementos y contenido del DOM
 * de la página web activa (clic, rellenar inputs, seleccionar opciones, filtrar e inspeccionar).
 */
export class Dom extends Capability<DomBody> {
  static readonly __ID__: string = 'dom';
  static readonly AIM: string =
    'Interactuar directamente con los elementos, formularios y contenido del DOM en la página activa';

  static override disposition: Disposition<DomBody> = {
    aim: { description: Dom.AIM, body: DEFAULT_DOM_BODY },
    reactTo: [],
    inputs: [],
    outputs: [],
  };

  constructor(id: string = Dom.__ID__) {
    super(id);
  }
}

export { SignalType, DataType } from './types.mts';
export * from './schema.mts';
export * from './constants.mts';
export type * from './types.mts';

