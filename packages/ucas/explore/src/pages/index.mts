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
  __ID__,
  CARD_ELEMENT_ID,
  LOGO_ELEMENT_ID,
  HEADING_ELEMENT_ID,
  PARAGRAPH_ELEMENT_ID,
  ACTION_ELEMENT_ID,
  DEFAULT_PARENT_TO,
  DEFAULT_TITLE,
  EXPLORING_START_MESSAGE,
  EXPLORING_ACTIVE_MESSAGE,
  EXPLORING_CLOSED_MESSAGE,
  PIP_ERROR_MESSAGE,
  ACTION_LABEL_START,
  ACTION_LABEL_ACTIVE,
  ACTION_LABEL_CLOSED,
  ACTION_LABEL_WAITING,
  ACTION_LABEL_RETRY,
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
      ParagraphSignalType.UPDATED,
      ActionSignalType.CREATED,
      ActionSignalType.UPDATED,
      ActionSignalType.EVENT,
      DocumentPipSignalType.OPENED,
      DocumentPipSignalType.CLOSED,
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
        signal: ParagraphSignalType.UPDATED,
        type: DataType.BODY,
        description: 'Párrafo actualizado en el DOM',
        handler: ExploreUca.prototype.handleParagraphUpdated,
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
        signal: HeadingSignalType.UPDATE,
        type: DataType.BODY,
        description: 'Actualizar encabezado de exploración',
      },
      {
        signal: ParagraphSignalType.RENDER,
        type: DataType.BODY,
        description: 'Renderizar párrafo de exploración',
      },
      {
        signal: ParagraphSignalType.UPDATE,
        type: DataType.BODY,
        description: 'Actualizar párrafo de exploración',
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
    const isPipActive =
      typeof window !== 'undefined' &&
      Boolean(
        (window as unknown as { documentPictureInPicture?: { window?: unknown } })
          .documentPictureInPicture?.window
      );
    const openPipImmediate = Boolean(payload.openPipImmediate);

    this.updateDisposition({
      parentTo: payload.parentTo ?? DEFAULT_PARENT_TO,
      title: payload.title ?? DEFAULT_TITLE,
      message: (isPipActive || openPipImmediate) ? EXPLORING_ACTIVE_MESSAGE : EXPLORING_START_MESSAGE,
      isModelActive,
      isPipActive: isPipActive || openPipImmediate,
      openPipImmediate,
      status: ExploreStatus.RENDERING_CARD,
    });

    if (openPipImmediate && isModelActive) {
      console.log('[ExploreUca] 🚀 openPipImmediate activo en gesto de usuario: solicitando Document PiP...');
      this.pulse(DocumentPipSignalType.OPEN, {
        width: 380,
        height: 480,
      });
    }
  }

  private handleUpdate(signal: Signal): void {
    const payload = this.extractPayload<ExploreUpdatePayload>(signal.value) ?? {};
    console.log('[ExploreUca] Actualización recibida:', payload);
    this.updateDisposition({
      ...(payload.isModelActive !== undefined ? { isModelActive: payload.isModelActive } : {}),
      ...(payload.message ? { message: payload.message } : {}),
      ...(payload.status ? { status: payload.status } : {}),
    });
  }

  @onDispositionEqual('status', ExploreStatus.RENDERING_CARD)
  private onRenderCard(): void {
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

  private handleCardCreated(): void {
    if (this.body?.status === ExploreStatus.RENDERING_CARD) {
      this.updateDisposition({ status: ExploreStatus.RENDERING_LOGO });
    }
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

  private handleLogoCreated(): void {
    if (this.body?.status === ExploreStatus.RENDERING_LOGO) {
      this.updateDisposition({ status: ExploreStatus.RENDERING_HEADING });
    }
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

  private handleHeadingCreated(): void {
    if (this.body?.status === ExploreStatus.RENDERING_HEADING) {
      this.updateDisposition({ status: ExploreStatus.RENDERING_PARAGRAPH });
    }
  }

  @onDispositionEqual('status', ExploreStatus.RENDERING_PARAGRAPH)
  private onRenderParagraph(): void {
    const content = this.body?.message ?? EXPLORING_START_MESSAGE;
    console.log('[ExploreUca] Renderizando párrafo de exploración...');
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

  private handleParagraphCreated(): void {
    if (this.body?.status === ExploreStatus.RENDERING_PARAGRAPH) {
      this.updateDisposition({ status: ExploreStatus.RENDERING_ACTION });
    }
  }

  @onDispositionEqual('status', ExploreStatus.RENDERING_ACTION)
  private onRenderAction(): void {
    console.log('[ExploreUca] Renderizando botón de acción...');
    const isPipActive = Boolean(this.body?.isPipActive);
    const isModelActive = Boolean(this.body?.isModelActive);

    let content = ACTION_LABEL_START;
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
        events: ['click'],
      }
    );
  }

  private handleActionCreated(): void {
    if (this.body?.status === ExploreStatus.RENDERING_ACTION) {
      const isPipActive = Boolean(this.body?.isPipActive);
      console.log('[ExploreUca] Montaje de página completado. isPipActive:', isPipActive);
      this.updateDisposition({
        status: isPipActive ? ExploreStatus.PIP_ACTIVE : ExploreStatus.MOUNTED,
      });
    }
  }

  @onDispositionEqual('status', ExploreStatus.MOUNTED)
  private onExploreMounted(): void {
    console.log('[ExploreUca] Vista de exploración montada completamente en DOM. Emitiendo explore.rendered...');
    this.pulse(SignalType.RENDERED, {});
  }

  private handleActionUpdated(): void {
    // Acción actualizada en DOM
  }

  private handleParagraphUpdated(): void {
    if (this.body?.status === ExploreStatus.PIP_ACTIVE_PARAGRAPH) {
      this.updateDisposition({ status: ExploreStatus.PIP_ACTIVE_ACTION });
    } else if (this.body?.status === ExploreStatus.PIP_CLOSED_PARAGRAPH) {
      this.updateDisposition({ status: ExploreStatus.PIP_CLOSED_ACTION });
    } else if (this.body?.status === ExploreStatus.PIP_ERROR_PARAGRAPH) {
      this.updateDisposition({ status: ExploreStatus.PIP_ERROR_ACTION });
    }
  }

  @onDispositionEqual('status', ExploreStatus.OPENING_PIP)
  private onOpeningPip(): void {
    console.log('[ExploreUca] 🚀 Abriendo ventana flotante Document PiP...');
    this.pulse(
      DocumentPipSignalType.OPEN,
      {
        width: 380,
        height: 480,
      }
    );
  }

  private handleDocumentPipOpened(): void {
    console.log('[ExploreUca] ✅ Ventana Document PiP abierta correctamente');
    this.updateDisposition({
      isPipActive: true,
      status: ExploreStatus.PIP_ACTIVE_PARAGRAPH,
    });
  }

  @onDispositionEqual('status', ExploreStatus.PIP_ACTIVE_PARAGRAPH)
  private onPipActiveParagraph(): void {
    console.log('[ExploreUca] PiP activo: actualizando mensaje en párrafo...');
    this.pulse(
      ParagraphSignalType.UPDATE,
      {
        elementId: PARAGRAPH_ELEMENT_ID,
        content: EXPLORING_ACTIVE_MESSAGE,
      }
    );
  }

  @onDispositionEqual('status', ExploreStatus.PIP_ACTIVE_ACTION)
  private onPipActiveAction(): void {
    console.log('[ExploreUca] PiP activo: deshabilitando botón de acción...');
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

  @onDispositionChanged<boolean | undefined>('isPipActive')
  private onPipActiveSync(isActive?: boolean): void {
    if (isActive === true) {
      this.pulse(SignalType.PIP_OPENED, {});
    } else if (isActive === false) {
      this.pulse(SignalType.PIP_CLOSED, {});
    }
  }

  private handleDocumentPipClosed(): void {
    console.log('[ExploreUca] 🪟 Ventana Document PiP cerrada');
    this.updateDisposition({
      isPipActive: false,
      status: ExploreStatus.PIP_CLOSED_PARAGRAPH,
    });
  }

  @onDispositionEqual('status', ExploreStatus.PIP_CLOSED_PARAGRAPH)
  private onPipClosedParagraph(): void {
    console.log('[ExploreUca] Actualizando párrafo tras cierre de PiP...');
    this.pulse(
      ParagraphSignalType.UPDATE,
      {
        elementId: PARAGRAPH_ELEMENT_ID,
        content: EXPLORING_CLOSED_MESSAGE,
      }
    );
  }

  @onDispositionEqual('status', ExploreStatus.PIP_CLOSED_ACTION)
  private onPipClosedAction(): void {
    console.log('[ExploreUca] Habilitando botón Volver a explorar...');
    this.pulse(
      ActionSignalType.UPDATE,
      {
        elementId: ACTION_ELEMENT_ID,
        content: ACTION_LABEL_CLOSED,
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

  private handleDocumentPipError(signal: Signal): void {
    console.error('[ExploreUca] ⚠️ Error al abrir Document PiP:', signal.value);
    this.updateDisposition({
      isPipActive: false,
      status: ExploreStatus.PIP_ERROR_PARAGRAPH,
    });
  }

  @onDispositionEqual('status', ExploreStatus.PIP_ERROR_PARAGRAPH)
  private onPipErrorParagraph(): void {
    this.pulse(
      ParagraphSignalType.UPDATE,
      {
        elementId: PARAGRAPH_ELEMENT_ID,
        content: PIP_ERROR_MESSAGE,
      }
    );
  }

  @onDispositionEqual('status', ExploreStatus.PIP_ERROR_ACTION)
  private onPipErrorAction(): void {
    this.pulse(
      ActionSignalType.UPDATE,
      {
        elementId: ACTION_ELEMENT_ID,
        content: ACTION_LABEL_RETRY,
        icon: 'refresh',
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

  private handleActionEvent(): void {
    console.log('[ExploreUca] 🖱️ Clic en botón de acción de exploración');
    const isPipActive = Boolean(this.body?.isPipActive);
    const isModelActive = Boolean(this.body?.isModelActive);

    if (!isPipActive && isModelActive) {
      this.pulse(DocumentPipSignalType.OPEN, {
        width: 380,
        height: 480,
      });
      this.updateDisposition({
        isPipActive: true,
        status: ExploreStatus.PIP_ACTIVE_PARAGRAPH,
      });
    }
  }
}

export default ExploreUca;
