import {
  Capability,
  type Disposition,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import {
  AIM,
  DEFAULT_EVENTS,
  DEFAULT_TAG,
  ELEMENT_TAGS,
  INPUT_TAG,
  TAG_PREFIX,
  __ID__,
} from '../constants.mts';
import {
  errorSchema,
  eventContextSchema,
  removePayloadSchema,
  removedResultSchema,
  renderPayloadSchema,
  renderedResultSchema,
  updatePayloadSchema,
  updatedResultSchema,
} from '../schema.mts';
import {
  DataType,
  SignalType,
  type Body,
  type ManagedElement,
  type RemovePayload,
  type RenderPayload,
  type UpdatePayload,
} from '../types.mts';

interface ElementOptions {
  delegate: boolean;
  preserveFocus: boolean;
}

interface FocusSnapshot {
  activeId: string;
  selStart: number | null;
  selEnd: number | null;
}

const ELEMENT_OPTIONS = new WeakMap<Element, ElementOptions>();

function extractElementDataset(
  element: Element,
): Record<string, string> | undefined {
  const result: Record<string, string> = {};
  const entries =
    element instanceof HTMLElement ? Object.entries(element.dataset) : [];
  let hasEntries = false;
  for (const [key, val] of entries) {
    if (val !== undefined) {
      result[key] = val;
      hasEntries = true;
    }
  }
  return hasEntries ? result : undefined;
}

function readFormControlValue(control: Element): string {
  let value = '';
  if (control instanceof HTMLInputElement && control.type === 'checkbox') {
    value = String(control.checked);
  } else if (
    control instanceof HTMLInputElement ||
    control instanceof HTMLSelectElement ||
    control instanceof HTMLTextAreaElement
  ) {
    value = control.value;
  }
  return value;
}

function collectFormScopeValues(
  matched: Element,
): Record<string, string> | undefined {
  const formScope = matched.closest('[data-form-scope]');
  const nodeList = formScope
    ? formScope.querySelectorAll('input, textarea, select')
    : null;
  const controls = nodeList ? Array.from(nodeList) : [];
  const values: Record<string, string> = {};
  let hasValues = false;
  for (const control of controls) {
    const fieldKey = control.getAttribute('name') || control.id;
    if (fieldKey) {
      values[fieldKey] = readFormControlValue(control);
      hasValues = true;
    }
  }
  return hasValues ? values : undefined;
}

function extractControlState(matched: Element): {
  value?: unknown;
  checked?: boolean;
} {
  let result: { value?: unknown; checked?: boolean } = {};
  if (matched instanceof HTMLInputElement) {
    result = {
      checked: matched.checked,
      value: matched.value,
    };
  } else if (
    matched instanceof HTMLSelectElement ||
    matched instanceof HTMLTextAreaElement
  ) {
    result = {
      value: matched.value,
    };
  }
  return result;
}

function captureActiveControlState(
  element: HTMLElement,
  preserveFocus: boolean,
): FocusSnapshot | null {
  let result: FocusSnapshot | null = null;
  const active = document.activeElement;
  const isTextControl =
    active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement;
  if (preserveFocus && isTextControl && active.id && element.contains(active)) {
    result = {
      activeId: active.id,
      selEnd: active.selectionEnd,
      selStart: active.selectionStart,
    };
  }
  return result;
}

function applySelectionRange(
  input: HTMLInputElement | HTMLTextAreaElement,
  selStart: number | null,
  selEnd: number | null,
): void {
  if (selStart !== null && selEnd !== null) {
    try {
      input.setSelectionRange(selStart, selEnd);
    } catch {
      // Input types such as date, time, or checkbox do not support setSelectionRange
    }
  }
}

function restoreActiveControlState(
  element: HTMLElement,
  snapshot: FocusSnapshot | null,
): void {
  const candidate = snapshot ? document.getElementById(snapshot.activeId) : null;
  const isValidTarget =
    candidate instanceof HTMLInputElement ||
    candidate instanceof HTMLTextAreaElement;
  if (snapshot && isValidTarget && element.contains(candidate)) {
    candidate.focus();
    applySelectionRange(candidate, snapshot.selStart, snapshot.selEnd);
  }
}

function resolveDelegatedActionElement(
  element: HTMLElement,
  event: Event,
): Element | null {
  let result: Element | null = null;
  const rawTarget = event.target instanceof Element ? event.target : null;
  const matched = rawTarget ? rawTarget.closest('[data-action]') : null;
  if (matched && element.contains(matched)) {
    result = matched;
  }
  return result;
}

export class WebComponent extends Capability<Body> {
  public static readonly __ID__: string = __ID__;
  public static readonly AIM: string = AIM;

  public static override disposition: Disposition<Body> = {
    aim: {
      description: WebComponent.AIM,
    },
    reactTo: WebComponent.resolveReactTo(),
    inputs: [
      {
        signal: SignalType.RENDER,
        type: DataType.RENDER_PAYLOAD,
        schema: renderPayloadSchema,
        description:
          'Renderizar o actualizar idempotentemente un elemento en el Light DOM',
        handler: WebComponent.prototype.handleRender,
      },
      {
        signal: SignalType.UPDATE,
        type: DataType.UPDATE_PAYLOAD,
        schema: updatePayloadSchema,
        description:
          'Actualizar atributos, contenido y escuchadores de eventos de un elemento existente',
        handler: WebComponent.prototype.handleUpdate,
      },
      {
        signal: SignalType.REMOVE,
        type: DataType.REMOVE_PAYLOAD,
        schema: removePayloadSchema,
        description:
          'Eliminar un elemento del DOM y abortar sus escuchadores de eventos',
        handler: WebComponent.prototype.handleRemove,
      },
    ],
    outputs: [
      {
        signal: SignalType.RENDERED,
        type: DataType.RENDERED_RESULT,
        schema: renderedResultSchema,
        description: 'Confirmación de elemento renderizado en el DOM',
      },
      {
        signal: SignalType.UPDATED,
        type: DataType.UPDATED_RESULT,
        schema: updatedResultSchema,
        description: 'Confirmación de elemento actualizado en el DOM',
      },
      {
        signal: SignalType.REMOVED,
        type: DataType.REMOVED_RESULT,
        schema: removedResultSchema,
        description: 'Confirmación de elemento eliminado del DOM',
      },
      {
        signal: SignalType.EVENT,
        type: DataType.EVENT_CONTEXT,
        schema: eventContextSchema,
        description:
          'Evento de interacción del usuario capturado y delegado desde el DOM',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.UNKNOWN,
        schema: errorSchema,
        description: 'Notificación de error durante la operación en el DOM',
      },
    ],
  };

  private static resolveReactTo(): string[] {
    return typeof document === 'undefined'
      ? []
      : [SignalType.RENDER, SignalType.UPDATE, SignalType.REMOVE];
  }

  public constructor(id: string = __ID__) {
    super(id);
  }

  private handleRender(signal: Signal): void {
    const {
      source,
      value,
    } = signal;
    const payload = this.extractPayload<RenderPayload>(value);
    const tagName = this.registerCustomTag(payload, source);
    const element = this.mountElement(payload, tagName);
    this.saveElementOptions(element, payload, false);
    this.applyElementState(element, payload);
    this.bindElementEvents(element, payload, DEFAULT_EVENTS);
    this.emitRenderOutcome(element, payload);
  }

  private handleUpdate(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<UpdatePayload>(value);
    const {
      context,
      elementId = this.id,
    } = payload ?? {};
    const element = this.findElement(elementId);
    if (element) {
      this.saveElementOptions(element, payload, true);
      this.applyElementState(element, payload);
      this.bindElementEvents(element, payload);
      this.pulse(SignalType.UPDATED, {
        context,
        elementId,
        updated: true,
      });
    }
  }

  private handleRemove(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<RemovePayload>(value);
    const {
      context,
      elementId = this.id,
    } = payload ?? {};
    const element = this.findElement(elementId);
    if (element) {
      element.abortController?.abort();
      ELEMENT_OPTIONS.delete(element);
      element.remove();
      this.pulse(SignalType.REMOVED, {
        context,
        elementId,
        removed: true,
      });
    }
  }

  private saveElementOptions(
    element: HTMLElement | null,
    payload: RenderPayload | UpdatePayload | undefined,
    preserveExisting: boolean,
  ): void {
    if (element) {
      const prev = preserveExisting ? ELEMENT_OPTIONS.get(element) : undefined;
      const delegate = payload?.delegate ?? prev?.delegate ?? false;
      const preserveFocus =
        payload?.preserveFocus ?? prev?.preserveFocus ?? false;
      ELEMENT_OPTIONS.set(element, {
        delegate,
        preserveFocus,
      });
    }
  }

  private registerCustomTag(payload?: RenderPayload, source?: string): string {
    const {
      tag,
    } = payload ?? {};
    const origin = source && source !== __ID__ ? source : this.id;
    const suffix = origin
      .split(':')
      .filter((part) => part && part !== __ID__)
      .pop();
    const [ucaType] = (suffix ?? '').split('@');
    const resolvedTag =
      tag ??
      (ucaType
        ? ELEMENT_TAGS[ucaType] ?? `${TAG_PREFIX}${ucaType}`
        : DEFAULT_TAG);
    if (
      typeof customElements !== 'undefined' &&
      resolvedTag.includes('-') &&
      !customElements.get(resolvedTag)
    ) {
      customElements.define(resolvedTag, class extends HTMLElement {});
    }
    return resolvedTag;
  }

  private mountElement(
    payload: RenderPayload | undefined,
    tagName: string,
  ): ManagedElement | null {
    const {
      containerElement,
      elementId = this.id,
    } = payload ?? {};
    const existing =
      elementId === 'body' ? document.body : document.getElementById(elementId);
    const container =
      containerElement === 'body' || containerElement === '#body'
        ? document.body
        : containerElement
          ? document.querySelector(containerElement)
          : null;
    const element =
      existing ?? (container ? document.createElement(tagName) : null);
    if (element && !existing && container) {
      element.id = elementId;
      container.appendChild(element);
    }
    return element as ManagedElement | null;
  }

  private applyElementState(
    element: HTMLElement | null,
    payload?: RenderPayload | UpdatePayload,
  ): void {
    if (element) {
      const {
        attributes,
        content,
      } = payload ?? {};
      this.applyElementAttributes(element, attributes);
      this.applyContentIfPresent(element, content);
    }
  }

  private applyElementAttributes(
    element: HTMLElement,
    attributes?: Record<string, string>,
  ): void {
    const {
      disabled,
      max,
      value,
    } = attributes ?? {};
    if (disabled === undefined && element.hasAttribute('disabled')) {
      element.removeAttribute('disabled');
    }
    const entries = Object.entries(attributes ?? {});
    entries.forEach(([name, attribute]) => {
      element.setAttribute(name, attribute);
    });
    if (value === undefined && element.tagName === 'PROGRESS') {
      element.removeAttribute('value');
    }
    if (value !== undefined && element.tagName === 'PROGRESS') {
      (element as HTMLProgressElement).value = Number(value);
    }
    if (max !== undefined && element.tagName === 'PROGRESS') {
      (element as HTMLProgressElement).max = Number(max);
    }
    if (value !== undefined && element.tagName === INPUT_TAG) {
      (element as HTMLInputElement).value = value;
    }
  }

  private applyContentIfPresent(element: HTMLElement, content?: string): void {
    if (content !== undefined) {
      const options = ELEMENT_OPTIONS.get(element);
      const preserveFocus = Boolean(options?.preserveFocus);
      const snapshot = captureActiveControlState(element, preserveFocus);
      element.innerHTML = content;
      restoreActiveControlState(element, snapshot);
    }
  }

  private bindElementEvents(
    element: ManagedElement | null,
    payload?: RenderPayload | UpdatePayload,
    fallbackEvents?: readonly string[],
  ): void {
    const {
      context,
      elementId = this.id,
      events = fallbackEvents,
    } = payload ?? {};
    if (element && events) {
      element.abortController?.abort();
      const controller = new AbortController();
      element.abortController = controller;
      events.forEach((eventName) => {
        element.addEventListener(
          eventName,
          (event: Event) => {
            this.dispatchDomEvent(element, elementId, eventName, event, context);
          },
          {
            signal: controller.signal,
          },
        );
      });
    }
  }

  private dispatchDomEvent(
    element: HTMLElement,
    rootElementId: string,
    eventName: string,
    event: Event,
    context?: unknown,
  ): void {
    const options = ELEMENT_OPTIONS.get(element);
    const isDelegated = Boolean(options?.delegate);
    if (isDelegated) {
      this.handleDelegatedEvent(element, rootElementId, eventName, event, context);
    } else {
      this.handleDirectEvent(element, rootElementId, eventName, event, context);
    }
  }

  private handleDelegatedEvent(
    element: HTMLElement,
    rootElementId: string,
    eventName: string,
    event: Event,
    context?: unknown,
  ): void {
    const matched = resolveDelegatedActionElement(element, event);
    if (matched) {
      this.emitDelegatedDomEvent(
        rootElementId,
        eventName,
        event,
        matched,
        context,
      );
    }
  }

  private handleDirectEvent(
    element: HTMLElement,
    rootElementId: string,
    eventName: string,
    event: Event,
    context?: unknown,
  ): void {
    if (this.isDirectEventTarget(element, event)) {
      this.emitDomEvent(rootElementId, eventName, event, context);
    }
  }

  private isDirectEventTarget(element: HTMLElement, event: Event): boolean {
    const {
      target,
    } = event;
    const eventTarget = target as HTMLElement | null;
    const resolved =
      eventTarget?.closest?.('[data-action], [id]') ?? eventTarget;
    return !resolved || resolved === element;
  }

  private emitRenderOutcome(
    element: HTMLElement | null,
    payload?: RenderPayload,
  ): void {
    const {
      containerElement,
      context,
      elementId = this.id,
    } = payload ?? {};
    if (element) {
      this.pulse(SignalType.RENDERED, {
        context,
        elementId,
        tag: element.tagName.toLowerCase(),
      });
    } else {
      this.pulse(SignalType.ERROR, {
        containerElement,
        error: `Contenedor de renderizado no encontrado: ${containerElement}`,
      });
    }
  }

  private findElement(elementId: string): ManagedElement | null {
    const target =
      elementId === 'body' ? document.body : document.getElementById(elementId);
    return target as ManagedElement | null;
  }

  private emitDomEvent(
    rootElementId: string,
    eventName: string,
    event: Event,
    context?: unknown,
  ): void {
    const {
      detail,
      target,
    } = event as CustomEvent;
    const eventTarget = target as HTMLElement | null;
    const resolved =
      eventTarget?.closest?.('[data-action], [id]') ?? eventTarget;
    const {
      checked,
      value,
    } = ((eventTarget ?? resolved) as HTMLInputElement | null) ?? {};
    this.pulse(SignalType.EVENT, {
      action: resolved?.getAttribute?.('data-action') ?? eventName,
      checked,
      context,
      detail,
      elementId: resolved?.id || rootElementId,
      event: eventName,
      value,
    });
  }

  private emitDelegatedDomEvent(
    rootElementId: string,
    eventName: string,
    event: Event,
    matched: Element,
    context?: unknown,
  ): void {
    const {
      detail,
    } = event as CustomEvent;
    const attrAction = matched.getAttribute('data-action');
    const action = attrAction || eventName;
    const dataset = extractElementDataset(matched);
    const isSelfTarget = event.target === matched;
    const formValues = collectFormScopeValues(matched);
    const controlState = extractControlState(matched);
    const elementId = matched.id || rootElementId;
    this.pulse(SignalType.EVENT, {
      action,
      checked: controlState.checked,
      context,
      dataset,
      detail,
      elementId,
      event: eventName,
      formValues,
      isSelfTarget,
      rootElementId,
      value: controlState.value,
    });
  }
}

