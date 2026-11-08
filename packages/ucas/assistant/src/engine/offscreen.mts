import { type Cooky, type Signal } from '@christian-marino-alvarez/uca-core';
import {
  Communication,
  SignalType as CommunicationSignalType,
  DataType as CommunicationDataType,
} from '@nhiko/capability-communication/engine/offscreen';
import { onStorageChanged } from '@nhiko/capability-communication/decorators';
import { OffscreenLlmUca } from '@nhiko/uca-llm/engine/offscreen';
import { AssistantUca as BaseAssistantUca } from './index.mjs';
import type {
  AssistantConfigurePayload,
  AssistantDownloadPayload,
  AssistantPreparePayload,
} from '../types.mjs';

/**
 * Offscreen Assistant UCA (`@nhiko/uca-assistant`).
 * Corre dentro del documento Offscreen de Chrome, inervando directamente a OffscreenLlmUca
 * y Communication con acceso completo al DOM Window.
 */
export class OffscreenAssistantUca extends BaseAssistantUca {
  static override readonly __ID__ = 'offscreen-assistant';
  static override readonly AIM =
    'Gestionar las acciones, habla, navegación y pensamiento del asistente cognitivo en el contexto Offscreen';

  static override disposition = {
    ...BaseAssistantUca.disposition,
    reactTo: [
      ...((BaseAssistantUca.disposition.reactTo as string[]) ?? []),
      CommunicationSignalType.CHANGED,
    ],
    inputs: [
      ...((BaseAssistantUca.disposition.inputs as any[]) ?? []),
      {
        signal: CommunicationSignalType.CHANGED,
        type: CommunicationDataType.CHANGED_PAYLOAD,
        description: 'Reaccionar a verificación de compatibilidad solicitada desde Pages',
        handler: OffscreenAssistantUca.prototype.handleStorageCheckSuitability,
      },
      {
        signal: CommunicationSignalType.CHANGED,
        type: CommunicationDataType.CHANGED_PAYLOAD,
        description: 'Reaccionar a configuración solicitada desde Pages',
        handler: OffscreenAssistantUca.prototype.handleStorageConfigure,
      },
      {
        signal: CommunicationSignalType.CHANGED,
        type: CommunicationDataType.CHANGED_PAYLOAD,
        description: 'Reaccionar a descarga solicitada desde Pages',
        handler: OffscreenAssistantUca.prototype.handleStorageDownload,
      },
      {
        signal: CommunicationSignalType.CHANGED,
        type: CommunicationDataType.CHANGED_PAYLOAD,
        description: 'Reaccionar a preparación solicitada desde Pages',
        handler: OffscreenAssistantUca.prototype.handleStoragePrepare,
      },
    ],
  };

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(Communication, { source: `${this.id}:${Communication.__ID__}` }),
      this.addToCatalog(OffscreenLlmUca, { source: `${this.id}:${OffscreenLlmUca.__ID__}` }),
    ];
  }

  constructor(id: string = OffscreenAssistantUca.__ID__) {
    super(id);
  }

  @onStorageChanged('assistant.check-suitability')
  private handleStorageCheckSuitability(signal: Signal): void {
    console.log('[OffscreenAssistant] Solicitud de verificación de viabilidad recibida desde Pages');
    (this as any).handleCheckSuitability(signal);
  }

  @onStorageChanged<AssistantConfigurePayload>('assistant.configure')
  private handleStorageConfigure(signal: Signal<AssistantConfigurePayload>): void {
    console.log('[OffscreenAssistant] Configuración recibida desde Pages:', signal.value);
    (this as any).handleConfigure(signal);
  }

  @onStorageChanged<AssistantDownloadPayload>('assistant.download')
  private handleStorageDownload(signal: Signal<AssistantDownloadPayload>): void {
    console.log('[OffscreenAssistant] Comando de descarga recibido desde Pages:', signal.value);
    (this as any).handleDownload(signal);
  }

  @onStorageChanged<AssistantPreparePayload>('assistant.prepare')
  private handleStoragePrepare(signal: Signal<AssistantPreparePayload>): void {
    console.log('[OffscreenAssistant] Comando de preparación recibido desde Pages:', signal.value);
    (this as any).handlePrepare(signal);
  }
}

export default OffscreenAssistantUca;

