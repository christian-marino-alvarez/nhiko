export interface PageClickAtScriptArgs {
  x: number;
  y: number;
  label?: string;
  snapRadiusPx: number;
  actionHash?: string;
  assistedTtlMs?: number;
}

export interface PageDragDropScriptArgs {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  label?: string;
  steps: number;
  snapRadiusPx: number;
  actionHash?: string;
  assistedTtlMs?: number;
}

export interface PageFillAtScriptArgs {
  x: number;
  y: number;
  value: string;
  clearFirst: boolean;
  submit: boolean;
  snapRadiusPx: number;
  actionHash?: string;
  assistedTtlMs?: number;
}

export interface PageScrollScriptArgs {
  direction: 'up' | 'down' | 'top' | 'bottom' | 'to';
  targetY?: number;
  eid?: string;
  recenterThresholdPx?: number;
  amount?: number;
  defaultAmount?: number;
  viewportRatio?: number;
  behavior: ScrollBehavior;
  settleMs: number;
  x?: number;
  y?: number;
  actionHash?: string;
  assistedTtlMs?: number;
}

export interface PagePressKeyScriptArgs {
  key: string;
  repeat: number;
  actionHash?: string;
  assistedTtlMs?: number;
}

export function pageClickAtScript(args: PageClickAtScriptArgs): Record<string, unknown> {
  if (args.actionHash) {
    (window as unknown as Record<string, unknown>).__nhikoActiveAction = {
      actionHash: args.actionHash,
      expiresAt: Date.now() + (args.assistedTtlMs ?? 1500),
    };
  }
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
    tag = resolved.tagName.toLowerCase();
    text = readElementLabel(resolved).slice(0, 120);
    dispatchPointerAndClick(resolved);
    clicked = true;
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

export function pageDragDropScript(args: PageDragDropScriptArgs): Record<string, unknown> {
  if (args.actionHash) {
    (window as unknown as Record<string, unknown>).__nhikoActiveAction = {
      actionHash: args.actionHash,
      expiresAt: Date.now() + (args.assistedTtlMs ?? 1500),
    };
  }
  const clampedFromX = Math.max(0, Math.min(1000, args.fromX));
  const clampedFromY = Math.max(0, Math.min(1000, args.fromY));
  const clampedToX = Math.max(0, Math.min(1000, args.toX));
  const clampedToY = Math.max(0, Math.min(1000, args.toY));
  const startPx = Math.round((clampedFromX / 1000) * window.innerWidth);
  const startPy = Math.round((clampedFromY / 1000) * window.innerHeight);
  const endPx = Math.round((clampedToX / 1000) * window.innerWidth);
  const endPy = Math.round((clampedToY / 1000) * window.innerHeight);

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

  const draggableSelector =
    '[draggable="true"],[role="slider"],[role="option"],[role="listitem"],a,button,input,div,span';
  const startHit = deepElementFromPoint(startPx, startPy);
  const endHit = deepElementFromPoint(endPx, endPy);
  const sourceEl = (startHit?.closest('[draggable="true"],[role="slider"]') ??
    startHit?.closest(draggableSelector) ??
    startHit) as HTMLElement | null;
  const targetEl = (endHit ?? document.body) as HTMLElement | null;

  const dispatchDragSequence = (
    sourceEl: HTMLElement,
    targetEl: HTMLElement,
    totalSteps: number,
  ): void => {
    const dataTransfer = typeof DataTransfer === 'function' ? new DataTransfer() : undefined;
    const startInit: MouseEventInit = {
      bubbles: true,
      cancelable: true,
      view: window,
      clientX: startPx,
      clientY: startPy,
      button: 0,
      buttons: 1,
    };
    if (typeof PointerEvent === 'function') {
      sourceEl.dispatchEvent(new PointerEvent('pointerdown', { ...startInit, pointerId: 1, isPrimary: true }));
    }
    sourceEl.dispatchEvent(new MouseEvent('mousedown', startInit));
    if (typeof DragEvent === 'function') {
      sourceEl.dispatchEvent(new DragEvent('dragstart', { ...startInit, dataTransfer }));
    }
    for (let step = 1; step <= totalSteps; step += 1) {
      const ratio = step / totalSteps;
      const moveX = Math.round(startPx + (endPx - startPx) * ratio);
      const moveY = Math.round(startPy + (endPy - startPy) * ratio);
      const moveInit: MouseEventInit = {
        bubbles: true,
        cancelable: true,
        view: window,
        clientX: moveX,
        clientY: moveY,
        button: 0,
        buttons: 1,
      };
      if (typeof PointerEvent === 'function') {
        targetEl.dispatchEvent(new PointerEvent('pointermove', { ...moveInit, pointerId: 1, isPrimary: true }));
      }
      targetEl.dispatchEvent(new MouseEvent('mousemove', moveInit));
      if (typeof DragEvent === 'function') {
        sourceEl.dispatchEvent(new DragEvent('drag', { ...moveInit, dataTransfer }));
      }
    }
    const endInit: MouseEventInit = {
      bubbles: true,
      cancelable: true,
      view: window,
      clientX: endPx,
      clientY: endPy,
      button: 0,
      buttons: 0,
    };
    if (typeof DragEvent === 'function') {
      targetEl.dispatchEvent(new DragEvent('dragenter', { ...endInit, dataTransfer }));
      targetEl.dispatchEvent(new DragEvent('dragover', { ...endInit, dataTransfer }));
      targetEl.dispatchEvent(new DragEvent('drop', { ...endInit, dataTransfer }));
      sourceEl.dispatchEvent(new DragEvent('dragend', { ...endInit, dataTransfer }));
    }
    if (typeof PointerEvent === 'function') {
      targetEl.dispatchEvent(new PointerEvent('pointerup', { ...endInit, pointerId: 1, isPrimary: true }));
    }
    targetEl.dispatchEvent(new MouseEvent('mouseup', endInit));
  };

  let dragged = false;
  let fromTag = '';
  let toTag = '';

  if (sourceEl && targetEl) {
    fromTag = sourceEl.tagName.toLowerCase();
    toTag = targetEl.tagName.toLowerCase();
    const totalSteps = Math.max(2, Math.min(20, Math.round(args.steps || 6)));
    dispatchDragSequence(sourceEl, targetEl, totalSteps);
    dragged = true;
  }

  return {
    dragged,
    fromTag,
    toTag,
    ...(args.label ? { label: args.label } : {}),
    fromX: clampedFromX,
    fromY: clampedFromY,
    toX: clampedToX,
    toY: clampedToY,
    url: window.location.href,
    title: document.title || '',
    timestamp: Date.now(),
  };
}

export function pageFillAtScript(args: PageFillAtScriptArgs): Record<string, unknown> {
  if (args.actionHash) {
    (window as unknown as Record<string, unknown>).__nhikoActiveAction = {
      actionHash: args.actionHash,
      expiresAt: Date.now() + (args.assistedTtlMs ?? 1500),
    };
  }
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

  const submitFieldForm = (targetEl: HTMLElement): void => {
    const form = targetEl.closest('form');
    if (form) {
      form.requestSubmit();
    } else {
      targetEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    }
  };

  const fillFieldTarget = (
    targetEl: HTMLElement,
    resolvedTag: string,
  ): { ok: boolean; selectedText: string; reason: string; submitted: boolean } => {
    let ok = false;
    let selectedLabel = '';
    let errorReason = '';
    let didSubmit = false;

    targetEl.focus?.({ preventScroll: true });
    if (resolvedTag === 'select') {
      const selectOutcome = applySelectOption(targetEl as HTMLSelectElement, args.value);
      ok = selectOutcome.ok;
      selectedLabel = selectOutcome.selectedText ?? '';
      errorReason = selectOutcome.ok ? '' : 'Matching option not found in select element.';
    } else {
      applyTextValue(targetEl, resolvedTag, args.value, args.clearFirst);
      ok = true;
    }
    if (ok && args.submit) {
      submitFieldForm(targetEl);
      didSubmit = true;
    }
    return { ok, selectedText: selectedLabel, reason: errorReason, submitted: didSubmit };
  };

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
    tag = resolved.tagName.toLowerCase();
    const outcome = fillFieldTarget(resolved, tag);
    filled = outcome.ok;
    selectedText = outcome.selectedText;
    reason = outcome.reason;
    submitted = outcome.submitted;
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
  if (args.actionHash) {
    (window as unknown as Record<string, unknown>).__nhikoActiveAction = {
      actionHash: args.actionHash,
      expiresAt: Date.now() + (args.assistedTtlMs ?? 1500),
    };
  }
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

  const deepElementFromPoint = (normX: number, normY: number): Element | null => {
    const clampedX = Math.max(0, Math.min(1000, normX));
    const clampedY = Math.max(0, Math.min(1000, normY));
    const px = Math.round((clampedX / 1000) * window.innerWidth);
    const py = Math.round((clampedY / 1000) * window.innerHeight);
    let hit: Element | null =
      typeof document.elementFromPoint === 'function' ? document.elementFromPoint(px, py) : null;
    for (let depth = 0; depth < 8 && hit?.shadowRoot; depth += 1) {
      const inner = hit.shadowRoot.elementFromPoint(px, py);
      if (inner && inner !== hit) {
        hit = inner;
      }
    }
    return hit;
  };

  const findScrollableAncestorFromPoint = (normX: number, normY: number): HTMLElement | null => {
    let current: Element | null = deepElementFromPoint(normX, normY);
    let found: HTMLElement | null = null;
    while (current) {
      if (isScrollableContainer(current)) {
        found = current;
        break;
      }
      const rootNode = typeof current.getRootNode === 'function' ? current.getRootNode() : null;
      const shadowHost =
        rootNode && 'host' in rootNode ? ((rootNode as ShadowRoot).host ?? null) : null;
      current = current.parentElement ?? shadowHost;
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

  const findElementByEid = (eid?: string): HTMLElement | null => {
    const cleanEid = (eid ?? '').trim();
    const candidates =
      cleanEid && typeof document.querySelectorAll === 'function'
        ? document.querySelectorAll('[data-nhiko-eid]')
        : [];
    let matched: HTMLElement | null = null;
    for (let i = 0; i < candidates.length && !matched; i += 1) {
      const node = candidates[i];
      const attrValue = node.getAttribute('data-nhiko-eid');
      matched = attrValue === cleanEid ? (node as HTMLElement) : null;
    }
    return matched;
  };

  const resolveSemanticPointTarget = (el: HTMLElement, vh: number): HTMLElement => {
    const tag = el.tagName?.toUpperCase() ?? '';
    const isMedia =
      tag === 'IMG' ||
      tag === 'PICTURE' ||
      tag === 'VIDEO' ||
      tag === 'FIGURE' ||
      tag === 'CANVAS';
    const mediaAncestor =
      !isMedia && typeof el.closest === 'function' ? el.closest('picture,figure') : null;
    const isSelfCard =
      typeof el.matches === 'function' && el.matches('article,[role="article"],li');
    const cardCandidate = isSelfCard
      ? el
      : typeof el.closest === 'function'
        ? el.closest('article,[role="article"],li')
        : null;
    const cardRect =
      cardCandidate && typeof cardCandidate.getBoundingClientRect === 'function'
        ? cardCandidate.getBoundingClientRect()
        : null;
    const fitsCardBounds = Boolean(
      cardRect && cardRect.height >= 80 && cardRect.height <= vh * 1.15,
    );
    let target = el;
    if (mediaAncestor) {
      target = mediaAncestor as HTMLElement;
    } else if (!isMedia && fitsCardBounds && cardCandidate) {
      target = cardCandidate as HTMLElement;
    }
    return target;
  };

  const resolveCenterElementFromPoint = (
    normX: number,
    normY: number,
    vh: number,
  ): HTMLElement | null => {
    const hit = deepElementFromPoint(normX, normY);
    const isRootHit = !hit || hit === document.body || hit === document.documentElement;
    let target: HTMLElement | null = null;
    if (!isRootHit) {
      target = resolveSemanticPointTarget(hit as HTMLElement, vh);
    }
    return target;
  };

  const detectStickyHeaderPx = (vh: number): number => {
    let maxBottom = 0;
    const maxAllowed = Math.min(160, vh * 0.25);
    const hasStyleFn = typeof window.getComputedStyle === 'function';
    const candidates =
      hasStyleFn && typeof document.querySelectorAll === 'function'
        ? document.querySelectorAll('header,nav,[role="banner"]')
        : [];
    for (let i = 0; i < candidates.length; i += 1) {
      const node = candidates[i];
      const style = window.getComputedStyle(node);
      const isSticky = style.position === 'fixed' || style.position === 'sticky';
      const isVisible =
        isSticky && style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0';
      if (isVisible && typeof node.getBoundingClientRect === 'function') {
        const rect = node.getBoundingClientRect();
        const nearTop = rect.top <= 16 && rect.bottom > 0 && rect.height <= maxAllowed;
        const bottom = Math.round(rect.bottom);
        maxBottom = nearTop ? Math.max(maxBottom, bottom) : maxBottom;
      }
    }
    const bounded = Math.max(0, maxBottom);
    return Math.min(160, bounded);
  };

  const resolveScrollContentRoot = (el: HTMLElement): HTMLElement => {
    const tag = el.tagName.toLowerCase();
    const isHeading = tag === 'h1' || tag === 'h2' || tag === 'h3';
    let root = el;
    if (isHeading) {
      const parent = el.parentElement;
      const isValidParent = Boolean(
        parent && parent !== document.body && parent !== document.documentElement,
      );
      const headingCount =
        isValidParent && parent && typeof parent.querySelectorAll === 'function'
          ? parent.querySelectorAll('h1,h2,h3').length
          : 2;
      const sibling = el.nextElementSibling as HTMLElement | null;
      root = isValidParent && parent && headingCount <= 1 ? parent : (sibling ?? el);
    }
    return root;
  };

  const computeCenteredTargetY = (
    el: HTMLElement,
    container: HTMLElement | null,
    curY: number,
    maxY: number,
    vh: number,
    stickyH: number,
  ): number => {
    const containerTop = container ? container.getBoundingClientRect().top : 0;
    const elRect = el.getBoundingClientRect();
    const headingDocY = Math.round(elRect.top - containerTop + curY);
    const contentRoot = resolveScrollContentRoot(el);
    const contentRect = contentRoot.getBoundingClientRect();
    const blockTop = Math.round(contentRect.top - containerTop + curY);
    const blockHeight = Math.round(contentRect.height);
    const usableHeight = Math.max(0, vh - stickyH);
    const fitsInUsable = blockHeight > 0 && blockHeight <= usableHeight - 32;
    const rawTarget = fitsInUsable
      ? blockTop + blockHeight / 2 - (stickyH + vh) / 2
      : headingDocY - stickyH - 24;
    const rounded = Math.round(rawTarget);
    const boundedLow = Math.max(0, rounded);
    return Math.min(maxY, boundedLow);
  };

  const performScrollTo = (
    container: HTMLElement | null,
    topY: number,
    behavior: ScrollBehavior,
  ): void => {
    if (container) {
      container.scrollTo({ top: topY, behavior });
    } else {
      window.scrollTo({ top: topY, behavior });
    }
  };

  const readMaxScrollY = (container: HTMLElement | null): number => {
    const rawMax = container
      ? container.scrollHeight - container.clientHeight
      : (document.documentElement?.scrollHeight || 0) - window.innerHeight;
    const roundedMax = Math.round(rawMax);
    return Math.max(0, roundedMax);
  };

  const targetContainer =
    typeof args.x === 'number' && typeof args.y === 'number'
      ? findScrollableAncestorFromPoint(args.x, args.y)
      : findTopmostScrollableOverlay();

  const viewportHeight = targetContainer ? targetContainer.clientHeight : window.innerHeight;
  const effectiveAmount =
    typeof args.amount === 'number' && args.amount > 0
      ? args.amount
      : viewportHeight > 0
        ? Math.max(200, Math.round(viewportHeight * (args.viewportRatio ?? 0.85)))
        : (args.defaultAmount ?? 850);

  const maxScrollY = readMaxScrollY(targetContainer);
  const currentY = Math.round(targetContainer ? targetContainer.scrollTop : window.scrollY || 0);
  const eidEl = args.direction === 'to' ? findElementByEid(args.eid) : null;
  const shouldResolvePoint = Boolean(
    args.direction === 'to' &&
      !eidEl &&
      typeof args.x === 'number' &&
      typeof args.y === 'number' &&
      typeof args.targetY !== 'number',
  );
  const pointEl = shouldResolvePoint
    ? resolveCenterElementFromPoint(args.x as number, args.y as number, viewportHeight)
    : null;
  const centerEl = eidEl ?? pointEl;
  const stickyHeaderPx = targetContainer ? 0 : detectStickyHeaderPx(viewportHeight);

  let targetY = currentY + effectiveAmount;
  switch (args.direction) {
    case 'top':
      targetY = 0;
      break;
    case 'bottom':
      targetY = maxScrollY;
      break;
    case 'up':
      targetY = Math.max(0, currentY - effectiveAmount);
      break;
    case 'to': {
      const clampedRawY = Math.round(args.targetY ?? currentY);
      const boundedY = Math.min(maxScrollY, clampedRawY);
      const fallbackY = Math.max(0, boundedY);
      targetY = centerEl
        ? computeCenteredTargetY(
            centerEl,
            targetContainer,
            currentY,
            maxScrollY,
            viewportHeight,
            stickyHeaderPx,
          )
        : fallbackY;
      break;
    }
    default:
      targetY = Math.min(maxScrollY, currentY + effectiveAmount);
      break;
  }

  const effectiveBehavior: ScrollBehavior = args.direction === 'to' ? 'instant' : args.behavior;
  performScrollTo(targetContainer, targetY, effectiveBehavior);
  await new Promise<void>((resolve) => {
    setTimeout(resolve, args.settleMs);
  });

  const settledMaxScrollY = readMaxScrollY(targetContainer);
  const settledCurrentY = Math.round(targetContainer ? targetContainer.scrollTop : window.scrollY || 0);
  const canRecenter = Boolean(args.direction === 'to' && centerEl && centerEl.isConnected);
  const correctedTargetY =
    canRecenter && centerEl
      ? computeCenteredTargetY(
          centerEl,
          targetContainer,
          settledCurrentY,
          settledMaxScrollY,
          viewportHeight,
          stickyHeaderPx,
        )
      : settledCurrentY;
  const recenterThreshold = args.recenterThresholdPx ?? 40;
  if (canRecenter && Math.abs(correctedTargetY - settledCurrentY) > recenterThreshold) {
    performScrollTo(targetContainer, correctedTargetY, 'instant');
  }

  const maxScrollX = targetContainer
    ? Math.max(0, Math.round(targetContainer.scrollWidth - targetContainer.clientWidth))
    : Math.max(0, Math.round((document.documentElement?.scrollWidth || 0) - window.innerWidth));
  const finalMaxScrollY = readMaxScrollY(targetContainer);
  const scrollX = Math.round(targetContainer ? targetContainer.scrollLeft : window.scrollX || 0);
  const scrollY = Math.round(targetContainer ? targetContainer.scrollTop : window.scrollY || 0);
  const atBottom = finalMaxScrollY <= 0 || scrollY >= finalMaxScrollY - 4;
  if (args.direction === 'to' && scrollY === currentY) {
    const scrollTarget = targetContainer ?? document;
    const scrollEvent = new Event('scroll');
    scrollTarget.dispatchEvent(scrollEvent);
  }

  return {
    scrolled: true,
    scrolledContainer: Boolean(targetContainer),
    centeredEid: Boolean(eidEl),
    centeredPoint: Boolean(!eidEl && pointEl),
    direction: args.direction,
    viewport: {
      width: Math.round(window.innerWidth || 0),
      height: Math.round(window.innerHeight || 0),
    },
    scrollX,
    scrollY,
    maxScrollX,
    maxScrollY: finalMaxScrollY,
    atBottom,
    url: window.location.href,
    title: document.title || '',
    timestamp: Date.now(),
  };
}

export function pagePressKeyScript(args: PagePressKeyScriptArgs): Record<string, unknown> {
  if (args.actionHash) {
    (window as unknown as Record<string, unknown>).__nhikoActiveAction = {
      actionHash: args.actionHash,
      expiresAt: Date.now() + (args.assistedTtlMs ?? 1500),
    };
  }
  const target = (document.activeElement as HTMLElement | null) ?? document.body;
  for (let i = 0; i < args.repeat; i += 1) {
    const down = new KeyboardEvent('keydown', { key: args.key, bubbles: true, cancelable: true });
    const up = new KeyboardEvent('keyup', { key: args.key, bubbles: true, cancelable: true });
    target.dispatchEvent(down);
    target.dispatchEvent(up);
  }

  return {
    pressed: true,
    key: args.key,
    repeat: args.repeat,
    url: window.location.href,
    title: document.title || '',
    timestamp: Date.now(),
  };
}