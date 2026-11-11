import { Uca, type Disposition } from '@christian-marino-alvarez/uca-core';
import type { NavigationBody } from './types.mts';
import { DEFAULT_SEARCH_ENGINE_URL, getNavigationTools } from './constants.mts';
import type { NavigationToolDefinition } from './schema.mts';

export class NavigationUca extends Uca<NavigationBody> {
  static readonly __ID__: string = 'navigation';
  static readonly AIM: string =
    'Gestionar la sesión de navegación web, control de pestañas y análisis con LLM dedicado';

  /**
   * Catálogo de herramientas de las que NavigationUca es owner absoluto.
   * Permite a AssistantUca o cualquier consumidor recuperar las definiciones canónicas.
   */
  static getTools(lang?: string): readonly NavigationToolDefinition[] {
    return getNavigationTools(lang);
  }

  getTools(lang?: string): readonly NavigationToolDefinition[] {
    return getNavigationTools(lang);
  }

  static override disposition: Disposition<NavigationBody> = {
    aim: {
      description: NavigationUca.AIM,
      body: {
        currentUrl: '',
        title: '',
        status: 'idle',
        history: [],
        historyIndex: -1,
        searchEngine: DEFAULT_SEARCH_ENGINE_URL,
      },
    },
    reactTo: [],
    inputs: [],
    outputs: [],
  };

  constructor(id: string = NavigationUca.__ID__) {
    super(id);
  }
}

export { SignalType, DataType } from './types.mjs';
export * from './schema.mjs';
export * from './constants.mts';

