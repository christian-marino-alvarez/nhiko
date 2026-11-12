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
  type BrowserContext,
} from '@nhiko/capability-browser/pages';
import {
  Communication,
  SignalType as CommunicationSignalType,
  DataType as CommunicationDataType,
  setPayloadSchema,
} from '@nhiko/capability-communication/pages';
import { OnboardingUca } from '@nhiko/uca-onboarding/pages';
import { SignalType as OnboardingSignalType } from '@nhiko/uca-onboarding/types';
import { SetupUca } from '@nhiko/uca-setup/pages';
import {
  SignalType as SetupSignalType,
  DataType as SetupDataType,
  type SetupEventPayload,
} from '@nhiko/uca-setup/types';
import { SetupStatus, DEFAULT_SETUP_STEPS } from '@nhiko/uca-setup/constants';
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
import { PageMedia } from '@nhiko/capability-media/pages';
import {
  SignalType as MediaSignalType,
  DataType as MediaDataType,
} from '@nhiko/capability-media/types';
import type { MediaDevice } from '@nhiko/capability-media/types';
import {
  DEFAULT_LANGUAGE,
  resolveSupportedLanguage,
  resolveAssistantConfiguration,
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
  lastSetupAction?: string;
  setupStatus?: string;
  pendingAssistantThink?: string;
  stepModelDone?: boolean;
  stepMicDone?: boolean;
  stepMicError?: string;
  stepExploreDone?: boolean;
  stepExploreError?: string;
  modelProgress?: number;
  isDownloadingModel?: boolean;
  isModelDownloaded?: boolean;
  modelReady?: boolean;
  hasIntroduced?: boolean;
  isExploring?: boolean;
  isSpeakingPipGreeting?: boolean;
  isRequestingMic?: boolean;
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
      AssistantSignalType.ERROR,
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
        signal: AssistantSignalType.ERROR,
        type: PAGE_DATA_TYPE.NOTIFICATION,
        description: 'Error emitido por Assistant mientras está activo',
        handler: PageAppUca.prototype.handleAssistantError,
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
        signal: AssistantSignalType.THINK,
        type: AssistantDataType.THINK_PAYLOAD,
        description: 'Solicitar al asistente inferencia cognitiva en primera persona humana',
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
      this.addToCatalog(PagesTelemetry, { source: `${this.id}:${PagesTelemetry.__ID__}` }),
      this.addToCatalog(OnboardingUca),
      this.addToCatalog(SetupUca),
      this.addToCatalog(ExploreUca),
      this.addToCatalog(PagesAssistantUca, { source: `${this.id}:${PagesAssistantUca.__ID__}` }),
    ];
  }

  protected override onReady(): void {
    this.pulse(BrowserSignalType.DETECT, {});
  }

  // --- Máquina de Estados y Prompts para Assistant ---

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
    const isExploreDone = this.body?.stepExploreDone ?? false;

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
        title: 'Apertura de exploración en Picture-in-Picture',
        description: 'Lanzar la ventana flotante Document PiP y activar la escucha interactiva y exploración asistida.',
        status: isExploreDone ? 'done' : 'pending',
        goal: 'Iniciar la experiencia interactiva multimodal de búsqueda de viviendas en segundo plano.',
        ...(this.body?.stepExploreError ? { error: this.body.stepExploreError } : {}),
      },
    };
  }

  private formatActionPrompt(action: string, context: string): string {
    const stateMachine = this.buildStateMachine();
    const actionPayload = {
      action,
      context,
    };

    return (
      `ESTADO ACTUAL DE LOS PASOS:\n` +
      `${JSON.stringify(stateMachine, null, 2)}\n\n` +
      `ACCIÓN DEL USUARIO Y CONTEXTO:\n` +
      `${JSON.stringify(actionPayload, null, 2)}\n\n` +
      `Directiva: Eres Nhiko, de género masculino. Habla siempre en primera persona como un hombre y compañero humano cercano ("yo", "un compañero", "ya estoy listo", "preparado", "te escucharé", concordancia gramatical en masculino), sé natural, cálido y conciso (1 o 2 frases orales directas para síntesis de voz), sin tecnicismos sobre modelos o hardware.\n` +
      `Responde estrictamente con un JSON que contenga "speak" con tu mensaje oral: {"speak": "..."}`
    );
  }

  private buildWarmupInstruction(): string {
    const stateMachine = this.buildStateMachine();
    return (
      `ESQUEMA DE MÁQUINA DE ESTADOS:\n` +
      `${JSON.stringify(stateMachine, null, 2)}\n\n` +
      `Directiva: Eres Nhiko, un hombre y compañero humano cercano de género masculino para buscar hogar con total privacidad en el ordenador del usuario. ` +
      `En cada acción recibirás el estado de los pasos y la acción realizada por el usuario. ` +
      `Habla siempre en primera persona con concordancia gramatical masculina ("yo", "un compañero", "ya estoy listo", "preparado", "te escucharé"), sé natural, cálido y conciso (1 o 2 frases orales directas para síntesis de voz), ` +
      `sin tecnicismos sobre modelos o hardware.\n` +
      `Responde estrictamente con un JSON que contenga "speak": {"speak": "..."}`
    );
  }

  // --- Handlers de ciclo de vida del Browser y Onboarding ---

  private handleBrowserDetected(signal: Signal): void {
    const context = this.extractPayload<BrowserContext>(signal.value);
    console.log('[PageAppUca] Browser DETECTED:', context);
    if (context) {
      let isCompleted = false;
      try {
        isCompleted =
          typeof window !== 'undefined' &&
          window.localStorage?.getItem('nhiko.setup.completed') === 'true';
      } catch {
        isCompleted = false;
      }
      const rawLanguage = context.navigator?.language;
      const language = resolveSupportedLanguage(rawLanguage);
      console.log('[PageAppUca] 🌐 Idioma resuelto para App desde Capability Browser:', { rawLanguage, language });
      this.updateDisposition({
        online: context.online,
        browser: context,
        language,
        step: isCompleted ? 'explore' : 'onboarding',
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
    console.log('[PageAppUca] Onboarding renderizado correctamente en Page');
  }

  private handleOnboardingEvent(): void {
    console.log('[PageAppUca] Onboarding evento capturado (click en comenzar), navegando a setup');
    this.updateDisposition({
      step: 'setup',
    });
  }

  // --- Handlers de Setup y Coordinación con Assistant ---

  private handleSetupRendered(): void {
    console.log('[PageAppUca] Setup renderizado en Page. Comprobando compatibilidad con Assistant...');
    this.pulse(
      AssistantSignalType.CHECK_SUITABILITY,
      {},
      `${this.id}:${PagesAssistantUca.__ID__}`,
    );
  }

  private handleAssistantSuitability(signal: Signal): void {
    const suitability = this.extractPayload<AssistantSuitabilityResult>(signal.value);
    console.log('[PageAppUca] Idoneidad recibida de Assistant:', suitability);
    this.updateDisposition({
      suitability,
    });
  }

  @onDispositionPresent('suitability')
  private onSuitabilityConfirmed(): void {
    console.log('[PageAppUca] Compatibilidad confirmada. Actualizando vista de Setup y verificando micrófono...');
    this.pulse(SetupSignalType.UPDATE, {
      status: SetupStatus.COMPATIBLE_PARAGRAPH,
    });
  }

  private handleSetupEvent(signal: Signal): void {
    const payload = this.extractPayload<SetupEventPayload>(signal.value);
    console.log('[PageAppUca] 📥 Evento de usuario recibido desde Setup:', payload);
    const action = payload?.action;

    switch (action) {
      case 'start-download':
        this.updateDisposition({
          lastSetupAction: 'start-download',
        });
        break;
      case 'continue-step2':
        this.updateDisposition({
          stepModelDone: true,
          setupStatus: SetupStatus.MIC_STEPPER,
          pendingAssistantThink: 'continuar_paso2',
        });
        break;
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

  @onDispositionEqual('lastSetupAction', 'start-download')
  private onStartDownload(): void {
    console.log('[PageAppUca] Configurando asistente e iniciando descarga de modelo...');
    const language = this.body?.language ?? DEFAULT_LANGUAGE;
    this.pulse(
      AssistantSignalType.CONFIGURE,
      resolveAssistantConfiguration(language),
      `${this.id}:${PagesAssistantUca.__ID__}`,
    );
  }

  private handleAssistantAvailable(_signal: Signal): void {
    const isAlreadyInitiated = Boolean(
      this.body?.modelReady || this.body?.isModelDownloaded || this.body?.isDownloadingModel
    );
    if (!isAlreadyInitiated) {
      console.log('[PageAppUca] Asistente disponible. Solicitando descarga de modelo...');
      this.updateDisposition({ isDownloadingModel: true });
    } else {
      console.log('[PageAppUca] Asistente ya iniciado, descargado o listo. Ignorando assistant.available redundante.');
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

  @onDispositionEqual('isModelDownloaded', true)
  private onModelDownloadedWarmup(): void {
    console.log('[PageAppUca] Descarga de modelo al 100%. Iniciando precalentamiento con esquema de pasos...');
    const language = this.body?.language ?? DEFAULT_LANGUAGE;
    this.pulse(
      AssistantSignalType.PREPARE,
      {
        language,
        systemInstruction: this.buildWarmupInstruction(),
      },
      `${this.id}:${PagesAssistantUca.__ID__}`,
    );
  }

  private handleAssistantReady(_signal: Signal): void {
    const isAlreadyReady = Boolean(this.body?.modelReady);
    if (!isAlreadyReady) {
      console.log('[PageAppUca] Modelo listo y precalentado en Assistant. Iniciando presentación (preservando carga en Step 1 hasta la primera respuesta)...');
      this.updateDisposition({
        modelReady: true,
        pendingAssistantThink: 'modelo_preparado',
      });
    } else {
      console.log('[PageAppUca] Modelo ya estaba listo previamente. Ignorando assistant.ready redundante.');
    }
  }

  private handleAssistantStream(_signal: Signal): void {
    // Preservar estado loading en Step 1 durante el streaming para reflejar carga real
  }

  private handleAssistantSpeaking(_signal: Signal): void {
    console.log('[PageAppUca] 🗣️ Assistant ha comenzado a hablar.');
    if (!this.body?.stepModelDone && this.body?.step === 'setup') {
      console.log('[PageAppUca] ⚡ Nhiko comienza a hablar en Step 1: actualizando a "Nhiko ya está configurado" (MODEL_AVAILABLE)...');
      this.updateDisposition({
        setupStatus: SetupStatus.MODEL_AVAILABLE,
      });
    }
  }

  private handleAssistantSpoken(_signal: Signal): void {
    console.log('[PageAppUca] 🔊 Locución de Assistant finalizada.');
    if (this.body?.step === 'explore' || this.body?.step === 'ready' || Boolean(this.body?.isExploring)) {
      console.log('[PageAppUca] En modo exploración. Locución de Assistant finalizada.');
      if (this.body?.readySyncPhase === 'pending-listen' || Boolean(this.body?.isSpeakingPipGreeting)) {
        this.updateDisposition({
          isSpeakingPipGreeting: false,
          readySyncPhase: 'listen',
        });
      }
      return;
    }

    if (!this.body?.stepModelDone) {
      console.log('[PageAppUca] ⚡ Locución de presentación completada: activando botón Continuar (MODEL_SPOKEN)');
      this.updateDisposition({
        stepModelDone: true,
        setupStatus: SetupStatus.MODEL_SPOKEN,
        hasIntroduced: true,
      });
      return;
    }

      let nextStatus: string = SetupStatus.READY_TO_EXPLORE;

      switch (this.body?.setupStatus) {
        case SetupStatus.MODEL_READY_STEPPER:
          // Dejar que SetupUca complete su cascada atómica (MODEL_READY_STEPPER -> MODEL_READY_PARAGRAPH -> MODEL_READY_ACTION -> READY_MODEL)
          return;
        case SetupStatus.MIC_STEPPER:
        case SetupStatus.MIC_ACTION:
          nextStatus = this.body?.stepMicDone ? SetupStatus.READY_TO_EXPLORE : SetupStatus.READY_TO_REQUEST_MIC;
          break;
        default:
          nextStatus = this.body?.stepModelDone ? SetupStatus.READY_TO_EXPLORE : SetupStatus.READY_MODEL;
          break;
      }

      this.updateDisposition({
        setupStatus: nextStatus,
        ...(this.body?.setupStatus === SetupStatus.MODEL_READY_STEPPER ? { hasIntroduced: true } : {}),
      });
    }

  private handleSetupRequestMic(): void {
    console.log('[PageAppUca] 🎙️ Solicitud de micrófono recibida de Setup. Delegando a Capability Media...');
    const selectedDeviceId = this.body?.selectedDeviceId;
    const audioConstraint =
      selectedDeviceId && selectedDeviceId !== 'default'
        ? { deviceId: { exact: selectedDeviceId } }
        : true;
    this.updateDisposition({ isRequestingMic: true });
    this.pulse(MediaSignalType.REQUEST, { audio: audioConstraint });
  }

  private handleMediaStatus(signal: Signal): void {
    const status = signal.value as
      | { audio?: string; devices?: MediaDevice[]; error?: string }
      | undefined;
    console.log('[PageAppUca] 🎙️ Estado de medios recibido de Capability Media:', status);

    switch (status?.audio) {
      case 'granted': {
        const devices = status.devices ?? [];
        const defaultDevice = devices.find((d) => d.isDefault) ?? devices[0];
        const isUserRequest = Boolean(this.body?.isRequestingMic);
        this.updateDisposition({
          devices,
          selectedDeviceId: this.body?.selectedDeviceId ?? defaultDevice?.deviceId,
          stepMicDone: true,
          stepMicError: undefined,
          isRequestingMic: false,
          ...(isUserRequest ? { pendingAssistantThink: 'microfono_concedido' } : {}),
        });
        break;
      }
      case 'denied': {
        this.updateDisposition({
          stepMicDone: false,
          stepMicError: status.error ?? 'Permiso de micrófono no concedido',
          isRequestingMic: false,
          pendingAssistantThink: 'error_microfono',
        });
        break;
      }
      default: {
        const devices = status?.devices ?? [];
        if (devices.length > 0) {
          this.updateDisposition({ devices });
        }
        break;
      }
    }
  }

  private handleMediaDevices(signal: Signal): void {
    const devices = (signal.value as MediaDevice[]) ?? [];
    console.log('[PageAppUca] 🎙️ Dispositivos multimedia actualizados:', devices);
    this.updateDisposition({
      devices,
    });
  }

  private handleSetupSelectDevice(signal: Signal): void {
    const payload = signal.value as { deviceId?: string } | undefined;
    const deviceId = payload?.deviceId ?? 'default';
    if (this.body?.selectedDeviceId === deviceId) {
      console.log('[PageAppUca] 🎙️ Ignorando cambio de micrófono redundante:', deviceId);
      return;
    }
    console.log('[PageAppUca] 🎙️ Dispositivo de micrófono seleccionado por Setup:', deviceId);
    const isMicAlreadyGranted = Boolean(this.body?.stepMicDone);
    this.updateDisposition({
      selectedDeviceId: deviceId,
      ...(isMicAlreadyGranted ? { pendingAssistantThink: 'cambio_microfono' } : {}),
    });
  }

  private handleExploreRendered(): void {
    console.log('[PageAppUca] 🎨 ExploreUca renderizado completamente en el DOM.');
  }

  private handleExplorePipOpened(): void {
    console.log('[PageAppUca] 🪟 Document PiP abierto desde ExploreUca.');
    this.updateDisposition({
      isSpeakingPipGreeting: true,
      pendingAssistantThink: 'pip_abierto',
    });
  }

  private handleExplorePipClosed(): void {
    console.log('[PageAppUca] 🪟 Document PiP cerrado desde ExploreUca.');
    this.updateDisposition({
      pendingAssistantThink: 'pip_cerrado',
    });
  }

  private handleExploreEvent(signal: Signal): void {
    console.log('[PageAppUca] 📥 Evento de ExploreUca recibido:', signal.value);
  }

  private handleAssistantError(signal: Signal): void {
    console.error('[PageAppUca] ⚠️ Error recibido de Assistant:', signal.value);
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
    console.log('[PageAppUca] 📥 Confirmación de guardado en Communication recibida:', payload?.event);

    switch (payload?.event) {
      case 'nhiko.setup.completed':
        this.updateDisposition({ readySyncPhase: 'exploring' });
        break;
      case 'navigation.exploring':
        this.updateDisposition({
          readySyncPhase: this.body?.isSpeakingPipGreeting ? 'pending-listen' : 'listen',
        });
        break;
      case 'assistant.listen':
        this.updateDisposition({ readySyncPhase: 'render' });
        break;
      default:
        break;
    }
  }

  // --- Reactividad y Emisión hacia Setup y Assistant ---

  @onDispositionChanged('setupStatus')
  private onSetupStatusChanged(): void {
    const status = this.body?.setupStatus;
    if (status) {
      console.log('[PageAppUca] 📤 Transmitiendo cambio de estado visual hacia Setup:', status);
      this.pulse(SetupSignalType.UPDATE, {
        status,
        devices: this.body?.devices,
        selectedDeviceId: this.body?.selectedDeviceId,
      });
    }
  }

  @onDispositionEqual('stepMicDone', true)
  private onMicGrantedSync(): void {
    console.log('[PageAppUca] 📤 Notificando setup.mic-granted hacia Setup...');
    this.pulse(SetupSignalType.MIC_GRANTED, {
      devices: this.body?.devices ?? [],
    });
  }

  @onDispositionEqual('stepMicDone', false)
  private onMicDeniedSync(): void {
    console.log('[PageAppUca] 📤 Notificando setup.mic-denied hacia Setup...');
    this.pulse(SetupSignalType.MIC_DENIED, {
      error: this.body?.stepMicError ?? 'Permiso de micrófono no concedido',
    });
  }

  @onDispositionPresent('pendingAssistantThink')
  private onPendingAssistantThink(): void {
    const action = this.body?.pendingAssistantThink;
    if (!action) return;

    let contextDesc = '';
    let thinkContext: Record<string, unknown> = { action };

    switch (action) {
      case 'modelo_preparado': {
        const isFirstTime = !this.body?.hasIntroduced;
        contextDesc = isFirstTime
          ? 'Nhiko ha completado su preparación y optimización local en el navegador del usuario. Preséntate cálidamente en primera persona como Nhiko, su compañero para buscar hogar, explícale que ya estás listo para ayudarle a buscar su casa ideal con total privacidad en su propio ordenador, y anímale a pulsar en "Continuar" para dar paso a la configuración del micrófono.'
          : 'Ya estás listo y preparado. Confirma con naturalidad y cercanía en primera persona que ya estás listo y anímale a pulsar en "Continuar" para dar paso a la configuración del micrófono.';
        thinkContext = { step: 'model', ready: true };
        break;
      }
      case 'continuar_paso2': {
        const devices = this.body?.devices ?? [];
        const deviceNames = devices
          .map((d, i) => `${d.label || `Micrófono ${i + 1}`}${d.isDefault ? ' (predeterminado)' : ''}`)
          .join(', ');
        const devicesSummary =
          devices.length > 0
            ? `Se han detectado ${devices.length} dispositivo(s) de audio disponibles en el selector desplegable: [${deviceNames}].`
            : 'En pantalla se muestra un selector desplegable interactivo para elegir el micrófono de entrada.';

        contextDesc =
          `Habéis avanzado al Paso 2: acceso al micrófono. En la interfaz se presenta un listado desplegable para que el usuario pueda elegir su micrófono de entrada (${devicesSummary}) junto al botón principal "Permitir micrófono". ` +
          `En una o dos frases breves, cercanas y naturales (máximo 20 palabras), dile en primera persona que puede seleccionar su micrófono preferido en el listado desplegable y pulsar en "Permitir micrófono" para conversar contigo con total privacidad local.`;

        thinkContext = {
          step: 'mic',
          phase: 'presentation',
          hasDeviceList: true,
          devicesCount: devices.length,
          availableDevices: devices.map((d) => ({
            deviceId: d.deviceId,
            label: d.label || 'Micrófono del sistema',
            isDefault: Boolean(d.isDefault),
          })),
          actionButton: 'Permitir micrófono',
        };
        break;
      }
      case 'microfono_concedido': {
        contextDesc =
          'El usuario acaba de pulsar en "Permitir micrófono" y ha concedido el acceso correctamente. En una sola frase muy breve y cercana (máximo 12 palabras), agradéceselo y dile que pulse en "Comenzar a explorar" cuando quiera.';
        thinkContext = { step: 'mic', granted: true };
        break;
      }
      case 'error_microfono': {
        contextDesc =
          'El usuario ha intentado permitir el micrófono, pero el permiso fue denegado. En una sola frase comprensiva y breve (máximo 15 palabras), dile cómo activarlo en el navegador y que pulse en "Reintentar permiso".';
        thinkContext = { step: 'mic', error: 'permission_denied' };
        break;
      }
      case 'cambio_microfono': {
        const devices = this.body?.devices ?? [];
        const device = devices.find((d) => d.deviceId === this.body?.selectedDeviceId);
        const deviceName = device?.label ? ` a ${device.label}` : '';
        contextDesc =
          `El usuario acaba de cambiar de micrófono${deviceName}. En una sola frase breve (máximo 10 palabras), confirma que te has conectado a ese micrófono.`;
        thinkContext = { step: 'mic', selectedDevice: this.body?.selectedDeviceId };
        break;
      }
      case 'pip_cerrado': {
        contextDesc =
          'La ventana flotante de búsqueda se ha cerrado. En una sola frase breve y cercana (máximo 12 palabras), indícaselo y recuérdale que puede pulsar en "Volver a explorar".';
        thinkContext = { step: 'explore', event: 'pip_closed' };
        break;
      }
      case 'pip_abierto': {
        contextDesc =
          'La ventana flotante de Nhiko se acaba de abrir en pantalla. En una sola frase breve y cálida (máximo 15 palabras), dale la bienvenida y dile que puede hablarte directamente para buscar viviendas.';
        thinkContext = { step: 'explore', event: 'pip_opened' };
        break;
      }
      default:
        break;
    }

    const prompt = this.formatActionPrompt(action, contextDesc);
    console.log('[PageAppUca] 🧠 Enviando inferencia a Assistant con acción:', action);

    this.pulse(
      AssistantSignalType.THINK,
      {
        prompt,
        context: thinkContext,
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
    try {
      if (typeof window !== 'undefined') {
        window.localStorage?.setItem('nhiko.setup.completed', 'true');
      }
    } catch {
      // Ignore storage errors in restricted contexts
    }
    console.log('[PageAppUca] 🎨 Montando página ExploreUca inmediatamente en gesto de usuario (openPipImmediate: true)...');
    this.pulse(ExploreSignalType.RENDER, {
      isModelActive: Boolean(this.body?.modelReady),
      parentTo: '#app',
      openPipImmediate: true,
    });
    this.updateDisposition({
      readySyncPhase: 'completed',
    });
  }

@onDispositionEqual('step', 'ready')
private onStartReady(): void {
  this.updateDisposition({
    step: 'explore',
  });
}

@onDispositionEqual('readySyncPhase', 'completed')
private onReadySyncCompleted(): void {
  console.log('[PageAppUca] 🚀 Sincronizando setup.completed hacia Session Storage...');
  this.pulse(CommunicationSignalType.SET, {
    event: 'nhiko.setup.completed',
    value: { setupCompleted: true, timestamp: Date.now() },
  });
}

@onDispositionEqual('readySyncPhase', 'listen')
private onReadySyncListen(): void {
  console.log('[PageAppUca] 🎙️ Sincronizando assistant.listen hacia Session Storage...');
  this.pulse(CommunicationSignalType.SET, {
    event: 'assistant.listen',
    value: {
      language: 'es-ES',
      continuous: true,
      deviceId: this.body?.selectedDeviceId,
    },
  });
}

@onDispositionEqual('readySyncPhase', 'exploring')
private onReadySyncExploring(): void {
  console.log('[PageAppUca] 🧭 Sincronizando navigation.exploring hacia Session Storage...');
  this.pulse(CommunicationSignalType.SET, {
    event: 'navigation.exploring',
    value: { exploring: true, timestamp: Date.now() },
  });
}

  @onDispositionEqual('readySyncPhase', 'render')
  private onReadySyncRender(): void {
    console.log('[PageAppUca] 🎨 Sincronización previa a exploración completada en Session Storage.');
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
