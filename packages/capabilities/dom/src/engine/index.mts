import {
  onDispositionChanged,
  type Cooky,
  type Disposition,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import { onStorageChanged } from '@nhiko/capability-communication/decorators';
import {
  SignalType as CommunicationSignalType,
  DataType as CommunicationDataType,
} from '@nhiko/capability-communication/types';
import { Dom } from '../index.mts';
import {
  SignalType,
  DataType,
  type DomBody,
  type ClickInput,
  type FillInput,
  type SelectInput,
  type FilterInput,
  type InspectInput,
  type ScrollInput,
  type ClickResult,
  type FillResult,
  type SelectResult,
  type FilterResult,
  type InspectResult,
  type DomError,
  type PageActionCatalog,
} from '../types.mts';
import {
  clickInputSchema,
  fillInputSchema,
  selectInputSchema,
  filterInputSchema,
  inspectInputSchema,
  scrollInputSchema,
  pageActionCatalogSchema,
} from '../schema.mts';
import { DEFAULT_DOM_BODY } from '../constants.mts';

function extensionApi(): typeof chrome {
  if (typeof chrome !== 'undefined' && chrome.runtime) {
    return chrome;
  }
  throw new Error('chrome extension APIs are not available in current environment');
}

/**
 * Engine DOM Capability (`@nhiko/capability-dom/engine`).
 * Ejecuta acciones directas sobre los elementos del DOM de la página activa
 * utilizando chrome.scripting.executeScript desde el Service Worker.
 */
export class EngineDom extends Dom {
  static override readonly __ID__: string = 'engine-dom';
  static override readonly AIM =
    'Interactuar directamente con el DOM de la página activa mediante scripts inyectados desde Engine';

  static override disposition: Disposition<DomBody> = {
    aim: {
      description: EngineDom.AIM,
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
        description: 'Recibir llamadas de herramientas y cambios de navegación desde Session Storage',
        handler: EngineDom.prototype.handleCommunicationChanged,
      },
      {
        signal: SignalType.CLICK,
        type: DataType.CLICK,
        schema: clickInputSchema,
        description: 'Hacer clic en un elemento de la página activa',
        handler: EngineDom.prototype.handleClick,
      },
      {
        signal: SignalType.FILL,
        type: DataType.FILL,
        schema: fillInputSchema,
        description: 'Rellenar un campo de entrada o formulario en la página activa',
        handler: EngineDom.prototype.handleFill,
      },
      {
        signal: SignalType.SELECT,
        type: DataType.SELECT,
        schema: selectInputSchema,
        description: 'Seleccionar una opción en un desplegable de la página',
        handler: EngineDom.prototype.handleSelect,
      },
      {
        signal: SignalType.FILTER,
        type: DataType.FILTER,
        schema: filterInputSchema,
        description: 'Aplicar criterios de filtrado inmobiliario en los controles del DOM',
        handler: EngineDom.prototype.handleFilter,
      },
      {
        signal: SignalType.INSPECT,
        type: DataType.INSPECT,
        schema: inspectInputSchema,
        description: 'Inspeccionar controles y tarjetas visibles en la página',
        handler: EngineDom.prototype.handleInspect,
      },
      {
        signal: SignalType.SCROLL,
        type: DataType.SCROLL,
        schema: scrollInputSchema,
        description: 'Desplazar la vista de la página activa',
        handler: EngineDom.prototype.handleScroll,
      },
    ],
    outputs: [
      {
        signal: SignalType.CLICKED,
        type: DataType.CLICKED,
      },
      {
        signal: SignalType.FILLED,
        type: DataType.FILLED,
      },
      {
        signal: SignalType.SELECTED,
        type: DataType.SELECTED,
      },
      {
        signal: SignalType.FILTERED,
        type: DataType.FILTERED,
      },
      {
        signal: SignalType.INSPECTED,
        type: DataType.INSPECTED,
      },
      {
        signal: SignalType.SCROLLED,
        type: DataType.SCROLLED,
      },
      {
        signal: SignalType.ACTIONS,
        type: DataType.ACTIONS,
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR,
      },
      {
        signal: CommunicationSignalType.SET,
        type: 'communication.set.payload',
      },
    ],
  };

  constructor(id: string = EngineDom.__ID__) {
    super(id);
  }

  protected override async onInnervated(): Promise<void> {
    await super.onInnervated();
    console.log('[EngineDom] 🧩 Capability Dom innervada en Engine (Service Worker)');
  }

  private resolvePayload(value: unknown): unknown {
    if (value && typeof value === 'object' && 'value' in value) {
      return (value as { value: unknown }).value;
    }
    return value;
  }

  private async resolveTargetTabId(requestedTabId?: number): Promise<number> {
    if (typeof requestedTabId === 'number' && requestedTabId > 0) {
      return requestedTabId;
    }
    const api = extensionApi();
    const tabs = await api.tabs.query({ active: true, lastFocusedWindow: true });
    if (tabs.length > 0 && typeof tabs[0].id === 'number') {
      return tabs[0].id;
    }
    const allActive = await api.tabs.query({ active: true });
    if (allActive.length > 0 && typeof allActive[0].id === 'number') {
      return allActive[0].id;
    }
    throw new Error('No active browser tab found for DOM execution');
  }

  private fail(operation: string, error: unknown): void {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(`[EngineDom] ⚠️ Fallo en ${operation}:`, message);
    this.updateDisposition({
      status: 'error',
      lastError: message,
    });
    this.pulse(SignalType.ERROR, {
      operation,
      message,
    } as DomError);
  }

  private handleClick(signal: Signal): void {
    const parsed = clickInputSchema.safeParse(this.resolvePayload(signal.value));
    if (!parsed.success) {
      this.fail('dom.click', parsed.error);
      return;
    }
    const input = parsed.data;

    void (async () => {
      try {
        const api = extensionApi();
        const tabId = await this.resolveTargetTabId(input.tabId);

        const results = await api.scripting.executeScript({
          target: { tabId },
          func: (sel?: string, txt?: string, role?: string) => {
            const normalizedTarget = (txt || '').trim().toLowerCase();

            // 1. Selector explícito si se proporcionó
            if (sel) {
              const el = document.querySelector<HTMLElement>(sel);
              if (el) {
                el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                el.click();
                return { success: true, text: el.textContent?.trim().slice(0, 100), tag: el.tagName };
              }
            }

            // 2. Búsqueda por texto visible en botones, enlaces o chips
            const candidates = Array.from(
              document.querySelectorAll<HTMLElement>(
                'button, a, [role="button"], [role="tab"], input[type="button"], input[type="submit"], [data-testid*="filter"], [class*="chip"], [class*="badge"], [class*="tag"]'
              )
            );

            // Coincidencia exacta de texto
            for (const el of candidates) {
              const text = (el.textContent || el.innerText || '').trim().toLowerCase();
              if (text === normalizedTarget) {
                el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                el.click();
                return { success: true, text: el.textContent?.trim().slice(0, 100), tag: el.tagName };
              }
            }

            // Coincidencia parcial o inclusiva
            for (const el of candidates) {
              const text = (el.textContent || el.innerText || '').trim().toLowerCase();
              if (text.includes(normalizedTarget) || (normalizedTarget.length > 3 && normalizedTarget.includes(text) && text.length > 2)) {
                el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                el.click();
                return { success: true, text: el.textContent?.trim().slice(0, 100), tag: el.tagName };
              }
            }

            return { success: false, text: txt };
          },
          args: [input.selector, input.text, input.role],
        });

        const execResult = results?.[0]?.result as ClickResult | undefined;
        console.log('[EngineDom] 🖱️ Resultado de clic:', execResult);
        this.pulse(SignalType.CLICKED, execResult ?? { success: false, text: input.text });
      } catch (err) {
        this.fail('dom.click', err);
      }
    })();
  }

  private handleFill(signal: Signal): void {
    const parsed = fillInputSchema.safeParse(this.resolvePayload(signal.value));
    if (!parsed.success) {
      this.fail('dom.fill', parsed.error);
      return;
    }
    const input = parsed.data;

    void (async () => {
      try {
        const api = extensionApi();
        const tabId = await this.resolveTargetTabId(input.tabId);

        const results = await api.scripting.executeScript({
          target: { tabId },
          func: (val: string, sel?: string, ph?: string, lbl?: string, name?: string) => {
            let targetInput: HTMLInputElement | HTMLTextAreaElement | null = null;

            if (sel) {
              targetInput = document.querySelector<HTMLInputElement | HTMLTextAreaElement>(sel);
            }

            if (!targetInput && ph) {
              const normalizedPh = ph.trim().toLowerCase();
              const inputs = Array.from(document.querySelectorAll<HTMLInputElement>('input, textarea'));
              targetInput = inputs.find((i) => (i.placeholder || '').toLowerCase().includes(normalizedPh)) || null;
            }

            if (!targetInput && (name || lbl)) {
              const key = (name || lbl || '').trim().toLowerCase();
              const inputs = Array.from(document.querySelectorAll<HTMLInputElement>('input, textarea'));
              targetInput = inputs.find(
                (i) => (i.name || '').toLowerCase() === key || (i.id || '').toLowerCase() === key
              ) || null;
            }

            if (!targetInput) {
              targetInput = document.querySelector<HTMLInputElement>('input[type="text"], input[type="search"], textarea');
            }

            if (targetInput) {
              targetInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
              targetInput.focus();

              // Despachar valor nativo compatible con React/Vue/Angular
              const setter = Object.getOwnPropertyDescriptor(
                targetInput instanceof HTMLTextAreaElement ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype,
                'value'
              )?.set;
              if (setter) {
                setter.call(targetInput, val);
              } else {
                targetInput.value = val;
              }

              targetInput.dispatchEvent(new Event('input', { bubbles: true }));
              targetInput.dispatchEvent(new Event('change', { bubbles: true }));
              return { success: true, field: targetInput.name || targetInput.placeholder || targetInput.id, value: val };
            }

            return { success: false, value: val };
          },
          args: [input.value, input.selector, input.placeholder, input.label, input.name],
        });

        const execResult = results?.[0]?.result as FillResult | undefined;
        console.log('[EngineDom] ✍️ Resultado de relleno:', execResult);
        this.pulse(SignalType.FILLED, execResult ?? { success: false, value: input.value });
      } catch (err) {
        this.fail('dom.fill', err);
      }
    })();
  }

  private handleSelect(signal: Signal): void {
    const parsed = selectInputSchema.safeParse(this.resolvePayload(signal.value));
    if (!parsed.success) {
      this.fail('dom.select', parsed.error);
      return;
    }
    const input = parsed.data;

    void (async () => {
      try {
        const api = extensionApi();
        const tabId = await this.resolveTargetTabId(input.tabId);

        const results = await api.scripting.executeScript({
          target: { tabId },
          func: (val: string, sel?: string) => {
            let selectEl = sel ? document.querySelector<HTMLSelectElement>(sel) : null;
            if (!selectEl) {
              selectEl = document.querySelector<HTMLSelectElement>('select');
            }

            if (selectEl) {
              const normalized = val.trim().toLowerCase();
              let matchedOption: HTMLOptionElement | null = null;

              for (const opt of Array.from(selectEl.options)) {
                if (opt.value.toLowerCase() === normalized || opt.text.toLowerCase().includes(normalized)) {
                  matchedOption = opt;
                  break;
                }
              }

              if (matchedOption) {
                selectEl.value = matchedOption.value;
                selectEl.dispatchEvent(new Event('change', { bubbles: true }));
                return { success: true, option: matchedOption.text };
              }
            }

            return { success: false };
          },
          args: [input.value, input.selector],
        });

        const execResult = results?.[0]?.result as SelectResult | undefined;
        this.pulse(SignalType.SELECTED, execResult ?? { success: false });
      } catch (err) {
        this.fail('dom.select', err);
      }
    })();
  }

  private handleFilter(signal: Signal): void {
    const parsed = filterInputSchema.safeParse(this.resolvePayload(signal.value));
    if (!parsed.success) {
      this.fail('dom.filter', parsed.error);
      return;
    }
    const input = parsed.data;

    void (async () => {
      try {
        const api = extensionApi();
        const tabId = await this.resolveTargetTabId(input.tabId);

        const results = await api.scripting.executeScript({
          target: { tabId },
          func: (filterData: FilterInput) => {
            const applied: Record<string, unknown> = {};

            // 1. Tipo de inmueble (chalet, piso, etc.)
            if (filterData.propertyType) {
              const typeTarget = filterData.propertyType.trim().toLowerCase();
              const buttons = Array.from(
                document.querySelectorAll<HTMLElement>(
                  'button, [role="button"], [role="tab"], [class*="chip"], [class*="tag"], [data-testid*="property-type"]'
                )
              );
              const foundBtn = buttons.find((b) => (b.textContent || '').toLowerCase().includes(typeTarget));
              if (foundBtn) {
                foundBtn.click();
                applied.propertyType = filterData.propertyType;
              }
            }

            // 2. Precio máximo
            if (typeof filterData.maxPrice === 'number') {
              const priceInputs = Array.from(
                document.querySelectorAll<HTMLInputElement>('input[placeholder*="precio" i], input[name*="price" i], input[id*="price" i], input[placeholder*="hasta" i]')
              );
              if (priceInputs.length > 0) {
                const inputEl = priceInputs[priceInputs.length - 1]; // Suele ser el "hasta" o max
                inputEl.focus();
                inputEl.value = String(filterData.maxPrice);
                inputEl.dispatchEvent(new Event('input', { bubbles: true }));
                inputEl.dispatchEvent(new Event('change', { bubbles: true }));
                applied.maxPrice = filterData.maxPrice;
              }
            }

            // 3. Habitaciones
            if (typeof filterData.minRooms === 'number') {
              const roomButtons = Array.from(
                document.querySelectorAll<HTMLElement>('button, [role="button"], [class*="chip"]')
              );
              const roomBtn = roomButtons.find((b) => (b.textContent || '').includes(`${filterData.minRooms}+`) || (b.textContent || '').includes(`${filterData.minRooms} hab`));
              if (roomBtn) {
                roomBtn.click();
                applied.minRooms = filterData.minRooms;
              }
            }

            return {
              success: Object.keys(applied).length > 0,
              applied,
              url: window.location.href,
            };
          },
          args: [input],
        });

        const execResult = results?.[0]?.result as FilterResult | undefined;
        console.log('[EngineDom] 🎯 Filtros aplicados en DOM:', execResult);
        this.pulse(SignalType.FILTERED, execResult ?? { success: false, applied: {} });
      } catch (err) {
        this.fail('dom.filter', err);
      }
    })();
  }

  private handleInspect(signal: Signal): void {
    const parsed = inspectInputSchema.safeParse(this.resolvePayload(signal.value));
    const input = parsed.success ? parsed.data : {};

    void (async () => {
      try {
        const api = extensionApi();
        const tabId = await this.resolveTargetTabId(input.tabId);

        const results = await api.scripting.executeScript({
          target: { tabId },
          func: () => {
            const url = window.location.href;
            const title = document.title || '';

            const clickableSet = new Set<string>();
            const fillableSet = new Set<string>();
            const filtersSet = new Set<string>();

            // 1. Botones y controles interactivos
            document.querySelectorAll<HTMLElement>(
              'button, [role="button"], [role="tab"], input[type="button"], input[type="submit"], [class*="chip"], [class*="tag"], [class*="badge"], [data-testid*="filter"]'
            ).forEach((el) => {
              const text = (el.textContent || el.innerText || '').trim();
              if (text && text.length >= 2 && text.length <= 40 && !text.includes('\n')) {
                clickableSet.add(text);
              }
            });

            // 2. Campos de formulario / inputs
            document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input, textarea').forEach((el) => {
              const ph = (el.placeholder || '').trim();
              const name = (el.name || el.id || '').trim();
              const label = ph || name;
              if (label && label.length <= 40) {
                fillableSet.add(label);
              }
            });

            // 3. Filtros inmobiliarios detectados
            for (const text of Array.from(clickableSet)) {
              const lower = text.toLowerCase();
              if (
                lower.includes('chalet') ||
                lower.includes('piso') ||
                lower.includes('casa') ||
                lower.includes('ático') ||
                lower.includes('duplex') ||
                lower.includes('habitaci') ||
                lower.includes('dormitori') ||
                lower.includes('precio') ||
                lower.includes('filtro') ||
                lower.includes('barat') ||
                lower.includes('reciente')
              ) {
                filtersSet.add(text);
              }
            }

            // 4. Tarjetas de viviendas
            const listings: Array<{ title: string; price?: string; details?: string; url?: string }> = [];
            document.querySelectorAll<HTMLElement>(
              '[data-testid*="card"], article, [class*="item-card"], [class*="property-card"], [class*="list-item"]'
            ).forEach((card) => {
              if (listings.length >= 8) return;
              const cardTitle = card.querySelector('h2, h3, [class*="title"], a[title]')?.textContent?.trim();
              const price = card.querySelector('[class*="price"], span[class*="Price"]')?.textContent?.trim();
              const details = card.querySelector('[class*="details"], [class*="features"], [class*="description"]')?.textContent?.trim();
              const link = (card.querySelector('a[href]') as HTMLAnchorElement)?.href;
              if (cardTitle || price) {
                listings.push({
                  title: (cardTitle || '').slice(0, 100),
                  price: (price || '').slice(0, 50),
                  details: (details || '').slice(0, 120),
                  url: link,
                });
              }
            });

            const clickable = Array.from(clickableSet).slice(0, 15);
            const fillable = Array.from(fillableSet).slice(0, 8);
            const filters = Array.from(filtersSet).slice(0, 10);

            const actions: Array<{ tool: 'click_element' | 'fill_input' | 'filter_page'; label: string; target: string; params: Record<string, unknown> }> = [];
            clickable.slice(0, 8).forEach((btn) => {
              actions.push({
                tool: 'click_element',
                label: `Pulsar "${btn}"`,
                target: btn,
                params: { text: btn },
              });
            });
            fillable.slice(0, 4).forEach((field) => {
              actions.push({
                tool: 'fill_input',
                label: `Escribir en "${field}"`,
                target: field,
                params: { placeholder: field, value: '' },
              });
            });

            return {
              url,
              title,
              clickable,
              fillable,
              filters,
              listings,
              actions,
              timestamp: Date.now(),
            };
          },
        });

        const catalog = results?.[0]?.result as PageActionCatalog | undefined;
        if (catalog) {
          this.updateDisposition({
            lastCatalog: catalog,
          });
          this.pulse(SignalType.ACTIONS, catalog);
        } else {
          this.fail('dom.inspect', 'No inspection catalog returned');
        }
      } catch (err) {
        this.fail('dom.inspect', err);
      }
    })();
  }

  private handleScroll(signal: Signal): void {
    const parsed = scrollInputSchema.safeParse(this.resolvePayload(signal.value));
    const input = parsed.success ? parsed.data : { direction: 'down' as const, amount: 500 };

    void (async () => {
      try {
        const api = extensionApi();
        const tabId = await this.resolveTargetTabId(input.tabId);

        await api.scripting.executeScript({
          target: { tabId },
          func: (dir: 'up' | 'down', amt: number) => {
            const factor = dir === 'up' ? -1 : 1;
            window.scrollBy({ top: amt * factor, behavior: 'smooth' });
          },
          args: [input.direction, input.amount],
        });

        this.pulse(SignalType.SCROLLED, { success: true });
      } catch (err) {
        this.fail('dom.scroll', err);
      }
    })();
  }

  private handleCommunicationChanged(signal: Signal): void {
    this.handleAssistantCallFromStorage(signal as any);
    this.handleNavigationSessionChanged(signal as any);
  }

  /**
   * Recibe llamadas de herramientas de interacción en página desde Session Storage ('assistant.call').
   * Interpreta herramientas como click_element, fill_input, select_option, filter_page, inspect_page.
   */
  @onStorageChanged<Record<string, unknown>>('assistant.call')
  private handleAssistantCallFromStorage(signal: Signal<Record<string, unknown>>): void {
    const payload = signal?.value;
    if (!payload || typeof payload !== 'object') return;

    const tool = String(payload.tool || '').toLowerCase().trim();
    const args = (payload.arguments || payload.params || {}) as Record<string, unknown>;

    console.log('[EngineDom] 📥 Evaluando assistant.call para interacción DOM:', tool, args);

    if (tool === 'click_element' || tool === 'click' || tool === 'press') {
      this.pulse(SignalType.CLICK, {
        selector: typeof args.selector === 'string' ? args.selector : undefined,
        text: typeof args.text === 'string' ? args.text : (typeof args.element === 'string' ? args.element : undefined),
        role: typeof args.role === 'string' ? args.role : undefined,
      });
      return;
    }

    if (tool === 'fill_input' || tool === 'fill' || tool === 'type_text' || tool === 'enter_text') {
      this.pulse(SignalType.FILL, {
        value: String(args.value || args.text || ''),
        selector: typeof args.selector === 'string' ? args.selector : undefined,
        placeholder: typeof args.placeholder === 'string' ? args.placeholder : undefined,
        label: typeof args.label === 'string' ? args.label : undefined,
        name: typeof args.name === 'string' ? args.name : undefined,
      });
      return;
    }

    if (tool === 'select_option' || tool === 'select') {
      this.pulse(SignalType.SELECT, {
        value: String(args.value || args.option || ''),
        selector: typeof args.selector === 'string' ? args.selector : undefined,
      });
      return;
    }

    if (tool === 'filter_page' || tool === 'filter_properties' || tool === 'filter') {
      this.pulse(SignalType.FILTER, {
        propertyType: typeof args.propertyType === 'string' ? args.propertyType : (typeof args.tipo === 'string' ? args.tipo : undefined),
        location: typeof args.location === 'string' ? args.location : (typeof args.zona === 'string' ? args.zona : undefined),
        maxPrice: typeof args.maxPrice === 'number' ? args.maxPrice : (typeof args.precioMaximo === 'number' ? args.precioMaximo : undefined),
        minRooms: typeof args.minRooms === 'number' ? args.minRooms : (typeof args.habitaciones === 'number' ? args.habitaciones : undefined),
      });
      return;
    }

    if (tool === 'inspect_page' || tool === 'inspect_dom' || tool === 'read_page') {
      this.pulse(SignalType.INSPECT, {});
      return;
    }
  }

  @onDispositionChanged<InspectResult | undefined>('lastInspection')
  private onLastInspectionChanged(inspection: InspectResult | undefined): void {
    if (!inspection) return;
    this.pulse(CommunicationSignalType.SET, {
      event: 'dom.snapshot',
      value: {
        url: inspection.url,
        title: inspection.title,
        controlsCount: inspection.controls.length,
        listingsCount: inspection.listings.length,
        timestamp: Date.now(),
      },
    });
  }

  @onDispositionChanged<PageActionCatalog | undefined>('lastCatalog')
  private onLastCatalogChanged(catalog: PageActionCatalog | undefined): void {
    if (!catalog) return;
    console.log(`[EngineDom] 📑 Catálogo de acciones de página emitido (${catalog.url}):`, {
      clickable: catalog.clickable.length,
      fillable: catalog.fillable.length,
      filters: catalog.filters.length,
      listings: catalog.listings.length,
    });
    this.pulse(CommunicationSignalType.SET, {
      event: SignalType.ACTIONS,
      value: catalog,
    });
  }

  /**
   * Reacciona automáticamente al estado de navegación: cuando una página externa termina de cargar (status 'ready'),
   * extrae e indexa de inmediato el catálogo de acciones para que Assistant y el modelo sepan qué hacer.
   */
  @onStorageChanged<{ currentUrl?: string; status?: string; tabId?: number }>('navigation.session')
  private handleNavigationSessionChanged(signal: Signal<{ currentUrl?: string; status?: string; tabId?: number }>): void {
    const session = signal?.value;
    if (!session?.currentUrl || session.status !== 'ready') return;
    if (!session.currentUrl.startsWith('http://') && !session.currentUrl.startsWith('https://')) return;
    if (session.currentUrl === this.body?.lastCatalog?.url) return;

    console.log('[EngineDom] 🧭 Página lista detectada en NavigationSession. Extrayendo catálogo de acciones:', session.currentUrl);
    setTimeout(() => {
      this.handleInspect({ signal: SignalType.INSPECT, value: { tabId: session.tabId } } as any);
    }, 700);
  }
}

export default EngineDom;
