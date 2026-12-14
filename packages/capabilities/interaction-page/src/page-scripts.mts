export interface PageClickAtScriptArgs {
  x?: number;
  y?: number;
  eid?: string;
  label?: string;
  group?: string;
  actionCategory?: string;
  confirmed?: boolean;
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
  x?: number;
  y?: number;
  eid?: string;
  label?: string;
  group?: string;
  actionCategory?: string;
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
  const hasCoords = typeof args.x === 'number' && typeof args.y === 'number';
  const boundedXHigh = hasCoords ? Math.min(1000, args.x as number) : 0;
  const boundedYHigh = hasCoords ? Math.min(1000, args.y as number) : 0;
  const clampedX = hasCoords ? Math.max(0, boundedXHigh) : 0;
  const clampedY = hasCoords ? Math.max(0, boundedYHigh) : 0;
  const px = hasCoords ? Math.round((clampedX / 1000) * window.innerWidth) : 0;
  const py = hasCoords ? Math.round((clampedY / 1000) * window.innerHeight) : 0;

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

  const collectReachableRoots = (): ParentNode[] => {
    const roots: ParentNode[] = [document];
    const seen = new Set<ParentNode>([document]);
    const queue: Array<{ root: ParentNode; depth: number }> = [{ root: document, depth: 0 }];
    let budget = 400;
    for (let i = 0; i < queue.length; i += 1) {
      const entry = queue[i];
      const canWalk =
        entry.depth < 4 && budget > 0 && typeof entry.root.querySelectorAll === 'function';
      const nodes = canWalk ? entry.root.querySelectorAll('*') : [];
      const limit = Math.min(nodes.length, budget);
      budget -= limit;
      for (let j = 0; j < limit; j += 1) {
        const shadow = (nodes[j] as Element & { shadowRoot?: ShadowRoot | null }).shadowRoot;
        if (shadow && !seen.has(shadow)) {
          seen.add(shadow);
          roots.push(shadow);
          queue.push({ root: shadow, depth: entry.depth + 1 });
        }
      }
    }
    return roots;
  };

  const findElementByEidDeep = (eid: string, roots: readonly ParentNode[]): HTMLElement | null => {
    let found: HTMLElement | null = null;
    for (let r = 0; r < roots.length && !found; r += 1) {
      const root = roots[r];
      const matches = typeof root.querySelectorAll === 'function' ? root.querySelectorAll('[data-nhiko-eid]') : [];
      for (let i = 0; i < matches.length && !found; i += 1) {
        const node = matches[i];
        if (node.getAttribute('data-nhiko-eid') === eid) {
          found = node as HTMLElement;
        }
      }
    }
    return found;
  };

  const readAssociatedLabel = (el: HTMLElement): string => {
    const labelled = el as unknown as { labels?: ArrayLike<Element> | null };
    const first = labelled.labels && labelled.labels.length > 0 ? labelled.labels[0] : null;
    const wrapping = !first && typeof el.closest === 'function' ? el.closest('label') : null;
    const node = first ?? wrapping;
    return node ? (node.textContent ?? '') : '';
  };

  const readElementLabel = (el: HTMLElement): string => {
    const aria = el.getAttribute('aria-label') || '';
    const assoc = aria ? '' : readAssociatedLabel(el);
    const title = el.getAttribute('title') || '';
    const placeholder = el.getAttribute('placeholder') || '';
    const raw = aria || assoc || title || placeholder || el.innerText || el.textContent || '';
    return raw.replace(/\s+/g, ' ').trim();
  };

  const readElementGroup = (el: HTMLElement): string => {
    const fieldset = typeof el.closest === 'function' ? el.closest('fieldset') : null;
    const legend = fieldset && typeof fieldset.querySelector === 'function'
      ? fieldset.querySelector('legend')
      : null;
    const container =
      !legend && typeof el.closest === 'function'
        ? el.closest('aside,form,section,[role="group"],[role="radiogroup"],[role="region"],[role="search"]')
        : null;
    const aria = container ? (container.getAttribute('aria-label') ?? '') : '';
    const heading =
      container && !aria && typeof container.querySelector === 'function'
        ? container.querySelector('h1,h2,h3,h4,h5,h6,[role="heading"],legend')
        : null;
    const raw = legend?.textContent ?? aria ?? heading?.textContent ?? '';
    return raw.replace(/\s+/g, ' ').trim();
  };

  const labelsMatch = (textValue: string, expectedLabel?: string): boolean => {
    const cleanExpected = (expectedLabel || '').replace(/\s+/g, ' ').toLowerCase().trim();
    const cleanActual = textValue.replace(/\s+/g, ' ').toLowerCase().trim();
    const matches = Boolean(
      cleanExpected &&
        cleanActual &&
        (cleanActual.includes(cleanExpected) || cleanExpected.includes(cleanActual)),
    );
    return matches;
  };

  const isControlVisible = (el: HTMLElement): boolean => {
    const style = typeof window.getComputedStyle === 'function' ? window.getComputedStyle(el) : null;
    const styleOk =
      !style ||
      (style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0');
    const enabled = !(el as HTMLInputElement).disabled;
    const rect = typeof el.getBoundingClientRect === 'function' ? el.getBoundingClientRect() : null;
    const sized = Boolean(rect && rect.width >= 4 && rect.height >= 4);
    return Boolean(styleOk && enabled && sized);
  };

  const findControlByLabelAndGroup = (
    selector: string,
    roots: readonly ParentNode[],
    expectedLabel: string,
    expectedGroup?: string,
  ): HTMLElement | null => {
    let groupMatch: HTMLElement | null = null;
    let labelMatch: HTMLElement | null = null;
    for (let r = 0; r < roots.length && !groupMatch; r += 1) {
      const root = roots[r];
      const candidates = typeof root.querySelectorAll === 'function' ? root.querySelectorAll(selector) : [];
      for (let i = 0; i < candidates.length && !groupMatch; i += 1) {
        const el = candidates[i] as HTMLElement;
        const visible = isControlVisible(el);
        const candidateLabel = visible ? readElementLabel(el) : '';
        const matchesLbl = visible && labelsMatch(candidateLabel, expectedLabel);
        const candidateGroup = matchesLbl && expectedGroup ? readElementGroup(el) : '';
        const matchesGrp =
          matchesLbl && expectedGroup ? labelsMatch(candidateGroup, expectedGroup) : false;
        if (matchesGrp) {
          groupMatch = el;
        } else if (matchesLbl && !labelMatch) {
          labelMatch = el;
        }
      }
    }
    return groupMatch ?? labelMatch;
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

  const findScrollableContainer = (el: HTMLElement): HTMLElement | null => {
    let cursor: HTMLElement | null = el.parentElement;
    let found: HTMLElement | null = null;
    while (cursor && !found) {
      const isRoot = cursor === document.body || cursor === document.documentElement;
      const style = !isRoot && typeof window.getComputedStyle === 'function'
        ? window.getComputedStyle(cursor)
        : null;
      const overflowY = style?.overflowY ?? '';
      const hasOverflow =
        overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay';
      const hasRoom =
        cursor.scrollHeight > cursor.clientHeight + 20 &&
        cursor.clientHeight >= 80 &&
        cursor.clientWidth >= 100;
      if (hasOverflow && hasRoom) {
        found = cursor;
      }
      cursor = cursor.parentElement;
    }
    return found;
  };

  const scrollTargetIntoUsableViewport = (el: HTMLElement): void => {
    if (typeof el.getBoundingClientRect === 'function') {
      const container = findScrollableContainer(el);
      const vh = container ? container.clientHeight : window.innerHeight;
      const stickyH = container ? 0 : detectStickyHeaderPx(vh);
      const rect = el.getBoundingClientRect();
      const containerTop = container ? container.getBoundingClientRect().top : 0;
      const lowerBound = container ? containerTop + vh - 8 : vh - 8;
      const upperBound = container ? containerTop + 8 : stickyH + 8;
      const inUsable = rect.top >= upperBound && rect.bottom <= lowerBound;
      if (!inUsable && vh > 0) {
        const curY = container ? container.scrollTop : window.scrollY || 0;
        const rawContainerMax = container ? container.scrollHeight - container.clientHeight : 0;
        const rawDocMax = (document.documentElement?.scrollHeight || 0) - vh;
        const maxY = container ? Math.max(0, rawContainerMax) : Math.max(0, rawDocMax);
        const blockTop = rect.top - containerTop + curY;
        const usableHeight = Math.max(0, vh - stickyH);
        const fitsInUsable = rect.height > 0 && rect.height <= usableHeight - 32;
        const rawTarget = fitsInUsable
          ? blockTop + rect.height / 2 - (stickyH + vh) / 2
          : blockTop - stickyH - 24;
        const roundedTarget = Math.round(rawTarget);
        const clampedLow = Math.max(0, roundedTarget);
        const targetY = Math.min(maxY, clampedLow);
        if (container && typeof container.scrollTo === 'function') {
          container.scrollTo({ top: targetY, behavior: 'instant' });
        } else if (typeof window.scrollTo === 'function') {
          window.scrollTo({ top: targetY, behavior: 'instant' });
        }
      }
    }
  };

  const isNativeSubmitControl = (el: Element): boolean => {
    const tag = el.tagName.toLowerCase();
    const rawType = (el.getAttribute('type') ?? '').trim().toLowerCase();
    const isInputSubmit = tag === 'input' && rawType === 'submit';
    const isExplicitButtonSubmit = tag === 'button' && rawType === 'submit';
    const closestForm = typeof el.closest === 'function' ? el.closest('form') : null;
    const isImplicitFormSubmit =
      tag === 'button' && rawType !== 'button' && rawType !== 'reset' && Boolean(closestForm);
    return isInputSubmit || isExplicitButtonSubmit || isImplicitFormSubmit;
  };

  const findNearbyInteractive = (
    selector: string,
    targetPx: number,
    targetPy: number,
    radiusPx: number,
    expectedLabel?: string,
    requireLabelMatch?: boolean,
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
        const nearXHigh = Math.min(targetPx, rect.right);
        const nearYHigh = Math.min(targetPy, rect.bottom);
        const nearX = Math.max(rect.left, nearXHigh);
        const nearY = Math.max(rect.top, nearYHigh);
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
    const fallbackEl = requireLabelMatch ? null : (bestNearest?.el ?? null);
    return bestLabeled?.el ?? fallbackEl;
  };

  const dispatchPointerAndClick = (
    targetEl: Element,
    exactPoint: { x: number; y: number } | null,
    useMouseClickEvent: boolean,
  ): void => {
    const rect = targetEl.getBoundingClientRect();
    const rawX = exactPoint ? exactPoint.x : Math.round(rect.left + rect.width / 2);
    const rawY = exactPoint ? exactPoint.y : Math.round(rect.top + rect.height / 2);
    const maxViewportX = Math.max(0, window.innerWidth - 1);
    const maxViewportY = Math.max(0, window.innerHeight - 1);
    const boundedX = Math.min(maxViewportX, rawX);
    const boundedY = Math.min(maxViewportY, rawY);
    const cx = Math.max(0, boundedX);
    const cy = Math.max(0, boundedY);
    const screenX = Math.round((window.screenX || 0) + cx);
    const screenY = Math.round((window.screenY || 0) + cy);
    const mouseInit: MouseEventInit = {
      bubbles: true,
      cancelable: true,
      composed: true,
      view: window,
      clientX: cx,
      clientY: cy,
      screenX,
      screenY,
      button: 0,
      buttons: 1,
    };
    if (typeof PointerEvent === 'function') {
      const pointerDownEvt = new PointerEvent('pointerdown', {
        ...mouseInit,
        pointerId: 1,
        isPrimary: true,
      });
      targetEl.dispatchEvent(pointerDownEvt);
    }
    const mouseDownEvt = new MouseEvent('mousedown', mouseInit);
    targetEl.dispatchEvent(mouseDownEvt);
    if (typeof PointerEvent === 'function') {
      const pointerUpEvt = new PointerEvent('pointerup', {
        ...mouseInit,
        pointerId: 1,
        isPrimary: true,
        buttons: 0,
      });
      targetEl.dispatchEvent(pointerUpEvt);
    }
    const mouseUpEvt = new MouseEvent('mouseup', { ...mouseInit, buttons: 0 });
    targetEl.dispatchEvent(mouseUpEvt);
    const htmlTarget = targetEl as HTMLElement;
    if (typeof htmlTarget.focus === 'function') {
      htmlTarget.focus({ preventScroll: true });
    }
    if (useMouseClickEvent || typeof htmlTarget.click !== 'function') {
      const clickEvt = new MouseEvent('click', {
        ...mouseInit,
        buttons: 0,
        detail: 1,
      });
      targetEl.dispatchEvent(clickEvt);
    } else {
      htmlTarget.click();
    }
  };

  const interactiveSelector =
    'a,button,input,select,textarea,label,[role="button"],[role="link"],[role="tab"],[role="option"],[role="menuitem"],[role="checkbox"],[role="radio"],[role="combobox"],[role="switch"],[role="slider"]';
  const trimmedEid = (args.eid ?? '').trim();
  const trimmedLabel = (args.label ?? '').trim();
  const trimmedGroup = (args.group ?? '').trim();
  const useSemanticResolution = Boolean(trimmedEid || (!hasCoords && trimmedLabel));

  const findDirectInteractive = (hitEl: Element | null): HTMLElement | null => {
    let directEl: HTMLElement | null = null;
    if (hitEl) {
      const matchesSelf =
        typeof hitEl.matches === 'function' && hitEl.matches(interactiveSelector);
      const closestMatch =
        typeof hitEl.closest === 'function' ? hitEl.closest(interactiveSelector) : null;
      directEl = (matchesSelf ? hitEl : closestMatch) as HTMLElement | null;
    }
    return directEl;
  };

  const isGraphicHit = (hitEl: Element | null): boolean => {
    const hitTag = hitEl ? hitEl.tagName.toLowerCase() : '';
    const closestSvg = hitEl && typeof hitEl.closest === 'function' ? hitEl.closest('svg') : null;
    return hitTag === 'canvas' || hitTag === 'svg' || Boolean(closestSvg);
  };

  const resolveSnappedTarget = (
    hitEl: Element | null,
    directEl: HTMLElement | null,
    isGraphicSurface: boolean,
  ): HTMLElement | null => {
    const directLabel = directEl ? readElementLabel(directEl) : '';
    const directMatchesLabel = directEl ? labelsMatch(directLabel, trimmedLabel) : false;
    const isRootHit = !hitEl || hitEl === document.body || hitEl === document.documentElement;
    const shouldSnapByLabel = Boolean(trimmedLabel && (isGraphicSurface || !directMatchesLabel));
    const shouldSnapRootFallback = Boolean(
      !isGraphicSurface && !shouldSnapByLabel && !directEl && isRootHit,
    );
    const shouldSnap = shouldSnapByLabel || shouldSnapRootFallback;
    const snapLabel = shouldSnapByLabel ? trimmedLabel : undefined;
    const snapped = shouldSnap
      ? findNearbyInteractive(
          interactiveSelector,
          px,
          py,
          args.snapRadiusPx,
          snapLabel,
          shouldSnapByLabel,
        )
      : null;
    return snapped;
  };

  const resolveCoordinateTarget = (): {
    el: Element | null;
    usedExactCoords: boolean;
    useMouseClickEvent: boolean;
  } => {
    const hit = deepElementFromPoint(px, py);
    const isGraphicSurface = isGraphicHit(hit);
    const direct = isGraphicSurface ? null : findDirectInteractive(hit);
    const snapped = resolveSnappedTarget(hit, direct, isGraphicSurface);
    const resolvedEl: Element | null = snapped ?? direct ?? hit;
    const usedExactCoords = Boolean(resolvedEl && !snapped);
    const resolvedRect =
      resolvedEl && typeof resolvedEl.getBoundingClientRect === 'function'
        ? resolvedEl.getBoundingClientRect()
        : null;
    const isLargeContainer = Boolean(
      resolvedRect && (resolvedRect.width > 120 || resolvedRect.height > 120),
    );
    const lacksNativeClick =
      !resolvedEl || typeof (resolvedEl as HTMLElement).click !== 'function';
    const useMouseClickEvent = Boolean(
      usedExactCoords && (!direct || isGraphicSurface || isLargeContainer || lacksNativeClick),
    );
    return { el: resolvedEl, usedExactCoords, useMouseClickEvent };
  };

  const resolveSemanticTarget = (): HTMLElement | null => {
    const roots = collectReachableRoots();
    const eidCandidate = trimmedEid ? findElementByEidDeep(trimmedEid, roots) : null;
    const eidVisible = eidCandidate ? isControlVisible(eidCandidate) : false;
    const eidLabel = eidVisible && eidCandidate ? readElementLabel(eidCandidate) : '';
    const eidMatchesLabel =
      eidVisible && eidCandidate ? !trimmedLabel || labelsMatch(eidLabel, trimmedLabel) : false;
    const fallbackMatch =
      !eidMatchesLabel && trimmedLabel
        ? findControlByLabelAndGroup(
            interactiveSelector,
            roots,
            trimmedLabel,
            trimmedGroup || undefined,
          )
        : null;
    return eidMatchesLabel ? eidCandidate : fallbackMatch;
  };

  let resolved: Element | null = null;
  let usedExactCoords = false;
  let useMouseClickEvent = false;

  if (useSemanticResolution) {
    resolved = resolveSemanticTarget();
  }
  if (!resolved && hasCoords) {
    const coordOutcome = resolveCoordinateTarget();
    resolved = coordOutcome.el;
    usedExactCoords = coordOutcome.usedExactCoords;
    useMouseClickEvent = coordOutcome.useMouseClickEvent;
  }

  let ok = false;
  let clicked = false;
  let blocked = false;
  let reason = '';
  let tag = '';
  let text = '';

  if (resolved && isNativeSubmitControl(resolved) && !args.confirmed) {
    blocked = true;
    reason = 'confirmation_required';
    tag = resolved.tagName.toLowerCase();
    const rawText = readElementLabel(resolved as HTMLElement);
    text = rawText.slice(0, 120);
  } else if (resolved) {
    if (!usedExactCoords) {
      scrollTargetIntoUsableViewport(resolved as HTMLElement);
    }
    tag = resolved.tagName.toLowerCase();
    const rawText = readElementLabel(resolved as HTMLElement);
    text = rawText.slice(0, 120);
    const exactPoint = usedExactCoords ? { x: px, y: py } : null;
    dispatchPointerAndClick(resolved, exactPoint, useMouseClickEvent);
    clicked = true;
    ok = true;
  } else if (useSemanticResolution) {
    reason = 'target_not_found';
  }

  return {
    ok,
    clicked,
    ...(blocked ? { blocked } : {}),
    ...(reason ? { reason } : {}),
    tag,
    text,
    ...(trimmedEid ? { eid: trimmedEid } : {}),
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
  const hasCoords = typeof args.x === 'number' && typeof args.y === 'number';
  const boundedXHigh = hasCoords ? Math.min(1000, args.x as number) : 0;
  const boundedYHigh = hasCoords ? Math.min(1000, args.y as number) : 0;
  const clampedX = hasCoords ? Math.max(0, boundedXHigh) : 0;
  const clampedY = hasCoords ? Math.max(0, boundedYHigh) : 0;
  const px = hasCoords ? Math.round((clampedX / 1000) * window.innerWidth) : 0;
  const py = hasCoords ? Math.round((clampedY / 1000) * window.innerHeight) : 0;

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

  const collectReachableRoots = (): ParentNode[] => {
    const roots: ParentNode[] = [document];
    const seen = new Set<ParentNode>([document]);
    const queue: Array<{ root: ParentNode; depth: number }> = [{ root: document, depth: 0 }];
    let budget = 400;
    for (let i = 0; i < queue.length; i += 1) {
      const entry = queue[i];
      const canWalk =
        entry.depth < 4 && budget > 0 && typeof entry.root.querySelectorAll === 'function';
      const nodes = canWalk ? entry.root.querySelectorAll('*') : [];
      const limit = Math.min(nodes.length, budget);
      budget -= limit;
      for (let j = 0; j < limit; j += 1) {
        const shadow = (nodes[j] as Element & { shadowRoot?: ShadowRoot | null }).shadowRoot;
        if (shadow && !seen.has(shadow)) {
          seen.add(shadow);
          roots.push(shadow);
          queue.push({ root: shadow, depth: entry.depth + 1 });
        }
      }
    }
    return roots;
  };

  const findElementByEidDeep = (eid: string, roots: readonly ParentNode[]): HTMLElement | null => {
    let found: HTMLElement | null = null;
    for (let r = 0; r < roots.length && !found; r += 1) {
      const root = roots[r];
      const matches = typeof root.querySelectorAll === 'function' ? root.querySelectorAll('[data-nhiko-eid]') : [];
      for (let i = 0; i < matches.length && !found; i += 1) {
        const node = matches[i];
        if (node.getAttribute('data-nhiko-eid') === eid) {
          found = node as HTMLElement;
        }
      }
    }
    return found;
  };

  const readAssociatedLabel = (el: HTMLElement): string => {
    const labelled = el as unknown as { labels?: ArrayLike<Element> | null };
    const first = labelled.labels && labelled.labels.length > 0 ? labelled.labels[0] : null;
    const wrapping = !first && typeof el.closest === 'function' ? el.closest('label') : null;
    const node = first ?? wrapping;
    return node ? (node.textContent ?? '') : '';
  };

  const readFieldLabel = (el: HTMLElement): string => {
    const aria = el.getAttribute('aria-label') || '';
    const assoc = aria ? '' : readAssociatedLabel(el);
    const title = el.getAttribute('title') || '';
    const placeholder = el.getAttribute('placeholder') || '';
    const raw = aria || assoc || title || placeholder || el.innerText || el.textContent || '';
    return raw.replace(/\s+/g, ' ').trim();
  };

  const readFieldGroup = (el: HTMLElement): string => {
    const fieldset = typeof el.closest === 'function' ? el.closest('fieldset') : null;
    const legend = fieldset && typeof fieldset.querySelector === 'function'
      ? fieldset.querySelector('legend')
      : null;
    const container =
      !legend && typeof el.closest === 'function'
        ? el.closest('aside,form,section,[role="group"],[role="radiogroup"],[role="region"],[role="search"]')
        : null;
    const aria = container ? (container.getAttribute('aria-label') ?? '') : '';
    const heading =
      container && !aria && typeof container.querySelector === 'function'
        ? container.querySelector('h1,h2,h3,h4,h5,h6,[role="heading"],legend')
        : null;
    const raw = legend?.textContent ?? aria ?? heading?.textContent ?? '';
    return raw.replace(/\s+/g, ' ').trim();
  };

  const labelsMatch = (textValue: string, expectedLabel?: string): boolean => {
    const cleanExpected = (expectedLabel || '').replace(/\s+/g, ' ').toLowerCase().trim();
    const cleanActual = textValue.replace(/\s+/g, ' ').toLowerCase().trim();
    const matches = Boolean(
      cleanExpected &&
        cleanActual &&
        (cleanActual.includes(cleanExpected) || cleanExpected.includes(cleanActual)),
    );
    return matches;
  };

  const isFieldVisible = (el: HTMLElement): boolean => {
    const style = typeof window.getComputedStyle === 'function' ? window.getComputedStyle(el) : null;
    const styleOk =
      !style ||
      (style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0');
    const enabled = !(el as HTMLInputElement).disabled;
    const rect = typeof el.getBoundingClientRect === 'function' ? el.getBoundingClientRect() : null;
    const sized = Boolean(rect && rect.width >= 4 && rect.height >= 4);
    return Boolean(styleOk && enabled && sized);
  };

  const findFieldByLabelAndGroup = (
    selector: string,
    roots: readonly ParentNode[],
    expectedLabel: string,
    expectedGroup?: string,
  ): HTMLElement | null => {
    let groupMatch: HTMLElement | null = null;
    let labelMatch: HTMLElement | null = null;
    for (let r = 0; r < roots.length && !groupMatch; r += 1) {
      const root = roots[r];
      const candidates = typeof root.querySelectorAll === 'function' ? root.querySelectorAll(selector) : [];
      for (let i = 0; i < candidates.length && !groupMatch; i += 1) {
        const el = candidates[i] as HTMLElement;
        const visible = isFieldVisible(el);
        const candidateLabel = visible ? readFieldLabel(el) : '';
        const matchesLbl = visible && labelsMatch(candidateLabel, expectedLabel);
        const candidateGroup = matchesLbl && expectedGroup ? readFieldGroup(el) : '';
        const matchesGrp =
          matchesLbl && expectedGroup ? labelsMatch(candidateGroup, expectedGroup) : false;
        if (matchesGrp) {
          groupMatch = el;
        } else if (matchesLbl && !labelMatch) {
          labelMatch = el;
        }
      }
    }
    return groupMatch ?? labelMatch;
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

  const findScrollableContainer = (el: HTMLElement): HTMLElement | null => {
    let cursor: HTMLElement | null = el.parentElement;
    let found: HTMLElement | null = null;
    while (cursor && !found) {
      const isRoot = cursor === document.body || cursor === document.documentElement;
      const style = !isRoot && typeof window.getComputedStyle === 'function'
        ? window.getComputedStyle(cursor)
        : null;
      const overflowY = style?.overflowY ?? '';
      const hasOverflow =
        overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay';
      const hasRoom =
        cursor.scrollHeight > cursor.clientHeight + 20 &&
        cursor.clientHeight >= 80 &&
        cursor.clientWidth >= 100;
      if (hasOverflow && hasRoom) {
        found = cursor;
      }
      cursor = cursor.parentElement;
    }
    return found;
  };

  const scrollTargetIntoUsableViewport = (el: HTMLElement): void => {
    if (typeof el.getBoundingClientRect === 'function') {
      const container = findScrollableContainer(el);
      const vh = container ? container.clientHeight : window.innerHeight;
      const stickyH = container ? 0 : detectStickyHeaderPx(vh);
      const rect = el.getBoundingClientRect();
      const containerTop = container ? container.getBoundingClientRect().top : 0;
      const lowerBound = container ? containerTop + vh - 8 : vh - 8;
      const upperBound = container ? containerTop + 8 : stickyH + 8;
      const inUsable = rect.top >= upperBound && rect.bottom <= lowerBound;
      if (!inUsable && vh > 0) {
        const curY = container ? container.scrollTop : window.scrollY || 0;
        const rawContainerMax = container ? container.scrollHeight - container.clientHeight : 0;
        const rawDocMax = (document.documentElement?.scrollHeight || 0) - vh;
        const maxY = container ? Math.max(0, rawContainerMax) : Math.max(0, rawDocMax);
        const blockTop = rect.top - containerTop + curY;
        const usableHeight = Math.max(0, vh - stickyH);
        const fitsInUsable = rect.height > 0 && rect.height <= usableHeight - 32;
        const rawTarget = fitsInUsable
          ? blockTop + rect.height / 2 - (stickyH + vh) / 2
          : blockTop - stickyH - 24;
        const roundedTarget = Math.round(rawTarget);
        const clampedLow = Math.max(0, roundedTarget);
        const targetY = Math.min(maxY, clampedLow);
        if (container && typeof container.scrollTo === 'function') {
          container.scrollTo({ top: targetY, behavior: 'instant' });
        } else if (typeof window.scrollTo === 'function') {
          window.scrollTo({ top: targetY, behavior: 'instant' });
        }
      }
    }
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
  const trimmedEid = (args.eid ?? '').trim();
  const trimmedLabel = (args.label ?? '').trim();
  const trimmedGroup = (args.group ?? '').trim();
  const useSemanticResolution = Boolean(trimmedEid || (!hasCoords && trimmedLabel));

  let resolved: HTMLElement | null = null;
  if (useSemanticResolution) {
    const roots = collectReachableRoots();
    const eidCandidate = trimmedEid ? findElementByEidDeep(trimmedEid, roots) : null;
    const eidVisible = eidCandidate ? isFieldVisible(eidCandidate) : false;
    const eidLabel = eidVisible && eidCandidate ? readFieldLabel(eidCandidate) : '';
    const eidMatchesLabel =
      eidVisible && eidCandidate ? !trimmedLabel || labelsMatch(eidLabel, trimmedLabel) : false;
    const fallbackMatch =
      !eidMatchesLabel && trimmedLabel
        ? findFieldByLabelAndGroup(fieldSelector, roots, trimmedLabel, trimmedGroup || undefined)
        : null;
    resolved = eidMatchesLabel ? eidCandidate : fallbackMatch;
  } else if (hasCoords) {
    const hit = deepElementFromPoint(px, py);
    const labelHit = hit?.closest('label') as HTMLLabelElement | null;
    const labelControl = (labelHit?.control ?? null) as HTMLElement | null;
    const directField = (hit?.closest(fieldSelector) ?? labelControl) as HTMLElement | null;
    const snappedField = !directField
      ? findNearbyField(fieldSelector, px, py, args.snapRadiusPx)
      : null;
    resolved = (directField ?? snappedField ?? (hit as HTMLElement | null)) as HTMLElement | null;
  }

  const inputType = (resolved?.getAttribute('type') || '').toLowerCase();
  const autoComplete = (resolved?.getAttribute('autocomplete') || '').toLowerCase();
  const isSensitive =
    inputType === 'password' ||
    autoComplete.startsWith('cc-') ||
    autoComplete === 'current-password' ||
    autoComplete === 'new-password' ||
    autoComplete === 'one-time-code';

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
    scrollTargetIntoUsableViewport(resolved);
    tag = resolved.tagName.toLowerCase();
    const outcome = fillFieldTarget(resolved, tag);
    filled = outcome.ok;
    selectedText = outcome.selectedText;
    reason = outcome.reason;
    submitted = outcome.submitted;
  } else if (useSemanticResolution) {
    reason = 'target_not_found';
  }

  return {
    ok: filled,
    filled,
    ...(blocked || reason ? { ...(blocked ? { blocked } : {}), reason } : {}),
    ...(selectedText ? { selectedText } : {}),
    submitted,
    tag,
    ...(trimmedEid ? { eid: trimmedEid } : {}),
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
    const boundedX = Math.min(1000, normX);
    const boundedY = Math.min(1000, normY);
    const clampedX = Math.max(0, boundedX);
    const clampedY = Math.max(0, boundedY);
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