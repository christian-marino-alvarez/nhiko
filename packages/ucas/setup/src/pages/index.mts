import {
  Uca,
  onDispositionEqual,
  onDispositionChanged,
  type Cooky,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import { Card } from '@nhiko/uca-card/pages';
import { SignalType as CardSignalType } from '@nhiko/uca-card/types';
import { Picture } from '@nhiko/uca-picture/pages';
import { SignalType as PictureSignalType } from '@nhiko/uca-picture/types';
import { Heading } from '@nhiko/uca-heading/pages';
import { SignalType as HeadingSignalType } from '@nhiko/uca-heading/types';
import { Paragraph } from '@nhiko/uca-paragraph/pages';
import { SignalType as ParagraphSignalType } from '@nhiko/uca-paragraph/types';
import { Action } from '@nhiko/uca-action/pages';
import { SignalType as ActionSignalType } from '@nhiko/uca-action/types';
import { Stepper } from '@nhiko/capability-stepper/pages';
import { SignalType as StepperSignalType } from '@nhiko/capability-stepper/constants';
import { DeviceSelector } from '@nhiko/capability-device-selector/pages';
import {
  SignalType as DeviceSelectorSignalType,
  DataType as DeviceSelectorDataType,
} from '@nhiko/capability-device-selector/constants';
import {
  renderPayloadSchema as deviceSelectorRenderPayloadSchema,
  updatePayloadSchema as deviceSelectorUpdatePayloadSchema,
  removePayloadSchema as deviceSelectorRemovePayloadSchema,
  changePayloadSchema as deviceSelectorChangePayloadSchema,
} from '@nhiko/capability-device-selector/schema';
import type { MediaDevice } from '@nhiko/capability-media/types';
import {
  __ID__,
  CARD_ELEMENT_ID,
  LOGO_ELEMENT_ID,
  HEADING_ELEMENT_ID,
  PARAGRAPH_ELEMENT_ID,
  ACTION_ELEMENT_ID,
  DEFAULT_PARENT_TO,
  DEFAULT_TITLE,
  DEFAULT_MESSAGE,
  DEFAULT_ACTION_LABEL,
  DEFAULT_EXPLORING_TITLE,
  STEP1_MESSAGE,
  STEP1_READY_MESSAGE,
  STEP2_MIC_MESSAGE,
  STEP2_MIC_GRANTED_MESSAGE,
  STEP3_READY_MESSAGE,
  STEP3_VALIDATED_MESSAGE,
  STEP3_EXPLORING_MESSAGE,
  STEP3_PIP_CLOSED_MESSAGE,
  DEFAULT_SETUP_STEPS,
  NHIKO_LOGO_DATA_URI,
  PARAGRAPH_TRANSITIONS,
  ACTION_TRANSITIONS,
  STEPPER_TRANSITIONS,
  HEADING_TRANSITIONS,
  SetupStatus,
} from '../constants.mts';
import {
  setupBodySchema,
  setupRenderPayloadSchema,
  setupUpdatePayloadSchema,
  setupEventPayloadSchema,
  type SetupStep,
} from '../schema.mts';
import {
  DataType,
  SignalType,
  type SetupBody,
  type SetupRenderPayload,
  type SetupUpdatePayload,
} from '../types.mts';

export class SetupUca extends Uca<SetupBody> {
  static readonly __ID__ = __ID__;
  static readonly AIM =
    'Mostrar y gestionar en Page las configuraciones necesarias para poder comenzar nhiko';

  static override disposition = {
    aim: {
      description: SetupUca.AIM,
      body: {},
    },
    reactTo: [
      SignalType.RENDER,
      SignalType.UPDATE,
      CardSignalType.CREATED,
      CardSignalType.REMOVED,
      PictureSignalType.CREATED,
      HeadingSignalType.CREATED,
      HeadingSignalType.UPDATED,
      StepperSignalType.RENDERED,
      StepperSignalType.UPDATED,
      ParagraphSignalType.CREATED,
      ParagraphSignalType.UPDATED,
      ActionSignalType.CREATED,
      ActionSignalType.UPDATED,
      ActionSignalType.EVENT,
      DeviceSelectorSignalType.RENDERED,
      DeviceSelectorSignalType.UPDATED,
      DeviceSelectorSignalType.REMOVED,
      DeviceSelectorSignalType.CHANGE,
      SignalType.MIC_GRANTED,
      SignalType.MIC_DENIED,
    ],
    inputs: [
      {
        signal: SignalType.RENDER,
        type: DataType.RENDER_PAYLOAD,
        schema: setupRenderPayloadSchema,
        description: 'Solicitar renderizado del panel de configuración',
        handler: SetupUca.prototype.handleRender,
      },
      {
        signal: SignalType.UPDATE,
        type: DataType.UPDATE_PAYLOAD,
        schema: setupUpdatePayloadSchema,
        description: 'Actualizar estado visual del panel de configuración desde App',
        handler: SetupUca.prototype.handleUpdate,
      },
      {
        signal: SignalType.MIC_GRANTED,
        type: DataType.BODY,
        description: 'Reaccionar a la confirmación de micrófono autorizado por App',
        handler: SetupUca.prototype.handleMicGranted,
      },
      {
        signal: SignalType.MIC_DENIED,
        type: DataType.BODY,
        description: 'Reaccionar a la denegación de micrófono reportada por App',
        handler: SetupUca.prototype.handleMicDenied,
      },
      {
        signal: CardSignalType.CREATED,
        type: DataType.BODY,
        description: 'Tarjeta creada en el DOM, renderizar logo dentro de ella',
        handler: SetupUca.prototype.handleCardCreated,
      },
      {
        signal: CardSignalType.REMOVED,
        type: DataType.BODY,
        description: 'Tarjeta eliminada del DOM, emitir evento explore hacia App',
        handler: SetupUca.prototype.handleCardRemoved,
      },
      {
        signal: PictureSignalType.CREATED,
        type: DataType.BODY,
        description: 'Logo creado en el DOM, renderizar encabezado',
        handler: SetupUca.prototype.handleLogoCreated,
      },
      {
        signal: HeadingSignalType.CREATED,
        type: DataType.BODY,
        description: 'Encabezado creado en el DOM, continuar con Stepper',
        handler: SetupUca.prototype.handleHeadingCreated,
      },
      {
        signal: HeadingSignalType.UPDATED,
        type: DataType.BODY,
        description: 'Encabezado actualizado en el DOM, avanzar al siguiente paso atómico',
        handler: SetupUca.prototype.handleHeadingUpdated,
      },
      {
        signal: StepperSignalType.RENDERED,
        type: DataType.BODY,
        description: 'Stepper renderizado en el DOM, continuar con párrafo',
        handler: SetupUca.prototype.handleStepperRendered,
      },
      {
        signal: StepperSignalType.UPDATED,
        type: DataType.BODY,
        description: 'Stepper actualizado en el DOM',
        handler: SetupUca.prototype.handleStepperUpdated,
      },
      {
        signal: ParagraphSignalType.CREATED,
        type: DataType.BODY,
        description: 'Párrafo creado en el DOM, continuar con botón de acción',
        handler: SetupUca.prototype.handleParagraphCreated,
      },
      {
        signal: ParagraphSignalType.UPDATED,
        type: DataType.BODY,
        description: 'Párrafo actualizado en el DOM, avanzar al siguiente paso atómico',
        handler: SetupUca.prototype.handleParagraphUpdated,
      },
      {
        signal: ActionSignalType.CREATED,
        type: DataType.BODY,
        description: 'Botón de acción creado en el DOM, finalizar montaje',
        handler: SetupUca.prototype.handleActionCreated,
      },
      {
        signal: ActionSignalType.UPDATED,
        type: DataType.BODY,
        description: 'Botón de acción actualizado en el DOM',
        handler: SetupUca.prototype.handleActionUpdated,
      },
      {
        signal: ActionSignalType.EVENT,
        type: DataType.EVENT_CONTEXT,
        description: 'Capturar interacción con el botón de acción y emitir setup.event',
        handler: SetupUca.prototype.handleActionEvent,
      },
      {
        signal: DeviceSelectorSignalType.RENDERED,
        type: DataType.BODY,
        description: 'Selector de dispositivos renderizado en el DOM, continuar con botón de acción',
        handler: SetupUca.prototype.handleDeviceSelectorRendered,
      },
      {
        signal: DeviceSelectorSignalType.UPDATED,
        type: DataType.BODY,
        description: 'Selector de dispositivos actualizado en el DOM',
        handler: SetupUca.prototype.handleDeviceSelectorUpdated,
      },
      {
        signal: DeviceSelectorSignalType.REMOVED,
        type: DataType.BODY,
        description: 'Selector de dispositivos removido del DOM, continuar con paso de exploración',
        handler: SetupUca.prototype.handleDeviceSelectorRemoved,
      },
      {
        signal: DeviceSelectorSignalType.CHANGE,
        type: DeviceSelectorDataType.CHANGE_PAYLOAD,
        schema: deviceSelectorChangePayloadSchema,
        description: 'Dispositivo de micrófono seleccionado por el usuario en el dropdown',
        handler: SetupUca.prototype.handleDeviceSelected,
      },
    ],
    outputs: [
      {
        signal: CardSignalType.RENDER,
        type: DataType.BODY,
        description: 'Renderizar la tarjeta principal de configuración',
      },
      {
        signal: PictureSignalType.RENDER,
        type: DataType.BODY,
        description: 'Renderizar el logotipo de Nhiko en el panel de configuración',
      },
      {
        signal: HeadingSignalType.RENDER,
        type: DataType.BODY,
        description: 'Renderizar el encabezado de configuración',
      },
      {
        signal: HeadingSignalType.UPDATE,
        type: DataType.BODY,
        description: 'Actualizar el encabezado de configuración según la fase',
      },
      {
        signal: StepperSignalType.RENDER,
        type: DataType.BODY,
        description: 'Renderizar el indicador de pasos Stepper en el panel de configuración',
      },
      {
        signal: StepperSignalType.UPDATE,
        type: DataType.BODY,
        description: 'Actualizar estado del indicador de pasos Stepper',
      },
      {
        signal: ParagraphSignalType.RENDER,
        type: DataType.BODY,
        description: 'Renderizar el párrafo de configuración',
      },
      {
        signal: ParagraphSignalType.UPDATE,
        type: DataType.BODY,
        description: 'Actualizar texto del párrafo de configuración según el avance',
      },
      {
        signal: ActionSignalType.RENDER,
        type: DataType.BODY,
        description: 'Renderizar el botón de acción en estado inicial deshabilitado',
      },
      {
        signal: ActionSignalType.UPDATE,
        type: DataType.BODY,
        description: 'Actualizar el botón de acción según la fase',
      },
      {
        signal: SignalType.RENDERED,
        type: DataType.BODY,
        schema: setupBodySchema,
        description: 'Notificar que el panel de configuración se ha renderizado completamente',
      },
      {
        signal: SignalType.EVENT,
        type: DataType.EVENT_CONTEXT,
        schema: setupEventPayloadSchema,
        description: 'Notificar eventos de interacción en el panel de configuración hacia App',
      },
      {
        signal: SignalType.REQUEST_MIC,
        type: DataType.BODY,
        description: 'Solicitar a App que gestione la autorización del micrófono',
      },
      {
        signal: SignalType.SELECT_DEVICE,
        type: DataType.SELECT_DEVICE_PAYLOAD,
        description: 'Notificar selección de dispositivo de entrada de micrófono hacia App',
      },
      {
        signal: CardSignalType.REMOVE,
        type: DataType.BODY,
        description: 'Eliminar tarjeta de configuración del DOM al avanzar a exploración',
      },
      {
        signal: DeviceSelectorSignalType.RENDER,
        type: DeviceSelectorDataType.RENDER_PAYLOAD,
        schema: deviceSelectorRenderPayloadSchema,
        description: 'Renderizar el selector de dispositivos de entrada de audio en Material Design 3',
      },
      {
        signal: DeviceSelectorSignalType.UPDATE,
        type: DeviceSelectorDataType.UPDATE_PAYLOAD,
        schema: deviceSelectorUpdatePayloadSchema,
        description: 'Actualizar opciones o selección del selector de dispositivos',
      },
      {
        signal: DeviceSelectorSignalType.REMOVE,
        type: DeviceSelectorDataType.REMOVE_PAYLOAD,
        schema: deviceSelectorRemovePayloadSchema,
        description: 'Remover el selector de dispositivos del DOM',
      },
    ],
  };

  constructor(id: string = SetupUca.__ID__) {
    super(id);
  }

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(Card, { source: `${this.id}:${Card.__ID__}` }),
      this.addToCatalog(Picture, { source: `${this.id}:${Picture.__ID__}` }),
      this.addToCatalog(Heading, { source: `${this.id}:${Heading.__ID__}` }),
      this.addToCatalog(Stepper, { source: `${this.id}:${Stepper.__ID__}` }),
      this.addToCatalog(Paragraph, { source: `${this.id}:${Paragraph.__ID__}` }),
      this.addToCatalog(DeviceSelector, { source: `${this.id}:${DeviceSelector.__ID__}` }),
      this.addToCatalog(Action, { source: `${this.id}:${Action.__ID__}` }),
    ];
  }

  private handleRender(signal: Signal): void {
    const payload = this.extractPayload<SetupRenderPayload>(signal.value) ?? {};
    this.updateDisposition({
      parentTo: payload.parentTo ?? DEFAULT_PARENT_TO,
      title: payload.title ?? DEFAULT_TITLE,
      message: payload.message ?? DEFAULT_MESSAGE,
      actionLabel: payload.actionLabel ?? DEFAULT_ACTION_LABEL,
      language: payload.language,
      currentStepId: 'model',
      steps: [...DEFAULT_SETUP_STEPS],
      status: SetupStatus.RENDERING_CARD,
    });
  }

  private handleUpdate(signal: Signal): void {
    const payload = this.extractPayload<SetupUpdatePayload>(signal.value);
    console.log('[SetupUca] 📥 Actualización de estado recibida desde App:', payload);
    if (payload?.status) {
      const currentStatus = this.body?.status ?? '';
      const step2PreRenderStatuses = new Set<string>([
        SetupStatus.MIC_STEPPER,
        SetupStatus.MIC_HEADING,
        SetupStatus.MIC_PARAGRAPH,
        SetupStatus.RENDERING_DEVICE_SELECTOR,
      ]);

      const isStep2PreRender = step2PreRenderStatuses.has(currentStatus);
      const isStep2UiMounted = Boolean(this.body?.isStep2UiMounted);

      const isRedundantMicStepper =
        payload.status === SetupStatus.MIC_STEPPER && (isStep2PreRender || isStep2UiMounted);
      const shouldDeferReadyToRequestMic =
        payload.status === SetupStatus.READY_TO_REQUEST_MIC_STEPPER && !isStep2UiMounted;

      const resolvedStatus = isRedundantMicStepper
        ? undefined
        : shouldDeferReadyToRequestMic
          ? isStep2PreRender
            ? undefined
            : SetupStatus.MIC_STEPPER
          : payload.status;

      this.updateDisposition({
        ...(resolvedStatus ? { status: resolvedStatus } : {}),
        ...(shouldDeferReadyToRequestMic ? { pendingReadyToRequestMic: true } : {}),
        ...(payload.currentStepId ? { currentStepId: payload.currentStepId } : {}),
        ...(payload.activeStep ? { activeStep: payload.activeStep } : {}),
        ...(payload.message ? { message: payload.message } : {}),
        ...(payload.title ? { title: payload.title } : {}),
        ...(payload.actionLabel ? { actionLabel: payload.actionLabel } : {}),
        ...(payload.devices ? { devices: payload.devices } : {}),
        ...(payload.selectedDeviceId ? { selectedDeviceId: payload.selectedDeviceId } : {}),
      });
    }
  }

  private updateStepState(stepId: string, updates: Partial<SetupStep>): SetupStep[] {
    const currentSteps = this.body?.steps ?? [...DEFAULT_SETUP_STEPS];
    const updatedSteps = currentSteps.map((step) => {
      const isTarget = step.id === stepId;
      const nextStep = isTarget ? { ...step, ...updates } : step;
      return nextStep;
    });
    return updatedSteps;
  }

  @onDispositionEqual('status', SetupStatus.RENDERING_CARD)
  private onRenderCard(): void {
    const parentTo = this.body?.parentTo ?? DEFAULT_PARENT_TO;
    this.pulse(CardSignalType.RENDER, {
      elementId: CARD_ELEMENT_ID,
      parentTo,
      qualities: {
        surface: 'card',
        shape: 'large',
        elevation: 'high',
        spacing: 'large',
        alignment: 'center',
        distribution: 'center',
        direction: 'column',
        gap: 'medium',
      },
    });
  }

  @onDispositionEqual('status', SetupStatus.RENDERING_LOGO)
  private onRenderLogo(): void {
    this.pulse(PictureSignalType.RENDER, {
      elementId: LOGO_ELEMENT_ID,
      parentTo: `#${CARD_ELEMENT_ID}`,
      src: NHIKO_LOGO_DATA_URI,
      alt: 'Nhiko App',
      width: 56,
      height: 56,
      qualities: {
        alignment: 'center',
        shape: 'medium',
        width: 'auto',
      },
    });
  }

  @onDispositionEqual('status', SetupStatus.RENDERING_HEADING)
  private onRenderHeading(): void {
    this.pulse(HeadingSignalType.RENDER, {
      elementId: HEADING_ELEMENT_ID,
      parentTo: `#${CARD_ELEMENT_ID}`,
      content: this.body?.title ?? DEFAULT_TITLE,
      importance: 2,
      qualities: {
        textAlign: 'center',
        textColor: 'light',
      },
    });
  }

  @onDispositionEqual('status', SetupStatus.RENDERING_STEPPER)
  private onRenderStepper(): void {
    const isReExplore = this.body?.actionLabel === 'Volver a explorar';
    this.pulse(StepperSignalType.RENDER, {
      containerId: CARD_ELEMENT_ID,
      afterElementId: HEADING_ELEMENT_ID,
      activeStep: isReExplore ? 3 : 1,
      allCompleted: isReExplore,
    });
  }

  @onDispositionEqual('status', SetupStatus.RENDERING_PARAGRAPH)
  private onRenderParagraph(): void {
    this.pulse(ParagraphSignalType.RENDER, {
      elementId: PARAGRAPH_ELEMENT_ID,
      parentTo: `#${CARD_ELEMENT_ID}`,
      content: this.body?.message ?? DEFAULT_MESSAGE,
      qualities: {
        textAlign: 'center',
        textColor: 'muted',
      },
    });
  }

  @onDispositionEqual('status', SetupStatus.RENDERING_ACTION)
  private onRenderAction(): void {
    this.pulse(ActionSignalType.RENDER, {
      elementId: ACTION_ELEMENT_ID,
      parentTo: `#${CARD_ELEMENT_ID}`,
      content: 'Comprobando compatibilidad...',
      disabled: true,
      qualities: {
        surface: 'muted',
        textColor: 'dark',
        shape: 'full',
      },
      attributes: {
        disabled: 'true',
      },
      events: ['click'],
    });
  }

  @onDispositionEqual('status', SetupStatus.MOUNTED)
  private onMounted(): void {
    console.log('[SetupUca] Vista renderizada y montada completamente. Emitiendo setup.rendered hacia App...');
    this.pulse(SignalType.RENDERED, {});
  }

  @onDispositionEqual('status', SetupStatus.COMPATIBLE_PARAGRAPH)
  private onCompatibleParagraph(): void {
    console.log('[SetupUca] Actualizando párrafo con compatibilidad confirmada...');
    this.pulse(ParagraphSignalType.UPDATE, this.resolveCompatibleParagraphPayload());
  }

  @onDispositionEqual('status', SetupStatus.COMPATIBLE_ACTION)
  private onCompatibleAction(): void {
    console.log('[SetupUca] Actualizando botón a Comenzar carga de modelo...');
    this.pulse(ActionSignalType.UPDATE, this.resolveCompatibleActionPayload());
  }

  @onDispositionEqual('status', SetupStatus.START_DOWNLOAD_ACTION)
  private onStartDownloadAction(): void {
    console.log('[SetupUca] Cambiando botón a estado de descarga...');
    this.pulse(ActionSignalType.UPDATE, this.resolveDownloadingActionPayload());
  }

  @onDispositionEqual('status', SetupStatus.START_DOWNLOAD_PARAGRAPH)
  private onStartDownloadParagraph(): void {
    console.log('[SetupUca] Actualizando párrafo con inicio de descarga de modelo...');
    this.pulse(ParagraphSignalType.UPDATE, this.resolveDownloadParagraphPayload());
  }

  @onDispositionEqual('status', SetupStatus.START_DOWNLOAD_STEPPER)
  private onStartDownloadStepper(): void {
    console.log('[SetupUca] Actualizando Stepper a estado de carga en paso 1...');
    this.pulse(StepperSignalType.UPDATE, {
      stepId: 'model',
      state: 'loading',
    });
  }

  @onDispositionEqual('status', SetupStatus.MODEL_AVAILABLE)
  private onModelAvailable(): void {
    console.log('[SetupUca] Nhiko comenzando a hablar (MODEL_AVAILABLE): actualizando Stepper con paso 1 completado...');
    this.pulse(StepperSignalType.UPDATE, {
      stepId: 'model',
      state: 'completed',
    });
  }

  @onDispositionEqual('status', SetupStatus.MODEL_SPEAKING_STEPPER)
  private onModelSpeakingStepper(): void {
    console.log('[SetupUca] Nhiko comenzando a hablar: actualizando Stepper con paso 1 completado...');
    this.pulse(StepperSignalType.UPDATE, {
      stepId: 'model',
      state: 'completed',
    });
  }

  @onDispositionEqual('status', SetupStatus.MODEL_SPEAKING_PARAGRAPH)
  private onModelSpeakingParagraph(): void {
    console.log('[SetupUca] Nhiko comenzando a hablar: actualizando párrafo a "Nhiko ya está configurado"...');
    this.pulse(ParagraphSignalType.UPDATE, this.resolveReadyParagraphPayload());
  }

  @onDispositionEqual('status', SetupStatus.MODEL_SPEAKING_ACTION)
  private onModelSpeakingAction(): void {
    console.log('[SetupUca] Nhiko comenzando a hablar: configurando botón Continuar bloqueado durante locución...');
    this.pulse(ActionSignalType.UPDATE, this.resolveSpeakingActionPayload());
  }

  @onDispositionEqual('status', SetupStatus.MODEL_READY_STEPPER)
  private onModelReadyStepper(): void {
    console.log('[SetupUca] Actualizando Stepper con paso 1 completado...');
    this.pulse(StepperSignalType.UPDATE, {
      stepId: 'model',
      state: 'completed',
    });
  }

  @onDispositionEqual('status', SetupStatus.MODEL_READY_PARAGRAPH)
  private onModelReadyParagraph(): void {
    console.log('[SetupUca] Actualizando párrafo con Nhiko configurado...');
    this.pulse(ParagraphSignalType.UPDATE, this.resolveReadyParagraphPayload());
  }

  @onDispositionEqual('status', SetupStatus.MODEL_READY_ACTION)
  private onModelReadyAction(): void {
    console.log('[SetupUca] Habilitando botón Continuar...');
    this.pulse(ActionSignalType.UPDATE, this.resolveReadyActionPayload());
  }

  @onDispositionEqual('status', SetupStatus.MODEL_SPOKEN)
  private onModelSpoken(): void {
    console.log('[SetupUca] Nhiko ha finalizado su presentación (MODEL_SPOKEN): marcando paso 1 como completado y habilitando botón Continuar...');
    this.pulse(StepperSignalType.UPDATE, {
      stepId: 'model',
      state: 'completed',
    });
  }

  @onDispositionEqual('status', SetupStatus.READY_MODEL)
  private onReadyModel(): void {
    console.log('[SetupUca] Habilitando botón Continuar...');
    this.pulse(ActionSignalType.UPDATE, this.resolveReadyActionPayload());
  }

  @onDispositionEqual('status', SetupStatus.MIC_STEPPER)
  private onMicStepper(): void {
    console.log('[SetupUca] Actualizando Stepper para paso 2 (micrófono en carga)...');
    this.pulse(StepperSignalType.UPDATE, {
      activeStep: 2,
      stepId: 'mic',
      state: 'loading',
    });
  }

  @onDispositionEqual('status', SetupStatus.MIC_HEADING)
  private onMicHeading(): void {
    console.log('[SetupUca] Actualizando encabezado para paso de presentación y micrófono...');
    this.pulse(HeadingSignalType.UPDATE, {
      elementId: HEADING_ELEMENT_ID,
      content: 'Presentación y Micrófono',
    });
  }

  @onDispositionEqual('status', SetupStatus.MIC_PARAGRAPH)
  private onMicParagraph(): void {
    console.log('[SetupUca] Actualizando párrafo para paso de micrófono...');
    this.pulse(ParagraphSignalType.UPDATE, {
      elementId: PARAGRAPH_ELEMENT_ID,
      content: STEP2_MIC_MESSAGE,
    });
  }

  @onDispositionEqual('status', SetupStatus.MIC_ACTION)
  private onMicAction(): void {
    console.log('[SetupUca] Configurando botón en carga para paso 2 (bloqueado durante locución)...');
    this.pulse(ActionSignalType.UPDATE, {
      elementId: ACTION_ELEMENT_ID,
      content: 'Cargando...',
      icon: 'sync',
      iconPosition: 'start',
      disabled: true,
      qualities: {
        surface: 'muted' as const,
        textColor: 'dark' as const,
        shape: 'full' as const,
      },
      attributes: {
        disabled: 'true',
      },
    });
  }

  @onDispositionEqual('status', SetupStatus.READY_TO_REQUEST_MIC_STEPPER)
  private onReadyToRequestMicStepper(): void {
    console.log('[SetupUca] Locución completada. Activando paso 2 en Stepper...');
    this.pulse(StepperSignalType.UPDATE, {
      activeStep: 2,
      stepId: 'mic',
      state: 'active',
    });
  }

  @onDispositionEqual('status', SetupStatus.REQUESTING_MIC_ACTION)
  private onRequestingMicAction(): void {
    console.log('[SetupUca] Cambiando botón a estado de solicitud de permiso...');
    this.pulse(ActionSignalType.UPDATE, {
      elementId: ACTION_ELEMENT_ID,
      content: 'Solicitando permiso...',
      icon: 'mic',
      iconPosition: 'start',
      disabled: true,
      qualities: {
        surface: 'muted' as const,
        textColor: 'dark' as const,
        shape: 'full' as const,
      },
      attributes: {
        disabled: 'true',
      },
    });
  }

  @onDispositionEqual('status', SetupStatus.REQUESTING_MIC)
  private onRequestingMic(): void {
    console.log('[SetupUca] Solicitando a App que gestione la autorización de micrófono...');
    this.pulse(SignalType.REQUEST_MIC, {});
  }

  @onDispositionEqual('status', SetupStatus.MIC_GRANTED_STEPPER)
  private onMicGrantedStepper(): void {
    console.log('[SetupUca] Actualizando Stepper con paso 2 completado...');
    this.pulse(StepperSignalType.UPDATE, {
      activeStep: 2,
      stepId: 'mic',
      state: 'completed',
    });
  }

  @onDispositionEqual('status', SetupStatus.MIC_GRANTED_PARAGRAPH)
  private onMicGrantedParagraph(): void {
    console.log('[SetupUca] Micrófono concedido, actualizando párrafo...');
    this.pulse(ParagraphSignalType.UPDATE, {
      elementId: PARAGRAPH_ELEMENT_ID,
      content: STEP2_MIC_GRANTED_MESSAGE,
    });
  }

  @onDispositionEqual('status', SetupStatus.RENDERING_DEVICE_SELECTOR)
  private onRenderDeviceSelector(): void {
    console.log('[SetupUca] Renderizando selector de dispositivos de micrófono...');
    const devices = this.body?.devices ?? [];
    const defaultDevice = devices.find((d) => d.isDefault) ?? devices[0];
    const selectedDeviceId = this.body?.selectedDeviceId ?? defaultDevice?.deviceId;
    this.pulse(DeviceSelectorSignalType.RENDER, {
      containerId: CARD_ELEMENT_ID,
      afterElementId: PARAGRAPH_ELEMENT_ID,
      devices,
      selectedDeviceId,
    });
  }

  @onDispositionEqual('status', SetupStatus.UPDATING_DEVICE_SELECTOR)
  private onUpdatingDeviceSelector(): void {
    console.log('[SetupUca] Actualizando selector de dispositivos con periféricos detectados...');
    const devices = this.body?.devices ?? [];
    const defaultDevice = devices.find((d) => d.isDefault) ?? devices[0];
    const selectedDeviceId = this.body?.selectedDeviceId ?? defaultDevice?.deviceId;
    this.pulse(DeviceSelectorSignalType.UPDATE, {
      devices,
      selectedDeviceId,
    });
  }

  @onDispositionChanged('devices')
  private onDevicesChanged(): void {
    const currentStatus = this.body?.status ?? '';
    const isStep2SelectorMounted =
      currentStatus === SetupStatus.MIC_ACTION ||
      currentStatus === SetupStatus.READY_TO_REQUEST_MIC_STEPPER ||
      currentStatus === SetupStatus.READY_TO_REQUEST_MIC;
    const devices = this.body?.devices ?? [];
    if (isStep2SelectorMounted && devices.length > 0) {
      const defaultDevice = devices.find((d) => d.isDefault) ?? devices[0];
      const selectedDeviceId = this.body?.selectedDeviceId ?? defaultDevice?.deviceId;
      this.pulse(DeviceSelectorSignalType.UPDATE, {
        devices,
        selectedDeviceId,
      });
    }
  }

  @onDispositionEqual('status', SetupStatus.MIC_GRANTED_ACTION)
  private onMicGrantedAction(): void {
    console.log('[SetupUca] Configurando botón en carga tras conceder micrófono (bloqueado durante locución)...');
    this.pulse(ActionSignalType.UPDATE, {
      elementId: ACTION_ELEMENT_ID,
      content: 'Cargando...',
      icon: 'sync',
      iconPosition: 'start',
      disabled: true,
      qualities: {
        surface: 'muted' as const,
        textColor: 'dark' as const,
        shape: 'full' as const,
      },
      attributes: {
        disabled: 'true',
      },
    });
  }

  @onDispositionEqual('status', SetupStatus.MIC_DENIED_PARAGRAPH)
  private onMicDeniedParagraph(): void {
    console.log('[SetupUca] Permiso de micrófono denegado, actualizando párrafo...');
    this.pulse(ParagraphSignalType.UPDATE, {
      elementId: PARAGRAPH_ELEMENT_ID,
      content: 'No se concedió acceso al micrófono. Puedes reintentar para interactuar por voz.',
    });
  }

  @onDispositionEqual('status', SetupStatus.MIC_DENIED_ACTION)
  private onMicDeniedAction(): void {
    console.log('[SetupUca] Configurando botón para reintentar permiso de micrófono (bloqueado durante locución)...');
    this.pulse(ActionSignalType.UPDATE, {
      elementId: ACTION_ELEMENT_ID,
      content: 'Reintentar permiso',
      icon: 'mic',
      iconPosition: 'start',
      disabled: true,
      qualities: {
        surface: 'muted' as const,
        textColor: 'dark' as const,
        shape: 'full' as const,
      },
      attributes: {
        disabled: 'true',
      },
    });
  }

  @onDispositionEqual('status', SetupStatus.REMOVING_DEVICE_SELECTOR)
  private onRemovingDeviceSelector(): void {
    console.log('[SetupUca] Removiendo selector de dispositivos antes de la exploración...');
    this.pulse(DeviceSelectorSignalType.REMOVE, {
      containerId: CARD_ELEMENT_ID,
    });
  }

  @onDispositionChanged<string | undefined>('userSelectedDeviceId')
  private onSelectedDeviceIdChanged(): void {
    const deviceId = this.body?.userSelectedDeviceId;
    if (deviceId) {
      console.log('[SetupUca] 🎙️ Sincronizando dispositivo seleccionado hacia App:', deviceId);
      this.pulse(SignalType.SELECT_DEVICE, { deviceId });
    }
  }

  @onDispositionEqual('status', SetupStatus.READY_TO_REQUEST_MIC)
  private onReadyToRequestMic(): void {
    console.log('[SetupUca] Locución completada. Habilitando botón de micrófono...');
    const isDenied = this.body?.micGranted === false;
    this.pulse(ActionSignalType.UPDATE, {
      elementId: ACTION_ELEMENT_ID,
      content: isDenied ? 'Reintentar permiso' : 'Permitir micrófono',
      icon: 'mic',
      iconPosition: 'start',
      disabled: false,
      qualities: {
        surface: 'brand' as const,
        textColor: 'dark' as const,
        shape: 'full' as const,
      },
      attributes: {
        disabled: undefined,
      },
    });
  }

  @onDispositionEqual('status', SetupStatus.READY_TO_CONTINUE_STEP3)
  private onReadyToContinueStep3(): void {
    console.log('[SetupUca] Locución completada. Habilitando botón Continuar hacia Step 3...');
    this.pulse(ActionSignalType.UPDATE, {
      elementId: ACTION_ELEMENT_ID,
      content: 'Continuar',
      icon: 'arrow_forward',
      iconPosition: 'end',
      disabled: false,
      qualities: {
        surface: 'brand' as const,
        textColor: 'dark' as const,
        shape: 'full' as const,
      },
      attributes: {
        disabled: undefined,
      },
    });
  }

  @onDispositionEqual('status', SetupStatus.READY_TO_EXPLORE)
  private onReadyToExplore(): void {
    console.log('[SetupUca] Locución completada. Habilitando botón Comenzar a explorar...');
    this.pulse(ActionSignalType.UPDATE, {
      elementId: ACTION_ELEMENT_ID,
      content: 'Comenzar a explorar',
      icon: 'picture_in_picture_alt',
      iconPosition: 'start',
      disabled: false,
      qualities: {
        surface: 'brand' as const,
        textColor: 'dark' as const,
        shape: 'full' as const,
      },
      attributes: {
        disabled: undefined,
      },
    });
  }

  @onDispositionEqual('status', SetupStatus.EXPLORE_STEPPER)
  private onExploreStepper(): void {
    console.log('[SetupUca] Actualizando Stepper para paso 3 (Prueba de voz en carga)...');
    this.pulse(StepperSignalType.UPDATE, {
      activeStep: 3,
      stepId: 'voice-check',
      state: 'loading',
    });
  }

  @onDispositionEqual('status', SetupStatus.EXPLORE_HEADING)
  private onExploreHeading(): void {
    console.log('[SetupUca] Actualizando encabezado para paso 3 (exploración)...');
    this.pulse(HeadingSignalType.UPDATE, {
      elementId: HEADING_ELEMENT_ID,
      content: DEFAULT_EXPLORING_TITLE,
    });
  }

  @onDispositionEqual('status', SetupStatus.EXPLORE_PARAGRAPH)
  private onExploreParagraph(): void {
    console.log('[SetupUca] Actualizando párrafo para paso 3...');
    this.pulse(ParagraphSignalType.UPDATE, {
      elementId: PARAGRAPH_ELEMENT_ID,
      content: STEP3_READY_MESSAGE,
    });
  }

  @onDispositionEqual('status', SetupStatus.EXPLORE_ACTION)
  private onExploreAction(): void {
    console.log('[SetupUca] Configurando botón en carga para paso 3 (bloqueado durante locución)...');
    this.pulse(ActionSignalType.UPDATE, {
      elementId: ACTION_ELEMENT_ID,
      content: 'Cargando...',
      icon: 'sync',
      iconPosition: 'start',
      disabled: true,
      qualities: {
        surface: 'muted' as const,
        textColor: 'dark' as const,
        shape: 'full' as const,
      },
      attributes: {
        disabled: 'true',
      },
    });
  }

  @onDispositionEqual('status', SetupStatus.VOICE_CHECK_LISTENING_STEPPER)
  private onVoiceCheckListeningStepper(): void {
    console.log('[SetupUca] Locución completada. Activando paso 3 en Stepper...');
    this.pulse(StepperSignalType.UPDATE, {
      activeStep: 3,
      stepId: 'voice-check',
      state: 'active',
    });
  }

  @onDispositionEqual('status', SetupStatus.VOICE_CHECK_LISTENING)
  private onVoiceCheckListening(): void {
    console.log('[SetupUca] 🎙️ Prueba de voz: escuchando al usuario...');
    this.pulse(ActionSignalType.UPDATE, {
      elementId: ACTION_ELEMENT_ID,
      content: 'Escuchando tu voz...',
      icon: 'record_voice_over',
      iconPosition: 'start',
      disabled: true,
      qualities: {
        surface: 'muted' as const,
        textColor: 'dark' as const,
        shape: 'full' as const,
      },
      attributes: {
        disabled: 'true',
      },
    });
  }

  @onDispositionEqual('status', SetupStatus.VOICE_CHECK_VALIDATED)
  private onVoiceCheckValidated(): void {
    console.log('[SetupUca] ✅ Prueba de voz validada con éxito. Actualizando Stepper...');
    this.pulse(StepperSignalType.UPDATE, {
      activeStep: 3,
      stepId: 'voice-check',
      state: 'completed',
      allCompleted: true,
    });
  }

  @onDispositionEqual('status', SetupStatus.VOICE_CHECK_VALIDATED_PARAGRAPH)
  private onVoiceCheckValidatedParagraph(): void {
    console.log('[SetupUca] ✅ Prueba de voz: actualizando párrafo con confirmación de éxito...');
    this.pulse(ParagraphSignalType.UPDATE, {
      elementId: PARAGRAPH_ELEMENT_ID,
      content: this.body?.message || STEP3_VALIDATED_MESSAGE,
    });
  }

  @onDispositionEqual('status', SetupStatus.VOICE_CHECK_VALIDATED_ACTION)
  private onVoiceCheckValidatedAction(): void {
    console.log('[SetupUca] Frase validada. Configurando botón en carga mientras Nhiko confirma...');
    this.pulse(ActionSignalType.UPDATE, {
      elementId: ACTION_ELEMENT_ID,
      content: 'Cargando...',
      icon: 'sync',
      iconPosition: 'start',
      disabled: true,
      qualities: {
        surface: 'muted' as const,
        textColor: 'dark' as const,
        shape: 'full' as const,
      },
      attributes: {
        disabled: 'true',
      },
    });
  }

  @onDispositionChanged('message')
  private onMessageChanged(): void {
    const message = this.body?.message;
    if (message && this.body?.status === SetupStatus.VOICE_CHECK_LISTENING) {
      this.pulse(ParagraphSignalType.UPDATE, {
        elementId: PARAGRAPH_ELEMENT_ID,
        content: message,
      });
    }
  }

  @onDispositionEqual('status', SetupStatus.UNMOUNTING_SETUP)
  private onUnmountingSetup(): void {
    console.log('[SetupUca] Desmontando tarjeta de configuración...');
    this.pulse(CardSignalType.REMOVE, {
      elementId: CARD_ELEMENT_ID,
    });
  }

  private handleCardRemoved(): void {
    if (this.body?.status === SetupStatus.UNMOUNTING_SETUP) {
      console.log('[SetupUca] Tarjeta de configuración desmontada del DOM.');
      this.updateDisposition({
        status: SetupStatus.COMPLETED,
      });
    }
  }

  private handleCardCreated(): void {
      if(this.body?.status === SetupStatus.RENDERING_CARD) {
      this.updateDisposition({
        status: SetupStatus.RENDERING_LOGO,
      });
    }
  }

  private handleLogoCreated(): void {
    if (this.body?.status === SetupStatus.RENDERING_LOGO) {
      this.updateDisposition({
        status: SetupStatus.RENDERING_HEADING,
      });
    }
  }

  private handleHeadingCreated(): void {
    if (this.body?.status === SetupStatus.RENDERING_HEADING) {
      this.updateDisposition({
        status: SetupStatus.RENDERING_STEPPER,
      });
    }
  }

  private handleStepperRendered(): void {
    if (this.body?.status === SetupStatus.RENDERING_STEPPER) {
      this.updateDisposition({
        status: SetupStatus.RENDERING_PARAGRAPH,
      });
    }
  }

  private handleStepperUpdated(): void {
    const nextStatus = STEPPER_TRANSITIONS[this.body?.status ?? ''] ?? this.body?.status;
    this.updateDisposition({
      status: nextStatus,
    });
  }

  private handleHeadingUpdated(): void {
    const nextStatus = HEADING_TRANSITIONS[this.body?.status ?? ''] ?? this.body?.status;
    this.updateDisposition({
      status: nextStatus,
    });
  }

  private handleParagraphCreated(): void {
    if (this.body?.status === SetupStatus.RENDERING_PARAGRAPH) {
      this.updateDisposition({
        status: SetupStatus.RENDERING_ACTION,
      });
    }
  }

  private handleParagraphUpdated(): void {
    const nextStatus = PARAGRAPH_TRANSITIONS[this.body?.status ?? ''] ?? this.body?.status;
    this.updateDisposition({
      status: nextStatus,
    });
  }

  private handleDeviceSelectorRendered(): void {
    if (this.body?.status === SetupStatus.RENDERING_DEVICE_SELECTOR) {
      const nextStatus = this.body?.pendingReadyToRequestMic
        ? SetupStatus.READY_TO_REQUEST_MIC_STEPPER
        : this.body?.micGranted
          ? SetupStatus.MIC_GRANTED_ACTION
          : SetupStatus.MIC_ACTION;
      this.updateDisposition({
        isStep2UiMounted: true,
        pendingReadyToRequestMic: false,
        status: nextStatus,
      });
    }
  }

  private handleDeviceSelectorUpdated(): void {
    if (this.body?.status === SetupStatus.UPDATING_DEVICE_SELECTOR) {
      this.updateDisposition({
        status: SetupStatus.MIC_GRANTED_ACTION,
      });
    }
  }

  private handleDeviceSelectorRemoved(): void {
    console.log('[SetupUca] Selector de dispositivos removido. Transicionando a Step 3 (Explorar)...');
    this.updateDisposition({
      isStep2UiMounted: false,
      currentStepId: 'explore',
      steps: this.updateStepState('explore', { done: false, status: 'waiting' }),
      status: SetupStatus.EXPLORE_STEPPER,
    });
  }

  private handleDeviceSelected(signal: Signal): void {
    const payload = this.extractPayload<{ deviceId: string; label?: string }>(signal.value);
    const deviceId = payload?.deviceId;
    console.log('[SetupUca] 🎙️ Dispositivo seleccionado por el usuario en UI:', deviceId);
    this.updateDisposition({
      selectedDeviceId: deviceId,
      userSelectedDeviceId: deviceId,
    });
  }

  private handleActionCreated(): void {
    if (this.body?.status === SetupStatus.RENDERING_ACTION) {
      this.updateDisposition({
        status: SetupStatus.MOUNTED,
      });
    }
  }

  private handleActionUpdated(): void {
    const nextStatus = ACTION_TRANSITIONS[this.body?.status ?? ''] ?? this.body?.status;
    this.updateDisposition({
      status: nextStatus,
    });
  }

  private handleActionEvent(): void {
    const currentStatus = this.body?.status ?? '';
    console.log('[SetupUca] Interacción de botón detectada en estado:', currentStatus);

    switch (currentStatus) {
      case SetupStatus.READY_TO_DOWNLOAD:
        this.updateDisposition({
          status: SetupStatus.START_DOWNLOAD_ACTION,
          actionEventPending: 'start-download',
        });
        break;
      case SetupStatus.MODEL_READY_ACTION:
      case SetupStatus.READY_MODEL:
      case SetupStatus.MODEL_SPOKEN:
        this.updateDisposition({
          status: SetupStatus.MIC_STEPPER,
          actionEventPending: 'continue-step2',
        });
        break;
      case SetupStatus.READY_TO_REQUEST_MIC:
        this.updateDisposition({
          status: SetupStatus.REQUESTING_MIC_ACTION,
        });
        break;
      case SetupStatus.MIC_GRANTED_ACTION:
      case SetupStatus.READY_TO_CONTINUE_STEP3:
        this.updateDisposition({
          status: SetupStatus.REMOVING_DEVICE_SELECTOR,
          actionEventPending: 'continue-step3',
        });
        break;
      case SetupStatus.READY_TO_EXPLORE:
      case SetupStatus.READY_TO_START_EXPLORE:
        this.updateDisposition({
          status: SetupStatus.UNMOUNTING_SETUP,
          actionEventPending: 'explore',
        });
        break;
      default:
        break;
    }
  }

  @onDispositionEqual('actionEventPending', 'explore')
  private onExploreEvent(): void {
    this.pulse(SignalType.EVENT, { action: 'explore', elementId: ACTION_ELEMENT_ID });
  }

  @onDispositionEqual('actionEventPending', 'start-download')
  private onStartDownloadEvent(): void {
    console.log('[SetupUca] Despachando evento start-download hacia App...');
    this.pulse(SignalType.EVENT, { action: 'start-download' });
  }

  @onDispositionEqual('actionEventPending', 'continue-step2')
  private onContinueStep2Event(): void {
    console.log('[SetupUca] Despachando evento continue-step2 hacia App...');
    this.pulse(SignalType.EVENT, { action: 'continue-step2' });
  }

  @onDispositionEqual('actionEventPending', 'continue-step3')
  private onContinueStep3Event(): void {
    console.log('[SetupUca] Despachando evento continue-step3 hacia App...');
    this.pulse(SignalType.EVENT, { action: 'continue-step3' });
  }

  private handleMicGranted(signal: Signal): void {
    const payload = signal.value as { devices?: MediaDevice[] } | undefined;
    const devices = payload?.devices ?? [];
    console.log('[SetupUca] Permiso de micrófono concedido por App, devices:', devices);
    const defaultDevice = devices.find((d) => d.isDefault) ?? devices[0];
    this.updateDisposition({
      micGranted: true,
      devices,
      selectedDeviceId: this.body?.selectedDeviceId ?? defaultDevice?.deviceId,
      currentStepId: 'mic',
      steps: this.updateStepState('mic', { done: true, status: 'success' }),
      status: SetupStatus.MIC_GRANTED_STEPPER,
    });
  }

  private handleMicDenied(): void {
    console.log('[SetupUca] Permiso de micrófono denegado');
    this.updateDisposition({
      micGranted: false,
      currentStepId: 'mic',
      steps: this.updateStepState('mic', { done: false, status: 'error' }),
      status: SetupStatus.MIC_DENIED_PARAGRAPH,
    });
  }

  private resolveCompatibleParagraphPayload() {
    return {
      elementId: PARAGRAPH_ELEMENT_ID,
      content: STEP1_MESSAGE,
    };
  }

  private resolveCompatibleActionPayload() {
    return {
      elementId: ACTION_ELEMENT_ID,
      content: 'Iniciar configuración de Nhiko',
      icon: 'person',
      iconPosition: 'start',
      disabled: false,
      qualities: {
        surface: 'brand' as const,
        textColor: 'dark' as const,
        shape: 'full' as const,
      },
      attributes: {
        disabled: undefined,
      },
    };
  }

  private resolveDownloadingActionPayload() {
    return {
      elementId: ACTION_ELEMENT_ID,
      content: 'Configurando...',
      icon: 'person',
      iconPosition: 'start' as const,
      disabled: true,
      qualities: {
        surface: 'muted' as const,
        textColor: 'dark' as const,
        shape: 'full' as const,
      },
      attributes: {
        disabled: 'true',
      },
    };
  }

  private resolveDownloadParagraphPayload() {
    return {
      elementId: PARAGRAPH_ELEMENT_ID,
      content: STEP1_MESSAGE,
    };
  }

  private resolveReadyParagraphPayload() {
    return {
      elementId: PARAGRAPH_ELEMENT_ID,
      content: STEP1_READY_MESSAGE,
    };
  }

  private resolveSpeakingActionPayload() {
    return {
      elementId: ACTION_ELEMENT_ID,
      content: this.body?.actionLabel ?? DEFAULT_ACTION_LABEL,
      icon: 'arrow_forward',
      iconPosition: 'end' as const,
      disabled: true,
      qualities: {
        surface: 'muted' as const,
        textColor: 'dark' as const,
        shape: 'full' as const,
      },
      attributes: {
        disabled: 'true',
      },
    };
  }

  private resolveReadyActionPayload() {
    return {
      elementId: ACTION_ELEMENT_ID,
      content: this.body?.actionLabel ?? DEFAULT_ACTION_LABEL,
      icon: 'arrow_forward',
      iconPosition: 'end',
      disabled: false,
      qualities: {
        surface: 'brand' as const,
        textColor: 'dark' as const,
        shape: 'full' as const,
      },
      attributes: {
        disabled: undefined,
      },
      events: ['click'],
    };
  }
}

export default SetupUca;
