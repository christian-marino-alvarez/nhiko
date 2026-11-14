import { type Signal } from '@christian-marino-alvarez/uca-core';
import { BaseNavigationUca } from '../base.mts';
import {
  type NavigationNavigatePayload,
  type NavigationSearchPayload,
  type NavigationBackPayload,
  type NavigationForwardPayload,
  type NavigationReloadPayload,
  type NavigationOpenPayload,
  type NavigationClosePayload,
  type NavigationFocusPayload,
  type NavigationGetSessionPayload,
  type NavigationGetHistoryPayload,
  type NavigationClearHistoryPayload,
} from '../types.mts';

export class OffscreenNavigationUca extends BaseNavigationUca {
  public constructor(id: string = 'offscreen-navigation') {
    super(id);
  }

  public override async handleNavigate(_signal: Signal<NavigationNavigatePayload>): Promise<void> {}
  public override async handleSearch(_signal: Signal<NavigationSearchPayload>): Promise<void> {}
  public override async handleBack(_signal: Signal<NavigationBackPayload>): Promise<void> {}
  public override async handleForward(_signal: Signal<NavigationForwardPayload>): Promise<void> {}
  public override async handleReload(_signal: Signal<NavigationReloadPayload>): Promise<void> {}
  public override async handleOpen(_signal: Signal<NavigationOpenPayload>): Promise<void> {}
  public override async handleClose(_signal: Signal<NavigationClosePayload>): Promise<void> {}
  public override async handleFocus(_signal: Signal<NavigationFocusPayload>): Promise<void> {}
  public override async handleGetSession(_signal: Signal<NavigationGetSessionPayload>): Promise<void> {}
  public override async handleGetHistory(_signal: Signal<NavigationGetHistoryPayload>): Promise<void> {}
  public override async handleClearHistory(_signal: Signal<NavigationClearHistoryPayload>): Promise<void> {}
}

export { OffscreenNavigationUca as NavigationUca };
