import { type Cooky, type Signal, onDispositionChanged } from '@christian-marino-alvarez/uca-core';
import {
  Communication,
  SignalType as CommunicationSignalType,
  onStorageChanged,
} from '@nhiko/capability-communication/engine';
import { EngineStorage } from '@nhiko/capability-storage/engine';
import { BaseUserDataUca } from '../base.mts';
import { USER_DATA_STORAGE_EVENTS } from '../constants.mts';
import { buildUserDataToolsCatalog } from '../helpers.mts';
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

  protected override onReady(): void {
    this.updateDisposition({
      ...this.buildInitialHydratePatch(),
      toolsPublishId: (this.body?.toolsPublishId ?? 0) + 1,
    });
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

  @onDispositionChanged<number>('toolsPublishId')
  private onToolsPublishIdChanged(publishId?: number): void {
    if (publishId) {
      this.pulse(CommunicationSignalType.SET, {
        event: USER_DATA_STORAGE_EVENTS.TOOLS,
        value: buildUserDataToolsCatalog(),
      });
    }
  }
}

export { EngineUserDataUca as UserDataUca };
export default EngineUserDataUca;
