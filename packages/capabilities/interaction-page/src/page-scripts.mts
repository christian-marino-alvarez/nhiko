import type {
  ClickedResult,
  DropdownSelectedResult,
  EventCapturedResult,
  FieldFilledResult,
  FormFilledResult,
  FormItemsListedResult,
  LinksListedResult,
  MenuItemsListedResult,
  PageMap,
  ScrolledResult,
  TextReadResult,
} from './types.mjs';

export interface PageClickScriptArgs {
  selector: string;
  text: string;
  role: string;
  index: number;
}

export interface PageScrollScriptArgs {
  direction: 'up' | 'down' | 'top' | 'bottom';
  amount: number;
  selector: string;
  behavior: 'smooth' | 'instant' | 'auto';
}

export interface PageListenEventScriptArgs {
  eventName: string;
  selector: string;
  timeoutMs: number;
}

export interface PageSelectDropdownScriptArgs {
  selector: string;
  label: string;
  value: string;
  optionText: string;
  optionIndex: number;
}

export interface PageReadTextScriptArgs {
  selector: string;
  maxLength: number;
}

export interface PageListLinksScriptArgs {
  selector: string;
  filterText: string;
  limit: number;
  includeHref: boolean;
}

export interface PageListMenuItemsScriptArgs {
  selector: string;
  limit: number;
}

export interface PageListFormItemsScriptArgs {
  selector: string;
  limit: number;
}

export interface PageFillFormFieldArg {
  selector: string;
  label: string;
  name: string;
  placeholder: string;
  value: string;
  hasChecked: boolean;
  checked: boolean;
}

export interface PageFillFormScriptArgs {
  formSelector: string;
  fields: PageFillFormFieldArg[];
  submit: boolean;
}

export interface PageFillFieldScriptArgs {
  selector: string;
  label: string;
  placeholder: string;
  value: string;
  clearFirst: boolean;
  submit: boolean;
}

export function pageClickScript(args: PageClickScriptArgs): ClickedResult {
  const normalize = (raw: string | null | undefined): string =>
    (raw ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();

  const isVisible = (el: Element): boolean => {
    const rect = el.getBoundingClientRect();
    const style = window.getComputedStyle(el);
    return (
      rect.width > 0 &&
      rect.height > 0 &&
      style.display !== 'none' &&
      style.visibility !== 'hidden' &&
      style.opacity !== '0'
    );
  };

  const buildSelector = (el: Element): string => {
    const htmlEl = el as HTMLElement;
    let sel = el.tagName.toLowerCase();
    if (htmlEl.id) {
      sel = `#${CSS.escape(htmlEl.id)}`;
    } else if (el.getAttribute('name')) {
      sel = `${sel}[name="${CSS.escape(el.getAttribute('name') ?? '')}"]`;
    } else if (el.getAttribute('aria-label')) {
      sel = `${sel}[aria-label="${CSS.escape(el.getAttribute('aria-label') ?? '')}"]`;
    }
    return sel;
  };

  const rawSelector = args.selector.trim();
  const targetText = normalize(args.text);
  const targetRole = normalize(args.role);
  const targetIndex = args.index >= 0 ? args.index : 0;
  let target: HTMLElement | null = null;

  const isGenericTag = /^(a|button|span|div|li|p|h[1-6]|summary|label|input)$/i.test(rawSelector);
  if (rawSelector && !isGenericTag && !/^https?:\/\//i.test(rawSelector)) {
    try {
      const matches = Array.from(document.querySelectorAll<HTMLElement>(rawSelector)).filter(isVisible);
      target = matches[targetIndex] ?? matches[0] ?? null;
    } catch {
      target = null;
    }
  }

  if (!target && (targetText || targetRole || isGenericTag)) {
    const query = targetRole
      ? `[role="${targetRole}"], ${targetRole}`
      : isGenericTag
        ? rawSelector
        : 'a, button, summary, [role="button"], [role="link"], [role="tab"], [role="menuitem"], [aria-expanded], input[type="submit"], input[type="button"], h1, h2, h3, h4';
    let candidates: HTMLElement[] = [];
    try {
      candidates = Array.from(document.querySelectorAll<HTMLElement>(query)).filter(isVisible);
    } catch {
      candidates = Array.from(
        document.querySelectorAll<HTMLElement>(
          'a, button, summary, [role="button"], [role="link"], [role="tab"], [role="menuitem"]',
        ),
      ).filter(isVisible);
    }

    const exactMatches: HTMLElement[] = [];
    const partialMatches: HTMLElement[] = [];

    for (const el of candidates) {
      const label = normalize(
        el.innerText || el.textContent || el.getAttribute('aria-label') || el.getAttribute('title') || '',
      );
      if (!targetText) {
        exactMatches.push(el);
      } else if (label === targetText) {
        exactMatches.push(el);
      } else if (label.includes(targetText)) {
        partialMatches.push(el);
      }
    }

    const pool = exactMatches.length > 0 ? exactMatches : partialMatches;
    const chosen = pool[targetIndex] ?? pool[0] ?? null;
    if (chosen) {
      target =
        (chosen.closest(
          'a[href], button, summary, [role="button"], [role="link"], [role="tab"], [role="menuitem"], [aria-expanded]',
        ) as HTMLElement | null) ?? chosen;
    }
  }

  let clicked = false;
  let matchedText: string | undefined;
  let matchedSelector: string | undefined;
  let tagName: string | undefined;

  if (target) {
    if (target.tagName === 'A' && target.getAttribute('target') === '_blank') {
      target.removeAttribute('target');
    }
    target.scrollIntoView({ block: 'center', behavior: 'instant' });
    target.focus?.();
    target.click();
    clicked = true;
    matchedText = (
      target.innerText ||
      target.textContent ||
      target.getAttribute('aria-label') ||
      ''
    )
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 120);
    matchedSelector = buildSelector(target);
    tagName = target.tagName.toLowerCase();
  }

  return {
    clicked,
    ...(matchedText ? { matchedText } : {}),
    ...(matchedSelector ? { matchedSelector } : {}),
    ...(tagName ? { tagName } : {}),
    url: window.location.href,
    title: document.title,
    timestamp: Date.now(),
  };
}

export function pageScrollScript(args: PageScrollScriptArgs): ScrolledResult {
  const behavior: ScrollBehavior = args.behavior;
  const selector = args.selector.trim();
  let container: HTMLElement | null = null;

  if (selector) {
    try {
      container = document.querySelector<HTMLElement>(selector);
    } catch {
      container = null;
    }
  }

  const amount = args.amount > 0 ? args.amount : Math.round(window.innerHeight * 0.8);
  let scrollX = 0;
  let scrollY = 0;
  let maxScrollY = 0;

  if (container) {
    const maxY = Math.max(0, container.scrollHeight - container.clientHeight);
    if (args.direction === 'top') {
      container.scrollTo({ top: 0, behavior });
    } else if (args.direction === 'bottom') {
      container.scrollTo({ top: maxY, behavior });
    } else if (args.direction === 'up') {
      container.scrollBy({ top: -amount, behavior });
    } else {
      container.scrollBy({ top: amount, behavior });
    }
    scrollX = Math.round(container.scrollLeft);
    scrollY = Math.round(container.scrollTop);
    maxScrollY = Math.round(maxY);
  } else {
    const docEl = document.documentElement;
    const maxY = Math.max(0, (docEl.scrollHeight || document.body.scrollHeight) - window.innerHeight);
    if (args.direction === 'top') {
      window.scrollTo({ top: 0, behavior });
    } else if (args.direction === 'bottom') {
      window.scrollTo({ top: maxY, behavior });
    } else if (args.direction === 'up') {
      window.scrollBy({ top: -amount, behavior });
    } else {
      window.scrollBy({ top: amount, behavior });
    }
    scrollX = Math.round(window.scrollX);
    scrollY = Math.round(window.scrollY);
    maxScrollY = Math.round(maxY);
  }

  return {
    scrolled: true,
    direction: args.direction,
    scrollX,
    scrollY,
    maxScrollY,
    url: window.location.href,
    timestamp: Date.now(),
  };
}

export function pageListenEventScript(
  args: PageListenEventScriptArgs,
): Promise<EventCapturedResult> {
  return new Promise((resolve) => {
    const eventName = args.eventName.trim();
    const selector = args.selector.trim();
    const timeoutMs = Math.max(200, Math.min(args.timeoutMs || 10_000, 30_000));
    let target: EventTarget = document;

    if (selector) {
      try {
        const found = document.querySelector(selector);
        if (found) {
          target = found;
        }
      } catch {
        target = document;
      }
    }

    let settled = false;
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        target.removeEventListener(eventName, listener, true);
        resolve({
          eventName,
          fired: false,
          timedOut: true,
          ...(selector ? { targetSelector: selector } : {}),
          url: window.location.href,
          timestamp: Date.now(),
        });
      }
    }, timeoutMs);

    const listener = (event: Event): void => {
      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        target.removeEventListener(eventName, listener, true);
        const el = event.target instanceof Element ? event.target : null;
        const htmlEl = el as HTMLElement | null;
        const inputEl = el as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null;
        const text = (htmlEl?.innerText || el?.textContent || '')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 160);
        const value = typeof inputEl?.value === 'string' ? inputEl.value.slice(0, 160) : undefined;
        resolve({
          eventName,
          fired: true,
          timedOut: false,
          ...(el ? { targetTag: el.tagName.toLowerCase() } : {}),
          ...(htmlEl?.id ? { targetId: htmlEl.id } : {}),
          ...(selector ? { targetSelector: selector } : {}),
          ...(text ? { targetText: text } : {}),
          ...(value !== undefined ? { targetValue: value } : {}),
          url: window.location.href,
          timestamp: Date.now(),
        });
      }
    };

    target.addEventListener(eventName, listener, { capture: true, once: true });
  });
}

export function pageSelectDropdownScript(
  args: PageSelectDropdownScriptArgs,
): DropdownSelectedResult {
  const normalize = (raw: string | null | undefined): string =>
    (raw ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();

  const resolveFieldLabel = (el: Element): string => {
    const id = el.getAttribute('id');
    const explicit = id ? document.querySelector(`label[for="${CSS.escape(id)}"]`) : null;
    const wrapping = el.closest('label');
    return normalize(
      explicit?.textContent ||
        wrapping?.textContent ||
        el.getAttribute('aria-label') ||
        el.getAttribute('name') ||
        '',
    );
  };

  const selector = args.selector.trim();
  const targetLabel = normalize(args.label);
  const targetValue = normalize(args.value);
  const targetText = normalize(args.optionText || args.value);
  const optionIndex = args.optionIndex;

  let selectEl: HTMLSelectElement | null = null;
  if (selector) {
    try {
      const candidate = document.querySelector(selector);
      if (candidate instanceof HTMLSelectElement) {
        selectEl = candidate;
      }
    } catch {
      selectEl = null;
    }
  }

  if (!selectEl) {
    const allSelects = Array.from(document.querySelectorAll<HTMLSelectElement>('select'));
    if (targetLabel) {
      selectEl =
        allSelects.find((el) => resolveFieldLabel(el).includes(targetLabel)) ?? null;
    }
    if (!selectEl && (targetValue || targetText)) {
      selectEl =
        allSelects.find((el) =>
          Array.from(el.options).some(
            (opt) =>
              normalize(opt.value) === targetValue ||
              normalize(opt.textContent) === targetText ||
              normalize(opt.textContent).includes(targetText),
          ),
        ) ?? null;
    }
    if (!selectEl && allSelects.length === 1) {
      selectEl = allSelects[0];
    }
  }

  let selected = false;
  let selectedValue: string | undefined;
  let selectedText: string | undefined;
  let matchedSelector: string | undefined;

  if (selectEl) {
    const options = Array.from(selectEl.options);
    let chosen: HTMLOptionElement | undefined;
    if (optionIndex >= 0 && optionIndex < options.length) {
      chosen = options[optionIndex];
    } else {
      chosen =
        options.find((opt) => targetValue && normalize(opt.value) === targetValue) ??
        options.find((opt) => targetText && normalize(opt.textContent) === targetText) ??
        options.find((opt) => targetText && normalize(opt.textContent).includes(targetText));
    }

    if (chosen) {
      selectEl.value = chosen.value;
      selectEl.dispatchEvent(new Event('input', { bubbles: true }));
      selectEl.dispatchEvent(new Event('change', { bubbles: true }));
      selected = true;
      selectedValue = chosen.value;
      selectedText = (chosen.textContent ?? '').trim();
      matchedSelector = selectEl.id
        ? `#${CSS.escape(selectEl.id)}`
        : selectEl.name
          ? `select[name="${CSS.escape(selectEl.name)}"]`
          : 'select';
    }
  } else {
    const ariaOptions = Array.from(
      document.querySelectorAll<HTMLElement>('[role="option"], [role="menuitemradio"], [role="menuitem"]'),
    );
    const chosenAria = ariaOptions.find((el) => {
      const label = normalize(el.innerText || el.textContent || el.getAttribute('aria-label'));
      return Boolean(targetText && (label === targetText || label.includes(targetText)));
    });
    if (chosenAria) {
      chosenAria.click();
      selected = true;
      selectedText = (chosenAria.innerText || chosenAria.textContent || '').trim();
      selectedValue = chosenAria.getAttribute('data-value') ?? selectedText;
      matchedSelector = chosenAria.id ? `#${CSS.escape(chosenAria.id)}` : `[role="${chosenAria.getAttribute('role') ?? 'option'}"]`;
    }
  }

  return {
    selected,
    ...(selectedValue !== undefined ? { selectedValue } : {}),
    ...(selectedText !== undefined ? { selectedText } : {}),
    ...(matchedSelector ? { selector: matchedSelector } : {}),
    url: window.location.href,
    timestamp: Date.now(),
  };
}

export function pageReadTextScript(args: PageReadTextScriptArgs): TextReadResult {
  const selector = args.selector.trim();
  const maxLength = Math.max(100, args.maxLength || 4_000);
  let target: HTMLElement = document.body;

  if (selector) {
    try {
      const found = document.querySelector<HTMLElement>(selector);
      if (found) {
        target = found;
      }
    } catch {
      target = document.body;
    }
  }

  const rawText = (target?.innerText || target?.textContent || '')
    .replace(/\r/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  const truncated = rawText.length > maxLength;
  const text = truncated ? rawText.slice(0, maxLength) : rawText;

  return {
    text,
    truncated,
    totalLength: rawText.length,
    ...(selector ? { selector } : {}),
    url: window.location.href,
    title: document.title,
    timestamp: Date.now(),
  };
}

export function pageListLinksScript(args: PageListLinksScriptArgs): LinksListedResult {
  const normalize = (raw: string | null | undefined): string =>
    (raw ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();

  const isVisible = (el: Element): boolean => {
    const rect = el.getBoundingClientRect();
    const style = window.getComputedStyle(el);
    return (
      rect.width > 0 &&
      rect.height > 0 &&
      style.display !== 'none' &&
      style.visibility !== 'hidden' &&
      style.opacity !== '0'
    );
  };

  const rootSelector = args.selector.trim();
  let root: ParentNode = document;
  if (rootSelector) {
    try {
      root = document.querySelector(rootSelector) ?? document;
    } catch {
      root = document;
    }
  }

  const filter = normalize(args.filterText);
  const limit = Math.max(1, args.limit || 40);
  const anchors = Array.from(root.querySelectorAll<HTMLAnchorElement>('a[href]')).filter(isVisible);
  const seen = new Set<string>();
  const links: Array<{ text: string; href?: string; selector: string }> = [];
  let totalFound = 0;

  for (let i = 0; i < anchors.length; i += 1) {
    const anchor = anchors[i];
    const text = (
      anchor.innerText ||
      anchor.textContent ||
      anchor.getAttribute('aria-label') ||
      anchor.getAttribute('title') ||
      ''
    )
      .replace(/\s+/g, ' ')
      .trim();
    if (!text) continue;
    if (filter && !normalize(text).includes(filter) && !normalize(anchor.href).includes(filter)) {
      continue;
    }
    const dedupeKey = `${normalize(text)}|${anchor.href}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    totalFound += 1;

    if (links.length < limit) {
      const selector = anchor.id
        ? `#${CSS.escape(anchor.id)}`
        : `a[href="${CSS.escape(anchor.getAttribute('href') ?? '')}"]`;
      links.push({
        text: text.slice(0, 140),
        ...(args.includeHref ? { href: anchor.href } : {}),
        selector,
      });
    }
  }

  return {
    links,
    totalFound,
    url: window.location.href,
    title: document.title,
    timestamp: Date.now(),
  };
}

export function pageListMenuItemsScript(
  args: PageListMenuItemsScriptArgs,
): MenuItemsListedResult {
  const isVisible = (el: Element): boolean => {
    const rect = el.getBoundingClientRect();
    const style = window.getComputedStyle(el);
    return (
      rect.width > 0 &&
      rect.height > 0 &&
      style.display !== 'none' &&
      style.visibility !== 'hidden' &&
      style.opacity !== '0'
    );
  };

  const rootSelector = args.selector.trim();
  const limit = Math.max(1, args.limit || 40);
  let containers: Element[] = [];

  if (rootSelector) {
    try {
      containers = Array.from(document.querySelectorAll(rootSelector));
    } catch {
      containers = [];
    }
  } else {
    containers = Array.from(
      document.querySelectorAll('nav, [role="navigation"], [role="menu"], [role="menubar"], header'),
    );
  }

  const seen = new Set<string>();
  const items: Array<{
    text: string;
    selector: string;
    role?: string;
    menuLabel?: string;
    expanded?: boolean;
    active?: boolean;
  }> = [];
  let totalFound = 0;

  for (const container of containers) {
    const menuLabel =
      container.getAttribute('aria-label') ||
      container.getAttribute('id') ||
      container.tagName.toLowerCase();
    const candidates = Array.from(
      container.querySelectorAll<HTMLElement>(
        'a, button, [role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"], [role="tab"]',
      ),
    ).filter(isVisible);

    for (const el of candidates) {
      const text = (
        el.innerText ||
        el.textContent ||
        el.getAttribute('aria-label') ||
        el.getAttribute('title') ||
        ''
      )
        .replace(/\s+/g, ' ')
        .trim();
      if (!text) continue;
      const dedupeKey = `${menuLabel}|${text.toLowerCase()}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      totalFound += 1;

      if (items.length < limit) {
        const selector = el.id
          ? `#${CSS.escape(el.id)}`
          : el.tagName === 'A' && el.getAttribute('href')
            ? `a[href="${CSS.escape(el.getAttribute('href') ?? '')}"]`
            : `${el.tagName.toLowerCase()}`;
        const ariaExpanded = el.getAttribute('aria-expanded');
        const ariaCurrent = el.getAttribute('aria-current');
        items.push({
          text: text.slice(0, 120),
          selector,
          ...(el.getAttribute('role') ? { role: el.getAttribute('role') ?? undefined } : {}),
          ...(menuLabel ? { menuLabel } : {}),
          ...(ariaExpanded !== null ? { expanded: ariaExpanded === 'true' } : {}),
          ...(ariaCurrent !== null ? { active: ariaCurrent !== 'false' } : {}),
        });
      }
    }
  }

  return {
    items,
    totalFound,
    url: window.location.href,
    title: document.title,
    timestamp: Date.now(),
  };
}

export function pageListFormItemsScript(
  args: PageListFormItemsScriptArgs,
): FormItemsListedResult {
  const isVisible = (el: Element): boolean => {
    const rect = el.getBoundingClientRect();
    const style = window.getComputedStyle(el);
    return (
      rect.width > 0 &&
      rect.height > 0 &&
      style.display !== 'none' &&
      style.visibility !== 'hidden' &&
      style.opacity !== '0'
    );
  };

  const resolveLabel = (el: Element): string | undefined => {
    const id = el.getAttribute('id');
    const explicit = id ? document.querySelector(`label[for="${CSS.escape(id)}"]`) : null;
    const wrapping = el.closest('label');
    const legend = el.closest('fieldset')?.querySelector('legend');
    const text = (
      explicit?.textContent ||
      wrapping?.textContent ||
      el.getAttribute('aria-label') ||
      legend?.textContent ||
      ''
    )
      .replace(/\s+/g, ' ')
      .trim();
    return text ? text.slice(0, 120) : undefined;
  };

  const buildFieldSelector = (el: HTMLElement): string => {
    let sel = el.tagName.toLowerCase();
    if (el.id) {
      sel = `#${CSS.escape(el.id)}`;
    } else if (el.getAttribute('name')) {
      sel = `${sel}[name="${CSS.escape(el.getAttribute('name') ?? '')}"]`;
    } else if (el.getAttribute('placeholder')) {
      sel = `${sel}[placeholder="${CSS.escape(el.getAttribute('placeholder') ?? '')}"]`;
    }
    return sel;
  };

  const rootSelector = args.selector.trim();
  const limit = Math.max(1, args.limit || 40);
  let formElements: Element[] = [];

  if (rootSelector) {
    try {
      formElements = Array.from(document.querySelectorAll(rootSelector));
    } catch {
      formElements = [];
    }
  } else {
    formElements = Array.from(document.querySelectorAll('form'));
  }

  if (formElements.length === 0) {
    formElements = [document.body];
  }

  const forms: FormItemsListedResult['forms'] = [];
  let totalFields = 0;

  for (let formIdx = 0; formIdx < formElements.length; formIdx += 1) {
    const formEl = formElements[formIdx];
    const controls = Array.from(
      formEl.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
        'input:not([type="hidden"]), textarea, select',
      ),
    ).filter(isVisible);

    const fields: FormItemsListedResult['forms'][number]['fields'] = [];
    for (const control of controls) {
      if (totalFields >= limit) break;
      totalFields += 1;
      const tag = control.tagName.toLowerCase();
      const inputType =
        control instanceof HTMLInputElement
          ? (control.type || 'text').toLowerCase()
          : tag;
      const label = resolveLabel(control);
      const placeholder =
        'placeholder' in control && typeof control.placeholder === 'string' && control.placeholder.trim()
          ? control.placeholder.trim()
          : undefined;
      const isPassword = inputType === 'password';
      const value = isPassword ? '' : (control.value ?? '').slice(0, 160);
      const checked =
        control instanceof HTMLInputElement && (inputType === 'checkbox' || inputType === 'radio')
          ? control.checked
          : undefined;
      const options =
        control instanceof HTMLSelectElement
          ? Array.from(control.options)
              .slice(0, 30)
              .map((opt) => ({ value: opt.value, text: (opt.textContent ?? '').trim() }))
          : undefined;

      fields.push({
        selector: buildFieldSelector(control),
        tag,
        type: inputType,
        ...(control.name ? { name: control.name } : {}),
        ...(control.id ? { id: control.id } : {}),
        ...(label ? { label } : {}),
        ...(placeholder ? { placeholder } : {}),
        ...(value ? { value } : {}),
        ...(control.required ? { required: true } : {}),
        ...(control.disabled ? { disabled: true } : {}),
        ...(checked !== undefined ? { checked } : {}),
        ...(options && options.length > 0 ? { options } : {}),
      });
    }

    if (fields.length > 0) {
      const htmlForm = formEl instanceof HTMLFormElement ? formEl : null;
      const formSelector = htmlForm?.id
        ? `#${CSS.escape(htmlForm.id)}`
        : htmlForm?.name
          ? `form[name="${CSS.escape(htmlForm.name)}"]`
          : htmlForm
            ? `form:nth-of-type(${formIdx + 1})`
            : 'body';
      forms.push({
        selector: formSelector,
        ...(htmlForm?.id ? { id: htmlForm.id } : {}),
        ...(htmlForm?.name ? { name: htmlForm.name } : {}),
        ...(htmlForm?.getAttribute('action') ? { action: htmlForm.getAttribute('action') ?? undefined } : {}),
        ...(htmlForm?.method ? { method: htmlForm.method } : {}),
        fields,
      });
    }
  }

  return {
    forms,
    totalFields,
    url: window.location.href,
    title: document.title,
    timestamp: Date.now(),
  };
}

export function pageFillFormScript(args: PageFillFormScriptArgs): FormFilledResult {
  const normalize = (raw: string | null | undefined): string =>
    (raw ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();

  const setNativeValue = (
    el: HTMLInputElement | HTMLTextAreaElement,
    value: string,
  ): void => {
    const proto =
      el instanceof HTMLTextAreaElement
        ? HTMLTextAreaElement.prototype
        : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
    if (setter) {
      setter.call(el, value);
    } else {
      el.value = value;
    }
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  };

  const resolveLabel = (el: Element): string => {
    const id = el.getAttribute('id');
    const explicit = id ? document.querySelector(`label[for="${CSS.escape(id)}"]`) : null;
    const wrapping = el.closest('label');
    return normalize(
      explicit?.textContent ||
        wrapping?.textContent ||
        el.getAttribute('aria-label') ||
        el.getAttribute('placeholder') ||
        el.getAttribute('name') ||
        '',
    );
  };

  const formSelector = args.formSelector.trim();
  let scope: ParentNode = document;
  let formEl: HTMLFormElement | null = null;

  if (formSelector) {
    try {
      const candidate = document.querySelector(formSelector);
      if (candidate) {
        scope = candidate;
        if (candidate instanceof HTMLFormElement) {
          formEl = candidate;
        }
      }
    } catch {
      scope = document;
    }
  }

  const allControls = Array.from(
    scope.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
      'input:not([type="hidden"]), textarea, select',
    ),
  );

  const outcomes: FormFilledResult['outcomes'] = [];
  let filledCount = 0;

  for (const field of args.fields) {
    let target: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null = null;
    const sel = field.selector.trim();
    if (sel) {
      try {
        const candidate = scope.querySelector(sel);
        if (
          candidate instanceof HTMLInputElement ||
          candidate instanceof HTMLTextAreaElement ||
          candidate instanceof HTMLSelectElement
        ) {
          target = candidate;
        }
      } catch {
        target = null;
      }
    }

    if (!target && field.name.trim()) {
      const nameNeedle = normalize(field.name);
      target = allControls.find((el) => normalize(el.name) === nameNeedle) ?? null;
    }

    if (!target && field.label.trim()) {
      const labelNeedle = normalize(field.label);
      target =
        allControls.find((el) => resolveLabel(el) === labelNeedle) ??
        allControls.find((el) => resolveLabel(el).includes(labelNeedle)) ??
        null;
    }

    if (!target && field.placeholder.trim()) {
      const placeholderNeedle = normalize(field.placeholder);
      target =
        allControls.find(
          (el) =>
            'placeholder' in el &&
            normalize((el as HTMLInputElement).placeholder).includes(placeholderNeedle),
        ) ?? null;
    }

    if (!target) {
      outcomes.push({
        ...(sel ? { selector: sel } : {}),
        ...(field.label ? { label: field.label } : {}),
        ...(field.name ? { name: field.name } : {}),
        filled: false,
        reason: 'Field not found',
      });
      continue;
    }

    if (!formEl && target.form) {
      formEl = target.form;
    }

    if (target instanceof HTMLSelectElement) {
      const needle = normalize(field.value);
      const opt = Array.from(target.options).find(
        (o) => normalize(o.value) === needle || normalize(o.textContent).includes(needle),
      );
      if (opt) {
        target.value = opt.value;
        target.dispatchEvent(new Event('input', { bubbles: true }));
        target.dispatchEvent(new Event('change', { bubbles: true }));
        filledCount += 1;
        outcomes.push({
          ...(sel ? { selector: sel } : {}),
          ...(field.label ? { label: field.label } : {}),
          ...(field.name ? { name: field.name } : {}),
          filled: true,
          value: opt.value,
        });
      } else {
        outcomes.push({
          ...(sel ? { selector: sel } : {}),
          ...(field.label ? { label: field.label } : {}),
          ...(field.name ? { name: field.name } : {}),
          filled: false,
          reason: 'Option not found',
        });
      }
    } else if (
      target instanceof HTMLInputElement &&
      (target.type === 'checkbox' || target.type === 'radio')
    ) {
      const desired = field.hasChecked ? field.checked : field.value.toLowerCase() !== 'false';
      target.checked = desired;
      target.dispatchEvent(new Event('input', { bubbles: true }));
      target.dispatchEvent(new Event('change', { bubbles: true }));
      filledCount += 1;
      outcomes.push({
        ...(sel ? { selector: sel } : {}),
        ...(field.label ? { label: field.label } : {}),
        ...(field.name ? { name: field.name } : {}),
        filled: true,
        value: String(desired),
      });
    } else {
      target.focus();
      setNativeValue(target, field.value);
      filledCount += 1;
      outcomes.push({
        ...(sel ? { selector: sel } : {}),
        ...(field.label ? { label: field.label } : {}),
        ...(field.name ? { name: field.name } : {}),
        filled: true,
        value: field.value,
      });
    }
  }

  let submitted = false;
  if (args.submit && formEl) {
    if (typeof formEl.requestSubmit === 'function') {
      formEl.requestSubmit();
    } else {
      formEl.submit();
    }
    submitted = true;
  }

  return {
    filledCount,
    totalRequested: args.fields.length,
    submitted,
    outcomes,
    url: window.location.href,
    timestamp: Date.now(),
  };
}

export function pageFillFieldScript(args: PageFillFieldScriptArgs): FieldFilledResult {
  const normalize = (raw: string | null | undefined): string =>
    (raw ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();

  const isVisible = (el: Element): boolean => {
    const rect = el.getBoundingClientRect();
    const style = window.getComputedStyle(el);
    return (
      rect.width > 0 &&
      rect.height > 0 &&
      style.display !== 'none' &&
      style.visibility !== 'hidden' &&
      style.opacity !== '0'
    );
  };

  const resolveLabel = (el: Element): string => {
    const id = el.getAttribute('id');
    const explicit = id ? document.querySelector(`label[for="${CSS.escape(id)}"]`) : null;
    const wrapping = el.closest('label');
    return normalize(
      explicit?.textContent ||
        wrapping?.textContent ||
        el.getAttribute('aria-label') ||
        el.getAttribute('placeholder') ||
        el.getAttribute('name') ||
        '',
    );
  };

  const selector = args.selector.trim();
  const labelNeedle = normalize(args.label);
  const placeholderNeedle = normalize(args.placeholder);
  let target: HTMLInputElement | HTMLTextAreaElement | null = null;

  if (selector) {
    try {
      const candidate = document.querySelector(selector);
      if (candidate instanceof HTMLInputElement || candidate instanceof HTMLTextAreaElement) {
        target = candidate;
      }
    } catch {
      target = null;
    }
  }

  if (!target) {
    const candidates = Array.from(
      document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
        'input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="submit"]):not([type="button"]), textarea',
      ),
    ).filter(isVisible);

    if (labelNeedle) {
      target =
        candidates.find((el) => resolveLabel(el) === labelNeedle) ??
        candidates.find((el) => resolveLabel(el).includes(labelNeedle)) ??
        null;
    }
    if (!target && placeholderNeedle) {
      target =
        candidates.find((el) => normalize(el.placeholder).includes(placeholderNeedle)) ?? null;
    }
    if (!target && !labelNeedle && !placeholderNeedle && candidates.length > 0) {
      target = candidates[0];
    }
  }

  let filled = false;
  let submitted = false;
  let matchedSelector: string | undefined;
  let tagName: string | undefined;

  if (target) {
    const nextValue = args.clearFirst ? args.value : `${target.value}${args.value}`;
    const proto =
      target instanceof HTMLTextAreaElement
        ? HTMLTextAreaElement.prototype
        : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
    target.scrollIntoView({ block: 'center', behavior: 'instant' });
    target.focus();
    if (setter) {
      setter.call(target, nextValue);
    } else {
      target.value = nextValue;
    }
    target.dispatchEvent(new Event('input', { bubbles: true }));
    target.dispatchEvent(new Event('change', { bubbles: true }));
    filled = true;
    tagName = target.tagName.toLowerCase();
    matchedSelector = target.id
      ? `#${CSS.escape(target.id)}`
      : target.name
        ? `${tagName}[name="${CSS.escape(target.name)}"]`
        : tagName;

    if (args.submit) {
      target.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }),
      );
      target.dispatchEvent(
        new KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', bubbles: true }),
      );
      if (target.form && typeof target.form.requestSubmit === 'function') {
        target.form.requestSubmit();
      }
      submitted = true;
    }
  }

  return {
    filled,
    ...(matchedSelector ? { selector: matchedSelector } : {}),
    ...(tagName ? { tagName } : {}),
    value: args.value,
    submitted,
    url: window.location.href,
    timestamp: Date.now(),
  };
}

export function extractPageMapScript(): PageMap {
  const isVisible = (el: Element): boolean => {
    const rect = el.getBoundingClientRect();
    const style = window.getComputedStyle(el);
    return (
      rect.width > 0 &&
      rect.height > 0 &&
      style.display !== 'none' &&
      style.visibility !== 'hidden' &&
      style.opacity !== '0'
    );
  };

  const getRect = (el: Element) => {
    const r = el.getBoundingClientRect();
    return {
      x: Math.round(r.left),
      y: Math.round(r.top),
      width: Math.round(r.width),
      height: Math.round(r.height),
    };
  };

  const buildSelector = (el: Element): string => {
    const htmlEl = el as HTMLElement;
    let sel = el.tagName.toLowerCase();
    if (htmlEl.id) {
      sel = `#${CSS.escape(htmlEl.id)}`;
    } else if (el.getAttribute('name')) {
      sel = `${sel}[name="${CSS.escape(el.getAttribute('name') ?? '')}"]`;
    } else if (el.getAttribute('aria-label')) {
      sel = `${sel}[aria-label="${CSS.escape(el.getAttribute('aria-label') ?? '')}"]`;
    } else if (el.getAttribute('placeholder')) {
      sel = `${sel}[placeholder="${CSS.escape(el.getAttribute('placeholder') ?? '')}"]`;
    } else if (el.tagName === 'A' && el.getAttribute('href')) {
      const href = (el.getAttribute('href') ?? '').slice(0, 140);
      sel = `a[href="${CSS.escape(href)}"]`;
    }
    return sel;
  };

  const resolveLabel = (el: Element): string | undefined => {
    const id = el.getAttribute('id');
    const explicit = id ? document.querySelector(`label[for="${CSS.escape(id)}"]`) : null;
    const wrapping = el.closest('label');
    const legend = el.closest('fieldset')?.querySelector('legend');
    const text = (
      explicit?.textContent ||
      wrapping?.textContent ||
      el.getAttribute('aria-label') ||
      legend?.textContent ||
      ''
    )
      .replace(/\s+/g, ' ')
      .trim();
    return text ? text.slice(0, 100) : undefined;
  };

  const describeInput = (
    control: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement,
  ) => {
    const tag = control.tagName.toLowerCase();
    const inputType =
      control instanceof HTMLInputElement
        ? (control.type || 'text').toLowerCase()
        : tag;
    const label = resolveLabel(control);
    const placeholder =
      'placeholder' in control &&
      typeof control.placeholder === 'string' &&
      control.placeholder.trim()
        ? control.placeholder.trim().slice(0, 80)
        : undefined;
    const value = inputType === 'password' ? '' : (control.value ?? '').slice(0, 120);
    const options =
      control instanceof HTMLSelectElement
        ? Array.from(control.options)
            .slice(0, 15)
            .map((opt) => ({
              value: opt.value,
              text: (opt.textContent ?? '').trim().slice(0, 60),
            }))
        : undefined;

    return {
      selector: buildSelector(control),
      tag,
      type: inputType,
      ...(control.name ? { name: control.name } : {}),
      ...(control.id ? { id: control.id } : {}),
      ...(label ? { label } : {}),
      ...(placeholder ? { placeholder } : {}),
      visible: isVisible(control),
      ...(control.required ? { required: true } : {}),
      ...(control.disabled ? { disabled: true } : {}),
      ...(value ? { value } : {}),
      ...(options && options.length > 0 ? { options } : {}),
    };
  };

  const rawTextExcerpt =
    (document.querySelector('main, [role="main"]') as HTMLElement | null)?.innerText ||
    document.body?.innerText ||
    '';
  const textExcerpt = rawTextExcerpt.replace(/\s+/g, ' ').trim().slice(0, 3500);

  const rawDescription =
    document.querySelector('meta[name="description"]')?.getAttribute('content') ||
    document.querySelector('meta[property="og:description"]')?.getAttribute('content') ||
    '';
  const mainFallback = !rawDescription.trim()
    ? (document.querySelector('h1') as HTMLElement | null)?.innerText || textExcerpt
    : '';
  const description = (rawDescription.trim() ? rawDescription : mainFallback)
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 320);

  const docEl = document.documentElement;
  const maxScrollY = Math.max(
    0,
    Math.round((docEl.scrollHeight || document.body.scrollHeight) - window.innerHeight),
  );

  const forms = Array.from(document.querySelectorAll('form'))
    .slice(0, 10)
    .map((formEl, idx) => {
      const fields = Array.from(
        formEl.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
          'input:not([type="hidden"]), textarea, select',
        ),
      )
        .slice(0, 20)
        .map(describeInput);
      const selector = formEl.id
        ? `#${CSS.escape(formEl.id)}`
        : formEl.name
          ? `form[name="${CSS.escape(formEl.name)}"]`
          : `form:nth-of-type(${idx + 1})`;
      return {
        selector,
        ...(formEl.id ? { id: formEl.id } : {}),
        ...(formEl.name ? { name: formEl.name } : {}),
        visible: isVisible(formEl),
        fields,
      };
    });

  const inputs = Array.from(
    document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
      'input:not([type="hidden"]), textarea, select',
    ),
  )
    .slice(0, 35)
    .map(describeInput);

  const menuContainers = Array.from(
    document.querySelectorAll('nav, [role="navigation"], [role="menu"], [role="menubar"], header'),
  );
  const menuSeen = new Set<string>();
  const menu: PageMap['menu'] = [];
  for (const container of menuContainers) {
    if (menu.length >= 30) break;
    const candidates = Array.from(
      container.querySelectorAll<HTMLElement>(
        'a, button, [role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"], [role="tab"]',
      ),
    );
    for (const el of candidates) {
      if (menu.length >= 30) break;
      const text = (
        el.innerText ||
        el.textContent ||
        el.getAttribute('aria-label') ||
        el.getAttribute('title') ||
        ''
      )
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 80);
      if (!text) continue;
      const key = text.toLowerCase();
      if (menuSeen.has(key)) continue;
      menuSeen.add(key);
      menu.push({
        text,
        selector: buildSelector(el),
        ...(el.getAttribute('role') ? { role: el.getAttribute('role') ?? undefined } : {}),
        visible: isVisible(el),
        rect: getRect(el),
      });
    }
  }

  const buttonSeen = new Set<string>();
  const buttons: PageMap['buttons'] = [];
  const buttonCandidates = Array.from(
    document.querySelectorAll<HTMLElement>(
      'button, [role="button"], [role="tab"], input[type="submit"], input[type="button"], summary, [aria-expanded]',
    ),
  );
  for (const el of buttonCandidates) {
    if (buttons.length >= 30) break;
    const text = (
      el.innerText ||
      el.textContent ||
      el.getAttribute('aria-label') ||
      el.getAttribute('title') ||
      (el as HTMLInputElement).value ||
      ''
    )
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 80);
    if (!text) continue;
    const key = text.toLowerCase();
    if (buttonSeen.has(key)) continue;
    buttonSeen.add(key);
    buttons.push({
      text,
      selector: buildSelector(el),
      ...(el.getAttribute('role') ? { role: el.getAttribute('role') ?? undefined } : {}),
      visible: isVisible(el),
      rect: getRect(el),
    });
  }

  const linkSeen = new Set<string>();
  const links: PageMap['links'] = [];
  const anchorCandidates = Array.from(document.querySelectorAll<HTMLAnchorElement>('a[href]')).filter(
    (a) => isVisible(a) && !a.closest('nav, header, [role="navigation"]'),
  );
  for (const anchor of anchorCandidates) {
    if (links.length >= 20) break;
    const text = (
      anchor.innerText ||
      anchor.textContent ||
      anchor.getAttribute('aria-label') ||
      ''
    )
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 100);
    if (!text) continue;
    const key = text.toLowerCase();
    if (linkSeen.has(key)) continue;
    linkSeen.add(key);
    const rawHref = anchor.getAttribute('href') ?? '';
    const safeHref = /^https?:\/\//i.test(anchor.href) && anchor.href.length <= 180 ? anchor.href : undefined;
    links.push({
      text,
      selector: anchor.id
        ? `#${CSS.escape(anchor.id)}`
        : `a[href="${CSS.escape(rawHref.slice(0, 120))}"]`,
      ...(safeHref ? { href: safeHref } : {}),
    });
  }

  const images: PageMap['images'] = [];
  const imgCandidates = Array.from(document.querySelectorAll<HTMLImageElement>('img'));
  for (let i = 0; i < imgCandidates.length && images.length < 20; i += 1) {
    const img = imgCandidates[i];
    const visible = isVisible(img);
    const rect = getRect(img);
    if (!visible && !img.alt) continue;
    if (rect.width > 0 && rect.width < 24 && rect.height < 24) continue;
    const rawSrc = img.currentSrc || img.getAttribute('src') || '';
    const safeSrc =
      /^https?:\/\//i.test(rawSrc) && !rawSrc.startsWith('data:') && rawSrc.length <= 180
        ? rawSrc
        : undefined;
    images.push({
      alt: (img.alt || img.getAttribute('aria-label') || '').trim().slice(0, 100),
      selector: img.id ? `#${CSS.escape(img.id)}` : `img:nth-of-type(${i + 1})`,
      visible,
      rect,
      ...(safeSrc ? { src: safeSrc } : {}),
    });
  }

  return {
    url: window.location.href,
    title: document.title,
    ...(description ? { description } : {}),
    ...(textExcerpt ? { textExcerpt } : {}),
    viewport: {
      scrollY: Math.round(window.scrollY),
      maxScrollY,
      viewportHeight: Math.round(window.innerHeight),
    },
    forms,
    inputs,
    menu,
    buttons,
    links,
    images,
    timestamp: Date.now(),
  };
}
