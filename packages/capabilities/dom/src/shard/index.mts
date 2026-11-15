import {
  onDispositionChanged,
  type Disposition,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import { onStorageChanged } from '@nhiko/capability-communication/decorators';
import {
  SignalType as CommunicationSignalType,
  DataType as CommunicationDataType,
} from '@nhiko/capability-communication/types';
import { Dom } from '../base.mts';
import {
  SignalType,
  DataType,
  type DomBody,
  type ClickInput,
  type FillInput,
  type SelectInput,
  type FilterInput,
  type PageActionCatalog,
  type PageActionItem,
  type DomPendingAssistantAction,
} from '../types.mts';
import {
  clickInputSchema,
  fillInputSchema,
  selectInputSchema,
  filterInputSchema,
  inspectInputSchema,
  scrollInputSchema,
  buildDomCatalogSignature,
  parseDomAssistantCall,
} from '../schema.mts';
import { DEFAULT_DOM_BODY } from '../constants.mts';

/**
 * Shard DOM Capability (`@nhiko/capability-dom/shard`).
 * Ejecuta acciones directamente sobre el DOM vivo de la página web desde el Content Script (shard)
 * y sincroniza el catálogo de acciones e interacciones vía Session Storage (Communication).
 */
export class ShardDom extends Dom {
  static override readonly __ID__: string = 'shard-dom';
  static override readonly AIM =
    'Interactuar directamente con el DOM vivo de la página web desde el Content Script';

  static override disposition: Disposition<DomBody> = {
    aim: {
      description: ShardDom.AIM,
      body: DEFAULT_DOM_BODY,
    },
    reactTo: [
      SignalType.CLICK,
      SignalType.FILL,
      SignalType.SELECT,
      SignalType.FILTER,
      SignalType.INSPECT,
      SignalType.SCROLL,
      CommunicationSignalType.CHANGED,
    ],
    inputs: [
      {
        signal: CommunicationSignalType.CHANGED,
        type: CommunicationDataType.CHANGED_PAYLOAD,
        description: 'Recibir llamadas de herramientas de asistente desde Session Storage',
        handler: ShardDom.prototype.handleCommunicationChanged,
      },
      {
        signal: SignalType.CLICK,
        type: DataType.CLICK,
        schema: clickInputSchema,
        description: 'Hacer clic en un elemento del DOM vivo',
        handler: ShardDom.prototype.handleClick,
      },
      {
        signal: SignalType.FILL,
        type: DataType.FILL,
        schema: fillInputSchema,
        description: 'Rellenar un campo de entrada en el DOM vivo',
        handler: ShardDom.prototype.handleFill,
      },
      {
        signal: SignalType.SELECT,
        type: DataType.SELECT,
        schema: selectInputSchema,
        description: 'Seleccionar una opción en un desplegable del DOM vivo',
        handler: ShardDom.prototype.handleSelect,
      },
      {
        signal: SignalType.FILTER,
        type: DataType.FILTER,
        schema: filterInputSchema,
        description: 'Aplicar criterios de filtrado inmobiliario en la página activa',
        handler: ShardDom.prototype.handleFilter,
      },
      {
        signal: SignalType.INSPECT,
        type: DataType.INSPECT,
        schema: inspectInputSchema,
        description: 'Inspeccionar el DOM vivo y extraer catálogo de acciones',
        handler: ShardDom.prototype.handleInspect,
      },
      {
        signal: SignalType.SCROLL,
        type: DataType.SCROLL,
        schema: scrollInputSchema,
        description: 'Desplazar la página web',
        handler: ShardDom.prototype.handleScroll,
      },
    ],
    outputs: [
      { signal: SignalType.CLICKED, type: DataType.CLICKED },
      { signal: SignalType.FILLED, type: DataType.FILLED },
      { signal: SignalType.SELECTED, type: DataType.SELECTED },
      { signal: SignalType.FILTERED, type: DataType.FILTERED },
      { signal: SignalType.INSPECTED, type: DataType.INSPECTED },
      { signal: SignalType.SCROLLED, type: DataType.SCROLLED },
      { signal: SignalType.ACTIONS, type: DataType.ACTIONS },
      { signal: SignalType.ERROR, type: DataType.ERROR },
      { signal: CommunicationSignalType.SET, type: CommunicationDataType.SET_PAYLOAD },
    ],
  };

  constructor(id: string = ShardDom.__ID__) {
    super(id);
  }

  protected override async onInnervated(): Promise<void> {
    await super.onInnervated();
    console.log('[ShardDom] 🧩 Capability ShardDom innervada en Content Script');
    this.observeDomAndIndex();
  }

  private observeDomAndIndex(): void {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    // Indexación diferida para dar tiempo a frameworks SPA a hidratar el DOM
    const triggerIndex = () => {
      setTimeout(() => {
        this.extractAndPublishCatalog();
      }, 1000);
    };

    if (document.readyState === 'complete') {
      triggerIndex();
    } else {
      window.addEventListener('load', triggerIndex, { once: true });
    }

    // Observador de mutaciones para detectar cambios de vista en SPAs
    let mutationTimer: ReturnType<typeof setTimeout> | undefined;
    const observer = new MutationObserver(() => {
      clearTimeout(mutationTimer);
      mutationTimer = setTimeout(() => {
        this.extractAndPublishCatalog();
      }, 1500);
    });

    observer.observe(document.body || document.documentElement, {
      childList: true,
      subtree: true,
    });
  }

  private handleCommunicationChanged(signal: Signal): void {
    this.handleAssistantCallFromStorage(signal as any);
  }

  @onStorageChanged<Record<string, unknown>>('assistant.call')
  private handleAssistantCallFromStorage(signal: Signal<Record<string, unknown>>): void {
    const parsed = parseDomAssistantCall(signal?.value);
    const isNewCall =
      Boolean(parsed) &&
      (!parsed?.callId || parsed.callId !== this.body?.lastProcessedCallId);

    if (parsed && isNewCall) {
      console.log('[ShardDom] 📥 Recibida llamada DOM en Content Script:', parsed.toolName, parsed.payload);
      this.updateDisposition({
        ...(parsed.callId ? { lastProcessedCallId: parsed.callId } : {}),
        pendingAssistantAction: {
          verb: parsed.verb,
          payload: parsed.payload,
          sequenceId: (this.body?.pendingAssistantAction?.sequenceId ?? 0) + 1,
        },
      });
    }
  }

  @onDispositionChanged<DomPendingAssistantAction | undefined>('pendingAssistantAction')
  private onPendingAssistantActionChanged(action: DomPendingAssistantAction | undefined): void {
    if (action) {
      if (action.verb === 'click') {
        this.executeClick(action.payload as ClickInput);
      } else if (action.verb === 'fill') {
        this.executeFill(action.payload as FillInput);
      } else if (action.verb === 'select') {
        this.executeSelect(action.payload as SelectInput);
      } else if (action.verb === 'filter') {
        this.executeFilter(action.payload as FilterInput);
      } else if (action.verb === 'inspect') {
        this.executeInspect();
      } else if (action.verb === 'scroll') {
        const amount =
          (typeof action.payload.amount === 'number' ? action.payload.amount : 400) *
          (action.payload.direction === 'up' ? -1 : 1);
        window.scrollBy({ top: amount, behavior: 'smooth' });
        this.pulse(SignalType.SCROLLED, {
          direction: action.payload.direction === 'up' ? 'up' : 'down',
          amount: Math.abs(amount),
        });
      }
    }
  }

  private handleClick(signal: Signal): void {
    const input = signal.value as ClickInput;
    if (input) this.executeClick(input);
  }

  private executeClick(input: ClickInput): void {
    try {
      const normalizedTarget = (input.text || '').trim().toLowerCase();
      let targetEl: HTMLElement | null = null;

      if (input.selector) {
        targetEl = document.querySelector<HTMLElement>(input.selector);
      }

      if (!targetEl && normalizedTarget) {
        const candidates = Array.from(
          document.querySelectorAll<HTMLElement>(
            'button, a, [role="button"], [role="tab"], input[type="button"], input[type="submit"], [data-testid*="filter"], [class*="chip"], [class*="badge"], [class*="tag"]'
          )
        );
        for (const el of candidates) {
          const txt = (el.textContent || el.innerText || '').trim().toLowerCase();
          if (txt === normalizedTarget || txt.includes(normalizedTarget)) {
            targetEl = el;
            break;
          }
        }
      }

      if (targetEl) {
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        targetEl.click();
        console.log('[ShardDom] 🖱️ Clic ejecutado con éxito en:', targetEl.tagName, targetEl.textContent?.trim().slice(0, 50));
        this.pulse(SignalType.CLICKED, {
          success: true,
          elementText: targetEl.textContent?.trim().slice(0, 100),
          tag: targetEl.tagName,
          timestamp: Date.now(),
        });
      } else {
        console.warn('[ShardDom] ⚠️ Elemento para clic no encontrado:', input);
      }
    } catch (err) {
      console.error('[ShardDom] ❌ Error al ejecutar clic:', err);
    }
  }

  private handleFill(signal: Signal): void {
    const input = signal.value as FillInput;
    if (input) this.executeFill(input);
  }

  private executeFill(input: FillInput): void {
    if (!input || !input.value) return;

    try {
      let targetEl: HTMLInputElement | HTMLTextAreaElement | null = null;

      if (input.selector) {
        targetEl = document.querySelector<HTMLInputElement | HTMLTextAreaElement>(input.selector);
      }

      if (!targetEl && input.placeholder) {
        const pNorm = input.placeholder.trim().toLowerCase();
        targetEl = document.querySelector<HTMLInputElement>(
          `input[placeholder*="${pNorm}" i], textarea[placeholder*="${pNorm}" i]`
        );
      }

      if (!targetEl) {
        targetEl = document.querySelector<HTMLInputElement>(
          'input[type="text"], input[type="search"], input:not([type]), textarea'
        );
      }

      if (targetEl) {
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        targetEl.focus();

        // Compatibilidad con React/Vue: redefinición de descriptor
        const nativeSetter = Object.getOwnPropertyDescriptor(
          window.HTMLInputElement.prototype,
          'value'
        )?.set;
        if (nativeSetter) {
          nativeSetter.call(targetEl, input.value);
        } else {
          targetEl.value = input.value;
        }

        targetEl.dispatchEvent(new Event('input', { bubbles: true }));
        targetEl.dispatchEvent(new Event('change', { bubbles: true }));

        console.log('[ShardDom] ✍️ Input rellenado con éxito:', input.value);
        this.pulse(SignalType.FILLED, {
          success: true,
          field: targetEl.name || targetEl.placeholder || targetEl.id,
          valueSet: input.value,
          timestamp: Date.now(),
        });
      } else {
        console.warn('[ShardDom] ⚠️ Campo de entrada no encontrado:', input);
      }
    } catch (err) {
      console.error('[ShardDom] ❌ Error al rellenar campo:', err);
    }
  }

  private handleSelect(signal: Signal): void {
    const input = signal.value as SelectInput;
    if (input) this.executeSelect(input);
  }

  private executeSelect(input: SelectInput): void {
    if (!input || !input.value) return;

    try {
      const selectEl = input.selector
        ? document.querySelector<HTMLSelectElement>(input.selector)
        : document.querySelector<HTMLSelectElement>('select');

      if (selectEl) {
        selectEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        const valNorm = input.value.trim().toLowerCase();
        for (let i = 0; i < selectEl.options.length; i++) {
          const opt = selectEl.options[i];
          if (
            opt.value.toLowerCase() === valNorm ||
            opt.text.toLowerCase().includes(valNorm)
          ) {
            selectEl.selectedIndex = i;
            selectEl.dispatchEvent(new Event('change', { bubbles: true }));
            this.pulse(SignalType.SELECTED, {
              success: true,
              value: opt.value,
              text: opt.text,
              timestamp: Date.now(),
            });
            return;
          }
        }
      }
    } catch (err) {
      console.error('[ShardDom] ❌ Error en select:', err);
    }
  }

  private handleFilter(signal: Signal): void {
    const input = signal.value as FilterInput;
    if (input) this.executeFilter(input);
  }

  private executeFilter(input: FilterInput): void {
    console.log('[ShardDom] 🎯 Aplicando filtros en página viva:', input);
    if (input.location) {
      this.executeFill({ value: input.location, placeholder: 'buscar' });
    }
    if (input.propertyType) {
      this.executeClick({ text: input.propertyType });
    }
  }

  private handleInspect(_signal: Signal): void {
    this.executeInspect();
  }

  private executeInspect(): void {
    this.extractAndPublishCatalog();
  }

  private handleScroll(signal: Signal): void {
    const input = signal.value as { direction?: 'up' | 'down'; amount?: number };
    const amount = (input?.amount ?? 400) * (input?.direction === 'up' ? -1 : 1);
    window.scrollBy({ top: amount, behavior: 'smooth' });
    this.pulse(SignalType.SCROLLED, { direction: input?.direction ?? 'down', amount: Math.abs(amount) });
  }

  private extractAndPublishCatalog(): void {
    try {
      const url = window.location.href;
      if (!url.startsWith('http://') && !url.startsWith('https://')) return;

      const title = document.title;
      const clickable: string[] = [];
      const fillable: string[] = [];
      const actions: PageActionItem[] = [];

      // Extraer botones y enlaces interactivos
      const buttons = Array.from(
        document.querySelectorAll<HTMLElement>('button, [role="button"], a.btn, a.chip')
      ).slice(0, 15);
      for (const b of buttons) {
        const txt = (b.textContent || '').trim().replace(/\s+/g, ' ');
        if (txt && txt.length > 1 && txt.length < 50 && !clickable.includes(txt)) {
          clickable.push(txt);
          actions.push({
            tool: 'click_element',
            label: `Hacer clic en botón "${txt}"`,
            target: txt,
            params: { text: txt },
          });
        }
      }

      // Extraer inputs
      const inputs = Array.from(
        document.querySelectorAll<HTMLInputElement>('input:not([type="hidden"]), textarea')
      ).slice(0, 8);
      for (const inp of inputs) {
        const desc = inp.placeholder || inp.name || inp.id || 'campo de texto';
        if (!fillable.includes(desc)) {
          fillable.push(desc);
        }
      }

      // Extraer tarjetas de inmuebles si existen
      const listings: Array<{ title: string; price?: string }> = [];
      const cards = Array.from(
        document.querySelectorAll<HTMLElement>(
          'article, [data-testid*="listing"], [class*="item-info"], [class*="card"]'
        )
      ).slice(0, 5);
      for (const card of cards) {
        const cardTitle = card.querySelector('h2, h3, a[title]')?.textContent?.trim();
        const price = card.querySelector('[class*="price"], [class*="Price"]')?.textContent?.trim();
        if (cardTitle) {
          listings.push({ title: cardTitle.slice(0, 80), price: price?.slice(0, 30) });
        }
      }

      const catalog: PageActionCatalog = {
        url,
        title,
        clickable,
        fillable,
        filters: [],
        listings: listings as any,
        actions,
        timestamp: Date.now(),
      };

      const signature = buildDomCatalogSignature(catalog);
      if (signature !== this.body?.lastCatalogSignature) {
        console.log(`[ShardDom] 📑 Catálogo de página extraído en vivo (${url}):`, {
          clickable: clickable.length,
          fillable: fillable.length,
          listings: listings.length,
        });

        this.updateDisposition({
          lastCatalog: catalog,
          lastCatalogSignature: signature,
        });
      }
    } catch (err) {
      console.warn('[ShardDom] ⚠️ Error al extraer catálogo de acciones:', err);
    }
  }

  @onDispositionChanged<PageActionCatalog | undefined>('lastCatalog')
  private onLastCatalogEmitActions(catalog: PageActionCatalog | undefined): void {
    if (catalog) {
      this.pulse(SignalType.ACTIONS, catalog);
    }
  }

  @onDispositionChanged<PageActionCatalog | undefined>('lastCatalog')
  private onLastCatalogSyncStorage(catalog: PageActionCatalog | undefined): void {
    if (catalog) {
      this.pulse(CommunicationSignalType.SET, {
        event: SignalType.ACTIONS,
        value: catalog,
      });
    }
  }
}

export default ShardDom;
