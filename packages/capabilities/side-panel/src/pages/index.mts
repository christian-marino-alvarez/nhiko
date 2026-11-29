import { type Signal } from '@christian-marino-alvarez/uca-core';
import { SidePanel } from '../base.mts';
import {
  PAGES_SIDE_PANEL_CAPABILITY_ID,
  SIDE_PANEL_OPEN_NATIVE_MESSAGE_TYPE,
} from '../constants.mts';

export class PagesSidePanel extends SidePanel {
  public static override readonly __ID__: string = PAGES_SIDE_PANEL_CAPABILITY_ID;

  public constructor(id: string = PagesSidePanel.__ID__) {
    super(id);
  }

  protected override onOpen(signal: Signal): void {
    const payload = (signal?.value ?? {}) as { windowId?: number };
    if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
      void chrome.runtime
        .sendMessage({
          type: SIDE_PANEL_OPEN_NATIVE_MESSAGE_TYPE,
          ...(payload.windowId ? { windowId: payload.windowId } : {}),
        })
        .catch(() => {});
    }
  }

  protected override onClose(_signal: Signal): void {
    // Native Chrome Side Panel closes via user interaction
  }

  protected override onSync(_signal: Signal): void {
    // Native Side Panel observes chrome.storage.local live
  }

  protected override onRate(_signal: Signal): void {
    // Delegated to EngineSidePanel
  }

  protected override onRemove(_signal: Signal): void {
    // Delegated to EngineSidePanel
  }
}

export default PagesSidePanel;
