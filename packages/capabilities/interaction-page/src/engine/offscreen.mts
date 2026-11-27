import {
  type Disposition,
  type Signal,
  onDispositionChanged,
} from '@christian-marino-alvarez/uca-core';
import { onStorageChanged } from '@nhiko/capability-communication/decorators';
import {
  DataType as CommunicationDataType,
  SignalType as CommunicationSignalType,
} from '@nhiko/capability-communication/engine/offscreen';
import { InteractionPage } from '../base.mjs';
import {
  DEFAULT_INTERACTION_PAGE_BODY,
  INTERACTION_PAGE_STORAGE_EVENTS,
  OFFSCREEN_INTERACTION_PAGE_CAPABILITY_ID,
  SignalType,
} from '../constants.mjs';
import {
  interactionPageErrorSchema,
  interactionPageResultSchema,
} from '../schema.mjs';
import type {
  InteractionPageBody,
  InteractionPageToolName,
} from '../types.mjs';

export class OffscreenInteractionPage extends InteractionPage {
  public static override readonly __ID__: string = OFFSCREEN_INTERACTION_PAGE_CAPABILITY_ID;

  public static override disposition: Disposition<InteractionPageBody> = {
    ...InteractionPage.disposition,
    aim: {
      description:
        'Offscreen reactive bridge forwarding interaction.page commands to EngineInteractionPage over Session Storage',
      body: { ...DEFAULT_INTERACTION_PAGE_BODY },
    },
    reactTo: [
      ...(InteractionPage.disposition.reactTo ?? []),
      CommunicationSignalType.CHANGED,
    ],
    inputs: [
      ...(InteractionPage.disposition.inputs ?? []),
      {
        signal: CommunicationSignalType.CHANGED,
        type: CommunicationDataType.CHANGED_PAYLOAD,
        description: 'Receive interaction.page.result and interaction.page.error from Engine',
        handler: OffscreenInteractionPage.prototype.handleCommunicationChanged,
      },
    ],
    outputs: [
      ...(InteractionPage.disposition.outputs ?? []),
      {
        signal: CommunicationSignalType.SET,
        type: CommunicationDataType.SET_PAYLOAD,
        description: 'Publish interaction.page.call to Engine via Session Storage',
      },
    ],
  };

  public constructor(id: string = OffscreenInteractionPage.__ID__) {
    super(id);
  }

  private forwardToolCall(toolName: InteractionPageToolName, rawArgs: unknown): void {
    const args =
      rawArgs && typeof rawArgs === 'object' ? (rawArgs as Record<string, unknown>) : {};
    const callId =
      typeof args.callId === 'string' && args.callId.trim().length > 0
        ? args.callId.trim()
        : `ip_off_${Date.now()}`;

    this.updateDisposition({
      lastAction: toolName,
      lastCallId: callId,
      pendingStorePublish: {
        event: INTERACTION_PAGE_STORAGE_EVENTS.CALL,
        value: {
          callId,
          name: toolName,
          tool: toolName,
          args,
        },
      },
      storePublishEventId: (this.body?.storePublishEventId ?? 0) + 1,
    });
  }

  protected override onClick(signal: Signal): void {
    this.forwardToolCall('page_click', signal?.value);
  }

  protected override onScroll(signal: Signal): void {
    this.forwardToolCall('page_scroll', signal?.value);
  }

  protected override onListenEvent(signal: Signal): void {
    this.forwardToolCall('page_listen_event', signal?.value);
  }

  protected override onSelectDropdown(signal: Signal): void {
    this.forwardToolCall('page_select_dropdown', signal?.value);
  }

  protected override onReadText(signal: Signal): void {
    this.forwardToolCall('page_read_text', signal?.value);
  }

  protected override onListLinks(signal: Signal): void {
    this.forwardToolCall('page_list_links', signal?.value);
  }

  protected override onListMenuItems(signal: Signal): void {
    this.forwardToolCall('page_list_menu_items', signal?.value);
  }

  protected override onListFormItems(signal: Signal): void {
    this.forwardToolCall('page_list_form_items', signal?.value);
  }

  protected override onFillForm(signal: Signal): void {
    this.forwardToolCall('page_fill_form', signal?.value);
  }

  protected override onFillField(signal: Signal): void {
    this.forwardToolCall('page_fill_field', signal?.value);
  }

  private handleCommunicationChanged(signal: Signal): void {
    this.onResultStored(signal);
    this.onErrorStored(signal);
  }

  @onStorageChanged(INTERACTION_PAGE_STORAGE_EVENTS.RESULT)
  private onResultStored(signal: Signal): void {
    const parsed = interactionPageResultSchema.safeParse(signal?.value);
    if (parsed.success) {
      this.updateDisposition({
        pendingResult: parsed.data,
        resultEventId: (this.body?.resultEventId ?? 0) + 1,
      });
    }
  }

  @onStorageChanged(INTERACTION_PAGE_STORAGE_EVENTS.ERROR)
  private onErrorStored(signal: Signal): void {
    const parsed = interactionPageErrorSchema.safeParse(signal?.value);
    if (parsed.success) {
      this.updateDisposition({
        pendingError: parsed.data,
        errorEventId: (this.body?.errorEventId ?? 0) + 1,
      });
    }
  }

  @onDispositionChanged<number>('storePublishEventId')
  private onStorePublishEventIdChanged(eventId?: number): void {
    const cmd = this.body?.pendingStorePublish;
    if (eventId && cmd) {
      this.pulse(CommunicationSignalType.SET, cmd);
    }
  }

  @onDispositionChanged<number>('resultEventId')
  private onResultEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.pendingResult) {
      this.pulse(SignalType.RESULT, this.body.pendingResult);
    }
  }

  @onDispositionChanged<number>('errorEventId')
  private onErrorEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.pendingError) {
      this.pulse(SignalType.ERROR, this.body.pendingError);
    }
  }
}

export default OffscreenInteractionPage;
