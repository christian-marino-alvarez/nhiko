import { type Disposition } from '@christian-marino-alvarez/uca-core';
import { NavigationUca } from '../index.mjs';
import type { NavigationBody } from '../types.mjs';
import { DEFAULT_SEARCH_ENGINE_URL } from '../constants.mjs';

export class OffscreenNavigationUca extends NavigationUca {
  static override readonly __ID__ = 'offscreen-navigation';
  static override readonly AIM =
    'Gestionar sesión de navegación web desde Offscreen';

  static override disposition: Disposition<NavigationBody> = {
    aim: {
      description: OffscreenNavigationUca.AIM,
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

  constructor(id: string = OffscreenNavigationUca.__ID__) {
    super(id);
  }
}

export { SignalType, DataType } from '../types.mjs';

