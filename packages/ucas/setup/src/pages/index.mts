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
      CardSignalType.CREATED,
      PictureSignalType.CREATED,
      HeadingSignalType.CREATED,
      ParagraphSignalType.CREATED,
      ActionSignalType.CREATED,
      ActionSignalType.EVENT,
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
        signal: ParagraphSignalType.CREATED,
        type: DataType.BODY,
        description: 'Párrafo creado en el DOM, continuar con botón de acción',
        handler: SetupUca.prototype.handleParagraphCreated,
      },
      {
        signal: ActionSignalType.CREATED,
        type: DataType.BODY,
        description: 'Botón de acción creado en el DOM, setup completamente renderizado',
        handler: SetupUca.prototype.handleActionCreated,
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
        signal: ParagraphSignalType.RENDER,
        type: DataType.BODY,
        description: 'Renderizar el párrafo de configuración',
      },
      {
        signal: ActionSignalType.RENDER,
        type: DataType.BODY,
        description: 'Renderizar el botón de acción de guardado',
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
    this.pulse(ActionSignalType.RENDER, {
      elementId: ACTION_ELEMENT_ID,
      parentTo: `#${CARD_ELEMENT_ID}`,
      content: this.body?.actionLabel ?? DEFAULT_ACTION_LABEL,
      qualities: {
        surface: 'brand',
        textColor: 'dark',
        shape: 'full',
      },
      events: ['click'],
    });
  }

  @onDispositionEqual('status', 'ready')
  private onReadyStatus(): void {
    this.pulse(SignalType.RENDERED, { ...this.body });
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

  private handleParagraphCreated(): void {
    this.updateDisposition({
      status: 'rendering-action',
    });
  }

  private handleActionCreated(): void {
    this.updateDisposition({
      status: 'ready',
    });
  }

  private handleActionEvent(signal: Signal): void {
    const payload = signal.value as { action?: string; elementId?: string } | undefined;
    this.pulse(SignalType.EVENT, {
      action: payload?.action ?? 'click',
      elementId: payload?.elementId ?? ACTION_ELEMENT_ID,
    });
  }
}

export default SetupUca;
