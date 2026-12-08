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
  ACTION_ICONS_SVG,
  DEFAULT_INTENTION,
  DEFAULT_PURPOSE,
  DEFAULT_TYPE,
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

export class Action extends Uca<Body> {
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
        description: 'Continuar el flujo reactivo del control de acción tras actualizar su disposición',
        handler: Action.prototype.handleUpdated,
      },
      {
        signal: SignalType.RENDER,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Materializar el control de acción en el DOM aplicando su etiqueta y cualidades visuales',
        handler: Action.prototype.handleRender,
      },
      {
        signal: SignalType.UPDATE,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Actualizar la etiqueta, estado o cualidades visuales del control de acción',
        handler: Action.prototype.handleUpdate,
      },
      {
        signal: SignalType.REMOVE,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Eliminar el control de acción y sus estilos asociados del DOM',
        handler: Action.prototype.handleRemove,
      },
      {
        signal: WebComponentSignalType.RENDERED,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Confirmación de elemento de acción renderizado en el DOM',
        handler: Action.prototype.handleWebComponentRendered,
      },
      {
        signal: WebComponentSignalType.UPDATED,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Confirmación de elemento de acción actualizado en el DOM',
        handler: Action.prototype.handleWebComponentModified,
      },
      {
        signal: WebComponentSignalType.REMOVED,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Confirmación de elemento de acción eliminado del DOM',
        handler: Action.prototype.handleWebComponentRemoved,
      },
      {
        signal: WebComponentSignalType.EVENT,
        type: DataType.EVENT_CONTEXT,
        schema: eventContextSchema,
        description: 'Evento de interacción capturado desde el control de acción',
        handler: Action.prototype.handleWebComponentEvent,
      },
      {
        signal: WebComponentSignalType.ERROR,
        type: DataType.ERROR,
        schema: errorSchema,
        description: 'Error emitido por la capacidad de componente web',
        handler: Action.prototype.handleWebComponentError,
      },
      {
        signal: MaterialSignalType.RESOLVED,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Cualidades de Material Design 3 resueltas para el componente',
        handler: Action.prototype.handleMaterialResolved,
      },
      {
        signal: MaterialSignalType.ERROR,
        type: DataType.ERROR,
        schema: errorSchema,
        description: 'Error emitido por la capacidad de Material Design 3',
        handler: Action.prototype.handleMaterialError,
      },
      {
        signal: CssSignalType.MOUNTED,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Confirmación de hoja raíz de tokens CSS montada en el documento',
        handler: Action.prototype.handleCssMounted,
      },
      {
        signal: CssSignalType.RESOLVED,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Cualidades de dominio traducidas a declaraciones y regla CSS',
        handler: Action.prototype.handleCssResolved,
      },
      {
        signal: CssSignalType.APPLIED,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Confirmación de regla CSS aplicada al control de acción en el DOM',
        handler: Action.prototype.handleCssApplied,
      },
      {
        signal: CssSignalType.REMOVED,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Confirmación de reglas CSS retiradas del control de acción en el DOM',
        handler: Action.prototype.handleCssRemoved,
      },
      {
        signal: CssSignalType.ERROR,
        type: DataType.ERROR,
        schema: errorSchema,
        description: 'Error emitido por la capacidad de estilos CSS',
        handler: Action.prototype.handleCssError,
      },
    ],
    outputs: [
      {
        signal: SignalType.CREATED,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Control de acción creado y estilizado en el DOM',
      },
      {
        signal: SignalType.UPDATED,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Control de acción actualizado en el DOM',
      },
      {
        signal: SignalType.REMOVED,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Control de acción eliminado del DOM',
      },
      {
        signal: SignalType.EVENT,
        type: DataType.EVENT_CONTEXT,
        schema: eventContextSchema,
        description: 'Evento de interacción emitido desde el control de acción',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR,
        schema: errorSchema,
        description: 'Error emitido durante la operación del control de acción',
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
      action,
      content,
      disabled,
      elementId = this.id,
      events,
      icon,
      iconPosition = 'leading',
      label,
      parentTo,
      text,
      title,
      type = DEFAULT_TYPE,
    } = this.body ?? {};
    const containerElement = parentTo?.startsWith('#') ? parentTo : parentTo && `#${parentTo}`;
    const rawText = content || label || text || title || '';
    const iconSvg = this.resolveActionIconSvg(icon);
    const renderedContent = iconSvg
      ? iconPosition === 'trailing'
        ? `<span>${rawText}</span>${iconSvg}`
        : `${iconSvg}<span>${rawText}</span>`
      : rawText;
    return {
      attributes: {
        type,
        ...(action && {
          'data-action': action,
        }),
        ...(disabled && {
          disabled: 'disabled',
        }),
      },
      containerElement,
      content: renderedContent,
      elementId,
      events,
    };
  }

  private resolveActionIconSvg(name?: string): string | undefined {
    const key = name?.trim().toLowerCase();
    return key ? ACTION_ICONS_SVG[key] : undefined;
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
