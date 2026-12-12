import { Capability, type Disposition, type Signal } from '@christian-marino-alvarez/uca-core';
import {
  DEFAULT_SIDE_PANEL_BODY,
  DataType,
  SIDE_PANEL_CAPABILITY_ID,
  SignalType,
} from './constants.mts';
import {
  sidePanelClosePayloadSchema,
  sidePanelClosedResultSchema,
  sidePanelErrorSchema,
  sidePanelOpenedResultSchema,
  sidePanelOpenPayloadSchema,
  sidePanelOpenWorkspacePayloadSchema,
  sidePanelRatedResultSchema,
  sidePanelRatePayloadSchema,
  sidePanelRemovedResultSchema,
  sidePanelRemovePayloadSchema,
  sidePanelResultSchema,
  sidePanelSyncedResultSchema,
  sidePanelSyncPayloadSchema,
} from './schema.mts';
import type { SidePanelBody } from './types.mts';

export abstract class SidePanel extends Capability<SidePanelBody> {
  public static readonly __ID__: string = SIDE_PANEL_CAPABILITY_ID;

  public static override disposition: Disposition<SidePanelBody> = {
    aim: {
      description:
        'Manage the lateral saved-properties side panel (docked Shadow DOM drawer on active web pages + native Chrome Side Panel) with requirement-match star ratings',
      body: { ...DEFAULT_SIDE_PANEL_BODY } as unknown as SidePanelBody,
    },
    reactTo: [
      SignalType.OPEN,
      SignalType.CLOSE,
      SignalType.SYNC,
      SignalType.RATE,
      SignalType.REMOVE,
      SignalType.OPEN_WORKSPACE,
    ],
    inputs: [
      {
        signal: SignalType.OPEN,
        type: DataType.OPEN_PAYLOAD,
        schema: sidePanelOpenPayloadSchema,
        description: 'Open or focus the lateral saved-properties side panel',
        handler: SidePanel.prototype.handleOpen,
      },
      {
        signal: SignalType.CLOSE,
        type: DataType.CLOSE_PAYLOAD,
        schema: sidePanelClosePayloadSchema,
        description: 'Close the lateral saved-properties side panel',
        handler: SidePanel.prototype.handleClose,
      },
      {
        signal: SignalType.SYNC,
        type: DataType.SYNC_PAYLOAD,
        schema: sidePanelSyncPayloadSchema,
        description: 'Synchronize saved properties and requirement-match ratings with the side panel',
        handler: SidePanel.prototype.handleSync,
      },
      {
        signal: SignalType.RATE,
        type: DataType.RATE_PAYLOAD,
        schema: sidePanelRatePayloadSchema,
        description: 'Update or clear manual 1 to 5 star rating for a saved property',
        handler: SidePanel.prototype.handleRate,
      },
      {
        signal: SignalType.REMOVE,
        type: DataType.REMOVE_PAYLOAD,
        schema: sidePanelRemovePayloadSchema,
        description: 'Remove a saved property from the lateral side panel list',
        handler: SidePanel.prototype.handleRemove,
      },
      {
        signal: SignalType.OPEN_WORKSPACE,
        type: DataType.OPEN_WORKSPACE_PAYLOAD,
        schema: sidePanelOpenWorkspacePayloadSchema,
        description: 'Open or focus the Nhiko full-tab Workspace app at a specific section tab',
        handler: SidePanel.prototype.handleOpenWorkspace,
      },
    ],
    outputs: [
      {
        signal: SignalType.OPENED,
        type: DataType.OPENED_RESULT,
        schema: sidePanelOpenedResultSchema,
        description: 'Side panel opened with ranked saved properties',
      },
      {
        signal: SignalType.CLOSED,
        type: DataType.CLOSED_RESULT,
        schema: sidePanelClosedResultSchema,
        description: 'Side panel closed',
      },
      {
        signal: SignalType.SYNCED,
        type: DataType.SYNCED_RESULT,
        schema: sidePanelSyncedResultSchema,
        description: 'Side panel state synchronized with saved properties',
      },
      {
        signal: SignalType.RATED,
        type: DataType.RATED_RESULT,
        schema: sidePanelRatedResultSchema,
        description: 'Saved property star rating updated',
      },
      {
        signal: SignalType.REMOVED,
        type: DataType.REMOVED_RESULT,
        schema: sidePanelRemovedResultSchema,
        description: 'Saved property removed from side panel',
      },
      {
        signal: SignalType.RESULT,
        type: DataType.RESULT_PAYLOAD,
        schema: sidePanelResultSchema,
        description: 'Unified tool execution result for Dispatcher/Brain',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR_PAYLOAD,
        schema: sidePanelErrorSchema,
        description: 'Side panel operation error',
      },
    ],
  };

  public constructor(id: string = SidePanel.__ID__) {
    super(id);
  }

  protected handleOpen(signal: Signal): void {
    void this.onOpen(signal);
  }

  protected handleClose(signal: Signal): void {
    void this.onClose(signal);
  }

  protected handleSync(signal: Signal): void {
    void this.onSync(signal);
  }

  protected handleRate(signal: Signal): void {
    void this.onRate(signal);
  }

  protected handleRemove(signal: Signal): void {
    void this.onRemove(signal);
  }

  protected handleOpenWorkspace(signal: Signal): void {
    void this.onOpenWorkspace(signal);
  }

  protected abstract onOpen(signal: Signal): Promise<void> | void;
  protected abstract onClose(signal: Signal): Promise<void> | void;
  protected abstract onSync(signal: Signal): Promise<void> | void;
  protected abstract onRate(signal: Signal): Promise<void> | void;
  protected abstract onRemove(signal: Signal): Promise<void> | void;
  protected abstract onOpenWorkspace(signal: Signal): Promise<void> | void;
}
