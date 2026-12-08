import { Css } from '@nhiko/capability-css/pages';
import {
  SignalType as CssSignalType,
  type ResolvedResult,
} from '@nhiko/capability-css/types';
import { Material } from '@nhiko/capability-material/pages';
import {
  SignalType as MaterialSignalType,
  type ResolvedQualities,
} from '@nhiko/capability-material/types';
import { WebComponent } from '@nhiko/capability-web-component/pages';
import { SignalType as WebComponentSignalType } from '@nhiko/capability-web-component/types';
import {
  Uca,
  onDispositionPresent,
  DispositionSignal,
  type CapabilityConstructor,
  type Cooky,
  type Disposition,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import {
  DEFAULT_INTENTION,
  DEFAULT_PURPOSE,
  DEFAULT_TAG,
  __ID__,
} from '../constants.mts';
import {
  bodySchema,
  errorSchema,
  eventContextSchema,
} from '../schema.mts';
import {
  DataType,
  SignalType,
  type Body,
  type EventContext,
} from '../types.mts';

export class Picture extends Uca<Body> {
  public static readonly __ID__ = __ID__;
  public static override purpose: string = DEFAULT_PURPOSE;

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
      WebComponentSignalType.RENDERED,
      WebComponentSignalType.UPDATED,
      WebComponentSignalType.REMOVED,
      WebComponentSignalType.EVENT,
      WebComponentSignalType.ERROR,
      MaterialSignalType.RESOLVED,
      MaterialSignalType.ERROR,
      CssSignalType.MOUNTED,
      CssSignalType.RESOLVED,
      CssSignalType.APPLIED,
      CssSignalType.REMOVED,
      CssSignalType.ERROR,
    ],
    inputs: [
      {
        signal: DispositionSignal.UPDATED,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Continuar el flujo reactivo de la imagen tras actualizar su disposición',
        handler: Picture.prototype.handleUpdated,
      },
      {
        signal: SignalType.RENDER,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Materializar la imagen en el DOM aplicando sus cualidades visuales',
        handler: Picture.prototype.handleRender,
      },
      {
        signal: SignalType.UPDATE,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Actualizar la fuente o las cualidades visuales de la imagen',
        handler: Picture.prototype.handleUpdate,
      },
      {
        signal: SignalType.REMOVE,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Eliminar la imagen y sus estilos asociados del DOM',
        handler: Picture.prototype.handleRemove,
      },
      {
        signal: WebComponentSignalType.RENDERED,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Confirmación de elemento de imagen renderizado en el DOM',
        handler: Picture.prototype.handleWebComponentRendered,
      },
      {
        signal: WebComponentSignalType.UPDATED,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Confirmación de elemento de imagen actualizado en el DOM',
        handler: Picture.prototype.handleWebComponentModified,
      },
      {
        signal: WebComponentSignalType.REMOVED,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Confirmación de elemento de imagen eliminado del DOM',
        handler: Picture.prototype.handleWebComponentRemoved,
      },
      {
        signal: WebComponentSignalType.EVENT,
        type: DataType.EVENT_CONTEXT,
        schema: eventContextSchema,
        description: 'Evento de interacción capturado desde la imagen',
        handler: Picture.prototype.handleWebComponentEvent,
      },
      {
        signal: WebComponentSignalType.ERROR,
        type: DataType.ERROR,
        schema: errorSchema,
        description: 'Error emitido por la capacidad de componente web',
        handler: Picture.prototype.handleWebComponentError,
      },
      {
        signal: MaterialSignalType.RESOLVED,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Cualidades de Material Design 3 resueltas para el componente',
        handler: Picture.prototype.handleMaterialResolved,
      },
      {
        signal: MaterialSignalType.ERROR,
        type: DataType.ERROR,
        schema: errorSchema,
        description: 'Error emitido por la capacidad de Material Design 3',
        handler: Picture.prototype.handleMaterialError,
      },
      {
        signal: CssSignalType.MOUNTED,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Confirmación de hoja raíz de tokens CSS montada en el documento',
        handler: Picture.prototype.handleCssMounted,
      },
      {
        signal: CssSignalType.RESOLVED,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Cualidades de dominio traducidas a declaraciones y regla CSS',
        handler: Picture.prototype.handleCssResolved,
      },
      {
        signal: CssSignalType.APPLIED,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Confirmación de regla CSS aplicada a la imagen en el DOM',
        handler: Picture.prototype.handleCssApplied,
      },
      {
        signal: CssSignalType.REMOVED,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Confirmación de reglas CSS retiradas de la imagen en el DOM',
        handler: Picture.prototype.handleCssRemoved,
      },
      {
        signal: CssSignalType.ERROR,
        type: DataType.ERROR,
        schema: errorSchema,
        description: 'Error emitido por la capacidad de estilos CSS',
        handler: Picture.prototype.handleCssError,
      },
    ],
    outputs: [
      {
        signal: SignalType.CREATED,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Imagen creada y estilizada en el DOM',
      },
      {
        signal: SignalType.UPDATED,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Imagen actualizada en el DOM',
      },
      {
        signal: SignalType.REMOVED,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Imagen eliminada del DOM',
      },
      {
        signal: SignalType.EVENT,
        type: DataType.EVENT_CONTEXT,
        schema: eventContextSchema,
        description: 'Evento de interacción emitido desde la imagen',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR,
        schema: errorSchema,
        description: 'Error emitido durante la operación de la imagen',
      },
    ],
  };

  public constructor(id: string = Picture.__ID__) {
    super(id);
  }

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(Css),
      this.addToCatalog(Material),
      this.addToCatalog(WebComponent),
    ];
  }

  private handleUpdated(): void {
    const body = this.body as { source?: string } | undefined;
    const source = body?.source ?? this.id;
    if (body && source !== this.id) {
      body.source = this.id;
      this.handleSelfUpdated();
    }
  }

  private handleRender(signal: Signal): void {
    const {
      source,
      value,
    } = signal;
    const payload = this.extractPayload<Body>(value);
    this.updateDisposition({
      ...payload,
      isUpdating: false,
      isMounting: true,
      pendingCssMount: null,
      pendingMaterialResolve: null,
      pendingCssApplied: null,
      source,
    });
  }

  private handleUpdate(signal: Signal): void {
    const {
      source,
      value,
    } = signal;
    const payload = this.extractPayload<Body>(value);
    this.updateDisposition({
      ...this.body,
      ...payload,
      isUpdating: true,
      isMounting: true,
      pendingCssMount: null,
      pendingMaterialResolve: null,
      pendingCssApplied: null,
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

  private handleWebComponentRendered(signal: Signal): void {
    const payload = this.extractPayload<{ elementId?: string }>(signal?.value);
    const targetId = this.body?.elementId ?? this.id;
    if (!payload?.elementId || payload.elementId === targetId) {
      this.updateDisposition({
        isMounting: true,
        pendingCssMount: { timestamp: Date.now() },
        pendingMaterialResolve: null,
        pendingCssApplied: null,
        source: this.id,
      });
    }
  }

  private handleWebComponentModified(signal: Signal): void {
    const payload = this.extractPayload<{ elementId?: string }>(signal?.value);
    const targetId = this.body?.elementId ?? this.id;
    if (!payload?.elementId || payload.elementId === targetId) {
      this.updateDisposition({
        isMounting: true,
        pendingCssMount: { timestamp: Date.now() },
        pendingMaterialResolve: null,
        pendingCssApplied: null,
        source: this.id,
      });
    }
  }

  private handleCssMounted(): void {
    if (this.body?.isMounting && this.body?.elementId) {
      this.updateDisposition({
        isMounting: false,
        pendingCssMount: null,
        pendingMaterialResolve: { elementId: this.body.elementId, timestamp: Date.now() },
        pendingCssApplied: null,
        source: this.id,
      });
    }
  }

  private handleMaterialResolved(signal: Signal): void {
    const { value } = signal;
    const payload = this.extractPayload<ResolvedQualities & { component?: string; elementId?: string }>(value);
    const targetId = this.body?.elementId ?? this.id;
    const matchesComponent = !payload?.component || payload.component === __ID__;
    const matchesElement = !payload?.elementId || payload.elementId === targetId;
    if (matchesComponent && matchesElement) {
      const { qualities } = payload ?? {};
      const { elementId = this.id } = this.body ?? {};
      this.pulse(CssSignalType.RESOLVE, {
        elementId,
        qualities,
      });
    }
  }

  private handleCssResolved(signal: Signal): void {
    const { value } = signal;
    const payload = this.extractPayload<ResolvedResult>(value);
    const targetId = this.body?.elementId ?? this.id;
    if (!payload?.elementId || payload.elementId === targetId) {
      this.pulse(CssSignalType.APPLY, payload);
    }
  }

  private handleCssApplied(signal: Signal): void {
    const payload = this.extractPayload<{ elementId?: string }>(signal?.value);
    const targetId = this.body?.elementId ?? this.id;
    if (!payload?.elementId || payload.elementId === targetId) {
      const signalType = this.body?.isUpdating ? SignalType.UPDATED : SignalType.CREATED;
      this.updateDisposition({
        isUpdating: false,
        pendingCssMount: null,
        pendingMaterialResolve: null,
        pendingCssApplied: { signalType, timestamp: Date.now() },
        source: this.id,
      });
    }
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

  private createWebComponentPayload(): Record<string, unknown> {
    const {
      alt,
      content,
      elementId = this.id,
      events,
      height,
      parentTo,
      src,
      width,
    } = this.body ?? {};
    const containerElement = parentTo?.startsWith('#') ? parentTo : parentTo && `#${parentTo}`;
    const tag = content ? 'div' : DEFAULT_TAG;
    return {
      attributes: {
        ...(src && { src }),
        ...(alt && { alt }),
        ...(width && { width: String(width) }),
        ...(height && { height: String(height) }),
      },
      containerElement,
      content,
      elementId,
      events,
      tag,
    };
  }

  @onDispositionPresent<{ timestamp: number }>('pendingCssMount')
  private onCssMountRequested(): void {
    this.pulse(CssSignalType.MOUNT, {});
  }

  @onDispositionPresent<{ elementId: string; timestamp: number }>('pendingMaterialResolve')
  private onMaterialResolveRequested(payload: { elementId: string; timestamp: number }): void {
    const { qualities } = this.body ?? {};
    this.pulse(MaterialSignalType.RESOLVE, {
      component: __ID__,
      elementId: payload.elementId,
      qualities,
    });
  }

  @onDispositionPresent<{ signalType: string; timestamp: number }>('pendingCssApplied')
  private onCssAppliedEmitted(payload: { signalType: string; timestamp: number }): void {
    this.pulse(payload.signalType, this.body);
  }
}

export default Picture;

