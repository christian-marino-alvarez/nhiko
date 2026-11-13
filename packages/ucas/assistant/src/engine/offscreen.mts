import {
  type Cooky,
  type Signal,
  onDispositionEqual,
  onDispositionChanged,
  onDispositionPresent,
} from '@christian-marino-alvarez/uca-core';
import {
  Communication,
  SignalType as CommunicationSignalType,
  DataType as CommunicationDataType,
} from '@nhiko/capability-communication/engine/offscreen';
import { onStorageChanged } from '@nhiko/capability-communication/decorators';
import { OffscreenHearingUca } from '@nhiko/uca-hearing/engine/offscreen';
import { SignalType as HearingSignalType } from '@nhiko/uca-hearing/constants';
import type {
  HearingStreamResult,
  TranscriptDelta,
} from '@nhiko/uca-hearing/types';
import { OffscreenVoiceUca } from '@nhiko/uca-voice/engine/offscreen';
import { SignalType as VoiceSignalType } from '@nhiko/uca-voice/constants';
import {
  SignalType as NavigationSignalType,
  type NavigationSession,
} from '@nhiko/uca-navigation/types';
import { OffscreenDom } from '@nhiko/capability-dom/engine/offscreen';
import {
  formatPageCatalogForPrompt,
  type PageActionCatalog,
} from '@nhiko/capability-dom/schema';
import { OffscreenBrainUca } from '@nhiko/uca-brain/engine/offscreen';
import { BrainSignalType } from '@nhiko/uca-brain/constants';
import type { BrainStreamedResult } from '@nhiko/uca-brain/types';
import { OffscreenReflexUca } from '@nhiko/uca-reflex/engine/offscreen';
import { ReflexSignalType } from '@nhiko/uca-reflex/constants';
import type { ReflexStreamedResult } from '@nhiko/uca-reflex/types';
import { AssistantUca as BaseAssistantUca } from './index.mjs';
import {
  SignalType,
  DataType,
  resolveSystemInstruction,
  isStopIntent,
  resolveStopAckMessage,
  INFERENCE_BASE_LATENCY_MS,
  INFERENCE_PREFILL_MS_PER_TOKEN,
  INFERENCE_DECODE_MS_PER_TOKEN,
  INFERENCE_TOKENS_FOR_FIRST_AUDIO_PHRASE,
  INFERENCE_CONVERSATIONAL_LATENCY_TOLERANCE_MS,
  INFERENCE_FAST_PATH_MAX_INPUT_TOKENS,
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
  resolveContextualSystemInstruction,
} from '../schema.mjs';
import type {
  AssistantConfigurePayload,
  AssistantCheckSuitabilityPayload,
  AssistantDownloadPayload,
  AssistantPreparePayload,
  AssistantListenPayload,
  AssistantThinkPayload,
  AssistantSpeakPayload,
  AssistantCallResult,
  AssistantSuitabilityResult,
} from '../types.mjs';

function extractActionAndContext(promptText: string): { action: string; context: string } {
  let action = '';
  let context = '';

  const jsonBlockMatch =
    promptText.match(/ACCIÓN DEL USUARIO Y CONTEXTO:\s*(\{[\s\S]*?\})\s*(?:\n\n|\n[A-Z]|$)/i) ??
    promptText.match(/(\{[\s\S]*?"action"[\s\S]*?"context"[\s\S]*?\})/i);

  if (jsonBlockMatch?.[1]) {
    try {
      const parsed = JSON.parse(jsonBlockMatch[1]);
      if (typeof parsed?.action === 'string') action = parsed.action;
      if (typeof parsed?.context === 'string') context = parsed.context;
    } catch {
      // Ignorar error de parseo y continuar con fallback
    }
  }

  if (!context) {
    const contextMatch = promptText.match(/"context"\s*:\s*"([^"\\]*(?:\\.[^"\\]*)*)"/);
    if (contextMatch?.[1]) {
      try {
        context = JSON.parse(`"${contextMatch[1]}"`);
      } catch {
        context = contextMatch[1].replace(/\\"/g, '"');
      }
    }
  }

  if (!action) {
    const actionMatch = promptText.match(/"action"\s*:\s*"([^"\\]*(?:\\.[^"\\]*)*)"/);
    if (actionMatch?.[1]) {
      action = actionMatch[1];
    }
  }

  return { action, context };
}

function createAntiContagionTransformStream(_leadInText?: string): TransformStream<string, string> {
  let isHead = true;
  let headBuffer = '';
  const FILLER_PREFIX_REGEX =
    /^\s*(?:¡?Hola[!.,]?\s*(?:(?:Soy|soy)\s+N(?:h)?[ik]o[,.]?\s*(?:y\s+)?)?|(?:Soy|soy)\s+N(?:h)?[ik]o[,.]?\s*(?:y\s+)?|(?:Excelente|Genial|Perfecto|Por supuesto|De acuerdo|Entendido|Claro|Muy bien)[!.,]?\s*)+/iu;

  return new TransformStream<string, string>({
    transform(chunk, controller) {
      if (!isHead) {
        controller.enqueue(chunk);
        return;
      }
      headBuffer += chunk;
      if (headBuffer.length >= 25 || /[.!?\n]/.test(headBuffer)) {
        isHead = false;
        let cleaned = headBuffer.replace(FILLER_PREFIX_REGEX, '').trimStart();
        cleaned = cleaned.replace(/^\s*(?:(?:Ya|ya)\s+(?:te\s+)?escucho[.,]?\s*|(?:Ya|ya)\s+estoy\s+listo[.,]?\s*)/i, '').trimStart();
        const capitalized =
          cleaned.length > 0
            ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1)
            : cleaned;
        if (capitalized) {
          controller.enqueue(capitalized);
        }
        headBuffer = '';
      }
    },
    flush(controller) {
      if (headBuffer) {
        let cleaned = headBuffer.replace(FILLER_PREFIX_REGEX, '').trimStart();
        cleaned = cleaned.replace(/^\s*(?:(?:Ya|ya)\s+(?:te\s+)?escucho[.,]?\s*|(?:Ya|ya)\s+estoy\s+listo[.,]?\s*)/i, '').trimStart();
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

export class OffscreenAssistantUca extends BaseAssistantUca {
  static override readonly __ID__ = 'offscreen-assistant';
  static override readonly AIM =
    'Gestionar las acciones, habla, navegación y pensamiento del asistente cognitivo en el contexto Offscreen';

  static override disposition = {
    ...BaseAssistantUca.disposition,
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
      SignalType.RESPONSE,
      CommunicationSignalType.CHANGED,
      HearingSignalType.STREAM,
      HearingSignalType.STARTED,
      HearingSignalType.STOPPED,
      HearingSignalType.ERROR,
      BrainSignalType.READY,
      BrainSignalType.PROGRESS,
      BrainSignalType.DOWNLOADED,
      BrainSignalType.STREAMED,
      BrainSignalType.RESPONSE,
      BrainSignalType.CALL,
      BrainSignalType.ERROR,
      ReflexSignalType.READY,
      ReflexSignalType.STREAMED,
      ReflexSignalType.COMPLETED,
      ReflexSignalType.ERROR,
      VoiceSignalType.SPEAKING,
      VoiceSignalType.SPOKEN,
      VoiceSignalType.ERROR,
    ],
    inputs: [
      {
        signal: SignalType.CONFIGURE,
        type: DataType.CONFIGURE_PAYLOAD,
        schema: assistantConfigurePayloadSchema,
        description: 'Verbo de entrada para configurar el asistente cognitivo',
        handler: OffscreenAssistantUca.prototype.handleConfigure,
      },
      {
        signal: SignalType.CHECK_SUITABILITY,
        type: DataType.CHECK_SUITABILITY_PAYLOAD,
        schema: assistantCheckSuitabilityPayloadSchema,
        description: 'Verbo de entrada para consultar idoneidad y viabilidad de inferencia',
        handler: OffscreenAssistantUca.prototype.handleCheckSuitability,
      },
      {
        signal: SignalType.DOWNLOAD,
        type: DataType.DOWNLOAD_PAYLOAD,
        schema: assistantDownloadPayloadSchema,
        description: 'Verbo de entrada para iniciar la descarga del modelo de lenguaje',
        handler: OffscreenAssistantUca.prototype.handleDownload,
      },
      {
        signal: SignalType.PREPARE,
        type: DataType.PREPARE_PAYLOAD,
        schema: assistantPreparePayloadSchema,
        description: 'Verbo de entrada para crear y precalentar la sesión de inferencia',
        handler: OffscreenAssistantUca.prototype.handlePrepare,
      },
      {
        signal: SignalType.SPEAK,
        type: DataType.SPEAK_PAYLOAD,
        schema: assistantSpeakPayloadSchema,
        description: 'Emitir locución discreta a Voice UCA usando lector de payload',
        handler: OffscreenAssistantUca.prototype.handleSpeak,
      },
      {
        signal: SignalType.THINK,
        type: DataType.THINK_PAYLOAD,
        schema: assistantThinkPayloadSchema,
        description: 'Verbo de entrada para procesar o razonar una consulta',
        handler: OffscreenAssistantUca.prototype.handleThink,
      },
      {
        signal: SignalType.WAIT,
        type: DataType.WAIT_PAYLOAD,
        schema: assistantWaitPayloadSchema,
        description: 'Verbo de entrada para poner al asistente en espera activa',
        handler: OffscreenAssistantUca.prototype.handleWait,
      },
      {
        signal: SignalType.TYPE,
        type: DataType.TYPE_PAYLOAD,
        schema: assistantTypePayloadSchema,
        description: 'Verbo de entrada para simular o indicar mecanografía/tipeo',
        handler: OffscreenAssistantUca.prototype.handleType,
      },
      {
        signal: SignalType.NAVIGATE,
        type: DataType.NAVIGATE_PAYLOAD,
        schema: assistantNavigatePayloadSchema,
        description: 'Verbo de entrada para ordenar una navegación web',
        handler: OffscreenAssistantUca.prototype.handleNavigate,
      },
      {
        signal: SignalType.LISTEN,
        type: DataType.LISTEN_PAYLOAD,
        schema: assistantListenPayloadSchema,
        description: 'Verbo de entrada para iniciar la escucha de voz',
        handler: OffscreenAssistantUca.prototype.handleListen,
      },
      {
        signal: SignalType.APPEND,
        type: DataType.APPEND_PAYLOAD,
        schema: assistantAppendPayloadSchema,
        description: 'Inyectar notas contextuales dinámicas de navegación o DOM a Brain',
        handler: OffscreenAssistantUca.prototype.handleAppend,
      },
      {
        signal: CommunicationSignalType.CHANGED,
        type: CommunicationDataType.CHANGED_PAYLOAD,
        description: 'Reaccionar a eventos de Session Storage sincronizados desde Pages',
        handler: OffscreenAssistantUca.prototype.handleCommunicationChanged,
      },
      {
        signal: HearingSignalType.STREAM,
        type: 'hearing.stream.result',
        description: 'Recibir flujo de transcripción continua desde Hearing UCA',
        handler: OffscreenAssistantUca.prototype.handleHearingStream,
      },
      {
        signal: VoiceSignalType.SPEAKING,
        type: 'voice.speaking.result',
        description: 'Notificación de inicio físico de reproducción de audio en DAC/altavoces',
        handler: OffscreenAssistantUca.prototype.handleVoiceSpeaking,
      },
      {
        signal: VoiceSignalType.SPOKEN,
        type: 'voice.spoken.result',
        description: 'Notificación de finalización física de reproducción de audio',
        handler: OffscreenAssistantUca.prototype.handleVoiceSpoken,
      },
      {
        signal: VoiceSignalType.ERROR,
        type: 'voice.error.result',
        description: 'Notificación de error en síntesis de voz',
        handler: OffscreenAssistantUca.prototype.handleVoiceError,
      },
      {
        signal: BrainSignalType.READY,
        type: 'brain.ready.result',
        description: 'Sesión profunda de Brain preparada y lista',
        handler: OffscreenAssistantUca.prototype.handleBrainReady,
      },
      {
        signal: BrainSignalType.PROGRESS,
        type: 'brain.progress.result',
        description: 'Progreso de descarga de Brain',
        handler: OffscreenAssistantUca.prototype.handleBrainProgress,
      },
      {
        signal: BrainSignalType.DOWNLOADED,
        type: 'brain.downloaded.result',
        description: 'Descarga de modelo completada en Brain',
        handler: OffscreenAssistantUca.prototype.handleBrainDownloaded,
      },
      {
        signal: BrainSignalType.STREAMED,
        type: 'brain.streamed.result',
        description: 'Recibir stream estructurado desde Brain UCA',
        handler: OffscreenAssistantUca.prototype.handleBrainStreamed,
      },
      {
        signal: BrainSignalType.RESPONSE,
        type: 'brain.response.result',
        description: 'Recibir respuesta completa de Brain UCA',
        handler: OffscreenAssistantUca.prototype.handleBrainResponse,
      },
      {
        signal: BrainSignalType.CALL,
        type: 'brain.call.result',
        description: 'Recibir llamada a herramienta desde Brain UCA',
        handler: OffscreenAssistantUca.prototype.handleBrainCall,
      },
      {
        signal: BrainSignalType.ERROR,
        type: 'brain.error.result',
        description: 'Notificación de error en Brain UCA',
        handler: OffscreenAssistantUca.prototype.handleBrainError,
      },
      {
        signal: ReflexSignalType.READY,
        type: 'reflex.ready.result',
        description: 'Sesión rápida de Reflex preparada y lista',
        handler: OffscreenAssistantUca.prototype.handleReflexReady,
      },
      {
        signal: ReflexSignalType.STREAMED,
        type: 'reflex.streamed.result',
        description: 'Recibir stream de coletilla desde Reflex UCA',
        handler: OffscreenAssistantUca.prototype.handleReflexStreamed,
      },
      {
        signal: ReflexSignalType.COMPLETED,
        type: 'reflex.completed.result',
        description: 'Coletilla de Reflex completada, suministrando el texto emitido',
        handler: OffscreenAssistantUca.prototype.handleReflexCompleted,
      },
      {
        signal: ReflexSignalType.ERROR,
        type: 'reflex.error.result',
        description: 'Notificación de error en Reflex UCA',
        handler: OffscreenAssistantUca.prototype.handleReflexError,
      },
    ],
    outputs: [
      ...(BaseAssistantUca.disposition.outputs ?? []),
      {
        signal: HearingSignalType.START,
        type: 'hearing.start.payload',
        description: 'Iniciar captura y reconocimiento continuo en Hearing UCA',
      },
      {
        signal: HearingSignalType.FEED_STREAM,
        type: 'hearing.feed-stream.payload',
        description: 'Alimentar stream de habla para filtro de eco en Hearing UCA',
      },
      {
        signal: HearingSignalType.FEED_SPOKEN,
        type: 'hearing.feed-spoken.payload',
        description: 'Notificar texto oral hablado para cancelador léxico en Hearing UCA',
      },
      {
        signal: VoiceSignalType.STREAM,
        type: 'voice.stream.payload',
        description: 'Canalizar flujo de texto en tiempo real hacia Voice UCA',
      },
      {
        signal: VoiceSignalType.SPEAK,
        type: 'voice.speak.payload',
        description: 'Despachar locución a Voice UCA',
      },
      {
        signal: VoiceSignalType.STOP,
        type: 'voice.stop.payload',
        description: 'Detener síntesis de voz activa en Voice UCA',
      },
      {
        signal: BrainSignalType.PREPARE,
        type: 'brain.prepare.payload',
        description: 'Preparar sesión deliberativa en Brain UCA',
      },
      {
        signal: BrainSignalType.DOWNLOAD,
        type: 'brain.download.payload',
        description: 'Iniciar descarga de modelo en Brain UCA',
      },
      {
        signal: BrainSignalType.INFER,
        type: 'brain.infer.payload',
        description: 'Despachar inferencia deliberativa profunda a Brain UCA',
      },
      {
        signal: BrainSignalType.STREAM,
        type: 'brain.stream.payload',
        description: 'Despachar stream de entrada a Brain UCA',
      },
      {
        signal: BrainSignalType.APPEND,
        type: 'brain.append.payload',
        description: 'Inyectar contexto dinámico a Brain UCA',
      },
      {
        signal: ReflexSignalType.PREPARE,
        type: 'reflex.prepare.payload',
        description: 'Preparar sesión ligera en Reflex UCA',
      },
      {
        signal: ReflexSignalType.REQUEST,
        type: 'reflex.request.payload',
        description: 'Solicitar acuse puntual inmediato a Reflex UCA',
      },
      {
        signal: VoiceSignalType.SETUP,
        type: 'voice.setup.payload',
        description: 'Configurar y precargar voz activa en Voice UCA',
      },
    ],
  };

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(Communication, { source: `${this.id}:${Communication.__ID__}` }),
      this.addToCatalog(OffscreenBrainUca, { source: `${this.id}:${OffscreenBrainUca.__ID__}` }),
      this.addToCatalog(OffscreenReflexUca, { source: `${this.id}:${OffscreenReflexUca.__ID__}` }),
      this.addToCatalog(OffscreenHearingUca, { source: `${this.id}:${OffscreenHearingUca.__ID__}` }),
      this.addToCatalog(OffscreenVoiceUca, { source: `${this.id}:${OffscreenVoiceUca.__ID__}` }),
      this.addToCatalog(OffscreenDom, { source: `${this.id}:${OffscreenDom.__ID__}` }),
    ];
  }

  constructor(id: string = OffscreenAssistantUca.__ID__) {
    super(id);
  }

  private handleCommunicationChanged(signal: Signal): void {
    this.handleCheckSuitability(signal);
    this.handleConfigure(signal);
    this.handleDownload(signal);
    this.handlePrepare(signal);
    this.handleListen(signal);
    this.handleThink(signal);
    this.handleSpeak(signal);
    this.handleOffscreenNavigationSession(signal as any);
    this.handleStorageDomActions(signal as any);
    this.handleOffscreenExploringChanged(signal as any);
  }

  @onStorageChanged<{ exploring?: boolean }>('navigation.exploring')
  private handleOffscreenExploringChanged(signal: Signal<{ exploring?: boolean }>): void {
    const payload = signal.value;
    if (payload?.exploring) {
      console.log('[OffscreenAssistant] 🚀 Modo exploración activado. Reinicializando sesión de Brain con contexto limpio (force: true)...');
      this.pulse(
        BrainSignalType.PREPARE,
        {
          language: this.body?.listenLanguage ?? 'es-ES',
          systemInstruction: this.resolveContextualSystemInstruction(),
          initialPrompts: this.body?.initialPrompts,
          force: true,
        },
        `${this.id}:${OffscreenBrainUca.__ID__}`,
      );
    }
  }

  @onStorageChanged(SignalType.CHECK_SUITABILITY)
  protected override handleCheckSuitability(_signal: Signal): void {
    const hasWebGpu = typeof navigator !== 'undefined' && 'gpu' in navigator;
    const ramGb =
      typeof navigator !== 'undefined' && 'deviceMemory' in navigator
        ? Number((navigator as any).deviceMemory)
        : 8;
    const promptApiStatus: string =
      typeof (globalThis as any).LanguageModel?.availability === 'function' ||
      typeof (globalThis as any).ai?.languageModel?.availability === 'function'
        ? 'readily'
        : 'after-download';
    const isLocalFeasible = promptApiStatus !== 'no' && (ramGb >= 4 || hasWebGpu);
    const score = isLocalFeasible ? 'ideal' : 'adequate';

    const suitabilityResult: AssistantSuitabilityResult = {
      score,
      isLocalFeasible,
      promptApiStatus,
      hasWebGpu,
      ramGb,
      freeStorageMb: 4096,
      recommendation: isLocalFeasible ? 'prompt-api' : 'remote-fallback',
    };

    console.log('[OffscreenAssistant] Solicitud de verificación de viabilidad recibida desde Pages:', suitabilityResult);
    this.updateDisposition({ suitability: suitabilityResult });
  }

  @onStorageChanged<AssistantConfigurePayload>(SignalType.CONFIGURE)
  protected override handleConfigure(signal: Signal): void {
    const payload = this.extractPayload<AssistantConfigurePayload>(signal.value);
    const effectiveLang = payload?.language ?? this.body?.listenLanguage ?? 'es-ES';
    console.log('[OffscreenAssistant] Configuración recibida:', payload);
    this.updateDisposition({
      status: 'downloading',
      configuredVoiceLanguage: undefined,
      listenLanguage: effectiveLang,
      availableResult: {
        available: true,
        status: 'available',
        isLocalFeasible: true,
      },
    });
  }

  @onStorageChanged<AssistantDownloadPayload>(SignalType.DOWNLOAD)
  protected override handleDownload(signal: Signal): void {
    const payload = this.extractPayload<AssistantDownloadPayload>(signal.value);
    console.log('[OffscreenAssistant] Comando de descarga recibido:', payload);
    this.pulse(
      BrainSignalType.DOWNLOAD,
      { model: payload?.model },
      `${this.id}:${OffscreenBrainUca.__ID__}`,
    );
  }

  @onStorageChanged<AssistantPreparePayload>(SignalType.PREPARE)
  protected override handlePrepare(signal: Signal): void {
    const payload = this.extractPayload<AssistantPreparePayload>(signal.value);
    const effectiveLang = payload?.language ?? this.body?.listenLanguage ?? 'es-ES';
    console.log('[OffscreenAssistant] Preparando sesiones cognitivas Reflex y Brain...');
    this.updateDisposition({
      status: 'preparing',
      listenLanguage: effectiveLang,
    });
  }

  @onDispositionEqual('status', 'preparing')
  private onPrepareReflex(): void {
    this.pulse(
      ReflexSignalType.PREPARE,
      { language: this.body?.listenLanguage ?? 'es-ES' },
      `${this.id}:${OffscreenReflexUca.__ID__}`,
    );
  }

  @onDispositionEqual('status', 'preparing')
  private onPrepareBrain(): void {
    this.pulse(
      BrainSignalType.PREPARE,
      {
        language: this.body?.listenLanguage ?? 'es-ES',
        systemInstruction: this.resolveContextualSystemInstruction(),
        initialPrompts: this.body?.initialPrompts,
      },
      `${this.id}:${OffscreenBrainUca.__ID__}`,
    );
  }

  @onDispositionEqual('status', 'waiting')
  private onWaitingVoiceSetup(): void {
    this.pulse(
      VoiceSignalType.SETUP,
      { lang: this.body?.listenLanguage ?? 'es-ES' },
      `${this.id}:${OffscreenVoiceUca.__ID__}`,
    );
  }

  @onDispositionEqual('status', 'preparing')
  private onPrepareVoice(): void {
    this.pulse(
      VoiceSignalType.SETUP,
      { lang: this.body?.listenLanguage ?? 'es-ES' },
      `${this.id}:${OffscreenVoiceUca.__ID__}`,
    );
  }

  @onStorageChanged<AssistantListenPayload>(SignalType.LISTEN)
  protected override handleListen(signal: Signal): void {
    const payload = this.extractPayload<AssistantListenPayload>(signal.value);
    const lang = payload?.language ?? this.body?.listenLanguage ?? 'es-ES';
    console.log('[OffscreenAssistant] Comando listen recibido:', payload);
    this.updateDisposition({
      status: 'listening',
      listeningEnabled: true,
      listenLanguage: lang,
      listenContinuous: payload?.continuous ?? true,
      hasIntroduced: true,
    });
  }

  @onDispositionEqual('status', 'listening')
  private onOffscreenStatusListening(): void {
    this.pulse(HearingSignalType.START, {
      lang: this.body?.listenLanguage ?? 'es-ES',
      continuous: this.body?.listenContinuous ?? true,
    });
  }

  @onStorageChanged<AssistantSpeakPayload>(SignalType.SPEAK)
  protected override handleSpeak(signal: Signal): void {
    const payload = this.extractPayload<AssistantSpeakPayload>(signal.value);
    const text = payload?.text;
    if (text?.trim()) {
      this.updateDisposition({
        status: 'speaking',
        speechText: text,
      });
    }
  }

  @onDispositionPresent<string>('speechText')
  private onSpeechTextPresent(text: string): void {
    this.pulse(VoiceSignalType.SPEAK, { text });
  }

  @onStorageChanged<NavigationSession>(NavigationSignalType.SESSION)
  private handleOffscreenNavigationSession(signal: Signal<NavigationSession>): void {
    const session = signal.value;
    if (session) {
      console.log('[OffscreenAssistant] 🧭 Sesión de navegación recibida:', session);
      const isFinishingNavigation = this.body?.status === 'navigating' && session.status === 'ready';
      const activeTab = session.openTabs?.find((t) => t.id === session.tabId || t.active);
      this.updateDisposition({
        navigationSession: session,
        ...(isFinishingNavigation && session.currentUrl
          ? {
              status: 'ready',
              navigatedResult: {
                url: session.currentUrl,
                title: activeTab?.title,
                status: 'navigated',
              },
            }
          : {}),
      });
    }
  }

  /**
   * Evalúa de forma puramente agnóstica la carga computacional y latencia esperada de la inferencia (Sistema 2 vs Sistema 1).
   * Modela el tiempo de procesamiento de entrada (prefill) y la proyección de decodificación de la respuesta
   * para determinar si el tiempo estimado hasta el primer audio reproducible supera el umbral conversacional (~450 ms).
   */
  private calculatePromptWeight(promptText: string): {
    isHeavy: boolean;
    weight: number;
    estimatedLatencyMs: number;
    inputTokens: number;
    estimatedOutputTokens: number;
  } {
    const trimmed = promptText.trim();
    let result = {
      isHeavy: false,
      weight: 0,
      estimatedLatencyMs: 0,
      inputTokens: 0,
      estimatedOutputTokens: 0,
    };

    if (trimmed.length > 0) {
      // 1. Estimación agnóstica de tokens de entrada (heurística bimodal caracteres / palabras para SLM multilingüe)
      const words = trimmed.split(/\s+/).filter(Boolean).length;
      const charTokens = Math.ceil(trimmed.length / 3.8);
      const wordTokens = Math.ceil(words * 1.3);
      const inputTokens = Math.max(1, Math.round((charTokens + wordTokens) / 2));

      // 2. Estructura sintáctica agnóstica: segmentación en cláusulas u oraciones compuestas
      const clauses = trimmed.split(/[,.;:?!¿¡\n\r]+/).filter((c) => c.trim().length > 0).length;
      const isMultiClause = clauses > 1;

      // 3. Proyección de tokens de respuesta esperados según complejidad del input
      const isSimpleInteraction = inputTokens <= INFERENCE_FAST_PATH_MAX_INPUT_TOKENS && !isMultiClause;
      const estimatedOutputTokens = isSimpleInteraction
        ? Math.min(15, Math.max(6, inputTokens * 2))
        : Math.min(100, Math.max(25, Math.round(inputTokens * 1.4)));

      // 4. Modelo de latencia en milisegundos para SLM local:
      const prefillMs = inputTokens * INFERENCE_PREFILL_MS_PER_TOKEN;
      const firstPhraseDecodeMs = INFERENCE_TOKENS_FOR_FIRST_AUDIO_PHRASE * INFERENCE_DECODE_MS_PER_TOKEN;
      const estimatedLatencyMs = Math.round(INFERENCE_BASE_LATENCY_MS + prefillMs + firstPhraseDecodeMs);

      // 5. Umbral de tolerancia de silencio conversacional humano
      const isHeavy = !isSimpleInteraction || estimatedLatencyMs > INFERENCE_CONVERSATIONAL_LATENCY_TOLERANCE_MS;

      result = {
        isHeavy,
        weight: inputTokens,
        estimatedLatencyMs,
        inputTokens,
        estimatedOutputTokens,
      };
    }

    return result;
  }

  @onStorageChanged<AssistantThinkPayload>(SignalType.THINK)
  protected override handleThink(signal: Signal): void {
    const payload = this.extractPayload<AssistantThinkPayload>(signal.value);
    const promptText = payload?.prompt ?? '';

    if (promptText.trim().length > 0) {
      const { isHeavy, weight, estimatedLatencyMs } = this.calculatePromptWeight(promptText);
      const targetModel: 'reflex' | 'brain' = isHeavy ? 'reflex' : 'brain';

      console.log(
        `[OffscreenAssistant] ⚖️ Inferencia estimada: ${weight} tokens, ~${estimatedLatencyMs} ms latencia proyectada. isHeavy: ${isHeavy}, targetModel: ${targetModel}`
      );

      this.updateDisposition({
        status: 'thinking',
        thoughtPrompt: promptText,
        thoughtContext: payload?.context,
        thoughtTargetModel: targetModel,
      });
    }
  }

  @onDispositionEqual('thoughtTargetModel', 'reflex')
  private onLaunchReflex(): void {
    const promptText = this.body?.thoughtPrompt ?? '';
    const { action, context } = extractActionAndContext(promptText);

    // Crear el bridge acústico para enlazar la voz de Reflex y Brain sin pausas
    const bridge = new TransformStream<string, string>();
    const bridgeWriter = bridge.writable.getWriter();
    const [voiceStream, hearingStream] = bridge.readable.tee();
    const [chatStream, finalVoiceStream] = voiceStream.tee();

    this.updateDisposition({
      activeBridgeWriter: bridgeWriter,
      activeBridgeVoiceStream: finalVoiceStream,
      activeBridgeChatStream: chatStream,
      activeBridgeHearingStream: hearingStream,
      reflexRequestPayload: {
        prompt: promptText,
        action,
        context,
        hasIntroduced: this.body?.hasIntroduced,
        language: this.body?.listenLanguage,
      },
    });
  }

  @onDispositionPresent<ReadableStream<string>>('activeBridgeVoiceStream')
  private onActiveBridgeVoiceStreamPresent(stream: ReadableStream<string>): void {
    this.pulse(VoiceSignalType.STREAM, { stream });
  }

  @onDispositionPresent<ReadableStream<string>>('activeBridgeChatStream')
  private onActiveBridgeChatStreamPresent(stream: ReadableStream<string>): void {
    this.pulse(CommunicationSignalType.SET, {
      event: 'assistant.stream',
      stream,
    });
  }

  @onDispositionPresent<ReadableStream<string>>('activeBridgeHearingStream')
  private onActiveBridgeHearingStreamPresent(stream: ReadableStream<string>): void {
    this.pulse(HearingSignalType.FEED_STREAM, { stream });
  }

  @onDispositionPresent<any>('reflexRequestPayload')
  private onReflexRequestPayloadPresent(payload: any): void {
    console.log('[OffscreenAssistant] 🚀 Solicitando acuse conversacional inmediato (no-stream) a Reflex (Sistema 1)...');
    this.pulse(
      ReflexSignalType.REQUEST,
      payload,
      `${this.id}:${OffscreenReflexUca.__ID__}`,
    );
  }

  private handleReflexCompleted(signal: Signal): void {
    const payload = signal.value as { text?: string } | undefined;
    const leadIn = payload?.text;
    console.log('[OffscreenAssistant] ⚡ Reflex completado con acuse oral (1ª persona):', leadIn);

    const writer = this.body?.activeBridgeWriter;
    if (writer && leadIn) {
      void writer.write(leadIn + '\n');
    }

    this.updateDisposition({
      hasIntroduced: true,
      leadInText: leadIn,
      thoughtTargetModel: 'brain',
    });
  }

  private handleReflexError(signal: Signal): void {
    console.warn('[OffscreenAssistant] ⚠️ Error en Reflex, fallback directo a Brain:', signal.value);
    this.updateDisposition({
      thoughtTargetModel: 'brain',
    });
  }

  @onDispositionEqual('thoughtTargetModel', 'brain')
  private onLaunchBrain(): void {
    const promptText = this.body?.thoughtPrompt ?? '';
    console.log('[OffscreenAssistant] 🧠 Lanzando inferencia deliberativa en Brain (Sistema 2)...');

    this.pulse(
      BrainSignalType.INFER,
      {
        prompt: promptText,
        leadIn: this.body?.leadInText,
        language: this.body?.listenLanguage,
        systemInstruction: this.resolveContextualSystemInstruction(),
        initialPrompts: this.body?.initialPrompts,
      },
      `${this.id}:${OffscreenBrainUca.__ID__}`,
    );
  }

  private handleBrainStreamed(signal: Signal): void {
    const payload = this.extractPayload<BrainStreamedResult>(signal.value)!;
    const [rawSpeech, rawChat] =
      payload.speechStream && payload.chatStream
        ? [payload.speechStream, payload.chatStream]
        : payload.stream.tee();

    const writer = this.body?.activeBridgeWriter;
    if (writer) {
      console.log('[OffscreenAssistant] 🔗 Encadenando speechStream de Brain hacia el bridge activo...');
      const leadIn = this.body?.leadInText;
      this.updateDisposition({
        interrupted: false,
        activeBridgeWriter: null,
        thoughtTargetModel: undefined,
        activeBridgeVoiceStream: undefined,
        activeBridgeChatStream: undefined,
        activeBridgeHearingStream: undefined,
        reflexRequestPayload: undefined,
        leadInText: undefined,
      });

      const filteredSpeech = rawSpeech.pipeThrough(createAntiContagionTransformStream(leadIn));

      void (async () => {
        try {
          const reader = filteredSpeech.getReader();
          let done = false;
          while (!done) {
            const { value, done: readerDone } = await reader.read();
            done = readerDone;
            if (value) {
              console.log('[OffscreenAssistant] 🎙️ Fragmento de Brain hacia el bridge acústico:', value);
              await writer.write(value);
            }
          }
          await writer.close();
          console.log('[OffscreenAssistant] 🏁 Bridge de turno completado y cerrado con éxito.');
        } catch (err) {
          console.warn('[OffscreenAssistant] ⚠️ Error pipeando speechStream a bridgeWriter:', err);
          try {
            await writer.abort(err);
          } catch {
            // Ignorar error al abortar
          }
        }
      })();
    } else {
      // Vía rápida sin bridge
      console.log('[OffscreenAssistant] ⚡ Vía rápida (Fast Path): encadenando streams directos a Voice, Chat y Hearing...');
      const [voiceStream, hearingStream] = rawSpeech.tee();
      this.updateDisposition({
        thoughtTargetModel: undefined,
        fastPathVoiceStream: voiceStream,
        fastPathChatStream: rawChat,
        fastPathHearingStream: hearingStream,
        fastPathSessionId: Date.now(),
      });
    }
  }

  @onDispositionPresent<ReadableStream<string>>('fastPathVoiceStream')
  private onFastPathVoiceStreamPresent(stream: ReadableStream<string>): void {
    this.pulse(VoiceSignalType.STREAM, { stream });
  }

  @onDispositionPresent<ReadableStream<string>>('fastPathChatStream')
  private onFastPathChatStreamPresent(stream: ReadableStream<string>): void {
    this.pulse(CommunicationSignalType.SET, {
      event: 'assistant.stream',
      stream,
    });
  }

  @onDispositionPresent<ReadableStream<string>>('fastPathHearingStream')
  private onFastPathHearingStreamPresent(stream: ReadableStream<string>): void {
    this.pulse(HearingSignalType.FEED_STREAM, { stream });
  }

  private handleBrainResponse(signal: Signal): void {
    const payload = signal.value as { speakText?: string } | undefined;
    const text = payload?.speakText;
    if (text) {
      this.updateDisposition({
        thoughtResult: text,
      });
    }
  }

  private handleBrainCall(signal: Signal): void {
    const call = signal.value as AssistantCallResult | undefined;
    if (call) {
      this.updateDisposition({ lastCall: call });
    }
  }

  private handleBrainReady(_signal: Signal): void {
    console.log('[OffscreenAssistant] ✅ Brain UCA está listo para inferir.');
    this.updateDisposition({ status: 'ready', brainReady: true });
  }

  private handleBrainProgress(signal: Signal): void {
    const payload = signal.value as { percentage?: number; loaded?: number; total?: number } | undefined;
    const percentage = payload?.percentage ?? 0;
    this.updateDisposition({
      progressResult: {
        percentage,
        loaded: payload?.loaded,
        total: payload?.total,
      },
      ...(percentage >= 100 ? { status: 'downloaded' } : {}),
    });
  }

  private handleBrainDownloaded(signal: Signal): void {
    console.log('[OffscreenAssistant] ✅ Modelo descargado en Brain.');
    this.updateDisposition({ status: 'downloaded' });
  }

  private handleBrainError(signal: Signal): void {
    console.warn('[OffscreenAssistant] ⚠️ Error recibido de Brain:', signal.value);
    this.updateDisposition({ status: 'ready' });
  }

  private handleReflexReady(_signal: Signal): void {
    console.log('[OffscreenAssistant] ✅ Reflex UCA está listo.');
    this.updateDisposition({ reflexReady: true });
  }

  private handleReflexStreamed(signal: Signal): void {
    const payload = signal.value as ReflexStreamedResult | undefined;
    if (payload?.stream) {
      this.pulse(VoiceSignalType.STREAM, { stream: payload.stream });
    }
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

  private dispatchUserSpeechToCognitive(promptText: string): void {
    const trimmed = promptText.trim();
    if (trimmed.length > 0) {
      const { isHeavy, weight, estimatedLatencyMs } = this.calculatePromptWeight(trimmed);
      const targetModel: 'reflex' | 'brain' = isHeavy ? 'reflex' : 'brain';

      console.log(
        `[OffscreenAssistant] 🎙️ Entrada oral recibida: "${trimmed}". Peso estimado: ${weight} tokens (~${estimatedLatencyMs} ms latencia). targetModel: ${targetModel}`
      );

      this.updateDisposition({
        status: 'thinking',
        thoughtPrompt: trimmed,
        thoughtContext: undefined,
        thoughtTargetModel: targetModel,
      });
    }
  }

  private handleHearingStream(signal: Signal): void {
    const payload = signal.value as HearingStreamResult | undefined;
    const stream = payload?.stream as ReadableStream<TranscriptDelta> | undefined;
    if (stream) {
      console.log('[OffscreenAssistant] 🎙️ ReadableStream recibido de Hearing UCA. Configurando inspector...');

      const bargeInInspector = new TransformStream<TranscriptDelta, TranscriptDelta>({
        transform: (chunk, controller) => {
          if (chunk.bargeIn) {
            this.interruptAssistantSpeech(chunk);
          }
          if (chunk.isFinal) {
            const finalPrompt = (chunk.accumulated || chunk.delta || '').trim();
            if (finalPrompt.length > 0) {
              if (isStopIntent(finalPrompt)) {
                console.log('[OffscreenAssistant] 🛑 Intención de parada detectada en voz del usuario:', finalPrompt);
                const ackMessage = resolveStopAckMessage(this.body?.listenLanguage);
                this.updateDisposition({
                  status: 'speaking',
                  speechText: ackMessage,
                  thoughtPrompt: undefined,
                  thoughtTargetModel: undefined,
                });
              } else {
                this.dispatchUserSpeechToCognitive(finalPrompt);
              }
            }
          }
          controller.enqueue(chunk);
        },
      });

      const inspectedStream = stream.pipeThrough(bargeInInspector);

      this.pulse(CommunicationSignalType.SET, {
        event: 'assistant.transcript',
        stream: inspectedStream,
      });
    }
  }

  private interruptAssistantSpeech(chunk: TranscriptDelta): void {
    if (!this.body?.listeningEnabled) {
      return;
    }
    const isSpeaking = this.body?.status === 'speaking';
    const isThinking = this.body?.status === 'thinking';
    if (isSpeaking || isThinking) {
      console.log('[OffscreenAssistant] ⚡ BARGE-IN recibido en stream:', chunk.preview || chunk.delta);

      const writer = this.body?.activeBridgeWriter;
      if (writer) {
        try {
          void writer.abort('Barge-in: usuario interrumpió');
        } catch {
          // Ignorar error al abortar
        }
      }

      this.updateDisposition({
        status: 'listening',
        interrupted: true,
        activeBridgeWriter: null,
        thoughtTargetModel: undefined,
        fastPathVoiceStream: undefined,
        fastPathChatStream: undefined,
        fastPathHearingStream: undefined,
        fastPathSessionId: undefined,
      });
    }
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
    console.log('[OffscreenAssistant] 🔊 Audio físico comenzando a reproducirse en altavoces.');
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
    const writer = this.body?.activeBridgeWriter;
    if (writer) {
      try {
        void writer.close();
      } catch {
        // Ignorar error si ya estaba cerrado
      }
    }

    const nextStatus = this.body?.listeningEnabled ? 'listening' : 'ready';
    this.updateDisposition({
      status: nextStatus,
      hasIntroduced: true,
      interrupted: false,
      speechText: undefined,
      spokenTimestamp: Date.now(),
      activeBridgeWriter: null,
      thoughtTargetModel: undefined,
      fastPathVoiceStream: undefined,
      fastPathChatStream: undefined,
      fastPathHearingStream: undefined,
      fastPathSessionId: undefined,
    });
  }

  private handleVoiceError(signal: Signal): void {
    const errorDetails = signal?.value ? JSON.stringify(signal.value) : 'desconocido';
    console.warn(`[OffscreenAssistant] ⚠️ Error en Voice UCA: ${errorDetails}`);
    const writer = this.body?.activeBridgeWriter;
    if (writer) {
      try {
        void writer.abort('Voice error');
      } catch {
        // Ignorar error al abortar
      }
    }

    this.updateDisposition({
      status: 'ready',
      interrupted: false,
      lastVoiceError: errorDetails,
      activeBridgeWriter: null,
      thoughtTargetModel: undefined,
      fastPathVoiceStream: undefined,
      fastPathChatStream: undefined,
      fastPathHearingStream: undefined,
      fastPathSessionId: undefined,
    });
  }

  @onDispositionChanged<number>('spokenTimestamp')
  private onOffscreenSpokenChanged(timestamp: number): void {
    this.pulse(SignalType.SPOKEN, {
      status: 'spoken',
      timestamp,
    });
  }

  @onDispositionChanged<number>('spokenTimestamp')
  private onOffscreenSpokenSync(timestamp: number): void {
    this.pulse(CommunicationSignalType.SET, {
      event: SignalType.SPOKEN,
      value: {
        status: 'spoken',
        timestamp,
      },
    });
  }

  @onDispositionChanged<AssistantCallResult | undefined>('lastCall')
  private onOffscreenLastCallChanged(call: AssistantCallResult | undefined): void {
    if (call) {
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
  }

  @onDispositionChanged<string>('lastVoiceError')
  private onOffscreenLastVoiceErrorChanged(errorDetails: string | undefined): void {
    if (errorDetails) {
      this.pulse(SignalType.ERROR, {
        operation: 'speak',
        message: `Fallo en Voice UCA: ${errorDetails}`,
      });
    }
  }

  @onDispositionEqual('status', 'waiting')
  private onOffscreenStatusWaiting(): void {
    const writer = this.body?.activeBridgeWriter;
    if (writer) {
      try {
        void writer.abort('Assistant entered waiting state');
      } catch {
        // Ignorar error al abortar
      }
      this.updateDisposition({
        activeBridgeWriter: null,
        thoughtTargetModel: undefined,
      });
    }
  }

  @onDispositionChanged<string>('lastInjectedTabsSummary')
  private onOffscreenLastInjectedTabsSummaryChanged(summary: string | undefined): void {
    if (summary) {
      const note = `[Navegador: Pestañas abiertas en el navegador: ${summary}]`;
      console.log('[OffscreenAssistant] 📝 Inyectando resumen situacional de pestañas abiertas a Brain:', note);
      this.pulse(
        BrainSignalType.APPEND,
        { text: note },
        `${this.id}:${OffscreenBrainUca.__ID__}`,
      );
    }
  }

  @onDispositionChanged<string | undefined>('navigationUrl')
  private onOffscreenNavigationUrlChanged(url?: string): void {
    if (url) {
      const activeTab = this.body?.navigationSession?.openTabs?.find(
        (t) => t.id === this.body?.navigationSession?.tabId || t.active,
      );
      const title = activeTab?.title;
      const openTabs = this.body?.navigationSession?.openTabs;
      const tabsCount = openTabs?.filter((t) => t.url && !t.url.startsWith('chrome://'))?.length ?? 0;
      const note = `[Navegador: página activa ${title ? `"${title}" ` : ''}(${url})${tabsCount > 1 ? ` | ${tabsCount} pestañas abiertas en el navegador` : ''}]`;
      console.log('[OffscreenAssistant] 📝 Inyectando append de contexto de navegación a Brain:', note);
      this.pulse(
        BrainSignalType.APPEND,
        { text: note },
        `${this.id}:${OffscreenBrainUca.__ID__}`,
      );
    }
  }

  @onStorageChanged<PageActionCatalog>('dom.actions')
  private handleStorageDomActions(signal: Signal<PageActionCatalog>): void {
    const catalog = signal.value;
    if (catalog) {
      console.log('[OffscreenAssistant] 🎯 Catálogo de acciones de página recibido en Offscreen:', catalog.url);
      this.updateDisposition({ pageActionCatalog: catalog });
    }
  }

  @onDispositionChanged<PageActionCatalog | undefined>('pageActionCatalog')
  private onOffscreenPageActionCatalogChanged(catalog: PageActionCatalog | undefined): void {
    if (catalog) {
      const formatted = formatPageCatalogForPrompt(catalog);
      console.log('[OffscreenAssistant] 📝 Inyectando catálogo de acciones de página a Brain:', formatted);
      this.pulse(
        BrainSignalType.APPEND,
        { text: `\n${formatted}` },
        `${this.id}:${OffscreenBrainUca.__ID__}`,
      );
    }
  }
}

export default OffscreenAssistantUca;
