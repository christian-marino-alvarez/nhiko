import { Browser } from '@nhiko/capability-browser';
import {
  browserContextSchema,
  detectPayloadSchema as browserDetectPayloadSchema,
} from '@nhiko/capability-browser/schema';
import {
  DataType as BrowserDataType,
  SignalType as BrowserSignalType,
  type BrowserContext,
} from '@nhiko/capability-browser/types';
import { Communication } from '@nhiko/capability-communication';
import {
  changedPayloadSchema as communicationChangedPayloadSchema,
  getPayloadSchema as communicationGetPayloadSchema,
  setPayloadSchema as communicationSetPayloadSchema,
} from '@nhiko/capability-communication/schema';
import {
  DataType as CommunicationDataType,
  SignalType as CommunicationSignalType,
  type ChangedPayload as CommunicationChangedPayload,
} from '@nhiko/capability-communication/types';
import { DocumentPip } from '@nhiko/capability-document-pip';
import {
  openPayloadSchema as documentPipOpenPayloadSchema,
  statePayloadSchema as documentPipStatePayloadSchema,
  updatePayloadSchema as documentPipUpdatePayloadSchema,
} from '@nhiko/capability-document-pip/schema';
import {
  DataType as DocumentPipDataType,
  SignalType as DocumentPipSignalType,
} from '@nhiko/capability-document-pip/types';
import { Engine } from '@nhiko/capability-engine';
import {
  actionClickedPayloadSchema as engineActionClickedPayloadSchema,
  installedPayloadSchema,
  openPayloadSchema as engineOpenPayloadSchema,
} from '@nhiko/capability-engine/schema';
import {
  DataType as EngineDataType,
  SignalType as EngineSignalType,
  type InstalledPayload,
} from '@nhiko/capability-engine/types';
import { Telemetry } from '@nhiko/capability-telemetry';
import { AssistantUca } from '@nhiko/uca-assistant';
import {
  interactPayloadSchema as assistantInteractPayloadSchema,
  introducePayloadSchema as assistantIntroducePayloadSchema,
  listeningPayloadSchema as assistantListeningPayloadSchema,
  listenPayloadSchema as assistantListenPayloadSchema,
  preparePayloadSchema as assistantPreparePayloadSchema,
  presentedPayloadSchema as assistantPresentedPayloadSchema,
  readyPayloadSchema as assistantReadyPayloadSchema,
  respondedPayloadSchema as assistantRespondedPayloadSchema,
  stopListeningPayloadSchema as assistantStopListeningPayloadSchema,
} from '@nhiko/uca-assistant/schema';
import {
  DataType as AssistantDataType,
  SignalType as AssistantSignalType,
  type InteractPayload as AssistantInteractPayload,
  type IntroducePayload as AssistantIntroducePayload,
  type ListeningPayload as AssistantListeningPayload,
  type ListenPayload as AssistantListenPayload,
  type PreparePayload as AssistantPreparePayload,
  type PresentedPayload as AssistantPresentedPayload,
  type ReadyPayload as AssistantReadyPayload,
  type RespondedPayload as AssistantRespondedPayload,
} from '@nhiko/uca-assistant/types';
import { OnboardingUca } from '@nhiko/uca-onboarding';
import {
  bodySchema as onboardingBodySchema,
  eventContextSchema as onboardingEventContextSchema,
  presentPayloadSchema as onboardingPresentPayloadSchema,
  readyPayloadSchema as onboardingReadyPayloadSchema,
  renderPayloadSchema as onboardingRenderPayloadSchema,
} from '@nhiko/uca-onboarding/schema';
import {
  DataType as OnboardingDataType,
  SignalType as OnboardingSignalType,
  type Body as OnboardingBody,
  type EventContext as OnboardingEventContext,
} from '@nhiko/uca-onboarding/types';
import { SetupUca } from '@nhiko/uca-setup';
import {
  completedPayloadSchema as setupCompletedPayloadSchema,
  navigatePayloadSchema as setupNavigatePayloadSchema,
  renderPayloadSchema as setupRenderPayloadSchema,
} from '@nhiko/uca-setup/schema';
import {
  DataType as SetupDataType,
  SignalType as SetupSignalType,
  type CompletedPayload as SetupCompletedPayload,
} from '@nhiko/uca-setup/types';
import {
  DispositionSignal,
  Uca,
  type CapabilityConstructor,
  type Cooky,
  type Disposition,
  type Signal,
} from '@extensio/uca/core';
import {
  __ID__,
  ASSISTANT_UCA_ID,
  BROWSER_CAPABILITY_ID,
  COMMUNICATION_CAPABILITY_ID,
  DEFAULT_AIM_BODY,
  DEFAULT_AIM_DESCRIPTION,
  DEFAULT_LANGUAGE,
  DEFAULT_PURPOSE,
  DOCUMENT_PIP_CAPABILITY_ID,
  ENGINE_CAPABILITY_ID,
  ONBOARDING_PAGE_PATH,
  ONBOARDING_UCA_ID,
  SETUP_PAGE_PATH,
  SETUP_UCA_ID,
  TELEMETRY_CAPABILITY_ID,
} from './constants.mts';
import { bodySchema } from './schema.mts';
import { DataType, type Body } from './types.mts';

const SUBSCRIBED_COMMUNICATION_EVENTS = [
  AssistantSignalType.PREPARE,
  AssistantSignalType.READY,
  AssistantSignalType.INTRODUCE,
  AssistantSignalType.INTERACT,
  AssistantSignalType.LISTEN,
  AssistantSignalType.STOP_LISTENING,
  AssistantSignalType.LISTENING,
  AssistantSignalType.PRESENTED,
  AssistantSignalType.RESPONDED,
] as const;

export class NhikoUca extends Uca<Body> {
  public static readonly __ID__: string = __ID__;
  public static override purpose: string = DEFAULT_PURPOSE;

  private pendingSetupPath?: string;
  private pendingIntroduceLanguage?: string;
  private pendingPresentation?: AssistantPresentedPayload;
  private cachedReadyPresentation?: AssistantPresentedPayload;
  private onboardingRenderedInContext = false;
  private syncedAssistantReadyLanguage?: string;
  private browserLanguage?: string;
  private pendingListenAfterPresent = false;
  private pendingStopListeningAfterClose = false;

  public static override disposition: Disposition<Body> = {
    aim: {
      description: DEFAULT_AIM_DESCRIPTION,
      body: {
        ...DEFAULT_AIM_BODY,
      },
    },
    reactTo: [
      ...new Set([
        DispositionSignal.UPDATED,
        ...NhikoUca.reactToTelemetry(),
        ...NhikoUca.reactToBrowser(),
        ...NhikoUca.reactToCommunication(),
        ...NhikoUca.reactToEngine(),
        ...NhikoUca.reactToDocumentPip(),
        ...NhikoUca.reactToSetup(),
        ...NhikoUca.reactToOnboarding(),
        ...NhikoUca.reactToAssistant(),
      ]),
    ],
    inputs: [
      {
        signal: DispositionSignal.UPDATED,
        type: DataType.BODY,
        schema: bodySchema,
        description:
          'Actualizar la disposición de la aplicación y despachar el pulso correspondiente según el estado activo',
        handler: NhikoUca.prototype.handleUpdated,
      },
      {
        signal: BrowserSignalType.DETECTED,
        type: BrowserDataType.CONTEXT,
        schema: browserContextSchema,
        description:
          'Recibir el contexto e idioma del navegador detectado por Browser y consultar en Communication el estado de señales publicadas',
        handler: NhikoUca.prototype.handleBrowserDetected,
      },
      {
        signal: BrowserSignalType.CHANGED,
        type: BrowserDataType.CONTEXT,
        schema: browserContextSchema,
        description:
          'Actualizar el idioma activo en NhikoUca cuando cambie la configuración de idioma del navegador',
        handler: NhikoUca.prototype.handleBrowserChanged,
      },
      {
        signal: CommunicationSignalType.CHANGED,
        type: CommunicationDataType.CHANGED_PAYLOAD,
        schema: communicationChangedPayloadSchema,
        description:
          'Reaccionar a las señales inter-ámbito publicadas en Session Storage (signal::<EVENT_NAME>) por otros contextos',
        handler: NhikoUca.prototype.handleCommunicationChanged,
      },
      {
        signal: CommunicationSignalType.SET_COMPLETED,
        type: CommunicationDataType.CHANGED_PAYLOAD,
        schema: communicationChangedPayloadSchema,
        description:
          'Confirmar la persistencia de una señal en Session Storage y continuar las transiciones locales cuando corresponda',
        handler: NhikoUca.prototype.handleCommunicationSetCompleted,
      },
      {
        signal: EngineSignalType.INSTALLED,
        type: EngineDataType.INSTALLED_PAYLOAD,
        schema: installedPayloadSchema,
        description:
          'Reaccionar al evento de instalación o actualización de la extensión actualizando la disposición con reason',
        handler: NhikoUca.prototype.handleEngineInstalled,
      },
      {
        signal: EngineSignalType.ACTION_CLICKED,
        type: EngineDataType.ACTION_CLICKED_PAYLOAD,
        schema: engineActionClickedPayloadSchema,
        description:
          'Reactivar el estado de bienvenida con el botón Start disponible cuando el usuario hace clic en el icono de la extensión en la barra de herramientas',
        handler: NhikoUca.prototype.handleEngineActionClicked,
      },
      {
        signal: SetupSignalType.COMPLETED,
        type: SetupDataType.COMPLETED_PAYLOAD,
        schema: setupCompletedPayloadSchema,
        description:
          'Recibir la confirmación de que SetupUca ha verificado el modelo operativo local al 100% y actualizar la disposición a ready',
        handler: NhikoUca.prototype.handleSetupCompleted,
      },
      {
        signal: OnboardingSignalType.RENDERED,
        type: OnboardingDataType.BODY,
        schema: onboardingBodySchema,
        description:
          'Precalentar la sesión de AssistantUca y pre-generar la presentación inicial de Nhiko mientras el usuario revisa la página de bienvenida',
        handler: NhikoUca.prototype.handleOnboardingRendered,
      },
      {
        signal: OnboardingSignalType.EVENT,
        type: OnboardingDataType.EVENT_CONTEXT,
        schema: onboardingEventContextSchema,
        description:
          'Recibir el clic en Start desde OnboardingUca y abrir la ventana Document PiP',
        handler: NhikoUca.prototype.handleOnboardingEvent,
      },
      {
        signal: OnboardingSignalType.PRESENTED,
        type: OnboardingDataType.PRESENT_PAYLOAD,
        schema: onboardingPresentPayloadSchema,
        description:
          'Iniciar la escucha de la voz del participante en AssistantUca una vez reflejada la presentación en OnboardingUca',
        handler: NhikoUca.prototype.handleOnboardingPresented,
      },
      {
        signal: DocumentPipSignalType.OPENED,
        type: DocumentPipDataType.STATE_PAYLOAD,
        schema: documentPipStatePayloadSchema,
        description:
          'Solicitar a AssistantUca presentarse como Nhiko una vez confirmada la apertura de la ventana Document PiP',
        handler: NhikoUca.prototype.handleDocumentPipOpened,
      },
      {
        signal: DocumentPipSignalType.UPDATED,
        type: DocumentPipDataType.STATE_PAYLOAD,
        schema: documentPipStatePayloadSchema,
        description:
          'Reflejar la presentación de Nhiko en OnboardingUca una vez actualizada la ventana Document PiP',
        handler: NhikoUca.prototype.handleDocumentPipUpdated,
      },
      {
        signal: DocumentPipSignalType.CLOSED,
        type: DocumentPipDataType.STATE_PAYLOAD,
        schema: documentPipStatePayloadSchema,
        description:
          'Restablecer el estado a assistant-ready y reactivar la opción Start en OnboardingUca cuando se cierra la ventana Document PiP',
        handler: NhikoUca.prototype.handleDocumentPipClosed,
      },
      {
        signal: AssistantSignalType.READY,
        type: AssistantDataType.READY_PAYLOAD,
        schema: assistantReadyPayloadSchema,
        description:
          'Recibir la confirmación de que AssistantUca ha finalizado el warmup y habilitar el botón Start en OnboardingUca',
        handler: NhikoUca.prototype.handleAssistantReady,
      },
      {
        signal: AssistantSignalType.PRESENTED,
        type: AssistantDataType.PRESENTED_PAYLOAD,
        schema: assistantPresentedPayloadSchema,
        description:
          'Recibir la presentación inicial { speakText, actions } de AssistantUca y actualizar la disposición a presented',
        handler: NhikoUca.prototype.handleAssistantPresented,
      },
      {
        signal: AssistantSignalType.RESPONDED,
        type: AssistantDataType.RESPONDED_PAYLOAD,
        schema: assistantRespondedPayloadSchema,
        description:
          'Recibir la respuesta { speakText, actions } de AssistantUca y mostrarla en la ventana Document PiP junto al texto del usuario',
        handler: NhikoUca.prototype.handleAssistantResponded,
      },
      {
        signal: AssistantSignalType.INTERACT,
        type: AssistantDataType.INTERACT_PAYLOAD,
        schema: assistantInteractPayloadSchema,
        description:
          'Recibir la transcripción de voz capturada por AssistantUca y sincronizarla hacia Offscreen mediante Communication',
        handler: NhikoUca.prototype.handleAssistantInteract,
      },
      {
        signal: AssistantSignalType.LISTENING,
        type: AssistantDataType.LISTENING_PAYLOAD,
        schema: assistantListeningPayloadSchema,
        description:
          'Actualizar el estado de la ventana Document PiP cuando AssistantUca activa o detiene la escucha de voz',
        handler: NhikoUca.prototype.handleAssistantListening,
      },
    ],
    outputs: [
      {
        signal: BrowserSignalType.DETECT,
        type: BrowserDataType.DETECT_PAYLOAD,
        schema: browserDetectPayloadSchema,
        description:
          'Solicitar a Browser la detección del contexto e idioma preferido del navegador',
      },
      {
        signal: CommunicationSignalType.SET,
        type: CommunicationDataType.SET_PAYLOAD,
        schema: communicationSetPayloadSchema,
        description:
          'Publicar una señal inter-ámbito en Session Storage con formato signal::<EVENT_NAME>',
      },
      {
        signal: CommunicationSignalType.GET,
        type: CommunicationDataType.GET_PAYLOAD,
        schema: communicationGetPayloadSchema,
        description:
          'Consultar en Session Storage las señales inter-ámbito publicadas previamente por otros contextos',
      },
      {
        signal: EngineSignalType.INSTALL,
        type: EngineDataType.OPEN_PAYLOAD,
        schema: engineOpenPayloadSchema,
        description:
          'Abrir la página inicial de Setup o de Onboarding tras la instalación (reason === "install") en Engine',
      },
      {
        signal: EngineSignalType.UPGRADE,
        type: EngineDataType.OPEN_PAYLOAD,
        schema: engineOpenPayloadSchema,
        description:
          'Abrir la página inicial de Setup o de Onboarding tras la actualización de la extensión (reason === "update") en Engine',
      },
      {
        signal: SetupSignalType.RENDER,
        type: SetupDataType.RENDER_PAYLOAD,
        schema: setupRenderPayloadSchema,
        description:
          'Ordenar a SetupUca renderizar y verificar el modelo operativo local con la barra de progreso',
      },
      {
        signal: SetupSignalType.NAVIGATE,
        type: SetupDataType.NAVIGATE_PAYLOAD,
        schema: setupNavigatePayloadSchema,
        description:
          'Ordenar a SetupUca navegar hacia la página de bienvenida (OnboardingUca) una vez verificado el modelo',
      },
      {
        signal: DocumentPipSignalType.OPEN,
        type: DocumentPipDataType.OPEN_PAYLOAD,
        schema: documentPipOpenPayloadSchema,
        description:
          'Abrir la ventana flotante Document Picture-in-Picture al pulsar Start en el onboarding',
      },
      {
        signal: DocumentPipSignalType.UPDATE,
        type: DocumentPipDataType.UPDATE_PAYLOAD,
        schema: documentPipUpdatePayloadSchema,
        description:
          'Actualizar en Document Picture-in-Picture el texto del usuario y la respuesta speakText de Nhiko',
      },
      {
        signal: OnboardingSignalType.RENDER,
        type: OnboardingDataType.RENDER_PAYLOAD,
        schema: onboardingRenderPayloadSchema,
        description:
          'Ordenar a OnboardingUca renderizar y sincronizar la vista principal de bienvenida y condiciones de uso',
      },
      {
        signal: OnboardingSignalType.READY,
        type: OnboardingDataType.READY_PAYLOAD,
        schema: onboardingReadyPayloadSchema,
        description:
          'Notificar a OnboardingUca que el warmup ha terminado para activar el botón Start',
      },
      {
        signal: OnboardingSignalType.PRESENT,
        type: OnboardingDataType.PRESENT_PAYLOAD,
        schema: onboardingPresentPayloadSchema,
        description:
          'Ordenar a OnboardingUca reflejar en la página la presentación generada por AssistantUca',
      },
      {
        signal: AssistantSignalType.PREPARE,
        type: AssistantDataType.PREPARE_PAYLOAD,
        schema: assistantPreparePayloadSchema,
        description:
          'Ordenar a AssistantUca precalentar la sesión de LanguageModel y preparar la presentación de Nhiko en segundo plano',
      },
      {
        signal: AssistantSignalType.INTRODUCE,
        type: AssistantDataType.INTRODUCE_PAYLOAD,
        schema: assistantIntroducePayloadSchema,
        description:
          'Ordenar a AssistantUca presentarse como Nhiko devolviendo { speakText, actions } tras abrir Document PiP',
      },
      {
        signal: AssistantSignalType.INTERACT,
        type: AssistantDataType.INTERACT_PAYLOAD,
        schema: assistantInteractPayloadSchema,
        description:
          'Ordenar a AssistantUca en Offscreen procesar la transcripción de voz del participante y responder en streaming',
      },
      {
        signal: AssistantSignalType.LISTEN,
        type: AssistantDataType.LISTEN_PAYLOAD,
        schema: assistantListenPayloadSchema,
        description:
          'Ordenar a AssistantUca iniciar la escucha de voz del participante mediante SpeechRecognition',
      },
      {
        signal: AssistantSignalType.STOP_LISTENING,
        type: AssistantDataType.STOP_LISTENING_PAYLOAD,
        schema: assistantStopListeningPayloadSchema,
        description:
          'Ordenar a AssistantUca detener la escucha de voz del participante',
      },
    ],
  };

  private static reactToTelemetry(): string[] {
    const {
      reactTo = [],
    } = Telemetry.disposition;
    return reactTo.filter((signal) => signal !== '*');
  }

  private static reactToBrowser(): string[] {
    const {
      reactTo = [],
    } = Browser.disposition;
    return reactTo.length === 0
      ? []
      : [
          ...reactTo,
          BrowserSignalType.DETECTED,
          BrowserSignalType.CHANGED,
        ];
  }

  private static reactToCommunication(): string[] {
    const {
      reactTo = [],
    } = Communication.disposition;
    return reactTo.length === 0
      ? []
      : [
          ...reactTo,
          CommunicationSignalType.SET_COMPLETED,
          CommunicationSignalType.CHANGED,
        ];
  }

  private static reactToEngine(): string[] {
    const {
      reactTo = [],
    } = Engine.disposition;
    return reactTo.length === 0
      ? []
      : [
          ...reactTo,
          EngineSignalType.INSTALLED,
          EngineSignalType.OPENED,
          EngineSignalType.ACTION_CLICKED,
        ];
  }

  private static reactToDocumentPip(): string[] {
    const {
      reactTo = [],
    } = DocumentPip.disposition;
    return reactTo.length === 0
      ? []
      : [
          ...reactTo,
          DocumentPipSignalType.OPENED,
          DocumentPipSignalType.UPDATED,
          DocumentPipSignalType.CLOSED,
        ];
  }

  private static reactToSetup(): string[] {
    const {
      reactTo = [],
    } = SetupUca.disposition;
    return reactTo.length === 0
      ? []
      : [
          ...reactTo.filter((signal) => signal !== DispositionSignal.UPDATED),
          SetupSignalType.RENDERED,
          SetupSignalType.COMPLETED,
        ];
  }

  private static reactToOnboarding(): string[] {
    const {
      reactTo = [],
    } = OnboardingUca.disposition;
    return reactTo.length === 0
      ? []
      : [
          ...reactTo.filter((signal) => signal !== DispositionSignal.UPDATED),
          OnboardingSignalType.RENDERED,
          OnboardingSignalType.PRESENTED,
          OnboardingSignalType.EVENT,
        ];
  }

  private static reactToAssistant(): string[] {
    const {
      reactTo = [],
    } = AssistantUca.disposition;
    return reactTo.length === 0
      ? []
      : [
          ...reactTo.filter((signal) => signal !== DispositionSignal.UPDATED),
          AssistantSignalType.READY,
          AssistantSignalType.INTERACT,
          AssistantSignalType.LISTENING,
          AssistantSignalType.PRESENTED,
          AssistantSignalType.RESPONDED,
          AssistantSignalType.ERROR,
        ];
  }

  public constructor(id: string = __ID__) {
    super(id);
  }

  protected override catalog(): Cooky {
    return [
      this.catalogTelemetry(),
      this.catalogBrowser(),
      this.catalogCommunication(),
      this.catalogEngine(),
      this.catalogDocumentPip(),
      this.catalogSetup(),
      this.catalogOnboarding(),
      this.catalogAssistant(),
    ];
  }

  private catalogBrowser(): Cooky[number] {
    const disposition = this.createDisposition(
      Browser.disposition,
      Browser.AIM,
      BROWSER_CAPABILITY_ID,
    );
    return [
      Browser as unknown as CapabilityConstructor,
      disposition,
    ];
  }

  private catalogTelemetry(): Cooky[number] {
    const disposition = this.createDisposition(
      Telemetry.disposition,
      Telemetry.AIM,
      TELEMETRY_CAPABILITY_ID,
      {
        ucaId: this.id,
      },
    );
    return [
      Telemetry as unknown as CapabilityConstructor,
      disposition,
    ];
  }

  private catalogCommunication(): Cooky[number] {
    const disposition = this.createDisposition(
      Communication.disposition,
      Communication.AIM,
      COMMUNICATION_CAPABILITY_ID,
      {
        events: SUBSCRIBED_COMMUNICATION_EVENTS,
        namespace: __ID__,
      },
    );
    return [
      Communication as unknown as CapabilityConstructor,
      disposition,
    ];
  }

  private catalogEngine(): Cooky[number] {
    const disposition = this.createDisposition(
      Engine.disposition,
      Engine.AIM,
      ENGINE_CAPABILITY_ID,
      {
        namespace: __ID__,
      },
    );
    return [
      Engine as unknown as CapabilityConstructor,
      disposition,
    ];
  }

  private catalogDocumentPip(): Cooky[number] {
    const disposition = this.createDisposition(
      DocumentPip.disposition,
      DocumentPip.AIM,
      DOCUMENT_PIP_CAPABILITY_ID,
    );
    return [
      DocumentPip as unknown as CapabilityConstructor,
      disposition,
    ];
  }

  private catalogSetup(): Cooky[number] {
    const disposition = this.createDisposition(
      SetupUca.disposition,
      SetupUca.purpose,
      SETUP_UCA_ID,
      {
        namespace: __ID__,
      },
    );
    return [
      SetupUca as unknown as CapabilityConstructor,
      disposition,
    ];
  }

  private catalogOnboarding(): Cooky[number] {
    const disposition = this.createDisposition(
      OnboardingUca.disposition,
      OnboardingUca.purpose,
      ONBOARDING_UCA_ID,
      {
        namespace: __ID__,
      },
    );
    return [
      OnboardingUca as unknown as CapabilityConstructor,
      disposition,
    ];
  }

  private catalogAssistant(): Cooky[number] {
    const {
      language: bodyLanguage,
    } = this.body ?? {};
    const disposition = this.createDisposition(
      AssistantUca.disposition,
      AssistantUca.purpose,
      ASSISTANT_UCA_ID,
      {
        language: this.resolveLanguage(bodyLanguage),
        source: this.id,
      },
    );
    return [
      AssistantUca as unknown as CapabilityConstructor,
      disposition,
    ];
  }

  private resolveLanguage(preferred?: string): string {
    const {
      language: bodyLanguage = '',
    } = this.body ?? {};
    return (
      preferred?.trim() ||
      this.browserLanguage ||
      bodyLanguage.trim() ||
      DEFAULT_LANGUAGE
    );
  }

  private handleBrowserDetected(signal: Signal): void {
    const {
      value,
    } = signal;
    const {
      browser,
    } = this.extractPayload<BrowserContext>(value) ?? {};
    const {
      language: rawDetectedLanguage = '',
    } = browser ?? {};
    const {
      language: bodyLanguage,
    } = this.body ?? {};
    const detectedLanguage = rawDetectedLanguage.trim();
    if (detectedLanguage) {
      this.browserLanguage = detectedLanguage;
    }
    const isOnboardingContext =
      (OnboardingUca.disposition.reactTo ?? []).length > 0;
    const isAssistantContext =
      (AssistantUca.disposition.reactTo ?? []).length > 0;
    const isEngineContext = (Engine.disposition.reactTo ?? []).length > 0;
    const eventsToRead = isOnboardingContext
      ? [AssistantSignalType.READY, AssistantSignalType.PRESENTED]
      : isAssistantContext
        ? [AssistantSignalType.PREPARE]
        : isEngineContext
          ? [AssistantSignalType.READY]
          : [];
    if (eventsToRead.length > 0) {
      this.pulse(
        CommunicationSignalType.GET,
        {
          events: eventsToRead,
        },
        `${this.id}:${COMMUNICATION_CAPABILITY_ID}`,
      );
    } else if (detectedLanguage && detectedLanguage !== bodyLanguage) {
      this.updateDispositionBody({
        language: detectedLanguage,
      });
    }
  }

  private handleBrowserChanged(signal: Signal): void {
    const {
      value,
    } = signal;
    const {
      browser,
    } = this.extractPayload<BrowserContext>(value) ?? {};
    const {
      language: rawDetectedLanguage = '',
    } = browser ?? {};
    const detectedLanguage = rawDetectedLanguage.trim();
    if (detectedLanguage && detectedLanguage !== this.browserLanguage) {
      this.browserLanguage = detectedLanguage;
      this.updateDispositionBody({
        language: detectedLanguage,
      });
    }
  }

  private handleUpdated(): void {
    const {
      reactTo: engineReactTo = [],
    } = Engine.disposition;
    const {
      actions,
      heading,
      language: bodyLanguage,
      listening,
      presentation,
      speakText,
      status,
      userText,
    } = this.body ?? {};
    const language = this.resolveLanguage(bodyLanguage);
    const communicationTargetId = `${this.id}:${COMMUNICATION_CAPABILITY_ID}`;
    const engineTargetId = `${this.id}:${ENGINE_CAPABILITY_ID}`;

    switch (status) {
      case 'install':
        if (engineReactTo.length > 0) {
          this.pulse(
            EngineSignalType.INSTALL,
            {
              path: SETUP_PAGE_PATH,
              status,
            },
            engineTargetId,
          );
        }
        break;

      case 'update':
        if (engineReactTo.length > 0) {
          this.pulse(
            EngineSignalType.UPGRADE,
            {
              path: SETUP_PAGE_PATH,
              status,
            },
            engineTargetId,
          );
        }
        break;

      case 'ready':
        if (this.pendingSetupPath) {
          const path = this.pendingSetupPath;
          this.pendingSetupPath = undefined;
          this.pulse(
            SetupSignalType.NAVIGATE,
            {
              path,
              status: 'ready',
            },
            `${this.id}:${SETUP_UCA_ID}`,
          );
        }
        break;

      case 'preparing':
        this.pulse(
          CommunicationSignalType.SET,
          {
            event: AssistantSignalType.PREPARE,
            value: {
              ...(language && { language }),
            },
          },
          communicationTargetId,
        );
        break;

      case 'assistant-ready':
        this.pulse(
          CommunicationSignalType.SET,
          {
            event: AssistantSignalType.READY,
            value: {
              ...(actions && { actions }),
              ...(heading && { heading }),
              ...(language && { language }),
              ...(presentation && { presentation }),
              ready: true,
              ...(speakText && { speakText }),
            },
          },
          communicationTargetId,
        );
        break;

      case 'introducing':
        this.pulse(
          CommunicationSignalType.SET,
          {
            event: AssistantSignalType.INTRODUCE,
            value: {
              ...(language && { language }),
            },
          },
          communicationTargetId,
        );
        break;

      case 'listening':
        this.pulse(
          CommunicationSignalType.SET,
          {
            event: AssistantSignalType.LISTEN,
            value: {
              ...(language && { language }),
            },
          },
          communicationTargetId,
        );
        break;

      case 'stopping-listening':
        this.pulse(
          CommunicationSignalType.SET,
          {
            event: AssistantSignalType.STOP_LISTENING,
            value: {},
          },
          communicationTargetId,
        );
        break;

      case 'assistant-listening':
        if (listening !== undefined) {
          this.pulse(
            CommunicationSignalType.SET,
            {
              event: AssistantSignalType.LISTENING,
              value: {
                ...(language && { language }),
                listening,
                ...(userText && { userText }),
              },
            },
            communicationTargetId,
          );
        }
        break;

      case 'interacting':
        if (userText) {
          this.pulse(
            CommunicationSignalType.SET,
            {
              event: AssistantSignalType.INTERACT,
              value: {
                ...(language && { language }),
                userText,
              },
            },
            communicationTargetId,
          );
        }
        break;

      case 'presented':
        if (speakText) {
          this.pulse(
            CommunicationSignalType.SET,
            {
              event: AssistantSignalType.PRESENTED,
              value: {
                actions: actions ?? [],
                heading: heading ?? 'Nhiko',
                ...(language && { language }),
                presentation: presentation ?? speakText,
                speakText,
                ...(userText && { userText }),
              },
            },
            communicationTargetId,
          );
        }
        break;

      case 'responded':
        if (speakText) {
          this.pulse(
            CommunicationSignalType.SET,
            {
              event: AssistantSignalType.RESPONDED,
              value: {
                actions: actions ?? [],
                ...(language && { language }),
                speakText,
                ...(userText && { userText }),
              },
            },
            communicationTargetId,
          );
        }
        break;

      default:
        break;
    }
  }

  private handleCommunicationSetCompleted(signal: Signal): void {
    const {
      value,
    } = signal;
    const {
      event = '',
      value: rawValue,
    } = this.extractPayload<CommunicationChangedPayload>(value) ?? {};
    const isOnboardingContext =
      (OnboardingUca.disposition.reactTo ?? []).length > 0;
    if (this.pendingStopListeningAfterClose) {
      this.pendingStopListeningAfterClose = false;
      this.updateDispositionBody({
        status: 'stopping-listening',
      });
    } else if (
      event === AssistantSignalType.READY &&
      isOnboardingContext &&
      !DocumentPip.isOpen()
    ) {
      const {
        language: readyLanguage,
      } =
        typeof rawValue === 'object' && rawValue !== null
          ? (rawValue as AssistantReadyPayload)
          : {};
      const language = this.resolveLanguage(readyLanguage);
      this.pulse(
        OnboardingSignalType.READY,
        {
          ...(language && { language }),
          ready: true,
        },
        `${this.id}:${ONBOARDING_UCA_ID}`,
      );
    }
  }

  private handleCommunicationChanged(signal: Signal): void {
    const {
      value,
    } = signal;
    const {
      event = '',
      value: rawValue,
    } = this.extractPayload<CommunicationChangedPayload>(value) ?? {};
    const {
      language: bodyLanguage,
    } = this.body ?? {};
    const isAssistantContext =
      (AssistantUca.disposition.reactTo ?? []).length > 0;
    const isOnboardingContext =
      (OnboardingUca.disposition.reactTo ?? []).length > 0;
    const isDocumentPipContext =
      (DocumentPip.disposition.reactTo ?? []).length > 0;

    switch (event) {
      case AssistantSignalType.PREPARE: {
        if (isAssistantContext) {
          const {
            language: payloadLanguage,
          } =
            typeof rawValue === 'object' && rawValue !== null
              ? (rawValue as NonNullable<AssistantPreparePayload>)
              : {};
          const language = this.resolveLanguage(payloadLanguage);
          this.pulse(
            AssistantSignalType.PREPARE,
            {
              ...(language && { language }),
            },
            `${this.id}:${ASSISTANT_UCA_ID}`,
          );
        }
        break;
      }

      case AssistantSignalType.READY: {
        const {
          actions = [],
          heading = 'Nhiko',
          language: payloadLanguage,
          presentation,
          speakText = '',
        } =
          typeof rawValue === 'object' && rawValue !== null
            ? (rawValue as AssistantReadyPayload)
            : {};
        const language = this.resolveLanguage(payloadLanguage);
        this.syncedAssistantReadyLanguage = language;
        if (speakText) {
          this.cachedReadyPresentation = {
            actions,
            heading,
            ...(language && { language }),
            presentation: presentation ?? speakText,
            speakText,
          };
        }
        if (
          isOnboardingContext &&
          this.onboardingRenderedInContext &&
          !DocumentPip.isOpen()
        ) {
          this.pulse(
            OnboardingSignalType.READY,
            {
              ...(language && { language }),
              ready: true,
            },
            `${this.id}:${ONBOARDING_UCA_ID}`,
          );
        }
        break;
      }

      case AssistantSignalType.INTRODUCE: {
        if (isAssistantContext) {
          const {
            language: payloadLanguage,
          } =
            typeof rawValue === 'object' && rawValue !== null
              ? (rawValue as NonNullable<AssistantIntroducePayload>)
              : {};
          const language = this.resolveLanguage(payloadLanguage);
          this.pulse(
            AssistantSignalType.INTRODUCE,
            {
              ...(language && { language }),
            },
            `${this.id}:${ASSISTANT_UCA_ID}`,
          );
        }
        break;
      }

      case AssistantSignalType.INTERACT: {
        if (isAssistantContext) {
          const {
            context,
            language: payloadLanguage,
            userText = '',
          } =
            typeof rawValue === 'object' && rawValue !== null
              ? (rawValue as Partial<AssistantInteractPayload>)
              : {};
          if (userText) {
            const language = this.resolveLanguage(payloadLanguage);
            this.pulse(
              AssistantSignalType.INTERACT,
              {
                ...(context && { context }),
                ...(language && { language }),
                userText,
              },
              `${this.id}:${ASSISTANT_UCA_ID}`,
            );
          }
        }
        break;
      }

      case AssistantSignalType.LISTEN: {
        if (isAssistantContext) {
          const {
            language: payloadLanguage,
          } =
            typeof rawValue === 'object' && rawValue !== null
              ? (rawValue as NonNullable<AssistantListenPayload>)
              : {};
          const language = this.resolveLanguage(payloadLanguage);
          this.pulse(
            AssistantSignalType.LISTEN,
            {
              ...(language && { language }),
            },
            `${this.id}:${ASSISTANT_UCA_ID}`,
          );
        }
        break;
      }

      case AssistantSignalType.STOP_LISTENING: {
        if (isAssistantContext) {
          this.pulse(
            AssistantSignalType.STOP_LISTENING,
            {},
            `${this.id}:${ASSISTANT_UCA_ID}`,
          );
        }
        break;
      }

      case AssistantSignalType.LISTENING: {
        if (isDocumentPipContext && DocumentPip.isOpen()) {
          const {
            listening,
            userText,
          } =
            typeof rawValue === 'object' && rawValue !== null
              ? (rawValue as Partial<AssistantListeningPayload>)
              : {};
          if (listening) {
            this.pulse(
              DocumentPipSignalType.UPDATE,
              {
                mode: 'listening',
              },
              `${this.id}:${DOCUMENT_PIP_CAPABILITY_ID}`,
            );
          } else if (listening === false) {
            this.pulse(
              DocumentPipSignalType.UPDATE,
              {
                mode: 'thinking',
                ...(userText && { userText }),
              },
              `${this.id}:${DOCUMENT_PIP_CAPABILITY_ID}`,
            );
          }
        }
        break;
      }

      case AssistantSignalType.PRESENTED: {
        if (isDocumentPipContext) {
          const {
            actions = [],
            heading = 'Nhiko',
            language = bodyLanguage,
            presentation: rawPresentation,
            speakText = '',
            userText,
          } =
            typeof rawValue === 'object' && rawValue !== null
              ? (rawValue as Partial<AssistantPresentedPayload>)
              : {};
          if (speakText) {
            const presentation = rawPresentation ?? speakText;
            const resolvedPresentation: AssistantPresentedPayload = {
              actions,
              heading,
              ...(language && { language }),
              presentation,
              speakText,
              ...(userText && { userText }),
            };
            this.cachedReadyPresentation = resolvedPresentation;
            if (DocumentPip.isOpen()) {
              this.pendingPresentation = resolvedPresentation;
              this.pulse(
                DocumentPipSignalType.UPDATE,
                {
                  actions,
                  caption: speakText,
                  mode: 'speaking',
                  speakText,
                  ...(userText && { userText }),
                },
                `${this.id}:${DOCUMENT_PIP_CAPABILITY_ID}`,
              );
            }
          }
        }
        break;
      }

      case AssistantSignalType.RESPONDED: {
        if (isDocumentPipContext) {
          const {
            actions = [],
            speakText = '',
            userText,
          } =
            typeof rawValue === 'object' && rawValue !== null
              ? (rawValue as Partial<AssistantRespondedPayload>)
              : {};
          if (speakText) {
            this.pulse(
              DocumentPipSignalType.UPDATE,
              {
                actions,
                caption: speakText,
                mode: 'speaking',
                speakText,
                ...(userText && { userText }),
              },
              `${this.id}:${DOCUMENT_PIP_CAPABILITY_ID}`,
            );
          }
        }
        break;
      }

      default:
        break;
    }
  }

  private handleEngineInstalled(signal: Signal): void {
    const {
      value,
    } = signal;
    const {
      reason = '',
    } = this.extractPayload<InstalledPayload>(value) ?? {};
    if (reason) {
      this.updateDispositionBody({
        status: reason,
      });
    }
  }

  private handleEngineActionClicked(): void {
    const {
      status = '',
    } = this.body ?? {};
    const isSetupRequired =
      status === 'loading' || status === 'install' || status === 'update';
    const isModelsReady =
      status === 'assistant-ready' || Boolean(this.syncedAssistantReadyLanguage);
    if (!isSetupRequired) {
      this.updateDispositionBody({
        status: isModelsReady ? 'assistant-ready' : 'preparing',
      });
    }
  }

  private handleSetupCompleted(signal: Signal): void {
    const {
      value,
    } = signal;
    const {
      language,
      nextPagePath = ONBOARDING_PAGE_PATH,
    } = this.extractPayload<SetupCompletedPayload>(value) ?? {};
    this.pendingSetupPath = nextPagePath;
    this.updateDispositionBody({
      ...(language && { language }),
      status: 'ready',
    });
  }

  private handleOnboardingRendered(signal: Signal): void {
    const {
      value,
    } = signal;
    const {
      language: payloadLanguage,
    } = this.extractPayload<OnboardingBody>(value) ?? {};
    const {
      status = '',
    } = this.body ?? {};
    const language = this.resolveLanguage(payloadLanguage);
    this.onboardingRenderedInContext = true;
    const isAlreadyAssistantReady =
      status === 'assistant-ready' ||
      Boolean(this.syncedAssistantReadyLanguage);
    if (isAlreadyAssistantReady && !DocumentPip.isOpen()) {
      const readyLanguage = language ?? this.syncedAssistantReadyLanguage;
      this.pulse(
        OnboardingSignalType.READY,
        {
          ...(readyLanguage && { language: readyLanguage }),
          ready: true,
        },
        `${this.id}:${ONBOARDING_UCA_ID}`,
      );
    } else {
      this.updateDispositionBody({
        ...(language && { language }),
        status: 'preparing',
      });
    }
  }

  private handleOnboardingEvent(signal: Signal): void {
    const {
      value,
    } = signal;
    const eventContext = this.extractPayload<OnboardingEventContext>(value);
    const {
      action = '',
      context,
      elementId = '',
    } = eventContext ?? {};
    const {
      actions: bodyActions = [],
      speakText: bodySpeakText,
      status = '',
    } = this.body ?? {};
    const {
      actions: cachedActions = bodyActions,
      speakText: readySpeakText = bodySpeakText,
    } = this.cachedReadyPresentation ?? {};
    const isStartAction =
      action === 'start' || elementId === 'onboarding-action';
    const isModelsReady =
      status === 'assistant-ready' ||
      Boolean(this.syncedAssistantReadyLanguage);
    if (eventContext && isStartAction && isModelsReady) {
      const {
        language: rawContextLanguage,
      } =
        typeof context === 'object' && context !== null
          ? (context as { readonly language?: unknown })
          : {};
      this.pendingIntroduceLanguage = this.resolveLanguage(
        typeof rawContextLanguage === 'string'
          ? rawContextLanguage
          : undefined,
      );

      this.pulse(
        DocumentPipSignalType.OPEN,
        readySpeakText
          ? {
              actions: cachedActions,
              caption: readySpeakText,
              mode: 'speaking',
              speakText: readySpeakText,
            }
          : {
              mode: 'thinking',
              speakText: 'Preparando la presentación de Nhiko...',
            },
        `${this.id}:${DOCUMENT_PIP_CAPABILITY_ID}`,
      );
    }
  }

  private handleDocumentPipOpened(): void {
    const language = this.resolveLanguage(this.pendingIntroduceLanguage);
    this.pendingIntroduceLanguage = undefined;
    const {
      actions: bodyActions = [],
      heading: bodyHeading = 'Nhiko',
      presentation: bodyPresentation,
      speakText: bodySpeakText,
      userText: bodyUserText,
    } = this.body ?? {};
    const activePresentation = this.cachedReadyPresentation;
    const {
      speakText: readySpeakText = bodySpeakText,
    } = activePresentation ?? {};

    if (readySpeakText) {
      const presentationPayload: AssistantPresentedPayload =
        activePresentation ?? {
          actions: bodyActions,
          heading: bodyHeading,
          ...(language && { language }),
          presentation: bodyPresentation ?? readySpeakText,
          speakText: readySpeakText,
          ...(bodyUserText && { userText: bodyUserText }),
        };
      this.cachedReadyPresentation = presentationPayload;
      this.pendingListenAfterPresent = true;
      this.pulse(
        OnboardingSignalType.PRESENT,
        presentationPayload,
        `${this.id}:${ONBOARDING_UCA_ID}`,
      );
    } else {
      this.updateDispositionBody({
        ...(language && { language }),
        status: 'introducing',
      });
    }
  }

  private handleDocumentPipUpdated(): void {
    if (this.pendingPresentation) {
      const payload = this.pendingPresentation;
      this.pendingPresentation = undefined;
      this.pendingListenAfterPresent = true;
      this.pulse(
        OnboardingSignalType.PRESENT,
        payload,
        `${this.id}:${ONBOARDING_UCA_ID}`,
      );
    }
  }

  private handleOnboardingPresented(): void {
    if (this.pendingListenAfterPresent && DocumentPip.isOpen()) {
      this.pendingListenAfterPresent = false;
      const language = this.resolveLanguage(this.syncedAssistantReadyLanguage);
      this.updateDispositionBody({
        ...(language && { language }),
        status: 'listening',
      });
    }
  }

  private handleDocumentPipClosed(): void {
    this.pendingPresentation = undefined;
    this.pendingListenAfterPresent = false;
    this.pendingStopListeningAfterClose = true;
    this.updateDispositionBody({
      listening: false,
      status: 'assistant-ready',
    });
  }

  private handleAssistantInteract(signal: Signal): void {
    const {
      value,
    } = signal;
    const {
      language,
      userText = '',
    } = this.extractPayload<AssistantInteractPayload>(value) ?? {};
    if (userText) {
      this.updateDispositionBody({
        ...(language && { language }),
        status: 'interacting',
        userText,
      });
    }
  }

  private handleAssistantListening(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<AssistantListeningPayload>(value);
    if (payload !== undefined) {
      const {
        language,
        listening,
        userText,
      } = payload;
      this.updateDispositionBody({
        ...(language && { language }),
        listening,
        status: 'assistant-listening',
        ...(userText && { userText }),
      });
    }
  }

  private handleAssistantReady(signal: Signal): void {
    const {
      value,
    } = signal;
    const {
      actions,
      heading,
      language,
      presentation,
      speakText,
    } = this.extractPayload<AssistantReadyPayload>(value) ?? {};
    if (speakText) {
      this.cachedReadyPresentation = {
        actions: actions ?? [],
        heading: heading ?? 'Nhiko',
        ...(language && { language }),
        presentation: presentation ?? speakText,
        speakText,
      };
    }
    this.updateDispositionBody({
      ...(actions && { actions }),
      ...(heading && { heading }),
      ...(language && { language }),
      ...(presentation && { presentation }),
      ...(speakText && { speakText }),
      status: 'assistant-ready',
    });
  }

  private handleAssistantPresented(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<AssistantPresentedPayload>(value);
    if (payload) {
      const {
        actions,
        heading,
        language,
        presentation,
        speakText,
        userText,
      } = payload;
      this.cachedReadyPresentation = payload;
      this.pendingPresentation = payload;
      this.updateDispositionBody({
        actions,
        heading,
        ...(language && { language }),
        presentation,
        speakText,
        status: 'presented',
        ...(userText && { userText }),
      });
    }
  }

  private handleAssistantResponded(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<AssistantRespondedPayload>(value);
    if (payload) {
      const {
        actions,
        language,
        speakText,
        userText,
      } = payload;
      this.updateDispositionBody({
        actions,
        ...(language && { language }),
        speakText,
        status: 'responded',
        ...(userText && { userText }),
      });
    }
  }

  private updateDispositionBody(partial: Partial<Body>): void {
    const {
      aim,
    } = this.disposition;
    this.pulse(this.updateEvent, {
      ...this.disposition,
      aim: {
        ...aim,
        body: {
          ...aim.body,
          ...this.body,
          ...partial,
        },
      },
    });
  }
}
