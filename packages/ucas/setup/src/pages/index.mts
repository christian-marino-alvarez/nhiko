import {
  Uca,
  onDispositionEqual,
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
import { PagesAssistantUca } from '@nhiko/uca-assistant/pages';
import {
  SignalType as AssistantSignalType,
  DataType as AssistantDataType,
} from '@nhiko/uca-assistant/constants';
import type {
  AssistantSuitabilityResult,
  AssistantProgressResult,
  AssistantAvailableResult,
  AssistantStreamResult,
} from '@nhiko/uca-assistant/types';
import { DocumentPip } from '@nhiko/capability-document-pip/pages';
import {
  SignalType as DocumentPipSignalType,
  DataType as DocumentPipDataType,
} from '@nhiko/capability-document-pip/constants';
import {
  openPayloadSchema as documentPipOpenPayloadSchema,
  updatePayloadSchema as documentPipUpdatePayloadSchema,
} from '@nhiko/capability-document-pip/schema';
import {
  Communication,
  SignalType as CommunicationSignalType,
  DataType as CommunicationDataType,
} from '@nhiko/capability-communication/pages';
import type { ChangedPayload } from '@nhiko/capability-communication/types';
import type { TranscriptDelta } from '@nhiko/uca-hearing/types';
import type { MediaDevice } from '@nhiko/capability-media/types';
import {
  __ID__,
  CARD_ELEMENT_ID,
  LOGO_ELEMENT_ID,
  HEADING_ELEMENT_ID,
  PARAGRAPH_ELEMENT_ID,
  PROGRESS_CONTAINER_ELEMENT_ID,
  PROGRESS_BAR_ELEMENT_ID,
  PROGRESS_LABEL_ELEMENT_ID,
  ACTION_ELEMENT_ID,
  DEFAULT_PARENT_TO,
  DEFAULT_TITLE,
  DEFAULT_MESSAGE,
  DEFAULT_ACTION_LABEL,
  NHIKO_LOGO_DATA_URI,
  PARAGRAPH_TRANSITIONS,
  ACTION_TRANSITIONS,
  CLICK_TRANSITIONS,
} from '../constants.mts';
import {
  setupBodySchema,
  setupRenderPayloadSchema,
  setupEventPayloadSchema,
} from '../schema.mts';
import {
  DataType,
  SignalType,
  type SetupBody,
  type SetupRenderPayload,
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
      SignalType.PIP_CLOSED,
      DocumentPipSignalType.OPENED,
      DocumentPipSignalType.CLOSED,
      CommunicationSignalType.CHANGED,
      CardSignalType.CREATED,
      PictureSignalType.CREATED,
      HeadingSignalType.CREATED,
      HeadingSignalType.UPDATED,
      ParagraphSignalType.CREATED,
      ParagraphSignalType.UPDATED,
      ActionSignalType.CREATED,
      ActionSignalType.UPDATED,
      ActionSignalType.EVENT,
      AssistantSignalType.SUITABILITY,
      AssistantSignalType.PROGRESS,
      AssistantSignalType.AVAILABLE,
      AssistantSignalType.READY,
      AssistantSignalType.STREAM,
      AssistantSignalType.SPOKEN,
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
        signal: CommunicationSignalType.CHANGED,
        type: CommunicationDataType.CHANGED_PAYLOAD,
        description: 'Recibir cambios de Session Storage para actualizar Document PiP',
        handler: SetupUca.prototype.handleCommunicationChanged,
      },
      {
        signal: AssistantSignalType.SUITABILITY,
        type: AssistantDataType.SUITABILITY_RESULT,
        description: 'Reaccionar al informe de idoneidad y viabilidad de hardware emitido por el asistente',
        handler: SetupUca.prototype.handleAssistantSuitability,
      },
      {
        signal: AssistantSignalType.PROGRESS,
        type: AssistantDataType.PROGRESS_RESULT,
        description: 'Reaccionar al progreso de descarga o preparación del asistente',
        handler: SetupUca.prototype.handleAssistantProgress,
      },
      {
        signal: AssistantSignalType.AVAILABLE,
        type: AssistantDataType.AVAILABLE_RESULT,
        description: 'Reaccionar a la disponibilidad del asistente',
        handler: SetupUca.prototype.handleAssistantAvailable,
      },
      {
        signal: AssistantSignalType.READY,
        type: AssistantDataType.READY_RESULT,
        description: 'Reaccionar a la confirmación de modelo listo para uso',
        handler: SetupUca.prototype.handleAssistantReady,
      },
      {
        signal: AssistantSignalType.STREAM,
        type: AssistantDataType.STREAM_RESULT,
        description: 'Reaccionar al stream emitido por el asistente',
        handler: SetupUca.prototype.handleAssistantStream,
      },
      {
        signal: AssistantSignalType.SPOKEN,
        type: AssistantDataType.SPOKEN_RESULT,
        description: 'Reaccionar a la finalización de la locución del asistente',
        handler: SetupUca.prototype.handleAssistantSpoken,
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
        description: 'Encabezado creado en el DOM, continuar con párrafo',
        handler: SetupUca.prototype.handleHeadingCreated,
      },
      {
        signal: HeadingSignalType.UPDATED,
        type: DataType.BODY,
        description: 'Encabezado actualizado en el DOM, avanzar al siguiente paso atómico',
        handler: SetupUca.prototype.handleHeadingUpdated,
      },
      {
        signal: ParagraphSignalType.CREATED,
        type: DataType.BODY,
        description: 'Párrafo creado en el DOM, montar contenedor de progreso y continuar con botón de acción',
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
        description: 'Botón de acción creado en el DOM, iniciar comprobación de compatibilidad con asistente',
        handler: SetupUca.prototype.handleActionCreated,
      },
      {
        signal: ActionSignalType.UPDATED,
        type: DataType.BODY,
        description: 'Botón de acción actualizado en el DOM, avanzar al siguiente estado reactivo',
        handler: SetupUca.prototype.handleActionUpdated,
      },
      {
        signal: ActionSignalType.EVENT,
        type: DataType.EVENT_CONTEXT,
        description: 'Capturar interacción con el botón de acción y emitir setup.event',
        handler: SetupUca.prototype.handleActionEvent,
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
        description: 'Actualizar el botón de acción según la fase (carga de modelo / continuar / micrófono / explorar)',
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
        description: 'Notificar eventos de interacción en el panel de configuración',
      },
      {
        signal: SignalType.REQUEST_MIC,
        type: DataType.BODY,
        description: 'Solicitar a App que gestione la autorización del micrófono',
      },
      {
        signal: SignalType.SELECT_DEVICE,
        type: DataType.SELECT_DEVICE_PAYLOAD,
        description: 'Notificar selección de dispositivo de entrada de micrófono',
      },
      {
        signal: AssistantSignalType.CHECK_SUITABILITY,
        type: AssistantDataType.CHECK_SUITABILITY_PAYLOAD,
        description: 'Consultar al asistente por la viabilidad de hardware del navegador/PC',
      },
      {
        signal: AssistantSignalType.CONFIGURE,
        type: AssistantDataType.CONFIGURE_PAYLOAD,
        description: 'Configurar intención y política del asistente',
      },
      {
        signal: AssistantSignalType.DOWNLOAD,
        type: AssistantDataType.DOWNLOAD_PAYLOAD,
        description: 'Iniciar la descarga del modelo de IA',
      },
      {
        signal: AssistantSignalType.PREPARE,
        type: AssistantDataType.PREPARE_PAYLOAD,
        description: 'Iniciar preparación del asistente',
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
        signal: CommunicationSignalType.SET,
        type: CommunicationDataType.SET_PAYLOAD,
        description: 'Sincronizar eventos hacia Session Storage (assistant.listen, navigation.exploring)',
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
      this.addToCatalog(Paragraph, { source: `${this.id}:${Paragraph.__ID__}` }),
      this.addToCatalog(Action, { source: `${this.id}:${Action.__ID__}` }),
      this.addToCatalog(PagesAssistantUca, { source: `${this.id}:${PagesAssistantUca.__ID__}` }),
      this.addToCatalog(DocumentPip, { source: `${this.id}:${DocumentPip.__ID__}` }),
      this.addToCatalog(Communication, { source: `${this.id}:${Communication.__ID__}` }),
    ];
  }

  private handleRender(signal: Signal): void {
    const payload = this.extractPayload<SetupRenderPayload>(signal.value) ?? {};
    this.updateDisposition({
      parentTo: payload.parentTo ?? DEFAULT_PARENT_TO,
      title: payload.title ?? DEFAULT_TITLE,
      message: payload.message ?? DEFAULT_MESSAGE,
      actionLabel: payload.actionLabel ?? DEFAULT_ACTION_LABEL,
      language: payload.language ?? payload.assistantConfig?.language,
      assistantConfig: payload.assistantConfig,
      status: 'rendering-card',
    });
  }

  @onDispositionEqual('status', 'rendering-card')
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

  @onDispositionEqual('status', 'rendering-logo')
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

  @onDispositionEqual('status', 'rendering-heading')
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

  @onDispositionEqual('status', 'rendering-paragraph')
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

  @onDispositionEqual('status', 'rendering-action')
  private onRenderAction(): void {
    const isReExplore = this.body?.actionLabel === 'Volver a explorar';
    this.pulse(ActionSignalType.RENDER, {
      elementId: ACTION_ELEMENT_ID,
      parentTo: `#${CARD_ELEMENT_ID}`,
      content: isReExplore ? 'Volver a explorar' : 'Comprobando compatibilidad...',
      qualities: {
        surface: isReExplore ? 'brand' : 'muted',
        textColor: 'dark',
        shape: 'full',
      },
      attributes: {
        disabled: isReExplore ? undefined : 'true',
      },
      events: ['click'],
    });
  }

  @onDispositionEqual('status', 'checking-suitability')
  private onCheckingSuitability(): void {
    console.log('[SetupUca] Solicitando verificación de compatibilidad a Assistant...');
    this.pulse(AssistantSignalType.CHECK_SUITABILITY, {});
  }

  @onDispositionEqual('status', 'compatible-paragraph')
  private onCompatibleParagraph(): void {
    console.log('[SetupUca] Actualizando párrafo con compatibilidad confirmada...');
    this.pulse(ParagraphSignalType.UPDATE, this.resolveCompatibleParagraphPayload());
  }

  @onDispositionEqual('status', 'compatible-action')
  private onCompatibleAction(): void {
    console.log('[SetupUca] Actualizando botón a Comenzar carga de modelo...');
    this.activateActionButtonDom();
    this.pulse(ActionSignalType.UPDATE, this.resolveCompatibleActionPayload());
  }

  @onDispositionEqual('status', 'start-download-action')
  private onStartDownloadAction(): void {
    console.log('[SetupUca] Cambiando botón a estado de descarga...');
    this.disableActionButtonDom();
    this.pulse(ActionSignalType.UPDATE, this.resolveDownloadingActionPayload());
  }

  @onDispositionEqual('status', 'start-download-paragraph')
  private onStartDownloadParagraph(): void {
    console.log('[SetupUca] Actualizando párrafo con inicio de descarga de modelo...');
    this.syncInitialDownloadProgressBar();
    this.pulse(ParagraphSignalType.UPDATE, this.resolveDownloadParagraphPayload());
  }

  @onDispositionEqual('status', 'configuring-assistant')
  private onConfiguringAssistant(): void {
    console.log('[SetupUca] Transmitiendo configuración del asistente provista por App...');
    const config = this.body?.assistantConfig ?? {
      policy: 'local-only',
      intent: 'fast',
      language: this.body?.language ?? 'es',
    };
    this.pulse(AssistantSignalType.CONFIGURE, config);
  }

  @onDispositionEqual('status', 'downloading-model')
  private onDownloadingModel(): void {
    console.log('[SetupUca] Iniciando comando de descarga del modelo...');
    this.pulse(AssistantSignalType.DOWNLOAD, {});
  }

  @onDispositionEqual('status', 'model-ready-paragraph')
  private onModelReadyParagraph(): void {
    console.log('[SetupUca] Actualizando párrafo con modelo preparado...');
    this.completeProgressBar();
    this.pulse(ParagraphSignalType.UPDATE, this.resolveReadyParagraphPayload());
  }

  @onDispositionEqual('status', 'model-ready-action')
  private onModelReadyAction(): void {
    console.log('[SetupUca] Activando botón Continuar...');
    this.activateActionButtonDom(this.body?.actionLabel ?? DEFAULT_ACTION_LABEL);
    this.pulse(ActionSignalType.UPDATE, this.resolveReadyActionPayload());
  }

  @onDispositionEqual('status', 'mic-heading')
  private onMicHeading(): void {
    console.log('[SetupUca] Actualizando encabezado para paso de micrófono...');
    this.pulse(HeadingSignalType.UPDATE, {
      elementId: HEADING_ELEMENT_ID,
      content: 'Acceso al micrófono',
    });
  }

  @onDispositionEqual('status', 'mic-paragraph')
  private onMicParagraph(): void {
    console.log('[SetupUca] Actualizando párrafo para paso de micrófono...');
    this.unmountProgressBar();
    this.pulse(ParagraphSignalType.UPDATE, {
      elementId: PARAGRAPH_ELEMENT_ID,
      content: 'Nhiko necesita acceso al micrófono para interactuar por voz. Haz clic en el botón para conceder el permiso.',
    });
  }

  @onDispositionEqual('status', 'mic-action')
  private onMicAction(): void {
    console.log('[SetupUca] Configurando botón para solicitar permiso de micrófono...');
    this.activateActionButtonDom('Permitir micrófono');
    this.pulse(ActionSignalType.UPDATE, {
      elementId: ACTION_ELEMENT_ID,
      content: 'Permitir micrófono',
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

  @onDispositionEqual('status', 'requesting-mic-action')
  private onRequestingMicAction(): void {
    console.log('[SetupUca] Cambiando botón a estado de solicitud de permiso...');
    this.disableActionButtonDom('Solicitando permiso...');
    this.pulse(ActionSignalType.UPDATE, {
      elementId: ACTION_ELEMENT_ID,
      content: 'Solicitando permiso...',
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

  @onDispositionEqual('status', 'requesting-mic')
  private onRequestingMic(): void {
    console.log('[SetupUca] Solicitando a App que gestione la autorización de micrófono...');
    this.pulse(SignalType.REQUEST_MIC, {});
  }

  @onDispositionEqual('status', 'mic-granted-paragraph')
  private onMicGrantedParagraph(): void {
    console.log('[SetupUca] Micrófono concedido, actualizando párrafo...');
    const devices = this.body?.devices ?? [];
    const defaultDevice = devices.find((d) => d.isDefault) ?? devices[0];
    const deviceName = defaultDevice?.label ? ` (${defaultDevice.label})` : '';
    this.renderDeviceSelector(devices);
    this.pulse(ParagraphSignalType.UPDATE, {
      elementId: PARAGRAPH_ELEMENT_ID,
      content: `¡Micrófono configurado correctamente!${deviceName} Todo está listo para comenzar a usar Nhiko.`,
    });
  }

  @onDispositionEqual('status', 'mic-granted-action')
  private onMicGrantedAction(): void {
    console.log('[SetupUca] Activando botón Comenzar a explorar...');
    this.activateActionButtonDom('Comenzar a explorar');
    this.pulse(ActionSignalType.UPDATE, {
      elementId: ACTION_ELEMENT_ID,
      content: 'Comenzar a explorar',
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

  @onDispositionEqual('status', 'mic-denied-paragraph')
  private onMicDeniedParagraph(): void {
    console.log('[SetupUca] Permiso de micrófono denegado, actualizando párrafo...');
    this.pulse(ParagraphSignalType.UPDATE, {
      elementId: PARAGRAPH_ELEMENT_ID,
      content: 'No se concedió acceso al micrófono. Puedes reintentar para interactuar por voz.',
    });
  }

  @onDispositionEqual('status', 'mic-denied-action')
  private onMicDeniedAction(): void {
    console.log('[SetupUca] Configurando botón para reintentar permiso de micrófono...');
    this.activateActionButtonDom('Reintentar permiso');
    this.pulse(ActionSignalType.UPDATE, {
      elementId: ACTION_ELEMENT_ID,
      content: 'Reintentar permiso',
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

  @onDispositionEqual('status', 're-explore-action')
  private onReExploreAction(): void {
    console.log('[SetupUca] Reactivando botón para volver a explorar...');
    this.activateActionButtonDom('Volver a explorar');
    this.pulse(ActionSignalType.UPDATE, {
      elementId: ACTION_ELEMENT_ID,
      content: 'Volver a explorar',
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

  @onDispositionEqual('status', 'completed')
  private onCompleted(): void {
    console.log(
      '[SetupUca] Botón Comenzar a explorar pulsado por el usuario: abriendo PiP e iniciando escucha activa'
    );
    const presentationText = this.body?.streamText;

    this.pulse(DocumentPipSignalType.OPEN, {
      width: 380,
      height: 480,
      ...(presentationText ? { assistantGreeting: presentationText } : {}),
    });
    this.pulse(CommunicationSignalType.SET, {
      event: 'assistant.listen',
      value: {
        language: 'es-ES',
        continuous: true,
        deviceId: this.body?.selectedDeviceId,
      },
    });
    this.pulse(CommunicationSignalType.SET, {
      event: 'navigation.exploring',
      value: { exploring: true, timestamp: Date.now() },
    });

    this.pulse(SignalType.EVENT, {
      action: 'click',
      elementId: ACTION_ELEMENT_ID,
      presentationText,
    });
  }

  private handleDocumentPipOpened(): void {
    console.log('[SetupUca] Ventana Document PiP abierta correctamente');
  }

  private handlePipClosed(): void {
    console.log('[SetupUca] Ventana Document PiP cerrada, transitando a re-explore-action');
    this.updateDisposition({
      status: 're-explore-action',
    });
  }

  private handleCommunicationChanged(signal: Signal): void {
    const payload = signal.value as ChangedPayload | undefined;
    if (payload?.event === 'assistant.transcript') {
      const chunk = payload.value as TranscriptDelta;
      this.pulse(DocumentPipSignalType.UPDATE, {
        transcriptChunk: chunk,
        statusText: '🎙️ Escuchando...',
      });
    } else if (payload?.event === 'assistant.stream') {
      const streamVal = payload.value as
        | { chunk?: string; accumulated?: string; done?: boolean }
        | undefined;
      if (streamVal?.accumulated !== undefined) {
        this.pulse(DocumentPipSignalType.UPDATE, {
          assistantText: streamVal.accumulated,
          statusText: streamVal.done ? '🎙️ Escuchando...' : '💬 Respondiendo...',
        });
      }
    }
  }

  private handleCardCreated(): void {
    this.updateDisposition({
      status: 'rendering-logo',
    });
  }

  private handleLogoCreated(): void {
    this.updateDisposition({
      status: 'rendering-heading',
    });
  }

  private handleHeadingCreated(): void {
    this.updateDisposition({
      status: 'rendering-paragraph',
    });
  }

  private handleHeadingUpdated(): void {
    const HEADING_TRANSITIONS: Record<string, string> = {
      'mic-heading': 'mic-paragraph',
    };
    const nextStatus = HEADING_TRANSITIONS[this.body?.status ?? ''] ?? this.body?.status;
    this.updateDisposition({
      status: nextStatus,
    });
  }

  private handleParagraphCreated(): void {
    if (this.body?.actionLabel !== 'Volver a explorar') {
      this.mountProgressBar();
    }
    this.updateDisposition({
      status: 'rendering-action',
    });
  }

  private handleParagraphUpdated(): void {
    const nextStatus = PARAGRAPH_TRANSITIONS[this.body?.status ?? ''] ?? this.body?.status;
    this.updateDisposition({
      status: nextStatus,
    });
  }

  private handleActionCreated(): void {
    const isReExplore = this.body?.actionLabel === 'Volver a explorar';
    this.updateDisposition({
      status: isReExplore ? 'ready-to-explore' : 'checking-suitability',
    });
  }

  private handleActionUpdated(): void {
    const nextStatus = ACTION_TRANSITIONS[this.body?.status ?? ''] ?? this.body?.status;
    this.updateDisposition({
      status: nextStatus,
    });
  }

  private handleAssistantSuitability(signal: Signal): void {
    const payload = this.extractPayload<AssistantSuitabilityResult>(signal.value);
    console.log('[SetupUca] Idoneidad de hardware recibida de Assistant:', payload);
    this.syncSuitabilityProgressBar(payload);
    this.updateDisposition({
      suitability: payload,
      status: 'compatible-paragraph',
    });
  }

  private syncSuitabilityProgressBar(payload?: AssistantSuitabilityResult): void {
    if (payload?.promptApiStatus === 'readily') {
      this.completeProgressBar();
    }
  }

  private handleAssistantProgress(signal: Signal): void {
    const payload = this.extractPayload<AssistantProgressResult>(signal.value);
    const percentage = this.resolveEffectiveProgress(payload?.percentage);
    this.updateProgressBar(percentage);
    this.updateDisposition({
      modelProgress: percentage,
    });
  }

  private resolveEffectiveProgress(incomingPercentage?: number): number {
    if (this.body?.suitability?.promptApiStatus === 'readily') {
      return 100;
    }
    return incomingPercentage ?? 0;
  }

  private handleAssistantAvailable(signal: Signal): void {
    const payload = this.extractPayload<AssistantAvailableResult>(signal.value);
    const AVAILABLE_TRANSITIONS: Record<string, string> = {
      'configuring-assistant': 'downloading-model',
    };
    const nextStatus = AVAILABLE_TRANSITIONS[this.body?.status ?? ''] ?? this.body?.status;
    this.updateDisposition({
      modelAvailable: payload?.available,
      status: nextStatus,
    });
  }

  private handleAssistantReady(_signal: Signal): void {
    const READY_ELIGIBLE_STATUSES = ['configuring-assistant', 'downloading-model'];
    const shouldAdvance = READY_ELIGIBLE_STATUSES.includes(this.body?.status ?? '');
    this.updateDisposition({
      status: shouldAdvance ? 'model-ready-paragraph' : this.body?.status,
      modelReady: true,
    });
  }

  private handleAssistantStream(signal: Signal): void {
    const payload = this.extractPayload<AssistantStreamResult>(signal.value);
    const rawText = payload?.accumulated ?? payload?.chunk ?? '';
    const cleanText = rawText
      .replace(/^(?:¡?\s*(?:ajá|aja|ah|eh)\s*[!,.:]?\s*)+/gi, '')
      .replace(/[«»“”"']/g, '')
      .trim();

    this.updateDisposition({
      streamText: cleanText,
    });

    if (cleanText) {
      if (typeof document !== 'undefined') {
        const paragraphEl = document.getElementById(PARAGRAPH_ELEMENT_ID);
        if (paragraphEl) {
          paragraphEl.textContent = `"${cleanText}"`;
        }
        const headingEl = document.getElementById(HEADING_ELEMENT_ID);
        if (headingEl && headingEl.textContent !== '¡Todo listo!') {
          headingEl.textContent = '¡Todo listo!';
        }
      }
    }
  }

  private handleAssistantSpoken(_signal: Signal): void {
    console.log('[SetupUca] 🔊 Notificación de locución del asistente completada.');
  }

  private handleActionEvent(_signal: Signal): void {
    const nextStatus = CLICK_TRANSITIONS[this.body?.status ?? ''] ?? this.body?.status;
    this.updateDisposition({
      status: nextStatus,
    });
  }

  private mountProgressBar(): void {
    if (typeof document === 'undefined') return;
    const cardEl = document.getElementById(CARD_ELEMENT_ID);
    if (!cardEl || document.getElementById(PROGRESS_CONTAINER_ELEMENT_ID)) return;

    const container = document.createElement('div');
    container.id = PROGRESS_CONTAINER_ELEMENT_ID;
    container.style.width = '100%';
    container.style.display = 'flex';
    container.style.flexDirection = 'column';
    container.style.gap = '8px';
    container.style.margin = '16px 0';

    const progressBar = document.createElement('progress');
    progressBar.id = PROGRESS_BAR_ELEMENT_ID;
    progressBar.value = 0;
    progressBar.max = 100;
    progressBar.style.width = '100%';
    progressBar.style.height = '8px';
    progressBar.style.borderRadius = '4px';
    progressBar.style.accentColor = '#C89B5E';

    const progressLabel = document.createElement('div');
    progressLabel.id = PROGRESS_LABEL_ELEMENT_ID;
    progressLabel.style.fontSize = '12px';
    progressLabel.style.color = '#8E8E93';
    progressLabel.style.textAlign = 'right';
    progressLabel.textContent = '0%';

    container.appendChild(progressBar);
    container.appendChild(progressLabel);
    cardEl.appendChild(container);
  }

  private unmountProgressBar(): void {
    if (typeof document === 'undefined') return;
    const progressEl = document.getElementById(PROGRESS_CONTAINER_ELEMENT_ID);
    if (progressEl) {
      progressEl.remove();
    }
  }

  private updateProgressBar(percentage: number): void {
    if (typeof document === 'undefined') return;
    const progressBar = document.getElementById(PROGRESS_BAR_ELEMENT_ID) as HTMLProgressElement | null;
    const progressLabel = document.getElementById(PROGRESS_LABEL_ELEMENT_ID);
    const cleanPercentage = Math.min(100, Math.max(0, Math.round(percentage)));

    if (progressBar) {
      progressBar.value = cleanPercentage;
    }
    if (progressLabel) {
      progressLabel.textContent = `${cleanPercentage}%`;
    }
  }

  private completeProgressBar(): void {
    this.updateProgressBar(100);
  }

  private activateActionButtonDom(label?: string): void {
    if (typeof document === 'undefined') return;
    const actionEl = document.getElementById(ACTION_ELEMENT_ID);
    if (!actionEl) return;
    actionEl.removeAttribute('disabled');
    (actionEl as HTMLButtonElement).disabled = false;
    actionEl.style.cursor = 'pointer';
    if (label) {
      actionEl.textContent = label;
    }
  }

  private disableActionButtonDom(label?: string): void {
    if (typeof document === 'undefined') return;
    const actionEl = document.getElementById(ACTION_ELEMENT_ID);
    if (!actionEl) return;
    actionEl.setAttribute('disabled', 'true');
    (actionEl as HTMLButtonElement).disabled = true;
    actionEl.style.cursor = 'not-allowed';
    if (label) {
      actionEl.textContent = label;
    }
  }

  private handleMicGranted(signal: Signal): void {
    const payload = signal.value as { devices?: MediaDevice[] } | undefined;
    const devices = payload?.devices ?? [];
    console.log('[SetupUca] Permiso de micrófono concedido por App, devices:', devices);
    this.updateDisposition({
      micGranted: true,
      devices,
      status: 'mic-granted-paragraph',
    });
  }

  private renderDeviceSelector(devices: MediaDevice[]): void {
    if (typeof document === 'undefined') return;
    const cardEl = document.getElementById(CARD_ELEMENT_ID);
    const actionEl = document.getElementById(ACTION_ELEMENT_ID);
    if (!cardEl || !actionEl || devices.length === 0) return;

    let container = document.getElementById('setup-device-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'setup-device-container';
      container.style.width = '100%';
      container.style.marginTop = '8px';
      container.style.marginBottom = '12px';
      cardEl.insertBefore(container, actionEl);
    }

    container.innerHTML = '';
    const label = document.createElement('label');
    label.htmlFor = 'setup-device-select';
    label.textContent = 'Micrófono de entrada:';
    label.style.display = 'block';
    label.style.fontSize = '12px';
    label.style.fontWeight = '600';
    label.style.color = 'rgba(20, 33, 61, 0.7)';
    label.style.marginBottom = '4px';
    container.appendChild(label);

    const select = document.createElement('select');
    select.id = 'setup-device-select';
    select.style.width = '100%';
    select.style.padding = '8px 12px';
    select.style.borderRadius = '10px';
    select.style.border = '1px solid rgba(20, 33, 61, 0.2)';
    select.style.background = '#FAF8F5';
    select.style.color = '#14213D';
    select.style.fontSize = '13px';
    select.style.fontFamily = 'inherit';
    select.style.outline = 'none';
    select.style.cursor = 'pointer';

    devices.forEach((d, idx) => {
      const option = document.createElement('option');
      option.value = d.deviceId;
      option.textContent = d.label || `Micrófono ${idx + 1}`;
      if (d.isDefault || (!this.body?.selectedDeviceId && idx === 0)) {
        option.selected = true;
      }
      select.appendChild(option);
    });

    select.addEventListener('change', () => {
      this.handleDeviceSelected(select.value);
    });

    container.appendChild(select);
  }

  private handleDeviceSelected(deviceId: string): void {
    console.log('[SetupUca] Dispositivo seleccionado por el usuario:', deviceId);
    this.updateDisposition({ selectedDeviceId: deviceId });
    this.pulse(SignalType.SELECT_DEVICE, { deviceId });
  }

  private handleMicDenied(): void {
    console.log('[SetupUca] Permiso de micrófono denegado');
    this.updateDisposition({
      micGranted: false,
      status: 'mic-denied-paragraph',
    });
  }

  private resolveCompatibleParagraphPayload() {
    return {
      elementId: PARAGRAPH_ELEMENT_ID,
      content: 'Tu equipo es compatible con la IA local de Nhiko.',
    };
  }

  private resolveCompatibleActionPayload() {
    return {
      elementId: ACTION_ELEMENT_ID,
      content: 'Comenzar carga de modelo',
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
    const isReadily = this.body?.suitability?.promptApiStatus === 'readily';
    return {
      elementId: ACTION_ELEMENT_ID,
      content: isReadily ? 'Configurando modelo...' : 'Descargando modelo...',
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

  private syncInitialDownloadProgressBar(): void {
    const isReadily = this.body?.suitability?.promptApiStatus === 'readily';
    if (isReadily) {
      this.completeProgressBar();
    }
  }

  private resolveDownloadParagraphPayload() {
    const isReadily = this.body?.suitability?.promptApiStatus === 'readily';
    return {
      elementId: PARAGRAPH_ELEMENT_ID,
      content: isReadily
        ? 'Configurando modelo para su uso óptimo...'
        : 'Descargando e inicializando modelo de IA local...',
    };
  }

  private resolveReadyParagraphPayload() {
    return {
      elementId: PARAGRAPH_ELEMENT_ID,
      content: '¡Modelo preparado para su uso óptimo! Nhiko está listo para ayudarte.',
    };
  }

  private resolveReadyActionPayload() {
    return {
      elementId: ACTION_ELEMENT_ID,
      content: this.body?.actionLabel ?? DEFAULT_ACTION_LABEL,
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
