import { type Cooky, type Signal } from '@christian-marino-alvarez/uca-core';
import {
  Communication,
  SignalType as CommunicationSignalType,
  DataType as CommunicationDataType,
} from '@nhiko/capability-communication/engine/offscreen';
import { onStorageChanged } from '@nhiko/capability-communication/decorators';
import { OffscreenStorage } from '@nhiko/capability-storage/engine/offscreen';
import { BaseUserDataUca } from '../base.mts';
import { SignalType } from '../types.mts';

export class OffscreenUserDataUca extends BaseUserDataUca {
  public static override readonly __ID__: string = 'offscreen-user-data';

  public static override disposition = {
    ...BaseUserDataUca.disposition,
    reactTo: [
      ...(BaseUserDataUca.disposition.reactTo ?? []),
      CommunicationSignalType.CHANGED,
    ],
    inputs: [
      ...(BaseUserDataUca.disposition.inputs ?? []),
      {
        signal: CommunicationSignalType.CHANGED,
        type: CommunicationDataType.CHANGED_PAYLOAD,
        handler: OffscreenUserDataUca.prototype.handleCommunicationChanged as any,
        description: 'Sincronizar llamadas a userData desde Session Storage',
      },
    ],
  };

  public constructor(id: string = OffscreenUserDataUca.__ID__) {
    super(id);
  }

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(Communication, { source: `${this.id}:${Communication.__ID__}` }),
      this.addToCatalog(OffscreenStorage),
    ];
  }

  private handleCommunicationChanged(signal: Signal): void {
    this.handleUserDataCallFromStorage(signal as any);
  }

  @onStorageChanged<Record<string, unknown>>(SignalType.CALL)
  private handleUserDataCallFromStorage(signal: Signal<Record<string, unknown>>): void {
    if (signal?.value) {
      this.handleToolCall(signal as any);
    }
  }
}

export { OffscreenUserDataUca as UserDataUca };
export default OffscreenUserDataUca;
