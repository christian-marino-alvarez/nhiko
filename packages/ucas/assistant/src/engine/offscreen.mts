import { type Cooky, type Signal } from '@christian-marino-alvarez/uca-core';
import {
  Communication,
  SignalType as CommunicationSignalType,
  DataType as CommunicationDataType,
} from '@nhiko/capability-communication/engine/offscreen';
import type { ChangedPayload } from '@nhiko/capability-communication/types';
import { OffscreenLlmUca } from '@nhiko/uca-llm/engine/offscreen';
import { AssistantUca as BaseAssistantUca } from './index.mjs';
import { SignalType } from '../constants.mjs';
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
        description: 'Reaccionar a eventos de Session Storage sincronizados desde Pages',
        handler: OffscreenAssistantUca.prototype.handleCommunicationChanged,
      },
    ],
  };

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(Communication, { source: `${this.id}:${Communication.__ID__}` }),
      this.addToCatalog(OffscreenLlmUca, { source: `${this.id}:${OffscreenLlmUca.__ID__}` }),
    ];
  }

  private readonly storageHandlers: Record<string, (signal: Signal) => void> = {
    'assistant.check-suitability': (signal) => this.handleStorageCheckSuitability(signal),
    'assistant.configure': (signal) => this.handleStorageConfigure(signal),
    'assistant.download': (signal) => this.handleStorageDownload(signal),
    'assistant.prepare': (signal) => this.handleStoragePrepare(signal),
  };

  constructor(id: string = OffscreenAssistantUca.__ID__) {
    super(id);
  }

  private handleCommunicationChanged(signal: Signal): void {
    const payload = signal?.value as ChangedPayload | undefined;
    const event = payload?.event;
    if (!event) return;
    const handler = this.storageHandlers[event];
    if (handler) {
      handler(signal);
    }
  }

  private handleStorageCheckSuitability(signal: Signal): void {
    console.log('[OffscreenAssistant] Solicitud de verificación de viabilidad recibida desde Pages');
    (this as any).handleCheckSuitability(signal);
    this.pulse(CommunicationSignalType.SET, {
      event: 'assistant.suitability',
      value: this.body?.suitability,
    });
  }

  private handleStorageConfigure(signal: Signal): void {
    const payload = signal?.value as ChangedPayload | undefined;
    const value = payload?.value as AssistantConfigurePayload;
    console.log('[OffscreenAssistant] Configuración recibida desde Pages:', value);
    (this as any).handleConfigure({ ...signal, value });
    this.pulse(SignalType.AVAILABLE, {
      available: true,
      status: 'available',
      isLocalFeasible: true,
    });
    this.pulse(CommunicationSignalType.SET, {
      event: 'assistant.available',
      value: {
        available: true,
        status: 'available',
        isLocalFeasible: true,
      },
    });
  }

  private handleStorageDownload(signal: Signal): void {
    const payload = signal?.value as ChangedPayload | undefined;
    const value = payload?.value as AssistantDownloadPayload;
    console.log('[OffscreenAssistant] Comando de descarga recibido desde Pages:', value);
    (this as any).handleDownload({ ...signal, value });
  }

  private handleStoragePrepare(signal: Signal): void {
    const payload = signal?.value as ChangedPayload | undefined;
    const value = payload?.value as AssistantPreparePayload;
    console.log('[OffscreenAssistant] Comando de preparación recibido desde Pages:', value);
    (this as any).handlePrepare({ ...signal, value });
  }
}

export default OffscreenAssistantUca;
