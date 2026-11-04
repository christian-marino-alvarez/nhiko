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
  installedPayloadSchema,
  updatePayloadSchema,
} from '@nhiko/capability-engine/schema';
import {
  DataType as EngineDataType,
  SignalType as EngineSignalType,
  type InstalledPayload,
} from '@nhiko/capability-engine/types';
import { Shard } from '@nhiko/capability-shard';
import { mountPayloadSchema } from '@nhiko/capability-shard/schema';
import {
  DataType as ShardDataType,
  SignalType as ShardSignalType,
} from '@nhiko/capability-shard/types';
import { Telemetry } from '@nhiko/capability-telemetry';
import { AssistantUca } from '@nhiko/uca-assistant';
import {
  introducePayloadSchema as assistantIntroducePayloadSchema,
  preparePayloadSchema as assistantPreparePayloadSchema,
  presentedPayloadSchema as assistantPresentedPayloadSchema,
  readyPayloadSchema as assistantReadyPayloadSchema,
  respondedPayloadSchema as assistantRespondedPayloadSchema,
} from '@nhiko/uca-assistant/schema';
import {
  DataType as AssistantDataType,
  SignalType as AssistantSignalType,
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
  DEFAULT_AIM_BODY,
  DEFAULT_AIM_DESCRIPTION,
  DEFAULT_PURPOSE,
  DOCUMENT_PIP_CAPABILITY_ID,
  ENGINE_CAPABILITY_ID,
  ONBOARDING_PAGE_PATH,
  ONBOARDING_UCA_ID,
  SETUP_PAGE_PATH,
  SETUP_UCA_ID,
  SHARD_CAPABILITY_ID,
  TELEMETRY_CAPABILITY_ID,
} from './constants.mts';
import { bodySchema } from './schema.mts';
import { DataType, type Body } from './types.mts';

export class NhikoUca extends Uca<Body> {
  public static readonly __ID__: string = __ID__;
  public static override purpose: string = DEFAULT_PURPOSE;

  private pendingSetupPath?: string;
  private pendingIntroduceLanguage?: string;
  private pendingPresentation?: AssistantPresentedPayload;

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
        ...NhikoUca.reactToEngine(),
        ...NhikoUca.reactToShard(),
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
        signal: EngineSignalType.INSTALLED,
        type: EngineDataType.INSTALLED_PAYLOAD,
        schema: installedPayloadSchema,
        description:
          'Reaccionar al evento de instalación o actualización de la extensión actualizando la disposición con reason',
        handler: NhikoUca.prototype.handleEngineInstalled,
      },
      {
        signal: EngineSignalType.UPDATED,
        type: EngineDataType.UPDATE_PAYLOAD,
        schema: updatePayloadSchema,
        description:
          'Confirmar la persistencia de la disposición en Engine y continuar las transiciones pendientes (Setup -> Onboarding o presentación en Document PiP)',
        handler: NhikoUca.prototype.handleEngineUpdated,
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
    ],
    outputs: [
      {
        signal: EngineSignalType.INSTALL,
        type: EngineDataType.UPDATE_PAYLOAD,
        schema: updatePayloadSchema,
        description:
          'Persistir la disposición inicial tras la instalación (reason === "install") y abrir la página de Setup en Engine',
      },
      {
        signal: EngineSignalType.UPGRADE,
        type: EngineDataType.UPDATE_PAYLOAD,
        schema: updatePayloadSchema,
        description:
          'Persistir la disposición tras la actualización de la extensión (reason === "update") y abrir la página de Setup en Engine',
      },
      {
        signal: EngineSignalType.UPDATE,
        type: EngineDataType.UPDATE_PAYLOAD,
        schema: updatePayloadSchema,
        description:
          'Persistir la disposición activa y el estado en Session Storage del Engine',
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
        signal: ShardSignalType.MOUNT,
        type: ShardDataType.MOUNT_PAYLOAD,
        schema: mountPayloadSchema,
        description: 'Montar y sincronizar el ámbito Shard en la página activa',
      },
    ],
  };

  private static reactToTelemetry(): string[] {
    const {
      reactTo = [],
    } = Telemetry.disposition;
    return reactTo.filter((signal) => signal !== '*');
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
          EngineSignalType.UPDATED,
        ];
  }

  private static reactToShard(): string[] {
    const {
      reactTo = [],
    } = Shard.disposition;
    return reactTo.length === 0
      ? []
      : [
          ...reactTo,
          ShardSignalType.MOUNTED,
          ShardSignalType.SYNCED,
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
          ...reactTo.filter(
            (signal) =>
              signal !== DispositionSignal.INNERVATED &&
              signal !== DispositionSignal.UPDATED,
          ),
          SetupSignalType.RENDERED,
          SetupSignalType.COMPLETED,
          SetupSignalType.SYNCED,
        ];
  }

  private static reactToOnboarding(): string[] {
    const {
      reactTo = [],
    } = OnboardingUca.disposition;
    return reactTo.length === 0
      ? []
      : [
          ...reactTo.filter(
            (signal) =>
              signal !== DispositionSignal.INNERVATED &&
              signal !== DispositionSignal.UPDATED,
          ),
          OnboardingSignalType.RENDERED,
          OnboardingSignalType.PRESENTED,
          OnboardingSignalType.SYNCED,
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
          ...reactTo.filter(
            (signal) =>
              signal !== DispositionSignal.INNERVATED &&
              signal !== DispositionSignal.UPDATED,
          ),
          AssistantSignalType.READY,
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
      this.catalogEngine(),
      this.catalogShard(),
      this.catalogDocumentPip(),
      this.catalogSetup(),
      this.catalogOnboarding(),
      this.catalogAssistant(),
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

  private catalogShard(): Cooky[number] {
    const disposition = this.createDisposition(
      Shard.disposition,
      Shard.AIM,
      SHARD_CAPABILITY_ID,
      {
        namespace: __ID__,
      },
    );
    return [
      Shard as unknown as CapabilityConstructor,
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
    const disposition = this.createDisposition(
      AssistantUca.disposition,
      AssistantUca.purpose,
      ASSISTANT_UCA_ID,
      {
        language: this.body?.language,
      },
    );
    return [
      AssistantUca as unknown as CapabilityConstructor,
      disposition,
    ];
  }

  private handleUpdated(): void {
    const {
      reactTo: engineReactTo = [],
    } = Engine.disposition;
    const {
      status,
    } = this.body ?? {};

    if (engineReactTo.length > 0) {
      const disposition = {
        aim: this.disposition.aim,
        reactTo: this.disposition.reactTo,
      };
      const targetId = `${this.id}:${ENGINE_CAPABILITY_ID}`;

      switch (status) {
        case 'install':
          this.pulse(
            EngineSignalType.INSTALL,
            {
              disposition,
              path: SETUP_PAGE_PATH,
              status,
            },
            targetId,
          );
          break;

        case 'update':
          this.pulse(
            EngineSignalType.UPGRADE,
            {
              disposition,
              path: SETUP_PAGE_PATH,
              status,
            },
            targetId,
          );
          break;

        default:
          this.pulse(
            EngineSignalType.UPDATE,
            {
              disposition,
              status,
            },
            targetId,
          );
          break;
      }
    } else {
      switch (status) {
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

        case 'presented':
          if (this.pendingPresentation) {
            const payload = this.pendingPresentation;
            this.pulse(
              DocumentPipSignalType.UPDATE,
              {
                actions: payload.actions,
                caption: payload.speakText,
                mode: 'speaking',
                speakText: payload.speakText,
                ...(payload.userText && { userText: payload.userText }),
              },
              `${this.id}:${DOCUMENT_PIP_CAPABILITY_ID}`,
            );
          }
          break;

        default:
          break;
      }
    }
  }

  private handleEngineUpdated(): void {
    const {
      status,
    } = this.body ?? {};
    switch (status) {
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

      case 'presented':
        if (this.pendingPresentation) {
          const payload = this.pendingPresentation;
          this.pulse(
            DocumentPipSignalType.UPDATE,
            {
              actions: payload.actions,
              caption: payload.speakText,
              mode: 'speaking',
              speakText: payload.speakText,
              ...(payload.userText && { userText: payload.userText }),
            },
            `${this.id}:${DOCUMENT_PIP_CAPABILITY_ID}`,
          );
        }
        break;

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

  private handleSetupCompleted(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<SetupCompletedPayload>(value);
    this.pendingSetupPath = payload?.nextPagePath ?? ONBOARDING_PAGE_PATH;
    this.updateDispositionBody({
      ...(payload?.language && { language: payload.language }),
      status: 'ready',
    });
  }

  private handleOnboardingRendered(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<OnboardingBody>(value);
    const language = payload?.language ?? this.body?.language;
    this.pulse(
      AssistantSignalType.PREPARE,
      {
        ...(language && { language }),
      },
      `${this.id}:${ASSISTANT_UCA_ID}`,
    );
  }

  private handleOnboardingEvent(signal: Signal): void {
    const {
      value,
    } = signal;
    const eventContext = this.extractPayload<OnboardingEventContext>(value);
    const isStartAction =
      eventContext?.action === 'start' ||
      eventContext?.elementId === 'onboarding-action';
    if (eventContext && isStartAction) {
      const contextObj =
        typeof eventContext.context === 'object' &&
        eventContext.context !== null
          ? (eventContext.context as Record<string, unknown>)
          : undefined;
      this.pendingIntroduceLanguage =
        typeof contextObj?.language === 'string'
          ? contextObj.language
          : this.body?.language;

      this.pulse(
        DocumentPipSignalType.OPEN,
        {
          mode: 'thinking',
          speakText: 'Preparando la presentación de Nhiko...',
        },
        `${this.id}:${DOCUMENT_PIP_CAPABILITY_ID}`,
      );
    }
  }

  private handleDocumentPipOpened(): void {
    const language = this.pendingIntroduceLanguage ?? this.body?.language;
    this.pendingIntroduceLanguage = undefined;
    this.pulse(
      AssistantSignalType.INTRODUCE,
      {
        ...(language && { language }),
      },
      `${this.id}:${ASSISTANT_UCA_ID}`,
    );
  }

  private handleDocumentPipUpdated(): void {
    if (this.pendingPresentation) {
      const payload = this.pendingPresentation;
      this.pendingPresentation = undefined;
      this.pulse(
        OnboardingSignalType.PRESENT,
        payload,
        `${this.id}:${ONBOARDING_UCA_ID}`,
      );
    }
  }

  private handleAssistantReady(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<AssistantReadyPayload>(value);
    this.pulse(
      OnboardingSignalType.READY,
      {
        ...(payload?.language && { language: payload.language }),
        ready: payload?.ready ?? true,
      },
      `${this.id}:${ONBOARDING_UCA_ID}`,
    );
  }

  private handleAssistantPresented(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<AssistantPresentedPayload>(value);
    if (payload) {
      this.pendingPresentation = payload;
      this.updateDispositionBody({
        ...(payload.language && { language: payload.language }),
        status: 'presented',
      });
    }
  }

  private handleAssistantResponded(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<AssistantRespondedPayload>(value);
    if (payload) {
      this.pulse(
        DocumentPipSignalType.UPDATE,
        {
          actions: payload.actions,
          caption: payload.speakText,
          mode: 'speaking',
          speakText: payload.speakText,
          ...(payload.userText && { userText: payload.userText }),
        },
        `${this.id}:${DOCUMENT_PIP_CAPABILITY_ID}`,
      );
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
          ...partial,
        },
      },
    });
  }
}
