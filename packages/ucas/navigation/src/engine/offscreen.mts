import { type Cooky, type Signal } from '@christian-marino-alvarez/uca-core';
import {
  Communication,
  SignalType as CommunicationSignalType,
  DataType as CommunicationDataType,
} from '@nhiko/capability-communication/engine/offscreen';
import { onStorageChanged } from '@nhiko/capability-communication/decorators';
import { BaseNavigationUca } from '../base.mts';
import { DEFAULT_NAVIGATION_BODY } from '../constants.mts';
import { extractDomainFromUrl, inferNavigationPhaseFromUrl } from '../schema.mts';
import {
  SignalType,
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
  type NavigationSession,
  type NavigationChangedPayload,
} from '../types.mts';

/**
 * Offscreen Navigation UCA (`@nhiko/uca-navigation/engine/offscreen`).
 * Espejo ligero sin LLM del objeto de sesión de navegación sincronizado por EngineNavigationUca.
 */
export class OffscreenNavigationUca extends BaseNavigationUca {
  static override readonly __ID__ = 'offscreen-navigation';
  static readonly AIM =
    'Mantener sincronizado el objeto ligero de sesión de navegación en Offscreen sin lógica de inferencia LLM';

  static override disposition = {
    ...BaseNavigationUca.disposition,
    aim: {
      ...BaseNavigationUca.disposition.aim,
      description: OffscreenNavigationUca.AIM,
      body: DEFAULT_NAVIGATION_BODY,
    },
    reactTo: [
      ...((BaseNavigationUca.disposition.reactTo as string[]) ?? []),
      CommunicationSignalType.CHANGED,
    ],
    inputs: [
      ...((BaseNavigationUca.disposition.inputs as any[]) ?? []),
      {
        signal: CommunicationSignalType.CHANGED,
        type: CommunicationDataType.CHANGED_PAYLOAD,
        description: 'Sincronizar navigation.session y navigation.changed en Offscreen',
        handler: OffscreenNavigationUca.prototype.handleCommunicationChanged,
      },
    ],
  };

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(Communication, { source: `${this.id}:${Communication.__ID__}` }),
    ];
  }

  public constructor(id: string = OffscreenNavigationUca.__ID__) {
    super(id);
  }

  private handleCommunicationChanged(signal: Signal): void {
    this.handleSessionStorageChanged(signal as any);
    this.handleChangedStorageChanged(signal as any);
  }

  @onStorageChanged<NavigationSession>(SignalType.SESSION)
  private handleSessionStorageChanged(signal: Signal<NavigationSession>): void {
    const session = signal?.value;
    if (session && typeof session === 'object') {
      this.updateDisposition({
        activeTabId: session.activeTabId,
        workingTabId: session.workingTabId ?? session.activeTabId,
        activeWindowId: session.activeWindowId,
        currentUrl: session.currentUrl,
        currentTitle: session.currentTitle,
        currentDomain: session.currentDomain ?? extractDomainFromUrl(session.currentUrl),
        phase: session.phase ?? inferNavigationPhaseFromUrl(session.currentUrl),
        status: session.status,
        lastSessionSnapshot: session,
      });
    }
  }

  @onStorageChanged<NavigationChangedPayload>(SignalType.CHANGED)
  private handleChangedStorageChanged(signal: Signal<NavigationChangedPayload>): void {
    const changed = signal?.value;
    if (changed?.url && changed.status === 'complete') {
      this.updateDisposition({
        activeTabId: changed.tabId,
        workingTabId: changed.tabId,
        activeWindowId: changed.windowId,
        currentUrl: changed.url,
        currentTitle: changed.title,
        currentDomain: extractDomainFromUrl(changed.url),
        phase: inferNavigationPhaseFromUrl(changed.url),
        status: 'complete',
        lastNavigationChanged: changed,
      });
    }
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
export default OffscreenNavigationUca;
