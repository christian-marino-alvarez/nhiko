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
  onboardingBodySchema,
  onboardingRenderPayloadSchema,
  onboardingEventPayloadSchema,
} from '../schema.mts';
import {
  DataType,
  SignalType,
  type OnboardingBody,
  type OnboardingRenderPayload,
  type OnboardingEventPayload,
} from '../types.mts';

export class OnboardingUca extends Uca<OnboardingBody> {
  static readonly __ID__ = __ID__;
  static readonly AIM =
    'Dar la bienvenida al usuario en Page mostrando una tarjeta con mensaje y botón de inicio';

  static override disposition = {
    aim: {
      description: OnboardingUca.AIM,
      body: {},
    },
    reactTo: [
      SignalType.RENDER,
      CardSignalType.CREATED,
      CardSignalType.REMOVED,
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
        schema: onboardingRenderPayloadSchema,
        description: 'Solicitar renderizado del onboarding en el elemento especificado',
        handler: OnboardingUca.prototype.handleRender,
      },
      {
        signal: CardSignalType.CREATED,
        type: DataType.BODY,
        description: 'Tarjeta creada en el DOM, renderizar logo dentro de ella',
        handler: OnboardingUca.prototype.handleCardCreated,
      },
      {
        signal: CardSignalType.REMOVED,
        type: DataType.BODY,
        description:
          'Tarjeta eliminada del DOM, emitir evento de onboarding completado',
        handler: OnboardingUca.prototype.handleCardRemoved,
      },
      {
        signal: PictureSignalType.CREATED,
        type: DataType.BODY,
        description: 'Logo creado en el DOM, continuar con encabezado',
        handler: OnboardingUca.prototype.handleLogoCreated,
      },
      {
        signal: HeadingSignalType.CREATED,
        type: DataType.BODY,
        description: 'Encabezado creado en el DOM, continuar con párrafo',
        handler: OnboardingUca.prototype.handleHeadingCreated,
      },
      {
        signal: ParagraphSignalType.CREATED,
        type: DataType.BODY,
        description: 'Párrafo creado en el DOM, continuar con botón de acción',
        handler: OnboardingUca.prototype.handleParagraphCreated,
      },
      {
        signal: ActionSignalType.CREATED,
        type: DataType.BODY,
        description: 'Botón de acción creado en el DOM, onboarding completamente renderizado',
        handler: OnboardingUca.prototype.handleActionCreated,
      },
      {
        signal: ActionSignalType.EVENT,
        type: DataType.EVENT_CONTEXT,
        description: 'Capturar interacción con el botón de acción y emitir onboarding.event',
        handler: OnboardingUca.prototype.handleActionEvent,
      },
    ],
    outputs: [
      {
        signal: CardSignalType.RENDER,
        type: DataType.BODY,
        description: 'Renderizar la tarjeta principal de onboarding',
      },
      {
        signal: CardSignalType.REMOVE,
        type: DataType.BODY,
        description: 'Eliminar la tarjeta principal de onboarding del DOM',
      },
      {
        signal: PictureSignalType.RENDER,
        type: DataType.BODY,
        description: 'Renderizar el logo oficial de Nhiko',
      },
      {
        signal: HeadingSignalType.RENDER,
        type: DataType.BODY,
        description: 'Renderizar el encabezado de bienvenida',
      },
      {
        signal: ParagraphSignalType.RENDER,
        type: DataType.BODY,
        description: 'Renderizar el párrafo explicativo',
      },
      {
        signal: ActionSignalType.RENDER,
        type: DataType.BODY,
        description: 'Renderizar el botón de acción',
      },
      {
        signal: SignalType.RENDERED,
        type: DataType.BODY,
        schema: onboardingBodySchema,
        description: 'Notificar que el onboarding se ha renderizado completamente',
      },
      {
        signal: SignalType.EVENT,
        type: DataType.EVENT_CONTEXT,
        schema: onboardingEventPayloadSchema,
        description: 'Notificar eventos de interacción en el onboarding',
      },
    ],
  };

  constructor(id: string = OnboardingUca.__ID__) {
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
    const payload = this.extractPayload<OnboardingRenderPayload>(signal.value) ?? {};
    this.updateDisposition({
      parentTo: payload.parentTo ?? DEFAULT_PARENT_TO,
      title: payload.title ?? DEFAULT_TITLE,
      message: payload.message ?? DEFAULT_MESSAGE,
      actionLabel: payload.actionLabel ?? DEFAULT_ACTION_LABEL,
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
        surface: 'surface-container-high',
        shape: 'large',
        outline: 'subtle',
        spacing: 'large',
        alignment: 'center',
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
        surface: 'primary',
        shape: 'full',
        alignment: 'center',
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

  private handleActionEvent(): void {
    this.updateDisposition({
      status: 'unmounting',
    });
  }

  @onDispositionEqual('status', 'unmounting')
  private onUnmounting(): void {
    this.pulse(CardSignalType.REMOVE, {
      elementId: CARD_ELEMENT_ID,
    });
  }

  private handleCardRemoved(): void {
    this.pulse(SignalType.EVENT, {
      action: 'click',
      elementId: ACTION_ELEMENT_ID,
    });
  }
}

export default OnboardingUca;
