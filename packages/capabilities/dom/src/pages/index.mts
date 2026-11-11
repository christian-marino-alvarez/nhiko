import { Dom } from '../index.mts';
import type { Disposition } from '@christian-marino-alvarez/uca-core';
import type { DomBody } from '../types.mts';
import { DEFAULT_DOM_BODY } from '../constants.mts';

/**
 * Pages DOM Capability (`@nhiko/capability-dom/pages`).
 * Proxy ligero para páginas de la extensión si se requiere consultar o interactuar.
 */
export class PagesDom extends Dom {
  static override readonly AIM = 'Proxy de interacción con el DOM para páginas de la extensión';

  static override disposition: Disposition<DomBody> = {
    aim: {
      description: PagesDom.AIM,
      body: DEFAULT_DOM_BODY,
    },
    reactTo: [],
    inputs: [],
    outputs: [],
  };

  constructor(id: string = Dom.__ID__) {
    super(id);
  }
}

export default PagesDom;

