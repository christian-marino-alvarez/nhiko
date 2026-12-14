import {
  Uca,
  onDispositionEqual,
  onDispositionPresent,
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
        schema: documentPipEventResultSchema,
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

  private buildClearedPendingSlotsPatch(): Partial<ExploreBody> {
    return {
      pendingPipUpdate: null,
      pendingPipEvent: null,
      pendingPipOpenedEvent: null,
      pendingPipClosedEvent: null,
      pendingModelActiveAction: null,
    };
  }

  private buildPipUpdatePayload(payload: ExploreUpdatePayload): Record<string, unknown> {
    return {
      ...(payload.assistantText !== undefined ? { assistantText: payload.assistantText } : {}),
      ...(payload.statusText !== undefined ? { statusText: payload.statusText } : {}),
      ...(payload.transcriptChunk !== undefined ? { transcriptChunk: payload.transcriptChunk } : {}),
      ...(payload.language !== undefined ? { language: payload.language } : {}),
      ...(payload.isMuted !== undefined ? { isMuted: payload.isMuted } : {}),
      ...(payload.pendingConfirmation !== undefined
        ? { pendingConfirmation: payload.pendingConfirmation }
        : {}),
      ...(payload.compactPrompt !== undefined ? { compactPrompt: payload.compactPrompt } : {}),
      ...(payload.requirements !== undefined ? { requirements: payload.requirements } : {}),
    };
  }

  private handleRender(signal: Signal): void {
    const payload = this.extractPayload<ExploreRenderPayload>(signal.value) ?? {};
    const isModelActive = payload.isModelActive !== false;
    const isPipActive = Boolean(this.body?.isPipActive);
    const openPipImmediate = Boolean(payload.openPipImmediate);
    const language = payload.language ?? this.body?.language ?? 'es';
    const requirements =
      payload.requirements !== undefined
        ? payload.requirements
        : (this.body?.requirements ?? null);
    const cleared = this.buildClearedPendingSlotsPatch();

    this.updateDisposition({
      ...cleared,
      parentTo: payload.parentTo ?? DEFAULT_PARENT_TO,
      title: payload.title ?? DEFAULT_TITLE,
      message: DEFAULT_MESSAGE,
      language,
      requirements,
      isModelActive,
      isPipActive: isPipActive || openPipImmediate,
      openPipImmediate,
      isMounted: false,
      status: ExploreStatus.RENDERING_CARD,
    });
  }

  private handleUpdate(signal: Signal): void {
    const payload = this.extractPayload<ExploreUpdatePayload>(signal.value) ?? {};
    const hasPipUpdate =
      payload.assistantText !== undefined ||
      payload.statusText !== undefined ||
      payload.transcriptChunk !== undefined ||
      payload.language !== undefined ||
      payload.isMuted !== undefined ||
      payload.pendingConfirmation !== undefined ||
      payload.compactPrompt !== undefined ||
      payload.requirements !== undefined;
    const shouldForwardPip = Boolean(hasPipUpdate && this.body?.isPipActive);
    const shouldEnableModelAction = Boolean(
      payload.isModelActive === true &&
        !this.body?.isModelActive &&
        this.body?.isMounted &&
        !this.body?.isPipActive,
    );
    const cleared = this.buildClearedPendingSlotsPatch();
    const pipUpdate = shouldForwardPip ? this.buildPipUpdatePayload(payload) : null;

    this.updateDisposition({
      ...cleared,
      ...(payload.language ? { language: payload.language } : {}),
      ...(payload.requirements !== undefined ? { requirements: payload.requirements } : {}),
      ...(payload.isModelActive !== undefined ? { isModelActive: payload.isModelActive } : {}),
      ...(payload.message ? { message: payload.message } : {}),
      ...(payload.status ? { status: payload.status } : {}),
      pendingPipUpdate: pipUpdate,
      pendingModelActiveAction: shouldEnableModelAction ? { timestamp: Date.now() } : null,
    });
  }

  private handleCardCreated(): void {
    if (!this.body?.isMounted) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({ ...cleared, status: ExploreStatus.RENDERING_LOGO });
    }
  }

  private handleLogoCreated(): void {
    if (!this.body?.isMounted) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({ ...cleared, status: ExploreStatus.RENDERING_HEADING });
    }
  }

  private handleHeadingCreated(): void {
    if (!this.body?.isMounted) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({ ...cleared, status: ExploreStatus.RENDERING_PARAGRAPH });
    }
  }

  private handleParagraphCreated(): void {
    if (!this.body?.isMounted) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({ ...cleared, status: ExploreStatus.RENDERING_ACTION });
    }
  }

  private handleActionCreated(): void {
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      isMounted: true,
      status: ExploreStatus.MOUNTED,
    });
  }

  private handleDocumentPipOpened(): void {
    const isMounted = Boolean(this.body?.isMounted);
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      isPipActive: true,
      pendingPipOpenedEvent: { timestamp: Date.now() },
      ...(isMounted ? { status: ExploreStatus.PIP_OPENED_ACTION } : {}),
    });
  }

  private handleDocumentPipClosed(): void {
    const isMounted = Boolean(this.body?.isMounted);
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      isPipActive: false,
      pendingPipClosedEvent: { timestamp: Date.now() },
      ...(isMounted ? { status: ExploreStatus.PIP_CLOSED_ACTION } : {}),
    });
  }

  private handleDocumentPipError(_signal: Signal): void {
    const isMounted = Boolean(this.body?.isMounted);
    const cleared = this.buildClearedPendingSlotsPatch();
    this.updateDisposition({
      ...cleared,
      isPipActive: false,
      ...(isMounted ? { status: ExploreStatus.PIP_ERROR_ACTION } : {}),
    });
  }

  private handleDocumentPipEvent(signal: Signal): void {
    const payload = signal?.value as Record<string, unknown> | undefined;
    if (payload) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({
        ...cleared,
        pendingPipEvent: { ...payload },
      });
    }
  }

  private handleActionUpdated(): void {
    const status = this.body?.status;
    const isActionSyncStatus =
      status === ExploreStatus.PIP_OPENED_ACTION ||
      status === ExploreStatus.PIP_CLOSED_ACTION ||
      status === ExploreStatus.PIP_ERROR_ACTION;
    if (isActionSyncStatus) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({
        ...cleared,
        status: ExploreStatus.MOUNTED,
      });
    }
  }

  private handleActionEvent(): void {
    const isPipActive = Boolean(this.body?.isPipActive);
    const isModelActive = this.body?.isModelActive !== false;

    if (!isPipActive && isModelActive) {
      const cleared = this.buildClearedPendingSlotsPatch();
      this.updateDisposition({
        ...cleared,
        status: ExploreStatus.PIP_OPENING,
      });
    }
  }

  private resolveActionButtonVisualState(
    isModelActive: boolean,
    isPipActive: boolean,
  ): { content: string; disabled: boolean; surface: 'brand' | 'muted' } {
    let state: { content: string; disabled: boolean; surface: 'brand' | 'muted' } = {
      content: ACTION_LABEL_EXPLORE,
      disabled: false,
      surface: 'brand',
    };
    if (!isModelActive) {
      state = {
        content: ACTION_LABEL_WAITING,
        disabled: true,
        surface: 'muted',
      };
    } else if (isPipActive) {
      state = {
        content: ACTION_LABEL_ACTIVE,
        disabled: true,
        surface: 'muted',
      };
    }
    return state;
  }

  @onDispositionPresent<{ timestamp: number }>('pendingModelActiveAction')
  private onModelActiveEnableAction(): void {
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

  @onDispositionPresent<Record<string, unknown>>('pendingPipUpdate')
  private onPipUpdateRequested(pendingPipUpdate: Record<string, unknown>): void {
    this.pulse(DocumentPipSignalType.UPDATE, pendingPipUpdate);
  }

  @onDispositionEqual('status', ExploreStatus.RENDERING_CARD)
  private onRenderCardPipOpen(): void {
    if (this.body?.openPipImmediate) {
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
    const isPipActive = Boolean(this.body?.isPipActive);
    const isModelActive = this.body?.isModelActive !== false;
    const { content, disabled, surface } = this.resolveActionButtonVisualState(
      isModelActive,
      isPipActive,
    );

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
    this.pulse(SignalType.RENDERED, {});
  }

  @onDispositionEqual('status', ExploreStatus.PIP_OPENED_ACTION)
  private onPipOpenedAction(): void {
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

  @onDispositionPresent<Record<string, unknown>>('pendingPipEvent')
  private onPipEventChanged(eventPayload: Record<string, unknown>): void {
    this.pulse(SignalType.EVENT, eventPayload);
  }

  @onDispositionPresent<{ timestamp: number }>('pendingPipOpenedEvent')
  private onPipOpenedEvent(): void {
    this.pulse(SignalType.PIP_OPENED, {});
  }

  @onDispositionPresent<{ timestamp: number }>('pendingPipClosedEvent')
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
