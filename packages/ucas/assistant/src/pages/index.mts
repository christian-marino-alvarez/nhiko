import {
  Uca,
  type Cooky,
  type Disposition,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import {
  Communication,
  SignalType as CommunicationSignalType,
  DataType as CommunicationDataType,
} from '@nhiko/capability-communication/pages';
import type { ChangedPayload } from '@nhiko/capability-communication/types';
import {
  __ID__,
  SignalType,
  DataType,
} from '../constants.mjs';
import {
  assistantConfigurePayloadSchema,
  assistantCheckSuitabilityPayloadSchema,
  assistantDownloadPayloadSchema,
  assistantPreparePayloadSchema,
  assistantSpeakPayloadSchema,
  assistantThinkPayloadSchema,
  assistantWaitPayloadSchema,
  assistantTypePayloadSchema,
  assistantNavigatePayloadSchema,
  assistantListenPayloadSchema,
  assistantAppendPayloadSchema,
  assistantSuitabilityResultSchema,
  assistantProgressResultSchema,
  assistantAvailableResultSchema,
  assistantStreamResultSchema,
  assistantTranscriptResultSchema,
  assistantResponseResultSchema,
  assistantStatusResultSchema,
  assistantSpeakResultSchema,
} from '../schema.mjs';
import type {
  AssistantBody,
  AssistantConfigurePayload,
  AssistantDownloadPayload,
  AssistantPreparePayload,
  AssistantSpeakPayload,
  AssistantSpeakResult,
  AssistantThinkPayload,
  AssistantWaitPayload,
  AssistantTypePayload,
  AssistantNavigatePayload,
  AssistantListenPayload,
  AssistantAppendPayload,
  AssistantSuitabilityResult,
  AssistantProgressResult,
  AssistantAvailableResult,
  AssistantStreamResult,
  AssistantTranscriptResult,
  AssistantResponseResult,
  AssistantStatusResult,
} from '../types.mjs';

/**
 * Pages Assistant UCA (`@nhiko/uca-assistant/pages`).
 * Corre en el contexto Pages sirviendo de proxy reactivo hacia OffscreenAssistantUca
 * a través del bridge de Session Storage (Communication).
 */
export class PagesAssistantUca extends Uca<AssistantBody> {
  static readonly __ID__: string = __ID__;
  static readonly AIM: string =
    'Coordinar el asistente cognitivo en el contexto Pages enlazando con la ejecución en Offscreen';

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(Communication, { source: `${this.id}:${Communication.__ID__}` }),
    ];
  }

  static override disposition: Disposition<AssistantBody> = {
    aim: {
      description: PagesAssistantUca.AIM,
      body: {
        status: 'waiting',
      },
    },
    reactTo: [
      SignalType.CONFIGURE,
      SignalType.CHECK_SUITABILITY,
      SignalType.DOWNLOAD,
      SignalType.PREPARE,
      SignalType.SPEAK,
      SignalType.THINK,
      SignalType.WAIT,
      SignalType.TYPE,
      SignalType.NAVIGATE,
      SignalType.LISTEN,
      SignalType.APPEND,
      CommunicationSignalType.CHANGED,
    ],
    inputs: [
      {
        signal: SignalType.CONFIGURE,
        type: DataType.CONFIGURE_PAYLOAD,
        schema: assistantConfigurePayloadSchema,
        description: 'Reenviar configuración de política e intención a Offscreen',
        handler: PagesAssistantUca.prototype.handleConfigure,
      },
      {
        signal: SignalType.CHECK_SUITABILITY,
        type: DataType.CHECK_SUITABILITY_PAYLOAD,
        schema: assistantCheckSuitabilityPayloadSchema,
        description: 'Reenviar solicitud de verificación de compatibilidad a Offscreen',
        handler: PagesAssistantUca.prototype.handleCheckSuitability,
      },
      {
        signal: SignalType.DOWNLOAD,
        type: DataType.DOWNLOAD_PAYLOAD,
        schema: assistantDownloadPayloadSchema,
        description: 'Reenviar comando de descarga a Offscreen',
        handler: PagesAssistantUca.prototype.handleDownload,
      },
      {
        signal: SignalType.PREPARE,
        type: DataType.PREPARE_PAYLOAD,
        schema: assistantPreparePayloadSchema,
        description: 'Reenviar comando de preparación a Offscreen',
        handler: PagesAssistantUca.prototype.handlePrepare,
      },
      {
        signal: SignalType.SPEAK,
        type: DataType.SPEAK_PAYLOAD,
        schema: assistantSpeakPayloadSchema,
        description: 'Reenviar comando de locución a Offscreen',
        handler: PagesAssistantUca.prototype.handleSpeak,
      },
      {
        signal: SignalType.THINK,
        type: DataType.THINK_PAYLOAD,
        schema: assistantThinkPayloadSchema,
        description: 'Reenviar comando de pensamiento a Offscreen',
        handler: PagesAssistantUca.prototype.handleThink,
      },
      {
        signal: SignalType.WAIT,
        type: DataType.WAIT_PAYLOAD,
        schema: assistantWaitPayloadSchema,
        description: 'Reenviar comando de espera a Offscreen',
        handler: PagesAssistantUca.prototype.handleWait,
      },
      {
        signal: SignalType.TYPE,
        type: DataType.TYPE_PAYLOAD,
        schema: assistantTypePayloadSchema,
        description: 'Reenviar comando de mecanografía a Offscreen',
        handler: PagesAssistantUca.prototype.handleType,
      },
      {
        signal: SignalType.NAVIGATE,
        type: DataType.NAVIGATE_PAYLOAD,
        schema: assistantNavigatePayloadSchema,
        description: 'Reenviar comando de navegación a Offscreen',
        handler: PagesAssistantUca.prototype.handleNavigate,
      },
      {
        signal: SignalType.LISTEN,
        type: DataType.LISTEN_PAYLOAD,
        schema: assistantListenPayloadSchema,
        description: 'Reenviar comando de escucha a Offscreen',
        handler: PagesAssistantUca.prototype.handleListen,
      },
      {
        signal: SignalType.APPEND,
        type: DataType.APPEND_PAYLOAD,
        schema: assistantAppendPayloadSchema,
        description: 'Reenviar mensaje para prefijar contexto a Offscreen',
        handler: PagesAssistantUca.prototype.handleAppend,
      },
      {
        signal: CommunicationSignalType.CHANGED,
        type: CommunicationDataType.CHANGED_PAYLOAD,
        description: 'Reaccionar a eventos de Session Storage sincronizados desde Offscreen',
        handler: PagesAssistantUca.prototype.handleCommunicationChanged,
      },
    ],
    outputs: [
      {
        signal: SignalType.SUITABILITY,
        type: DataType.SUITABILITY_RESULT,
        schema: assistantSuitabilityResultSchema,
        description: 'Emitir viabilidad reportada por Offscreen hacia la página',
      },
      {
        signal: SignalType.PROGRESS,
        type: DataType.PROGRESS_RESULT,
        schema: assistantProgressResultSchema,
        description: 'Emitir progreso de descarga o inicialización hacia la página',
      },
      {
        signal: SignalType.AVAILABLE,
        type: DataType.AVAILABLE_RESULT,
        schema: assistantAvailableResultSchema,
        description: 'Emitir disponibilidad del asistente hacia la página',
      },
      {
        signal: SignalType.READY,
        type: DataType.READY_RESULT,
        schema: assistantStatusResultSchema,
        description: 'Emitir estado preparado del asistente hacia la página',
      },
      {
        signal: SignalType.STREAM,
        type: DataType.STREAM_RESULT,
        schema: assistantStreamResultSchema,
        description: 'Emitir chunk de stream hacia la página',
      },
      {
        signal: SignalType.TRANSCRIPT,
        type: DataType.TRANSCRIPT_RESULT,
        schema: assistantTranscriptResultSchema,
        description: 'Emitir chunk o stream de transcripción del usuario hacia la página',
      },
      {
        signal: SignalType.RESPONSE,
        type: DataType.RESPONSE_RESULT,
        schema: assistantResponseResultSchema,
        description: 'Emitir respuesta final estructurada hacia la página',
      },
      {
        signal: SignalType.SPOKEN,
        type: DataType.SPOKEN_RESULT,
        schema: assistantSpeakResultSchema,
        description: 'Emitir finalización de locución hacia la página',
      },
      {
        signal: SignalType.SPEAKING,
        type: DataType.SPEAKING_RESULT,
        description: 'Emitir inicio de locución del asistente hacia la página',
      },
      {
        signal: CommunicationSignalType.SET,
        type: CommunicationDataType.SET_PAYLOAD,
        description: 'Persistir comandos en Session Storage para Offscreen',
      },
    ],
  };

  constructor(id: string = PagesAssistantUca.__ID__) {
    super(id);
  }

  // --- Handlers de entrada (Reenviar a Offscreen vía Communication) ---

  private handleConfigure(signal: Signal): void {
    const payload = this.extractPayload<AssistantConfigurePayload>(signal.value);
    console.log('[PagesAssistant] Enviando configuración a Offscreen:', payload);
    this.pulse(CommunicationSignalType.SET, {
      event: 'assistant.configure',
      value: payload ?? {},
    });
  }

  private handleCheckSuitability(_signal: Signal): void {
    console.log('[PagesAssistant] Solicitando comprobación de viabilidad a Offscreen');
    this.pulse(CommunicationSignalType.SET, {
      event: 'assistant.check-suitability',
      value: { timestamp: Date.now() },
    });
  }

  private handleDownload(signal: Signal): void {
    const payload = this.extractPayload<AssistantDownloadPayload>(signal.value);
    console.log('[PagesAssistant] Solicitando descarga de modelo a Offscreen:', payload);
    this.pulse(CommunicationSignalType.SET, {
      event: 'assistant.download',
      value: payload ?? {},
    });
  }

  private handlePrepare(signal: Signal): void {
    const payload = this.extractPayload<AssistantPreparePayload>(signal.value);
    console.log('[PagesAssistant] Solicitando preparación a Offscreen:', payload);
    this.pulse(CommunicationSignalType.SET, {
      event: 'assistant.prepare',
      value: payload ?? {},
    });
  }

  private handleSpeak(signal: Signal): void {
    const payload = this.extractPayload<AssistantSpeakPayload>(signal.value);
    this.pulse(CommunicationSignalType.SET, {
      event: 'assistant.speak',
      value: payload ?? {},
    });
  }

  private handleThink(signal: Signal): void {
    const payload = this.extractPayload<AssistantThinkPayload>(signal.value);
    this.pulse(CommunicationSignalType.SET, {
      event: 'assistant.think',
      value: payload ?? {},
    });
  }

  private handleWait(signal: Signal): void {
    const payload = this.extractPayload<AssistantWaitPayload>(signal.value);
    this.pulse(CommunicationSignalType.SET, {
      event: 'assistant.wait',
      value: payload ?? {},
    });
  }

  private handleType(signal: Signal): void {
    const payload = this.extractPayload<AssistantTypePayload>(signal.value);
    this.pulse(CommunicationSignalType.SET, {
      event: 'assistant.type',
      value: payload ?? {},
    });
  }

  private handleNavigate(signal: Signal): void {
    const payload = this.extractPayload<AssistantNavigatePayload>(signal.value);
    this.pulse(CommunicationSignalType.SET, {
      event: 'assistant.navigate',
      value: payload ?? {},
    });
  }

  private handleListen(signal: Signal): void {
    const payload = this.extractPayload<AssistantListenPayload>(signal.value);
    this.pulse(CommunicationSignalType.SET, {
      event: 'assistant.listen',
      value: payload ?? {},
    });
  }

  private handleAppend(signal: Signal): void {
    const payload = this.extractPayload<AssistantAppendPayload>(signal.value);
    this.pulse(CommunicationSignalType.SET, {
      event: 'assistant.append',
      value: payload ?? {},
    });
  }

  // --- Reacciones desde Storage emitidas por Offscreen ---

  private readonly storageHandlers: Record<string, (signal: Signal) => void> = {
    'assistant.suitability': (s) => this.handleStorageSuitability(s),
    'assistant.progress': (s) => this.handleStorageProgress(s),
    'assistant.available': (s) => this.handleStorageAvailable(s),
    'assistant.ready': (s) => this.handleStorageReady(s),
    'assistant.stream': (s) => this.handleStorageStream(s),
    'assistant.transcript': (s) => this.handleStorageTranscript(s),
    'assistant.response': (s) => this.handleStorageResponse(s),
    'assistant.spoken': (s) => this.handleStorageSpoken(s),
    'assistant.speaking': (s) => this.handleStorageSpeaking(s),
  };

  private handleCommunicationChanged(signal: Signal): void {
    const payload = signal?.value as ChangedPayload | undefined;
    const event = payload?.event ?? (payload as any)?.key;
    if (!event) return;
    const handler = this.storageHandlers[event];
    if (handler) {
      handler(signal);
    }
  }

  private handleStorageSuitability(signal: Signal): void {
    const payload = signal?.value as ChangedPayload | undefined;
    const value = payload?.value as AssistantSuitabilityResult;
    console.log('[PagesAssistant] Idoneidad recibida desde Offscreen:', value);
    this.pulse(SignalType.SUITABILITY, value);
  }

  private handleStorageProgress(signal: Signal): void {
    const payload = signal?.value as ChangedPayload | undefined;
    const value = payload?.value as AssistantProgressResult;
    console.log('[PagesAssistant] Progreso recibido desde Offscreen:', value?.percentage + '%');
    this.pulse(SignalType.PROGRESS, value);
  }

  private handleStorageAvailable(signal: Signal): void {
    const payload = signal?.value as ChangedPayload | undefined;
    const value = payload?.value as AssistantAvailableResult;
    console.log('[PagesAssistant] Disponibilidad recibida desde Offscreen:', value);
    this.pulse(SignalType.AVAILABLE, value);
  }

  private handleStorageReady(signal: Signal): void {
    const payload = signal?.value as ChangedPayload | undefined;
    const value = payload?.value as AssistantStatusResult;
    console.log('[PagesAssistant] Estado READY recibido desde Offscreen:', value);
    this.pulse(SignalType.READY, value);
  }

  private handleStorageStream(signal: Signal): void {
    const payload = signal?.value as any;
    const value = payload?.value ?? payload?.chunk ?? payload?.accumulated;
    this.pulse(SignalType.STREAM, value ?? {});
  }

  private handleStorageTranscript(signal: Signal): void {
    const payload = signal?.value as ChangedPayload | undefined;
    const value = (payload?.value ?? (payload as any)?.chunk ?? payload) as AssistantTranscriptResult;
    this.pulse(SignalType.TRANSCRIPT, value);
  }

  private handleStorageSpeaking(signal: Signal): void {
    const payload = signal?.value as ChangedPayload | undefined;
    const value = payload?.value as any;
    console.log('[PagesAssistant] Locución iniciada en Offscreen:', value);
    this.pulse(SignalType.SPEAKING, value ?? { status: 'speaking' });
  }

  private handleStorageResponse(signal: Signal): void {
    const payload = signal?.value as ChangedPayload | undefined;
    const value = payload?.value as AssistantResponseResult;
    this.pulse(SignalType.RESPONSE, value);
  }

  private handleStorageSpoken(signal: Signal): void {
    const payload = signal?.value as ChangedPayload | undefined;
    const value = payload?.value as AssistantSpeakResult;
    console.log('[PagesAssistant] Locución completada en Offscreen:', value);
    this.pulse(SignalType.SPOKEN, value ?? { success: true });
  }
}

export default PagesAssistantUca;
