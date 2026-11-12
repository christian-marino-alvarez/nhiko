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
import { DocumentPip } from '@nhiko/capability-document-pip/pages';
import {
  SignalType as DocumentPipSignalType,
  DataType as DocumentPipDataType,
} from '@nhiko/capability-document-pip/constants';
import {
  openPayloadSchema as documentPipOpenPayloadSchema,
  updatePayloadSchema as documentPipUpdatePayloadSchema,
} from '@nhiko/capability-document-pip/schema';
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
      SignalType.PIP_CLOSED,
      DocumentPipSignalType.OPENED,
      DocumentPipSignalType.CLOSED,
      DocumentPipSignalType.ERROR,
      CardSignalType.CREATED,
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
        signal: SignalType.PIP_CLOSED,
        type: DataType.BODY,
        description: 'Ventana PiP cerrada, reactivar botón con Volver a explorar',
        handler: SetupUca.prototype.handlePipClosed,
      },
      {
        signal: DocumentPipSignalType.CLOSED,
        type: DocumentPipDataType.CLOSED_RESULT,
        description: 'Ventana Document PiP cerrada, reactivar botón con Volver a explorar',
        handler: SetupUca.prototype.handlePipClosed,
      },
      {
        signal: DocumentPipSignalType.OPENED,
        type: DocumentPipDataType.OPENED_RESULT,
        description: 'Ventana Document PiP abierta correctamente',
        handler: SetupUca.prototype.handleDocumentPipOpened,
      },
      {
        signal: DocumentPipSignalType.ERROR,
        type: DocumentPipDataType.ERROR_RESULT,
        description: 'Error al abrir ventana Document PiP, permitir reintentar',
        handler: SetupUca.prototype.handleDocumentPipError,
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
        signal: SignalType.PIP_CLOSED,
        type: DataType.BODY,
        description: 'Notificar a App que la ventana Document PiP se ha cerrado',
      },
      {
        signal: DocumentPipSignalType.OPEN,
        type: DocumentPipDataType.OPEN_PAYLOAD,
        schema: documentPipOpenPayloadSchema,
        description: 'Solicitar apertura de la ventana Document PiP',
      },
      {
        signal: DocumentPipSignalType.UPDATE,
        type: DocumentPipDataType.UPDATE_PAYLOAD,
        schema: documentPipUpdatePayloadSchema,
        description: 'Actualizar diálogo o transcripción en Document PiP',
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
      this.addToCatalog(DocumentPip, { source: `${this.id}:${DocumentPip.__ID__}` }),
    ];
  }

  private handleRender(signal: Signal): void {
    const payload = this.extractPayload<SetupRenderPayload>(signal.value) ?? {};
    const isReExplore = (payload.actionLabel ?? DEFAULT_ACTION_LABEL) === 'Volver a explorar';
    const isPipActive =
      typeof window !== 'undefined' &&
      Boolean((window as unknown as { documentPictureInPicture?: { window?: unknown } }).documentPictureInPicture?.window);
    const initialSteps = DEFAULT_SETUP_STEPS.map((s) => ({
      ...s,
      done: isReExplore ? true : s.done,
      status: isReExplore ? ('success' as const) : s.status,
    }));
    this.updateDisposition({
      parentTo: payload.parentTo ?? DEFAULT_PARENT_TO,
      title: payload.title ?? (isReExplore ? DEFAULT_EXPLORING_TITLE : DEFAULT_TITLE),
      message: payload.message ?? (isReExplore ? (isPipActive ? STEP3_EXPLORING_MESSAGE : STEP3_PIP_CLOSED_MESSAGE) : DEFAULT_MESSAGE),
      actionLabel: payload.actionLabel ?? DEFAULT_ACTION_LABEL,
      language: payload.language,
      currentStepId: isReExplore ? 'explore' : 'model',
      steps: initialSteps,
      isPipActive: isReExplore ? isPipActive : false,
      status: SetupStatus.RENDERING_CARD,
    });
  }

  private handleUpdate(signal: Signal): void {
    const payload = this.extractPayload<SetupUpdatePayload>(signal.value);
    console.log('[SetupUca] 📥 Actualización de estado recibida desde App:', payload);
    if (payload?.status) {
      this.updateDisposition({
        status: payload.status,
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
    const isReExplore = this.body?.actionLabel === 'Volver a explorar';
    const isPipActive = Boolean(this.body?.isPipActive);
    this.pulse(ActionSignalType.RENDER, {
      elementId: ACTION_ELEMENT_ID,
      parentTo: `#${CARD_ELEMENT_ID}`,
      content: isReExplore
        ? (isPipActive ? 'Ventana flotante activa' : 'Volver a explorar')
        : 'Comprobando compatibilidad...',
      icon: isReExplore ? 'picture_in_picture_alt' : undefined,
      iconPosition: isReExplore ? 'start' : undefined,
      disabled: isReExplore ? isPipActive : true,
      qualities: {
        surface: isReExplore ? (isPipActive ? 'muted' : 'brand') : 'muted',
        textColor: 'dark',
        shape: 'full',
      },
      attributes: {
        disabled: (isReExplore ? isPipActive : true) ? 'true' : undefined,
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
    console.log('[SetupUca] Actualizando párrafo con modelo preparado...');
    this.pulse(ParagraphSignalType.UPDATE, this.resolveReadyParagraphPayload());
  }

  @onDispositionEqual('status', SetupStatus.MODEL_READY_ACTION)
  private onModelReadyAction(): void {
    console.log('[SetupUca] Configurando botón Continuar (deshabilitado durante locución)...');
    this.pulse(ActionSignalType.UPDATE, {
      elementId: ACTION_ELEMENT_ID,
      content: 'Continuar',
      icon: 'arrow_forward',
      iconPosition: 'end',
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

  @onDispositionEqual('status', SetupStatus.READY_MODEL)
  private onReadyModel(): void {
    console.log('[SetupUca] Habilitando botón Continuar...');
    this.pulse(ActionSignalType.UPDATE, this.resolveReadyActionPayload());
  }

  @onDispositionEqual('status', SetupStatus.MIC_STEPPER)
  private onMicStepper(): void {
    console.log('[SetupUca] Actualizando Stepper para paso 2 (micrófono)...');
    this.pulse(StepperSignalType.UPDATE, {
      activeStep: 2,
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
    console.log('[SetupUca] Configurando botón para solicitar permiso de micrófono (bloqueado durante locución)...');
    this.pulse(ActionSignalType.UPDATE, {
      elementId: ACTION_ELEMENT_ID,
      content: 'Permitir micrófono',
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

  @onDispositionEqual('status', SetupStatus.MIC_GRANTED_ACTION)
  private onMicGrantedAction(): void {
    console.log('[SetupUca] Configurando botón Comenzar a explorar (bloqueado durante locución)...');
    this.pulse(ActionSignalType.UPDATE, {
      elementId: ACTION_ELEMENT_ID,
      content: 'Comenzar a explorar',
      icon: 'picture_in_picture_alt',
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

  @onDispositionEqual('status', SetupStatus.READY_TO_EXPLORE)
  private onReadyToExplore(): void {
    console.log('[SetupUca] Locución completada. Evaluando estado del botón...');
    const exploreStep = this.body?.steps?.find((s) => s.id === 'explore');
    const isError = exploreStep?.status === 'error';
    const isReExplore = exploreStep?.done && exploreStep?.status === 'success';
    const isPipActive =
      Boolean(this.body?.isPipActive) ||
      (typeof window !== 'undefined' &&
        Boolean(
          (window as unknown as { documentPictureInPicture?: { window?: unknown } })
            .documentPictureInPicture?.window
        ));

    let content = 'Comenzar a explorar';
    let icon = 'picture_in_picture_alt';
    let disabled = false;
    let surface: 'brand' | 'muted' = 'brand';

    if (isPipActive) {
      content = 'Ventana flotante activa';
      disabled = true;
      surface = 'muted';
    } else if (isError) {
      content = 'Reintentar apertura';
      icon = 'refresh';
    } else if (isReExplore) {
      content = 'Volver a explorar';
    }

    this.pulse(ActionSignalType.UPDATE, {
      elementId: ACTION_ELEMENT_ID,
      content,
      icon,
      iconPosition: 'start',
      disabled,
      qualities: {
        surface,
        textColor: 'dark' as const,
        shape: 'full' as const,
      },
      attributes: {
        disabled: disabled ? 'true' : undefined,
      },
    });
  }

  @onDispositionEqual('status', SetupStatus.EXPLORE_STEPPER)
  private onExploreStepper(): void {
    console.log('[SetupUca] Actualizando Stepper para paso 3 (explorar)...');
    this.pulse(StepperSignalType.UPDATE, {
      activeStep: 3,
    });
  }

  @onDispositionEqual('status', SetupStatus.EXPLORE_HEADING)
  private onExploreHeading(): void {
    console.log('[SetupUca] Actualizando encabezado para exploración...');
    this.pulse(HeadingSignalType.UPDATE, {
      elementId: HEADING_ELEMENT_ID,
      content: DEFAULT_EXPLORING_TITLE,
    });
  }

  @onDispositionEqual('status', SetupStatus.EXPLORING_STEPPER)
  private onExploringStepper(): void {
    console.log('[SetupUca] Actualizando Stepper con todos los pasos completados...');
    this.pulse(StepperSignalType.UPDATE, {
      allCompleted: true,
    });
  }

  @onDispositionEqual('status', SetupStatus.EXPLORING_HEADING)
  private onExploringHeading(): void {
    console.log('[SetupUca] Actualizando encabezado a Modo Exploración...');
    this.pulse(HeadingSignalType.UPDATE, {
      elementId: HEADING_ELEMENT_ID,
      content: DEFAULT_EXPLORING_TITLE,
    });
  }

  @onDispositionEqual('status', SetupStatus.EXPLORING_PARAGRAPH)
  private onExploringParagraph(): void {
    console.log('[SetupUca] Actualizando párrafo con ventana flotante activa...');
    this.pulse(ParagraphSignalType.UPDATE, {
      elementId: PARAGRAPH_ELEMENT_ID,
      content: STEP3_EXPLORING_MESSAGE,
    });
  }

  @onDispositionEqual('status', SetupStatus.EXPLORING_ACTION)
  private onExploringAction(): void {
    console.log('[SetupUca] Deshabilitando botón mientras la ventana flotante está activa...');
    this.pulse(ActionSignalType.UPDATE, {
      elementId: ACTION_ELEMENT_ID,
      content: 'Ventana flotante activa',
      icon: 'picture_in_picture_alt',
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

  @onDispositionEqual('status', SetupStatus.PIP_CLOSED_PARAGRAPH)
  private onPipClosedParagraph(): void {
    console.log('[SetupUca] Actualizando párrafo tras cierre de PiP...');
    this.pulse(ParagraphSignalType.UPDATE, {
      elementId: PARAGRAPH_ELEMENT_ID,
      content: STEP3_PIP_CLOSED_MESSAGE,
    });
  }

  @onDispositionEqual('status', SetupStatus.PIP_CLOSED_ACTION)
  private onPipClosedAction(): void {
    console.log('[SetupUca] Habilitando botón para Volver a explorar...');
    this.pulse(ActionSignalType.UPDATE, {
      elementId: ACTION_ELEMENT_ID,
      content: 'Volver a explorar',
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

  @onDispositionEqual('status', SetupStatus.RE_EXPLORE_ACTION)
  private onReExploreAction(): void {
    console.log('[SetupUca] Reactivando botón para volver a explorar...');
    this.pulse(ActionSignalType.UPDATE, {
      elementId: ACTION_ELEMENT_ID,
      content: 'Volver a explorar',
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

  @onDispositionEqual('status', SetupStatus.PIP_ERROR_PARAGRAPH)
  private onPipErrorParagraph(): void {
    console.log('[SetupUca] Error al abrir PiP: actualizando párrafo...');
    this.pulse(ParagraphSignalType.UPDATE, {
      elementId: PARAGRAPH_ELEMENT_ID,
      content: 'No se pudo abrir la ventana flotante de búsqueda. Puedes pulsar en Reintentar para volver a probar.',
    });
  }

  @onDispositionEqual('status', SetupStatus.PIP_ERROR_ACTION)
  private onPipErrorAction(): void {
    console.log('[SetupUca] Configurando botón para reintentar apertura de PiP...');
    this.pulse(ActionSignalType.UPDATE, {
      elementId: ACTION_ELEMENT_ID,
      content: 'Reintentar apertura',
      icon: 'refresh',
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

  @onDispositionEqual('status', SetupStatus.OPENING_PIP)
  private onOpeningPip(): void {
    console.log('[SetupUca] Abriendo ventana flotante Document PiP...');
    this.pulse(DocumentPipSignalType.OPEN, {
      width: 380,
      height: 480,
    });
  }

  private handleDocumentPipOpened(): void {
    console.log('[SetupUca] Ventana Document PiP abierta correctamente');
    this.updateDisposition({
      isPipActive: true,
      steps: this.updateStepState('explore', { done: true, status: 'success' }),
      status: SetupStatus.EXPLORING_STEPPER,
      pipOpenedPending: true,
    });
  }

  @onDispositionEqual('pipOpenedPending', true)
  private onPipOpenedEvent(): void {
    console.log('[SetupUca] Setup completado: emitiendo setup.event hacia App');
    this.pulse(SignalType.EVENT, {
      action: 'explore',
      elementId: ACTION_ELEMENT_ID,
    });
  }

  private handlePipClosed(): void {
    console.log('[SetupUca] Ventana Document PiP cerrada');
    this.updateDisposition({
      isPipActive: false,
      status: SetupStatus.PIP_CLOSED_PARAGRAPH,
      pipClosed: true,
    });
  }

  @onDispositionEqual('pipClosed', true)
  private onPipClosedSync(): void {
    console.log('[SetupUca] Notificando PIP_CLOSED hacia App...');
    this.pulse(SignalType.PIP_CLOSED, {});
  }

  private handleCardCreated(): void {
    if (this.body?.status === SetupStatus.RENDERING_CARD) {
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
      this.updateDisposition({
        status: SetupStatus.MIC_GRANTED_ACTION,
      });
    }
  }

  private handleDeviceSelectorUpdated(): void {
    // Selector de dispositivos actualizado
  }

  private handleDeviceSelectorRemoved(): void {
    this.updateDisposition({
      currentStepId: 'explore',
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
      const isReExplore = this.body?.actionLabel === 'Volver a explorar';
      const isPipActive = Boolean(this.body?.isPipActive);
      this.updateDisposition({
        status: isReExplore
          ? (isPipActive ? SetupStatus.EXPLORING_ACTIVE : SetupStatus.READY_TO_EXPLORE)
          : SetupStatus.MOUNTED,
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
      case SetupStatus.READY_MODEL:
        this.pulse(SignalType.EVENT, { action: 'continue-step2' });
        break;
      case SetupStatus.READY_TO_REQUEST_MIC:
        this.updateDisposition({
          status: SetupStatus.REQUESTING_MIC_ACTION,
        });
        break;
      case SetupStatus.READY_TO_EXPLORE: {
        const isPipOpen =
          Boolean(this.body?.isPipActive) ||
          (typeof window !== 'undefined' &&
            Boolean(
              (window as unknown as { documentPictureInPicture?: { window?: unknown } })
                .documentPictureInPicture?.window
            ));
        if (isPipOpen) {
          this.updateDisposition({
            isPipActive: true,
            status: SetupStatus.EXPLORING_ACTION,
          });
        } else if (this.body?.currentStepId === 'explore' || this.body?.steps?.every((s) => s.done)) {
          this.updateDisposition({
            status: SetupStatus.OPENING_PIP,
          });
        } else {
          this.updateDisposition({
            status: SetupStatus.REMOVING_DEVICE_SELECTOR,
          });
        }
        break;
      }
      case SetupStatus.PIP_CLOSED_ACTION:
      case SetupStatus.RE_EXPLORE_ACTION:
      case SetupStatus.PIP_ERROR_ACTION:
        this.updateDisposition({
          status: SetupStatus.OPENING_PIP,
        });
        break;
      default:
        break;
    }
  }

  @onDispositionEqual('actionEventPending', 'start-download')
  private onStartDownloadEvent(): void {
    console.log('[SetupUca] Despachando evento start-download hacia App...');
    this.pulse(SignalType.EVENT, { action: 'start-download' });
  }

  private handleDocumentPipError(signal: Signal): void {
    console.error('[SetupUca] ⚠️ Error al abrir Document PiP:', signal.value);
    this.updateDisposition({
      steps: this.updateStepState('explore', { done: false, status: 'error' }),
      status: SetupStatus.PIP_ERROR_PARAGRAPH,
    });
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
    };
  }
}

export default SetupUca;
