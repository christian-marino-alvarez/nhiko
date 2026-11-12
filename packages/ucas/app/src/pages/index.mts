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
import {
  SetupStatus,
  DEFAULT_SETUP_STEPS,
  DEFAULT_EXPLORING_TITLE,
  STEP3_PIP_CLOSED_MESSAGE,
} from '@nhiko/uca-setup/constants';
import { setupUpdatePayloadSchema } from '@nhiko/uca-setup/schema';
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
  step?: 'onboarding' | 'setup' | 'ready';
  readySyncPhase?: 'completed' | 'listen' | 'exploring' | 'render';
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
      SetupSignalType.PIP_CLOSED,
      MediaSignalType.STATUS,
      MediaSignalType.DEVICES,
      AssistantSignalType.SUITABILITY,
      AssistantSignalType.PROGRESS,
      AssistantSignalType.AVAILABLE,
      AssistantSignalType.READY,
      AssistantSignalType.STREAM,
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
        signal: SetupSignalType.PIP_CLOSED,
        type: PAGE_DATA_TYPE.NOTIFICATION,
        description: 'Ventana PiP cerrada por el usuario',
        handler: PageAppUca.prototype.handleSetupPipClosed,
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
        title: 'Carga y configuración de modelo',
        description: 'Descargar e inicializar el modelo de inteligencia artificial local (Gemini Nano) con precalentamiento neuronal.',
        status: isModelDone ? 'done' : 'pending',
        goal: 'Disponer del modelo de IA 100% operativo y precalentado en memoria con total privacidad local.',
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
        step: isCompleted ? 'ready' : 'onboarding',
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
          step: 'ready',
          pendingAssistantThink: 'pip_abierto',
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
      console.log('[PageAppUca] Modelo listo y precalentado en Assistant. Actualizando Setup...');
      this.updateDisposition({
        modelReady: true,
        setupStatus: SetupStatus.MODEL_READY_STEPPER,
        pendingAssistantThink: 'modelo_preparado',
      });
    } else {
      console.log('[PageAppUca] Modelo ya estaba listo previamente. Ignorando assistant.ready redundante.');
    }
  }

  private handleAssistantStream(_signal: Signal): void {
    if (!this.body?.stepModelDone) {
      console.log('[PageAppUca] ⚡ Primer byte de respuesta de Assistant recibido: Step 1 completado');
      this.updateDisposition({
        stepModelDone: true,
      });
    }
  }

  private handleAssistantSpoken(_signal: Signal): void {
    console.log('[PageAppUca] 🔊 Locución de Assistant finalizada.');
    if (this.body?.step !== 'ready') {
      let nextStatus: string = SetupStatus.READY_TO_EXPLORE;

      switch (this.body?.setupStatus) {
        case SetupStatus.MODEL_READY_STEPPER:
          nextStatus = SetupStatus.READY_MODEL;
          break;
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
    } else {
      console.log('[PageAppUca] En modo ready / exploración. Setup visual permanece en modo ventana flotante activa.');
    }
  }

  private handleSetupRequestMic(): void {
    console.log('[PageAppUca] 🎙️ Solicitud de micrófono recibida de Setup. Delegando a Capability Media...');
    this.pulse(MediaSignalType.REQUEST, { audio: true });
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
        this.updateDisposition({
          devices,
          selectedDeviceId: this.body?.selectedDeviceId ?? defaultDevice?.deviceId,
          stepMicDone: true,
          stepMicError: undefined,
          pendingAssistantThink: 'microfono_concedido',
        });
        break;
      }
      case 'denied': {
        this.updateDisposition({
          stepMicDone: false,
          stepMicError: status.error ?? 'Permiso de micrófono no concedido',
          pendingAssistantThink: 'error_microfono',
        });
        break;
      }
      default:
        break;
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
    console.log('[PageAppUca] 🎙️ Dispositivo de micrófono seleccionado por Setup:', deviceId);
    this.updateDisposition({
      selectedDeviceId: deviceId,
      pendingAssistantThink: 'cambio_microfono',
    });
  }

  private handleSetupPipClosed(): void {
    console.log('[PageAppUca] Ventana Document PiP cerrada');
    this.updateDisposition({
      pendingAssistantThink: 'pip_cerrado',
    });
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
        this.updateDisposition({ readySyncPhase: 'listen' });
        break;
      case 'assistant.listen':
        this.updateDisposition({ readySyncPhase: 'exploring' });
        break;
      case 'navigation.exploring':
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
      this.pulse(SetupSignalType.UPDATE, { status });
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
          ? 'El modelo ha completado su preparación y optimización local en el navegador del usuario. Preséntate cálidamente en primera persona como Nhiko, su compañero para buscar hogar, explícale que ya estás listo para ayudarle a buscar su casa ideal con total privacidad en su propio ordenador, y anímale a pulsar en "Continuar" para dar paso a la configuración del micrófono.'
          : 'Ya estás listo y preparado. Confirma con naturalidad y cercanía en primera persona que ya estás listo y anímale a pulsar en "Continuar" para dar paso a la configuración del micrófono.';
        thinkContext = { step: 'model', ready: true };
        break;
      }
      case 'continuar_paso2': {
        contextDesc =
          'El usuario acaba de pulsar "Continuar" tras completar la preparación. Habéis pasado al Paso 2: acceso al micrófono. Confirma el avance en primera persona como compañero humano cercano, explícale con sencillez y calidez que necesitas su micrófono para que podáis hablar y buscar casa juntos con total privacidad en su propio ordenador, y anímale a pulsar en "Permitir micrófono".';
        thinkContext = { step: 'mic', phase: 'presentation' };
        break;
      }
      case 'microfono_concedido': {
        const devices = this.body?.devices ?? [];
        const defaultDevice = devices.find((d) => d.isDefault) ?? devices[0];
        const deviceName = defaultDevice?.label ? ` Dispositivo detectado: "${defaultDevice.label}".` : '';
        contextDesc =
          `El usuario acaba de pulsar en "Permitir micrófono" y ha concedido el acceso correctamente.${deviceName} En primera persona y con calidez humana, agradéceselo y confirma con naturalidad que ya puedes escucharle. Dile que si lo desea puede elegir otro micrófono en el desplegable, o pulsar en "Comenzar a explorar" para empezar a buscar juntos.`;
        thinkContext = { step: 'mic', granted: true };
        break;
      }
      case 'error_microfono': {
        contextDesc =
          'El usuario ha intentado permitir el micrófono, pero el navegador o el sistema ha denegado el permiso o ha ocurrido un problema con el dispositivo de audio. Con empatía, calma y comprensión humana en primera persona, dile que no se preocupe. Explícale con claridad cómo puede resolverlo (por ejemplo revisando el icono de candado o configuración de permisos de la barra del navegador) y anímale a pulsar en "Reintentar permiso" cuando lo tenga listo.';
        thinkContext = { step: 'mic', error: 'permission_denied' };
        break;
      }
      case 'cambio_microfono': {
        const devices = this.body?.devices ?? [];
        const device = devices.find((d) => d.deviceId === this.body?.selectedDeviceId);
        const deviceName = device?.label ? ` "${device.label}"` : '';
        contextDesc =
          `El usuario acaba de cambiar de micrófono en el desplegable y ha seleccionado${deviceName}. Confírmale en primera persona y en una sola frase breve y natural que te has conectado a ese micrófono y que estáis listos para arrancar cuando pulse en "Comenzar a explorar".`;
        thinkContext = { step: 'mic', selectedDevice: this.body?.selectedDeviceId };
        break;
      }
      case 'pip_cerrado': {
        contextDesc =
          'La ventana flotante de búsqueda se ha cerrado. En primera persona, como compañero humano, indícale con calma y cercanía que la ventana se ha cerrado, y recuérdale que cuando quiera continuar solo tiene que pulsar en "Volver a explorar".';
        thinkContext = { step: 'explore', event: 'pip_closed' };
        break;
      }
      case 'pip_abierto': {
        contextDesc =
          'La ventana flotante Document PiP de Nhiko se acaba de abrir en pantalla. En primera persona, como compañero humano cercano y cálido, dale la bienvenida al modo de exploración. Explícale con naturalidad cómo funciona esta ventana flotante: estará siempre visible por encima de tus pestañas mientras navegas por portales inmobiliarios (como Fotocasa o Idealista), permitiéndote hablar conmigo directamente por voz para pedirme que busque, compare o revise detalles de cualquier vivienda en tiempo real.';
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

  @onDispositionEqual('step', 'ready')
  private onStartReady(): void {
    try {
      if (typeof window !== 'undefined') {
        window.localStorage?.setItem('nhiko.setup.completed', 'true');
      }
    } catch {
      // Ignore storage errors in restricted contexts
    }
    this.updateDisposition({
      readySyncPhase: 'completed',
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
    const isCardAlreadyMounted = typeof document !== 'undefined' && Boolean(document.getElementById('setup-card'));
    if (!isCardAlreadyMounted) {
      console.log('[PageAppUca] 🎨 Montando vista de Setup en frío en modo exploración...');
      const language = this.body?.language ?? DEFAULT_LANGUAGE;
      this.pulse(SetupSignalType.RENDER, {
        title: DEFAULT_EXPLORING_TITLE,
        actionLabel: 'Volver a explorar',
        message: STEP3_PIP_CLOSED_MESSAGE,
        language,
      });
    } else {
      console.log('[PageAppUca] 🎨 Vista de Setup ya montada en DOM. La transición visual es orquestada por SetupUca.');
    }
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
    if (deviceId) {
      this.pulse(CommunicationSignalType.SET, {
        event: 'media.selected-audio-device',
        value: { deviceId },
      });
    }
  }
}

export default PageAppUca;
