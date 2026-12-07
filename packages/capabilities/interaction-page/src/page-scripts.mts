export interface PageObserveEventsScriptArgs {
  messageType: string;
  scrollDebounceMs: number;
  scrollMinDeltaPx: number;
  clickDebounceMs: number;
  maxDomElements: number;
}

export interface PageClickAtScriptArgs {
  x: number;
  y: number;
  label?: string;
  assistedGuardMs: number;
  snapRadiusPx: number;
  postActionSnapshotDelayMs: number;
}

export interface PageFillAtScriptArgs {
  x: number;
  y: number;
  value: string;
  clearFirst: boolean;
  submit: boolean;
  assistedGuardMs: number;
  snapRadiusPx: number;
  postActionSnapshotDelayMs: number;
}

export interface PageScrollScriptArgs {
  direction: 'up' | 'down' | 'top' | 'bottom';
  amount: number;
  behavior: ScrollBehavior;
  settleMs: number;
  assistedGuardMs: number;
  x?: number;
  y?: number;
}

export interface PagePressKeyScriptArgs {
  key: string;
  repeat: number;
  assistedGuardMs: number;
  postActionSnapshotDelayMs: number;
}

export interface PageReadTextScriptArgs {
  maxChars: number;
}

export function pageObserveEventsScript(
  args: PageObserveEventsScriptArgs,
): Record<string, unknown> {
  const win = window as unknown as Record<string, unknown>;
  const alreadyInstalled = Boolean(win.__nhikoPageObserverInstalled);
  win.__nhikoMaxDomElements = args.maxDomElements;

  if (!alreadyInstalled) {
    win.__nhikoPageObserverInstalled = true;
    const messageType = args.messageType;
    const scrollDebounceMs = args.scrollDebounceMs;
    const scrollMinDeltaPx = args.scrollMinDeltaPx;
    const clickDebounceMs = args.clickDebounceMs;
    const interactiveQuery =
      'button,a[href],input,select,textarea,label,[role="button"],[role="link"],[role="checkbox"],[role="radio"],[role="combobox"],[role="listbox"],[role="option"],[role="menuitem"],[role="tab"],[role="switch"],[aria-haspopup],[aria-expanded]';
    const priorityContainerQuery =
      '[role="dialog"],[aria-modal="true"],dialog[open],[role="listbox"],[role="menu"]';
    let lastCommittedScrollY = Math.round(window.scrollY || 0);
    let scrollTimer: ReturnType<typeof setTimeout> | null = null;
    let clickTimer: ReturnType<typeof setTimeout> | null = null;
    let assistedSnapshotTimer: ReturnType<typeof setTimeout> | null = null;

    const isElementVisible = (el: HTMLElement, vw: number, vh: number): DOMRect | null => {
      const style = window.getComputedStyle(el);
      const isHidden =
        style.display === 'none' ||
        style.visibility === 'hidden' ||
        style.opacity === '0' ||
        el.getAttribute('aria-hidden') === 'true' ||
        (el as HTMLInputElement).disabled === true ||
        (el as HTMLInputElement).type === 'hidden';
      const rect = isHidden ? null : el.getBoundingClientRect();
      const inBounds = Boolean(
        rect &&
          rect.width >= 6 &&
          rect.height >= 6 &&
          rect.bottom > 0 &&
          rect.top < vh &&
          rect.right > 0 &&
          rect.left < vw,
      );
      return inBounds ? rect : null;
    };

    const resolveKind = (el: HTMLElement): string => {
      const tag = el.tagName.toLowerCase();
      const role = (el.getAttribute('role') || '').toLowerCase();
      const inputType = (el.getAttribute('type') || '').toLowerCase();
      let kind = 'other';
      if (role === 'checkbox' || inputType === 'checkbox') {
        kind = 'checkbox';
      } else if (role === 'radio' || inputType === 'radio') {
        kind = 'radio';
      } else if (tag === 'select' || role === 'combobox') {
        kind = 'select';
      } else if (tag === 'input' || tag === 'textarea' || role === 'textbox' || role === 'searchbox') {
        kind = 'input';
      } else if (tag === 'button' || role === 'button' || role === 'switch') {
        kind = 'button';
      } else if (tag === 'a' || role === 'link') {
        kind = 'link';
      } else if (role === 'tab') {
        kind = 'tab';
      } else if (role === 'option' || role === 'menuitem') {
        kind = 'option';
      }
      return kind;
    };

    const resolveSelectLabelAndValue = (
      selectEl: HTMLSelectElement,
    ): { label: string; value?: string } => {
      const selectedOption =
        selectEl.selectedIndex >= 0 ? selectEl.options[selectEl.selectedIndex] : undefined;
      const selectedText = (selectedOption?.textContent || '').trim().slice(0, 40);
      const aria = (selectEl.getAttribute('aria-label') || '').trim();
      const titleAttr = (selectEl.getAttribute('title') || '').trim();
      const nameAttr = (selectEl.getAttribute('name') || '').trim();
      const rawLabel = aria || titleAttr || selectedText || nameAttr;
      return {
        label: rawLabel.replace(/\s+/g, ' ').trim().slice(0, 60),
        ...(selectedText ? { value: selectedText } : {}),
      };
    };

    const resolveControlLabel = (el: HTMLElement, tag: string): string => {
      let raw = '';
      if (tag === 'select') {
        raw = resolveSelectLabelAndValue(el as HTMLSelectElement).label;
      } else {
        const aria = (el.getAttribute('aria-label') || '').trim();
        const placeholder = (el.getAttribute('placeholder') || '').trim();
        const titleAttr = (el.getAttribute('title') || '').trim();
        const inner = (el.innerText || el.textContent || '').trim();
        const nameAttr = (el.getAttribute('name') || '').trim();
        raw = aria || inner || placeholder || titleAttr || nameAttr;
      }
      return raw.replace(/\s+/g, ' ').trim().slice(0, 60);
    };

    const resolveControlValue = (el: HTMLElement, tag: string): string | undefined => {
      const inputType = (el.getAttribute('type') || '').toLowerCase();
      const autoComplete = (el.getAttribute('autocomplete') || '').toLowerCase();
      const isSensitive =
        inputType === 'password' ||
        inputType === 'hidden' ||
        autoComplete.includes('password') ||
        autoComplete.startsWith('cc-');
      let value: string | undefined;
      if (!isSensitive && tag === 'select') {
        value = resolveSelectLabelAndValue(el as HTMLSelectElement).value;
      } else if (!isSensitive && (tag === 'input' || tag === 'textarea')) {
        const raw = ((el as HTMLInputElement).value || '').trim().slice(0, 40);
        if (raw && inputType !== 'checkbox' && inputType !== 'radio') {
          value = raw;
        }
      }
      return value;
    };

    const resolveControlChecked = (el: HTMLElement, kind: string): boolean | undefined => {
      let checked: boolean | undefined;
      const ariaChecked = el.getAttribute('aria-checked');
      const ariaPressed = el.getAttribute('aria-pressed');
      if (kind === 'checkbox' || kind === 'radio') {
        checked =
          ariaChecked === 'true' ||
          ariaChecked === 'false'
            ? ariaChecked === 'true'
            : Boolean((el as HTMLInputElement).checked);
      } else if (ariaChecked === 'true' || ariaChecked === 'false') {
        checked = ariaChecked === 'true';
      } else if (ariaPressed === 'true' || ariaPressed === 'false') {
        checked = ariaPressed === 'true';
      }
      return checked;
    };

    const isOverlappingPoint = (
      existing: Array<{ px: number; py: number }>,
      px: number,
      py: number,
    ): boolean => {
      let overlapped = false;
      for (const item of existing) {
        const dx = Math.abs(item.px - px);
        const dy = Math.abs(item.py - py);
        if (dx <= 10 && dy <= 10) {
          overlapped = true;
          break;
        }
      }
      return overlapped;
    };

    const buildDomElementEntry = (
      el: HTMLElement,
      vw: number,
      vh: number,
    ): {
      priority: number;
      entry: {
        label: string;
        kind: string;
        x: number;
        y: number;
        px: number;
        py: number;
        checked?: boolean;
        value?: string;
        source: 'dom';
      };
    } | null => {
      const rect = vw > 0 && vh > 0 ? isElementVisible(el, vw, vh) : null;
      let built: {
        priority: number;
        entry: {
          label: string;
          kind: string;
          x: number;
          y: number;
          px: number;
          py: number;
          checked?: boolean;
          value?: string;
          source: 'dom';
        };
      } | null = null;
      if (rect) {
        const tag = el.tagName.toLowerCase();
        const kind = resolveKind(el);
        const label = resolveControlLabel(el, tag);
        if (label) {
          const cx = Math.max(0, Math.min(vw - 1, Math.round(rect.left + rect.width / 2)));
          const cy = Math.max(0, Math.min(vh - 1, Math.round(rect.top + rect.height / 2)));
          const x = Math.max(0, Math.min(1000, Math.round((cx / vw) * 1000)));
          const y = Math.max(0, Math.min(1000, Math.round((cy / vh) * 1000)));
          const checked = resolveControlChecked(el, kind);
          const value = resolveControlValue(el, tag);
          const inOverlay = Boolean(el.closest(priorityContainerQuery));
          const isControl =
            kind !== 'link' ||
            el.hasAttribute('aria-haspopup') ||
            el.hasAttribute('aria-expanded');
          const priority = inOverlay ? 0 : isControl ? 1 : 2;
          built = {
            priority,
            entry: {
              label,
              kind,
              x,
              y,
              px: cx,
              py: cy,
              ...(checked !== undefined ? { checked } : {}),
              ...(value !== undefined ? { value } : {}),
              source: 'dom',
            },
          };
        }
      }
      return built;
    };

    const collectInteractiveElements = (
      maxElements: number,
    ): Array<Record<string, unknown>> => {
      const vw = Math.round(window.innerWidth || 0);
      const vh = Math.round(window.innerHeight || 0);
      const nodes = Array.from(document.querySelectorAll(interactiveQuery));
      const candidates: Array<{
        priority: number;
        entry: {
          label: string;
          kind: string;
          x: number;
          y: number;
          px: number;
          py: number;
          checked?: boolean;
          value?: string;
          source: 'dom';
        };
      }> = [];
      for (const node of nodes) {
        const built = buildDomElementEntry(node as HTMLElement, vw, vh);
        if (built) {
          candidates.push(built);
        }
      }
      candidates.sort((a, b) => {
        const prioDiff = a.priority - b.priority;
        const yDiff = a.entry.y - b.entry.y;
        const xDiff = a.entry.x - b.entry.x;
        return prioDiff !== 0 ? prioDiff : yDiff !== 0 ? yDiff : xDiff;
      });
      const collected: Array<{
        label: string;
        kind: string;
        x: number;
        y: number;
        px: number;
        py: number;
        checked?: boolean;
        value?: string;
        source: 'dom';
      }> = [];
      for (const item of candidates) {
        if (collected.length >= maxElements) {
          break;
        }
        if (!isOverlappingPoint(collected, item.entry.px, item.entry.py)) {
          collected.push(item.entry);
        }
      }
      return collected;
    };

    const emitPageEvent = (
      kind: 'load' | 'scroll' | 'click' | 'error',
      extra?: { direction?: 'up' | 'down'; message?: string; sourceOverride?: 'user' | 'assisted' },
    ): void => {
      const runtime = (
        globalThis as unknown as {
          chrome?: { runtime?: { sendMessage?: (message: unknown) => Promise<unknown> } };
        }
      ).chrome?.runtime;
      const guardedUntil =
        typeof win.__nhikoAssistedActionUntil === 'number' ? win.__nhikoAssistedActionUntil : 0;
      const resolvedSource =
        extra?.sourceOverride ?? (Date.now() < guardedUntil ? 'assisted' : 'user');
      const maxScrollX = Math.max(
        0,
        Math.round((document.documentElement?.scrollWidth || 0) - window.innerWidth),
      );
      const maxScrollY = Math.max(
        0,
        Math.round((document.documentElement?.scrollHeight || 0) - window.innerHeight),
      );
      const maxElements =
        typeof win.__nhikoMaxDomElements === 'number' ? win.__nhikoMaxDomElements : 50;
      const elements = collectInteractiveElements(maxElements);
      const payload = {
        kind,
        url: window.location.href,
        title: document.title || '',
        viewport: {
          width: Math.round(window.innerWidth || 0),
          height: Math.round(window.innerHeight || 0),
        },
        scrollX: Math.round(window.scrollX || 0),
        scrollY: Math.round(window.scrollY || 0),
        maxScrollX,
        maxScrollY,
        elements,
        ...(extra?.direction ? { direction: extra.direction } : {}),
        ...(extra?.message ? { message: extra.message } : {}),
        source: resolvedSource,
        timestamp: Date.now(),
      };
      void runtime?.sendMessage?.({ type: messageType, payload })?.catch(() => undefined);
    };

    win.__nhikoScheduleSnapshot = (
      kind: 'scroll' | 'click',
      sourceOverride: 'assisted' | 'user',
      delayMs: number,
    ): void => {
      if (clickTimer !== null) {
        clearTimeout(clickTimer);
        clickTimer = null;
      }
      if (assistedSnapshotTimer !== null) {
        clearTimeout(assistedSnapshotTimer);
        assistedSnapshotTimer = null;
      }
      if (delayMs <= 0) {
        emitPageEvent(kind, { sourceOverride });
      } else {
        assistedSnapshotTimer = setTimeout(() => {
          assistedSnapshotTimer = null;
          emitPageEvent(kind, { sourceOverride });
        }, delayMs);
      }
    };

    const handleScrollTick = (): void => {
      scrollTimer = null;
      const currentY = Math.round(window.scrollY || 0);
      const deltaY = currentY - lastCommittedScrollY;
      if (Math.abs(deltaY) >= scrollMinDeltaPx) {
        lastCommittedScrollY = currentY;
        const direction = deltaY >= 0 ? 'down' : 'up';
        emitPageEvent('scroll', { direction });
      }
    };

    window.addEventListener(
      'scroll',
      () => {
        if (scrollTimer !== null) {
          clearTimeout(scrollTimer);
        }
        scrollTimer = setTimeout(handleScrollTick, scrollDebounceMs);
      },
      { passive: true },
    );

    document.addEventListener(
      'click',
      () => {
        if (clickTimer !== null) {
          clearTimeout(clickTimer);
        }
        clickTimer = setTimeout(() => {
          clickTimer = null;
          emitPageEvent('click');
        }, clickDebounceMs);
      },
      { capture: true, passive: true },
    );

    window.addEventListener('load', () => {
      emitPageEvent('load');
    });

    window.addEventListener('pageshow', (event: PageTransitionEvent) => {
      if (event.persisted) {
        emitPageEvent('load');
      }
    });

    window.addEventListener('error', (event: ErrorEvent) => {
      const message = typeof event.message === 'string' ? event.message.slice(0, 180) : 'Page error';
      emitPageEvent('error', { message });
    });

    emitPageEvent('load');
  }

  return {
    observing: true,
    alreadyInstalled,
    url: window.location.href,
    title: document.title || '',
    viewport: {
      width: Math.round(window.innerWidth || 0),
      height: Math.round(window.innerHeight || 0),
    },
    scrollX: Math.round(window.scrollX || 0),
    scrollY: Math.round(window.scrollY || 0),
    maxScrollX: Math.max(
      0,
      Math.round((document.documentElement?.scrollWidth || 0) - window.innerWidth),
    ),
    maxScrollY: Math.max(
      0,
      Math.round((document.documentElement?.scrollHeight || 0) - window.innerHeight),
    ),
    timestamp: Date.now(),
  };
}

export function pageClickAtScript(args: PageClickAtScriptArgs): Record<string, unknown> {
  const win = window as unknown as Record<string, unknown>;
  const clampedX = Math.max(0, Math.min(1000, args.x));
  const clampedY = Math.max(0, Math.min(1000, args.y));
  const px = Math.round((clampedX / 1000) * window.innerWidth);
  const py = Math.round((clampedY / 1000) * window.innerHeight);

  const deepElementFromPoint = (x: number, y: number): Element | null => {
    let hit: Element | null = document.elementFromPoint(x, y);
    for (let depth = 0; depth < 8 && hit?.shadowRoot; depth += 1) {
      const inner = hit.shadowRoot.elementFromPoint(x, y);
      if (inner && inner !== hit) {
        hit = inner;
      }
    }
    return hit;
  };

  const readElementLabel = (el: HTMLElement): string => {
    const raw =
      el.innerText ||
      el.textContent ||
      el.getAttribute('aria-label') ||
      el.getAttribute('title') ||
      '';
    return raw.replace(/\s+/g, ' ').trim();
  };

  const labelsMatch = (textValue: string, expectedLabel?: string): boolean => {
    const cleanExpected = (expectedLabel || '').toLowerCase().trim();
    const cleanActual = textValue.toLowerCase().trim();
    const matches = Boolean(
      cleanExpected &&
        cleanActual &&
        (cleanActual.includes(cleanExpected) || cleanExpected.includes(cleanActual)),
    );
    return matches;
  };

  const findNearbyInteractive = (
    selector: string,
    targetPx: number,
    targetPy: number,
    radiusPx: number,
    expectedLabel?: string,
  ): HTMLElement | null => {
    const candidates = Array.from(document.querySelectorAll(selector));
    let bestLabeled: { el: HTMLElement; dist: number } | null = null;
    let bestNearest: { el: HTMLElement; dist: number } | null = null;
    for (const node of candidates) {
      const el = node as HTMLElement;
      const style = window.getComputedStyle(el);
      const visible =
        style.display !== 'none' &&
        style.visibility !== 'hidden' &&
        style.opacity !== '0' &&
        !(el as HTMLInputElement).disabled;
      const rect = visible ? el.getBoundingClientRect() : null;
      if (rect && rect.width >= 4 && rect.height >= 4) {
        const nearX = Math.max(rect.left, Math.min(targetPx, rect.right));
        const nearY = Math.max(rect.top, Math.min(targetPy, rect.bottom));
        const dist = Math.hypot(nearX - targetPx, nearY - targetPy);
        if (dist <= radiusPx) {
          if (!bestNearest || dist < bestNearest.dist) {
            bestNearest = { el, dist };
          }
          const candidateLabel = readElementLabel(el);
          const isMatch = labelsMatch(candidateLabel, expectedLabel);
          if (isMatch && (!bestLabeled || dist < bestLabeled.dist)) {
            bestLabeled = { el, dist };
          }
        }
      }
    }
    return bestLabeled?.el ?? bestNearest?.el ?? null;
  };

  const dispatchPointerAndClick = (targetEl: HTMLElement): void => {
    const rect = targetEl.getBoundingClientRect();
    const cx = Math.max(0, Math.min(window.innerWidth - 1, Math.round(rect.left + rect.width / 2)));
    const cy = Math.max(0, Math.min(window.innerHeight - 1, Math.round(rect.top + rect.height / 2)));
    const mouseInit: MouseEventInit = {
      bubbles: true,
      cancelable: true,
      view: window,
      clientX: cx,
      clientY: cy,
      button: 0,
      buttons: 1,
    };
    if (typeof PointerEvent === 'function') {
      targetEl.dispatchEvent(new PointerEvent('pointerdown', { ...mouseInit, pointerId: 1, isPrimary: true }));
    }
    targetEl.dispatchEvent(new MouseEvent('mousedown', mouseInit));
    if (typeof PointerEvent === 'function') {
      targetEl.dispatchEvent(new PointerEvent('pointerup', { ...mouseInit, pointerId: 1, isPrimary: true, buttons: 0 }));
    }
    targetEl.dispatchEvent(new MouseEvent('mouseup', { ...mouseInit, buttons: 0 }));
    targetEl.focus?.({ preventScroll: true });
    targetEl.click();
  };

  const interactiveSelector =
    'a,button,input,select,textarea,label,[role="button"],[role="link"],[role="tab"],[role="option"],[role="menuitem"],[role="checkbox"],[role="radio"],[role="combobox"],[role="switch"]';
  const hit = deepElementFromPoint(px, py);
  const direct = (hit?.closest(interactiveSelector) ?? null) as HTMLElement | null;
  const directLabel = direct ? readElementLabel(direct) : '';
  const directMatchesLabel = direct ? labelsMatch(directLabel, args.label) : false;
  const shouldSnap = !direct || (Boolean(args.label) && !directMatchesLabel);
  const snapped = shouldSnap
    ? findNearbyInteractive(interactiveSelector, px, py, args.snapRadiusPx, args.label)
    : null;
  const resolved = (snapped ?? direct ?? (hit as HTMLElement | null)) as HTMLElement | null;

  let clicked = false;
  let tag = '';
  let text = '';

  if (resolved) {
    win.__nhikoAssistedActionUntil = Date.now() + args.assistedGuardMs;
    tag = resolved.tagName.toLowerCase();
    text = readElementLabel(resolved).slice(0, 120);
    dispatchPointerAndClick(resolved);
    clicked = true;
    const schedule = win.__nhikoScheduleSnapshot as
      | ((kind: 'scroll' | 'click', source: 'assisted' | 'user', delayMs: number) => void)
      | undefined;
    schedule?.('click', 'assisted', args.postActionSnapshotDelayMs);
  }

  return {
    clicked,
    tag,
    text,
    ...(args.label ? { label: args.label } : {}),
    x: clampedX,
    y: clampedY,
    px,
    py,
    url: window.location.href,
    title: document.title || '',
    timestamp: Date.now(),
  };
}

export function pageFillAtScript(args: PageFillAtScriptArgs): Record<string, unknown> {
  const win = window as unknown as Record<string, unknown>;
  const clampedX = Math.max(0, Math.min(1000, args.x));
  const clampedY = Math.max(0, Math.min(1000, args.y));
  const px = Math.round((clampedX / 1000) * window.innerWidth);
  const py = Math.round((clampedY / 1000) * window.innerHeight);

  const deepElementFromPoint = (x: number, y: number): Element | null => {
    let hit: Element | null = document.elementFromPoint(x, y);
    for (let depth = 0; depth < 8 && hit?.shadowRoot; depth += 1) {
      const inner = hit.shadowRoot.elementFromPoint(x, y);
      if (inner && inner !== hit) {
        hit = inner;
      }
    }
    return hit;
  };

  const findNearbyField = (selector: string, targetPx: number, targetPy: number, radiusPx: number): HTMLElement | null => {
    const candidates = Array.from(document.querySelectorAll(selector));
    let best: { el: HTMLElement; dist: number } | null = null;
    for (const node of candidates) {
      const el = node as HTMLElement;
      const rect = el.getBoundingClientRect();
      if (rect.width >= 6 && rect.height >= 6) {
        const nearX = Math.max(rect.left, Math.min(targetPx, rect.right));
        const nearY = Math.max(rect.top, Math.min(targetPy, rect.bottom));
        const dist = Math.hypot(nearX - targetPx, nearY - targetPy);
        if (dist <= radiusPx && (!best || dist < best.dist)) {
          best = { el, dist };
        }
      }
    }
    return best?.el ?? null;
  };

  const applySelectOption = (
    selectEl: HTMLSelectElement,
    rawTarget: string,
  ): { ok: boolean; selectedText?: string } => {
    const needle = rawTarget.trim().toLowerCase();
    const options = Array.from(selectEl.options);
    const exactMatch = options.find(
      (opt) =>
        opt.value.trim().toLowerCase() === needle || opt.text.trim().toLowerCase() === needle,
    );
    const partialMatch =
      !exactMatch && needle
        ? options.find((opt) => opt.text.trim().toLowerCase().includes(needle))
        : undefined;
    const matched = exactMatch ?? partialMatch;
    let outcome: { ok: boolean; selectedText?: string } = { ok: false };
    if (matched) {
      selectEl.value = matched.value;
      matched.selected = true;
      selectEl.dispatchEvent(new Event('input', { bubbles: true }));
      selectEl.dispatchEvent(new Event('change', { bubbles: true }));
      outcome = { ok: true, selectedText: matched.text.trim().slice(0, 60) };
    }
    return outcome;
  };

  const applyTextValue = (targetEl: HTMLElement, tag: string, rawValue: string, clearFirst: boolean): void => {
    const nextValue = clearFirst
      ? rawValue
      : `${(targetEl as HTMLInputElement).value ?? targetEl.textContent ?? ''}${rawValue}`;
    const isTextControl = tag === 'input' || tag === 'textarea';
    const proto = tag === 'textarea' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const descriptor = isTextControl ? Object.getOwnPropertyDescriptor(proto, 'value') : undefined;
    if (descriptor?.set) {
      descriptor.set.call(targetEl, nextValue);
    } else if (isTextControl) {
      (targetEl as HTMLInputElement).value = nextValue;
    } else {
      targetEl.textContent = nextValue;
    }
    targetEl.dispatchEvent(new Event('input', { bubbles: true }));
    targetEl.dispatchEvent(new Event('change', { bubbles: true }));
  };

  const fieldSelector =
    'input,textarea,select,[contenteditable="true"],[contenteditable=""],[role="textbox"],[role="combobox"],[role="searchbox"]';
  const hit = deepElementFromPoint(px, py);
  const labelHit = hit?.closest('label') as HTMLLabelElement | null;
  const labelControl = (labelHit?.control ?? null) as HTMLElement | null;
  const directField = (hit?.closest(fieldSelector) ?? labelControl) as HTMLElement | null;
  const snappedField = !directField
    ? findNearbyField(fieldSelector, px, py, args.snapRadiusPx)
    : null;
  const resolved = (directField ?? snappedField ?? (hit as HTMLElement | null)) as HTMLElement | null;

  const inputType = (resolved?.getAttribute('type') || '').toLowerCase();
  const autoComplete = (resolved?.getAttribute('autocomplete') || '').toLowerCase();
  const isSensitive =
    inputType === 'password' ||
    autoComplete.startsWith('cc-') ||
    autoComplete === 'current-password' ||
    autoComplete === 'new-password';

  let filled = false;
  let blocked = false;
  let reason = '';
  let submitted = false;
  let tag = '';
  let selectedText = '';

  if (isSensitive) {
    blocked = true;
    reason = 'Blocked sensitive password or payment field.';
  } else if (resolved) {
    win.__nhikoAssistedActionUntil = Date.now() + args.assistedGuardMs;
    tag = resolved.tagName.toLowerCase();
    resolved.focus?.({ preventScroll: true });
    if (tag === 'select') {
      const selectOutcome = applySelectOption(resolved as HTMLSelectElement, args.value);
      filled = selectOutcome.ok;
      selectedText = selectOutcome.selectedText ?? '';
      if (!selectOutcome.ok) {
        reason = 'Matching option not found in select element.';
      }
    } else {
      applyTextValue(resolved, tag, args.value, args.clearFirst);
      filled = true;
    }
    if (filled && args.submit) {
      const form = resolved.closest('form');
      if (form) {
        form.requestSubmit();
      } else {
        resolved.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      }
      submitted = true;
    }
    if (filled) {
      const schedule = win.__nhikoScheduleSnapshot as
        | ((kind: 'scroll' | 'click', source: 'assisted' | 'user', delayMs: number) => void)
        | undefined;
      schedule?.('click', 'assisted', args.postActionSnapshotDelayMs);
    }
  }

  return {
    filled,
    ...(blocked || reason ? { ...(blocked ? { blocked } : {}), reason } : {}),
    ...(selectedText ? { selectedText } : {}),
    submitted,
    tag,
    x: clampedX,
    y: clampedY,
    px,
    py,
    url: window.location.href,
    title: document.title || '',
    timestamp: Date.now(),
  };
}

export async function pageScrollScript(args: PageScrollScriptArgs): Promise<Record<string, unknown>> {
  const win = window as unknown as Record<string, unknown>;
  win.__nhikoAssistedActionUntil = Date.now() + args.assistedGuardMs;

  const isScrollableContainer = (el: Element | null): el is HTMLElement => {
    const isRoot = !el || el === document.body || el === document.documentElement;
    const style = !isRoot ? window.getComputedStyle(el) : null;
    const overflowY = style?.overflowY ?? '';
    const isScrollOverflow =
      overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay';
    const isVisible = Boolean(
      style && style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0',
    );
    const hasScrollRoom = Boolean(
      el &&
        el.scrollHeight > el.clientHeight + 20 &&
        el.clientHeight >= 80 &&
        el.clientWidth >= 100,
    );
    return Boolean(!isRoot && isScrollOverflow && isVisible && hasScrollRoom);
  };

  const findScrollableAncestorFromPoint = (normX: number, normY: number): HTMLElement | null => {
    const px = Math.round((Math.max(0, Math.min(1000, normX)) / 1000) * window.innerWidth);
    const py = Math.round((Math.max(0, Math.min(1000, normY)) / 1000) * window.innerHeight);
    let current: Element | null = document.elementFromPoint(px, py);
    let found: HTMLElement | null = null;
    while (current) {
      if (isScrollableContainer(current)) {
        found = current;
        break;
      }
      current = current.parentElement;
    }
    return found;
  };

  const findTopmostScrollableOverlay = (): HTMLElement | null => {
    const overlays = Array.from(
      document.querySelectorAll('[role="dialog"],[aria-modal="true"],dialog[open],[role="listbox"],[role="menu"]'),
    );
    let best: HTMLElement | null = null;
    let bestZ = -Infinity;
    for (const overlay of overlays) {
      const candidates = [overlay, ...Array.from(overlay.querySelectorAll('*'))];
      for (const node of candidates) {
        if (isScrollableContainer(node)) {
          const z = Number.parseInt(window.getComputedStyle(overlay).zIndex || '0', 10) || 0;
          if (z >= bestZ) {
            bestZ = z;
            best = node;
          }
        }
      }
    }
    return best;
  };

  const targetContainer =
    typeof args.x === 'number' && typeof args.y === 'number'
      ? findScrollableAncestorFromPoint(args.x, args.y)
      : findTopmostScrollableOverlay();

  const maxScrollY = targetContainer
    ? Math.max(0, Math.round(targetContainer.scrollHeight - targetContainer.clientHeight))
    : Math.max(0, Math.round((document.documentElement?.scrollHeight || 0) - window.innerHeight));
  const currentY = Math.round(targetContainer ? targetContainer.scrollTop : window.scrollY || 0);

  let targetY = currentY + args.amount;
  switch (args.direction) {
    case 'top':
      targetY = 0;
      break;
    case 'bottom':
      targetY = maxScrollY;
      break;
    case 'up':
      targetY = Math.max(0, currentY - args.amount);
      break;
    default:
      targetY = Math.min(maxScrollY, currentY + args.amount);
      break;
  }

  if (targetContainer) {
    targetContainer.scrollTo({ top: targetY, behavior: args.behavior });
  } else {
    window.scrollTo({ top: targetY, behavior: args.behavior });
  }
  await new Promise<void>((resolve) => {
    setTimeout(resolve, args.settleMs);
  });

  const maxScrollX = targetContainer
    ? Math.max(0, Math.round(targetContainer.scrollWidth - targetContainer.clientWidth))
    : Math.max(0, Math.round((document.documentElement?.scrollWidth || 0) - window.innerWidth));
  const scrollX = Math.round(targetContainer ? targetContainer.scrollLeft : window.scrollX || 0);
  const scrollY = Math.round(targetContainer ? targetContainer.scrollTop : window.scrollY || 0);
  const schedule = win.__nhikoScheduleSnapshot as
    | ((kind: 'scroll' | 'click', source: 'assisted' | 'user', delayMs: number) => void)
    | undefined;
  schedule?.('scroll', 'assisted', 0);

  return {
    scrolled: true,
    scrolledContainer: Boolean(targetContainer),
    direction: args.direction,
    viewport: {
      width: Math.round(window.innerWidth || 0),
      height: Math.round(window.innerHeight || 0),
    },
    scrollX,
    scrollY,
    maxScrollX,
    maxScrollY,
    url: window.location.href,
    title: document.title || '',
    timestamp: Date.now(),
  };
}

export function pagePressKeyScript(args: PagePressKeyScriptArgs): Record<string, unknown> {
  const win = window as unknown as Record<string, unknown>;
  win.__nhikoAssistedActionUntil = Date.now() + args.assistedGuardMs;
  const target = (document.activeElement as HTMLElement | null) ?? document.body;
  for (let i = 0; i < args.repeat; i += 1) {
    const down = new KeyboardEvent('keydown', { key: args.key, bubbles: true, cancelable: true });
    const up = new KeyboardEvent('keyup', { key: args.key, bubbles: true, cancelable: true });
    target.dispatchEvent(down);
    target.dispatchEvent(up);
  }
  const schedule = win.__nhikoScheduleSnapshot as
    | ((kind: 'scroll' | 'click', source: 'assisted' | 'user', delayMs: number) => void)
    | undefined;
  schedule?.('click', 'assisted', args.postActionSnapshotDelayMs);

  return {
    pressed: true,
    key: args.key,
    repeat: args.repeat,
    url: window.location.href,
    title: document.title || '',
    timestamp: Date.now(),
  };
}

export function pageReadTextScript(args: PageReadTextScriptArgs): Record<string, unknown> {
  const maxChars = Math.max(500, args.maxChars || 8000);
  const rootCandidate = document.querySelector('main, [role="main"], article') as HTMLElement | null;
  const candidateText = rootCandidate ? (rootCandidate.innerText || '').trim() : '';
  const bodyEl = document.body as HTMLElement | null;
  const rawText = candidateText.length >= 200 ? candidateText : (bodyEl?.innerText || '').trim();
  const normalized = rawText.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  const truncated = normalized.length > maxChars;
  const text = truncated ? normalized.slice(0, maxChars) : normalized;
  return {
    read: text.length > 0,
    text,
    charCount: text.length,
    truncated,
    url: window.location.href,
    title: document.title || '',
    timestamp: Date.now(),
  };
}