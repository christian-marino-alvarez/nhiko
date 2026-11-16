import { type Cooky, type Signal } from '@christian-marino-alvarez/uca-core';
import { Communication, onStorageChanged } from '@nhiko/capability-communication/engine';
import { EngineDom } from '@nhiko/capability-dom/engine';
import { BasePageInteractionUca } from '../base.mts';
import { SignalType } from '../types.mts';

export class EnginePageInteractionUca extends BasePageInteractionUca {
  public static override readonly __ID__: string = 'engine-page-interaction';

  public static override disposition = {
    ...BasePageInteractionUca.disposition,
    reactTo: [
      ...(BasePageInteractionUca.disposition.reactTo ?? []),
      'communication.changed',
    ],
    inputs: [
      ...(BasePageInteractionUca.disposition.inputs ?? []),
      {
        signal: 'communication.changed',
        type: 'communication.changed.event',
        handler: EnginePageInteractionUca.prototype.handleCommunicationChanged as any,
        description: 'Escuchar llamadas de interacción DOM desde Actions / Assistant en Session Storage',
      },
    ],
  };

  public constructor(id: string = EnginePageInteractionUca.__ID__) {
    super(id);
  }

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(Communication, { source: `${this.id}:${Communication.__ID__}` }),
      this.addToCatalog(EngineDom, { source: `${this.id}:${EngineDom.__ID__}` }),
    ];
  }

  private handleCommunicationChanged(signal: Signal): void {
    this.handlePageInteractionCallStorage(signal as any);
    this.handleActionsCallStorage(signal as any);
    this.handleLegacyAssistantCallStorage(signal as any);
  }

  @onStorageChanged<Record<string, unknown>>(SignalType.CALL)
  private handlePageInteractionCallStorage(signal: Signal<Record<string, unknown>>): void {
    if (signal?.value) {
      this.handleToolCall(signal as any);
    }
  }

  @onStorageChanged<Record<string, unknown>>('actions.call')
  private handleActionsCallStorage(signal: Signal<Record<string, unknown>>): void {
    if (signal?.value) {
      this.handleToolCall(signal as any);
    }
  }

  @onStorageChanged<Record<string, unknown>>('assistant.call')
  private handleLegacyAssistantCallStorage(signal: Signal<Record<string, unknown>>): void {
    if (signal?.value) {
      this.handleToolCall(signal as any);
    }
  }
}

export { EnginePageInteractionUca as PageInteractionUca };
export default EnginePageInteractionUca;
