import { Capability, type Disposition, type Signal } from '@christian-marino-alvarez/uca-core';
import { SITE_CSS, SITE_STYLE_ELEMENT_ID } from '../constants.mts';
import { buildFullSiteHtml } from '../helpers.mts';
import { drawNebulaOrbFrame } from '../orb.mts';
import { bodySchema, renderedResultSchema, siteEventSchema, siteViewModelSchema } from '../schema.mts';
import {
  DataType,
  SignalType,
  type Body,
  type OrbState,
  type SiteEventAction,
  type SiteViewModel,
} from '../types.mts';

interface SiteViewRuntime {
  containerSelector?: string;
  orbState: OrbState;
  rafId?: number;
  clickHandler?: (event: Event) => void;
  submitHandler?: (event: Event) => void;
  boundContainer?: Element;
}

const SITE_VIEW_STATE = new WeakMap<SiteView, SiteViewRuntime>();

/** Leaf DOM capability rendering the official Nhiko website and O3 voice orb. */
export class SiteView extends Capability<Body> {
  static readonly __ID__ = 'site-view';
  static readonly AIM =
    'Renderizar y actualizar de forma declarativa la web oficial de Nhiko y el orbe O3 sobre el DOM del navegador';

  static override disposition: Disposition<Body> = {
    aim: { description: SiteView.AIM, body: {} },
    reactTo: [SignalType.RENDER, SignalType.UPDATE],
    inputs: [
      {
        signal: SignalType.RENDER,
        type: DataType.VIEW_MODEL,
        schema: siteViewModelSchema,
        description: 'Renderizar la vista completa de la web oficial de Nhiko',
        handler: SiteView.prototype.handleRender,
      },
      {
        signal: SignalType.UPDATE,
        type: DataType.VIEW_MODEL,
        schema: siteViewModelSchema,
        description: 'Actualizar la vista de la web oficial con el nuevo estado',
        handler: SiteView.prototype.handleUpdate,
      },
    ],
    outputs: [
      {
        signal: SignalType.RENDERED,
        type: DataType.RENDERED_RESULT,
        schema: renderedResultSchema,
        description: 'Confirmación de renderizado completado en el DOM',
      },
      {
        signal: SignalType.EVENT,
        type: DataType.EVENT,
        schema: siteEventSchema,
        description: 'Evento de interacción del usuario sobre la web oficial',
      },
    ],
  };

  constructor(id: string = SiteView.__ID__) {
    super(id);
  }

  private getRuntime(): SiteViewRuntime {
    let rt = SITE_VIEW_STATE.get(this);
    if (!rt) {
      rt = { orbState: 'speaking' };
      SITE_VIEW_STATE.set(this, rt);
    }
    return rt;
  }

  public override denervate(): void {
    const rt = SITE_VIEW_STATE.get(this);
    if (rt) {
      this.teardownRuntime(rt);
      SITE_VIEW_STATE.delete(this);
    }
    super.denervate();
  }

  private teardownRuntime(rt: SiteViewRuntime): void {
    if (rt.rafId !== undefined && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rt.rafId);
      rt.rafId = undefined;
    }
    if (rt.boundContainer && rt.clickHandler) {
      rt.boundContainer.removeEventListener('click', rt.clickHandler);
    }
    if (rt.boundContainer && rt.submitHandler) {
      rt.boundContainer.removeEventListener('submit', rt.submitHandler);
    }
    rt.boundContainer = undefined;
    rt.clickHandler = undefined;
    rt.submitHandler = undefined;
  }

  private handleRender(signal: Signal): void {
    const parsed = siteViewModelSchema.safeParse(this.extractPayload(signal.value));
    if (parsed.success) {
      this.applyViewModel(parsed.data);
      this.pulse(SignalType.RENDERED, {
        containerSelector: parsed.data.containerSelector,
        view: parsed.data.view,
        language: parsed.data.language,
      });
    }
  }

  private handleUpdate(signal: Signal): void {
    const parsed = siteViewModelSchema.safeParse(this.extractPayload(signal.value));
    if (parsed.success) {
      this.applyViewModel(parsed.data);
      this.pulse(SignalType.RENDERED, {
        containerSelector: parsed.data.containerSelector,
        view: parsed.data.view,
        language: parsed.data.language,
      });
    }
  }

  private applyViewModel(model: SiteViewModel): void {
    this.ensureStylesMounted();
    this.syncDocumentRoute(model);
    const rt = this.getRuntime();
    rt.orbState = model.orbState;
    rt.containerSelector = model.containerSelector;

    const container =
      typeof document !== 'undefined'
        ? document.querySelector(model.containerSelector)
        : null;
    if (container) {
      const html = buildFullSiteHtml(model);
      container.innerHTML = html;
      this.ensureClickDelegation(rt, container);
      this.ensureOrbAnimationLoop(rt);
    }
  }

  private ensureStylesMounted(): void {
    const existing =
      typeof document !== 'undefined'
        ? document.getElementById(SITE_STYLE_ELEMENT_ID)
        : null;
    if (typeof document !== 'undefined' && !existing) {
      const styleEl = document.createElement('style');
      styleEl.id = SITE_STYLE_ELEMENT_ID;
      styleEl.textContent = SITE_CSS;
      document.head.appendChild(styleEl);
    }
  }

  private syncDocumentRoute(model: SiteViewModel): void {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = model.language;
    }
    const targetPath = model.view === 'privacy' ? '/privacy' : '/';
    const canReplace =
      typeof window !== 'undefined' &&
      typeof window.history?.replaceState === 'function' &&
      window.location.pathname !== targetPath;
    if (canReplace) {
      window.history.replaceState(null, '', targetPath);
    }
  }

  private ensureClickDelegation(rt: SiteViewRuntime, container: Element): void {
    if (rt.boundContainer !== container) {
      this.unbindClickListener(rt);
      const clickHandler = (event: Event): void => {
        this.handleDomClick(event);
      };
      const submitHandler = (event: Event): void => {
        this.handleDomSubmit(event);
      };
      container.addEventListener('click', clickHandler);
      container.addEventListener('submit', submitHandler);
      rt.boundContainer = container;
      rt.clickHandler = clickHandler;
      rt.submitHandler = submitHandler;
    }
  }

  private unbindClickListener(rt: SiteViewRuntime): void {
    if (rt.boundContainer && rt.clickHandler) {
      rt.boundContainer.removeEventListener('click', rt.clickHandler);
    }
    if (rt.boundContainer && rt.submitHandler) {
      rt.boundContainer.removeEventListener('submit', rt.submitHandler);
    }
  }

  private handleDomSubmit(event: Event): void {
    const rawTarget = event.target;
    const isSiteForm =
      rawTarget instanceof HTMLFormElement &&
      rawTarget.matches('[data-site-form]');
    if (isSiteForm) {
      event.preventDefault();
      this.dispatchActionFromElement(rawTarget);
    }
  }

  private handleDomClick(event: Event): void {
    const rawTarget = event.target;
    const actionEl =
      rawTarget instanceof Element
        ? rawTarget.closest('[data-site-action]')
        : null;
    if (actionEl && !(actionEl instanceof HTMLFormElement)) {
      this.dispatchActionFromElement(actionEl);
    }
  }

  private readFormInputValue(actionRaw: string): string | undefined {
    let inputId: string | undefined;
    switch (actionRaw) {
      case 'beta-sign-in': {
        inputId = 'nhiko-beta-invite-input';
        break;
      }
      case 'join-waitlist': {
        inputId = 'nhiko-waitlist-email-input';
        break;
      }
      default: {
        break;
      }
    }
    const inputEl =
      inputId && typeof document !== 'undefined'
        ? document.getElementById(inputId)
        : null;
    return inputEl instanceof HTMLInputElement ? inputEl.value : undefined;
  }

  private dispatchActionFromElement(el: Element): void {
    const actionRaw = el.getAttribute('data-site-action') ?? '';
    const valueAttr =
      this.readFormInputValue(actionRaw) ??
      el.getAttribute('data-site-value') ??
      undefined;
    const numericAttr = el.getAttribute('data-site-numeric');
    const numericValue = numericAttr !== null ? Number(numericAttr) : undefined;
    const parsed = siteEventSchema.safeParse({
      action: actionRaw as SiteEventAction,
      value: valueAttr,
      numericValue,
    });
    if (parsed.success) {
      this.pulse(SignalType.EVENT, parsed.data);
    }
  }

  private ensureOrbAnimationLoop(rt: SiteViewRuntime): void {
    if (rt.rafId === undefined && typeof requestAnimationFrame === 'function') {
      const tick = (timeMs: number): void => {
        const currentRt = SITE_VIEW_STATE.get(this);
        if (currentRt) {
          this.renderActiveOrbCanvases(currentRt, timeMs);
          currentRt.rafId = requestAnimationFrame(tick);
        }
      };
      rt.rafId = requestAnimationFrame(tick);
    }
  }

  private renderActiveOrbCanvases(rt: SiteViewRuntime, timeMs: number): void {
    if (typeof document !== 'undefined') {
      const canvases = document.querySelectorAll('canvas[data-nhiko-orb="true"]');
      canvases.forEach((node) => {
        if (node instanceof HTMLCanvasElement) {
          drawNebulaOrbFrame(node, rt.orbState, timeMs);
        }
      });
    }
  }
}

export { SignalType, DataType } from '../types.mts';
export { bodySchema };
