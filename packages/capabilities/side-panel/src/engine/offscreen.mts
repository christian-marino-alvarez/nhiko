import { type Signal } from '@christian-marino-alvarez/uca-core';
import { SidePanel } from '../base.mts';
import { OFFSCREEN_SIDE_PANEL_CAPABILITY_ID } from '../constants.mts';

export class OffscreenSidePanel extends SidePanel {
  public static override readonly __ID__: string = OFFSCREEN_SIDE_PANEL_CAPABILITY_ID;

  public constructor(id: string = OffscreenSidePanel.__ID__) {
    super(id);
  }

  protected override onOpen(_signal: Signal): void {
    // Delegated to EngineSidePanel over Session Storage
  }

  protected override onClose(_signal: Signal): void {
    // Delegated to EngineSidePanel over Session Storage
  }

  protected override onSync(_signal: Signal): void {
    // Delegated to EngineSidePanel over Session Storage
  }

  protected override onRate(_signal: Signal): void {
    // Delegated to EngineSidePanel over Session Storage
  }

  protected override onRemove(_signal: Signal): void {
    // Delegated to EngineSidePanel over Session Storage
  }
}

export default OffscreenSidePanel;
