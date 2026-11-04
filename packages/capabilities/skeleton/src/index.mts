import {
  Capability,
  type Disposition,
  type Signal,
} from '@extensio/uca/core';
import {
  AIM,
  createSkeletonTemplate,
  DEFAULT_CLASS,
  DEFAULT_LOCALE,
  DEFAULT_STYLES,
  DEFAULT_TEXT,
  SKELETON_TEXT_BY_LOCALE,
  STYLE_TAG_ID,
  __ID__,
} from './constants.mts';
import {
  errorSchema,
  mountedResultSchema,
  mountPayloadSchema,
  removedResultSchema,
  removePayloadSchema,
  shownResultSchema,
  showPayloadSchema,
  type Body,
  type Dimensions,
  type RemovePayload,
  type ShowPayload,
} from './schema.mts';
import {
  DataType,
  SignalType,
} from './types.mts';

export class Skeleton extends Capability<Body> {
  public static readonly AIM: string = AIM;

  public static override disposition: Disposition<Body> = {
    aim: {
      description: Skeleton.AIM,
      body: {},
    },
    reactTo: [
      SignalType.MOUNT,
      SignalType.SHOW,
      SignalType.REMOVE,
    ],
    inputs: [
      {
        signal: SignalType.MOUNT,
        type: DataType.MOUNT_PAYLOAD,
        schema: mountPayloadSchema,
        description: 'Montar la hoja de estilos de animación del marcador visual de carga (skeleton)',
        handler: Skeleton.prototype.handleMount,
      },
      {
        signal: SignalType.SHOW,
        type: DataType.SHOW_PAYLOAD,
        schema: showPayloadSchema,
        description: 'Renderizar marcador visual de carga (skeleton) en el contenedor objetivo',
        handler: Skeleton.prototype.handleShow,
      },
      {
        signal: SignalType.REMOVE,
        type: DataType.REMOVE_PAYLOAD,
        schema: removePayloadSchema,
        description: 'Retirar marcador visual de carga (skeleton) del contenedor objetivo',
        handler: Skeleton.prototype.handleRemove,
      },
    ],
    outputs: [
      {
        signal: SignalType.MOUNTED,
        type: DataType.MOUNTED_RESULT,
        schema: mountedResultSchema,
        description: 'Confirmación de hoja de estilos de skeleton montada en el documento',
      },
      {
        signal: SignalType.SHOWN,
        type: DataType.SHOWN_RESULT,
        schema: shownResultSchema,
        description: 'Confirmación de marcador visual de carga (skeleton) renderizado',
      },
      {
        signal: SignalType.REMOVED,
        type: DataType.REMOVED_RESULT,
        schema: removedResultSchema,
        description: 'Confirmación de marcador visual de carga (skeleton) retirado',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR_RESULT,
        schema: errorSchema,
        description: 'Error emitido durante la gestión del skeleton',
      },
    ],
  };

  public constructor(id: string = __ID__) {
    super(id);
  }

  private handleMount(_signal: Signal): void {
    const existing = document.getElementById(STYLE_TAG_ID) as HTMLStyleElement | null;
    if (existing?.sheet) {
      this.pulse(SignalType.MOUNTED, {
        mounted: true,
      });
    }
    else {
      this.mountStyles(existing);
    }
  }

  private handleShow(signal: Signal): void {
    const {
      value,
    } = signal;
    const {
      containerElement,
      context,
      elementId = this.id,
      language,
      text,
    } = this.extractPayload<ShowPayload>(value) ?? {};
    const container = this.resolveContainer(containerElement ?? elementId);
    const resolvedText = this.resolveLocalizedText(text, language);
    this.mountSkeleton(container, elementId, resolvedText);
    const dimensions = this.measureContainer(container);
    this.pulse(SignalType.SHOWN, {
      ...(context !== undefined && {
        context,
      }),
      dimensions,
      elementId,
    });
  }

  private handleRemove(signal: Signal): void {
    const {
      value,
    } = signal;
    const {
      context,
      elementId = this.id,
    } = this.extractPayload<RemovePayload>(value) ?? {};
    this.unmountSkeleton(elementId);
    this.pulse(SignalType.REMOVED, {
      ...(context !== undefined && {
        context,
      }),
      elementId,
    });
  }

  private resolveLocalizedText(text?: string, language?: string): string {
    if (text ?? this.body?.text) {
      return (text ?? this.body?.text)!;
    }
    const rawLang =
      language ??
      this.body?.language ??
      (typeof navigator !== 'undefined' ? navigator.language : DEFAULT_LOCALE);
    const [locale = DEFAULT_LOCALE] = rawLang.toLowerCase().split(/[-_]/);
    return SKELETON_TEXT_BY_LOCALE[locale] ?? DEFAULT_TEXT;
  }

  private mountStyles(existing: HTMLStyleElement | null): void {
    const style = existing ?? document.createElement('style');
    style.id = STYLE_TAG_ID;
    style.textContent = DEFAULT_STYLES;
    if (!existing) {
      document.head.appendChild(style);
    }
    this.pulse(SignalType.MOUNTED, {
      mounted: true,
    });
  }

  private resolveContainer(target: string): Element | null {
    const id = target.startsWith('#') ? target.slice(1) : target;
    const element = id === 'body'
      ? document.body
      : document.getElementById(id) ?? document.querySelector(target);
    return element;
  }

  private mountSkeleton(
    container: Element | null,
    elementId: string,
    text: string,
  ): void {
    const selector = `[data-skeleton="${elementId}"]`;
    if (!container) {
      return;
    }
    const existing = container.querySelector(selector);
    if (existing) {
      const label = existing.querySelector('.uca-skeleton-text');
      if (label) {
        label.textContent = text;
      }
      return;
    }
    const skeleton = document.createElement('div');
    skeleton.className = DEFAULT_CLASS;
    skeleton.setAttribute('data-skeleton', elementId);
    skeleton.innerHTML = createSkeletonTemplate(text);
    container.appendChild(skeleton);
  }

  private unmountSkeleton(elementId: string): void {
    const selector = `[data-skeleton="${elementId}"]`;
    const nodes = document.querySelectorAll(selector);
    nodes.forEach((node) => {
      node.remove();
    });
  }

  private measureContainer(container: Element | null): Dimensions | undefined {
    const {
      height = 0,
      width = 0,
    } = container?.getBoundingClientRect() ?? {};
    return width > 0 && height > 0
      ? {
        height: Math.round(height),
        width: Math.round(width),
      }
      : undefined;
  }
}
