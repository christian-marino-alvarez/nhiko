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
import type { LlmStreamedResult } from '@nhiko/uca-llm/types';
import { OffscreenHearingUca } from '@nhiko/uca-hearing/engine/offscreen';
import { SignalType as HearingSignalType } from '@nhiko/uca-hearing/constants';
import type {
  HearingStreamResult,
  TranscriptDelta,
} from '@nhiko/uca-hearing/types';
import { OffscreenVoiceUca } from '@nhiko/uca-voice/engine/offscreen';
import { SignalType as VoiceSignalType } from '@nhiko/uca-voice/constants';
import { SignalType as NavigationSignalType, type NavigationSession } from '@nhiko/uca-navigation/types';
import { OffscreenDom } from '@nhiko/capability-dom/engine/offscreen';
import {
  formatPageCatalogForPrompt,
  type PageActionCatalog,
} from '@nhiko/capability-dom/schema';
import { AssistantUca as BaseAssistantUca } from './index.mjs';
import {
  SignalType,
  DataType,
  DEFAULT_ASSISTANT_TEMPERATURE,
  DEFAULT_ASSISTANT_TOP_K,
  resolveSystemInstruction,
} from '../constants.mjs';
import {
  assistantResponseSchema,
  assistantSpeakPayloadSchema,
  ASSISTANT_RESPONSE_JSON_SCHEMA,
  resolveContextualSystemInstruction,
} from '../schema.mjs';
import type {
  AssistantConfigurePayload,
  AssistantDownloadPayload,
  AssistantPreparePayload,
  AssistantListenPayload,
  AssistantThinkPayload,
  AssistantSpeakPayload,
  AssistantCallResult,
} from '../types.mjs';

/**
 * Poda dinámicamente prefijos de saludo redundantes ("Hola, soy Niko...") cuando la presentación
 * ya ha ocurrido previamente en la sesión, evitando el efecto de repetición compulsiva (greeting contagion).
 */
function createAntiGreetingTransformStream(): TransformStream<string, string> {
  let isHead = true;
  let headBuffer = '';
  const GREETING_PREFIX_REGEX =
    /^(?:¡?Hola[!.,]?\s*(?:(?:Soy|soy)\s+Ni[kc]o[,.]?\s*(?:y\s+)?)?|(?:Soy|soy)\s+Ni[kc]o[,.]?\s*(?:y\s+)?)/u;

  return new TransformStream<string, string>({
    transform(chunk, controller) {
      if (!isHead) {
        controller.enqueue(chunk);
        return;
      }
      headBuffer += chunk;
      if (headBuffer.length >= 35 || /[.!?\n]/.test(headBuffer)) {
        isHead = false;
        const cleaned = headBuffer.replace(GREETING_PREFIX_REGEX, '');
        const trimmedLeading = cleaned.replace(/^\s*(?:y\s+)?/i, '');
        const capitalized =
          trimmedLeading.length > 0
            ? trimmedLeading.charAt(0).toUpperCase() + trimmedLeading.slice(1)
            : trimmedLeading;
        if (capitalized) {
          controller.enqueue(capitalized);
        }
        headBuffer = '';
      }
    },
    flush(controller) {
      if (headBuffer) {
        const cleaned = headBuffer
          .replace(GREETING_PREFIX_REGEX, '')
          .replace(/^\s*(?:y\s+)?/i, '');
        const capitalized =
          cleaned.length > 0
            ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1)
            : cleaned;
        if (capitalized) {
          controller.enqueue(capitalized);
        }
      }
    },
  });
}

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
      VoiceSignalType.SPEAKING,
      VoiceSignalType.SPOKEN,
      VoiceSignalType.ERROR,
    ],
    inputs: [
      ...((BaseAssistantUca.disposition.inputs as any[]).filter(
        (input) =>
          input.signal !== LlmSignalType.STREAMED &&
          input.signal !== LlmSignalType.RESPONSE &&
          input.signal !== SignalType.RESPONSE &&
          input.signal !== SignalType.SPEAK,
      ) ?? []),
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
    ],
  };

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(Communication, { source: `${this.id}:${Communication.__ID__}` }),
      this.addToCatalog(OffscreenLlmUca, { source: `${this.id}:${OffscreenLlmUca.__ID__}` }),
      this.addToCatalog(OffscreenHearingUca, { source: `${this.id}:${OffscreenHearingUca.__ID__}` }),
      this.addToCatalog(OffscreenVoiceUca, { source: `${this.id}:${OffscreenVoiceUca.__ID__}` }),
      this.addToCatalog(OffscreenDom, { source: `${this.id}:${OffscreenDom.__ID__}` }),
    ];
  }

  constructor(id: string = OffscreenAssistantUca.__ID__) {
    super(id);
  }

  private handleCommunicationChanged(signal: Signal): void {
    this.handleStorageCheckSuitability(signal);
    this.handleStorageConfigure(signal as any);
    this.handleStorageDownload(signal as any);
    this.handleStoragePrepare(signal as any);
    this.handleStorageListen(signal as any);
    this.handleStorageThink(signal as any);
    this.handleStorageSpeak(signal as any);
    this.handleStorageNavigationSession(signal as any);
  }

  @onStorageChanged(SignalType.CHECK_SUITABILITY)
  private handleStorageCheckSuitability(signal: Signal): void {
    console.log('[OffscreenAssistant] Solicitud de verificación de viabilidad recibida desde Pages');
    (this as any).handleCheckSuitability(signal);
    this.pulse(CommunicationSignalType.SET, {
      event: SignalType.SUITABILITY,
      value: this.body?.suitability,
    });
  }

  @onStorageChanged<AssistantConfigurePayload>(SignalType.CONFIGURE)
  private handleStorageConfigure(signal: Signal<AssistantConfigurePayload>): void {
    const value = signal.value;
    console.log('[OffscreenAssistant] Configuración recibida desde Pages:', value);
    this.updateDisposition({
      status: 'downloading',
      configuredVoiceLanguage: undefined,
      listenLanguage: value?.language ?? this.body?.listenLanguage ?? 'es-ES',
    });
    (this as any).handleConfigure({ ...signal, value });
    this.pulse(CommunicationSignalType.SET, {
      event: SignalType.AVAILABLE,
      value: {
        available: true,
        status: 'available',
        isLocalFeasible: true,
      },
    });
  }

  @onStorageChanged<AssistantDownloadPayload>(SignalType.DOWNLOAD)
  private handleStorageDownload(signal: Signal<AssistantDownloadPayload>): void {
    const value = signal.value;
    console.log('[OffscreenAssistant] Comando de descarga recibido desde Pages:', value);
    this.updateDisposition({
      status: 'downloading',
    });
    (this as any).handleDownload({ ...signal, value });
  }

  @onStorageChanged<AssistantPreparePayload>(SignalType.PREPARE)
  private handleStoragePrepare(signal: Signal<AssistantPreparePayload>): void {
    const value = signal.value;
    console.log('[OffscreenAssistant] Comando de preparación recibido desde Pages:', value);
    (this as any).handlePrepare({ ...signal, value });
  }

  @onStorageChanged<AssistantListenPayload>(SignalType.LISTEN)
  private handleStorageListen(signal: Signal<AssistantListenPayload>): void {
    const value = signal.value;
    console.log('[OffscreenAssistant] Comando listen recibido desde Pages:', value);
    (this as any).handleListen({ ...signal, value });
    if (!this.body?.hasIntroduced) {
      this.updateDisposition({ hasIntroduced: true });
    }
    this.pulse(HearingSignalType.START, {
      lang: value?.language ?? 'es-ES',
      continuous: value?.continuous ?? true,
      deviceId: value?.deviceId,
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

  @onStorageChanged<NavigationSession>(NavigationSignalType.SESSION)
  private handleStorageNavigationSession(signal: Signal<NavigationSession>): void {
    const value = signal.value;
    if (!value) return;
    console.log('[OffscreenAssistant] 🧭 Sesión de navegación recibida:', value);
    this.updateDisposition({
      navigationSession: value,
    });
  }

  protected override handleSpeak(signal: Signal): void {
    const payload = this.extractPayload<AssistantSpeakPayload>(signal.value);
    const text = payload?.text;
    if (!text?.trim()) return;

    this.updateDisposition({
      status: 'speaking',
      speechText: text,
    });
    this.pulse(VoiceSignalType.SPEAK, { text });
  }

  protected override handleThink(signal: Signal): void {
    const payload = this.extractPayload<AssistantThinkPayload>(signal.value);
    const promptText = payload?.prompt ?? '';
    this.updateDisposition({
      status: 'thinking',
      thoughtPrompt: promptText,
    });
    const stream = new ReadableStream<{ isFinal: boolean; delta: string; accumulated?: string }>({
      start(controller) {
        controller.enqueue({
          isFinal: true,
          delta: promptText,
          accumulated: promptText,
        });
        controller.close();
      },
    });

    this.pulse(LlmSignalType.STREAM, {
      stream,
      intent: LlmIntent.CONVERSATIONAL,
      systemInstruction: this.resolveContextualSystemInstruction(),
      initialPrompts: this.body?.initialPrompts,
      language: this.body?.listenLanguage,
      temperature: DEFAULT_ASSISTANT_TEMPERATURE,
      topK: DEFAULT_ASSISTANT_TOP_K,
      responseConstraint: ASSISTANT_RESPONSE_JSON_SCHEMA,
      omitResponseConstraintInput: true,
    });
  }

  private resolveContextualSystemInstruction(): string {
    const base =
      this.body?.systemInstruction ?? resolveSystemInstruction(this.body?.listenLanguage);
    return resolveContextualSystemInstruction({
      baseInstruction: base,
      navigationSession: this.body?.navigationSession,
      hasIntroduced: this.body?.hasIntroduced,
    });
  }

  private handleHearingStream(signal: Signal): void {
    const payload = signal.value as HearingStreamResult | undefined;
    const stream = payload?.stream as ReadableStream<TranscriptDelta> | undefined;
    if (!stream) return;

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
    const [llmStream, uiStream] = inspectedStream.tee();

    // Pulso 1: Despachar stream de audio hacia LlmUca para inferencia conversacional
    this.pulse(LlmSignalType.STREAM, {
      stream: llmStream,
      intent: LlmIntent.CONVERSATIONAL,
      systemInstruction: this.resolveContextualSystemInstruction(),
      initialPrompts: this.body?.initialPrompts,
      language: this.body?.listenLanguage,
      temperature: DEFAULT_ASSISTANT_TEMPERATURE,
      topK: DEFAULT_ASSISTANT_TOP_K,
      responseConstraint: ASSISTANT_RESPONSE_JSON_SCHEMA,
      omitResponseConstraintInput: true,
    });

    // Pulso 2: Compartir stream de transcripción en tiempo real hacia Document PiP / UI vía Communication
    this.pulse(CommunicationSignalType.SET, {
      event: 'assistant.transcript',
      stream: uiStream,
    });
  }

  /**
   * Barge-in recibido dentro del stream de SpeechRecognition (`TranscriptDelta.bargeIn`):
   * actualiza disposition para que los decoradores reactivos detengan la locución física.
   */
  private interruptAssistantSpeech(chunk: TranscriptDelta): void {
    const isSpeaking = this.body?.status === 'speaking';
    if (!isSpeaking) {
      return;
    }

    console.log('[OffscreenAssistant] ⚡ BARGE-IN recibido en stream:', chunk.preview || chunk.delta);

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
      activeStreamAbortController: null,
    });
  }

  private handleOffscreenLlmStreamed(signal: Signal): void {
    const payload = this.extractPayload<LlmStreamedResult>(signal.value);
    if (!payload?.stream) return;

    // Si StreamTransformer ya demultiplexó speech y chat, se usan directamente;
    // de lo contrario (texto plano / passthrough), se utiliza un tee() limpio.
    const [rawSpeech, rawChat] =
      payload.speechStream && payload.chatStream
        ? [payload.speechStream, payload.chatStream]
        : payload.stream.tee();

    // Filtro léxico anti-greeting: si ya hubo presentación previa, podar cualquier saludo inicial redundante ("Hola, soy Niko...")
    const speechStream = this.body?.hasIntroduced
      ? rawSpeech.pipeThrough(createAntiGreetingTransformStream())
      : rawSpeech;
    const chatStream = this.body?.hasIntroduced
      ? rawChat.pipeThrough(createAntiGreetingTransformStream())
      : rawChat;

    // Bifurcar speechStream:
    // 1) rama para síntesis física en Voice UCA
    // 2) rama para alimentar el filtro léxico de eco y la puerta Half-Duplex en Hearing UCA
    // 3) rama para transporte cruzado hacia Session Storage (Communication) para Document PiP y UI
    const [voiceStream, remainingSpeech] = speechStream.tee();
    const [hearingStream, pipStream] = remainingSpeech.tee();

    this.updateDisposition({
      interrupted: false,
      speechText: undefined,
    });

    // Pulso 1: Stream de habla hacia Voice UCA para síntesis física en su propio dominio
    this.pulse(VoiceSignalType.STREAM, {
      stream: voiceStream,
    });

    // Pulso 2: Stream de transcripción oral reproducida hacia Communication para Document PiP y UI
    this.pulse(CommunicationSignalType.SET, {
      event: 'assistant.stream',
      stream: pipStream,
    });

    // Pulso 3: Canalizar stream de locución hacia Hearing UCA para filtro de eco léxico y puerta Half-Duplex
    this.pulse(HearingSignalType.FEED_STREAM, {
      stream: hearingStream,
    });
  }

  @onDispositionEqual('status', 'speaking')
  private onOffscreenStatusSpeaking(): void {
    if (this.body?.speechText) {
      this.pulse(HearingSignalType.FEED_SPOKEN, {
        isSpeaking: true,
        text: this.body.speechText,
      });
    }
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

  private handleVoiceSpoken(_signal: Signal): void {
    console.log('[OffscreenAssistant] 🗣️ Locución completada por Voice UCA. Sincronizando disposition...');
    this.updateDisposition({
      status: 'listening',
      hasIntroduced: true,
      interrupted: false,
      speechText: undefined,
      spokenTimestamp: Date.now(),
    });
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

  @onDispositionChanged<AssistantCallResult | undefined>('lastCall')
  private onOffscreenLastCallChanged(call: AssistantCallResult | undefined): void {
    if (!call) return;
    console.log('[OffscreenAssistant] 📡 Puenteando assistant.call hacia Communication:', call);
    this.pulse(CommunicationSignalType.SET, {
      event: SignalType.CALL,
      value: {
        tool: call.tool,
        arguments: call.arguments,
        callId: call.callId,
      },
    });
  }

  @onDispositionChanged<string>('lastVoiceError')
  private onOffscreenVoiceErrorChanged(error: string): void {
    this.pulse(CommunicationSignalType.SET, {
      event: SignalType.SPOKEN,
      value: { status: 'error', error, timestamp: Date.now() },
    });
  }

  @onDispositionEqual('status', 'listening')
  private onOffscreenStatusListening(): void {
    this.pulse(HearingSignalType.FEED_SPOKEN, {
      isSpeaking: false,
    });
  }

  @onDispositionEqual('status', 'downloading')
  private onOffscreenStatusDownloading(): void {
    const lang = this.body?.listenLanguage ?? 'es-ES';
    if (this.body?.configuredVoiceLanguage === lang) {
      return;
    }
    console.log(
      '[OffscreenAssistant] 🎙️ Precalentando voz interna de Assistant en paralelo durante descarga de modelo para idioma:',
      lang
    );
    this.updateDisposition({
      configuredVoiceLanguage: lang,
    });
    this.pulse(VoiceSignalType.SETUP, {
      lang,
    });
  }

  @onDispositionEqual('status', 'preparing')
  private onOffscreenStatusPreparing(): void {
    const lang = this.body?.listenLanguage ?? 'es-ES';
    if (this.body?.configuredVoiceLanguage === lang) {
      return;
    }
    console.log(
      '[OffscreenAssistant] 🎙️ Preparando voz interna autónoma de Assistant en paralelo durante preparación para idioma:',
      lang
    );
    this.updateDisposition({
      configuredVoiceLanguage: lang,
    });
    this.pulse(VoiceSignalType.SETUP, {
      lang,
    });
  }

  @onDispositionEqual('status', 'ready')
  private onOffscreenStatusReady(): void {
    const lang = this.body?.listenLanguage ?? 'es-ES';
    if (this.body?.configuredVoiceLanguage === lang) {
      return;
    }
    console.log(
      '[OffscreenAssistant] 🎙️ Asistente preparado. Configurando voz interna autónoma de Assistant para idioma:',
      lang
    );
    this.updateDisposition({
      configuredVoiceLanguage: lang,
    });
    this.pulse(VoiceSignalType.SETUP, {
      lang,
    });
  }

  @onDispositionChanged<string>('listenLanguage')
  private onOffscreenListenLanguageChanged(lang: string): void {
    if (!lang || this.body?.configuredVoiceLanguage === lang) return;
    console.log(
      '[OffscreenAssistant] 🎙️ Idioma actualizado. Reconfigurando voz interna de Assistant para idioma:',
      lang
    );
    this.updateDisposition({
      configuredVoiceLanguage: lang,
    });
    this.pulse(VoiceSignalType.SETUP, {
      lang,
    });
  }

  @onStorageChanged<NavigationSession>('navigation.session')
  private handleNavigationSessionChanged(signal: Signal<NavigationSession>): void {
    const session = signal?.value;
    if (!session) return;
    console.log('[OffscreenAssistant] 🧭 Contexto de navegación recibido de Session Storage:', session.currentUrl, session.title, {
      openTabs: session.openTabs?.length ?? 0,
      managedWindows: session.managedWindows?.length ?? 0,
    });

    const relevantTabs = session.openTabs?.filter(
      (t) => t.url && !t.url.startsWith('chrome://')
    );
    let tabsSummary: string | undefined;
    if (relevantTabs && relevantTabs.length > 0) {
      tabsSummary = relevantTabs
        .slice(0, 10)
        .map((t) => {
          const isNhiko = Boolean(t.url?.includes('app/pages/index.html') || t.title?.includes('Nhiko'));
          const name = isNhiko ? 'Nhiko (esta aplicación/conversación)' : (t.title || 'Sin título');
          return `ID ${t.id}${t.active ? ' [activa]' : ''}: "${name}" (${t.url})`;
        })
        .join('; ');
    }

    this.updateDisposition({
      ...(session.currentUrl ? { navigationUrl: session.currentUrl } : {}),
      navigationSession: session,
      ...(tabsSummary !== undefined && tabsSummary !== this.body?.lastInjectedTabsSummary
        ? { lastInjectedTabsSummary: tabsSummary }
        : {}),
      ...(session.currentUrl
        ? {
            navigatedResult: {
              url: session.currentUrl,
              title: session.title,
              status: session.status === 'ready' ? 'navigated' : 'navigating',
            },
          }
        : {}),
    });
  }

  @onDispositionChanged<string | undefined>('lastInjectedTabsSummary')
  private onOffscreenLastInjectedTabsSummaryChanged(summary: string | undefined): void {
    if (!summary) return;
    const note = `[Navegador: Pestañas abiertas en el navegador: ${summary}]`;
    console.log('[OffscreenAssistant] 📝 Inyectando resumen situacional de pestañas abiertas a LLM:', note);
    this.pulse(LlmSignalType.STREAM, {
      stream: new ReadableStream({
        start(controller) {
          controller.enqueue({ isFinal: false, delta: note });
          controller.close();
        },
      }),
    });
  }

  @onDispositionChanged<string | undefined>('navigationUrl')
  private onOffscreenNavigationUrlChanged(url: string | undefined): void {
    if (!url) return;
    const title = this.body?.navigatedResult?.title || '';
    const openTabs = this.body?.navigationSession?.openTabs;
    const tabsCount = openTabs?.filter((t) => t.url && !t.url.startsWith('chrome://'))?.length ?? 0;
    const note = `[Navegador: página activa ${title ? `"${title}" ` : ''}(${url})${tabsCount > 1 ? ` | ${tabsCount} pestañas abiertas en el navegador` : ''}]`;
    console.log('[OffscreenAssistant] 📝 Inyectando append de contexto de navegación a LLM:', note);
    this.pulse(LlmSignalType.STREAM, {
      stream: new ReadableStream({
        start(controller) {
          controller.enqueue({ isFinal: false, delta: note });
          controller.close();
        },
      }),
    });
  }

  @onStorageChanged<PageActionCatalog>('dom.actions')
  private handleDomActionsChanged(signal: Signal<PageActionCatalog>): void {
    const catalog = signal?.value;
    if (!catalog?.url) return;
    console.log('[OffscreenAssistant] 🎯 Catálogo de acciones de página recibido de Session Storage:', catalog.url, {
      clickable: catalog.clickable?.length ?? 0,
      fillable: catalog.fillable?.length ?? 0,
      filters: catalog.filters?.length ?? 0,
      listings: catalog.listings?.length ?? 0,
    });
    this.updateDisposition({
      pageActionCatalog: catalog,
    });
  }

  @onDispositionChanged<PageActionCatalog | undefined>('pageActionCatalog')
  private onOffscreenPageActionCatalogChanged(catalog: PageActionCatalog | undefined): void {
    if (!catalog) return;
    const formatted = formatPageCatalogForPrompt(catalog);
    console.log('[OffscreenAssistant] 📝 Inyectando catálogo de acciones de página al LLM:', formatted);
    this.pulse(LlmSignalType.STREAM, {
      stream: new ReadableStream({
        start(controller) {
          controller.enqueue({ isFinal: false, delta: `\n${formatted}` });
          controller.close();
        },
      }),
    });
  }
}

export default OffscreenAssistantUca;
