import { type Cooky, type Signal } from '@christian-marino-alvarez/uca-core';
import { Communication, onStorageChanged } from '@nhiko/capability-communication/engine';
import { EngineStorage } from '@nhiko/capability-storage/engine';
import { BaseUserDataUca } from '../base.mts';
import { SignalType } from '../types.mts';

export class EngineUserDataUca extends BaseUserDataUca {
  public static override readonly __ID__: string = 'engine-user-data';

  public static override disposition = {
    ...BaseUserDataUca.disposition,
    reactTo: [
      ...(BaseUserDataUca.disposition.reactTo ?? []),
      'communication.changed',
    ],
    inputs: [
      ...(BaseUserDataUca.disposition.inputs ?? []),
      {
        signal: 'communication.changed',
        type: 'communication.changed.event',
        handler: EngineUserDataUca.prototype.handleCommunicationChanged as any,
        description: 'Escuchar llamadas userData sincronizadas en Session Storage',
      },
    ],
  };

  public constructor(id: string = EngineUserDataUca.__ID__) {
    super(id);
  }

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(Communication, { source: `${this.id}:${Communication.__ID__}` }),
      this.addToCatalog(EngineStorage),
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

export { EngineUserDataUca as UserDataUca };
export default EngineUserDataUca;
