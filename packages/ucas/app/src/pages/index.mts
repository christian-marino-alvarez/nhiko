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
import { dispatchStorageChanged, onStorageChanged } from '@nhiko/capability-communication/decorators';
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
  STEP3_VOICE_CHECK_INTRO_HTML,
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
  ASSISTANT_STORAGE_EVENTS,
  SignalType as AssistantSignalType,
  DataType as AssistantDataType,
} from '@nhiko/uca-assistant/constants';
import type {
  AssistantSuitabilityResult,
  AssistantProgressResult,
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
  BCP47_LOCALE_BY_LANGUAGE,
  DEFAULT_ASSISTANT_CONFIG,
  DEFAULT_LANGUAGE,
  EXPLORE_ASSISTANT_CONFIG,
  EXPLORE_STATUS_TEXT_BY_LANGUAGE,
  INITIAL_SETUP_INTRO_SPEECH_BY_LANGUAGE,
  SETUP_STEP_DIRECTIVES,
  SUPPORTED_LANGUAGES,
  type SupportedLanguage,
} from '../constants.mjs';
import type { PageBody } from '../types.mjs';

const PAGE_DATA_TYPE = {
  NOTIFICATION: 'uca::notification',
  EVENT: 'uca::event',
} as const;

type BrainConfirmationCategory =
  | 'site_access'
  | 'page_interaction'
  | 'filters'
  | 'form_fill'
  | 'form_submit';

const VALID_CONFIRMATION_CATEGORIES: ReadonlySet<string> = new Set<BrainConfirmationCategory>([
  'site_access',
  'page_interaction',
  'filters',
  'form_fill',
  'form_submit',
]);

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
        description: 'Emit pre-LLM Step 1 voice introduction during initial local model download',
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

  private buildClearedPendingSlotsPatch(): Partial<PageBody> {
    return {
      pendingAssistantThink: null,
      pendingInitialIntroSpeech: null,
      pendingPipLifecycleEvent: null,
      pendingMuteSync: null,
      pendingSidePanelOpen: null,
      pendingWorkspaceOpen: null,
      pendingMicRequest: null,
      pendingVoiceStop: null,
      pendingExploreUpdate: null,
      pendingListeningUpdate: null,
      pendingConfirmationResponse: null,
    };
  }

  private handleBrowserDetected(signal: Signal): void {
    const context = this.extractPayload<BrowserContext>(signal.value);
    if (context) {
      const rawLanguage = context.navigator?.language;
      const language = this.resolveSupportedLanguage(rawLanguage);
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({
        ...cleared,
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
      const cleared = this.buildClearedPendingSlotsPatch();
      const targetPatch: Partial<PageBody> = isCompleted
        ? { pendingStartupMicCheck: true }
        : { step: 'onboarding' };
      this.updateDisposition({
        ...cleared,
        ...targetPatch,
      });
    }
  }

  private handleStorageError(signal: Signal): void {
    const payload = this.extractPayload<StorageErrorPayload>(signal.value);
    if (!this.body?.step && !this.body?.pendingStartupMicCheck && payload?.operation === 'get') {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({
        ...cleared,
        step: 'onboarding',
      });
    }
  }

  private handleOnline(): void {
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      online: true,
    });
  }

  private handleOffline(): void {
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      online: false,
    });
  }

  private handleOnboardingRendered(): void {
  }

  private handleOnboardingEvent(): void {
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      step: 'setup',
    });
  }

  private handleSetupRendered(): void {
    const cleared = this.buildClearedPendingSlotsPatch();
    const patch: Partial<PageBody> = this.body?.resumeFromMicStep
      ? {
          setupStatus: SetupStatus.MIC_STEPPER,
          lastSetupAction: 'start-download',
        }
      : {
          isSuitabilityRequested: true,
        };
    this.updateDisposition({ ...cleared, ...patch });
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
      const cleared = this.buildClearedPendingSlotsPatch();
      const resolvedSuitability = this.combineSuitabilityResults(
        this.body?.suitability,
        pageSuitability,
      );
      this.updateDisposition({
        ...cleared,
        pageBrowserSuitability: pageSuitability,
        ...(resolvedSuitability ? { resolvedSuitability } : {}),
      });
    }
  }

  private handleAssistantSuitability(signal: Signal): void {
    const suitability = this.extractPayload<AssistantSuitabilityResult>(signal.value);
    if (suitability) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const resolvedSuitability = this.combineSuitabilityResults(
        suitability,
        this.body?.pageBrowserSuitability,
      );
      this.updateDisposition({
        ...cleared,
        suitability,
        ...(resolvedSuitability ? { resolvedSuitability } : {}),
      });
    }
  }

  private handleSetupEvent(signal: Signal): void {
    const payload = this.extractPayload<SetupEventPayload>(signal.value);
    const action = payload?.action;
    const now = Date.now();
    let patch: Partial<PageBody> | null = null;

    switch (action) {
      case 'start-download':
        patch = {
          lastSetupAction: 'start-download',
        };
        break;
      case 'continue-step2': {
        const devices = this.body?.devices ?? [];
        const defaultDevice = devices.find((d) => d.isDefault) ?? devices[0];
        const initialDeviceId = this.body?.selectedDeviceId ?? defaultDevice?.deviceId ?? 'default';
        patch = {
          stepModelDone: true,
          isSpeakingInitialIntro: false,
          queuedInitialThink: null,
          selectedDeviceId: initialDeviceId,
          setupStatus: SetupStatus.MIC_STEPPER,
          pendingAssistantThink: { action: AppAssistantAction.CONTINUE_STEP_2, timestamp: now },
        };
        break;
      }
      case 'continue-step3':
        patch = {
          setupStatus: SetupStatus.EXPLORE_STEPPER,
          pendingAssistantThink: { action: AppAssistantAction.CONTINUE_STEP_3, timestamp: now },
        };
        break;
      case 'explore':
        patch = {
          step: 'explore',
          isExploring: true,
          isSpeakingInitialIntro: false,
          queuedInitialThink: null,
        };
        break;
      default:
        break;
    }

    if (patch) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({ ...cleared, ...patch });
    }
  }

  private handleAssistantAvailable(_signal: Signal): void {
    const isSetupDownloadStep =
      this.body?.step === 'setup' && this.body?.lastSetupAction === 'start-download';
    const isAlreadyInitiated = Boolean(
      this.body?.modelReady || this.body?.isModelDownloaded || this.body?.isDownloadingModel,
    );
    const isExploreConfiguring = Boolean(
      this.body?.exploreWarmupPhase === 'configuring' && !this.body?.modelReady,
    );
    let patch: Partial<PageBody> | null = null;
    if (isSetupDownloadStep && !isAlreadyInitiated) {
      patch = this.buildSetupDownloadStartPatch();
    } else if (isExploreConfiguring) {
      patch = { exploreWarmupPhase: 'preparing' };
    }
    if (patch) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({ ...cleared, ...patch });
    }
  }

  private handleAssistantProgress(signal: Signal): void {
    const payload = this.extractPayload<AssistantProgressResult>(signal.value);
    const percentage = payload?.percentage ?? 0;
    const isDone = percentage >= 100;
    const isDownloading = this.body?.lastSetupAction === 'start-download' && !this.body?.isModelDownloaded;
    const cleared = this.buildClearedPendingSlotsPatch();

    this.updateDisposition({
      ...cleared,
      ...(isDone && isDownloading ? { isModelDownloaded: true } : {}),
    });
  }

  private buildAssistantReadyPatch(isExploreStep: boolean): Partial<PageBody> {
    let patch: Partial<PageBody>;
    if (isExploreStep) {
      patch = {
        modelReady: true,
        exploreWarmupPhase: 'ready',
        hasIntroduced: true,
        pendingExploreUpdate: { isModelActive: true },
      };
    } else {
      patch = this.buildSetupReadyPatch();
    }
    return patch;
  }

  private handleAssistantReady(_signal: Signal): void {
    const isAlreadyReady = Boolean(this.body?.modelReady);
    if (!isAlreadyReady) {
      const isExploreStep = this.body?.step === 'explore' || Boolean(this.body?.isExploring);
      const cleared = this.buildClearedPendingSlotsPatch();
      const patch = this.buildAssistantReadyPatch(isExploreStep);
      this.updateDisposition({ ...cleared, ...patch });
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
      const cleared = this.buildClearedPendingSlotsPatch();
      const statusText = this.resolveExploreStatusText(isDone ? 'listening' : 'speaking');
      this.updateDisposition({
        ...cleared,
        pendingExploreUpdate: {
          assistantText: text,
          statusText,
        },
      });
    }
  }

  private handleAssistantTranscript(signal: Signal): void {
    const chunk = signal.value;
    if (chunk && (this.body?.isExploring || this.body?.step === 'explore')) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const statusText = this.resolveExploreStatusText('listening');
      this.updateDisposition({
        ...cleared,
        pendingExploreUpdate: {
          transcriptChunk: chunk,
          statusText,
        },
      });
    }
  }

  private handleAssistantSpeaking(_signal: Signal): void {
    const stopVoicePatch: Partial<PageBody> = this.body?.isVoiceChecking
      ? {
          isVoiceChecking: false,
          pendingVoiceStop: { timestamp: Date.now() },
        }
      : {};
    const patch = this.buildAssistantSpeakingPatch(stopVoicePatch);
    if (patch) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({ ...cleared, ...patch });
    }
  }

  private handleAssistantSpoken(_signal: Signal): void {
    const patch = this.resolveAssistantSpokenPatch();
    if (patch) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({ ...cleared, ...patch });
    }
  }

  private handleSpeechRecognitionChunk(signal: Signal): void {
    const chunk = signal.value as { delta?: string; text?: string; isFinal?: boolean } | undefined;
    const transcript = (chunk?.text || chunk?.delta || '').trim();
    if (transcript && this.body?.isVoiceChecking && !this.body?.stepVoiceDone) {
      const cleared = this.buildClearedPendingSlotsPatch();
      const patch = this.buildVoiceCheckChunkPatch(transcript);
      this.updateDisposition({ ...cleared, ...patch });
    }
  }

  private handleSpeechRecognitionError(_signal: Signal): void {
    const errorMessage = this.renderVoiceCheckHtml(STEP3_TEST_PHRASE, '', false, true, 0);
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      stepVoiceDone: true,
      isVoiceChecking: false,
      lastVoiceMessage: errorMessage,
      setupStatus: SetupStatus.READY_TO_EXPLORE,
    });
  }

  private handleSetupRequestMic(): void {
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      isRequestingMic: true,
      pendingMicRequest: { timestamp: Date.now() },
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
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({ ...cleared, ...patch });
    }
  }

  private handleMediaDevices(signal: Signal): void {
    const devices = (signal.value as MediaDevice[]) ?? [];
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      devices,
    });
  }

  private handleSetupSelectDevice(signal: Signal): void {
    const payload = signal.value as { deviceId?: string } | undefined;
    const deviceId = payload?.deviceId ?? 'default';
    if (this.body?.selectedDeviceId !== deviceId) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({
        ...cleared,
        selectedDeviceId: deviceId,
        pendingAssistantThink: {
          action: AppAssistantAction.MIC_CHANGED,
          timestamp: Date.now(),
        },
      });
    }
  }

  private handleExploreRendered(): void {
    if (!this.body?.modelReady && !this.body?.exploreWarmupPhase) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({
        ...cleared,
        exploreWarmupPhase: 'configuring',
      });
    }
  }

  private handleExplorePipOpened(): void {
    const now = Date.now();
    const language = this.resolveSupportedLanguage(this.body?.language);
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      isPipOpen: true,
      isMuted: false,
      isSpeakingPipGreeting: true,
      readySyncPhase: 'pending-listen',
      pendingPipLifecycleEvent: {
        event: ASSISTANT_STORAGE_EVENTS.PIP_OPENED,
        language,
        timestamp: now,
      },
      ...(this.body?.latestUserRequirements
        ? {
            pendingExploreUpdate: {
              requirements: this.body.latestUserRequirements,
              language,
            },
          }
        : {}),
    });
  }

  private handleExplorePipClosed(): void {
    const now = Date.now();
    const language = this.resolveSupportedLanguage(this.body?.language);
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      isPipOpen: false,
      isMuted: false,
      isSpeakingPipGreeting: false,
      readySyncPhase: null,
      pendingPipLifecycleEvent: {
        event: ASSISTANT_STORAGE_EVENTS.PIP_CLOSED,
        language,
        muted: Boolean(this.body?.isMuted),
        timestamp: now,
      },
    });
  }

  private handleExploreEvent(signal: Signal): void {
    const payload = signal.value as
      | {
          type?: string;
          muted?: boolean;
          tab?: string;
          taskId?: string;
          confirmationId?: string;
          approved?: boolean;
          rememberForSite?: boolean;
        }
      | undefined;
    const now = Date.now();
    let patch: Partial<PageBody> | null = null;
    switch (payload?.type) {
      case 'toggle-mute': {
        const muted = Boolean(payload.muted);
        patch = {
          isMuted: muted,
          pendingMuteSync: { muted, timestamp: now },
        };
        break;
      }
      case 'open-side-panel':
        patch = {
          pendingSidePanelOpen: {
            callId: `pip_side_panel_${now}`,
            timestamp: now,
          },
        };
        break;
      case 'open-workspace': {
        const requestedTab =
          typeof payload.tab === 'string' && payload.tab.trim().length > 0
            ? payload.tab.trim()
            : 'properties';
        patch = {
          pendingWorkspaceOpen: {
            tab: requestedTab,
            timestamp: now,
          },
        };
        break;
      }
      case 'confirm-action':
        if (payload.taskId && payload.confirmationId) {
          patch = {
            pendingConfirmationResponse: {
              taskId: payload.taskId,
              confirmationId: payload.confirmationId,
              approved: Boolean(payload.approved),
              rememberForSite: Boolean(payload.rememberForSite),
              source: 'pip',
              timestamp: now,
            },
            pendingExploreUpdate: { pendingConfirmation: null },
          };
        }
        break;
      default:
        break;
    }
    if (patch) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({ ...cleared, ...patch });
    }
  }

  private handleCommunicationChanged(signal: Signal): void {
    dispatchStorageChanged(this, signal);
  }

  private handleAssistantError(_signal: Signal): void {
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

    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      isSpeakingInitialIntro: false,
      queuedInitialThink: null,
      setupStatus: recoveryStatus,
    });
  }

  private handleCommunicationSetCompleted(signal: Signal): void {
    const payload = signal.value as { event?: string } | undefined;
    let patch: Partial<PageBody> | null = null;

    switch (payload?.event) {
      case 'nhiko.setup.completed': {
        const canListenNow =
          Boolean(this.body?.isPipOpen) &&
          Boolean(this.body?.modelReady) &&
          !this.body?.isSpeakingPipGreeting;
        patch = {
          readySyncPhase: canListenNow ? 'listen' : 'pending-listen',
        };
        break;
      }
      case 'assistant.listen':
        patch = {
          readySyncPhase: null,
        };
        break;
      default:
        break;
    }

    if (patch) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({ ...cleared, ...patch });
    }
  }

  // --- Pure Builders, Resolvers & Render Helpers ---

  private buildSetupDownloadStartPatch(): Partial<PageBody> {
    const shouldSpeakIntro = !this.body?.resumeFromMicStep && !this.body?.hasIntroduced;
    let patch: Partial<PageBody> = { isDownloadingModel: true };
    if (shouldSpeakIntro) {
      const language = this.resolveSupportedLanguage(this.body?.language);
      const text = INITIAL_SETUP_INTRO_SPEECH_BY_LANGUAGE[language];
      patch = {
        isDownloadingModel: true,
        isSpeakingInitialIntro: true,
        pendingInitialIntroSpeech: { text, timestamp: Date.now() },
      };
    }
    return patch;
  }

  private buildSetupReadyPatch(): Partial<PageBody> {
    const shouldDeferForIntro =
      !this.body?.resumeFromMicStep && Boolean(this.body?.isSpeakingInitialIntro);
    let patch: Partial<PageBody>;
    if (shouldDeferForIntro) {
      patch = {
        modelReady: true,
        queuedInitialThink: { action: AppAssistantAction.MODEL_READY, timestamp: Date.now() },
      };
    } else {
      const nextAction = this.body?.resumeFromMicStep
        ? AppAssistantAction.CONTINUE_STEP_2
        : AppAssistantAction.MODEL_READY;
      patch = {
        modelReady: true,
        pendingAssistantThink: { action: nextAction, timestamp: Date.now() },
        ...(this.body?.resumeFromMicStep ? { resumeFromMicStep: false } : {}),
      };
    }
    return patch;
  }

  private buildInitialIntroSpokenPatch(): Partial<PageBody> {
    const deferredThink =
      this.body?.queuedInitialThink ??
      (this.body?.modelReady
        ? { action: AppAssistantAction.MODEL_READY, timestamp: Date.now() }
        : null);
    return {
      isSpeakingInitialIntro: false,
      queuedInitialThink: null,
      ...(deferredThink ? { pendingAssistantThink: deferredThink } : {}),
    };
  }

  private resolveExploreStatusText(state: 'speaking' | 'listening'): string {
    const lang = this.resolveSupportedLanguage(this.body?.language);
    return EXPLORE_STATUS_TEXT_BY_LANGUAGE[lang][state];
  }

  private resolveBcp47Locale(rawLanguage?: string): string {
    const lang = this.resolveSupportedLanguage(rawLanguage);
    return BCP47_LOCALE_BY_LANGUAGE[lang];
  }

  private buildSetupDeviceContext(): Record<string, unknown> {
    const devices = this.body?.devices ?? [];
    const selected =
      devices.find((d) => d.deviceId === this.body?.selectedDeviceId) ??
      devices.find((d) => d.isDefault) ??
      devices[0];
    return {
      devicesCount: devices.length,
      selectedDevice: {
        deviceId: selected?.deviceId,
        label: selected?.label ?? undefined,
        isDefault: Boolean(selected?.isDefault),
      },
      availableDevices: devices.map((d) => ({
        deviceId: d.deviceId,
        label: d.label ?? undefined,
        isDefault: Boolean(d.isDefault),
      })),
      micGranted: Boolean(this.body?.stepMicDone),
    };
  }

  private buildSetupActionContext(action: string): Record<string, unknown> {
    let extra: Record<string, unknown> = {};
    switch (action) {
      case AppAssistantAction.MODEL_READY:
        extra = { ready: true };
        break;
      case AppAssistantAction.CONTINUE_STEP_2:
      case AppAssistantAction.MIC_CHANGED:
        extra = this.buildSetupDeviceContext();
        break;
      case AppAssistantAction.MIC_GRANTED:
        extra = { micGranted: true };
        break;
      case AppAssistantAction.CONTINUE_STEP_3:
        extra = { testPhrase: STEP3_TEST_PHRASE };
        break;
      case AppAssistantAction.VOICE_VALIDATED:
        extra = { validated: true, transcript: this.body?.lastVoiceTranscript };
        break;
      case AppAssistantAction.MIC_ERROR:
        extra = { error: 'permission_denied' };
        break;
      default:
        break;
    }
    const language = this.resolveSupportedLanguage(this.body?.language);
    const descriptor = SETUP_STEP_DIRECTIVES[action];
    return {
      language,
      step: descriptor?.step ?? 'model',
      action,
      ...extra,
    };
  }

  private buildSetupThinkRequest(action: string): {
    prompt: string;
    context: Record<string, unknown>;
  } {
    const context = this.buildSetupActionContext(action);
    const descriptor = SETUP_STEP_DIRECTIVES[action];
    const goal =
      descriptor?.goal ??
      'Guide the user concisely through the active setup step in the active session language.';
    const prompt = `<context>\n${JSON.stringify(context)}\n</context>\n##\n<directive>\n${goal}\n</directive>`;
    return { prompt, context };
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

    let status: string | null = null;
    if (isMicGranted) {
      status = SetupStatus.READY_TO_CONTINUE_STEP3;
    }
    if (isStep2Mic) {
      status = SetupStatus.READY_TO_REQUEST_MIC_STEPPER;
    }
    if (isModelStep1) {
      status = SetupStatus.MODEL_AVAILABLE;
    }
    return status;
  }

  private buildAssistantSpeakingPatch(stopVoicePatch: Partial<PageBody>): Partial<PageBody> | null {
    let patch: Partial<PageBody> | null = Object.keys(stopVoicePatch).length > 0 ? stopVoicePatch : null;
    const isExplore =
      this.body?.step === 'explore' || this.body?.step === 'ready' || Boolean(this.body?.isExploring);
    const nextSetupStatus = isExplore ? null : this.resolveAssistantSpeakingSetupStatus();

    if (isExplore) {
      const statusText = this.resolveExploreStatusText('speaking');
      patch = {
        ...stopVoicePatch,
        pendingExploreUpdate: {
          statusText,
        },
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
      pendingAssistantThink: null,
    };
  }

  private resolveModelReadySpokenPatch(): Partial<PageBody> | null {
    let patch: Partial<PageBody> | null = null;
    if (!this.body?.stepModelDone) {
      patch = {
        stepModelDone: true,
        setupStatus: SetupStatus.MODEL_SPOKEN,
        hasIntroduced: true,
        pendingAssistantThink: null,
      };
    } else if (this.body?.setupStatus !== SetupStatus.MODEL_READY_STEPPER) {
      patch = this.buildSpokenSetupReadyPatch();
    }
    return patch;
  }

  private buildSpokenSetupPhasePatch(): Partial<PageBody> | null {
    let patch: Partial<PageBody> | null = null;
    if (this.body?.isSpeakingInitialIntro && !this.body?.stepModelDone) {
      patch = this.buildInitialIntroSpokenPatch();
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
    let patch: Partial<PageBody> | null = null;
    if (isExplore && !isPipNotOpen && !isMuted) {
      const statusText = this.resolveExploreStatusText('listening');
      patch = {
        ...(shouldResumeListen ? { isSpeakingPipGreeting: false, readySyncPhase: 'listen' } : {}),
        pendingExploreUpdate: {
          statusText,
        },
      };
    } else if (!isExplore) {
      patch = this.buildSpokenSetupPhasePatch();
    }
    return patch;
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
        pendingVoiceStop: { timestamp: Date.now() },
        lastVoiceTranscript: transcript,
        lastVoiceMessage: validatedMessage,
        pendingAssistantThink: {
          action: AppAssistantAction.VOICE_VALIDATED,
          timestamp: Date.now(),
        },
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
        pendingListeningUpdate: {
          message: listeningMessage,
          timestamp: Date.now(),
        },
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
        hasIntroduced: true,
        isExploring: true,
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
          ...(isUserRequest
            ? {
                pendingAssistantThink: {
                  action: AppAssistantAction.MIC_GRANTED,
                  timestamp: Date.now(),
                },
              }
            : {}),
        };
        break;
      }
      case 'denied': {
        patch = {
          stepMicDone: false,
          stepMicError: status.error ?? 'Permiso de micrófono no concedido',
          isRequestingMic: false,
          pendingAssistantThink: {
            action: AppAssistantAction.MIC_ERROR,
            timestamp: Date.now(),
          },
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

  private resolveAssistantConfiguration(
    language: string = DEFAULT_LANGUAGE,
    isExploring: boolean = false,
  ) {
    const base = isExploring ? EXPLORE_ASSISTANT_CONFIG : DEFAULT_ASSISTANT_CONFIG;
    return {
      ...base,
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
        `${STEP3_VOICE_CHECK_INTRO_HTML}` +
        `<div style="background: rgba(20, 33, 61, 0.04); border: 1.5px solid rgba(20, 33, 61, 0.15); border-radius: 14px; padding: 16px 20px; font-size: 1.15rem; line-height: 1.5; text-align: center; letter-spacing: 0.2px;">` +
        `«${illuminatedPart}${pendingPart}»` +
        `<div style="margin-top: 12px; font-size: 0.88rem; color: #14213D; font-weight: 500; display: flex; align-items: center; justify-content: center; gap: 6px;">` +
        `${feedbackStatus}` +
        `</div>` +
        `</div>`;
    }
    return html;
  }

  private buildPendingConfirmationPayload(
    taskId: string,
    confirmationId: string,
    title: string,
    voiceCommand: string,
    data: {
      summary?: string;
      summaries?: string[];
      category?: BrainConfirmationCategory;
      origin?: string;
      rememberable?: boolean;
      rememberVoiceCommand?: string;
      expiresAt?: number;
    },
  ) {
    const summaries = Array.isArray(data.summaries)
      ? data.summaries.filter((item): item is string => typeof item === 'string')
      : undefined;
    const isValidCategory =
      typeof data.category === 'string' && VALID_CONFIRMATION_CATEGORIES.has(data.category);
    const category = isValidCategory
      ? (data.category as BrainConfirmationCategory)
      : undefined;
    const origin =
      typeof data.origin === 'string' && data.origin.trim().length > 0
        ? data.origin.trim()
        : undefined;
    const rememberable =
      typeof data.rememberable === 'boolean' ? data.rememberable : undefined;
    const rememberVoiceCommand =
      typeof data.rememberVoiceCommand === 'string' &&
      data.rememberVoiceCommand.trim().length > 0
        ? data.rememberVoiceCommand.trim()
        : undefined;
    const expiresAt = typeof data.expiresAt === 'number' ? data.expiresAt : undefined;
    return {
      taskId,
      confirmationId,
      title,
      summary: data.summary ?? '',
      voiceCommand,
      ...(summaries !== undefined ? { summaries } : {}),
      ...(category !== undefined ? { category } : {}),
      ...(origin !== undefined ? { origin } : {}),
      ...(rememberable !== undefined ? { rememberable } : {}),
      ...(rememberVoiceCommand !== undefined ? { rememberVoiceCommand } : {}),
      ...(expiresAt !== undefined ? { expiresAt } : {}),
    };
  }

  private buildBrainConfirmationPatch(data?: {
    cleared?: boolean;
    taskId?: string;
    confirmationId?: string;
    title?: string;
    summary?: string;
    summaries?: string[];
    category?: BrainConfirmationCategory;
    origin?: string;
    rememberable?: boolean;
    rememberVoiceCommand?: string;
    voiceCommand?: string;
    expiresAt?: number;
  }): Partial<PageBody> | null {
    let patch: Partial<PageBody> | null = null;
    const taskId = typeof data?.taskId === 'string' ? data.taskId.trim() : '';
    const confirmationId =
      typeof data?.confirmationId === 'string' ? data.confirmationId.trim() : '';
    const title = typeof data?.title === 'string' ? data.title.trim() : '';
    const voiceCommand =
      typeof data?.voiceCommand === 'string' ? data.voiceCommand.trim() : '';
    const hasValidSummary = typeof data?.summary === 'string';
    const isValidPending = Boolean(
      taskId && confirmationId && title && voiceCommand && hasValidSummary,
    );
    if (data?.cleared === true) {
      patch = {
        pendingExploreUpdate: { pendingConfirmation: null },
      };
    } else if (isValidPending && data) {
      const pendingConfirmation = this.buildPendingConfirmationPayload(
        taskId,
        confirmationId,
        title,
        voiceCommand,
        data,
      );
      patch = {
        pendingExploreUpdate: {
          pendingConfirmation,
          ...(this.body?.language ? { language: this.body.language } : {}),
        },
      };
    }
    return patch;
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

  // --- Reactive Storage & Disposition Decorators ---

  @onStorageChanged<{ requirements?: Record<string, unknown> }>('user-data.snapshot')
  private handleUserDataSnapshotChanged(
    signal: Signal<{ requirements?: Record<string, unknown> }>,
  ): void {
    const req = signal?.value?.requirements;
    if (req) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({
        ...cleared,
        latestUserRequirements: req,
        ...(this.body?.isExploring || this.body?.step === 'explore'
          ? {
              pendingExploreUpdate: {
                requirements: req,
                ...(this.body?.language ? { language: this.body.language } : {}),
              },
            }
          : {}),
      });
    }
  }

  @onStorageChanged<{
    cleared?: boolean;
    taskId?: string;
    confirmationId?: string;
    title?: string;
    summary?: string;
    summaries?: string[];
    category?: BrainConfirmationCategory;
    origin?: string;
    rememberable?: boolean;
    rememberVoiceCommand?: string;
    voiceCommand?: string;
    expiresAt?: number;
  }>('brain.confirmation-required')
  private handleBrainConfirmationRequired(
    signal: Signal<{
      cleared?: boolean;
      taskId?: string;
      confirmationId?: string;
      title?: string;
      summary?: string;
      summaries?: string[];
      category?: BrainConfirmationCategory;
      origin?: string;
      rememberable?: boolean;
      rememberVoiceCommand?: string;
      voiceCommand?: string;
      expiresAt?: number;
    }>,
  ): void {
    const patch = this.buildBrainConfirmationPatch(signal?.value);
    if (patch) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({ ...cleared, ...patch });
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
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({
        ...cleared,
        pendingExploreUpdate: {
          compactPrompt: {
            mode: data.mode,
            reason: data.reason ?? 'voice',
            timestamp: data.timestamp ?? Date.now(),
          },
          ...(this.body?.language ? { language: this.body.language } : {}),
        },
      });
    }
  }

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
    const config = this.resolveAssistantConfiguration(language, false);
    this.pulse(
      AssistantSignalType.CONFIGURE,
      config,
      `${this.id}:${PagesAssistantUca.__ID__}`,
    );
  }

  @onDispositionEqual('isDownloadingModel', true)
  private onDownloadingModelTrigger(): void {
    this.pulse(
      AssistantSignalType.DOWNLOAD,
      {},
      `${this.id}:${PagesAssistantUca.__ID__}`,
    );
  }

  @onDispositionPresent<{ text: string; timestamp: number }>('pendingInitialIntroSpeech')
  private onInitialIntroSpeechRequested(payload: { text: string; timestamp: number }): void {
    const isExploreStep = this.body?.step === 'explore' || Boolean(this.body?.isExploring);
    if (!isExploreStep && payload.text) {
      this.pulse(
        AssistantSignalType.SPEAK,
        { text: payload.text },
        `${this.id}:${PagesAssistantUca.__ID__}`,
      );
    }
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
    const lang = this.resolveBcp47Locale(this.body?.language);
    this.pulse(SpeechRecognitionSignalType.START, {
      lang,
      continuous: true,
      interimResults: true,
    });
  }

  @onDispositionPresent<{ timestamp: number }>('pendingVoiceStop')
  private onVoiceStopRequested(): void {
    this.pulse(SpeechRecognitionSignalType.STOP, {});
  }

  @onDispositionPresent<Record<string, unknown>>('pendingExploreUpdate')
  private onExploreUpdateRequested(payload: Record<string, unknown>): void {
    this.pulse(ExploreSignalType.UPDATE, payload);
  }

  @onDispositionPresent<{ message: string; timestamp: number }>('pendingListeningUpdate')
  private onListeningUpdateRequested(payload: { message: string }): void {
    this.pulse(SetupSignalType.UPDATE, {
      status: SetupStatus.VOICE_CHECK_LISTENING,
      message: payload.message,
    });
  }

  @onDispositionPresent<{ timestamp: number }>('pendingMicRequest')
  private onMicRequestTriggered(): void {
    const selectedDeviceId = this.body?.selectedDeviceId;
    const audioConstraint =
      selectedDeviceId && selectedDeviceId !== 'default'
        ? { deviceId: { exact: selectedDeviceId } }
        : true;
    this.pulse(MediaSignalType.REQUEST, { audio: audioConstraint });
  }

  @onDispositionEqual('exploreWarmupPhase', 'configuring')
  private onExploreWarmupConfigure(): void {
    const language = this.body?.language ?? DEFAULT_LANGUAGE;
    const config = this.resolveAssistantConfiguration(language, true);
    this.pulse(
      AssistantSignalType.CONFIGURE,
      config,
      `${this.id}:${PagesAssistantUca.__ID__}`,
    );
  }

  @onDispositionEqual('exploreWarmupPhase', 'preparing')
  private onExploreWarmupPrepare(): void {
    const language = this.body?.language ?? DEFAULT_LANGUAGE;
    this.pulse(
      AssistantSignalType.PREPARE,
      { language, isExploring: true },
      `${this.id}:${PagesAssistantUca.__ID__}`,
    );
  }

  @onDispositionPresent<{
    event: string;
    language: string;
    muted?: boolean;
    timestamp: number;
  }>('pendingPipLifecycleEvent')
  private onPipLifecycleEventRequested(payload: {
    event: string;
    language: string;
    muted?: boolean;
    timestamp: number;
  }): void {
    this.pulse(CommunicationSignalType.SET, {
      event: payload.event,
      value: {
        language: payload.language,
        ...(typeof payload.muted === 'boolean' ? { muted: payload.muted } : {}),
        timestamp: payload.timestamp,
      },
    });
  }

  @onDispositionPresent<{ muted: boolean; timestamp: number }>('pendingMuteSync')
  private onMuteSyncRequested(payload: { muted: boolean; timestamp: number }): void {
    this.pulse(CommunicationSignalType.SET, {
      event: AssistantSignalType.WAIT,
      value: {
        reason: payload.muted ? 'user-mute' : 'user-unmute',
        muted: payload.muted,
        timestamp: payload.timestamp,
      },
    });
  }

  @onDispositionPresent<{ callId: string; timestamp: number }>('pendingSidePanelOpen')
  private onSidePanelOpenRequested(payload: { callId: string }): void {
    const callPayload = {
      event: 'side-panel.call',
      value: {
        callId: payload.callId,
        name: 'open_saved_properties',
        args: {},
      },
    };
    this.pulse(CommunicationSignalType.SET, callPayload);
  }

  @onDispositionPresent<{ tab: string; timestamp: number }>('pendingWorkspaceOpen')
  private onWorkspaceOpenRequested(payload: { tab: string; timestamp: number }): void {
    this.pulse(CommunicationSignalType.SET, {
      event: 'workspace.open',
      value: {
        tab: payload.tab,
        timestamp: payload.timestamp,
      },
    });
  }

  @onDispositionPresent<{
    taskId: string;
    confirmationId: string;
    approved: boolean;
    rememberForSite?: boolean;
    source: 'voice' | 'pip';
    timestamp: number;
  }>('pendingConfirmationResponse')
  private onPendingConfirmationResponse(payload: {
    taskId: string;
    confirmationId: string;
    approved: boolean;
    rememberForSite?: boolean;
    source: 'voice' | 'pip';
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

  @onDispositionPresent<{ action: string; timestamp: number }>('pendingAssistantThink')
  private onPendingAssistantThink(payload: { action: string }): void {
    const { prompt, context } = this.buildSetupThinkRequest(payload.action);
    this.pulse(
      AssistantSignalType.THINK,
      {
        prompt,
        context,
        emitFields: false,
      },
      `${this.id}:${PagesAssistantUca.__ID__}`,
    );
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

  @onDispositionEqual('readySyncPhase', 'listen')
  private onReadySyncListen(): void {
    const language = this.resolveBcp47Locale(this.body?.language);
    this.pulse(CommunicationSignalType.SET, {
      event: 'assistant.listen',
      value: {
        language,
        continuous: true,
        deviceId: this.body?.selectedDeviceId,
        timestamp: Date.now(),
      },
    });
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
