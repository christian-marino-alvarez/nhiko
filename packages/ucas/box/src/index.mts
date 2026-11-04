import { Css } from '@nhiko/capability-css';
import {
  SignalType as CssSignalType,
  type ResolvedResult,
} from '@nhiko/capability-css/types';
import { Material } from '@nhiko/capability-material';
import {
  SignalType as MaterialSignalType,
  type ResolvedQualities,
} from '@nhiko/capability-material/types';
import { Skeleton } from '@nhiko/capability-skeleton';
import { SignalType as SkeletonSignalType } from '@nhiko/capability-skeleton/types';
import { WebComponent } from '@nhiko/capability-web-component';
import { SignalType as WebComponentSignalType } from '@nhiko/capability-web-component/types';
import {
  Uca,
  DispositionSignal,
  type CapabilityConstructor,
  type Cooky,
  type Disposition,
  type Signal,
} from '@extensio/uca/core';
import {
  DEFAULT_INTENTION,
  DEFAULT_PURPOSE,
  __ID__,
} from './constants.mts';
import {
  bodySchema,
  errorSchema,
  eventContextSchema,
} from './schema.mts';
import {
  DataType,
  SignalType,
  type Body,
  type EventContext,
} from './types.mts';

export class Box extends Uca<Body> {
  public static override purpose: string = DEFAULT_PURPOSE;
  private isUpdating = false;

  public static override disposition: Disposition<Body> = {
    aim: {
      description: DEFAULT_INTENTION,
      body: {},
    },
    reactTo: [
      DispositionSignal.UPDATED,
      SignalType.RENDER,
      SignalType.UPDATE,
      SignalType.REMOVE,
      ...Box.reactToWebComponent(),
      ...Box.reactToMaterial(),
      ...Box.reactToCss(),
      ...Box.reactToSkeleton(),
    ],
    inputs: [
      {
        signal: DispositionSignal.UPDATED,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Continuar el flujo reactivo del contenedor espacial tras actualizar su disposición',
        handler: Box.prototype.handleUpdated,
      },
      {
        signal: SignalType.RENDER,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Materializar el contenedor espacial en el DOM aplicando sus cualidades y estado de skeleton',
        handler: Box.prototype.handleRender,
      },
      {
        signal: SignalType.UPDATE,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Actualizar las cualidades, el contenido o el estado de skeleton del contenedor espacial',
        handler: Box.prototype.handleUpdate,
      },
      {
        signal: SignalType.REMOVE,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Eliminar el contenedor espacial y sus reglas de estilo asociadas del DOM',
        handler: Box.prototype.handleRemove,
      },
      {
        signal: WebComponentSignalType.RENDERED,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Confirmación de elemento del contenedor espacial renderizado en el DOM',
        handler: Box.prototype.handleWebComponentRendered,
      },
      {
        signal: WebComponentSignalType.UPDATED,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Confirmación de elemento del contenedor espacial actualizado en el DOM',
        handler: Box.prototype.handleWebComponentModified,
      },
      {
        signal: WebComponentSignalType.REMOVED,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Confirmación de elemento del contenedor espacial eliminado del DOM',
        handler: Box.prototype.handleWebComponentRemoved,
      },
      {
        signal: WebComponentSignalType.EVENT,
        type: DataType.EVENT_CONTEXT,
        schema: eventContextSchema,
        description: 'Evento de interacción capturado desde el elemento del DOM',
        handler: Box.prototype.handleWebComponentEvent,
      },
      {
        signal: WebComponentSignalType.ERROR,
        type: DataType.ERROR,
        schema: errorSchema,
        description: 'Error emitido por la capacidad de componente web',
        handler: Box.prototype.handleWebComponentError,
      },
      {
        signal: MaterialSignalType.RESOLVED,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Cualidades visuales Material Design 3 resueltas para el contenedor espacial',
        handler: Box.prototype.handleMaterialResolved,
      },
      {
        signal: MaterialSignalType.ERROR,
        type: DataType.ERROR,
        schema: errorSchema,
        description: 'Error emitido por la capacidad de diseño Material',
        handler: Box.prototype.handleMaterialError,
      },
      {
        signal: CssSignalType.MOUNTED,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Confirmación de hoja raíz de tokens CSS montada en el documento',
        handler: Box.prototype.handleCssMounted,
      },
      {
        signal: CssSignalType.RESOLVED,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Cualidades de dominio traducidas a declaraciones y regla CSS',
        handler: Box.prototype.handleCssResolved,
      },
      {
        signal: CssSignalType.APPLIED,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Confirmación de regla CSS aplicada al elemento en el DOM',
        handler: Box.prototype.handleCssApplied,
      },
      {
        signal: CssSignalType.REMOVED,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Confirmación de reglas CSS retiradas del elemento en el DOM',
        handler: Box.prototype.handleCssRemoved,
      },
      {
        signal: CssSignalType.ERROR,
        type: DataType.ERROR,
        schema: errorSchema,
        description: 'Error emitido por la capacidad de estilos CSS',
        handler: Box.prototype.handleCssError,
      },
      {
        signal: SkeletonSignalType.MOUNTED,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Confirmación de hoja de estilos de skeleton montada en el documento',
        handler: Box.prototype.handleSkeletonMounted,
      },
      {
        signal: SkeletonSignalType.SHOWN,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Confirmación de marcador visual de carga renderizado en el contenedor',
        handler: Box.prototype.handleSkeletonShown,
      },
      {
        signal: SkeletonSignalType.REMOVED,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Confirmación de marcador visual de carga retirado del contenedor',
        handler: Box.prototype.handleSkeletonRemoved,
      },
      {
        signal: SkeletonSignalType.ERROR,
        type: DataType.ERROR,
        schema: errorSchema,
        description: 'Error emitido por la capacidad de skeleton',
        handler: Box.prototype.handleSkeletonError,
      },
    ],
    outputs: [
      {
        signal: SignalType.CREATED,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Contenedor espacial creado y estilizado en el DOM',
      },
      {
        signal: SignalType.UPDATED,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Contenedor espacial actualizado en el DOM',
      },
      {
        signal: SignalType.REMOVED,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Contenedor espacial eliminado del DOM',
      },
      {
        signal: SignalType.EVENT,
        type: DataType.EVENT_CONTEXT,
        schema: eventContextSchema,
        description: 'Evento de interacción emitido desde el contenedor espacial',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR,
        schema: errorSchema,
        description: 'Error emitido durante la operación del contenedor espacial',
      },
    ],
  };

  private static reactToWebComponent(): string[] {
    const {
      reactTo = [],
    } = WebComponent.disposition;
    return [
      ...reactTo,
      WebComponentSignalType.RENDERED,
      WebComponentSignalType.UPDATED,
      WebComponentSignalType.REMOVED,
      WebComponentSignalType.EVENT,
      WebComponentSignalType.ERROR,
    ];
  }

  private static reactToMaterial(): string[] {
    const {
      reactTo = [],
    } = Material.disposition;
    return [
      ...reactTo,
      MaterialSignalType.RESOLVED,
      MaterialSignalType.ERROR,
    ];
  }

  private static reactToCss(): string[] {
    const {
      reactTo = [],
    } = Css.disposition;
    return [
      ...reactTo,
      CssSignalType.MOUNTED,
      CssSignalType.RESOLVED,
      CssSignalType.APPLIED,
      CssSignalType.REMOVED,
      CssSignalType.ERROR,
    ];
  }

  private static reactToSkeleton(): string[] {
    const {
      reactTo = [],
    } = Skeleton.disposition;
    return [
      ...reactTo,
      SkeletonSignalType.MOUNTED,
      SkeletonSignalType.SHOWN,
      SkeletonSignalType.REMOVED,
      SkeletonSignalType.ERROR,
    ];
  }

  public constructor(id: string = __ID__) {
    super(id);
  }

  protected override catalog(): Cooky {
    const webComponent = this.catalogWebComponent();
    const material = this.catalogMaterial();
    const css = this.catalogCss();
    const skeleton = this.catalogSkeleton();
    return [
      webComponent,
      material,
      css,
      skeleton,
    ];
  }

  private catalogWebComponent(): Cooky[number] {
    const disposition = this.createDisposition(
      WebComponent.disposition,
      WebComponent.AIM,
      'web-component',
    );
    return [
      WebComponent as unknown as CapabilityConstructor,
      disposition,
    ];
  }

  private catalogMaterial(): Cooky[number] {
    const disposition = this.createDisposition(
      Material.disposition,
      Material.AIM,
      'material',
    );
    return [
      Material as unknown as CapabilityConstructor,
      disposition,
    ];
  }

  private catalogCss(): Cooky[number] {
    const disposition = this.createDisposition(
      Css.disposition,
      Css.AIM,
      'css',
    );
    return [
      Css as unknown as CapabilityConstructor,
      disposition,
    ];
  }

  private catalogSkeleton(): Cooky[number] {
    const disposition = this.createDisposition(
      Skeleton.disposition,
      Skeleton.AIM,
      'skeleton',
    );
    return [
      Skeleton as unknown as CapabilityConstructor,
      disposition,
    ];
  }

  private handleUpdated(): void {
    const {
      source = this.id,
    } = this.body ?? {};
    if (source !== this.id) {
      this.handleSelfUpdated();
    }
  }

  private handleRender(signal: Signal): void {
    const {
      source,
      value,
    } = signal;
    const payload = this.extractPayload<Body>(value);
    this.isUpdating = false;
    this.replaceDispositionBody({
      ...payload,
      source,
    });
  }

  private handleUpdate(signal: Signal): void {
    const {
      source,
      value,
    } = signal;
    const payload = this.extractPayload<Body>(value);
    this.isUpdating = true;
    this.replaceDispositionBody({
      ...this.body,
      ...payload,
      source,
    });
  }

  private handleRemove(signal: Signal): void {
    const {
      value,
    } = signal;
    const {
      elementId = this.id,
    } = this.extractPayload<Body>(value) ?? {};
    this.pulse(CssSignalType.REMOVE, {
      elementId,
    });
  }

  private handleSelfUpdated(): void {
    const payload = this.createWebComponentPayload();
    this.pulse(WebComponentSignalType.RENDER, payload);
  }

  private handleWebComponentRendered(): void {
    const {
      qualities,
    } = this.body ?? {};
    if (qualities) {
      this.pulse(CssSignalType.MOUNT, {});
    }
    else {
      this.handleCssApplied();
    }
  }

  private handleWebComponentModified(): void {
    const {
      qualities,
    } = this.body ?? {};
    if (qualities) {
      this.pulse(CssSignalType.MOUNT, {});
    }
    else {
      this.handleCssApplied();
    }
  }

  private handleCssMounted(): void {
    const {
      qualities,
    } = this.body ?? {};
    if (qualities) {
      this.pulse(MaterialSignalType.RESOLVE, {
        component: __ID__,
        qualities,
      });
    }
  }

  private handleMaterialResolved(signal: Signal): void {
    const {
      value,
    } = signal;
    const {
      qualities,
    } = this.extractPayload<ResolvedQualities>(value) ?? {};
    const {
      elementId = this.id,
    } = this.body ?? {};
    this.pulse(CssSignalType.RESOLVE, {
      elementId,
      qualities,
    });
  }

  private handleCssResolved(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<ResolvedResult>(value);
    this.pulse(CssSignalType.APPLY, payload);
  }

  private handleCssApplied(): void {
    const {
      elementId = this.id,
      skeleton,
    } = this.body ?? {};
    switch (skeleton) {
      case true:
        this.pulse(SkeletonSignalType.MOUNT, {});
        break;
      case false:
        this.pulse(SkeletonSignalType.REMOVE, {
          elementId,
        });
        break;
      default: {
        const signalType = this.isUpdating ? SignalType.UPDATED : SignalType.CREATED;
        this.isUpdating = false;
        this.pulse(signalType, this.body);
        break;
      }
    }
  }

  private handleSkeletonMounted(): void {
    const {
      elementId = this.id,
      language,
      skeletonText: text,
    } = this.body ?? {};
    this.pulse(SkeletonSignalType.SHOW, {
      elementId,
      ...(language && {
        language,
      }),
      ...(text && {
        text,
      }),
    });
  }

  private handleSkeletonShown(signal: Signal): void {
    const {
      value,
    } = signal;
    const {
      dimensions,
    } = this.extractPayload<Body>(value) ?? {};
    const signalType = this.isUpdating ? SignalType.UPDATED : SignalType.CREATED;
    this.isUpdating = false;
    this.pulse(signalType, {
      ...this.body,
      ...(dimensions && {
        dimensions,
      }),
    });
  }

  private handleSkeletonRemoved(): void {
    const signalType = this.isUpdating ? SignalType.UPDATED : SignalType.CREATED;
    this.isUpdating = false;
    this.pulse(signalType, this.body);
  }

  private handleCssRemoved(signal: Signal): void {
    const {
      value,
    } = signal;
    const {
      elementId = this.id,
    } = this.extractPayload<Body>(value) ?? {};
    this.pulse(WebComponentSignalType.REMOVE, {
      elementId,
    });
  }

  private handleWebComponentRemoved(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<Body>(value);
    this.pulse(SignalType.REMOVED, {
      ...this.body,
      ...payload,
    });
  }

  private handleWebComponentEvent(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<EventContext>(value);
    this.pulse(SignalType.EVENT, payload);
  }

  private handleWebComponentError(signal: Signal): void {
    const {
      value,
    } = signal;
    this.pulse(SignalType.ERROR, value);
  }

  private handleMaterialError(signal: Signal): void {
    const {
      value,
    } = signal;
    this.pulse(SignalType.ERROR, value);
  }

  private handleCssError(signal: Signal): void {
    const {
      value,
    } = signal;
    this.pulse(SignalType.ERROR, value);
  }

  private handleSkeletonError(signal: Signal): void {
    const {
      value,
    } = signal;
    this.pulse(SignalType.ERROR, value);
  }

  private createWebComponentPayload(): Record<string, unknown> {
    const {
      content,
      elementId = this.id,
      events,
      parentTo,
    } = this.body ?? {};
    const containerElement = parentTo?.startsWith('#') ? parentTo : parentTo && `#${parentTo}`;
    return {
      containerElement,
      content,
      elementId,
      events,
    };
  }

  private replaceDispositionBody(body: Body): void {
    const {
      aim,
    } = this.disposition;
    const {
      context,
      id,
    } = (this.body ?? {}) as Record<string, unknown>;
    this.pulse(this.updateEvent, {
      ...this.disposition,
      aim: {
        ...aim,
        body: {
          ...body,
          context,
          id,
        },
      },
    });
  }
}
