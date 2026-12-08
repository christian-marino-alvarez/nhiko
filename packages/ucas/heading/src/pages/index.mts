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
  DEFAULT_IMPORTANCE,
  DEFAULT_INTENTION,
  DEFAULT_PURPOSE,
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

export class Heading extends Uca<Body> {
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
        description: 'Continuar el flujo reactivo del encabezado tras actualizar su disposición',
        handler: Heading.prototype.handleUpdated,
      },
      {
        signal: SignalType.RENDER,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Materializar el encabezado en el DOM aplicando su nivel e importancia semántica',
        handler: Heading.prototype.handleRender,
      },
      {
        signal: SignalType.UPDATE,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Actualizar el texto, nivel o cualidades visuales del encabezado',
        handler: Heading.prototype.handleUpdate,
      },
      {
        signal: SignalType.REMOVE,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Eliminar el encabezado y sus estilos asociados del DOM',
        handler: Heading.prototype.handleRemove,
      },
      {
        signal: WebComponentSignalType.RENDERED,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Confirmación de elemento de encabezado renderizado en el DOM',
        handler: Heading.prototype.handleWebComponentRendered,
      },
      {
        signal: WebComponentSignalType.UPDATED,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Confirmación de elemento de encabezado actualizado en el DOM',
        handler: Heading.prototype.handleWebComponentModified,
      },
      {
        signal: WebComponentSignalType.REMOVED,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Confirmación de elemento de encabezado eliminado del DOM',
        handler: Heading.prototype.handleWebComponentRemoved,
      },
      {
        signal: WebComponentSignalType.EVENT,
        type: DataType.EVENT_CONTEXT,
        schema: eventContextSchema,
        description: 'Evento de interacción capturado desde el encabezado',
        handler: Heading.prototype.handleWebComponentEvent,
      },
      {
        signal: WebComponentSignalType.ERROR,
        type: DataType.ERROR,
        schema: errorSchema,
        description: 'Error emitido por la capacidad de componente web',
        handler: Heading.prototype.handleWebComponentError,
      },
      {
        signal: MaterialSignalType.RESOLVED,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Cualidades de Material Design 3 resueltas para el componente',
        handler: Heading.prototype.handleMaterialResolved,
      },
      {
        signal: MaterialSignalType.ERROR,
        type: DataType.ERROR,
        schema: errorSchema,
        description: 'Error emitido por la capacidad de Material Design 3',
        handler: Heading.prototype.handleMaterialError,
      },
      {
        signal: CssSignalType.MOUNTED,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Confirmación de hoja raíz de tokens CSS montada en el documento',
        handler: Heading.prototype.handleCssMounted,
      },
      {
        signal: CssSignalType.RESOLVED,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Cualidades de dominio traducidas a declaraciones y regla CSS',
        handler: Heading.prototype.handleCssResolved,
      },
      {
        signal: CssSignalType.APPLIED,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Confirmación de regla CSS aplicada al encabezado en el DOM',
        handler: Heading.prototype.handleCssApplied,
      },
      {
        signal: CssSignalType.REMOVED,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Confirmación de reglas CSS retiradas del encabezado en el DOM',
        handler: Heading.prototype.handleCssRemoved,
      },
      {
        signal: CssSignalType.ERROR,
        type: DataType.ERROR,
        schema: errorSchema,
        description: 'Error emitido por la capacidad de estilos CSS',
        handler: Heading.prototype.handleCssError,
      },
    ],
    outputs: [
      {
        signal: SignalType.CREATED,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Encabezado creado y estilizado en el DOM',
      },
      {
        signal: SignalType.UPDATED,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Encabezado actualizado en el DOM',
      },
      {
        signal: SignalType.REMOVED,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Encabezado eliminado del DOM',
      },
      {
        signal: SignalType.EVENT,
        type: DataType.EVENT_CONTEXT,
        schema: eventContextSchema,
        description: 'Evento de interacción emitido desde el encabezado',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR,
        schema: errorSchema,
        description: 'Error emitido durante la operación del encabezado',
      },
    ],
  };

  public constructor(id: string = __ID__) {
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
      content,
      elementId = this.id,
      events,
      importance = DEFAULT_IMPORTANCE,
      label,
      parentTo,
      text,
      title,
    } = this.body ?? {};
    const containerElement = parentTo?.startsWith('#') ? parentTo : parentTo && `#${parentTo}`;
    return {
      attributes: {
        'aria-level': String(importance),
        role: 'heading',
      },
      containerElement,
      content: content || text || title || label,
      elementId,
      events,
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
