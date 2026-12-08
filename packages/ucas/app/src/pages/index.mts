import {
  Uca,
  onDispositionChanged,
  onDispositionEqual,
  onDispositionPresent,
  type Cooky,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import {
  Browser,
  SignalType as BrowserSignalType,
  DataType as BrowserDataType,
  browserContextSchema,
  browserSuitabilityResultSchema,
  type BrowserContext,
  type BrowserSuitabilityResult,
} from '@nhiko/capability-browser/pages';
import {
  Communication,
  SignalType as CommunicationSignalType,
  DataType as CommunicationDataType,
  getPayloadSchema,
  setPayloadSchema,
} from '@nhiko/capability-communication/pages';
import { onStorageChanged } from '@nhiko/capability-communication/decorators';
import { OnboardingUca } from '@nhiko/uca-onboarding/pages';
import { SignalType as OnboardingSignalType } from '@nhiko/uca-onboarding/types';
import { SetupUca } from '@nhiko/uca-setup/pages';
import {
  SignalType as SetupSignalType,
  DataType as SetupDataType,
  type SetupEventPayload,
} from '@nhiko/uca-setup/types';
import {
  SetupStatus,
  DEFAULT_SETUP_STEPS,
  STEP3_TEST_PHRASE,
} from '@nhiko/uca-setup/constants';
import { setupUpdatePayloadSchema } from '@nhiko/uca-setup/schema';
import { ExploreUca } from '@nhiko/uca-explore/pages';
import {
SignalType as ExploreSignalType,
  DataType as ExploreDataType,
} from '@nhiko/uca-explore/types';
import {
  exploreRenderPayloadSchema,
  exploreUpdatePayloadSchema,
} from '@nhiko/uca-explore/schema';
import {
  PagesSpeechRecognition,
  SignalType as SpeechRecognitionSignalType,
  DataType as SpeechRecognitionDataType,
  speechRecognitionStartPayloadSchema,
  speechRecognitionStopPayloadSchema,
  speechRecognitionRawChunkResultSchema,
  type SpeechRecognitionRawChunkResult,
} from '@nhiko/capability-speech-recognition/pages';
import { PagesAssistantUca } from '@nhiko/uca-assistant/pages';
import {
  SignalType as AssistantSignalType,
  DataType as AssistantDataType,
} from '@nhiko/uca-assistant/constants';
import type {
  AssistantSuitabilityResult,
  AssistantProgressResult,
  AssistantAvailableResult,
} from '@nhiko/uca-assistant/types';
import { PagesTelemetry } from '@nhiko/capability-telemetry/pages';
import { PageStorage } from '@nhiko/capability-storage/pages';
import {
  SignalType as StorageSignalType,
  DataType as StorageDataType,
} from '@nhiko/capability-storage/constants';
import {
  getPayloadSchema as storageGetPayloadSchema,
  gotPayloadSchema as storageGotPayloadSchema,
  setPayloadSchema as storageSetPayloadSchema,
} from '@nhiko/capability-storage/schema';
import type {
  StorageErrorPayload,
  StorageGotPayload,
} from '@nhiko/capability-storage/types';
import { PageMedia } from '@nhiko/capability-media/pages';
import {
  SignalType as MediaSignalType,
  DataType as MediaDataType,
} from '@nhiko/capability-media/types';
import type { MediaDevice } from '@nhiko/capability-media/types';
import {
  AppAssistantAction,
  DEFAULT_LANGUAGE,
  LOADING_SPEECH_BY_LANGUAGE,
  SUPPORTED_LANGUAGES,
  DEFAULT_ASSISTANT_CONFIG,
  type SupportedLanguage,
} from '../constants.mjs';

export interface PageBody {
  online?: boolean;
  browser?: BrowserContext;
  language?: SupportedLanguage;
  step?: 'onboarding' | 'setup' | 'explore' | 'ready';
  readySyncPhase?: 'completed' | 'listen' | 'exploring' | 'render' | 'pending-listen';
  selectedDeviceId?: string;
  devices?: MediaDevice[];
  suitability?: AssistantSuitabilityResult;
  pageBrowserSuitability?: BrowserSuitabilityResult;
  resolvedSuitability?: AssistantSuitabilityResult;
  lastSetupAction?: string;
  setupStatus?: string;
  pendingAssistantThink?: string;
  stepModelDone?: boolean;
  stepMicDone?: boolean;
  stepMicError?: string;
  stepVoiceDone?: boolean;
  stepVoiceError?: string;
  isVoiceChecking?: boolean;
  lastVoiceTranscript?: string;
  lastVoiceMessage?: string;
  stepExploreDone?: boolean;
  stepExploreError?: string;
  modelProgress?: number;
  isDownloadingModel?: boolean;
  loadingSpeechId?: number;
  isSpeakingInitialIntro?: boolean;
  queuedInitialThink?: string;
  isModelDownloaded?: boolean;
  modelReady?: boolean;
  hasIntroduced?: boolean;
  isExploring?: boolean;
  isPipOpen?: boolean;
  isMuted?: boolean;
  muteSyncEventId?: number;
  sidePanelOpenEventId?: number;
  isSpeakingPipGreeting?: boolean;
  isRequestingMic?: boolean;
  isSuitabilityRequested?: boolean;
  isExploreWarmupRequested?: boolean;
  pendingStartupMicCheck?: boolean;
  resumeFromMicStep?: boolean;
  micRequestId?: number;
  voiceStopRequestId?: number;
  exploreUpdateId?: number;
  lastExploreUpdate?: {
    isModelActive?: boolean;
    isMuted?: boolean;
    assistantText?: string;
    transcriptChunk?: unknown;
    statusText?: string;
    requirements?: Record<string, unknown>;
    language?: string;
    pendingConfirmation?: {
      taskId: string;
      confirmationId: string;
      summary: string;
    } | null;
    compactPrompt?: {
      mode: 'compact' | 'expand';
      reason?: 'voice' | 'navigation';
      timestamp?: number;
    } | null;
  };
  hasSuggestedCompactOnNav?: boolean;
  pendingConfirmationResponse?: {
    taskId: string;
    confirmationId: string;
    approved: boolean;
    timestamp: number;
  } | null;
  latestUserRequirements?: Record<string, unknown>;
  listeningUpdateId?: number;
  lastListeningMessage?: string;
}

const PAGE_DATA_TYPE = {
  NOTIFICATION: 'uca::notification',
  EVENT: 'uca::event',
} as const;

export class PageAppUca extends Uca<PageBody> {
  static readonly __ID__ = 'NhikoPage';
  static readonly AIM =
    'Proporcionar las capacidades de Nhiko en el contexto page coordinando Onboarding, Setup y Assistant';

  static override disposition = {
    aim: {
      description: PageAppUca.AIM,
      body: {},
    },
    reactTo: [
      BrowserSignalType.DETECTED,
      BrowserSignalType.SUITABILITY,
      BrowserSignalType.ONLINE,
      BrowserSignalType.OFFLINE,
      CommunicationSignalType.SET_COMPLETED,
      OnboardingSignalType.RENDERED,
      OnboardingSignalType.EVENT,
      SetupSignalType.RENDERED,
      SetupSignalType.EVENT,
      SetupSignalType.REQUEST_MIC,
      SetupSignalType.SELECT_DEVICE,
      ExploreSignalType.RENDERED,
      ExploreSignalType.PIP_OPENED,
      ExploreSignalType.PIP_CLOSED,
      ExploreSignalType.EVENT,
      MediaSignalType.STATUS,
      MediaSignalType.DEVICES,
      AssistantSignalType.SUITABILITY,
      AssistantSignalType.PROGRESS,
      AssistantSignalType.AVAILABLE,
      AssistantSignalType.READY,
      AssistantSignalType.STREAM,
      AssistantSignalType.SPEAKING,
      AssistantSignalType.SPOKEN,
      AssistantSignalType.TRANSCRIPT,
      AssistantSignalType.ERROR,
      SpeechRecognitionSignalType.CHUNK,
      SpeechRecognitionSignalType.ERROR,
      CommunicationSignalType.CHANGED,
      StorageSignalType.GOT,
      StorageSignalType.ERROR,
    ],
    inputs: [
      {
        signal: BrowserSignalType.DETECTED,
        type: BrowserDataType.CONTEXT,
        schema: browserContextSchema,
        description: 'Recibir el snapshot del navegador y actualizar la disposición de la página',
        handler: PageAppUca.prototype.handleBrowserDetected,
      },
      {
        signal: BrowserSignalType.SUITABILITY,
        type: BrowserDataType.SUITABILITY_RESULT,
        schema: browserSuitabilityResultSchema,
        description: 'Recibir resultado de sonda real (incluyendo Document PiP) desde Capability Browser',
        handler: PageAppUca.prototype.handleBrowserSuitability,
      },
      {
        signal: BrowserSignalType.ONLINE,
        type: BrowserDataType.CONNECTIVITY,
        description: 'Actualizar la disposición a online: true',
        handler: PageAppUca.prototype.handleOnline,
      },
      {
        signal: BrowserSignalType.OFFLINE,
        type: BrowserDataType.CONNECTIVITY,
        description: 'Actualizar la disposición a online: false',
        handler: PageAppUca.prototype.handleOffline,
      },
      {
        signal: CommunicationSignalType.SET_COMPLETED,
        type: CommunicationDataType.CHANGED_PAYLOAD,
        description: 'Confirmación de persistencia de señal en Session Storage para secuenciar fases de inicio',
        handler: PageAppUca.prototype.handleCommunicationSetCompleted,
      },
      {
        signal: StorageSignalType.GOT,
        type: StorageDataType.GOT,
        schema: storageGotPayloadSchema,
        description: 'Recibir estado persistido de setup completado desde PageStorage',
        handler: PageAppUca.prototype.handleStorageGot,
      },
      {
        signal: StorageSignalType.ERROR,
        type: StorageDataType.ERROR,
        description: 'Manejar errores de lectura en PageStorage continuando al flujo de onboarding',
        handler: PageAppUca.prototype.handleStorageError,
      },
      {
        signal: OnboardingSignalType.RENDERED,
        type: PAGE_DATA_TYPE.NOTIFICATION,
        description: 'Confirmación de que onboarding se ha renderizado',
        handler: PageAppUca.prototype.handleOnboardingRendered,
      },
      {
        signal: OnboardingSignalType.EVENT,
        type: PAGE_DATA_TYPE.EVENT,
        description: 'Capturar evento de interacción de onboarding para transicionar a setup',
        handler: PageAppUca.prototype.handleOnboardingEvent,
      },
      {
        signal: SetupSignalType.RENDERED,
        type: PAGE_DATA_TYPE.NOTIFICATION,
        description: 'Confirmación de que setup se ha renderizado completamente en el DOM',
        handler: PageAppUca.prototype.handleSetupRendered,
      },
      {
        signal: SetupSignalType.EVENT,
        type: SetupDataType.EVENT_CONTEXT,
        description: 'Capturar evento de interacción de setup (acciones de usuario)',
        handler: PageAppUca.prototype.handleSetupEvent,
      },
      {
        signal: SetupSignalType.REQUEST_MIC,
        type: PAGE_DATA_TYPE.EVENT,
        description: 'Gestionar solicitud de autorización de micrófono del usuario desde Setup',
        handler: PageAppUca.prototype.handleSetupRequestMic,
      },
      {
        signal: SetupSignalType.SELECT_DEVICE,
        type: SetupDataType.SELECT_DEVICE_PAYLOAD,
        description: 'Gestionar selección de dispositivo de micrófono desde Setup',
        handler: PageAppUca.prototype.handleSetupSelectDevice,
      },
      {
        signal: ExploreSignalType.RENDERED,
        type: PAGE_DATA_TYPE.NOTIFICATION,
        description: 'Confirmación de que la página de exploración se ha renderizado en el DOM',
        handler: PageAppUca.prototype.handleExploreRendered,
      },
      {
        signal: ExploreSignalType.PIP_OPENED,
        type: PAGE_DATA_TYPE.NOTIFICATION,
        description: 'Notificación de apertura de Document PiP desde ExploreUca',
        handler: PageAppUca.prototype.handleExplorePipOpened,
      },
      {
        signal: ExploreSignalType.PIP_CLOSED,
        type: PAGE_DATA_TYPE.NOTIFICATION,
        description: 'Notificación de cierre de Document PiP desde ExploreUca',
        handler: PageAppUca.prototype.handleExplorePipClosed,
      },
      {
        signal: ExploreSignalType.EVENT,
        type: PAGE_DATA_TYPE.EVENT,
        description: 'Capturar eventos de interacción emitidos por ExploreUca',
        handler: PageAppUca.prototype.handleExploreEvent,
      },
      {
        signal: CommunicationSignalType.CHANGED,
        type: CommunicationDataType.CHANGED_PAYLOAD,
        description: 'Sincronizar snapshots de userData hacia Document PiP',
        handler: PageAppUca.prototype.handleCommunicationChanged,
      },
      {
        signal: MediaSignalType.STATUS,
        type: MediaDataType.STATUS,
        description: 'Recibir estado de permisos y dispositivos desde Capability Media',
        handler: PageAppUca.prototype.handleMediaStatus,
      },
      {
        signal: MediaSignalType.DEVICES,
        type: MediaDataType.DEVICES,
        description: 'Recibir lista de dispositivos actualizada desde Capability Media',
        handler: PageAppUca.prototype.handleMediaDevices,
      },
      {
        signal: AssistantSignalType.SUITABILITY,
        type: AssistantDataType.SUITABILITY_RESULT,
        description: 'Informe de viabilidad de hardware emitido por Assistant',
        handler: PageAppUca.prototype.handleAssistantSuitability,
      },
      {
        signal: AssistantSignalType.PROGRESS,
        type: AssistantDataType.PROGRESS_RESULT,
        description: 'Progreso de descarga o preparación emitido por Assistant',
        handler: PageAppUca.prototype.handleAssistantProgress,
      },
      {
        signal: AssistantSignalType.AVAILABLE,
        type: AssistantDataType.AVAILABLE_RESULT,
        description: 'Disponibilidad del modelo emitida por Assistant',
        handler: PageAppUca.prototype.handleAssistantAvailable,
      },
      {
        signal: AssistantSignalType.READY,
        type: AssistantDataType.READY_RESULT,
        description: 'Confirmación de modelo listo y preparado emitida por Assistant',
        handler: PageAppUca.prototype.handleAssistantReady,
      },
      {
        signal: AssistantSignalType.STREAM,
        type: AssistantDataType.STREAM_RESULT,
        description: 'Primer chunk de stream emitido por Assistant',
        handler: PageAppUca.prototype.handleAssistantStream,
      },
      {
        signal: AssistantSignalType.SPEAKING,
        type: AssistantDataType.SPEAKING_RESULT,
        description: 'Inicio de locución oral emitida por Assistant',
        handler: PageAppUca.prototype.handleAssistantSpeaking,
      },
      {
        signal: AssistantSignalType.SPOKEN,
        type: AssistantDataType.SPOKEN_RESULT,
        description: 'Finalización de locución oral emitida por Assistant',
        handler: PageAppUca.prototype.handleAssistantSpoken,
      },
      {
        signal: AssistantSignalType.TRANSCRIPT,
        type: AssistantDataType.TRANSCRIPT_RESULT,
        description: 'Chunk de transcripción de escucha activa en modo exploración',
        handler: PageAppUca.prototype.handleAssistantTranscript,
      },
      {
        signal: AssistantSignalType.ERROR,
        type: PAGE_DATA_TYPE.NOTIFICATION,
        description: 'Error emitido por Assistant mientras está activo',
        handler: PageAppUca.prototype.handleAssistantError,
      },
      {
        signal: SpeechRecognitionSignalType.CHUNK,
        type: SpeechRecognitionDataType.RAW_CHUNK_RESULT,
        schema: speechRecognitionRawChunkResultSchema,
        description: 'Chunk de transcripción recibido de SpeechRecognition para la prueba de voz',
        handler: PageAppUca.prototype.handleSpeechRecognitionChunk,
      },
      {
        signal: SpeechRecognitionSignalType.ERROR,
        type: SpeechRecognitionDataType.ERROR_RESULT,
        description: 'Error recibido de SpeechRecognition durante la prueba de voz',
        handler: PageAppUca.prototype.handleSpeechRecognitionError,
      },
    ],
    outputs: [
      {
        signal: BrowserSignalType.DETECT,
        type: BrowserDataType.DETECT_PAYLOAD,
        description: 'Solicitar snapshot del navegador',
      },
      {
        signal: CommunicationSignalType.SET,
        type: CommunicationDataType.SET_PAYLOAD,
        schema: setPayloadSchema,
        description: 'Sincronizar estado en session storage para otros ámbitos',
      },
      {
        signal: CommunicationSignalType.GET,
        type: CommunicationDataType.GET_PAYLOAD,
        schema: getPayloadSchema,
        description: 'Consultar snapshots persistidos en session storage al iniciar',
      },
      {
        signal: StorageSignalType.GET,
        type: StorageDataType.GET,
        schema: storageGetPayloadSchema,
        description: 'Consultar si el setup previo fue completado en PageStorage',
      },
      {
        signal: StorageSignalType.SET,
        type: StorageDataType.SET,
        schema: storageSetPayloadSchema,
        description: 'Persistir nhiko.setup.completed en PageStorage',
      },
      {
        signal: OnboardingSignalType.RENDER,
        type: PAGE_DATA_TYPE.NOTIFICATION,
        description: 'Iniciar renderizado de la bienvenida en la página',
      },
      {
        signal: SetupSignalType.RENDER,
        type: SetupDataType.RENDER_PAYLOAD,
        description: 'Iniciar renderizado de la configuración en la página',
      },
      {
        signal: SetupSignalType.UPDATE,
        type: SetupDataType.UPDATE_PAYLOAD,
        schema: setupUpdatePayloadSchema,
        description: 'Actualizar estado visual del panel de configuración',
      },
      {
        signal: SetupSignalType.MIC_GRANTED,
        type: PAGE_DATA_TYPE.EVENT,
        description: 'Notificar a Setup que el micrófono fue autorizado',
      },
      {
        signal: SetupSignalType.MIC_DENIED,
        type: PAGE_DATA_TYPE.EVENT,
        description: 'Notificar a Setup que el micrófono fue denegado',
      },
      {
        signal: ExploreSignalType.RENDER,
        type: ExploreDataType.RENDER_PAYLOAD,
        schema: exploreRenderPayloadSchema,
        description: 'Iniciar renderizado de la página de exploración',
      },
      {
        signal: ExploreSignalType.UPDATE,
        type: ExploreDataType.UPDATE_PAYLOAD,
        schema: exploreUpdatePayloadSchema,
        description: 'Actualizar estado visual de la página de exploración',
      },
      {
        signal: MediaSignalType.QUERY,
        type: MediaDataType.QUERY_PAYLOAD,
        description: 'Consultar estado previo de permisos en Capability Media',
      },
      {
        signal: MediaSignalType.REQUEST,
        type: MediaDataType.REQUEST_PAYLOAD,
        description: 'Solicitar autorización de medios a Capability Media',
      },
      {
        signal: MediaSignalType.SELECT_DEVICE,
        type: MediaDataType.SELECT_PAYLOAD,
        description: 'Seleccionar dispositivo en Capability Media',
      },
      {
        signal: BrowserSignalType.CHECK_SUITABILITY,
        type: BrowserDataType.CHECK_SUITABILITY_PAYLOAD,
        description: 'Sondear capacidades locales obligatorias en Page (Document PiP, Storage, Chrome)',
      },
      {
        signal: AssistantSignalType.CHECK_SUITABILITY,
        type: AssistantDataType.CHECK_SUITABILITY_PAYLOAD,
        description: 'Consultar viabilidad de hardware del dispositivo para ejecutar IA',
      },
      {
        signal: AssistantSignalType.CONFIGURE,
        type: AssistantDataType.CONFIGURE_PAYLOAD,
        description: 'Configurar intención y política del asistente',
      },
      {
        signal: AssistantSignalType.DOWNLOAD,
        type: AssistantDataType.DOWNLOAD_PAYLOAD,
        description: 'Iniciar descarga del modelo IA',
      },
      {
        signal: AssistantSignalType.PREPARE,
        type: AssistantDataType.PREPARE_PAYLOAD,
        description: 'Precalentar modelo de IA',
      },
      {
        signal: AssistantSignalType.SPEAK,
        type: AssistantDataType.SPEAK_PAYLOAD,
        description: 'Emitir locución directa en primera persona durante la carga del modelo',
      },
      {
        signal: AssistantSignalType.THINK,
        type: AssistantDataType.THINK_PAYLOAD,
        description: 'Solicitar al asistente inferencia cognitiva en primera persona humana',
      },
      {
        signal: SpeechRecognitionSignalType.START,
        type: SpeechRecognitionDataType.START_PAYLOAD,
        schema: speechRecognitionStartPayloadSchema,
        description: 'Iniciar reconocimiento de voz en la página para prueba de voz',
      },
      {
        signal: SpeechRecognitionSignalType.STOP,
        type: SpeechRecognitionDataType.STOP_PAYLOAD,
        schema: speechRecognitionStopPayloadSchema,
        description: 'Detener reconocimiento de voz en la página',
      },
    ],
  };

  constructor(id: string = PageAppUca.__ID__) {
    super(id);
  }

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(Browser),
      this.addToCatalog(Communication),
      this.addToCatalog(PageMedia),
      this.addToCatalog(PageStorage),
      this.addToCatalog(PagesTelemetry, { source: `${this.id}:${PagesTelemetry.__ID__}` }),
      this.addToCatalog(OnboardingUca),
      this.addToCatalog(SetupUca),
      this.addToCatalog(ExploreUca),
      this.addToCatalog(PagesAssistantUca, { source: `${this.id}:${PagesAssistantUca.__ID__}` }),
      this.addToCatalog(PagesSpeechRecognition, { source: `${this.id}:${PagesSpeechRecognition.__ID__}` }),
    ];
  }

  protected override onReady(): void {
    this.pulse(BrowserSignalType.DETECT, {});
  }

  // --- Signal Handlers (disposition.inputs) ---

  private handleBrowserDetected(signal: Signal): void {
    const context = this.extractPayload<BrowserContext>(signal.value);
    if (context) {
      const rawLanguage = context.navigator?.language;
      const language = this.resolveSupportedLanguage(rawLanguage);
      this.updateDisposition({
        online: context.online,
        browser: context,
        language,
      });
    }
  }

  private handleStorageGot(signal: Signal): void {
    const payload = this.extractPayload<StorageGotPayload>(signal.value);
    if (payload?.key === 'nhiko.setup.completed') {
      const isCompleted = payload.value === true || payload.value === 'true';
      this.updateDisposition(
        isCompleted ? { pendingStartupMicCheck: true } : { step: 'onboarding' },
      );
    }
  }

  private handleStorageError(signal: Signal): void {
    const payload = this.extractPayload<StorageErrorPayload>(signal.value);
    if (!this.body?.step && !this.body?.pendingStartupMicCheck && payload?.operation === 'get') {
      this.updateDisposition({
        step: 'onboarding',
      });
    }
  }

  private handleOnline(): void {
    this.updateDisposition({
      online: true,
    });
  }

  private handleOffline(): void {
    this.updateDisposition({
      online: false,
    });
  }

  private handleOnboardingRendered(): void {
  }

  private handleOnboardingEvent(): void {
    this.updateDisposition({
      step: 'setup',
    });
  }

  private handleSetupRendered(): void {
    if (this.body?.resumeFromMicStep) {
      this.updateDisposition({
        setupStatus: SetupStatus.MIC_STEPPER,
        lastSetupAction: 'start-download',
      });
    } else {
      this.updateDisposition({
        isSuitabilityRequested: true,
      });
    }
  }

  private combineSuitabilityResults(
    assistantSuitability?: AssistantSuitabilityResult,
    pageSuitability?: BrowserSuitabilityResult,
  ): AssistantSuitabilityResult | undefined {
    let combined: AssistantSuitabilityResult | undefined;
    if (assistantSuitability && pageSuitability) {
      const missingRequired = Array.from(
        new Set([
          ...(assistantSuitability.missingRequired ?? []),
          ...pageSuitability.missingRequired,
        ]),
      );
      const compatible = missingRequired.length === 0;
      const resolvedTier = !compatible
        ? 'unsupported'
        : (assistantSuitability.tier ?? pageSuitability.tier);
      combined = {
        ...assistantSuitability,
        compatible,
        tier: resolvedTier,
        missingRequired,
      };
    }
    return combined;
  }

  private handleBrowserSuitability(signal: Signal): void {
    const pageSuitability = this.extractPayload<BrowserSuitabilityResult>(signal.value);
    if (pageSuitability) {
      const resolvedSuitability = this.combineSuitabilityResults(
        this.body?.suitability,
        pageSuitability,
      );
      this.updateDisposition({
        pageBrowserSuitability: pageSuitability,
        ...(resolvedSuitability ? { resolvedSuitability } : {}),
      });
    }
  }

  private handleAssistantSuitability(signal: Signal): void {
    const suitability = this.extractPayload<AssistantSuitabilityResult>(signal.value);
    if (suitability) {
      const resolvedSuitability = this.combineSuitabilityResults(
        suitability,
        this.body?.pageBrowserSuitability,
      );
      this.updateDisposition({
        suitability,
        ...(resolvedSuitability ? { resolvedSuitability } : {}),
      });
    }
  }

  private handleSetupEvent(signal: Signal): void {
    const payload = this.extractPayload<SetupEventPayload>(signal.value);
    const action = payload?.action;

    switch (action) {
      case 'start-download':
        this.updateDisposition({
          lastSetupAction: 'start-download',
        });
        break;
      case 'continue-step2': {
        const devices = this.body?.devices ?? [];
        const defaultDevice = devices.find((d) => d.isDefault) ?? devices[0];
        const initialDeviceId = this.body?.selectedDeviceId ?? defaultDevice?.deviceId ?? 'default';
        this.updateDisposition({
          stepModelDone: true,
          selectedDeviceId: initialDeviceId,
          setupStatus: SetupStatus.MIC_STEPPER,
          pendingAssistantThink: AppAssistantAction.CONTINUE_STEP_2,
        });
        break;
      }
      case 'continue-step3': {
        this.updateDisposition({
          setupStatus: SetupStatus.EXPLORE_STEPPER,
          pendingAssistantThink: AppAssistantAction.CONTINUE_STEP_3,
        });
        break;
      }
      case 'explore':
        this.updateDisposition({
          step: 'explore',
          isExploring: true,
        });
        break;
      default:
        break;
    }
  }

  private handleAssistantAvailable(_signal: Signal): void {
    const isSetupDownloadStep =
      this.body?.step === 'setup' && this.body?.lastSetupAction === 'start-download';
    const isAlreadyInitiated = Boolean(
      this.body?.modelReady || this.body?.isModelDownloaded || this.body?.isDownloadingModel
    );
    if (isSetupDownloadStep && !isAlreadyInitiated) {
      const shouldSpeakInitialIntro = !this.body?.resumeFromMicStep;
      const nextLoadingSpeechId = shouldSpeakInitialIntro
        ? (this.body?.loadingSpeechId ?? 0) + 1
        : this.body?.loadingSpeechId;
      const patch: Partial<PageBody> = {
        isDownloadingModel: true,
        isSpeakingInitialIntro: shouldSpeakInitialIntro,
        ...(nextLoadingSpeechId !== undefined ? { loadingSpeechId: nextLoadingSpeechId } : {}),
      };
      this.updateDisposition(patch);
    } else {
    }
  }

  private handleAssistantProgress(signal: Signal): void {
    const payload = this.extractPayload<AssistantProgressResult>(signal.value);
    const percentage = payload?.percentage ?? 0;
    const isDone = percentage >= 100;
    const isDownloading = this.body?.lastSetupAction === 'start-download' && !this.body?.isModelDownloaded;

    this.updateDisposition({
      modelProgress: percentage,
      ...(isDone && isDownloading ? { isModelDownloaded: true } : {}),
    });
  }

  private handleAssistantReady(_signal: Signal): void {
    const isAlreadyReady = Boolean(this.body?.modelReady);
    if (!isAlreadyReady) {
      const isExploreStep = this.body?.step === 'explore' || Boolean(this.body?.isExploring);
      const nextThink = isExploreStep
        ? undefined
        : this.body?.resumeFromMicStep
          ? AppAssistantAction.CONTINUE_STEP_2
          : AppAssistantAction.MODEL_READY;
      const shouldDeferForInitialIntro =
        !isExploreStep && !this.body?.resumeFromMicStep && Boolean(this.body?.isSpeakingInitialIntro);
      this.updateDisposition({
        modelReady: true,
        ...(isExploreStep
          ? {
              hasIntroduced: true,
              lastExploreUpdate: { isModelActive: true },
              exploreUpdateId: (this.body?.exploreUpdateId ?? 0) + 1,
            }
          : shouldDeferForInitialIntro
            ? { queuedInitialThink: nextThink }
            : { pendingAssistantThink: nextThink }),
        ...(this.body?.resumeFromMicStep ? { resumeFromMicStep: false } : {}),
      });
    } else {
    }
  }

  private handleAssistantStream(signal: Signal): void {
    const streamPayload = signal?.value as
      | { chunk?: string; accumulated?: string; done?: boolean }
      | string
      | undefined;
    const text =
      typeof streamPayload === 'string'
        ? streamPayload
        : streamPayload?.accumulated || streamPayload?.chunk || '';
    const isDone = typeof streamPayload === 'object' && Boolean(streamPayload?.done);

    if (
      (this.body?.isExploring ||
        this.body?.step === 'explore' ||
        Boolean(this.body?.isSpeakingPipGreeting)) &&
      text.length > 0
    ) {
      this.updateDisposition({
        lastExploreUpdate: {
          assistantText: text,
          statusText: isDone ? 'Escuchando...' : 'Hablando...',
        },
        exploreUpdateId: (this.body?.exploreUpdateId ?? 0) + 1,
      });
    }
  }

  private handleAssistantTranscript(signal: Signal): void {
    const chunk = signal.value;
    if (chunk && (this.body?.isExploring || this.body?.step === 'explore')) {
      this.updateDisposition({
        lastExploreUpdate: {
          transcriptChunk: chunk,
          statusText: 'Escuchando...',
        },
        exploreUpdateId: (this.body?.exploreUpdateId ?? 0) + 1,
      });
    }
  }

  private handleAssistantSpeaking(_signal: Signal): void {
    const stopVoicePatch: Partial<PageBody> = this.body?.isVoiceChecking
      ? {
          isVoiceChecking: false,
          voiceStopRequestId: (this.body?.voiceStopRequestId ?? 0) + 1,
        }
      : {};
    const patch = this.buildAssistantSpeakingPatch(stopVoicePatch);
    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private handleAssistantSpoken(_signal: Signal): void {
    const patch = this.resolveAssistantSpokenPatch();
    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private handleSpeechRecognitionChunk(signal: Signal): void {
    const chunk = signal.value as { delta?: string; text?: string; isFinal?: boolean } | undefined;
    const transcript = (chunk?.text || chunk?.delta || '').trim();
    if (transcript && this.body?.isVoiceChecking && !this.body?.stepVoiceDone) {
      this.updateDisposition(this.buildVoiceCheckChunkPatch(transcript));
    }
  }

  private handleSpeechRecognitionError(signal: Signal): void {
    const errorMessage = this.renderVoiceCheckHtml(STEP3_TEST_PHRASE, '', false, true, 0);
    this.updateDisposition({
      stepVoiceDone: true,
      isVoiceChecking: false,
      lastVoiceMessage: errorMessage,
      setupStatus: SetupStatus.READY_TO_EXPLORE,
    });
  }

  private handleSetupRequestMic(): void {
    this.updateDisposition({
      isRequestingMic: true,
      micRequestId: (this.body?.micRequestId ?? 0) + 1,
    });
  }

  private handleMediaStatus(signal: Signal): void {
    const status = signal.value as
      | { audio?: string; devices?: MediaDevice[]; error?: string }
      | undefined;

    const patch = this.body?.pendingStartupMicCheck
      ? this.buildStartupMicCheckPatch(status)
      : this.buildLiveMediaStatusPatch(status);
    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private handleMediaDevices(signal: Signal): void {
    const devices = (signal.value as MediaDevice[]) ?? [];
    this.updateDisposition({
      devices,
    });
  }

  private handleSetupSelectDevice(signal: Signal): void {
    const payload = signal.value as { deviceId?: string } | undefined;
    const deviceId = payload?.deviceId ?? 'default';
    if (this.body?.selectedDeviceId === deviceId) {
    } else {
      this.updateDisposition({
        selectedDeviceId: deviceId,
        pendingAssistantThink: AppAssistantAction.MIC_CHANGED,
      });
    }
  }

  private handleExploreRendered(): void {
    if (!this.body?.modelReady && !this.body?.isExploreWarmupRequested) {
      const warmupPatch: Partial<PageBody> = {
        isExploreWarmupRequested: true,
      };
      this.updateDisposition(warmupPatch);
    }
  }

  private handleExplorePipOpened(): void {
    this.updateDisposition({
      isPipOpen: true,
      isMuted: false,
      isSpeakingPipGreeting: true,
      hasSuggestedCompactOnNav: false,
      readySyncPhase: 'pending-listen',
      pendingAssistantThink: AppAssistantAction.PIP_OPENED,
      ...(this.body?.latestUserRequirements
        ? {
            lastExploreUpdate: {
              requirements: this.body.latestUserRequirements,
              ...(this.body?.language ? { language: this.body.language } : {}),
            },
            exploreUpdateId: (this.body?.exploreUpdateId ?? 0) + 1,
          }
        : {}),
    });
  }

  private handleExplorePipClosed(): void {
    this.updateDisposition({
      isPipOpen: false,
      isMuted: false,
      isSpeakingPipGreeting: false,
      hasSuggestedCompactOnNav: false,
      readySyncPhase: 'render',
      pendingAssistantThink: AppAssistantAction.PIP_CLOSED,
    });
  }

  private handleExploreEvent(signal: Signal): void {
    const payload = signal.value as
      | {
          type?: string;
          muted?: boolean;
          taskId?: string;
          confirmationId?: string;
          approved?: boolean;
        }
      | undefined;
    let patch: Partial<PageBody> | null = null;
    switch (payload?.type) {
      case 'toggle-mute':
        patch = {
          isMuted: Boolean(payload.muted),
          muteSyncEventId: (this.body?.muteSyncEventId ?? 0) + 1,
        };
        break;
      case 'open-side-panel':
        patch = {
          sidePanelOpenEventId: (this.body?.sidePanelOpenEventId ?? 0) + 1,
        };
        break;
      case 'confirm-action':
        if (payload.taskId && payload.confirmationId) {
          patch = {
            pendingConfirmationResponse: {
              taskId: payload.taskId,
              confirmationId: payload.confirmationId,
              approved: Boolean(payload.approved),
              timestamp: Date.now(),
            },
            lastExploreUpdate: { pendingConfirmation: null },
            exploreUpdateId: (this.body?.exploreUpdateId ?? 0) + 1,
          };
        }
        break;
      default:
        break;
    }
    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private handleCommunicationChanged(signal: Signal): void {
    this.handleUserDataSnapshotChanged(signal as any);
    this.handleBrainConfirmationRequired(signal as any);
    this.handlePipCompactPromptChanged(signal as any);
    this.handleNavigationEventChanged(signal as any);
  }

  private handleAssistantError(signal: Signal): void {
    let recoveryStatus: string = SetupStatus.READY_MODEL;

    switch (this.body?.setupStatus) {
      case SetupStatus.MIC_STEPPER:
      case SetupStatus.MIC_ACTION:
        recoveryStatus = this.body?.stepMicDone ? SetupStatus.READY_TO_EXPLORE : SetupStatus.READY_TO_REQUEST_MIC;
        break;
      case SetupStatus.MODEL_READY_STEPPER:
      case SetupStatus.MODEL_READY_ACTION:
        recoveryStatus = SetupStatus.READY_MODEL;
        break;
      default:
        recoveryStatus = this.body?.stepMicDone ? SetupStatus.READY_TO_EXPLORE : SetupStatus.READY_MODEL;
        break;
    }

    this.updateDisposition({
      setupStatus: recoveryStatus,
    });
  }

  private handleCommunicationSetCompleted(signal: Signal): void {
    const payload = signal.value as { event?: string } | undefined;

    switch (payload?.event) {
      case 'nhiko.setup.completed': {
        const canListenNow =
          Boolean(this.body?.isPipOpen) &&
          Boolean(this.body?.modelReady) &&
          !this.body?.isSpeakingPipGreeting;
        const phasePatch: Partial<PageBody> = {
          readySyncPhase: canListenNow ? 'listen' : 'pending-listen',
        };
        this.updateDisposition(phasePatch);
        break;
      }
      case 'assistant.listen':
        this.updateDisposition({ readySyncPhase: 'render' });
        break;
      default:
        break;
    }
  }

  // --- Pure Builders, Resolvers & Render Helpers ---

  private buildStateMachine(): Record<
    string,
    {
      title: string;
      description: string;
      status: 'done' | 'pending';
      goal: string;
      error?: string;
    }
  > {
    const isModelDone = this.body?.stepModelDone ?? false;
    const isMicDone = this.body?.stepMicDone ?? false;
    const isVoiceDone = this.body?.stepVoiceDone ?? false;

    return {
      step1: {
        title: 'Configuración de Nhiko',
        description: 'Preparar a Nhiko en el navegador con total privacidad local.',
        status: isModelDone ? 'done' : 'pending',
        goal: 'Nhiko 100% operativo y listo para interactuar con total privacidad local.',
      },
      step2: {
        title: 'Presentación y acceso al micrófono',
        description: 'Presentación del asistente Nhiko y concesión de permisos de audio para seleccionar el micrófono de entrada.',
        status: isMicDone ? 'done' : 'pending',
        goal: 'Obtener autorización de micrófono y seleccionar el dispositivo de hardware para permitir interacción por voz.',
        ...(this.body?.stepMicError ? { error: this.body.stepMicError } : {}),
      },
      step3: {
        title: 'Prueba de voz y comprobación de escucha',
        description: 'Comprobar la captación de audio y transcripción en tiempo real leyendo la frase de prueba.',
        status: isVoiceDone ? 'done' : 'pending',
        goal: 'Comprobar que el usuario es escuchado y comprendido con total claridad antes de abrir la exploración.',
        ...(this.body?.stepVoiceError ? { error: this.body.stepVoiceError } : {}),
      },
    };
  }

  private formatActionPrompt(action: string, context: string): string {
    const isExplorePipEvent =
      action === AppAssistantAction.PIP_OPENED || action === AppAssistantAction.PIP_CLOSED;
    const actionPayload = {
      action,
      context,
    };
    const steps = this.buildStateMachine();
    const activeStep =
      action === AppAssistantAction.MODEL_READY
        ? { step: 1, title: steps.step1.title, status: steps.step1.status }
        : action === AppAssistantAction.CONTINUE_STEP_2 ||
            action === AppAssistantAction.MIC_CHANGED ||
            action === AppAssistantAction.MIC_GRANTED
          ? { step: 2, title: steps.step2.title, status: steps.step2.status }
          : { step: 3, title: steps.step3.title, status: steps.step3.status };

    return isExplorePipEvent
      ? `FLOATING WINDOW EVENT:\n${JSON.stringify(actionPayload)}\n\nRespond naturally, warmly, and concisely in "speech".`
      : `CURRENT SETUP STEP:\n${JSON.stringify({ ...activeStep, ...actionPayload })}\n\nTurn goal: guide this step naturally, warmly, and concisely.`;
  }

  private resolveAssistantSpeakingSetupStatus(): string | null {
    const isModelStep1 =
      Boolean(this.body?.modelReady) &&
      !this.body?.stepModelDone &&
      !this.body?.isSpeakingInitialIntro &&
      this.body?.step === 'setup';
    const isStep2Mic =
      Boolean(this.body?.modelReady) &&
      (this.body?.setupStatus === SetupStatus.MIC_STEPPER ||
        this.body?.setupStatus === SetupStatus.MIC_ACTION ||
        this.body?.setupStatus === SetupStatus.MIC_HEADING ||
        this.body?.setupStatus === SetupStatus.MIC_PARAGRAPH);
    const isMicGranted =
      this.body?.setupStatus === SetupStatus.MIC_GRANTED_ACTION ||
      this.body?.setupStatus === SetupStatus.MIC_GRANTED_STEPPER ||
      this.body?.setupStatus === SetupStatus.MIC_GRANTED_PARAGRAPH ||
      this.body?.setupStatus === SetupStatus.UPDATING_DEVICE_SELECTOR;

    return isModelStep1
      ? SetupStatus.MODEL_AVAILABLE
      : isStep2Mic
        ? SetupStatus.READY_TO_REQUEST_MIC_STEPPER
        : isMicGranted
          ? SetupStatus.READY_TO_CONTINUE_STEP3
          : null;
  }

  private buildAssistantSpeakingPatch(stopVoicePatch: Partial<PageBody>): Partial<PageBody> | null {
    let patch: Partial<PageBody> | null = Object.keys(stopVoicePatch).length > 0 ? stopVoicePatch : null;
    const isExplore =
      this.body?.step === 'explore' || this.body?.step === 'ready' || Boolean(this.body?.isExploring);
    const nextSetupStatus = isExplore ? null : this.resolveAssistantSpeakingSetupStatus();

    if (isExplore) {
      patch = {
        ...stopVoicePatch,
        lastExploreUpdate: {
          statusText: 'Hablando...',
        },
        exploreUpdateId: (this.body?.exploreUpdateId ?? 0) + 1,
      };
    } else if (nextSetupStatus) {
      patch = {
        ...stopVoicePatch,
        setupStatus: nextSetupStatus,
      };
    }
    return this.body?.isMuted ? null : patch;
  }

  private resolveDefaultSpokenSetupStatus(): string {
    let status: string = SetupStatus.READY_TO_EXPLORE;
    if (!this.body?.stepMicDone) {
      status = SetupStatus.READY_TO_REQUEST_MIC_STEPPER;
    } else if (!this.body?.stepVoiceDone) {
      status = SetupStatus.READY_TO_CONTINUE_STEP3;
    }
    return status;
  }

  private buildSpokenSetupReadyPatch(): Partial<PageBody> {
    let nextStatus: string = SetupStatus.READY_TO_EXPLORE;
    let startVoiceCheck = false;

    switch (this.body?.setupStatus) {
      case SetupStatus.MIC_STEPPER:
      case SetupStatus.MIC_ACTION:
        nextStatus = this.body?.stepMicDone
          ? SetupStatus.READY_TO_CONTINUE_STEP3
          : SetupStatus.READY_TO_REQUEST_MIC_STEPPER;
        break;
      case SetupStatus.MIC_GRANTED_ACTION:
      case SetupStatus.MIC_GRANTED_STEPPER:
      case SetupStatus.MIC_GRANTED_PARAGRAPH:
      case SetupStatus.UPDATING_DEVICE_SELECTOR:
      case SetupStatus.READY_TO_CONTINUE_STEP3:
        nextStatus = SetupStatus.READY_TO_CONTINUE_STEP3;
        break;
      case SetupStatus.VOICE_CHECK_STEPPER:
      case SetupStatus.VOICE_CHECK_HEADING:
      case SetupStatus.VOICE_CHECK_PARAGRAPH:
      case SetupStatus.VOICE_CHECK_ACTION:
      case SetupStatus.VOICE_CHECK_LISTENING_STEPPER:
      case SetupStatus.VOICE_CHECK_LISTENING:
      case SetupStatus.EXPLORE_STEPPER:
      case SetupStatus.EXPLORE_HEADING:
      case SetupStatus.EXPLORE_PARAGRAPH:
      case SetupStatus.EXPLORE_ACTION:
      case SetupStatus.REMOVING_DEVICE_SELECTOR:
      case SetupStatus.READY_TO_START_EXPLORE:
        nextStatus = !this.body?.stepVoiceDone
          ? SetupStatus.VOICE_CHECK_LISTENING_STEPPER
          : SetupStatus.READY_TO_EXPLORE;
        startVoiceCheck = !this.body?.stepVoiceDone;
        break;
      case SetupStatus.VOICE_CHECK_VALIDATED:
      case SetupStatus.VOICE_CHECK_VALIDATED_PARAGRAPH:
      case SetupStatus.VOICE_CHECK_VALIDATED_ACTION:
        nextStatus = SetupStatus.READY_TO_EXPLORE;
        break;
      default:
        nextStatus = this.resolveDefaultSpokenSetupStatus();
        break;
    }

    return {
      setupStatus: nextStatus,
      ...(startVoiceCheck ? { isVoiceChecking: true } : {}),
      pendingAssistantThink: undefined,
    };
  }

  private resolveModelReadySpokenPatch(): Partial<PageBody> | null {
    let patch: Partial<PageBody> | null = null;
    if (!this.body?.stepModelDone) {
      patch = {
        stepModelDone: true,
        setupStatus: SetupStatus.MODEL_SPOKEN,
        hasIntroduced: true,
        pendingAssistantThink: undefined,
      };
    } else if (this.body?.setupStatus !== SetupStatus.MODEL_READY_STEPPER) {
      patch = this.buildSpokenSetupReadyPatch();
    }
    return patch;
  }

  private buildSpokenSetupPhasePatch(): Partial<PageBody> | null {
    let patch: Partial<PageBody> | null = null;
    if (Boolean(this.body?.isSpeakingInitialIntro) && !this.body?.stepModelDone) {
      const deferredThink =
        this.body?.queuedInitialThink ??
        (this.body?.modelReady ? AppAssistantAction.MODEL_READY : undefined);
      patch = {
        isSpeakingInitialIntro: false,
        queuedInitialThink: undefined,
        ...(deferredThink ? { pendingAssistantThink: deferredThink } : {}),
      };
    } else if (this.body?.modelReady) {
      patch = this.resolveModelReadySpokenPatch();
    }
    return patch;
  }

  private resolveAssistantSpokenPatch(): Partial<PageBody> | null {
    const isExplore =
      this.body?.step === 'explore' || this.body?.step === 'ready' || Boolean(this.body?.isExploring);
    const isPipNotOpen = !this.body?.isPipOpen;
    const isMuted = Boolean(this.body?.isMuted);
    const shouldResumeListen =
      this.body?.readySyncPhase === 'pending-listen' || Boolean(this.body?.isSpeakingPipGreeting);
    const explorePatch: Partial<PageBody> = {
      ...(shouldResumeListen ? { isSpeakingPipGreeting: false, readySyncPhase: 'listen' } : {}),
      lastExploreUpdate: {
        statusText: 'Escuchando...',
      },
      exploreUpdateId: (this.body?.exploreUpdateId ?? 0) + 1,
    };
    return isExplore && (isPipNotOpen || isMuted)
      ? null
      : isExplore
        ? explorePatch
        : this.buildSpokenSetupPhasePatch();
  }

  private buildVoiceCheckChunkPatch(transcript: string): Partial<PageBody> {
    const targetPhrase = STEP3_TEST_PHRASE;
    const { matchedLen, isValidated } = this.evaluateVoiceCheckMatch(targetPhrase, transcript);
    let patch: Partial<PageBody>;
    if (isValidated) {
      const validatedMessage = this.renderVoiceCheckHtml(
        targetPhrase,
        transcript,
        true,
        false,
        targetPhrase.length,
      );
      patch = {
        stepVoiceDone: true,
        isVoiceChecking: false,
        voiceStopRequestId: (this.body?.voiceStopRequestId ?? 0) + 1,
        lastVoiceTranscript: transcript,
        lastVoiceMessage: validatedMessage,
        pendingAssistantThink: AppAssistantAction.VOICE_VALIDATED,
        setupStatus: SetupStatus.VOICE_CHECK_VALIDATED,
      };
    } else {
      const listeningMessage = this.renderVoiceCheckHtml(
        targetPhrase,
        transcript,
        false,
        false,
        matchedLen,
      );
      patch = {
        lastListeningMessage: listeningMessage,
        listeningUpdateId: (this.body?.listeningUpdateId ?? 0) + 1,
      };
    }
    return patch;
  }

  private buildStartupMicCheckPatch(status?: {
    audio?: string;
    devices?: MediaDevice[];
    error?: string;
  }): Partial<PageBody> {
    const devices = status?.devices ?? [];
    const defaultDevice = devices.find((d) => d.isDefault) ?? devices[0];
    let patch: Partial<PageBody>;
    if (status?.audio === 'granted') {
      patch = {
        devices,
        selectedDeviceId: this.body?.selectedDeviceId ?? defaultDevice?.deviceId,
        stepMicDone: true,
        stepMicError: undefined,
        pendingStartupMicCheck: false,
        step: 'explore',
      };
    } else {
      patch = {
        devices,
        selectedDeviceId: this.body?.selectedDeviceId ?? defaultDevice?.deviceId ?? 'default',
        stepModelDone: true,
        stepMicDone: false,
        stepMicError: undefined,
        pendingStartupMicCheck: false,
        resumeFromMicStep: true,
        step: 'setup',
      };
    }
    return patch;
  }

  private buildLiveMediaStatusPatch(status?: {
    audio?: string;
    devices?: MediaDevice[];
    error?: string;
  }): Partial<PageBody> | null {
    let patch: Partial<PageBody> | null = null;
    switch (status?.audio) {
      case 'granted': {
        const devices = status.devices ?? [];
        const defaultDevice = devices.find((d) => d.isDefault) ?? devices[0];
        const isUserRequest = Boolean(this.body?.isRequestingMic);
        patch = {
          devices,
          selectedDeviceId: this.body?.selectedDeviceId ?? defaultDevice?.deviceId,
          stepMicDone: true,
          stepMicError: undefined,
          isRequestingMic: false,
          setupStatus: SetupStatus.MIC_GRANTED_STEPPER,
          ...(isUserRequest ? { pendingAssistantThink: AppAssistantAction.MIC_GRANTED } : {}),
        };
        break;
      }
      case 'denied': {
        patch = {
          stepMicDone: false,
          stepMicError: status.error ?? 'Permiso de micrófono no concedido',
          isRequestingMic: false,
          pendingAssistantThink: AppAssistantAction.MIC_ERROR,
        };
        break;
      }
      default: {
        const devices = status?.devices ?? [];
        if (devices.length > 0) {
          patch = { devices };
        }
        break;
      }
    }
    return patch;
  }

  private resolveSupportedLanguage(rawLanguage?: string): SupportedLanguage {
    const primary = rawLanguage
      ? (rawLanguage.split('-')[0].toLowerCase() as SupportedLanguage)
      : undefined;
    return primary && (SUPPORTED_LANGUAGES as readonly string[]).includes(primary)
      ? primary
      : DEFAULT_LANGUAGE;
  }

  private resolveAssistantConfiguration(language: string = DEFAULT_LANGUAGE) {
    return {
      ...DEFAULT_ASSISTANT_CONFIG,
      language,
    };
  }

  private scanVoiceCheckTokens(
    words: string[],
    tokens: Array<{ canonical: string[]; end: number; optional?: boolean }>,
  ): { maxEnd: number; matchedContentCount: number } {
    const matchesToken = (word: string, canonical: string[]): boolean =>
      canonical.some((c) => (c.length <= 3 ? word === c : word === c || word.includes(c)));
    let maxEnd = 0;
    let tokenIdx = 0;
    let matchedContentCount = 0;

    for (const word of words) {
      let searchIdx = tokenIdx;
      let done = false;
      while (searchIdx < tokens.length && !done) {
        const token = tokens[searchIdx];
        const isHit = matchesToken(word, token.canonical);
        const canSkip = token.optional === true || (tokenIdx === 0 && searchIdx === 0);
        if (isHit) {
          maxEnd = token.end;
          matchedContentCount += token.optional ? 0 : 1;
          tokenIdx = searchIdx + 1;
          done = true;
        } else {
          done = !canSkip;
          searchIdx += canSkip ? 1 : 0;
        }
      }
    }

    return { maxEnd, matchedContentCount };
  }

  private evaluateVoiceCheckWords(
    words: string[],
    target: string,
  ): { matchedLen: number; isValidated: boolean } {
    const tokens: Array<{ canonical: string[]; end: number; optional?: boolean }> = [
      { canonical: ['hola', 'buenos'], end: 4 },
      { canonical: ['nhiko', 'nico', 'niko', 'miko', 'hiko'], end: 11 },
      { canonical: ['busca', 'busco', 'buscar'], end: 17 },
      { canonical: ['un', 'el'], end: 20, optional: true },
      { canonical: ['piso', 'casa', 'apartamento'], end: 25 },
      { canonical: ['luminoso', 'luminosa', 'amplio'], end: 34 },
      { canonical: ['en'], end: 37, optional: true },
      { canonical: ['el'], end: 40, optional: true },
      { canonical: ['centro', 'medio'], end: target.length },
    ];
    const { maxEnd, matchedContentCount } = this.scanVoiceCheckTokens(words, tokens);
    const matchedLen = Math.min(target.length, maxEnd);

    const hasGreeting = words.some((w) => w === 'hola' || w === 'buenos');
    const hasName = words.some((w) =>
      ['nhiko', 'niko', 'nico', 'miko', 'hiko'].some((n) => w.includes(n)),
    );
    const hasSearch = words.some((w) =>
      ['busca', 'busco', 'buscar', 'encuentra'].some((s) => w.includes(s)),
    );
    const hasProperty = words.some((w) =>
      ['piso', 'apartamento', 'casa'].some((p) => w.includes(p)),
    );
    const hasFeature = words.some((w) => w.includes('luminos') || w === 'luz');
    const hasLocation = words.some((w) => w.includes('centr'));
    const hasCoreSubject = hasSearch || hasProperty;
    const hasKeyModifiers = hasFeature && hasLocation;
    const hasContext = hasGreeting || hasName || (hasSearch && hasProperty);
    const isFullKeyMatch = hasCoreSubject && hasKeyModifiers && hasContext;

    return {
      matchedLen,
      isValidated: (matchedLen >= 38 && matchedContentCount >= 4) || isFullKeyMatch,
    };
  }

  /** Evaluates progressive phrase match and strict validation for Step 3 voice check. */
  private evaluateVoiceCheckMatch(
    target: string,
    transcript: string,
  ): { matchedLen: number; isValidated: boolean } {
    const normalized = transcript
      ? transcript
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase()
          .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      : '';
    const words = normalized.split(/\s+/).filter(Boolean);
    return words.length > 0
      ? this.evaluateVoiceCheckWords(words, target)
      : { matchedLen: 0, isValidated: false };
  }

  private renderVoiceCheckHtml(
    target: string,
    transcript: string = '',
    isValidated: boolean = false,
    isError: boolean = false,
    matchedLen: number = 0,
  ): string {
    let html = '';
    if (isValidated) {
      html =
        `<div style="color: var(--md-sys-color-on-surface-variant, #49454F); margin-bottom: 12px; font-size: 0.95rem; text-align: center;">` +
        `¡Prueba de voz superada con éxito! Te he entendido a la perfección.` +
        `</div>` +
        `<div style="background: rgba(46, 125, 50, 0.08); border: 2px solid #2e7d32; border-radius: 14px; padding: 16px 20px; font-size: 1.15rem; line-height: 1.5; text-align: center; letter-spacing: 0.2px;">` +
        `«<span style="color: #2e7d32; font-weight: 700;">${target}</span>»` +
        `<div style="margin-top: 12px; display: flex; align-items: center; justify-content: center; gap: 8px; font-size: 1rem; font-weight: 700; color: #2e7d32;">` +
        `<span>✅</span> OK — Frase reconocida correctamente` +
        `</div>` +
        `</div>` +
        `<div style="margin-top: 12px; font-size: 0.88rem; color: var(--md-sys-color-on-surface-variant, #49454F); text-align: center;">` +
        `Pulsa en <strong>"Comenzar a explorar"</strong> para abrir la ventana flotante.` +
        `</div>`;
    } else if (isError) {
      html =
        `<div style="color: var(--md-sys-color-on-surface-variant, #49454F); margin-bottom: 12px; font-size: 0.95rem; text-align: center;">` +
        `No se pudo comprobar la voz. Puedes continuar o reintentar la prueba.` +
        `</div>` +
        `<div style="background: rgba(198, 40, 40, 0.08); border: 2px solid #c62828; border-radius: 14px; padding: 16px 20px; font-size: 1.15rem; line-height: 1.5; text-align: center; letter-spacing: 0.2px;">` +
        `«<span style="color: #c62828; font-weight: 600;">${target}</span>»` +
        `<div style="margin-top: 12px; display: flex; align-items: center; justify-content: center; gap: 8px; font-size: 1rem; font-weight: 700; color: #c62828;">` +
        `<span>❌</span> KO — No se pudo verificar la voz` +
        `</div>` +
        `</div>`;
    } else {
      const hasMatched = matchedLen > 0;
      const illuminatedPart = hasMatched
        ? `<span style="color: #2e7d32; font-weight: 700; text-shadow: 0 0 1px rgba(46, 125, 50, 0.4);">${target.slice(0, matchedLen)}</span>`
        : '';
      const pendingPart = `<span style="color: rgba(20, 33, 61, 0.35); font-weight: 400;">${target.slice(matchedLen)}</span>`;
      const feedbackStatus = transcript.trim()
        ? `🎙️ <span>"${transcript}"</span>`
        : `🎙️ Esperando que comiences a hablar...`;

      html =
        `<div style="color: var(--md-sys-color-on-surface-variant, #49454F); margin-bottom: 12px; font-size: 0.95rem; text-align: center;">` +
        `Lee en voz alta la siguiente frase para comprobar tu pronunciación:` +
        `</div>` +
        `<div style="background: rgba(20, 33, 61, 0.04); border: 1.5px solid rgba(20, 33, 61, 0.15); border-radius: 14px; padding: 16px 20px; font-size: 1.15rem; line-height: 1.5; text-align: center; letter-spacing: 0.2px;">` +
        `«${illuminatedPart}${pendingPart}»` +
        `<div style="margin-top: 12px; font-size: 0.88rem; color: #14213D; font-weight: 500; display: flex; align-items: center; justify-content: center; gap: 6px;">` +
        `${feedbackStatus}` +
        `</div>` +
        `</div>`;
    }
    return html;
  }

  private isMeaningfulRequirementValue(value: unknown): boolean {
    let result = typeof value === 'number' || typeof value === 'boolean';
    if (Array.isArray(value)) {
      result = value.length > 0;
    } else if (typeof value === 'string') {
      result = value.trim().length > 0;
    }
    return result;
  }

  private hasMeaningfulRequirements(requirements?: Record<string, unknown> | null): boolean {
    let result = false;
    if (requirements && typeof requirements === 'object') {
      result = Object.values(requirements).some((value) =>
        this.isMeaningfulRequirementValue(value),
      );
    }
    return result;
  }

  private buildIncompatibleMessage(missing: string[]): string {
    const labels: Record<string, string> = {
      old_chrome: 'Chrome/Chromium 116 o superior',
      no_media_devices: 'Acceso a micrófono (MediaDevices)',
      no_audio_worklet: 'AudioWorklet API',
      no_speech_recognition: 'Reconocimiento de voz (SpeechRecognition)',
      no_document_pip: 'Document Picture-in-Picture',
      no_indexeddb: 'Almacenamiento IndexedDB',
      no_cache_api: 'Cache API',
      low_ram: 'Al menos 4 GB de memoria RAM',
      low_cpu_cores: 'Al menos 4 hilos de CPU',
      low_storage: 'Al menos 350 MB libres en disco',
      offline_without_nano: 'Conexión a internet o Gemini Nano local disponible',
    };
    const readable = missing.map((code) => labels[code] ?? code).join(', ');
    return `No se cumplen los requisitos mínimos para ejecutar Nhiko: ${readable}.`;
  }

  // --- Reactive Disposition & Storage Decorators ---

  @onDispositionPresent('browser')
  private onBrowserHydrateUserData(): void {
    this.pulse(CommunicationSignalType.GET, {
      event: 'user-data.snapshot',
    });
  }

  @onDispositionPresent('browser')
  private onBrowserCheckSetupCompleted(): void {
    this.pulse(StorageSignalType.GET, {
      key: 'nhiko.setup.completed',
    });
  }

  @onDispositionEqual('pendingStartupMicCheck', true)
  private onStartupMicCheck(): void {
    this.pulse(MediaSignalType.QUERY, { audio: true });
  }

  @onDispositionEqual('isSuitabilityRequested', true)
  private onSuitabilityRequested(): void {
    this.pulse(
      AssistantSignalType.CHECK_SUITABILITY,
      {},
      `${this.id}:${PagesAssistantUca.__ID__}`,
    );
  }

  @onDispositionEqual('isSuitabilityRequested', true)
  private onBrowserSuitabilityRequested(): void {
    this.pulse(BrowserSignalType.CHECK_SUITABILITY, {
      includeDocumentPip: true,
    });
  }

  @onDispositionPresent<AssistantSuitabilityResult>('resolvedSuitability')
  private onSuitabilityConfirmed(suitability: AssistantSuitabilityResult): void {
    const missing = suitability.missingRequired ?? [];
    const payload =
      suitability.compatible === false || missing.length > 0
        ? {
            status: SetupStatus.INCOMPATIBLE_PARAGRAPH,
            message: this.buildIncompatibleMessage(missing),
          }
        : {
            status: SetupStatus.COMPATIBLE_PARAGRAPH,
          };
    this.pulse(SetupSignalType.UPDATE, payload);
  }

  @onDispositionEqual('lastSetupAction', 'start-download')
  private onStartDownload(): void {
    const language = this.body?.language ?? DEFAULT_LANGUAGE;
    this.pulse(
      AssistantSignalType.CONFIGURE,
      this.resolveAssistantConfiguration(language),
      `${this.id}:${PagesAssistantUca.__ID__}`,
    );
  }

  @onDispositionChanged<number>('loadingSpeechId')
  private onLoadingSpeechTrigger(speechId?: number): void {
    const isExploreStep = this.body?.step === 'explore' || Boolean(this.body?.isExploring);
    if (speechId && !isExploreStep) {
      const language = this.resolveSupportedLanguage(this.body?.language);
      const speechTexts = LOADING_SPEECH_BY_LANGUAGE[language];
      const payload = { text: speechTexts.initialSetup };
      const target = `${this.id}:${PagesAssistantUca.__ID__}`;
      this.pulse(AssistantSignalType.SPEAK, payload, target);
    }
  }

  @onDispositionEqual('isDownloadingModel', true)
  private onDownloadingModelTrigger(): void {
    this.pulse(
      AssistantSignalType.DOWNLOAD,
      {},
      `${this.id}:${PagesAssistantUca.__ID__}`,
    );
  }

  @onDispositionEqual('isModelDownloaded', true)
  private onModelDownloadedWarmup(): void {
    const language = this.body?.language ?? DEFAULT_LANGUAGE;
    this.pulse(
      AssistantSignalType.PREPARE,
      {
        language,
      },
      `${this.id}:${PagesAssistantUca.__ID__}`,
    );
  }

  @onDispositionEqual('isVoiceChecking', true)
  private onVoiceCheckingActive(): void {
    this.pulse(SpeechRecognitionSignalType.START, {
      lang: 'es-ES',
      continuous: true,
      interimResults: true,
    });
  }

  @onDispositionChanged<number>('voiceStopRequestId')
  private onVoiceStopRequestIdChanged(stopId?: number): void {
    if (stopId) {
      this.pulse(SpeechRecognitionSignalType.STOP, {});
    }
  }

  @onDispositionChanged<number>('exploreUpdateId')
  private onExploreUpdateIdChanged(updateId?: number): void {
    if (updateId && this.body?.lastExploreUpdate) {
      this.pulse(ExploreSignalType.UPDATE, this.body.lastExploreUpdate);
    }
  }

  @onDispositionChanged<number>('listeningUpdateId')
  private onListeningUpdateIdChanged(updateId?: number): void {
    if (updateId && this.body?.lastListeningMessage) {
      this.pulse(SetupSignalType.UPDATE, {
        status: SetupStatus.VOICE_CHECK_LISTENING,
        message: this.body.lastListeningMessage,
      });
    }
  }

  @onDispositionChanged<number>('micRequestId')
  private onMicRequestIdChanged(requestId?: number): void {
    if (requestId) {
      const selectedDeviceId = this.body?.selectedDeviceId;
      const audioConstraint =
        selectedDeviceId && selectedDeviceId !== 'default'
          ? { deviceId: { exact: selectedDeviceId } }
          : true;
      this.pulse(MediaSignalType.REQUEST, { audio: audioConstraint });
    }
  }

  @onDispositionEqual('isExploreWarmupRequested', true)
  private onExploreWarmupRequested(): void {
    const language = this.body?.language ?? DEFAULT_LANGUAGE;
    this.pulse(
      AssistantSignalType.PREPARE,
      { language, isExploring: true },
      `${this.id}:${PagesAssistantUca.__ID__}`,
    );
  }

  @onDispositionChanged<number>('muteSyncEventId')
  private onMuteSyncChanged(eventId?: number): void {
    if (eventId) {
      const muted = Boolean(this.body?.isMuted);
      this.pulse(CommunicationSignalType.SET, {
        event: AssistantSignalType.WAIT,
        value: {
          reason: muted ? 'user-mute' : 'user-unmute',
          muted,
          timestamp: Date.now(),
        },
      });
    }
  }

  @onDispositionChanged<number>('sidePanelOpenEventId')
  private onSidePanelOpenChanged(eventId?: number): void {
    if (eventId) {
      const callPayload = {
        event: 'side-panel.call',
        value: {
          callId: `pip_side_panel_${Date.now()}`,
          name: 'open_saved_properties',
          args: {},
        },
      };
      this.pulse(CommunicationSignalType.SET, callPayload);
    }
  }

  @onStorageChanged<{ requirements?: Record<string, unknown> }>('user-data.snapshot')
  private handleUserDataSnapshotChanged(
    signal: Signal<{ requirements?: Record<string, unknown> }>,
  ): void {
    const req = signal?.value?.requirements;
    if (req) {
      this.updateDisposition({
        latestUserRequirements: req,
        ...(this.body?.isExploring || this.body?.step === 'explore'
          ? {
              lastExploreUpdate: {
                requirements: req,
                ...(this.body?.language ? { language: this.body.language } : {}),
              },
              exploreUpdateId: (this.body?.exploreUpdateId ?? 0) + 1,
            }
          : {}),
      });
    }
  }

  @onStorageChanged<{ taskId?: string; confirmationId?: string; summary?: string }>(
    'brain.confirmation-required',
  )
  private handleBrainConfirmationRequired(
    signal: Signal<{ taskId?: string; confirmationId?: string; summary?: string }>,
  ): void {
    const data = signal?.value;
    if (data?.taskId && data?.confirmationId && data?.summary) {
      this.updateDisposition({
        lastExploreUpdate: {
          pendingConfirmation: {
            taskId: data.taskId,
            confirmationId: data.confirmationId,
            summary: data.summary,
          },
          ...(this.body?.language ? { language: this.body.language } : {}),
        },
        exploreUpdateId: (this.body?.exploreUpdateId ?? 0) + 1,
      });
    }
  }

  @onStorageChanged<{
    mode?: 'compact' | 'expand';
    reason?: 'voice' | 'navigation';
    timestamp?: number;
  }>('pip.compact-prompt')
  private handlePipCompactPromptChanged(
    signal: Signal<{
      mode?: 'compact' | 'expand';
      reason?: 'voice' | 'navigation';
      timestamp?: number;
    }>,
  ): void {
    const data = signal?.value;
    if (this.body?.isPipOpen && (data?.mode === 'compact' || data?.mode === 'expand')) {
      this.updateDisposition({
        lastExploreUpdate: {
          compactPrompt: {
            mode: data.mode,
            reason: data.reason ?? 'voice',
            timestamp: data.timestamp ?? Date.now(),
          },
          ...(this.body?.language ? { language: this.body.language } : {}),
        },
        exploreUpdateId: (this.body?.exploreUpdateId ?? 0) + 1,
      });
    }
  }

  @onStorageChanged<{
    kind?: string;
    url?: string | null;
  }>('navigation.event')
  private handleNavigationEventChanged(
    signal: Signal<{
      kind?: string;
      url?: string | null;
    }>,
  ): void {
    const data = signal?.value;
    const isHttpNavigation =
      data?.kind === 'page-changed' &&
      typeof data?.url === 'string' &&
      /^https?:\/\//i.test(data.url);
    const hasRequirements = this.hasMeaningfulRequirements(this.body?.latestUserRequirements);
    if (
      this.body?.isPipOpen &&
      !this.body?.hasSuggestedCompactOnNav &&
      isHttpNavigation &&
      hasRequirements
    ) {
      this.updateDisposition({
        hasSuggestedCompactOnNav: true,
        lastExploreUpdate: {
          compactPrompt: {
            mode: 'compact',
            reason: 'navigation',
            timestamp: Date.now(),
          },
          ...(this.body?.language ? { language: this.body.language } : {}),
        },
        exploreUpdateId: (this.body?.exploreUpdateId ?? 0) + 1,
      });
    }
  }

  @onDispositionPresent<{
    taskId: string;
    confirmationId: string;
    approved: boolean;
    timestamp: number;
  }>('pendingConfirmationResponse')
  private onPendingConfirmationResponse(payload: {
    taskId: string;
    confirmationId: string;
    approved: boolean;
    timestamp: number;
  }): void {
    this.pulse(CommunicationSignalType.SET, {
      event: 'brain.confirmation-response',
      value: payload,
    });
  }

  @onDispositionChanged('setupStatus')
  private onSetupStatusChanged(): void {
    const status = this.body?.setupStatus;
    if (status) {
      const isVoiceValidated = status === SetupStatus.VOICE_CHECK_VALIDATED;
      const isExploreFallbackWithMessage =
        status === SetupStatus.READY_TO_EXPLORE && Boolean(this.body?.lastVoiceMessage);
      const message = isVoiceValidated
        ? this.body?.lastVoiceMessage ||
          this.renderVoiceCheckHtml(
            STEP3_TEST_PHRASE,
            this.body?.lastVoiceTranscript,
            true,
            false,
            STEP3_TEST_PHRASE.length,
          )
        : isExploreFallbackWithMessage
          ? this.body?.lastVoiceMessage
          : undefined;

      this.pulse(SetupSignalType.UPDATE, {
        status,
        devices: this.body?.devices,
        selectedDeviceId: this.body?.selectedDeviceId,
        ...(message ? { message } : {}),
      });
    }
  }

  @onDispositionEqual('stepMicDone', true)
  private onMicGrantedSync(): void {
    this.pulse(SetupSignalType.MIC_GRANTED, {
      devices: this.body?.devices ?? [],
    });
  }

  @onDispositionEqual('stepMicDone', false)
  private onMicDeniedSync(): void {
    this.pulse(SetupSignalType.MIC_DENIED, {
      error: this.body?.stepMicError ?? 'Permiso de micrófono no concedido',
    });
  }

  @onDispositionPresent('pendingAssistantThink')
  private onPendingAssistantThink(): void {
    const action = this.body?.pendingAssistantThink;
    if (action) {
      let contextDesc = '';
      let thinkContext: Record<string, unknown> = { action };

      switch (action) {
        case AppAssistantAction.MODEL_READY: {
          contextDesc =
            'Ya te has presentado durante la carga, así que NO vuelvas a presentarte ni digas tu nombre otra vez. Confirma con cercanía y brevedad en primera persona que ya has terminado de cargar todo en local en el navegador con total privacidad, e indica al usuario que pulse en el botón "Continuar" para configurar el micrófono.';
          thinkContext = { step: 'model', ready: true };
          break;
        }
        case AppAssistantAction.CONTINUE_STEP_2: {
          const devices = this.body?.devices ?? [];
          const defaultDevice =
            devices.find((d) => d.deviceId === this.body?.selectedDeviceId) ??
            devices.find((d) => d.isDefault) ??
            devices[0];
          const defaultDeviceName = defaultDevice?.label || 'el micrófono predeterminado del sistema';
          const deviceNames = devices
            .map((d, i) => `${d.label || `Micrófono ${i + 1}`}${d.deviceId === defaultDevice?.deviceId ? ' (seleccionado por defecto)' : ''}`)
            .join(', ');
          const devicesSummary =
            devices.length > 0
              ? `Se han detectado ${devices.length} dispositivos en el selector: [${deviceNames}]. El dispositivo seleccionado por defecto es: "${defaultDeviceName}".`
              : 'En pantalla se muestra un selector desplegable interactivo para elegir el micrófono de entrada.';

          contextDesc =
            `Habéis avanzado al Paso 2: acceso al micrófono. En la interfaz se presenta un selector desplegable con los micrófonos disponibles (${devicesSummary}) y el botón "Permitir micrófono". ` +
            `Dile al usuario en primera persona con cercanía y naturalidad que has preseleccionado "${defaultDeviceName}", pero que si prefiere otro puede cambiarlo en el desplegable, y anímale a pulsar en "Permitir micrófono" para interactuar por voz contigo. Prohibido terminantemente mencionar la palabra grabación o grabar.`;

          thinkContext = {
            step: 'mic',
            phase: 'presentation',
            hasDeviceList: true,
            devicesCount: devices.length,
            defaultDevice: {
              deviceId: defaultDevice?.deviceId,
              label: defaultDeviceName,
              isDefault: Boolean(defaultDevice?.isDefault),
            },
            selectedDevice: {
              deviceId: defaultDevice?.deviceId,
              label: defaultDeviceName,
            },
            availableDevices: devices.map((d) => ({
              deviceId: d.deviceId,
              label: d.label || 'Micrófono del sistema',
              isDefault: Boolean(d.isDefault),
            })),
            actionButton: 'Permitir micrófono',
          };
          break;
        }
        case AppAssistantAction.MIC_GRANTED: {
          contextDesc =
            'El usuario ha concedido el permiso de micrófono en el Paso 2. Confirma con entusiasmo y cercanía que el micrófono está configurado e indícale que pulse en el botón "Continuar" para realizar una breve prueba de voz.';
          thinkContext = { step: 'mic', granted: true };
          break;
        }
        case AppAssistantAction.CONTINUE_STEP_3: {
          contextDesc =
            'Habéis avanzado al Paso 3: comprobación de voz. Explica con cercanía que para comprobar que le escuchas bien, debe leer en voz alta la frase que aparece en pantalla: «Hola Nhiko, busca un piso luminoso en el centro».';
          thinkContext = { step: 'voice-check', action: 'read_sentence' };
          break;
        }
        case AppAssistantAction.VOICE_VALIDATED: {
          contextDesc =
            'El usuario ha leído la frase de prueba y has comprobado que su voz se escucha y transcribe con total claridad. Confirma con alegría y cercanía que le escuchas perfecto e indícale que pulse en el botón "Comenzar a explorar" para abrir la ventana flotante.';
          thinkContext = { step: 'voice-check', validated: true, transcript: this.body?.lastVoiceTranscript };
          break;
        }
        case AppAssistantAction.MIC_ERROR: {
          contextDesc =
            'Explica con calma que active el permiso de micrófono y pulse en "Reintentar permiso" para poder hablar contigo.';
          thinkContext = { step: 'mic', error: 'permission_denied' };
          break;
        }
        case AppAssistantAction.MIC_CHANGED: {
          const devices = this.body?.devices ?? [];
          const device = devices.find((d) => d.deviceId === this.body?.selectedDeviceId);
          const deviceName = device?.label ? `"${device.label}"` : 'el nuevo micrófono';
          const isGranted = Boolean(this.body?.stepMicDone);

          contextDesc = isGranted
            ? `El usuario ha cambiado el micrófono activo a ${deviceName}. ` +
              `Confirma con cercanía que te has conectado correctamente a ese micrófono.`
            : `El usuario acaba de seleccionar ${deviceName} en el selector desplegable del Paso 2. ` +
              `Confirma con naturalidad y cercanía que has tomado nota de su elección (${deviceName}) y anímale a pulsar en "Permitir micrófono" para autorizar el acceso y poder hablar. Prohibido terminantemente mencionar la palabra grabación o grabar.`;

          thinkContext = {
            step: 'mic',
            action: 'select_device',
            selectedDeviceId: this.body?.selectedDeviceId,
            selectedDeviceLabel: device?.label,
            micGranted: isGranted,
          };
          break;
        }
        case AppAssistantAction.PIP_CLOSED: {
          contextDesc =
            'Despídete con brevedad y cercanía confirmando que te quedas en pausa hasta que vuelva, e indica con naturalidad que pulse en "Explorar" cuando quiera reanudar.';
          thinkContext = { step: 'explore', event: 'pip_closed' };
          break;
        }
        case AppAssistantAction.PIP_OPENED: {
          const cameFromSetup = Boolean(this.body?.stepModelDone);
          contextDesc = cameFromSetup
            ? 'Ya te has presentado y saludado durante la configuración: PROHIBIDO volver a decir "Hola", "Bienvenido" o "soy Nhiko". Entra directo al grano con naturalidad explicando brevemente que desde esta ventana flotante ya puede pedirte buscar pisos, contrastar ofertas o consultar tasaciones e hipotecas.'
            : 'Dale una bienvenida directa y cercana a la ventana flotante como Nhiko, su consultor inmobiliario de confianza (sin decir nunca "compañero humano"), explicando con naturalidad que ya puede pedirte buscar pisos, contrastar ofertas o consultar tasaciones e hipotecas.';
          thinkContext = { step: 'explore', event: 'pip_opened', cameFromSetup };
          break;
        }
        default:
          break;
      }

      const prompt = this.formatActionPrompt(action, contextDesc);

      this.pulse(
        AssistantSignalType.THINK,
        {
          prompt,
          context: thinkContext,
        },
        `${this.id}:${PagesAssistantUca.__ID__}`,
      );
    }
  }

  @onDispositionEqual('step', 'onboarding')
  private onStartOnboarding(): void {
    this.pulse(OnboardingSignalType.RENDER, {});
  }

  @onDispositionEqual('step', 'setup')
  private onStartSetup(): void {
    const language = this.body?.language ?? DEFAULT_LANGUAGE;
    this.pulse(SetupSignalType.RENDER, {
      language,
      parentTo: '#app',
    });
  }

  @onDispositionEqual('step', 'explore')
  private onStartExplore(): void {
    this.pulse(ExploreSignalType.RENDER, {
      isModelActive: Boolean(this.body?.modelReady),
      parentTo: '#app',
      openPipImmediate: Boolean(this.body?.modelReady),
      ...(this.body?.language ? { language: this.body.language } : {}),
      ...(this.body?.latestUserRequirements
        ? { requirements: this.body.latestUserRequirements }
        : {}),
    });
  }

  @onDispositionEqual('step', 'explore')
  private onStartExplorePersistSetupCompleted(): void {
    this.pulse(StorageSignalType.SET, {
      key: 'nhiko.setup.completed',
      value: true,
    });
  }

  @onDispositionEqual('step', 'explore')
  private onStartExploreSyncCompleted(): void {
    this.pulse(CommunicationSignalType.SET, {
      event: 'nhiko.setup.completed',
      value: { setupCompleted: true, timestamp: Date.now() },
    });
  }

  @onDispositionEqual('readySyncPhase', 'completed')
  private onReadySyncCompleted(): void {
    this.pulse(CommunicationSignalType.SET, {
    event: 'nhiko.setup.completed',
    value: { setupCompleted: true, timestamp: Date.now() },
  });
  }

  @onDispositionEqual('readySyncPhase', 'listen')
  private onReadySyncListen(): void {
    this.pulse(CommunicationSignalType.SET, {
    event: 'assistant.listen',
    value: {
      language: 'es-ES',
      continuous: true,
      deviceId: this.body?.selectedDeviceId,
      timestamp: Date.now(),
    },
  });
  }

  @onDispositionEqual('readySyncPhase', 'render')
  private onReadySyncRender(): void {
  }

  @onDispositionChanged<boolean>('online')
  private onOnlineChanged(online: boolean): void {
    this.pulse(CommunicationSignalType.SET, {
    event: BrowserSignalType.ONLINE,
    value: { online },
  });
  }

  @onDispositionChanged<string | undefined>('selectedDeviceId')
  private onSelectedDeviceIdChanged(deviceId: string | undefined): void {
    if(deviceId) {
    this.pulse(CommunicationSignalType.SET, {
      event: 'media.selected-audio-device',
      value: { deviceId },
    });
  }
  }
}

export default PageAppUca;
