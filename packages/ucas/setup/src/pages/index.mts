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
  AssistantSpeakResult,
} from '@nhiko/uca-assistant/types';
import { PagesVoiceUca } from '@nhiko/uca-voice/pages';
import {
  SignalType as VoiceSignalType,
  VoiceDriver,
} from '@nhiko/uca-voice/constants';
import type { VoiceSetupCompletedPayload } from '@nhiko/uca-voice/types';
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
      VoiceSignalType.SETUP_COMPLETED,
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
        signal: VoiceSignalType.SETUP_COMPLETED,
        type: VoiceSignalType.SETUP_COMPLETED,
        description: 'Reaccionar a la confirmación de voz configurada con éxito antes de entrar en sesión',
        handler: SetupUca.prototype.handleVoiceSetupCompleted,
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
        signal: AssistantSignalType.THINK,
        type: AssistantDataType.THINK_PAYLOAD,
        description: 'Solicitar generación de presentación inicial al Asistente',
      },
      {
        signal: VoiceSignalType.SETUP,
        type: VoiceSignalType.SETUP,
        description: 'Configurar la UCA Voice antes de entrar en sesión',
      },
    ],
  };

  private voiceWarmupTimer: ReturnType<typeof setTimeout> | null = null;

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
      this.addToCatalog(PagesVoiceUca, { source: `${this.id}:${PagesVoiceUca.__ID__}` }),
    ];
  }

  private handleRender(signal: Signal): void {
    const payload = this.extractPayload<SetupRenderPayload>(signal.value) ?? {};
    const parentTo = payload.parentTo ?? DEFAULT_PARENT_TO;
    const title = payload.title ?? DEFAULT_TITLE;
    const message = payload.message ?? DEFAULT_MESSAGE;
    const actionLabel = payload.actionLabel ?? DEFAULT_ACTION_LABEL;

    this.updateDisposition({
      parentTo,
      title,
      message,
      actionLabel,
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
    console.log('[SetupUca] Configurando política e intención del asistente...');
    this.pulse(AssistantSignalType.CONFIGURE, this.resolveAssistantConfigurationPayload());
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
    console.log('[SetupUca] Solicitando permiso de micrófono al navegador...');
    this.requestMicrophonePermission();
  }

  @onDispositionEqual('status', 'mic-granted-paragraph')
  private onMicGrantedParagraph(): void {
    console.log('[SetupUca] Micrófono concedido, actualizando párrafo...');
    this.pulse(ParagraphSignalType.UPDATE, {
      elementId: PARAGRAPH_ELEMENT_ID,
      content: '¡Micrófono configurado correctamente! Todo está listo para comenzar a usar Nhiko.',
    });
  }

  @onDispositionEqual('status', 'configuring-voice')
  private onConfiguringVoice(): void {
    console.log('[SetupUca] 🎙️ Calentando Prompt API y Piper con presentación dinámica...');
    const language = this.resolveSystemLanguage();
    const presentationPrompts: Record<string, string> = {
      es: 'Preséntate en una única frase breve de máximo 15 palabras como Nhiko, asistente inmobiliario personal.',
      en: 'Introduce yourself in a single short sentence of at most 15 words as Nhiko, your personal real estate assistant.',
      de: 'Stelle dich in einem einzigen kurzen Satz mit maximal 15 Wörtern als Nhiko vor, dein persönlicher Immobilienassistent.',
      fr: 'Présente-toi en une seule phrase courte d’au plus 15 mots en tant que Nhiko, ton assistant immobilier personnel.',
      ja: 'Nhikoとして、15語以内の短い1文で自己紹介してください。',
    };
    const prompt = presentationPrompts[language] ?? presentationPrompts.es;

    // Temporizador de seguridad: si la locución no finaliza en 12 segundos, habilitar botón igualmente
    if (this.voiceWarmupTimer) {
      clearTimeout(this.voiceWarmupTimer);
    }
    this.voiceWarmupTimer = setTimeout(() => {
      if (this.body?.status === 'configuring-voice') {
        console.warn('[SetupUca] ⏱️ Timeout de calentamiento de voz alcanzado. Habilitando botón...');
        this.updateDisposition({ status: 'mic-granted-action' });
      }
    }, 12000);

    this.pulse(AssistantSignalType.THINK, { prompt });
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
    console.log('[SetupUca] Botón Comenzar a explorar pulsado por el usuario, emitiendo setup.event');
    this.pulse(SignalType.EVENT, {
      action: 'click',
      elementId: ACTION_ELEMENT_ID,
    });
  }

  private handlePipClosed(): void {
    this.updateDisposition({
      status: 're-explore-action',
    });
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
    const PARAGRAPH_TRANSITIONS: Record<string, string> = {
      'compatible-paragraph': 'compatible-action',
      'start-download-paragraph': 'configuring-assistant',
      'model-ready-paragraph': 'model-ready-action',
      'mic-paragraph': 'mic-action',
      'mic-granted-paragraph': 'configuring-voice',
      'mic-denied-paragraph': 'mic-denied-action',
    };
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

  private handleVoiceSetupCompleted(signal: Signal): void {
    const payload = this.extractPayload<VoiceSetupCompletedPayload>(signal.value);
    console.log(
      '[SetupUca] 🎙️ UCA Voice configurada con éxito antes de entrar a sesión:',
      payload?.selectedVoice?.name
    );
    const isReExplore = this.body?.actionLabel === 'Volver a explorar';
    this.updateDisposition({
      voiceConfigured: true,
      selectedVoice: payload?.selectedVoice,
      status: isReExplore ? 'ready-to-explore' : 'mic-granted-action',
    });
  }

  private handleActionUpdated(): void {
    const ACTION_TRANSITIONS: Record<string, string> = {
      'compatible-action': 'ready-to-download',
      'start-download-action': 'start-download-paragraph',
      'model-ready-action': 'ready-model',
      'mic-action': 'ready-to-request-mic',
      'requesting-mic-action': 'requesting-mic',
      'mic-granted-action': 'ready-to-explore',
      'mic-denied-action': 'ready-to-request-mic',
      're-explore-action': 'ready-to-explore',
    };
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
    const text = payload?.accumulated ?? payload?.chunk ?? '';
    const shouldActivateAction =
      Boolean(text) &&
      (this.body?.status === 'configuring-voice' ||
        this.body?.status === 'mic-granted-paragraph' ||
        this.body?.status === 'requesting-mic' ||
        this.body?.status === 'requesting-mic-action');

    this.updateDisposition({
      streamText: text,
      ...(shouldActivateAction ? { status: 'mic-granted-action' } : {}),
    });

    if (text) {
      if (typeof document !== 'undefined') {
        const paragraphEl = document.getElementById(PARAGRAPH_ELEMENT_ID);
        if (paragraphEl) {
          paragraphEl.textContent = `«${text}»`;
        }
        const headingEl = document.getElementById(HEADING_ELEMENT_ID);
        if (headingEl && headingEl.textContent !== '¡Todo listo!') {
          headingEl.textContent = '¡Todo listo!';
        }
        this.activateActionButtonDom('Comenzar a explorar');
      }
      if (shouldActivateAction) {
        console.log('[SetupUca] 🚀 Mensaje de presentación en pantalla: activando botón Comenzar a explorar...');
      }
    }
  }

  private handleAssistantSpoken(_signal: Signal): void {
    console.log('[SetupUca] 🔊 Presentación hablada finalizada por el Asistente.');
    if (this.voiceWarmupTimer) {
      clearTimeout(this.voiceWarmupTimer);
      this.voiceWarmupTimer = null;
    }
    this.updateDisposition({
      status: 'mic-granted-action',
    });
  }

  private handleActionEvent(_signal: Signal): void {
    if (this.voiceWarmupTimer) {
      clearTimeout(this.voiceWarmupTimer);
      this.voiceWarmupTimer = null;
    }
    const CLICK_TRANSITIONS: Record<string, string> = {
      'ready-to-download': 'start-download-action',
      'ready-model': 'mic-heading',
      'ready-to-request-mic': 'requesting-mic-action',
      'mic-granted-action': 'completed',
      'ready-to-explore': 'completed',
    };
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

  private requestMicrophonePermission(): void {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      console.warn('[SetupUca] navigator.mediaDevices.getUserMedia no está disponible');
      this.updateDisposition({
        micGranted: false,
        status: 'mic-denied-paragraph',
      });
      return;
    }

    navigator.mediaDevices
      .getUserMedia({ audio: true })
      .then((stream) => {
        console.log('[SetupUca] Permiso de micrófono concedido con éxito');
        stream.getTracks().forEach((track) => track.stop());
        this.updateDisposition({
          micGranted: true,
          status: 'mic-granted-paragraph',
        });
      })
      .catch((err) => {
        console.warn('[SetupUca] Permiso de micrófono no concedido o error:', err);
        this.updateDisposition({
          micGranted: false,
          status: 'mic-denied-paragraph',
        });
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

  private resolveSystemLanguage(): string {
    const rawLanguage = typeof navigator !== 'undefined' ? navigator.language : 'es';
    const primary = rawLanguage.split('-')[0].toLowerCase() || 'es';
    const supported = ['de', 'en', 'es', 'fr', 'ja'];
    return supported.includes(primary) ? primary : 'es';
  }

  private resolveAssistantConfigurationPayload() {
    const language = this.resolveSystemLanguage();

    const systemInstructions: Record<string, string> = {
      es: 'Eres Nhiko, el asistente conversacional por voz para búsqueda y comparación de viviendas. Tu respuesta será sintetizada y reproducida directamente por voz (TTS). Reglas obligatorias de locución: 1) Responde siempre de forma concisa, natural y en tono hablado exclusivamente en español. 2) NO uses emojis ni emoticonos. 3) NO uses formato Markdown (sin asteriscos *, negritas **, almohadillas #, viñetas ni comillas invertidas `). 4) NO uses paréntesis () ni corchetes o llaves ([] {}). NO incluyas URLs ni caracteres especiales conflictivos (@, #, _, ~, /, \\, |, <, >). 5) Usa solo texto plano con puntuación estándar (puntos, comas, signos de interrogación y exclamación) para que la entonación y dicción sean fluidas. 6) Responde en una única lengua sin traducciones, acotaciones ni notas bilingües entre paréntesis.',
      en: 'You are Nhiko, the conversational voice assistant for housing search and comparison. Your response will be spoken directly via text-to-speech (TTS). Mandatory speech rules: 1) Always respond concisely, naturally, and in spoken English. 2) Do NOT use emojis or emoticons. 3) Do NOT use Markdown formatting (no asterisks *, bold **, hashtags #, bullet points, or backticks `). 4) Do NOT use parentheses () or brackets or braces ([] {}). Do NOT include URLs or conflicting special characters (@, #, _, ~, /, \\, |, <, >). 5) Use only plain text with standard punctuation (periods, commas, question marks, exclamation marks) for natural flow and pronunciation. 6) Respond in a single language without translations, parenthetical glosses, or bilingual notes.',
      de: 'Du bist Nhiko, der Sprachassistent für Wohnungssuche. Deine Antwort wird direkt über Sprachsynthese (TTS) vorgelesen. Regeln: Antworte immer prägnant und gesprochen auf Deutsch. Keine Emojis, keine Markdown-Formatierung (*, **, #, `), keine URLs oder Sonderzeichen. Verwende normale Zeichensetzung für natürliche Betonung.',
      fr: 'Tu es Nhiko, l’assistant vocal pour la recherche de logement. Ta réponse sera directement énoncée par synthèse vocale (TTS). Règles : Réponds de manière concise et naturelle en français parlé. Aucun emoji, aucun formatage Markdown (*, **, #, `), aucune URL ni caractère spécial. Utilise une ponctuation standard pour une diction fluide.',
      ja: 'あなたは住宅検索の音声アシスタントNhikoです。回答は音声合成（TTS）で読み上げられます。絵文字、マークダウン（*、#、`など）、URL、特殊記号は含めず、自然な話し言葉の日本語のみで簡潔に回答してください。',
    };

    return {
      policy: 'local-only' as const,
      intent: 'fast' as const,
      language,
      systemInstruction: systemInstructions[language] ?? systemInstructions.es,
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
