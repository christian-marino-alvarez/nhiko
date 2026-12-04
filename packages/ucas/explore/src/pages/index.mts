import {
  Uca,
  onDispositionChanged,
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
import { DocumentPip } from '@nhiko/capability-document-pip/pages';
import {
  SignalType as DocumentPipSignalType,
  DataType as DocumentPipDataType,
} from '@nhiko/capability-document-pip/constants';
import {
  eventResultSchema as documentPipEventResultSchema,
  openPayloadSchema as documentPipOpenPayloadSchema,
  updatePayloadSchema as documentPipUpdatePayloadSchema,
} from '@nhiko/capability-document-pip/schema';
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
  ACTION_LABEL_EXPLORE,
  ACTION_LABEL_ACTIVE,
  ACTION_LABEL_WAITING,
  ExploreStatus,
  NHIKO_LOGO_DATA_URI,
} from '../constants.mts';
import {
  exploreBodySchema,
  exploreRenderPayloadSchema,
  exploreUpdatePayloadSchema,
  type ExploreBody,
  type ExploreRenderPayload,
  type ExploreUpdatePayload,
} from '../schema.mts';
import { DataType, SignalType } from '../types.mts';

export class ExploreUca extends Uca<ExploreBody> {
  static readonly __ID__ = __ID__;
  static readonly AIM =
    'Gestionar la vista de exploración y la ventana flotante Document Picture-in-Picture';

  static override disposition = {
    aim: {
      description: ExploreUca.AIM,
      body: {},
    },
    reactTo: [
      SignalType.RENDER,
      SignalType.UPDATE,
      CardSignalType.CREATED,
      PictureSignalType.CREATED,
      HeadingSignalType.CREATED,
      ParagraphSignalType.CREATED,
      ActionSignalType.CREATED,
      ActionSignalType.UPDATED,
      ActionSignalType.EVENT,
      DocumentPipSignalType.OPENED,
      DocumentPipSignalType.CLOSED,
      DocumentPipSignalType.EVENT,
      DocumentPipSignalType.ERROR,
    ],
    inputs: [
      {
        signal: SignalType.RENDER,
        type: DataType.RENDER_PAYLOAD,
        schema: exploreRenderPayloadSchema,
        description: 'Renderizar la página de exploración',
        handler: ExploreUca.prototype.handleRender,
      },
      {
        signal: SignalType.UPDATE,
        type: DataType.UPDATE_PAYLOAD,
        schema: exploreUpdatePayloadSchema,
        description: 'Actualizar estado de la página de exploración',
        handler: ExploreUca.prototype.handleUpdate,
      },
      {
        signal: CardSignalType.CREATED,
        type: DataType.BODY,
        description: 'Tarjeta creada en el DOM, renderizar logo dentro de ella',
        handler: ExploreUca.prototype.handleCardCreated,
      },
      {
        signal: PictureSignalType.CREATED,
        type: DataType.BODY,
        description: 'Logo creado en el DOM, continuar con encabezado',
        handler: ExploreUca.prototype.handleLogoCreated,
      },
      {
        signal: HeadingSignalType.CREATED,
        type: DataType.BODY,
        description: 'Encabezado creado en el DOM, continuar con párrafo',
        handler: ExploreUca.prototype.handleHeadingCreated,
      },
      {
        signal: ParagraphSignalType.CREATED,
        type: DataType.BODY,
        description: 'Párrafo creado en el DOM, continuar con botón de acción',
        handler: ExploreUca.prototype.handleParagraphCreated,
      },
      {
        signal: ActionSignalType.CREATED,
        type: DataType.BODY,
        description: 'Botón de acción creado en el DOM',
        handler: ExploreUca.prototype.handleActionCreated,
      },
      {
        signal: ActionSignalType.UPDATED,
        type: DataType.BODY,
        description: 'Botón de acción actualizado en el DOM',
        handler: ExploreUca.prototype.handleActionUpdated,
      },
      {
        signal: ActionSignalType.EVENT,
        type: DataType.BODY,
        description: 'Capturar interacción con el botón de acción',
        handler: ExploreUca.prototype.handleActionEvent,
      },
      {
        signal: DocumentPipSignalType.OPENED,
        type: DataType.BODY,
        description: 'Ventana Document PiP abierta correctamente',
        handler: ExploreUca.prototype.handleDocumentPipOpened,
      },
      {
        signal: DocumentPipSignalType.CLOSED,
        type: DataType.BODY,
        description: 'Ventana Document PiP cerrada',
        handler: ExploreUca.prototype.handleDocumentPipClosed,
      },
      {
        signal: DocumentPipSignalType.EVENT,
        type: DocumentPipDataType.EVENT_RESULT,
        schema: documentPipEventResultSchema,
        description: 'Evento de interacción desde Document PiP',
        handler: ExploreUca.prototype.handleDocumentPipEvent,
      },
      {
        signal: DocumentPipSignalType.ERROR,
        type: DataType.BODY,
        description: 'Error al abrir ventana Document PiP',
        handler: ExploreUca.prototype.handleDocumentPipError,
      },
    ],
    outputs: [
      {
        signal: CardSignalType.RENDER,
        type: DataType.BODY,
        description: 'Renderizar tarjeta principal de exploración',
      },
      {
        signal: PictureSignalType.RENDER,
        type: DataType.BODY,
        description: 'Renderizar logo de Nhiko',
      },
      {
        signal: HeadingSignalType.RENDER,
        type: DataType.BODY,
        description: 'Renderizar encabezado de exploración',
      },
      {
        signal: ParagraphSignalType.RENDER,
        type: DataType.BODY,
        description: 'Renderizar párrafo de exploración',
      },
      {
        signal: ActionSignalType.RENDER,
        type: DataType.BODY,
        description: 'Renderizar botón de acción de exploración',
      },
      {
        signal: ActionSignalType.UPDATE,
        type: DataType.BODY,
        description: 'Actualizar botón de acción de exploración',
      },
      {
        signal: DocumentPipSignalType.OPEN,
        type: DocumentPipDataType.OPEN_PAYLOAD,
        schema: documentPipOpenPayloadSchema,
        description: 'Abrir ventana Document PiP',
      },
      {
        signal: DocumentPipSignalType.UPDATE,
        type: DocumentPipDataType.UPDATE_PAYLOAD,
        schema: documentPipUpdatePayloadSchema,
        description: 'Actualizar ventana Document PiP',
      },
      {
        signal: SignalType.RENDERED,
        type: DataType.BODY,
        schema: exploreBodySchema,
        description: 'Notificar que la página de exploración se ha renderizado',
      },
      {
        signal: SignalType.PIP_OPENED,
        type: DataType.BODY,
        description: 'Notificar apertura de Document PiP hacia App',
      },
      {
        signal: SignalType.PIP_CLOSED,
        type: DataType.BODY,
        description: 'Notificar cierre de Document PiP hacia App',
      },
      {
        signal: SignalType.EVENT,
        type: DataType.EVENT,
        description: 'Notificar eventos de interacción en exploración',
      },
    ],
  };

  constructor(id: string = ExploreUca.__ID__) {
    super(id);
  }

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(Card, { source: `${this.id}:${Card.__ID__}` }),
      this.addToCatalog(Picture, { source: `${this.id}:${Picture.__ID__}` }),
      this.addToCatalog(Heading, { source: `${this.id}:${Heading.__ID__}` }),
      this.addToCatalog(Paragraph, { source: `${this.id}:${Paragraph.__ID__}` }),
      this.addToCatalog(Action, { source: `${this.id}:${Action.__ID__}` }),
      this.addToCatalog(DocumentPip, { source: `${this.id}:${DocumentPip.__ID__}` }),
    ];
  }

  private handleRender(signal: Signal): void {
    const payload = this.extractPayload<ExploreRenderPayload>(signal.value) ?? {};
    console.log('[ExploreUca] Solicitud de renderizado recibida:', payload);
    const isModelActive = payload.isModelActive !== false;
    const isPipActive = Boolean(this.body?.isPipActive);
    const openPipImmediate = Boolean(payload.openPipImmediate);
    const language = payload.language ?? this.body?.language ?? 'es';
    const requirements =
      payload.requirements !== undefined
        ? payload.requirements
        : (this.body?.requirements ?? null);

    this.updateDisposition({
      parentTo: payload.parentTo ?? DEFAULT_PARENT_TO,
      title: payload.title ?? DEFAULT_TITLE,
      message: DEFAULT_MESSAGE,
      language,
      requirements,
      isModelActive,
      isPipActive: isPipActive || openPipImmediate,
      openPipImmediate,
      isMounted: false,
      pendingPipOpenedNotification: false,
      status: ExploreStatus.RENDERING_CARD,
    });
  }

  private handleUpdate(signal: Signal): void {
    const payload = this.extractPayload<ExploreUpdatePayload>(signal.value) ?? {};
    console.log('[ExploreUca] Actualización recibida:', payload);
    const incomingRequirements = (payload as { requirements?: Record<string, unknown> }).requirements;

    const hasPipUpdate =
      payload.assistantText !== undefined ||
      payload.statusText !== undefined ||
      payload.transcriptChunk !== undefined ||
      payload.language !== undefined ||
      payload.isMuted !== undefined ||
      incomingRequirements !== undefined;

    if (hasPipUpdate && this.body?.isPipActive) {
      this.updateDisposition({
        ...(payload.language ? { language: payload.language } : {}),
        ...(incomingRequirements !== undefined ? { requirements: incomingRequirements } : {}),
        pendingPipUpdate: {
          ...(payload.assistantText !== undefined ? { assistantText: payload.assistantText } : {}),
          ...(payload.statusText !== undefined ? { statusText: payload.statusText } : {}),
          ...(payload.transcriptChunk !== undefined ? { transcriptChunk: payload.transcriptChunk as any } : {}),
          ...(payload.language !== undefined ? { language: payload.language } : {}),
          ...(payload.isMuted !== undefined ? { isMuted: payload.isMuted } : {}),
          ...(incomingRequirements !== undefined ? { requirements: incomingRequirements } : {}),
        },
        pipUpdateEventId: ((this.body as any)?.pipUpdateEventId ?? 0) + 1,
      } as any);
    } else {
      const shouldEnableModelAction = Boolean(
        payload.isModelActive === true &&
          !this.body?.isModelActive &&
          this.body?.isMounted &&
          !this.body?.isPipActive,
      );
      this.updateDisposition({
        ...(payload.language ? { language: payload.language } : {}),
        ...(incomingRequirements !== undefined ? { requirements: incomingRequirements } : {}),
        ...(payload.isModelActive !== undefined ? { isModelActive: payload.isModelActive } : {}),
        ...(payload.message ? { message: payload.message } : {}),
        ...(payload.status ? { status: payload.status } : {}),
        ...(shouldEnableModelAction
          ? { modelActiveActionId: (this.body?.modelActiveActionId ?? 0) + 1 }
          : {}),
      });
    }
  }

  private handleCardCreated(): void {
    if (!this.body?.isMounted) {
      this.updateDisposition({ status: ExploreStatus.RENDERING_LOGO });
    }
  }

  private handleLogoCreated(): void {
    if (!this.body?.isMounted) {
      this.updateDisposition({ status: ExploreStatus.RENDERING_HEADING });
    }
  }

  private handleHeadingCreated(): void {
    if (!this.body?.isMounted) {
      this.updateDisposition({ status: ExploreStatus.RENDERING_PARAGRAPH });
    }
  }

  private handleParagraphCreated(): void {
    if (!this.body?.isMounted) {
      this.updateDisposition({ status: ExploreStatus.RENDERING_ACTION });
    }
  }

  private handleActionCreated(): void {
    console.log('[ExploreUca] Botón de acción creado en DOM. Montaje finalizado.');
    this.updateDisposition({
      isMounted: true,
      status: ExploreStatus.MOUNTED,
    });
  }

  private handleDocumentPipOpened(): void {
    console.log('[ExploreUca] ✅ Ventana Document PiP abierta correctamente');
    const isMounted = Boolean(this.body?.isMounted);
    this.updateDisposition({
      isPipActive: true,
      pendingPipOpenedNotification: !isMounted,
      ...(isMounted ? { status: ExploreStatus.PIP_OPENED_ACTION } : {}),
    });
  }

  private handleDocumentPipClosed(): void {
    console.log('[ExploreUca] 🪟 Ventana Document PiP cerrada');
    const isMounted = Boolean(this.body?.isMounted);
    this.updateDisposition({
      isPipActive: false,
      pendingPipOpenedNotification: false,
      ...(isMounted ? { status: ExploreStatus.PIP_CLOSED_ACTION } : {}),
    });
  }

  private handleDocumentPipError(signal: Signal): void {
    console.error('[ExploreUca] ⚠️ Error al abrir Document PiP:', signal.value);
    const isMounted = Boolean(this.body?.isMounted);
    this.updateDisposition({
      isPipActive: false,
      pendingPipOpenedNotification: false,
      ...(isMounted ? { status: ExploreStatus.PIP_ERROR_ACTION } : {}),
    });
  }

  private handleDocumentPipEvent(signal: Signal): void {
    const payload = signal?.value as Record<string, unknown> | undefined;
    if (payload) {
      this.updateDisposition({
        lastPipEvent: payload,
        pipEventId: (this.body?.pipEventId ?? 0) + 1,
      });
    }
  }

  private handleActionUpdated(): void {
    switch (this.body?.status) {
      case ExploreStatus.PIP_OPENED_ACTION:
        this.updateDisposition({
          status: ExploreStatus.MOUNTED,
          pipOpenedEventId: ((this.body as any)?.pipOpenedEventId ?? 0) + 1,
        } as any);
        break;
      case ExploreStatus.PIP_CLOSED_ACTION:
        this.updateDisposition({
          status: ExploreStatus.MOUNTED,
          pipClosedEventId: ((this.body as any)?.pipClosedEventId ?? 0) + 1,
        } as any);
        break;
      case ExploreStatus.PIP_ERROR_ACTION:
        this.updateDisposition({ status: ExploreStatus.MOUNTED });
        break;
    }
  }

  private handleActionEvent(): void {
    console.log('[ExploreUca] 🖱️ Clic en botón de acción de exploración');
    const isPipActive = Boolean(this.body?.isPipActive);
    const isModelActive = this.body?.isModelActive !== false;

    if (!isPipActive && isModelActive) {
      console.log('[ExploreUca] 🚀 Abriendo ventana Document PiP en gesto de usuario...');
      this.updateDisposition({
        status: ExploreStatus.PIP_OPENING,
      });
    }
  }

  @onDispositionChanged<number>('modelActiveActionId')
  private onModelActiveEnableAction(actionId?: number): void {
    if (actionId) {
      console.log('[ExploreUca] Modelo activo en Explore: habilitando botón "Explorar"...');
      this.pulse(ActionSignalType.UPDATE, {
        elementId: ACTION_ELEMENT_ID,
        content: ACTION_LABEL_EXPLORE,
        icon: 'picture_in_picture_alt',
        iconPosition: 'start',
        disabled: false,
        qualities: {
          surface: 'brand',
          textColor: 'dark',
          shape: 'full',
        },
        attributes: {
          disabled: undefined,
        },
        events: ['click'],
      });
    }
  }

  @onDispositionChanged<number>('pipUpdateEventId' as any)
  private onPipUpdateRequested(): void {
    const pendingPipUpdate = (this.body as any)?.pendingPipUpdate;
    if (pendingPipUpdate) {
      this.pulse(DocumentPipSignalType.UPDATE, pendingPipUpdate);
    }
  }

  @onDispositionEqual('status', ExploreStatus.RENDERING_CARD)
  private onRenderCardPipOpen(): void {
    if (this.body?.openPipImmediate) {
      console.log('[ExploreUca] 🚀 openPipImmediate activo en gesto de usuario: solicitando Document PiP...');
      this.pulse(DocumentPipSignalType.OPEN, {
        width: 380,
        height: 480,
        ...(this.body?.language ? { language: this.body.language } : {}),
        ...(this.body?.requirements ? { requirements: this.body.requirements } : {}),
      });
    }
  }

  @onDispositionEqual('status', ExploreStatus.RENDERING_CARD)
  private onRenderCardMount(): void {
    const parentTo = this.body?.parentTo ?? DEFAULT_PARENT_TO;
    console.log('[ExploreUca] Renderizando tarjeta de exploración en:', parentTo);
    this.pulse(
      CardSignalType.RENDER,
      {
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
      }
    );
  }

  @onDispositionEqual('status', ExploreStatus.RENDERING_LOGO)
  private onRenderLogo(): void {
    console.log('[ExploreUca] Renderizando logo de Nhiko...');
    this.pulse(
      PictureSignalType.RENDER,
      {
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
      }
    );
  }

  @onDispositionEqual('status', ExploreStatus.RENDERING_HEADING)
  private onRenderHeading(): void {
    const content = this.body?.title ?? DEFAULT_TITLE;
    console.log('[ExploreUca] Renderizando encabezado:', content);
    this.pulse(
      HeadingSignalType.RENDER,
      {
        elementId: HEADING_ELEMENT_ID,
        parentTo: `#${CARD_ELEMENT_ID}`,
        content,
        importance: 2,
        qualities: {
          textAlign: 'center',
          textColor: 'light',
        },
      }
    );
  }

  @onDispositionEqual('status', ExploreStatus.RENDERING_PARAGRAPH)
  private onRenderParagraph(): void {
    const content = this.body?.message ?? DEFAULT_MESSAGE;
    console.log('[ExploreUca] Renderizando párrafo de la aplicación:', content);
    this.pulse(
      ParagraphSignalType.RENDER,
      {
        elementId: PARAGRAPH_ELEMENT_ID,
        parentTo: `#${CARD_ELEMENT_ID}`,
        content,
        qualities: {
          textAlign: 'center',
          textColor: 'light',
          textSize: 'medium',
        },
      }
    );
  }

  @onDispositionEqual('status', ExploreStatus.RENDERING_ACTION)
  private onRenderAction(): void {
    console.log('[ExploreUca] Renderizando botón de acción...');
    const isPipActive = Boolean(this.body?.isPipActive);
    const isModelActive = this.body?.isModelActive !== false;

    let content = ACTION_LABEL_EXPLORE;
    let disabled = false;
    let surface: 'brand' | 'muted' = 'brand';

    if (!isModelActive) {
      content = ACTION_LABEL_WAITING;
      disabled = true;
      surface = 'muted';
    } else if (isPipActive) {
      content = ACTION_LABEL_ACTIVE;
      disabled = true;
      surface = 'muted';
    }

    this.pulse(
      ActionSignalType.RENDER,
      {
        elementId: ACTION_ELEMENT_ID,
        parentTo: `#${CARD_ELEMENT_ID}`,
        content,
        icon: 'picture_in_picture_alt',
        iconPosition: 'start',
        disabled,
        qualities: {
          surface,
          textColor: 'dark',
          shape: 'full',
        },
        attributes: {
          disabled: disabled ? 'true' : undefined,
        },
        events: disabled ? undefined : ['click'],
      }
    );
  }

  @onDispositionEqual('status', ExploreStatus.MOUNTED)
  private onExploreMounted(): void {
    console.log('[ExploreUca] Vista de exploración montada completamente en DOM. Emitiendo explore.rendered...');
    this.pulse(SignalType.RENDERED, {});
  }

  @onDispositionEqual('isMounted', true)
  private onExploreMountedCheckPendingPip(): void {
    if (this.body?.pendingPipOpenedNotification) {
      console.log('[ExploreUca] Notificando explore.pip-opened diferido tras montaje completado...');
      this.pulse(SignalType.PIP_OPENED, {});
    }
  }

  @onDispositionEqual('status', ExploreStatus.PIP_OPENED_ACTION)
  private onPipOpenedAction(): void {
    console.log('[ExploreUca] PiP activo: deshabilitando botón de acción ("Ventana flotante activa")...');
    this.pulse(
      ActionSignalType.UPDATE,
      {
        elementId: ACTION_ELEMENT_ID,
        content: ACTION_LABEL_ACTIVE,
        icon: 'picture_in_picture_alt',
        iconPosition: 'start',
        disabled: true,
        qualities: {
          surface: 'muted',
          textColor: 'dark',
          shape: 'full',
        },
        attributes: {
          disabled: 'true',
        },
      }
    );
  }

  @onDispositionEqual('status', ExploreStatus.PIP_CLOSED_ACTION)
  private onPipClosedAction(): void {
    console.log('[ExploreUca] PiP cerrado: habilitando botón de acción ("Explorar")...');
    this.pulse(
      ActionSignalType.UPDATE,
      {
        elementId: ACTION_ELEMENT_ID,
        content: ACTION_LABEL_EXPLORE,
        icon: 'picture_in_picture_alt',
        iconPosition: 'start',
        disabled: false,
        qualities: {
          surface: 'brand',
          textColor: 'dark',
          shape: 'full',
        },
        attributes: {
          disabled: undefined,
        },
        events: ['click'],
      }
    );
  }

  @onDispositionEqual('status', ExploreStatus.PIP_ERROR_ACTION)
  private onPipErrorAction(): void {
    const isModelActive = this.body?.isModelActive !== false;
    console.log('[ExploreUca] Error en apertura de PiP: restaurando botón de exploración...');
    this.pulse(
      ActionSignalType.UPDATE,
      {
        elementId: ACTION_ELEMENT_ID,
        content: isModelActive ? ACTION_LABEL_EXPLORE : ACTION_LABEL_WAITING,
        icon: 'picture_in_picture_alt',
        iconPosition: 'start',
        disabled: !isModelActive,
        qualities: {
          surface: isModelActive ? 'brand' : 'muted',
          textColor: 'dark',
          shape: 'full',
        },
        attributes: {
          disabled: isModelActive ? undefined : 'true',
        },
        events: isModelActive ? ['click'] : undefined,
      }
    );
  }

  @onDispositionChanged<number>('pipEventId')
  private onPipEventChanged(eventId?: number): void {
    if (eventId && this.body?.lastPipEvent) {
      this.pulse(SignalType.EVENT, this.body.lastPipEvent);
    }
  }

  @onDispositionChanged<number>('pipOpenedEventId' as any)
  private onPipOpenedEvent(): void {
    this.pulse(SignalType.PIP_OPENED, {});
  }

  @onDispositionChanged<number>('pipClosedEventId' as any)
  private onPipClosedEvent(): void {
    this.pulse(SignalType.PIP_CLOSED, {});
  }

  @onDispositionEqual('status', ExploreStatus.PIP_OPENING)
  private onPipOpening(): void {
    this.pulse(DocumentPipSignalType.OPEN, {
      width: 380,
      height: 480,
      ...(this.body?.language ? { language: this.body.language } : {}),
      ...(this.body?.requirements ? { requirements: this.body.requirements } : {}),
    });
  }
}

export default ExploreUca;
