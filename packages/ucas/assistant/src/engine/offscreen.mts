import { type Cooky, type Signal, onDispositionEqual, onDispositionChanged } from '@christian-marino-alvarez/uca-core';
import {
  Communication,
  SignalType as CommunicationSignalType,
  DataType as CommunicationDataType,
} from '@nhiko/capability-communication/engine/offscreen';
import { onStorageChanged } from '@nhiko/capability-communication/decorators';
import type { ChangedPayload } from '@nhiko/capability-communication/types';
import { OffscreenLlmUca } from '@nhiko/uca-llm/engine/offscreen';
import {
  SignalType as LlmSignalType,
  DataType as LlmDataType,
  LlmIntent,
} from '@nhiko/uca-llm/constants';
import type { LlmStreamedResult, LlmQuotaResult } from '@nhiko/uca-llm/types';
import { OffscreenHearingUca } from '@nhiko/uca-hearing/engine/offscreen';
import { SignalType as HearingSignalType } from '@nhiko/uca-hearing/constants';
import type {
  HearingStreamResult,
  TranscriptDelta,
} from '@nhiko/uca-hearing/types';
import { OffscreenVoiceUca } from '@nhiko/uca-voice/engine/offscreen';
import { SignalType as VoiceSignalType } from '@nhiko/uca-voice/constants';
import { OffscreenDom } from '@nhiko/capability-dom/engine/offscreen';
import { storage } from '@nhiko/capability-storage/facade';
import { OffscreenSummarizer } from '@nhiko/capability-summarizer/engine/offscreen';
import {
  SignalType as SummarizerSignalType,
  DataType as SummarizerDataType,
} from '@nhiko/capability-summarizer/constants';
import type { SummarizerSummarizedResult } from '@nhiko/capability-summarizer/types';
import type {
  PageActionCatalog,
} from '@nhiko/capability-dom/schema';
import type { NavigationSession } from '@nhiko/uca-navigation/types';
import { isConversationalNonNavigationIntent } from '@nhiko/uca-navigation/schema';
import { AssistantUca as BaseAssistantUca } from './index.mjs';
import {
  SignalType,
  DataType,
  DEFAULT_ASSISTANT_TEMPERATURE,
  DEFAULT_ASSISTANT_TOP_K,
  ASSISTANT_SESSION_STORAGE_KEY,
  DEFAULT_MAX_PERSISTED_TURNS,
} from '../constants.mjs';
import {
  assistantResponseSchema,
  assistantSpeakPayloadSchema,
  resolveContextualSystemInstruction,
  persistedAssistantMemorySchema,
} from '../schema.mjs';
import type {
  AssistantConfigurePayload,
  AssistantDownloadPayload,
  AssistantPreparePayload,
  AssistantListenPayload,
  AssistantThinkPayload,
  AssistantSpeakPayload,
  AssistantCallResult,
  AssistantNavigationIntent,
  NavigationPageReadyPayload,
} from '../types.mjs';

/**
 * Offscreen Assistant UCA (`@nhiko/uca-assistant`).
 * Corre dentro del documento Offscreen de Chrome, inervando directamente a OffscreenLlmUca,
 * Communication y OffscreenSpeechRecognition con acceso completo al DOM Window y micrófono.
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
      HearingSignalType.STREAM,
      HearingSignalType.STARTED,
      HearingSignalType.STOPPED,
      HearingSignalType.ERROR,
      LlmSignalType.STREAMED,
      LlmSignalType.INTENT,
      LlmSignalType.QUOTA,
      SummarizerSignalType.SUMMARIZED,
      SummarizerSignalType.ERROR,
      VoiceSignalType.SPEAKING,
      VoiceSignalType.SPOKEN,
      VoiceSignalType.STOPPED,
      VoiceSignalType.ERROR,
    ],
    inputs: [
      ...((BaseAssistantUca.disposition.inputs as any[]).filter(
        (input) =>
          input.signal !== LlmSignalType.SESSION_CREATED &&
          input.signal !== LlmSignalType.STREAMED &&
          input.signal !== LlmSignalType.RESPONSE &&
          input.signal !== SignalType.RESPONSE &&
          input.signal !== SignalType.SPEAK,
      ) ?? []),
      {
        signal: LlmSignalType.SESSION_CREATED,
        type: LlmDataType.SESSION_CREATED_RESULT,
        description: 'Confirmar creación de sesión LLM e inyectar resumen si existe',
        handler: OffscreenAssistantUca.prototype.handleLlmSessionCreated,
      },
      {
        signal: SignalType.SPEAK,
        type: DataType.SPEAK_PAYLOAD,
        schema: assistantSpeakPayloadSchema,
        description: 'Emitir locución discreta a Voice UCA usando lector de payload',
        handler: OffscreenAssistantUca.prototype.handleSpeak,
      },
      {
        signal: CommunicationSignalType.CHANGED,
        type: CommunicationDataType.CHANGED_PAYLOAD,
        description: 'Reaccionar a eventos de Session Storage sincronizados desde Pages',
        handler: OffscreenAssistantUca.prototype.handleCommunicationChanged,
      },
      {
        signal: HearingSignalType.STREAM,
        description: 'Recibir ReadableStream de deltas estables desde Hearing UCA',
        handler: OffscreenAssistantUca.prototype.handleHearingStream,
      },
      {
        signal: LlmSignalType.STREAMED,
        type: LlmDataType.STREAMED_RESULT,
        description: 'Recibir ReadableStream transformado desde LLM y ramificarlo a Voice UCA y PiP sin locks',
        handler: OffscreenAssistantUca.prototype.handleOffscreenLlmStreamed,
      },
      {
        signal: LlmSignalType.INTENT,
        type: LlmDataType.INTENT_RESULT,
        description: 'Recibir intención estructurada tras finalizar el stream de respuesta para delegarla a Navigation UCA',
        handler: OffscreenAssistantUca.prototype.handleOffscreenLlmIntent,
      },
      {
        signal: LlmSignalType.QUOTA,
        type: LlmDataType.QUOTA_RESULT,
        description: 'Monitorear cuota de contexto de Prompt API y rotar sesión vía clone()',
        handler: OffscreenAssistantUca.prototype.handleLlmQuota,
      },
      {
        signal: SummarizerSignalType.SUMMARIZED,
        type: SummarizerDataType.SUMMARIZED_RESULT,
        description: 'Recibir resumen de conversación y disparar rotación limpia de sesión',
        handler: OffscreenAssistantUca.prototype.handleSummarizerSummarized,
      },
      {
        signal: SummarizerSignalType.ERROR,
        type: SummarizerDataType.ERROR_RESULT,
        description: 'Recuperar rotación si Summarizer API falla',
        handler: OffscreenAssistantUca.prototype.handleSummarizerError,
      },
      {
        signal: VoiceSignalType.SPEAKING,
        type: VoiceSignalType.SPEAKING,
        description: 'Reaccionar al inicio de reproducción física de voz en altavoces',
        handler: OffscreenAssistantUca.prototype.handleVoiceSpeaking,
      },
      {
        signal: VoiceSignalType.SPOKEN,
        type: VoiceSignalType.SPOKEN,
        description: 'Reaccionar a la finalización de síntesis de voz en Voice UCA',
        handler: OffscreenAssistantUca.prototype.handleVoiceSpoken,
      },
      {
        signal: VoiceSignalType.STOPPED,
        type: VoiceSignalType.STOPPED,
        description: 'Reaccionar a la detención efectiva de voz en Voice UCA tras interrupción o stop',
        handler: OffscreenAssistantUca.prototype.handleVoiceStopped,
      },
      {
        signal: VoiceSignalType.ERROR,
        type: VoiceSignalType.ERROR,
        description: 'Reaccionar a errores en Voice UCA',
        handler: OffscreenAssistantUca.prototype.handleVoiceError,
      },
    ],
    outputs: [
      ...((BaseAssistantUca.disposition.outputs as any[]) ?? []),
      {
        signal: HearingSignalType.START,
        description: 'Iniciar escucha activa en Hearing UCA',
      },
      {
        signal: HearingSignalType.STOP,
        description: 'Detener escucha activa en Hearing UCA',
      },
      {
        signal: HearingSignalType.FEED_STREAM,
        description: 'Canalizar ReadableStream de locución hacia Hearing UCA para puerta Half-Duplex y eco',
      },
      {
        signal: HearingSignalType.FEED_SPOKEN,
        description: 'Alimentar estado y frases pronunciadas por el asistente a Hearing UCA',
      },
      {
        signal: LlmSignalType.STREAM,
        description: 'Compartir ReadableStream de voz hacia LLM',
      },
      {
        signal: LlmSignalType.CANCEL,
        description: 'Cancelar inferencia activa en LLM UCA ante interrupción o barge-in',
      },
      {
        signal: VoiceSignalType.SETUP,
        description: 'Configurar parámetros de voz en Voice UCA',
      },
      {
        signal: VoiceSignalType.STREAM,
        description: 'Canalizar flujo de texto en tiempo real hacia Voice UCA',
      },
      {
        signal: VoiceSignalType.SPEAK,
        description: 'Despachar locución a Voice UCA',
      },
      {
        signal: VoiceSignalType.STOP,
        description: 'Detener síntesis de voz activa en Voice UCA',
      },
      {
        signal: SignalType.SPOKEN,
        description: 'Notificar que la locución ha finalizado',
      },
      {
        signal: SummarizerSignalType.SUMMARIZE,
        description: 'Solicitar resumen compacto del historial de conversación antes de rotar sesión',
      },
      {
        signal: LlmSignalType.APPEND,
        description: 'Inyectar contexto o resumen en caliente en la sesión activa del LLM',
      },
    ],
  };

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(Communication, { source: `${this.id}:${Communication.__ID__}` }),
      this.addToCatalog(OffscreenLlmUca, { source: `${this.id}:${OffscreenLlmUca.__ID__}` }),
      this.addToCatalog(OffscreenHearingUca, { source: `${this.id}:${OffscreenHearingUca.__ID__}` }),
      this.addToCatalog(OffscreenVoiceUca, { source: `${this.id}:${OffscreenVoiceUca.__ID__}` }),
      this.addToCatalog(OffscreenDom, { source: `${this.id}:${OffscreenDom.__ID__}` }),
      this.addToCatalog(OffscreenSummarizer, { source: `${this.id}:${OffscreenSummarizer.__ID__}` }),
    ];
  }

  constructor(id: string = OffscreenAssistantUca.__ID__) {
    super(id);
  }

  protected override async onReady(): Promise<void> {
    await super.onReady?.();
    await this.hydratePersistedSessionMemory();
  }

  private async hydratePersistedSessionMemory(): Promise<void> {
    try {
      const raw = await storage.get<unknown>(ASSISTANT_SESSION_STORAGE_KEY);
      const parsed = persistedAssistantMemorySchema.safeParse(raw);
      if (parsed.success) {
        const { summary, turns } = parsed.data;
        if (summary || turns.length > 0) {
          console.log(
            `[OffscreenAssistant] 💾 Memoria de sesión recuperada de Storage (resumen: ${summary?.length ?? 0} chars, turnos: ${turns.length})`,
          );
          this.updateDisposition({
            ...(summary ? { sessionSummary: summary, pendingSummaryInject: true } : {}),
            conversationTurns: turns,
          });
        }
      }
    } catch (err) {
      console.warn('[OffscreenAssistant] ⚠️ No se pudo recuperar memoria de sesión de Storage:', err);
    }
  }

  private recordConversationTurn(role: 'user' | 'assistant', rawText: string): void {
    const text = rawText.trim();
    if (text) {
      const existing = this.body?.conversationTurns ?? [];
      const nextTurns = [...existing, { role, text, timestamp: Date.now() }].slice(
        -DEFAULT_MAX_PERSISTED_TURNS,
      );
      this.updateDisposition({ conversationTurns: nextTurns });
      void storage
        .set(ASSISTANT_SESSION_STORAGE_KEY, {
          ...(this.body?.sessionSummary ? { summary: this.body.sessionSummary } : {}),
          turns: nextTurns,
          updatedAt: Date.now(),
        })
        .catch(() => {
          // Ignorar errores puntuales de persistencia local
        });
    }
  }

  private handleCommunicationChanged(signal: Signal): void {
    this.handleStorageCheckSuitability(signal);
    this.handleStorageConfigure(signal as any);
    this.handleStorageDownload(signal as any);
    this.handleStoragePrepare(signal as any);
    this.handleStorageListen(signal as any);
    this.handleStorageThink(signal as any);
    this.handleStorageSpeak(signal as any);
    this.handleNavigationPageReadyChanged(signal as any);
    this.handleNavigationSessionStorageChanged(signal as any);
    this.handleNavigationExploringChanged(signal as any);
  }

  @onStorageChanged(SignalType.CHECK_SUITABILITY)
  private handleStorageCheckSuitability(signal: Signal): void {
    console.log('[OffscreenAssistant] Solicitud de verificación de viabilidad recibida desde Pages');
    this.handleCheckSuitability(signal);
  }

  @onStorageChanged<AssistantConfigurePayload>(SignalType.CONFIGURE)
  private handleStorageConfigure(signal: Signal<AssistantConfigurePayload>): void {
    const value = signal.value;
    console.log('[OffscreenAssistant] Configuración recibida desde Pages:', value);
    this.updateDisposition({
      ...this.buildConfigureDispositionPatch(value, true),
      status: 'downloading',
      availableResult: {
        available: true,
        status: 'available',
        isLocalFeasible: true,
      },
      availableSyncId: (this.body?.availableSyncId ?? 0) + 1,
    });
  }

  @onStorageChanged<AssistantDownloadPayload>(SignalType.DOWNLOAD)
  private handleStorageDownload(signal: Signal<AssistantDownloadPayload>): void {
    const value = signal.value;
    console.log('[OffscreenAssistant] Comando de descarga recibido desde Pages:', value);
    this.handleDownload({ ...signal, value });
  }

  @onStorageChanged<AssistantPreparePayload>(SignalType.PREPARE)
  private handleStoragePrepare(signal: Signal<AssistantPreparePayload>): void {
    const value = signal.value;
    console.log('[OffscreenAssistant] Comando de preparación recibido desde Pages:', value);
    this.handlePrepare({ ...signal, value });
  }

  @onStorageChanged<AssistantListenPayload>(SignalType.LISTEN)
  private handleStorageListen(signal: Signal<AssistantListenPayload>): void {
    const value = signal.value;
    console.log('[OffscreenAssistant] Comando listen recibido desde Pages:', value);
    this.updateDisposition({
      ...this.buildListenDispositionPatch(value),
      hasIntroduced: true,
      hearingStartRequestId: (this.body?.hearingStartRequestId ?? 0) + 1,
    });
  }

  @onStorageChanged<AssistantThinkPayload>(SignalType.THINK)
  private handleStorageThink(signal: Signal<AssistantThinkPayload>): void {
    const value = signal.value;
    console.log('[OffscreenAssistant] Comando think recibido desde Pages:', value);
    this.handleThink({ ...signal, value });
  }

  @onStorageChanged<AssistantSpeakPayload>(SignalType.SPEAK)
  private handleStorageSpeak(signal: Signal<AssistantSpeakPayload>): void {
    const value = signal.value;
    console.log('[OffscreenAssistant] Comando speak recibido desde Pages:', value);
    this.handleSpeak({ ...signal, value });
  }

  protected override resolveEffectiveSystemInstruction(): string {
    return this.resolveContextualSystemInstruction();
  }

  private resolveContextualSystemInstruction(): string {
    const isExploring = Boolean(this.body?.isExploring);
    const customInstruction = this.body?.systemInstruction?.trim();
    const base = isExploring
      ? (customInstruction || this.resolveSystemInstruction(this.body?.listenLanguage, { includeTools: true }))
      : this.resolveSystemInstruction(this.body?.listenLanguage, { includeTools: false });
    return resolveContextualSystemInstruction({
      baseInstruction: base,
      hasIntroduced: this.body?.hasIntroduced,
    });
  }

  private handleHearingStream(signal: Signal): void {
    const payload = signal.value as HearingStreamResult | undefined;
    const stream = payload?.stream as ReadableStream<TranscriptDelta> | undefined;
    if (stream) {
      console.log('[OffscreenAssistant] 🎙️ ReadableStream recibido de Hearing UCA. Ramificando mediante tee()...');

      // Inspector de barge-in acústico/léxico en el stream de escucha:
      // detecta interrupciones vocales inmediatas (bargeIn: true) y activa la detención física del TTS
      const bargeInInspector = new TransformStream<TranscriptDelta, TranscriptDelta>({
        transform: (chunk, controller) => {
          if (chunk.bargeIn) {
            this.interruptAssistantSpeech(chunk);
          }
          controller.enqueue(chunk);
        },
      });

      const inspectedStream = stream.pipeThrough(bargeInInspector);

      // Ramificar el stream: una rama hacia LLM y otra hacia la UI (Session Storage / PiP)
      const [llmRawStream, uiStream] = inspectedStream.tee();

      // Transformador para el LLM: registra el turno del usuario sin inyectar directivas deterministas repetitivas
      const llmStream = llmRawStream.pipeThrough(
        new TransformStream<TranscriptDelta, TranscriptDelta>({
          transform: (chunk, controller) => {
            if (chunk.isFinal) {
              const userText = chunk.accumulated || chunk.delta || '';
              if (this.body?.isFeedbackTurn) {
                this.updateDisposition({ isFeedbackTurn: false });
              }
              if (this.body?.isExploring && userText.trim()) {
                this.recordConversationTurn('user', userText);
              }
              controller.enqueue({
                ...chunk,
                accumulated: userText,
              });
            } else {
              controller.enqueue(chunk);
            }
          },
        })
      );

      this.updateDisposition({
        pendingHearingLlmStream: llmStream,
        pendingHearingUiStream: uiStream,
        hearingStreamId: (this.body?.hearingStreamId ?? 0) + 1,
      });
    }
  }

  /**
   * Barge-in recibido dentro del stream de SpeechRecognition (`TranscriptDelta.bargeIn`):
   * actualiza disposition para que los decoradores reactivos detengan la locución física.
   */
  private interruptAssistantSpeech(chunk: TranscriptDelta): void {
    const isInterruptible =
      this.body?.status === 'speaking' ||
      this.body?.status === 'thinking' ||
      this.body?.status === 'ready';

    if (isInterruptible) {
      console.log(
        '[OffscreenAssistant] ⚡ BARGE-IN recibido en stream:',
        chunk.preview || chunk.delta || '(acústico neuronal)',
        '| Estado previo:',
        this.body?.status
      );

      const controller = this.body?.activeStreamAbortController;
      if (controller) {
        try {
          controller.abort('Barge-in: usuario interrumpió');
        } catch {
          // Ignorar
        }
      }

      // Cero variables de clase y cero pulsos directos en el handler: todo el estado se gestiona en disposition
      // y los decoradores reactivos (@onDispositionEqual) ejecutan el pulso correspondiente sin desincronizar el flujo.
      this.updateDisposition({
        status: 'listening',
        interrupted: true,
        isFeedbackTurn: false,
        activeStreamAbortController: null,
        pendingNavigationFeedback: null,
        abortNavigationEventId: (this.body?.abortNavigationEventId ?? 0) + 1,
      });
    }
  }

  private handleOffscreenLlmStreamed(signal: Signal): void {
    const payload = this.extractPayload<LlmStreamedResult>(signal.value);
    if (payload?.stream) {
      console.log('[OffscreenAssistant] 🌊 handleOffscreenLlmStreamed despachando streams:', {
        hasSpeechStream: Boolean(payload.speechStream),
        hasChatStream: Boolean(payload.chatStream),
        hasActions: Boolean(payload.actions),
        hasIntroduced: this.body?.hasIntroduced,
      });

      // Si StreamTransformer ya demultiplexó speech y chat, se usan directamente;
      // de lo contrario (texto plano / passthrough), se utiliza un tee() limpio.
      const [rawSpeech, chatStream] =
        payload.speechStream && payload.chatStream
          ? [payload.speechStream, payload.chatStream]
          : payload.stream.tee();

      let assistantTurnBuffer = '';
      const speechStream = rawSpeech.pipeThrough(
        new TransformStream<string, string>({
          transform: (chunk, controller) => {
            assistantTurnBuffer += chunk;
            controller.enqueue(chunk);
          },
          flush: () => {
            if (this.body?.isExploring && assistantTurnBuffer.trim()) {
              this.recordConversationTurn('assistant', assistantTurnBuffer);
            }
          },
        }),
      );

      // Bifurcar speechStream:
      // 1) rama para síntesis física en Voice UCA
      // 2) rama para alimentar el filtro léxico de eco y la puerta Half-Duplex en Hearing UCA
      // 3) rama para transporte cruzado hacia Session Storage (Communication) para Document PiP y UI
      const [voiceStream, remainingSpeech] = speechStream.tee();
      const [hearingStream, pipStream] = remainingSpeech.tee();

      this.updateDisposition({
        status: 'thinking',
        interrupted: false,
        speechText: undefined,
        pendingVoiceStream: voiceStream,
        pendingPipStream: pipStream,
        pendingHearingFeedStream: hearingStream,
        llmStreamedId: (this.body?.llmStreamedId ?? 0) + 1,
      });
    }
  }

  @onDispositionEqual('status', 'speaking')
  private onOffscreenStatusSpeaking(): void {
    this.pulse(HearingSignalType.FEED_SPOKEN, {
      isSpeaking: true,
      ...(this.body?.speechText ? { text: this.body.speechText } : {}),
    });
  }

  private handleVoiceSpeaking(_signal: Signal): void {
    console.log('[OffscreenAssistant] 🔊 Audio físico comenzando a reproducirse en altavoces. Sincronizando assistant.speaking...');
    this.updateDisposition({
      status: 'speaking',
      speakingTimestamp: Date.now(),
    });
  }

  @onDispositionChanged<number>('speakingTimestamp')
  private onOffscreenSpeakingChanged(timestamp: number): void {
    this.pulse(CommunicationSignalType.SET, {
      event: SignalType.SPEAKING,
      value: { status: 'speaking', timestamp },
    });
  }

  @onDispositionEqual('interrupted', true)
  private onDispositionInterrupted(): void {
    console.log('[OffscreenAssistant] ⚡ Reacción decorador: interrupción confirmada, deteniendo Voice UCA');
    this.pulse(VoiceSignalType.STOP, {});
  }

  @onDispositionEqual('interrupted', true)
  private onDispositionInterruptedCancelLlm(): void {
    this.pulse(LlmSignalType.CANCEL, {});
  }

  @onDispositionChanged<number>('abortNavigationEventId')
  private onAbortNavigationEventIdChanged(eventId?: number): void {
    if (eventId) {
      console.log('[OffscreenAssistant] 🛑 Emitiendo navigation.abort hacia Navigation UCA...');
      this.pulse(CommunicationSignalType.SET, {
        event: 'navigation.abort',
        value: { reason: 'barge-in', timestamp: Date.now() },
      });
    }
  }

  private handleOffscreenLlmIntent(signal: Signal): void {
    const payload = this.extractPayload<AssistantNavigationIntent>(signal.value);
    if (!this.body?.interrupted && payload?.intencion?.trim()) {
      if (this.body?.isFeedbackTurn) {
        console.warn(
          '[OffscreenAssistant] 🛡️ Intent emitido durante turno de feedback page-ready bloqueado para evitar re-búsqueda automática:',
          payload,
        );
        return;
      }
      if (isConversationalNonNavigationIntent(payload)) {
        console.warn(
          '[OffscreenAssistant] 🛡️ Intent puramente conversacional descartado antes de despachar a Navigation:',
          payload,
        );
        return;
      }
      console.log('[OffscreenAssistant] 🧭 Intención recibida tras finalizar stream de Assistant:', payload);
      this.updateDisposition({
        pendingNavigationIntent: payload,
        navigationIntentEventId: (this.body?.navigationIntentEventId ?? 0) + 1,
      });
    }
  }

  @onDispositionChanged<number>('navigationIntentEventId')
  private onNavigationIntentEventIdChanged(eventId?: number): void {
    const intent = this.body?.pendingNavigationIntent;
    if (eventId && intent) {
      console.log('[OffscreenAssistant] 📡 Despachando navigation.intent hacia Navigation UCA:', intent);
      this.pulse(CommunicationSignalType.SET, {
        event: 'navigation.intent',
        value: {
          ...intent,
          timestamp: Date.now(),
        },
      });
    }
  }

  private handleVoiceStopped(_signal: Signal): void {
    console.log('[OffscreenAssistant] 🛑 Locución física detenida por Voice UCA (interrupción confirmada).');
    this.updateDisposition({
      interrupted: false,
      speechText: undefined,
    });
  }

  private handleVoiceSpoken(_signal: Signal): void {
    const pendingFeedback = this.body?.pendingNavigationFeedback;
    if (pendingFeedback && !this.body?.interrupted) {
      console.log(
        '[OffscreenAssistant] 🗣️ Locución finalizada con feedback de navegación pendiente. Iniciando turno descriptivo para:',
        pendingFeedback.url,
      );
      const feedbackPrompt = this.buildNavigationFeedbackPrompt(pendingFeedback);
      this.updateDisposition({
        status: 'thinking',
        hasIntroduced: true,
        interrupted: false,
        isFeedbackTurn: true,
        speechText: undefined,
        pendingNavigationFeedback: null,
        thoughtPrompt: feedbackPrompt,
        thinkRequestId: (this.body?.thinkRequestId ?? 0) + 1,
        spokenTimestamp: Date.now(),
      });
    } else {
      console.log('[OffscreenAssistant] 🗣️ Locución completada por Voice UCA. Sincronizando disposition...');
      this.updateDisposition({
        status: 'listening',
        hasIntroduced: true,
        interrupted: false,
        isFeedbackTurn: false,
        speechText: undefined,
        spokenTimestamp: Date.now(),
      });
    }
  }

  private handleVoiceError(signal: Signal): void {
    const errorDetails = signal?.value ? JSON.stringify(signal.value) : 'desconocido';
    console.warn(`[OffscreenAssistant] ⚠️ Error en Voice UCA: ${errorDetails}`);
    this.updateDisposition({
      status: 'ready',
      interrupted: false,
      lastVoiceError: errorDetails,
      configuredVoiceLanguage: undefined,
    });
  }

  @onDispositionChanged<number>('spokenTimestamp')
  private onOffscreenSpokenChanged(timestamp: number): void {
    this.pulse(CommunicationSignalType.SET, {
      event: SignalType.SPOKEN,
      value: { status: 'spoken', timestamp },
    });
  }

  protected override shouldDispatchDirectNavigation(): boolean {
    return false;
  }

  @onDispositionChanged<AssistantCallResult | undefined>('lastCall')
  private onOffscreenLastCallChanged(call: AssistantCallResult | undefined): void {
    if (call) {
      console.log('[OffscreenAssistant] 📡 Puenteando assistant.call hacia Communication:', call);
      this.pulse(CommunicationSignalType.SET, {
        event: SignalType.CALL,
        value: {
          name: call.name ?? call.tool,
          args: call.args ?? call.arguments,
          tool: call.tool,
          arguments: call.arguments,
          callId: call.callId,
        },
      });
    }
  }

  @onDispositionChanged<string>('lastVoiceError')
  private onOffscreenVoiceErrorChanged(error: string): void {
    this.pulse(CommunicationSignalType.SET, {
      event: SignalType.SPOKEN,
      value: { status: 'error', error, timestamp: Date.now() },
    });
  }

  @onDispositionChanged<string>('lastVoiceError')
  private onOffscreenVoiceErrorResumeHearing(): void {
    this.pulse(HearingSignalType.FEED_SPOKEN, {
      isSpeaking: false,
    });
  }

  @onDispositionChanged<number>('speakRequestId')
  private onOffscreenSpeakRequestIdChanged(requestId?: number): void {
    if (requestId && this.body?.speechText?.trim()) {
      this.pulse(VoiceSignalType.SPEAK, {
        text: this.body.speechText,
      });
    }
  }

  @onDispositionChanged<number>('hearingStartRequestId')
  private onHearingStartRequestIdChanged(requestId?: number): void {
    if (requestId) {
      this.pulse(HearingSignalType.START, {
        lang: this.body?.listenLanguage ?? 'es-ES',
        continuous: this.body?.listenContinuous ?? true,
        deviceId: this.body?.listenDeviceId,
      });
    }
  }

  @onDispositionChanged<number>('hearingStreamId')
  private onHearingStreamToLlm(streamId?: number): void {
    if (streamId && this.body?.pendingHearingLlmStream) {
      this.pulse(LlmSignalType.STREAM, {
        stream: this.body.pendingHearingLlmStream,
        intent: LlmIntent.CONVERSATIONAL,
        systemInstruction: this.resolveContextualSystemInstruction(),
        initialPrompts: this.body?.initialPrompts,
        language: this.body?.listenLanguage,
        temperature: DEFAULT_ASSISTANT_TEMPERATURE,
        topK: DEFAULT_ASSISTANT_TOP_K,
        responseConstraint: this.resolveResponseConstraint(this.body?.listenLanguage),
        omitResponseConstraintInput: true,
      });
    }
  }

  @onDispositionChanged<number>('hearingStreamId')
  private onHearingStreamToTranscript(streamId?: number): void {
    if (streamId && this.body?.pendingHearingUiStream) {
      this.pulse(CommunicationSignalType.SET, {
        event: 'assistant.transcript',
        stream: this.body.pendingHearingUiStream,
      });
    }
  }

  @onDispositionChanged<number>('llmStreamedId')
  private onLlmStreamedToVoice(streamedId?: number): void {
    if (streamedId && this.body?.pendingVoiceStream) {
      this.pulse(VoiceSignalType.STREAM, {
        stream: this.body.pendingVoiceStream,
      });
    }
  }

  @onDispositionChanged<number>('llmStreamedId')
  private onLlmStreamedToPip(streamedId?: number): void {
    if (streamedId && this.body?.pendingPipStream) {
      this.pulse(CommunicationSignalType.SET, {
        event: 'assistant.stream',
        stream: this.body.pendingPipStream,
      });
    }
  }

  @onDispositionChanged<number>('llmStreamedId')
  private onLlmStreamedToHearingFeed(streamedId?: number): void {
    if (streamedId && this.body?.pendingHearingFeedStream) {
      this.pulse(HearingSignalType.FEED_STREAM, {
        stream: this.body.pendingHearingFeedStream,
      });
    }
  }

  @onDispositionEqual('status', 'listening')
  private onOffscreenStatusListening(): void {
    this.pulse(HearingSignalType.FEED_SPOKEN, {
      isSpeaking: false,
    });
  }

  @onDispositionChanged<number>('voiceSetupRequestId')
  private onVoiceSetupRequestIdChanged(requestId?: number): void {
    const lang = this.body?.configuredVoiceLanguage;
    if (requestId && lang) {
      console.log(
        '[OffscreenAssistant] 🎙️ Configurando voz interna autónoma de Assistant para idioma:',
        lang,
      );
      this.pulse(VoiceSignalType.SETUP, {
        lang,
      });
    }
  }

  protected override handleLlmSessionCreated(signal: Signal): void {
    const isConversationalActive =
      this.body?.status === 'speaking' ||
      this.body?.status === 'listening' ||
      this.body?.status === 'thinking';
    const shouldInjectSummary =
      Boolean(this.body?.isExploring) &&
      Boolean(this.body?.sessionSummary) &&
      Boolean(this.body?.pendingSummaryInject);
    console.log('[OffscreenAssistant] ✅ Sesión de LLM confirmada y precalentada.');
    this.updateDisposition({
      ...(isConversationalActive ? {} : { status: 'ready', ...this.resolveVoiceSetupPatch() }),
      sessionRequested: false,
      ...(shouldInjectSummary
        ? {
            pendingSummaryInject: false,
            summaryInjectRequestId: (this.body?.summaryInjectRequestId ?? 0) + 1,
          }
        : {}),
    });
  }

  @onDispositionChanged<number>('summaryInjectRequestId')
  private onOffscreenSummaryInjectRequestIdChanged(requestId?: number): void {
    if (requestId && this.body?.sessionSummary) {
      console.log('[OffscreenAssistant] 🧠 Inyectando resumen de sesión previa en nueva sesión de LLM...');
      this.pulse(LlmSignalType.APPEND, {
        content: `[RESUMEN DE SESIÓN PREVIA]: ${this.body.sessionSummary}`,
        role: 'user',
      });
    }
  }

  private handleLlmQuota(signal: Signal): void {
    const payload = signal.value as LlmQuotaResult | undefined;
    if (payload && (payload.overflow || payload.ratio >= 0.8)) {
      const turns = this.body?.conversationTurns ?? [];
      const priorSummary = this.body?.sessionSummary;
      const lines: string[] = [];
      if (priorSummary) {
        lines.push(`Resumen previo: ${priorSummary}`);
      }
      for (const turn of turns) {
        lines.push(`${turn.role === 'user' ? 'Usuario' : 'Nhiko'}: ${turn.text}`);
      }
      const transcriptToSummarize = lines.join('\n').trim();

      if (transcriptToSummarize) {
        console.warn(
          `[OffscreenAssistant] ⚠️ Cuota de Prompt API al ${Math.round(payload.ratio * 100)}% (overflow: ${payload.overflow}). Resumiendo diálogo con Summarizer antes de rotar...`,
        );
        this.updateDisposition({
          pendingQuotaRotate: true,
          pendingSummarizeText: transcriptToSummarize,
          summarizeRequestId: (this.body?.summarizeRequestId ?? 0) + 1,
        });
      } else {
        console.warn(
          `[OffscreenAssistant] ⚠️ Cuota de Prompt API al ${Math.round(payload.ratio * 100)}% (overflow: ${payload.overflow}). Rotando sesión limpia vía clone()...`,
        );
        this.updateDisposition({
          sessionRecreateMode: 'clone',
          sessionRotateRequestId: (this.body?.sessionRotateRequestId ?? 0) + 1,
        });
      }
    }
  }

  @onDispositionChanged<number>('summarizeRequestId')
  private onOffscreenSummarizeRequestIdChanged(requestId?: number): void {
    const text = this.body?.pendingSummarizeText;
    if (requestId && text) {
      this.pulse(SummarizerSignalType.SUMMARIZE, {
        text,
        context: 'Conversación entre usuario y Nhiko (asesor inmobiliario) buscando vivienda.',
        type: 'tldr',
        format: 'plain-text',
        length: 'short',
        language: this.body?.listenLanguage ?? 'es',
      });
    }
  }

  private handleSummarizerSummarized(signal: Signal): void {
    const payload = signal.value as SummarizerSummarizedResult | undefined;
    const summary = payload?.summary?.trim();
    if (summary) {
      console.log(
        `[OffscreenAssistant] 📝 Resumen de sesión generado (${payload?.sourceLength ?? 0} -> ${summary.length} chars, fallback: ${Boolean(payload?.usedFallback)}).`,
      );
      void storage
        .set(ASSISTANT_SESSION_STORAGE_KEY, {
          summary,
          turns: [],
          updatedAt: Date.now(),
        })
        .catch(() => {
          // Ignorar errores puntuales de persistencia local
        });
    }
    const shouldRotate = Boolean(this.body?.pendingQuotaRotate);
    this.updateDisposition({
      ...(summary ? { sessionSummary: summary, conversationTurns: [], pendingSummaryInject: true } : {}),
      pendingSummarizeText: undefined,
      pendingQuotaRotate: false,
      ...(shouldRotate
        ? {
            sessionRecreateMode: 'clone',
            sessionRotateRequestId: (this.body?.sessionRotateRequestId ?? 0) + 1,
          }
        : {}),
    });
  }

  private handleSummarizerError(_signal: Signal): void {
    const shouldRotate = Boolean(this.body?.pendingQuotaRotate);
    this.updateDisposition({
      pendingSummarizeText: undefined,
      pendingQuotaRotate: false,
      ...(shouldRotate
        ? {
            sessionRecreateMode: 'clone',
            sessionRotateRequestId: (this.body?.sessionRotateRequestId ?? 0) + 1,
          }
        : {}),
    });
  }

  @onStorageChanged<boolean | { exploring?: boolean }>('navigation.exploring')
  private handleNavigationExploringChanged(signal: Signal<boolean | { exploring?: boolean }>): void {
    const wasExploring = Boolean(this.body?.isExploring);
    const raw = signal?.value;
    const isExploring = typeof raw === 'object' && raw !== null ? Boolean(raw.exploring) : Boolean(raw);
    if (wasExploring !== isExploring) {
      console.log('[OffscreenAssistant] 🧭 Modo exploración actualizado desde Session Storage:', isExploring);
      if (!wasExploring && isExploring) {
        console.log(
          '[OffscreenAssistant] 🔄 Transición Setup -> Exploración: destruyendo sesión de Setup y creando sesión limpia de Exploración...',
        );
        this.updateDisposition({
          isExploring,
          systemInstruction: this.resolveSystemInstruction(this.body?.listenLanguage, { includeTools: true }),
          sessionRecreateMode: 'reset',
          sessionRotateRequestId: (this.body?.sessionRotateRequestId ?? 0) + 1,
        });
      } else {
        this.updateDisposition({ isExploring });
      }
    }
  }

  private formatLinkHost(href?: string): string {
    let host = '';
    if (href && this.isHttpUrl(href)) {
      try {
        host = new URL(href).hostname.replace(/^www\./i, '');
      } catch {
        host = '';
      }
    }
    return host;
  }

  private buildNavigationFeedbackPrompt(payload: NavigationPageReadyPayload): string {
    const isSearchEngine = /https?:\/\/(?:www\.)?(?:google\.|bing\.|duckduckgo\.|search\.yahoo\.)/i.test(
      payload.url,
    );
    const sections: string[] = [
      `[RESULTADO DE NAVEGACIÓN COMPLETADO]: Se ha cargado la página "${payload.title || 'Sin título'}" (${payload.url}).`,
    ];

    if (payload.intent?.intencion) {
      sections.push(`Intención atendida: ${payload.intent.intencion} (Propósito: ${payload.intent.proposito}).`);
    }

    if (payload.texts && payload.texts.length > 0) {
      sections.push(`Textos principales visibles:\n- ${payload.texts.slice(0, 5).join('\n- ')}`);
    }

    if (payload.forms && payload.forms.length > 0 && !isSearchEngine) {
      const formsList = payload.forms.slice(0, 6).map((f) => {
        const desc = f.label || f.placeholder || f.name || f.id || 'campo';
        const opts = f.options && f.options.length > 0 ? ` [opciones: ${f.options.slice(0, 5).join(', ')}]` : '';
        return `${desc} (${f.type ?? 'text'})${opts}`;
      });
      sections.push(`Formularios y campos disponibles:\n- ${formsList.join('\n- ')}`);
    }

    if (payload.links && payload.links.length > 0) {
      const linksList = payload.links
        .slice(0, 8)
        .map((l) => {
          const text = l.text?.trim();
          if (!text) return '';
          const host = this.formatLinkHost(l.href);
          return host && isSearchEngine ? `${text} (${host})` : text;
        })
        .filter(Boolean);
      if (linksList.length > 0) {
        sections.push(
          isSearchEngine
            ? `Resultados reales visibles en el buscador:\n- ${linksList.join('\n- ')}`
            : `Enlaces visibles destacados: ${linksList.join(' | ')}`,
        );
      }
    }

    if (payload.clickable && payload.clickable.length > 0 && !isSearchEngine) {
      const buttonsList = payload.clickable.slice(0, 6).filter(Boolean);
      if (buttonsList.length > 0) {
        sections.push(`Botones o controles interactivos: ${buttonsList.join(' | ')}`);
      }
    }

    if (payload.images && payload.images.length > 0 && !isSearchEngine) {
      const imagesList = payload.images.slice(0, 4).map((img) => img.alt).filter(Boolean);
      if (imagesList.length > 0) {
        sections.push(`Imágenes visibles: ${imagesList.join(' | ')}`);
      }
    }

    if (payload.listings && payload.listings.length > 0) {
      const listingsList = payload.listings
        .slice(0, 4)
        .map((l, i) => `${i + 1}. ${l.title}${l.price ? ` (${l.price})` : ''}${l.details ? ` - ${l.details}` : ''}`);
      sections.push(`Resultados o listados en pantalla:\n${listingsList.join('\n')}`);
    }

    sections.push(
      isSearchEngine
        ? 'INSTRUCCIÓN (ESTÁS EN RESULTADOS DE BUSCADOR, AÚN NO DENTRO DE UN PORTAL): Resume brevemente los resultados reales que aparecen arriba nombrando LITERALMENTE al menos dos portales o titulares visibles en la lista superior (ej. idealista.com, fotocasa.es, pisos.com), sin mencionar ninguno que no figure arriba. NO ofrezcas filtros de portal todavía porque sigues en el buscador: pregunta al usuario en cuál de esos resultados visibles quiere entrar ahora. En "chat", escribe siempre todas las cantidades y precios en dígitos (ej. 4 habitaciones, 350.000 €), nunca con letra, y deja "navigation_intent": null.'
        : 'INSTRUCCIÓN: Explica brevemente al usuario qué acaba de cargarse y cita ÚNICAMENTE títulos, formularios, precios o cifras textuales visibles en esta pantalla (TERMINANTEMENTE PROHIBIDO inventar precios, importes o propiedades que no aparezcan arriba). Pregunta qué quiere revisar, filtrar o abrir aquí. En "chat", escribe siempre todas las cantidades y precios en dígitos (ej. 4 habitaciones, 350.000 €), nunca con letra, y deja "navigation_intent": null.',
    );

    return sections.join('\n\n');
  }

  @onStorageChanged<NavigationPageReadyPayload>('navigation.page-ready')
  private handleNavigationPageReadyChanged(signal: Signal<NavigationPageReadyPayload>): void {
    const payload = signal?.value;
    if (payload?.url && this.isHttpUrl(payload.url)) {
      const signature = `${payload.url}|${payload.timestamp}|${payload.intent?.intencion ?? ''}`;
      if (signature !== this.body?.lastNavigationPageReadySignature) {
        const isSpeakingOrThinking =
          this.body?.status === 'speaking' ||
          this.body?.status === 'thinking';

        if (isSpeakingOrThinking) {
          console.log('[OffscreenAssistant] ⏳ navigation.page-ready encolado hasta que finalice el habla actual:', payload.url);
          this.updateDisposition({
            pendingNavigationFeedback: payload,
            lastNavigationPageReadySignature: signature,
          });
        } else {
          console.log('[OffscreenAssistant] 📣 navigation.page-ready recibido con asistente libre. Iniciando resumen hablado:', payload.url);
          const feedbackPrompt = this.buildNavigationFeedbackPrompt(payload);
          this.updateDisposition({
            status: 'thinking',
            isFeedbackTurn: true,
            pendingNavigationFeedback: null,
            lastNavigationPageReadySignature: signature,
            thoughtPrompt: feedbackPrompt,
            thinkRequestId: (this.body?.thinkRequestId ?? 0) + 1,
          });
        }
      }
    }
  }

  @onStorageChanged<NavigationSession>('navigation.session')
  private handleNavigationSessionStorageChanged(signal: Signal<NavigationSession>): void {
    const session = signal?.value;
    const url = session?.currentUrl ?? '';
    if (this.isHttpUrl(url)) {
      const urlChanged = url !== (this.body?.navigationSession?.currentUrl ?? '');
      this.updateDisposition({
        navigationSession: session,
        ...(urlChanged ? { pageActionCatalog: undefined, lastPageCatalogSignature: undefined } : {}),
      });
    }
  }
}

export default OffscreenAssistantUca;
