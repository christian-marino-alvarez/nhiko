import {
  onDispositionChanged,
  type Disposition,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import { Dom } from '../base.mts';
import { storage } from '@nhiko/capability-storage/facade';
import {
  SignalType,
  DataType,
  type DomBody,
  type ClickResult,
  type FillResult,
  type SelectResult,
  type FilterResult,
  type DomError,
  type PageActionCatalog,
  type DomHistoryAction,
  type DomSession,
} from '../types.mts';
import {
  clickInputSchema,
  fillInputSchema,
  selectInputSchema,
  filterInputSchema,
  inspectInputSchema,
  scrollInputSchema,
  extractDomCatalogInPage,
} from '../schema.mts';
import { DEFAULT_DOM_BODY } from '../constants.mts';

const DOM_SESSION_STORAGE_KEY = 'nhiko:dom:session';

function computeDomSessionId(tabId?: number, url?: string): string {
  if (!tabId || !url || !/^https?:\/\//i.test(url)) {
    return 'dom-idle';
  }
  let hash = 0;
  for (let i = 0; i < url.length; i++) {
    hash = (hash * 31 + url.charCodeAt(i)) | 0;
  }
  return `dom-${tabId}-${(hash >>> 0).toString(36)}`;
}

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
    ],
    inputs: [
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
        signal: SignalType.SESSION,
        type: DataType.SESSION,
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR,
      },
      {
        signal: SignalType.CLICK,
        type: DataType.CLICK,
      },
      {
        signal: SignalType.FILL,
        type: DataType.FILL,
      },
      {
        signal: SignalType.SELECT,
        type: DataType.SELECT,
      },
      {
        signal: SignalType.FILTER,
        type: DataType.FILTER,
      },
      {
        signal: SignalType.INSPECT,
        type: DataType.INSPECT,
      },
      {
        signal: SignalType.SCROLL,
        type: DataType.SCROLL,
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
    const resolved =
      value && typeof value === 'object' && 'value' in value
        ? (value as { value: unknown }).value
        : value;
    return resolved;
  }

  private isWebTabUrl(url?: string): boolean {
    const valid = Boolean(url && (url.startsWith('http://') || url.startsWith('https://')));
    return valid;
  }

  private async resolveTargetTabId(requestedTabId?: number): Promise<number> {
    const api = extensionApi();
    let tabId: number | undefined;

    if (typeof requestedTabId === 'number' && requestedTabId > 0) {
      const explicitTab = await api.tabs.get(requestedTabId).catch(() => undefined);
      if (explicitTab && typeof explicitTab.id === 'number' && this.isWebTabUrl(explicitTab.url)) {
        tabId = explicitTab.id;
      }
    }

    if (typeof tabId !== 'number') {
      const focusedActive = await api.tabs.query({ active: true, lastFocusedWindow: true });
      const focusedWeb = focusedActive.find((t: any) => typeof t.id === 'number' && this.isWebTabUrl(t.url));
      if (focusedWeb) {
        tabId = focusedWeb.id;
      } else {
        const allActive = await api.tabs.query({ active: true });
        const activeWeb = allActive.find((t: any) => typeof t.id === 'number' && this.isWebTabUrl(t.url));
        if (activeWeb) {
          tabId = activeWeb.id;
        } else {
          const allTabs = await api.tabs.query({});
          const webTabs = allTabs
            .filter((t: any) => typeof t.id === 'number' && this.isWebTabUrl(t.url))
            .sort((a: any, b: any) => Number(b.lastAccessed ?? 0) - Number(a.lastAccessed ?? 0));
          if (webTabs.length > 0) {
            tabId = webTabs[0].id;
          }
        }
      }
    }

    if (typeof tabId !== 'number') {
      throw new Error('No active http(s) browser tab found for DOM execution');
    }
    return tabId;
  }

  private buildErrorPatch(operation: string, error: unknown): Partial<DomBody> {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(`[EngineDom] ⚠️ Fallo en ${operation}:`, message);
    return {
      status: 'error',
      inFlightInspectUrl: undefined,
      lastError: `${operation}::${message}`,
    };
  }

  @onDispositionChanged<string | undefined>('lastError')
  private onLastErrorChanged(rawError: string | undefined): void {
    if (rawError) {
      const separatorIdx = rawError.indexOf('::');
      const operation = separatorIdx > 0 ? rawError.slice(0, separatorIdx) : 'dom';
      const message = separatorIdx > 0 ? rawError.slice(separatorIdx + 2) : rawError;
      this.pulse(SignalType.ERROR, {
        operation,
        message,
      } as DomError);
    }
  }

  @onDispositionChanged<number | undefined>('clickedEventId')
  private onClickedEventIdChanged(eventId: number | undefined): void {
    if (eventId && this.body?.lastClicked) {
      this.pulse(SignalType.CLICKED, this.body.lastClicked);
    }
  }

  @onDispositionChanged<number | undefined>('filledEventId')
  private onFilledEventIdChanged(eventId: number | undefined): void {
    if (eventId && this.body?.lastFilled) {
      this.pulse(SignalType.FILLED, this.body.lastFilled);
    }
  }

  @onDispositionChanged<number | undefined>('selectedEventId')
  private onSelectedEventIdChanged(eventId: number | undefined): void {
    if (eventId && this.body?.lastSelected) {
      this.pulse(SignalType.SELECTED, this.body.lastSelected);
    }
  }

  @onDispositionChanged<number | undefined>('filteredEventId')
  private onFilteredEventIdChanged(eventId: number | undefined): void {
    if (eventId && this.body?.lastFiltered) {
      this.pulse(SignalType.FILTERED, this.body.lastFiltered);
    }
  }

  @onDispositionChanged<number | undefined>('scrolledEventId')
  private onScrolledEventIdChanged(eventId: number | undefined): void {
    if (eventId && this.body?.lastScrolled) {
      this.pulse(SignalType.SCROLLED, this.body.lastScrolled);
    }
  }

  @onDispositionChanged<{ tabId: number; beforeUrl?: string; sequenceId: number } | undefined>(
    'postActionInspectRequest',
  )
  private onPostActionInspectRequestChanged(
    req: { tabId: number; beforeUrl?: string; sequenceId: number } | undefined,
  ): void {
    if (req) {
      this.pulse(SignalType.INSPECT, {
        tabId: req.tabId,
        beforeUrl: req.beforeUrl,
        delayMs: 650,
        trigger: 'dom-action',
      });
    }
  }

  private handleClick(signal: Signal): void {
    const parsed = clickInputSchema.safeParse(this.resolvePayload(signal.value));
    void (async () => {
      let patch: Partial<DomBody>;
      if (!parsed.success) {
        patch = this.buildErrorPatch('dom.click', parsed.error);
      } else {
        const input = parsed.data;
        try {
          const api = extensionApi();
          const tabId = await this.resolveTargetTabId(input.tabId);
          const beforeUrl = (await api.tabs.get(tabId).catch(() => undefined))?.url;
          console.log(
            `[NavWorkflow] 3. EXEC | tool=click_element | tab=${tabId} | args=${JSON.stringify({
              selector: input.selector,
              text: input.text,
              role: input.role,
            })}`,
          );

          const results = await api.scripting.executeScript({
            target: { tabId },
            func: (sel: string, txt: string, role: string) => {
              const norm = (s: string) =>
                (s || '')
                  .normalize('NFD')
                  .replace(/[\u0300-\u036f]/g, '')
                  .replace(/\s+/g, ' ')
                  .trim()
                  .toLowerCase();
              const normalizedSel = (sel || '').trim();
              const normalizedTarget = norm(txt);
              const normalizedRole = norm(role);
              let matchedEl: HTMLElement | null = null;

              const isGenericTagSelector = /^(?:a|button|div|span|li|h[1-6]|input|summary|\[role=['"]?\w+['"]?\])$/i.test(
                normalizedSel,
              );

              if (normalizedSel && (!isGenericTagSelector || !normalizedTarget)) {
                try {
                  matchedEl = document.querySelector<HTMLElement>(normalizedSel);
                } catch {
                  matchedEl = null;
                }
              }

              if (!matchedEl) {
                let candidateSelector =
                  'button, a[href], a, summary, [aria-expanded], [role="button"], [role="link"], [role="tab"], input[type="button"], input[type="submit"], [data-testid*="filter"], [class*="chip"], [class*="badge"], [class*="tag"]';
                if (normalizedSel && isGenericTagSelector) {
                  candidateSelector = normalizedSel;
                }
                let candidates: HTMLElement[] = [];
                try {
                  candidates = Array.from(document.querySelectorAll<HTMLElement>(candidateSelector));
                } catch {
                  candidates = Array.from(document.querySelectorAll<HTMLElement>('button, a[href], [role="button"]'));
                }

                if (normalizedRole) {
                  const roleFiltered = candidates.filter(
                    (c) => norm(c.getAttribute('role') || '') === normalizedRole,
                  );
                  if (roleFiltered.length > 0) {
                    candidates = roleFiltered;
                  }
                }

                if (normalizedTarget) {
                  const getCandidateHeading = (el: HTMLElement): string =>
                    norm(el.querySelector('h1, h2, h3, h4')?.textContent || '');
                  const getCandidateLabel = (el: HTMLElement): string =>
                    norm(
                      (
                        el.innerText ||
                        el.textContent ||
                        el.getAttribute('aria-label') ||
                        el.getAttribute('title') ||
                        ''
                      ).replace(/https?:\/\/\S+/gi, ' '),
                    );
                  matchedEl =
                    candidates.find(
                      (el) =>
                        getCandidateHeading(el) === normalizedTarget ||
                        getCandidateLabel(el) === normalizedTarget,
                    ) ??
                    candidates.find((el) => {
                      const heading = getCandidateHeading(el);
                      const text = getCandidateLabel(el);
                      return (
                        (heading.length > 0 && heading.includes(normalizedTarget)) ||
                        text.includes(normalizedTarget) ||
                        (normalizedTarget.length > 4 &&
                          ((heading.length > 4 && normalizedTarget.includes(heading)) ||
                            (text.length > 4 && normalizedTarget.includes(text))))
                      );
                    }) ??
                    null;
                }
              }

              let clickOutcome: { success: boolean; text?: string; tag?: string };
              if (matchedEl) {
                const actionable =
                  (matchedEl.closest('a[href], button, summary, [aria-expanded], [role="button"], [role="tab"]') as HTMLElement | null) ??
                  matchedEl;
                actionable.scrollIntoView({ behavior: 'smooth', block: 'center' });
                if (actionable instanceof HTMLAnchorElement && actionable.target === '_blank') {
                  actionable.removeAttribute('target');
                }
                actionable.click();
                const clickedLabel =
                  actionable.querySelector('h1, h2, h3, h4')?.textContent ||
                  actionable.innerText ||
                  actionable.textContent ||
                  '';
                clickOutcome = {
                  success: true,
                  text: clickedLabel.replace(/https?:\/\/\S+/gi, ' ').replace(/\s+/g, ' ').trim().slice(0, 100),
                  tag: actionable.tagName,
                };
              } else {
                clickOutcome = { success: false, text: txt || undefined };
              }

              return clickOutcome;
            },
            args: [input.selector ?? '', input.text ?? '', input.role ?? ''],
          });

          const execResult = results?.[0]?.result as ClickResult | undefined;
          console.log('[EngineDom] 🖱️ Resultado de clic:', execResult);
          patch = {
            status: 'idle',
            lastClicked: execResult ?? { success: false, text: input.text },
            clickedEventId: (this.body?.clickedEventId ?? 0) + 1,
            ...this.buildSessionActionPatch(
              'click_element',
              { text: input.text, selector: input.selector },
              Boolean(execResult?.success),
              tabId,
              beforeUrl,
            ),
            postActionInspectRequest: {
              tabId,
              beforeUrl,
              sequenceId: (this.body?.postActionInspectRequest?.sequenceId ?? 0) + 1,
            },
          };
        } catch (err) {
          patch = this.buildErrorPatch('dom.click', err);
        }
      }
      this.updateDisposition(patch);
    })();
  }

  private handleFill(signal: Signal): void {
    const parsed = fillInputSchema.safeParse(this.resolvePayload(signal.value));
    void (async () => {
      let patch: Partial<DomBody>;
      if (!parsed.success) {
        patch = this.buildErrorPatch('dom.fill', parsed.error);
      } else {
        const input = parsed.data;
        try {
          const api = extensionApi();
          const tabId = await this.resolveTargetTabId(input.tabId);
          const beforeUrl = (await api.tabs.get(tabId).catch(() => undefined))?.url;

          const results = await api.scripting.executeScript({
            target: { tabId },
            func: (val: string, sel?: string, ph?: string, lbl?: string, name?: string, submit?: boolean) => {
              let targetInput: HTMLInputElement | HTMLTextAreaElement | null = null;

              if (sel) {
                targetInput = document.querySelector<HTMLInputElement | HTMLTextAreaElement>(sel);
              }

              if (!targetInput && ph) {
                const normalizedPh = ph.trim().toLowerCase();
                const inputs = Array.from(document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input, textarea'));
                targetInput =
                  inputs.find(
                    (i) =>
                      (i.placeholder || '').toLowerCase().includes(normalizedPh) ||
                      (i.getAttribute('aria-label') || '').toLowerCase().includes(normalizedPh),
                  ) || null;
              }

              if (!targetInput && (name || lbl)) {
                const key = (name || lbl || '').trim().toLowerCase();
                const inputs = Array.from(document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input, textarea'));
                targetInput =
                  inputs.find((i) => {
                    if ((i.name || '').toLowerCase() === key || (i.id || '').toLowerCase() === key) {
                      return true;
                    }
                    if ((i.getAttribute('aria-label') || '').toLowerCase().includes(key)) {
                      return true;
                    }
                    if (i.id) {
                      const assocLabel = document.querySelector(`label[for="${CSS.escape(i.id)}"]`);
                      if (assocLabel && (assocLabel.textContent || '').toLowerCase().includes(key)) {
                        return true;
                      }
                    }
                    return false;
                  }) || null;
              }

              if (!targetInput) {
                targetInput = document.querySelector<HTMLInputElement>('input[type="text"], input[type="search"], textarea');
              }

              if (targetInput) {
                targetInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
                targetInput.focus();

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
                if (submit) {
                  targetInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));
                  targetInput.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));
                  const form = targetInput.closest('form');
                  if (form && typeof form.requestSubmit === 'function') {
                    form.requestSubmit();
                  }
                }
                return { success: true, field: targetInput.name || targetInput.placeholder || targetInput.id, value: val };
              }

              return { success: false, value: val };
            },
            args: [
              input.value ?? '',
              input.selector ?? '',
              input.placeholder ?? '',
              input.label ?? '',
              input.name ?? '',
              Boolean(input.submit),
            ],
          });

          const execResult = results?.[0]?.result as FillResult | undefined;
          console.log('[EngineDom] ✍️ Resultado de relleno:', execResult);
          patch = {
            status: 'idle',
            lastFilled: execResult ?? { success: false, value: input.value },
            filledEventId: (this.body?.filledEventId ?? 0) + 1,
            ...this.buildSessionActionPatch(
              'fill_input',
              { value: input.value, label: input.label, placeholder: input.placeholder },
              Boolean(execResult?.success),
              tabId,
              execResult?.url ?? beforeUrl,
            ),
            postActionInspectRequest: {
              tabId,
              beforeUrl,
              sequenceId: (this.body?.postActionInspectRequest?.sequenceId ?? 0) + 1,
            },
          };
        } catch (err) {
          patch = this.buildErrorPatch('dom.fill', err);
        }
      }
      this.updateDisposition(patch);
    })();
  }

  private handleSelect(signal: Signal): void {
    const parsed = selectInputSchema.safeParse(this.resolvePayload(signal.value));
    void (async () => {
      let patch: Partial<DomBody>;
      if (!parsed.success) {
        patch = this.buildErrorPatch('dom.select', parsed.error);
      } else {
        const input = parsed.data;
        try {
          const api = extensionApi();
          const tabId = await this.resolveTargetTabId(input.tabId);
          const beforeUrl = (await api.tabs.get(tabId).catch(() => undefined))?.url;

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
            args: [input.value ?? '', input.selector ?? ''],
          });

          const execResult = results?.[0]?.result as SelectResult | undefined;
          patch = {
            status: 'idle',
            lastSelected: execResult ?? { success: false },
            selectedEventId: (this.body?.selectedEventId ?? 0) + 1,
            ...this.buildSessionActionPatch(
              'select_option',
              { value: input.value, label: input.label },
              Boolean(execResult?.success),
              tabId,
              execResult?.url ?? beforeUrl,
            ),
            postActionInspectRequest: {
              tabId,
              beforeUrl,
              sequenceId: (this.body?.postActionInspectRequest?.sequenceId ?? 0) + 1,
            },
          };
        } catch (err) {
          patch = this.buildErrorPatch('dom.select', err);
        }
      }
      this.updateDisposition(patch);
    })();
  }

  private handleFilter(signal: Signal): void {
    const parsed = filterInputSchema.safeParse(this.resolvePayload(signal.value));
    void (async () => {
      let patch: Partial<DomBody>;
      if (!parsed.success) {
        patch = this.buildErrorPatch('dom.filter', parsed.error);
      } else {
        const input = parsed.data;
        try {
          const api = extensionApi();
          const tabId = await this.resolveTargetTabId(input.tabId);
          const beforeUrl = (await api.tabs.get(tabId).catch(() => undefined))?.url;

          const results = await api.scripting.executeScript({
            target: { tabId },
            func: (filterData: {
              location: string;
              propertyType: string;
              minPrice: number | null;
              maxPrice: number | null;
              minRooms: number | null;
              minBathrooms: number | null;
              features: string[];
            }) => {
              const applied: Record<string, unknown> = {};
              const normalizeText = (raw: string | null | undefined): string =>
                (raw || '')
                  .normalize('NFD')
                  .replace(/[\u0300-\u036f]/g, '')
                  .replace(/\s+/g, ' ')
                  .toLowerCase()
                  .trim();

              const setNativeValue = (el: HTMLInputElement, val: string) => {
                el.focus();
                const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set;
                if (setter) {
                  setter.call(el, val);
                } else {
                  el.value = val;
                }
                el.dispatchEvent(new Event('input', { bubbles: true }));
                el.dispatchEvent(new Event('change', { bubbles: true }));
              };

              const filterContainers = Array.from(
                document.querySelectorAll<HTMLElement>(
                  'form, aside, [role="complementary"], [class*="filter" i], [id*="filter" i], [role="dialog"]',
                ),
              );
              const filterControls: HTMLElement[] = (
                filterContainers.length > 0
                  ? filterContainers.flatMap((root) =>
                      Array.from(
                        root.querySelectorAll<HTMLElement>(
                          'label, input[type="checkbox"], input[type="radio"], button, [role="button"], [role="checkbox"], [class*="chip"], [class*="tag"], a',
                        ),
                      ),
                    )
                  : Array.from(
                      document.querySelectorAll<HTMLElement>(
                        'label, input[type="checkbox"], input[type="radio"], button, [role="button"], [role="checkbox"], [class*="chip"], [class*="tag"]',
                      ),
                    )
              ).filter((el) => {
                const style = window.getComputedStyle(el);
                const rect = el.getBoundingClientRect();
                return (
                  style.display !== 'none' &&
                  style.visibility !== 'hidden' &&
                  rect.width > 0 &&
                  rect.height > 0 &&
                  !el.closest('article, [class*="item-card"], [data-testid*="listing"], header')
                );
              });

              const getControlLabel = (el: HTMLElement): string => {
                let text = '';
                if (el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio')) {
                  const id = el.id ? CSS.escape(el.id) : '';
                  const forLabel = id ? document.querySelector(`label[for="${id}"]`) : null;
                  const wrapLabel = el.closest('label');
                  text = forLabel?.textContent || wrapLabel?.textContent || el.getAttribute('aria-label') || el.value || '';
                } else {
                  text = el.textContent || el.getAttribute('aria-label') || '';
                }
                return normalizeText(text);
              };

              const getGroupContext = (el: HTMLElement): string =>
                normalizeText(
                  el
                    .closest('fieldset, [role="group"], [class*="filter" i], section')
                    ?.querySelector('legend, h2, h3, h4, h5, [class*="title" i], [class*="heading" i], [class*="label" i]')
                    ?.textContent,
                );

              const activateControl = (el: HTMLElement) => {
                if (el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio')) {
                  if (!el.checked) {
                    el.click();
                  }
                } else {
                  const nestedInput = el.querySelector<HTMLInputElement>('input[type="checkbox"], input[type="radio"]');
                  if (nestedInput && !nestedInput.checked) {
                    nestedInput.click();
                  } else if (!nestedInput) {
                    el.click();
                  }
                }
              };

              if (filterData.location) {
                const locInputs = Array.from(
                  document.querySelectorAll<HTMLInputElement>(
                    'input[placeholder*="ubicaci" i], input[placeholder*="zona" i], input[placeholder*="ciudad" i], input[placeholder*="localidad" i], input[placeholder*="municipio" i], input[placeholder*="buscar" i], input[name*="location" i], input[name*="query" i], input[type="search"]',
                  ),
                );
                if (locInputs.length > 0) {
                  setNativeValue(locInputs[0], filterData.location);
                  applied.location = filterData.location;
                }
              }

              if (filterData.propertyType) {
                const typeTarget = normalizeText(filterData.propertyType);
                const stemmedTarget = typeTarget.replace(/s$/, '');
                const foundControl = filterControls.find((ctrl) => {
                  const lbl = getControlLabel(ctrl);
                  return Boolean(lbl) && (lbl.includes(typeTarget) || (stemmedTarget.length >= 4 && lbl.includes(stemmedTarget)));
                });
                if (foundControl) {
                  activateControl(foundControl);
                  applied.propertyType = filterData.propertyType;
                }
              }

              const priceInputs = Array.from(
                document.querySelectorAll<HTMLInputElement>(
                  'input[placeholder*="precio" i], input[name*="price" i], input[id*="price" i], input[placeholder*="desde" i], input[placeholder*="hasta" i], input[placeholder*="mín" i], input[placeholder*="máx" i]',
                ),
              );

              if (typeof filterData.minPrice === 'number' && priceInputs.length > 0) {
                const minInput =
                  priceInputs.find((i) => /min|desde|from|mín/i.test(`${i.placeholder} ${i.name} ${i.id}`)) ??
                  priceInputs[0];
                setNativeValue(minInput, String(filterData.minPrice));
                applied.minPrice = filterData.minPrice;
              }

              if (typeof filterData.maxPrice === 'number' && priceInputs.length > 0) {
                const maxInput =
                  priceInputs.find((i) => /max|hasta|to|máx/i.test(`${i.placeholder} ${i.name} ${i.id}`)) ??
                  priceInputs[priceInputs.length - 1];
                setNativeValue(maxInput, String(filterData.maxPrice));
                applied.maxPrice = filterData.maxPrice;
              }

              if (typeof filterData.minRooms === 'number') {
                const n = filterData.minRooms;
                const roomControl = filterControls.find((ctrl) => {
                  const lbl = getControlLabel(ctrl);
                  const grp = getGroupContext(ctrl);
                  const isNumericMatch =
                    lbl === String(n) ||
                    lbl === `${n}+` ||
                    lbl === `${n} o mas` ||
                    new RegExp(`\\b${n}(?:\\s*\\+)?\\s*(?:hab|dorm|cuart)`).test(lbl);
                  const isRoomGroup = !grp || grp.includes('hab') || grp.includes('dorm');
                  return isNumericMatch && (lbl.includes('hab') || lbl.includes('dorm') || isRoomGroup);
                });
                if (roomControl) {
                  activateControl(roomControl);
                  applied.minRooms = n;
                }
              }

              if (typeof filterData.minBathrooms === 'number') {
                const b = filterData.minBathrooms;
                const bathControl = filterControls.find((ctrl) => {
                  const lbl = getControlLabel(ctrl);
                  const grp = getGroupContext(ctrl);
                  const isNumericMatch =
                    lbl === String(b) ||
                    lbl === `${b}+` ||
                    lbl === `${b} o mas` ||
                    new RegExp(`\\b${b}(?:\\s*\\+)?\\s*ban`).test(lbl);
                  const isBathGroup = !grp || grp.includes('ban');
                  return isNumericMatch && (lbl.includes('ban') || isBathGroup);
                });
                if (bathControl) {
                  activateControl(bathControl);
                  applied.minBathrooms = b;
                }
              }

              if (Array.isArray(filterData.features) && filterData.features.length > 0) {
                const matchedFeatures: string[] = [];
                for (const rawFeature of filterData.features) {
                  const normFeature = normalizeText(rawFeature);
                  const aliases = normFeature.includes('garaj')
                    ? ['plaza de garaje', 'garaje', 'parking']
                    : [normFeature];
                  const featControl = filterControls.find((ctrl) => {
                    const lbl = getControlLabel(ctrl);
                    return lbl.length <= 45 && aliases.some((alias) => lbl.includes(alias));
                  });
                  if (featControl) {
                    activateControl(featControl);
                    matchedFeatures.push(rawFeature);
                  }
                }
                if (matchedFeatures.length > 0) {
                  applied.features = matchedFeatures;
                }
              }

              return {
                success: Object.keys(applied).length > 0,
                applied,
                url: window.location.href,
              };
            },
            args: [
              {
                location: input.location ?? '',
                propertyType: input.propertyType ?? '',
                minPrice: typeof input.minPrice === 'number' ? input.minPrice : null,
                maxPrice: typeof input.maxPrice === 'number' ? input.maxPrice : null,
                minRooms: typeof input.minRooms === 'number' ? input.minRooms : null,
                minBathrooms: typeof input.minBathrooms === 'number' ? input.minBathrooms : null,
                features: Array.isArray(input.features) ? input.features : [],
              },
            ],
          });

          const execResult = results?.[0]?.result as FilterResult | undefined;
          console.log('[EngineDom] 🎯 Filtros aplicados en DOM:', execResult);
          patch = {
            status: 'idle',
            lastFiltered: execResult ?? { success: false, applied: {} },
            filteredEventId: (this.body?.filteredEventId ?? 0) + 1,
            ...this.buildSessionActionPatch(
              'filter_page',
              {
                location: input.location,
                propertyType: input.propertyType,
                minPrice: input.minPrice,
                maxPrice: input.maxPrice,
                minRooms: input.minRooms,
                minBathrooms: input.minBathrooms,
                features: input.features,
              },
              Boolean(execResult?.success),
              tabId,
              execResult?.url ?? beforeUrl,
            ),
            postActionInspectRequest: {
              tabId,
              beforeUrl,
              sequenceId: (this.body?.postActionInspectRequest?.sequenceId ?? 0) + 1,
            },
          };
        } catch (err) {
          patch = this.buildErrorPatch('dom.filter', err);
        }
      }
      this.updateDisposition(patch);
    })();
  }

  private handleInspect(signal: Signal): void {
    const parsed = inspectInputSchema.safeParse(this.resolvePayload(signal.value));
    const input = parsed.success ? parsed.data : {};

    void (async () => {
      if (input.delayMs && input.delayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, input.delayMs));
      }
      let patch: Partial<DomBody> | undefined;
      try {
        const api = extensionApi();
        const tabId = await this.resolveTargetTabId(input.tabId);
        const tab = await api.tabs.get(tabId).catch(() => undefined);
        const tabUrl = tab?.url ?? '';
        const isWeb = this.isWebTabUrl(tabUrl);
        let shouldRun = isWeb;

        if (input.trigger === 'dom-action') {
          const stayedInSamePage = !input.beforeUrl || !tabUrl || tabUrl === input.beforeUrl;
          shouldRun = Boolean(tab && isWeb && tab.status === 'complete' && stayedInSamePage);
        } else if (isWeb) {
          console.log(`[NavWorkflow] 3. EXEC | tool=inspect_page | tab=${tabId} | args=${JSON.stringify({ tabId })}`);
        }

        if (shouldRun) {
          const results = await api.scripting.executeScript({
            target: { tabId },
            func: extractDomCatalogInPage,
          });
          const catalog = results?.[0]?.result as PageActionCatalog | undefined;
          if (catalog) {
            console.log(
              `[NavWorkflow] 5. DOM_EXTRACTED | tab=${tabId} | trigger=${input.trigger ?? 'inspect'} | listings=${catalog.listings?.length ?? 0} | links=${catalog.links?.length ?? 0} | controls=${catalog.clickable?.length ?? 0} | specs=${catalog.specs?.length ?? 0} | url=${catalog.url}`,
            );
            patch = {
              lastCatalog: {
                ...catalog,
                tabId,
                trigger: input.trigger ?? 'inspect',
                timestamp: Date.now(),
              },
              lastInspectedUrl: catalog.url,
              inFlightInspectUrl: undefined,
              ...this.buildSessionFromCatalogPatch(catalog, tabId),
            };
          } else if (input.trigger !== 'dom-action') {
            patch = this.buildErrorPatch('dom.inspect', 'No inspection catalog returned');
          }
        }
      } catch (err) {
        if (input.trigger !== 'dom-action') {
          patch = this.buildErrorPatch('dom.inspect', err);
        }
      }
      if (patch) {
        this.updateDisposition(patch);
      }
    })();
  }

  private handleScroll(signal: Signal): void {
    const parsed = scrollInputSchema.safeParse(this.resolvePayload(signal.value));
    const input = parsed.success ? parsed.data : { direction: 'down' as const, amount: 500 };

    void (async () => {
      let patch: Partial<DomBody>;
      try {
        const api = extensionApi();
        const tabId = await this.resolveTargetTabId(input.tabId);
        const beforeUrl = (await api.tabs.get(tabId).catch(() => undefined))?.url;

        await api.scripting.executeScript({
          target: { tabId },
          func: (dir: 'up' | 'down', amt: number) => {
            const factor = dir === 'up' ? -1 : 1;
            const step = amt === 500 ? Math.max(amt, Math.round(window.innerHeight * 0.8)) : amt;
            window.scrollBy({ top: step * factor, behavior: 'smooth' });
          },
          args: [input.direction, input.amount],
        });

        patch = {
          status: 'idle',
          lastScrolled: { success: true },
          scrolledEventId: (this.body?.scrolledEventId ?? 0) + 1,
          ...this.buildSessionActionPatch(
            'scroll_page',
            { direction: input.direction, amount: input.amount },
            true,
            tabId,
            beforeUrl,
          ),
          postActionInspectRequest: {
            tabId,
            beforeUrl,
            sequenceId: (this.body?.postActionInspectRequest?.sequenceId ?? 0) + 1,
          },
        };
      } catch (err) {
        patch = this.buildErrorPatch('dom.scroll', err);
      }
      this.updateDisposition(patch);
    })();
  }

  private buildSessionActionPatch(
    tool: string,
    args: Record<string, unknown>,
    success: boolean,
    tabId?: number,
    url?: string,
  ): Partial<DomBody> {
    const prev = this.body?.lastDomSession;
    const effectiveUrl = url || prev?.url || '';
    const sessionId = computeDomSessionId(tabId ?? prev?.tabId ?? undefined, effectiveUrl);
    const sameSession = prev?.id === sessionId;
    const entry: DomHistoryAction = {
      tool,
      args,
      success,
      url: effectiveUrl || undefined,
      timestamp: Date.now(),
    };
    const nextHistory = [...(sameSession ? prev?.historyActions ?? [] : []), entry].slice(-30);
    const nextSession: DomSession = {
      id: sessionId,
      tabId: tabId ?? prev?.tabId ?? null,
      url: effectiveUrl,
      title: prev?.title ?? '',
      links: prev?.links ?? [],
      menu: prev?.menu ?? [],
      buttons: prev?.buttons ?? [],
      forms: prev?.forms ?? [],
      filters: prev?.filters ?? [],
      listings: prev?.listings ?? [],
      historyActions: nextHistory,
      timestamp: Date.now(),
    };
    return {
      lastDomSession: nextSession,
      domSessionEventId: (this.body?.domSessionEventId ?? 0) + 1,
    };
  }

  private buildSessionFromCatalogPatch(
    catalog: PageActionCatalog,
    tabId?: number,
  ): Partial<DomBody> {
    const prev = this.body?.lastDomSession;
    const sessionId = computeDomSessionId(tabId ?? catalog.tabId, catalog.url);
    const sameSession = prev?.id === sessionId;
    const nextSession: DomSession = {
      id: sessionId,
      tabId: tabId ?? catalog.tabId ?? null,
      url: catalog.url,
      title: catalog.title,
      links: catalog.links ?? [],
      menu: catalog.menu ?? [],
      buttons: (catalog.clickable ?? [])
        .map((item) => item.text || item.selector || '')
        .filter(Boolean),
      forms: catalog.forms ?? [],
      filters: (catalog.filters ?? [])
        .map((item) => item.label || item.type || '')
        .filter(Boolean),
      listings: catalog.listings ?? [],
      historyActions: sameSession ? prev?.historyActions ?? [] : [],
      timestamp: Date.now(),
    };
    return {
      lastDomSession: nextSession,
      domSessionEventId: (this.body?.domSessionEventId ?? 0) + 1,
    };
  }

  @onDispositionChanged<number | undefined>('domSessionEventId')
  private onDomSessionEmit(eventId: number | undefined): void {
    if (eventId && this.body?.lastDomSession) {
      void storage.set(DOM_SESSION_STORAGE_KEY, this.body.lastDomSession);
      this.pulse(SignalType.SESSION, this.body.lastDomSession);
    }
  }

  @onDispositionChanged<PageActionCatalog | undefined>('lastCatalog')
  private onLastCatalogEmitActions(catalog: PageActionCatalog | undefined): void {
    if (catalog) {
      this.pulse(SignalType.ACTIONS, catalog);
    }
  }
}

export default EngineDom;
