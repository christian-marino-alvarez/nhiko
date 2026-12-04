export interface PageSummaryScriptArgs {
  maxLength: number;
}

export interface PageClickScriptArgs {
  selector?: string;
  text?: string;
  context?: string;
  role?: string;
  index?: number;
  settleQuietMs?: number;
  settleMaxMs?: number;
  assistedGuardMs?: number;
}

export interface PageScrollScriptArgs {
  direction: 'up' | 'down' | 'top' | 'bottom';
  amount: number;
  selector?: string;
  behavior: 'smooth' | 'instant' | 'auto';
  settleMs?: number;
  assistedGuardMs?: number;
}

export interface PagePressKeyScriptArgs {
  key: string;
  repeat: number;
  settleMs?: number;
  assistedGuardMs?: number;
}

export interface PageObserveUserScrollScriptArgs {
  eventName: string;
  storageKey: string;
  debounceMs: number;
  minDeltaPx: number;
}

export interface PageFillScriptFieldArgs {
  selector?: string;
  name?: string;
  label?: string;
  placeholder?: string;
  value?: string;
  checked?: boolean;
  clearFirst?: boolean;
}

export interface PageFillScriptArgs {
  selector?: string;
  label?: string;
  placeholder?: string;
  value?: string;
  checked?: boolean;
  clearFirst: boolean;
  formSelector?: string;
  fields?: PageFillScriptFieldArgs[];
  submit: boolean;
  settleQuietMs?: number;
  settleMaxMs?: number;
  assistedGuardMs?: number;
}

export interface PageSelectScriptArgs {
  selector?: string;
  label?: string;
  value?: string;
  optionText?: string;
  optionIndex?: number;
  settleQuietMs?: number;
  settleMaxMs?: number;
  assistedGuardMs?: number;
}

export interface PageReadFormScriptArgs {
  selector?: string;
  limit: number;
}

export interface PageReadTextScriptArgs {
  selector?: string;
  maxLength: number;
}

export interface PageReadSectionScriptArgs {
  selector?: string;
  index?: number;
  maxLength: number;
}

export interface PageReadListScriptArgs {
  selector?: string;
  index?: number;
  limit: number;
}

export interface PageReadItemScriptArgs {
  selector?: string;
  listSelector?: string;
  index?: number;
  maxLength: number;
}

export interface PageReadArticleScriptArgs {
  selector?: string;
  index?: number;
  maxLength: number;
}

export interface PageReadTitlesScriptArgs {
  selector?: string;
  levels: number[];
  limit: number;
}

export interface PageListenEventsScriptArgs {
  events: string[];
  selector?: string;
  timeoutMs: number;
}

export function pageSummaryScript(args: PageSummaryScriptArgs) {
  const clampText = (value: string, maxLen: number): string => {
    const clean = value.replace(/\s+/g, ' ').trim();
    let result = clean;
    if (clean.length > maxLen) {
      result = `${clean.slice(0, maxLen).trim()}...`;
    }
    return result;
  };

  const describeElement = (el: Element): string => {
    let selector = el.tagName.toLowerCase();
    const idAttr = el.getAttribute('id');
    const roleAttr = el.getAttribute('role');
    if (idAttr) {
      selector = `#${CSS.escape(idAttr)}`;
    } else if (roleAttr) {
      selector = `${selector}[role="${roleAttr}"]`;
    }
    return selector;
  };

  const isVisible = (el: Element): boolean => {
    const style = window.getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    return (
      style.display !== 'none' &&
      style.visibility !== 'hidden' &&
      rect.width > 0 &&
      rect.height > 0
    );
  };

  const collectHeadings = (root: ParentNode, limit: number): string[] => {
    const nodeList = root.querySelectorAll('h1, h2, h3, [role="heading"]');
    const nodes = Array.from(nodeList);
    const headings: string[] = [];
    for (const node of nodes) {
      if (headings.length >= limit) {
        break;
      }
      const text = (node.textContent ?? '').replace(/\s+/g, ' ').trim();
      if (text && !headings.includes(text)) {
        headings.push(text);
      }
    }
    return headings;
  };

  const collectTextFromNodes = (nodes: Element[], maxLen: number): string => {
    const parts: string[] = [];
    for (const node of nodes) {
      const raw = (node instanceof HTMLElement ? node.innerText : node.textContent) ?? '';
      const clean = raw.replace(/\s+/g, ' ').trim();
      if (clean && isVisible(node)) {
        parts.push(clean);
      }
    }
    const joined = parts.join(' ');
    return clampText(joined, maxLen);
  };

  const extractSection = (selectors: string[], maxLen: number) => {
    const matches: Element[] = [];
    for (const sel of selectors) {
      const nodeList = document.querySelectorAll(sel);
      const found = Array.from(nodeList);
      for (const el of found) {
        if (!matches.includes(el) && isVisible(el)) {
          matches.push(el);
        }
      }
    }
    let primarySelector: string | undefined;
    const headings: string[] = [];
    let linksCount = 0;
    for (const el of matches) {
      if (!primarySelector) {
        primarySelector = describeElement(el);
      }
      linksCount += el.querySelectorAll('a[href]').length;
      const nodeHeadings = collectHeadings(el, 12);
      for (const h of nodeHeadings) {
        if (!headings.includes(h)) {
          headings.push(h);
        }
      }
    }
    const text = collectTextFromNodes(matches, maxLen);
    return {
      text,
      headings: headings.slice(0, 12),
      linksCount,
      ...(primarySelector ? { selector: primarySelector } : {}),
    };
  };

  const maxLen = Math.max(100, args.maxLength);
  const metaDesc =
    document.querySelector('meta[name="description"]')?.getAttribute('content') ??
    document.querySelector('meta[property="og:description"]')?.getAttribute('content') ??
    '';
  const description = clampText(metaDesc, maxLen);

  const head = extractSection(['header', '[role="banner"]', 'nav'], maxLen);
  const footer = extractSection(['footer', '[role="contentinfo"]'], maxLen);

  const mainRoot =
    document.querySelector('main, [role="main"]') ?? document.body ?? document.documentElement;
  const rawMainText = mainRoot
    ? (mainRoot instanceof HTMLElement ? mainRoot.innerText : mainRoot.textContent) ?? ''
    : '';
  const contentText = mainRoot ? clampText(rawMainText, maxLen) : '';
  const contentHeadings = mainRoot ? collectHeadings(mainRoot, 20) : [];
  const sectionsCount = mainRoot ? mainRoot.querySelectorAll('section, [role="region"]').length : 0;
  const articlesCount = mainRoot ? mainRoot.querySelectorAll('article, [role="article"]').length : 0;
  const listsCount = mainRoot ? mainRoot.querySelectorAll('ul, ol, [role="list"]').length : 0;
  const formsCount = mainRoot ? mainRoot.querySelectorAll('form').length : 0;
  const contentSelector = mainRoot ? describeElement(mainRoot) : undefined;

  return {
    url: window.location.href,
    title: document.title || '',
    description,
    body: {
      head,
      content: {
        text: contentText,
        headings: contentHeadings,
        sectionsCount,
        articlesCount,
        listsCount,
        formsCount,
        ...(contentSelector ? { selector: contentSelector } : {}),
      },
      footer,
    },
    timestamp: Date.now(),
  };
}

export function pageClickScript(args: PageClickScriptArgs) {
  const isVisible = (el: Element): boolean => {
    const style = window.getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    return (
      style.display !== 'none' &&
      style.visibility !== 'hidden' &&
      style.opacity !== '0' &&
      rect.width > 0 &&
      rect.height > 0
    );
  };

  const describeElement = (el: Element): string => {
    let result = el.tagName.toLowerCase();
    const idAttr = el.getAttribute('id');
    const ariaLabel = el.getAttribute('aria-label');
    if (idAttr) {
      result = `#${CSS.escape(idAttr)}`;
    } else if (ariaLabel) {
      const escapedLabel = ariaLabel.replace(/"/g, '\\"');
      result = `${result}[aria-label="${escapedLabel}"]`;
    }
    return result;
  };

  const readLabelText = (el: Element): string => {
    const own = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
    const aria = (el.getAttribute('aria-label') ?? '').trim();
    const titleAttr = (el.getAttribute('title') ?? '').trim();
    const valueAttr = el instanceof HTMLInputElement ? (el.value ?? '').trim() : '';
    const imgAlt = (el.querySelector('img[alt]')?.getAttribute('alt') ?? '').trim();
    return own || aria || titleAttr || valueAttr || imgAlt;
  };

  const normalizeSelector = (raw: string): string =>
    raw.trim().replace(/\\"/g, '"').replace(/\\'/g, "'");

  const collectInRoot = (root: Document | ShadowRoot, selector: string, out: Element[]): void => {
    const rawMatched = root.querySelectorAll(selector);
    const matched = Array.from(rawMatched);
    for (const el of matched) {
      if (isVisible(el)) {
        out.push(el);
      }
    }
    const rawDescendants = root.querySelectorAll('*');
    const descendants = Array.from(rawDescendants);
    for (const node of descendants) {
      if (node.shadowRoot) {
        collectInRoot(node.shadowRoot, selector, out);
      }
    }
  };

  const collectWithSelector = (rawSelector: string): Element[] => {
    const collected: Element[] = [];
    try {
      const normalized = normalizeSelector(rawSelector);
      collectInRoot(document, normalized, collected);
    } catch {
      // Fallback to semantic interactive role query when selector syntax fails
    }
    return collected;
  };

  const collectCandidates = (): Element[] => {
    let list: Element[] = args.selector ? collectWithSelector(args.selector) : [];
    if (list.length === 0) {
      const roleSelector = args.role
        ? `[role="${args.role}"]`
        : 'a, button, input[type="button"], input[type="submit"], summary, [role="button"], [role="link"], [role="menuitem"], [role="tab"], [tabindex]';
      const roleMatches: Element[] = [];
      collectInRoot(document, roleSelector, roleMatches);
      list = roleMatches;
    }
    return list;
  };

  const isNativeInteractive = (el: Element): boolean => {
    const tag = el.tagName.toLowerCase();
    const role = (el.getAttribute('role') ?? '').toLowerCase();
    const isInteractiveTag = tag === 'button' || tag === 'a' || tag === 'input' || tag === 'summary';
    const isInteractiveRole =
      role === 'button' || role === 'link' || role === 'menuitem' || role === 'tab';
    return isInteractiveTag || isInteractiveRole;
  };

  const deepElementFromPoint = (x: number, y: number): Element | null => {
    let current = document.elementFromPoint(x, y);
    let depth = 0;
    while (current?.shadowRoot && depth < 8) {
      const nested = current.shadowRoot.elementFromPoint(x, y);
      if (!nested || nested === current) {
        break;
      }
      current = nested;
      depth += 1;
    }
    return current;
  };

  const collectVisibleOverlays = (): Element[] => {
    const overlaySelector =
      'dialog[open], [role="dialog"], [role="alertdialog"], [aria-modal="true"], [class*="modal" i], [id*="modal" i], [class*="popup" i]';
    const nodes = Array.from(document.querySelectorAll(overlaySelector));
    return nodes.filter((node) => {
      const isRoot = node === document.body || node === document.documentElement;
      const rect = node.getBoundingClientRect();
      return !isRoot && isVisible(node) && rect.width >= 160 && rect.height >= 100;
    });
  };

  const isInViewport = (el: Element): boolean => {
    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth || document.documentElement.clientWidth;
    const vh = window.innerHeight || document.documentElement.clientHeight;
    return rect.bottom > 0 && rect.right > 0 && rect.top < vh && rect.left < vw;
  };

  const isInForeground = (el: Element): boolean => {
    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth || document.documentElement.clientWidth;
    const vh = window.innerHeight || document.documentElement.clientHeight;
    const rawCenterX = rect.left + rect.width / 2;
    const rawCenterY = rect.top + rect.height / 2;
    const minX = Math.max(0, rawCenterX);
    const maxX = Math.max(0, vw - 1);
    const centerX = Math.min(maxX, minX);
    const minY = Math.max(0, rawCenterY);
    const maxY = Math.max(0, vh - 1);
    const centerY = Math.min(maxY, minY);
    const hit = deepElementFromPoint(centerX, centerY);
    return hit === el || el.contains(hit) || Boolean(hit && hit.contains(el));
  };

  const matchesContext = (el: Element, targetContext: string): boolean => {
    let matched = false;
    let current: Element | null = el.parentElement;
    let depth = 0;
    while (current && current !== document.body && depth < 6 && !matched) {
      const containerText = (current.textContent ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
      if (containerText.includes(targetContext)) {
        matched = true;
      }
      current = current.parentElement;
      depth += 1;
    }
    return matched;
  };

  const scoreCandidate = (
    el: Element,
    matches: Element[],
    targetText: string,
    targetContext: string,
    overlays: Element[],
  ): number => {
    const rawLabel = readLabelText(el);
    const label = rawLabel.toLowerCase();
    const wrapsMatch = matches.some((other) => other !== el && el.contains(other));
    const isInsideOverlay = overlays.some((overlay) => overlay === el || overlay.contains(el));
    const inViewport = isInViewport(el);
    const inForeground = inViewport ? isInForeground(el) : false;
    const hasContextMatch = targetContext ? matchesContext(el, targetContext) : true;
    const isNative = isNativeInteractive(el);
    const wrapperPenalty = wrapsMatch ? 100_000 : 0;
    const overlayPenalty = overlays.length > 0 && !isInsideOverlay ? 50_000 : 0;
    const occludedPenalty = inViewport && !inForeground ? 20_000 : 0;
    const contextPenalty = targetContext && !hasContextMatch ? 10_000 : 0;
    const viewportPenalty = !inViewport ? 2_000 : 0;
    const rolePenalty = isNative ? 0 : 1_000;
    const exactPenalty = label === targetText ? 0 : 100;
    const lengthPenalty = Math.min(label.length, 999);
    return (
      wrapperPenalty +
      overlayPenalty +
      occludedPenalty +
      contextPenalty +
      viewportPenalty +
      rolePenalty +
      exactPenalty +
      lengthPenalty
    );
  };

  const scrollTargetIfNeeded = (el: HTMLElement): void => {
    const rect = el.getBoundingClientRect();
    const viewportHeight = window.innerHeight || document.documentElement.clientHeight;
    const inViewport = rect.top >= 0 && rect.bottom <= viewportHeight;
    if (!inViewport) {
      el.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    }
  };

  const readTextSignature = (): string => {
    const bodyText = document.body ? (document.body.innerText ?? '') : '';
    const clean = bodyText.replace(/\s+/g, ' ').trim();
    const head = clean.slice(0, 120);
    const tail = clean.slice(-120);
    return `${clean.length}:${head}:${tail}`;
  };

  const resolveOverlayState = (
    beforeCount: number,
    afterCount: number,
  ): 'opened' | 'closed' | 'unchanged' => {
    let state: 'opened' | 'closed' | 'unchanged' = 'unchanged';
    if (afterCount > beforeCount) {
      state = 'opened';
    } else if (afterCount < beforeCount) {
      state = 'closed';
    }
    return state;
  };

  const candidates = collectCandidates();
  const targetText = (args.text ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
  const targetContext = (args.context ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
  const overlays = collectVisibleOverlays();
  const filtered = targetText
    ? candidates.filter((el) => readLabelText(el).toLowerCase().includes(targetText))
    : candidates;
  const ranked = [...filtered].sort((a, b) => {
    const scoreA = scoreCandidate(a, filtered, targetText, targetContext, overlays);
    const scoreB = scoreCandidate(b, filtered, targetText, targetContext, overlays);
    return scoreA - scoreB;
  });

  const upperBound = Math.max(0, ranked.length - 1);
  const pickedIndex =
    typeof args.index === 'number' && args.index >= 0 ? Math.min(args.index, upperBound) : 0;
  const target = ranked[pickedIndex];

  const executeAndSettle = (el: HTMLElement) => {
    const guardMs = args.assistedGuardMs ?? 1_000;
    const quietMs = args.settleQuietMs ?? 280;
    const maxMs = args.settleMaxMs ?? 750;
    const winState = window as unknown as Record<string, unknown>;
    const beforeUrl = window.location.href;
    const beforeCanonicalUrl = beforeUrl.split('#')[0] ?? beforeUrl;
    const beforeOverlayCount = overlays.length;
    const beforeTextSig = readTextSignature();
    const beforeScrollY = window.scrollY;
    const opensNewTab =
      el instanceof HTMLAnchorElement && el.target === '_blank' && Boolean(el.href);
    const matchedTagName = el.tagName.toLowerCase();
    const matchedText = readLabelText(el).slice(0, 120);
    const matchedSelector = describeElement(el);

    winState.__nhikoAssistedScrollUntil = Date.now() + guardMs;

    return new Promise<{
      clicked: boolean;
      tagName?: string;
      matchedText?: string;
      matchedSelector?: string;
      domChanged: boolean;
      overlayState: 'opened' | 'closed' | 'unchanged';
      urlChanged: boolean;
      navigationTriggered: boolean;
      opensNewTab: boolean;
      source: 'assisted';
      url: string;
      title: string;
      timestamp: number;
    }>((resolve) => {
      let settled = false;
      let mutationCount = 0;
      let navigationTriggered = false;
      let quietTimer = 0;
      let maxTimer = 0;

      const onBeforeUnload = (): void => {
        navigationTriggered = true;
        finalize();
      };

      const scheduleQuiet = (): void => {
        window.clearTimeout(quietTimer);
        quietTimer = window.setTimeout(finalize, quietMs);
      };

      const observer = new MutationObserver(() => {
        mutationCount += 1;
        scheduleQuiet();
      });

      const finalize = (): void => {
        if (!settled) {
          settled = true;
          observer.disconnect();
          window.clearTimeout(quietTimer);
          window.clearTimeout(maxTimer);
          window.removeEventListener('beforeunload', onBeforeUnload);
          window.removeEventListener('pagehide', onBeforeUnload);
          winState.__nhikoLastScrollY = window.scrollY;
          winState.__nhikoAssistedScrollUntil = Date.now() + guardMs;
          const afterUrl = window.location.href;
          const afterCanonicalUrl = afterUrl.split('#')[0] ?? afterUrl;
          const urlChanged = afterCanonicalUrl !== beforeCanonicalUrl;
          const afterOverlays = collectVisibleOverlays();
          const overlayState = resolveOverlayState(beforeOverlayCount, afterOverlays.length);
          const afterTextSig = readTextSignature();
          const scrollDelta = Math.abs(window.scrollY - beforeScrollY);
          const domChanged =
            mutationCount > 0 ||
            urlChanged ||
            overlayState !== 'unchanged' ||
            afterTextSig !== beforeTextSig ||
            scrollDelta > 10;
          resolve({
            clicked: true,
            tagName: matchedTagName,
            matchedText,
            matchedSelector,
            domChanged,
            overlayState,
            urlChanged,
            navigationTriggered,
            opensNewTab,
            source: 'assisted',
            url: afterUrl,
            title: document.title || '',
            timestamp: Date.now(),
          });
        }
      };

      const rootTarget = document.documentElement ?? document.body;
      if (rootTarget) {
        observer.observe(rootTarget, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: [
            'class',
            'style',
            'open',
            'hidden',
            'aria-hidden',
            'aria-expanded',
            'aria-modal',
          ],
        });
      }
      window.addEventListener('beforeunload', onBeforeUnload, { once: true });
      window.addEventListener('pagehide', onBeforeUnload, { once: true });
      scrollTargetIfNeeded(el);
      el.click();
      quietTimer = window.setTimeout(finalize, quietMs);
      maxTimer = window.setTimeout(finalize, maxMs);
    });
  };

  return target instanceof HTMLElement
    ? executeAndSettle(target)
    : Promise.resolve({
        clicked: false,
        tagName: undefined as string | undefined,
        matchedText: undefined as string | undefined,
        matchedSelector: undefined as string | undefined,
        domChanged: false,
        overlayState: 'unchanged' as const,
        urlChanged: false,
        navigationTriggered: false,
        opensNewTab: false,
        source: 'assisted' as const,
        url: window.location.href,
        title: document.title || '',
        timestamp: Date.now(),
      });
}

export function pageScrollScript(args: PageScrollScriptArgs) {
  const findLargestScrollable = (): HTMLElement | null => {
    const nodeList = document.querySelectorAll('*');
    const all = Array.from(nodeList);
    let best: HTMLElement | null = null;
    let bestOverflow = 20;
    for (const node of all) {
      const htmlNode = node instanceof HTMLElement ? node : null;
      const style = htmlNode ? window.getComputedStyle(htmlNode) : null;
      const canScroll = style ? style.overflowY === 'auto' || style.overflowY === 'scroll' : false;
      const overflow = htmlNode && canScroll ? htmlNode.scrollHeight - htmlNode.clientHeight : 0;
      if (htmlNode && overflow > bestOverflow) {
        best = htmlNode;
        bestOverflow = overflow;
      }
    }
    return best;
  };

  const computeTargetOffset = (currentPos: number, maxVal: number): number => {
    const delta = args.direction === 'up' ? -args.amount : args.amount;
    let targetPos = currentPos + delta;
    switch (args.direction) {
      case 'top':
        targetPos = 0;
        break;
      case 'bottom':
        targetPos = maxVal;
        break;
      default:
        break;
    }
    const capped = Math.min(maxVal, targetPos);
    return Math.max(0, capped);
  };

  const selected = args.selector ? document.querySelector(args.selector) : null;
  const selectedScrollable =
    selected instanceof HTMLElement && selected.scrollHeight > selected.clientHeight + 20
      ? selected
      : null;
  const docMaxScrollY = Math.max(
    0,
    document.documentElement.scrollHeight - window.innerHeight,
  );
  const container =
    selectedScrollable ?? (docMaxScrollY <= 0 ? findLargestScrollable() : null);

  const settleMs = args.settleMs ?? 380;
  const guardMs = args.assistedGuardMs ?? 1_000;
  const maxScrollY = container
    ? Math.max(0, container.scrollHeight - container.clientHeight)
    : docMaxScrollY;
  const currentPos = container ? container.scrollTop : window.scrollY;
  const initialX = container ? container.scrollLeft : window.scrollX;
  const clampedTarget = computeTargetOffset(currentPos, maxScrollY);
  const winState = window as unknown as Record<string, unknown>;
  winState.__nhikoAssistedScrollUntil = Date.now() + guardMs;

  if (container) {
    container.scrollTo({
      top: clampedTarget,
      behavior: args.behavior,
    });
  } else {
    window.scrollTo({
      top: clampedTarget,
      behavior: args.behavior,
    });
  }

  const targetElement: EventTarget = container ?? window;
  return new Promise<{
    scrolled: boolean;
    direction: PageScrollScriptArgs['direction'];
    amount: number;
    scrollX: number;
    scrollY: number;
    maxScrollY: number;
    domChanged: boolean;
    overlayState: 'unchanged';
    urlChanged: boolean;
    url: string;
    title: string;
    source: 'assisted';
    timestamp: number;
  }>((resolve) => {
    let settled = false;
    let timerId = 0;
    const onScrollEnd = (): void => {
      finalize();
    };
    const finalize = (): void => {
      if (!settled) {
        settled = true;
        window.clearTimeout(timerId);
        targetElement.removeEventListener('scrollend', onScrollEnd);
        const finalX = container ? container.scrollLeft : window.scrollX;
        const finalY = container ? container.scrollTop : window.scrollY;
        const deltaY = Math.abs(finalY - currentPos);
        const deltaX = Math.abs(finalX - initialX);
        const domChanged = deltaY > 2 || deltaX > 2;
        const guardNow = Date.now() + guardMs;
        winState.__nhikoLastScrollY = finalY;
        winState.__nhikoAssistedScrollUntil = guardNow;
        resolve({
          scrolled: true,
          direction: args.direction,
          amount: args.amount,
          scrollX: finalX,
          scrollY: finalY,
          maxScrollY,
          domChanged,
          overlayState: 'unchanged',
          urlChanged: false,
          url: window.location.href,
          title: document.title,
          source: 'assisted',
          timestamp: Date.now(),
        });
      }
    };
    targetElement.addEventListener('scrollend', onScrollEnd, { once: true });
    timerId = window.setTimeout(finalize, settleMs);
  });
}

export function pageObserveUserScrollScript(args: PageObserveUserScrollScriptArgs): {
  installed: boolean;
} {
  const winState = window as unknown as Record<string, unknown>;
  const alreadyInstalled = Boolean(winState.__nhikoUserScrollObserverInstalled);
  const lastPositions = new WeakMap<object, number>();
  let debounceTimer = 0;

  const readScrollMetrics = (target: EventTarget | null) => {
    const isElementContainer =
      target instanceof HTMLElement &&
      target !== document.documentElement &&
      target !== document.body;
    const sourceObj: object = isElementContainer ? (target as HTMLElement) : window;
    const currentY = isElementContainer ? (target as HTMLElement).scrollTop : window.scrollY;
    const maxY = isElementContainer
      ? Math.max(0, (target as HTMLElement).scrollHeight - (target as HTMLElement).clientHeight)
      : Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    return { sourceObj, currentY, maxY };
  };

  const emitScrollSignal = (metrics: {
    sourceObj: object;
    currentY: number;
    maxY: number;
  }): void => {
    const assistedUntil = Number(winState.__nhikoAssistedScrollUntil ?? 0);
    const prevY = lastPositions.get(metrics.sourceObj) ?? 0;
    const deltaY = metrics.currentY - prevY;
    const sessionStorage = (
      globalThis as unknown as {
        chrome?: { storage?: { session?: { set: (items: Record<string, unknown>) => Promise<void> } } };
      }
    ).chrome?.storage?.session;
    const shouldEmit = Boolean(
      sessionStorage &&
        Date.now() >= assistedUntil &&
        Math.abs(deltaY) >= args.minDeltaPx,
    );
    if (shouldEmit && sessionStorage) {
      lastPositions.set(metrics.sourceObj, metrics.currentY);
      const direction: 'up' | 'down' = deltaY >= 0 ? 'down' : 'up';
      const now = Date.now();
      const envelope = {
        event: args.eventName,
        key: args.storageKey,
        value: {
          url: window.location.href,
          title: document.title,
          direction,
          scrollY: Math.round(metrics.currentY),
          maxScrollY: Math.round(metrics.maxY),
          deltaY: Math.round(deltaY),
          timestamp: now,
        },
        writerId: 'page-scroll-observer',
        timestamp: now,
      };
      void sessionStorage.set({ [args.storageKey]: envelope }).catch(() => {});
    }
  };

  const onScroll = (evt: Event): void => {
    window.clearTimeout(debounceTimer);
    const metrics = readScrollMetrics(evt.target);
    const assistedUntil = Number(winState.__nhikoAssistedScrollUntil ?? 0);
    if (Date.now() < assistedUntil) {
      lastPositions.set(metrics.sourceObj, metrics.currentY);
    } else {
      debounceTimer = window.setTimeout(() => {
        emitScrollSignal(metrics);
      }, args.debounceMs);
    }
  };

  if (!alreadyInstalled) {
    winState.__nhikoUserScrollObserverInstalled = true;
    lastPositions.set(window, Number(winState.__nhikoLastScrollY ?? window.scrollY));
    document.addEventListener('scroll', onScroll, { passive: true, capture: true });
  }

  return { installed: !alreadyInstalled };
}

export function pagePressKeyScript(args: PagePressKeyScriptArgs) {
  const findLargestVisibleImageSrc = (): string => {
    const imgs = Array.from(document.querySelectorAll('img'));
    let bestSrc = '';
    let bestArea = 0;
    for (const img of imgs) {
      const rect = img.getBoundingClientRect();
      const area = rect.width * rect.height;
      const candidateSrc = img.currentSrc || img.src || '';
      if (area > bestArea && rect.width > 120 && rect.height > 120 && candidateSrc) {
        bestArea = area;
        bestSrc = candidateSrc;
      }
    }
    return bestSrc;
  };

  const findStructuralCarouselButton = (key: string): HTMLElement | null => {
    let selector = '';
    if (key === 'ArrowRight') {
      selector =
        '[class*="next" i], [class*="arrow-right" i], [class*="chevron-right" i], [data-testid*="next" i], [rel="next"]';
    } else if (key === 'ArrowLeft') {
      selector =
        '[class*="prev" i], [class*="arrow-left" i], [class*="chevron-left" i], [data-testid*="prev" i], [rel="prev"]';
    }
    const candidates = selector ? Array.from(document.querySelectorAll(selector)) : [];
    const visible = candidates.find((el): el is HTMLElement => {
      const htmlEl = el instanceof HTMLElement ? el : null;
      const rect = htmlEl ? htmlEl.getBoundingClientRect() : null;
      const style = htmlEl ? window.getComputedStyle(htmlEl) : null;
      return Boolean(
        htmlEl &&
          rect &&
          style &&
          style.display !== 'none' &&
          style.visibility !== 'hidden' &&
          rect.width > 0 &&
          rect.height > 0,
      );
    });
    return visible ?? null;
  };

  const countVisibleOverlays = (): number => {
    const overlaySelector =
      'dialog[open], [role="dialog"], [role="alertdialog"], [aria-modal="true"], [class*="modal" i], [id*="modal" i], [class*="popup" i]';
    const nodes = Array.from(document.querySelectorAll(overlaySelector));
    const visible = nodes.filter((node) => {
      const style = window.getComputedStyle(node);
      const rect = node.getBoundingClientRect();
      const isRoot = node === document.body || node === document.documentElement;
      return (
        !isRoot &&
        style.display !== 'none' &&
        style.visibility !== 'hidden' &&
        style.opacity !== '0' &&
        rect.width >= 160 &&
        rect.height >= 100
      );
    });
    return visible.length;
  };

  const readTextSignature = (): string => {
    const bodyText = document.body ? (document.body.innerText ?? '') : '';
    const clean = bodyText.replace(/\s+/g, ' ').trim();
    const head = clean.slice(0, 120);
    const tail = clean.slice(-120);
    return `${clean.length}:${head}:${tail}`;
  };

  const resolveOverlayState = (
    beforeCount: number,
    afterCount: number,
  ): 'opened' | 'closed' | 'unchanged' => {
    let state: 'opened' | 'closed' | 'unchanged' = 'unchanged';
    if (afterCount > beforeCount) {
      state = 'opened';
    } else if (afterCount < beforeCount) {
      state = 'closed';
    }
    return state;
  };

  const beforeUrl = window.location.href;
  const beforeCanonicalUrl = beforeUrl.split('#')[0] ?? beforeUrl;
  const beforeImgSrc = findLargestVisibleImageSrc();
  const beforeOverlayCount = countVisibleOverlays();
  const beforeTextSig = readTextSignature();
  const dispatchTarget: EventTarget = document.activeElement ?? document.body ?? document;
  const count = Math.min(10, Math.max(1, args.repeat || 1));
  const settleMs = args.settleMs ?? 300;
  const guardMs = args.assistedGuardMs ?? 1_000;
  const winState = window as unknown as Record<string, unknown>;
  winState.__nhikoAssistedScrollUntil = Date.now() + guardMs;

  let mutationCount = 0;
  const observer = new MutationObserver(() => {
    mutationCount += 1;
  });
  const rootTarget = document.documentElement ?? document.body;
  if (rootTarget) {
    observer.observe(rootTarget, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class', 'style', 'open', 'hidden', 'aria-hidden', 'aria-expanded', 'aria-modal', 'src'],
    });
  }

  for (let i = 0; i < count; i += 1) {
    const keyDownEvt = new KeyboardEvent('keydown', {
      key: args.key,
      code: args.key,
      bubbles: true,
      cancelable: true,
    });
    const keyUpEvt = new KeyboardEvent('keyup', {
      key: args.key,
      code: args.key,
      bubbles: true,
      cancelable: true,
    });
    dispatchTarget.dispatchEvent(keyDownEvt);
    dispatchTarget.dispatchEvent(keyUpEvt);
  }

  return new Promise<{
    pressed: boolean;
    key: string;
    repeat: number;
    domChanged: boolean;
    overlayState: 'opened' | 'closed' | 'unchanged';
    urlChanged: boolean;
    url: string;
    title: string;
    source: 'assisted';
    timestamp: number;
  }>((resolve) => {
    const isDirectional = args.key === 'ArrowRight' || args.key === 'ArrowLeft';
    const clickCheckDelayMs = isDirectional ? 120 : settleMs;
    const remainingSettleMs = isDirectional ? Math.max(100, settleMs - 120) : 0;

    window.setTimeout(() => {
      const stillSameView =
        window.location.href === beforeUrl && findLargestVisibleImageSrc() === beforeImgSrc;
      const fallbackBtn =
        isDirectional && stillSameView ? findStructuralCarouselButton(args.key) : null;
      if (fallbackBtn) {
        for (let i = 0; i < count; i += 1) {
          fallbackBtn.click();
        }
      }
      window.setTimeout(() => {
        observer.disconnect();
        winState.__nhikoLastScrollY = window.scrollY;
        winState.__nhikoAssistedScrollUntil = Date.now() + guardMs;
        const afterUrl = window.location.href;
        const afterCanonicalUrl = afterUrl.split('#')[0] ?? afterUrl;
        const urlChanged = afterCanonicalUrl !== beforeCanonicalUrl;
        const afterOverlayCount = countVisibleOverlays();
        const overlayState = resolveOverlayState(beforeOverlayCount, afterOverlayCount);
        const afterImgSrc = findLargestVisibleImageSrc();
        const afterTextSig = readTextSignature();
        const domChanged =
          mutationCount > 0 ||
          urlChanged ||
          overlayState !== 'unchanged' ||
          afterImgSrc !== beforeImgSrc ||
          afterTextSig !== beforeTextSig;
        resolve({
          pressed: true,
          key: args.key,
          repeat: count,
          domChanged,
          overlayState,
          urlChanged,
          url: afterUrl,
          title: document.title,
          source: 'assisted',
          timestamp: Date.now(),
        });
      }, remainingSettleMs);
    }, clickCheckDelayMs);
  });
}

export function pageFillScript(args: PageFillScriptArgs) {
  const describeElement = (el: Element): string => {
    let result = el.tagName.toLowerCase();
    const idAttr = el.getAttribute('id');
    const nameAttr = el.getAttribute('name');
    if (idAttr) {
      result = `#${CSS.escape(idAttr)}`;
    } else if (nameAttr) {
      result = `${result}[name="${nameAttr.replace(/"/g, '\\"')}"]`;
    }
    return result;
  };

  const setNativeValue = (el: HTMLInputElement | HTMLTextAreaElement, val: string): void => {
    const proto =
      el instanceof HTMLTextAreaElement
        ? HTMLTextAreaElement.prototype
        : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
    if (setter) {
      setter.call(el, val);
    } else {
      el.value = val;
    }
  };

  const findLabelText = (el: Element): string => {
    const idAttr = el.getAttribute('id');
    let labelText = '';
    if (idAttr) {
      const labelNode = document.querySelector(`label[for="${CSS.escape(idAttr)}"]`);
      labelText = (labelNode?.textContent ?? '').trim();
    }
    if (!labelText) {
      const parentLabel = el.closest('label');
      labelText = (parentLabel?.textContent ?? '').trim();
    }
    const aria = (el.getAttribute('aria-label') ?? '').trim();
    return labelText || aria;
  };

  const findTarget = (
    root: ParentNode,
    spec: PageFillScriptFieldArgs,
  ): HTMLInputElement | HTMLTextAreaElement | null => {
    let target: Element | null = null;
    if (spec.selector) {
      target = root.querySelector(spec.selector);
    } else if (spec.name) {
      target = root.querySelector(`[name="${CSS.escape(spec.name)}"]`);
    }
    if (!target) {
      const candidates = Array.from(root.querySelectorAll('input, textarea'));
      const wantLabel = (spec.label ?? '').toLowerCase().trim();
      const wantPlaceholder = (spec.placeholder ?? '').toLowerCase().trim();
      target =
        candidates.find((el) => {
          const ph = (el.getAttribute('placeholder') ?? '').toLowerCase();
          const lb = findLabelText(el).toLowerCase();
          const matchLabel = wantLabel ? lb.includes(wantLabel) : false;
          const matchPlaceholder = wantPlaceholder ? ph.includes(wantPlaceholder) : false;
          return matchLabel || matchPlaceholder;
        }) ?? null;
    }
    return target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement
      ? target
      : null;
  };

  const applyFieldValue = (
    target: HTMLInputElement | HTMLTextAreaElement,
    spec: PageFillScriptFieldArgs,
  ): void => {
    target.focus();
    const isToggle =
      target instanceof HTMLInputElement &&
      (target.type === 'checkbox' || target.type === 'radio') &&
      typeof spec.checked === 'boolean';
    if (isToggle) {
      target.checked = Boolean(spec.checked);
    } else {
      const nextVal = spec.value ?? '';
      const shouldClear = spec.clearFirst !== false;
      const finalVal = shouldClear ? nextVal : `${target.value}${nextVal}`;
      setNativeValue(target, finalVal);
    }
    const inputEvt = new Event('input', { bubbles: true });
    const changeEvt = new Event('change', { bubbles: true });
    target.dispatchEvent(inputEvt);
    target.dispatchEvent(changeEvt);
  };

  const fillSingleField = (
    rootNode: ParentNode,
    spec: PageFillScriptFieldArgs,
  ): {
    outcome: {
      selector?: string;
      label?: string;
      name?: string;
      filled: boolean;
      value?: string;
      reason?: string;
    };
    form: HTMLFormElement | null;
  } => {
    const target = findTarget(rootNode, spec);
    let outcome: {
      selector?: string;
      label?: string;
      name?: string;
      filled: boolean;
      value?: string;
      reason?: string;
    };
    let form: HTMLFormElement | null = null;
    if (target) {
      applyFieldValue(target, spec);
      form = target.form ?? null;
      outcome = {
        selector: describeElement(target),
        ...(spec.label ? { label: spec.label } : {}),
        ...(spec.name ? { name: spec.name } : {}),
        filled: true,
        value: target.value,
      };
    } else {
      outcome = {
        ...(spec.selector ? { selector: spec.selector } : {}),
        ...(spec.label ? { label: spec.label } : {}),
        ...(spec.name ? { name: spec.name } : {}),
        filled: false,
        reason: 'Target field not found',
      };
    }
    return { outcome, form };
  };

  const countVisibleOverlays = (): number => {
    const overlaySelector =
      'dialog[open], [role="dialog"], [role="alertdialog"], [aria-modal="true"], [class*="modal" i], [id*="modal" i], [class*="popup" i]';
    const nodes = Array.from(document.querySelectorAll(overlaySelector));
    const visible = nodes.filter((node) => {
      const style = window.getComputedStyle(node);
      const rect = node.getBoundingClientRect();
      const isRoot = node === document.body || node === document.documentElement;
      return (
        !isRoot &&
        style.display !== 'none' &&
        style.visibility !== 'hidden' &&
        style.opacity !== '0' &&
        rect.width >= 160 &&
        rect.height >= 100
      );
    });
    return visible.length;
  };

  const resolveOverlayState = (
    beforeCount: number,
    afterCount: number,
  ): 'opened' | 'closed' | 'unchanged' => {
    let state: 'opened' | 'closed' | 'unchanged' = 'unchanged';
    if (afterCount > beforeCount) {
      state = 'opened';
    } else if (afterCount < beforeCount) {
      state = 'closed';
    }
    return state;
  };

  const guardMs = args.assistedGuardMs ?? 1_000;
  const quietMs = args.settleQuietMs ?? 280;
  const maxMs = args.settleMaxMs ?? 750;
  const winState = window as unknown as Record<string, unknown>;
  winState.__nhikoAssistedScrollUntil = Date.now() + guardMs;
  const beforeUrl = window.location.href;
  const beforeCanonicalUrl = beforeUrl.split('#')[0] ?? beforeUrl;
  const beforeOverlayCount = countVisibleOverlays();

  const root: ParentNode =
    (args.formSelector ? document.querySelector(args.formSelector) : null) ?? document;
  const fieldSpecs: PageFillScriptFieldArgs[] =
    args.fields && args.fields.length > 0
      ? args.fields
      : [
          {
            selector: args.selector,
            label: args.label,
            placeholder: args.placeholder,
            value: args.value,
            checked: args.checked,
            clearFirst: args.clearFirst,
          },
        ];

  const outcomes: Array<{
    selector?: string;
    label?: string;
    name?: string;
    filled: boolean;
    value?: string;
    reason?: string;
  }> = [];
  let lastForm: HTMLFormElement | null = null;

  let mutationCount = 0;
  let navigationTriggered = false;
  const observer = new MutationObserver(() => {
    mutationCount += 1;
  });
  const docRoot = document.documentElement ?? document.body;
  if (docRoot) {
    observer.observe(docRoot, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class', 'style', 'open', 'hidden', 'aria-hidden', 'aria-expanded', 'aria-modal'],
    });
  }

  for (const spec of fieldSpecs) {
    const step = fillSingleField(root, spec);
    if (step.form) {
      lastForm = step.form;
    }
    outcomes.push(step.outcome);
  }

  let submitted = false;
  if (args.submit && lastForm) {
    lastForm.requestSubmit();
    submitted = true;
  }

  const filledCount = outcomes.filter((item) => item.filled).length;
  const settleAndResolve = () =>
    new Promise<{
      filled: boolean;
      filledCount: number;
      totalRequested: number;
      submitted: boolean;
      outcomes: typeof outcomes;
      domChanged: boolean;
      overlayState: 'opened' | 'closed' | 'unchanged';
      urlChanged: boolean;
      navigationTriggered: boolean;
      source: 'assisted';
      url: string;
      title: string;
      timestamp: number;
    }>((resolve) => {
      let settled = false;
      let quietTimer = 0;
      let maxTimer = 0;

      const onBeforeUnload = (): void => {
        navigationTriggered = true;
        finalize();
      };

      const scheduleQuiet = (): void => {
        window.clearTimeout(quietTimer);
        quietTimer = window.setTimeout(finalize, quietMs);
      };

      const bounceObserver = new MutationObserver(() => {
        mutationCount += 1;
        scheduleQuiet();
      });

      const finalize = (): void => {
        if (!settled) {
          settled = true;
          observer.disconnect();
          bounceObserver.disconnect();
          window.clearTimeout(quietTimer);
          window.clearTimeout(maxTimer);
          window.removeEventListener('beforeunload', onBeforeUnload);
          window.removeEventListener('pagehide', onBeforeUnload);
          winState.__nhikoLastScrollY = window.scrollY;
          winState.__nhikoAssistedScrollUntil = Date.now() + guardMs;
          const afterUrl = window.location.href;
          const afterCanonicalUrl = afterUrl.split('#')[0] ?? afterUrl;
          const urlChanged = afterCanonicalUrl !== beforeCanonicalUrl;
          const afterOverlayCount = countVisibleOverlays();
          const overlayState = resolveOverlayState(beforeOverlayCount, afterOverlayCount);
          const domChanged =
            filledCount > 0 || mutationCount > 0 || urlChanged || overlayState !== 'unchanged';
          resolve({
            filled: filledCount > 0,
            filledCount,
            totalRequested: fieldSpecs.length,
            submitted,
            outcomes,
            domChanged,
            overlayState,
            urlChanged,
            navigationTriggered,
            source: 'assisted',
            url: afterUrl,
            title: document.title || '',
            timestamp: Date.now(),
          });
        }
      };

      if (docRoot) {
        bounceObserver.observe(docRoot, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ['class', 'style', 'open', 'hidden', 'aria-hidden', 'aria-expanded', 'aria-modal'],
        });
      }
      window.addEventListener('beforeunload', onBeforeUnload, { once: true });
      window.addEventListener('pagehide', onBeforeUnload, { once: true });
      quietTimer = window.setTimeout(finalize, quietMs);
      maxTimer = window.setTimeout(finalize, maxMs);
    });

  let immediateResult: Promise<{
    filled: boolean;
    filledCount: number;
    totalRequested: number;
    submitted: boolean;
    outcomes: typeof outcomes;
    domChanged: boolean;
    overlayState: 'opened' | 'closed' | 'unchanged';
    urlChanged: boolean;
    navigationTriggered: boolean;
    source: 'assisted';
    url: string;
    title: string;
    timestamp: number;
  }>;
  if (filledCount > 0) {
    immediateResult = settleAndResolve();
  } else {
    observer.disconnect();
    immediateResult = Promise.resolve({
      filled: false,
      filledCount: 0,
      totalRequested: fieldSpecs.length,
      submitted,
      outcomes,
      domChanged: false,
      overlayState: 'unchanged',
      urlChanged: false,
      navigationTriggered: false,
      source: 'assisted',
      url: window.location.href,
      title: document.title || '',
      timestamp: Date.now(),
    });
  }
  return immediateResult;
}

export function pageSelectScript(args: PageSelectScriptArgs) {
  const describeElement = (el: Element): string => {
    const idAttr = el.getAttribute('id');
    let result = el.tagName.toLowerCase();
    if (idAttr) {
      result = `#${CSS.escape(idAttr)}`;
    }
    return result;
  };

  const findSelectTarget = (): HTMLElement | null => {
    let found: Element | null = args.selector ? document.querySelector(args.selector) : null;
    if (!found && args.label) {
      const want = args.label.toLowerCase().trim();
      const nodeList = document.querySelectorAll('select, [role="combobox"], [role="listbox"]');
      const candidates = Array.from(nodeList);
      found =
        candidates.find((el) => {
          const aria = (el.getAttribute('aria-label') ?? '').toLowerCase();
          const parentText = (el.closest('label')?.textContent ?? '').toLowerCase();
          return aria.includes(want) || parentText.includes(want);
        }) ?? null;
    }
    return found instanceof HTMLElement ? found : null;
  };

  const selectNativeOption = (
    selectEl: HTMLSelectElement,
  ): { selected: boolean; selectedValue?: string; selectedText?: string } => {
    const options = Array.from(selectEl.options);
    let chosen: HTMLOptionElement | undefined;
    if (args.value !== undefined) {
      chosen = options.find((opt) => opt.value === args.value);
    } else if (args.optionText) {
      const want = args.optionText.toLowerCase().trim();
      chosen = options.find((opt) => (opt.textContent ?? '').toLowerCase().includes(want));
    } else if (typeof args.optionIndex === 'number') {
      chosen = options[args.optionIndex];
    }
    let outcome: { selected: boolean; selectedValue?: string; selectedText?: string } = {
      selected: false,
    };
    if (chosen) {
      selectEl.value = chosen.value;
      const inputEvt = new Event('input', { bubbles: true });
      const changeEvt = new Event('change', { bubbles: true });
      selectEl.dispatchEvent(inputEvt);
      selectEl.dispatchEvent(changeEvt);
      outcome = {
        selected: true,
        selectedValue: chosen.value,
        selectedText: (chosen.textContent ?? '').trim(),
      };
    }
    return outcome;
  };

  const selectAriaOption = (
    ariaEl: HTMLElement,
  ): { selected: boolean; selectedValue?: string; selectedText?: string } => {
    ariaEl.click();
    const ariaNodeList = document.querySelectorAll('[role="option"]');
    const ariaOptions = Array.from(ariaNodeList);
    let chosenAria: Element | undefined;
    if (args.optionText) {
      const want = args.optionText.toLowerCase().trim();
      chosenAria = ariaOptions.find((opt) => (opt.textContent ?? '').toLowerCase().includes(want));
    } else if (typeof args.optionIndex === 'number') {
      chosenAria = ariaOptions[args.optionIndex];
    }
    let outcome: { selected: boolean; selectedValue?: string; selectedText?: string } = {
      selected: false,
    };
    if (chosenAria instanceof HTMLElement) {
      chosenAria.click();
      const text = (chosenAria.textContent ?? '').trim();
      outcome = {
        selected: true,
        selectedText: text,
        selectedValue: chosenAria.getAttribute('data-value') ?? text,
      };
    }
    return outcome;
  };

  const countVisibleOverlays = (): number => {
    const overlaySelector =
      'dialog[open], [role="dialog"], [role="alertdialog"], [aria-modal="true"], [class*="modal" i], [id*="modal" i], [class*="popup" i]';
    const nodes = Array.from(document.querySelectorAll(overlaySelector));
    const visible = nodes.filter((node) => {
      const style = window.getComputedStyle(node);
      const rect = node.getBoundingClientRect();
      const isRoot = node === document.body || node === document.documentElement;
      return (
        !isRoot &&
        style.display !== 'none' &&
        style.visibility !== 'hidden' &&
        style.opacity !== '0' &&
        rect.width >= 160 &&
        rect.height >= 100
      );
    });
    return visible.length;
  };

  const resolveOverlayState = (
    beforeCount: number,
    afterCount: number,
  ): 'opened' | 'closed' | 'unchanged' => {
    let state: 'opened' | 'closed' | 'unchanged' = 'unchanged';
    if (afterCount > beforeCount) {
      state = 'opened';
    } else if (afterCount < beforeCount) {
      state = 'closed';
    }
    return state;
  };

  const guardMs = args.assistedGuardMs ?? 1_000;
  const quietMs = args.settleQuietMs ?? 280;
  const maxMs = args.settleMaxMs ?? 750;
  const winState = window as unknown as Record<string, unknown>;
  winState.__nhikoAssistedScrollUntil = Date.now() + guardMs;
  const beforeUrl = window.location.href;
  const beforeCanonicalUrl = beforeUrl.split('#')[0] ?? beforeUrl;
  const beforeOverlayCount = countVisibleOverlays();

  const target = findSelectTarget();
  const matchedSelector = target ? describeElement(target) : undefined;
  let selection: { selected: boolean; selectedValue?: string; selectedText?: string } = {
    selected: false,
  };

  if (target instanceof HTMLSelectElement) {
    selection = selectNativeOption(target);
  } else if (target) {
    selection = selectAriaOption(target);
  }

  const settleAndResolve = () =>
    new Promise<{
      selected: boolean;
      selectedValue?: string;
      selectedText?: string;
      selector?: string;
      domChanged: boolean;
      overlayState: 'opened' | 'closed' | 'unchanged';
      urlChanged: boolean;
      navigationTriggered: boolean;
      source: 'assisted';
      url: string;
      title: string;
      timestamp: number;
    }>((resolve) => {
      let settled = false;
      let mutationCount = 0;
      let navigationTriggered = false;
      let quietTimer = 0;
      let maxTimer = 0;

      const onBeforeUnload = (): void => {
        navigationTriggered = true;
        finalize();
      };

      const scheduleQuiet = (): void => {
        window.clearTimeout(quietTimer);
        quietTimer = window.setTimeout(finalize, quietMs);
      };

      const observer = new MutationObserver(() => {
        mutationCount += 1;
        scheduleQuiet();
      });

      const finalize = (): void => {
        if (!settled) {
          settled = true;
          observer.disconnect();
          window.clearTimeout(quietTimer);
          window.clearTimeout(maxTimer);
          window.removeEventListener('beforeunload', onBeforeUnload);
          window.removeEventListener('pagehide', onBeforeUnload);
          winState.__nhikoLastScrollY = window.scrollY;
          winState.__nhikoAssistedScrollUntil = Date.now() + guardMs;
          const afterUrl = window.location.href;
          const afterCanonicalUrl = afterUrl.split('#')[0] ?? afterUrl;
          const urlChanged = afterCanonicalUrl !== beforeCanonicalUrl;
          const afterOverlayCount = countVisibleOverlays();
          const overlayState = resolveOverlayState(beforeOverlayCount, afterOverlayCount);
          const domChanged =
            mutationCount > 0 || urlChanged || overlayState !== 'unchanged' || selection.selected;
          resolve({
            selected: selection.selected,
            ...(selection.selectedValue !== undefined ? { selectedValue: selection.selectedValue } : {}),
            ...(selection.selectedText !== undefined ? { selectedText: selection.selectedText } : {}),
            ...(matchedSelector ? { selector: matchedSelector } : {}),
            domChanged,
            overlayState,
            urlChanged,
            navigationTriggered,
            source: 'assisted',
            url: afterUrl,
            title: document.title || '',
            timestamp: Date.now(),
          });
        }
      };

      const docRoot = document.documentElement ?? document.body;
      if (docRoot) {
        observer.observe(docRoot, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ['class', 'style', 'open', 'hidden', 'aria-hidden', 'aria-expanded', 'aria-modal'],
        });
      }
      window.addEventListener('beforeunload', onBeforeUnload, { once: true });
      window.addEventListener('pagehide', onBeforeUnload, { once: true });
      quietTimer = window.setTimeout(finalize, quietMs);
      maxTimer = window.setTimeout(finalize, maxMs);
    });

  return selection.selected
    ? settleAndResolve()
    : Promise.resolve({
        selected: false,
        ...(selection.selectedValue !== undefined ? { selectedValue: selection.selectedValue } : {}),
        ...(selection.selectedText !== undefined ? { selectedText: selection.selectedText } : {}),
        ...(matchedSelector ? { selector: matchedSelector } : {}),
        domChanged: false,
        overlayState: 'unchanged' as const,
        urlChanged: false,
        navigationTriggered: false,
        source: 'assisted' as const,
        url: window.location.href,
        title: document.title || '',
        timestamp: Date.now(),
      });
}

export function pageReadFormScript(args: PageReadFormScriptArgs) {
  const describeElement = (el: Element, fallbackIdx: number): string => {
    const idAttr = el.getAttribute('id');
    const nameAttr = el.getAttribute('name');
    let result = `${el.tagName.toLowerCase()}:nth-of-type(${fallbackIdx + 1})`;
    if (idAttr) {
      result = `#${CSS.escape(idAttr)}`;
    } else if (nameAttr) {
      result = `${el.tagName.toLowerCase()}[name="${nameAttr.replace(/"/g, '\\"')}"]`;
    }
    return result;
  };

  const resolveFieldLabel = (el: Element): string | undefined => {
    const idAttr = el.getAttribute('id');
    let text = '';
    if (idAttr) {
      text = (document.querySelector(`label[for="${CSS.escape(idAttr)}"]`)?.textContent ?? '').trim();
    }
    if (!text) {
      text = (el.closest('label')?.textContent ?? '').trim();
    }
    if (!text) {
      text = (el.getAttribute('aria-label') ?? '').trim();
    }
    return text || undefined;
  };

  const formNodes = Array.from(
    document.querySelectorAll(args.selector || 'form'),
  ).slice(0, args.limit);

  let totalFields = 0;
  const forms = formNodes.map((formEl, formIdx) => {
    const controls = Array.from(formEl.querySelectorAll('input, select, textarea')).slice(0, args.limit);
    totalFields += controls.length;
    const fields = controls.map((ctrl, fieldIdx) => {
      const selector = describeElement(ctrl, fieldIdx);
      const tag = ctrl.tagName.toLowerCase();
      const type = ctrl.getAttribute('type') ?? tag;
      const name = ctrl.getAttribute('name') ?? undefined;
      const id = ctrl.getAttribute('id') ?? undefined;
      const label = resolveFieldLabel(ctrl);
      const placeholder = ctrl.getAttribute('placeholder') ?? undefined;
      const value =
        ctrl instanceof HTMLInputElement ||
        ctrl instanceof HTMLTextAreaElement ||
        ctrl instanceof HTMLSelectElement
          ? ctrl.value
          : undefined;
      const required = ctrl.hasAttribute('required');
      const disabled = ctrl.hasAttribute('disabled');
      const options =
        ctrl instanceof HTMLSelectElement
          ? Array.from(ctrl.options).map((opt) => ({
              value: opt.value,
              text: (opt.textContent ?? '').trim(),
            }))
          : undefined;

      return {
        selector,
        tag,
        type,
        ...(name ? { name } : {}),
        ...(id ? { id } : {}),
        ...(label ? { label } : {}),
        ...(placeholder ? { placeholder } : {}),
        ...(value !== undefined ? { value } : {}),
        ...(required ? { required } : {}),
        ...(disabled ? { disabled } : {}),
        ...(options ? { options } : {}),
      };
    });

    const idAttr = formEl.getAttribute('id') ?? undefined;
    const nameAttr = formEl.getAttribute('name') ?? undefined;
    const actionAttr = formEl.getAttribute('action') ?? undefined;
    const methodAttr = formEl.getAttribute('method') ?? undefined;
    return {
      selector: describeElement(formEl, formIdx),
      ...(idAttr ? { id: idAttr } : {}),
      ...(nameAttr ? { name: nameAttr } : {}),
      ...(actionAttr ? { action: actionAttr } : {}),
      ...(methodAttr ? { method: methodAttr } : {}),
      fields,
    };
  });

  return {
    forms,
    totalFields,
    url: window.location.href,
    title: document.title || '',
    timestamp: Date.now(),
  };
}

export function pageReadTextScript(args: PageReadTextScriptArgs) {
  const target = (args.selector ? document.querySelector(args.selector) : null) ?? document.body;
  const raw =
    target instanceof HTMLElement
      ? target.innerText
      : (target?.textContent ?? '');
  const clean = raw.replace(/\n{3,}/g, '\n\n').trim();
  const totalLength = clean.length;
  const truncated = totalLength > args.maxLength;
  const text = truncated ? `${clean.slice(0, args.maxLength).trim()}...` : clean;

  return {
    text,
    truncated,
    totalLength,
    ...(args.selector ? { selector: args.selector } : {}),
    url: window.location.href,
    title: document.title || '',
    timestamp: Date.now(),
  };
}

export function pageReadSectionScript(args: PageReadSectionScriptArgs) {
  const nodes = Array.from(
    document.querySelectorAll(args.selector || 'section, [role="region"], main'),
  );
  const selected =
    typeof args.index === 'number'
      ? (nodes[args.index] ? [nodes[args.index]] : [])
      : nodes;

  const sections = selected.map((el, idx) => {
    const idAttr = el.getAttribute('id');
    const selector = idAttr ? `#${CSS.escape(idAttr)}` : `${el.tagName.toLowerCase()}`;
    const heading = (el.querySelector('h1, h2, h3, h4, [role="heading"]')?.textContent ?? '')
      .replace(/\s+/g, ' ')
      .trim();
    const rawText = el instanceof HTMLElement ? el.innerText : (el.textContent ?? '');
    const cleanText = rawText.replace(/\s+/g, ' ').trim();
    const text =
      cleanText.length > args.maxLength
        ? `${cleanText.slice(0, args.maxLength).trim()}...`
        : cleanText;
    return {
      index: typeof args.index === 'number' ? args.index : idx,
      selector,
      ...(heading ? { heading } : {}),
      text,
    };
  });

  return {
    sections,
    totalFound: nodes.length,
    url: window.location.href,
    title: document.title || '',
    timestamp: Date.now(),
  };
}

export function pageReadListScript(args: PageReadListScriptArgs) {
  const nodes = Array.from(
    document.querySelectorAll(args.selector || 'ul, ol, [role="list"]'),
  );
  const selected =
    typeof args.index === 'number'
      ? (nodes[args.index] ? [nodes[args.index]] : [])
      : nodes.slice(0, args.limit);

  const lists = selected.map((el, idx) => {
    const idAttr = el.getAttribute('id');
    const selector = idAttr ? `#${CSS.escape(idAttr)}` : el.tagName.toLowerCase();
    const itemNodes = Array.from(el.querySelectorAll(':scope > li, :scope > [role="listitem"]'));
    const items = itemNodes.slice(0, args.limit).map((item, itemIdx) => ({
      index: itemIdx,
      text: (item instanceof HTMLElement ? item.innerText : (item.textContent ?? ''))
        .replace(/\s+/g, ' ')
        .trim(),
    }));
    return {
      index: typeof args.index === 'number' ? args.index : idx,
      selector,
      itemCount: itemNodes.length,
      items,
    };
  });

  return {
    lists,
    totalFound: nodes.length,
    url: window.location.href,
    title: document.title || '',
    timestamp: Date.now(),
  };
}

export function pageReadItemScript(args: PageReadItemScriptArgs) {
  let target: Element | null = null;
  if (args.selector) {
    target = document.querySelector(args.selector);
  } else {
    const root: ParentNode =
      (args.listSelector ? document.querySelector(args.listSelector) : null) ?? document;
    const candidates = Array.from(root.querySelectorAll('li, [role="listitem"]'));
    const idx = typeof args.index === 'number' ? args.index : 0;
    target = candidates[idx] ?? null;
  }

  let text = '';
  let links: Array<{ text: string; href: string }> = [];
  let matchedSelector: string | undefined;

  if (target) {
    const idAttr = target.getAttribute('id');
    matchedSelector = idAttr ? `#${CSS.escape(idAttr)}` : target.tagName.toLowerCase();
    const rawText = target instanceof HTMLElement ? target.innerText : (target.textContent ?? '');
    const cleanText = rawText.replace(/\s+/g, ' ').trim();
    text =
      cleanText.length > args.maxLength
        ? `${cleanText.slice(0, args.maxLength).trim()}...`
        : cleanText;
    links = Array.from(target.querySelectorAll('a[href]')).map((anchor) => ({
      text: (anchor.textContent ?? '').replace(/\s+/g, ' ').trim(),
      href: anchor.getAttribute('href') ?? '',
    }));
  }

  return {
    found: Boolean(target),
    ...(matchedSelector ? { selector: matchedSelector } : {}),
    text,
    links,
    url: window.location.href,
    title: document.title || '',
    timestamp: Date.now(),
  };
}

export function pageReadArticleScript(args: PageReadArticleScriptArgs) {
  const nodes = Array.from(
    document.querySelectorAll(args.selector || 'article, [role="article"]'),
  );
  const selected =
    typeof args.index === 'number'
      ? (nodes[args.index] ? [nodes[args.index]] : [])
      : nodes;

  const articles = selected.map((el, idx) => {
    const idAttr = el.getAttribute('id');
    const selector = idAttr ? `#${CSS.escape(idAttr)}` : el.tagName.toLowerCase();
    const heading = (el.querySelector('h1, h2, h3, [role="heading"]')?.textContent ?? '')
      .replace(/\s+/g, ' ')
      .trim();
    const rawText = el instanceof HTMLElement ? el.innerText : (el.textContent ?? '');
    const cleanText = rawText.replace(/\s+/g, ' ').trim();
    const text =
      cleanText.length > args.maxLength
        ? `${cleanText.slice(0, args.maxLength).trim()}...`
        : cleanText;
    return {
      index: typeof args.index === 'number' ? args.index : idx,
      selector,
      ...(heading ? { heading } : {}),
      text,
    };
  });

  return {
    articles,
    totalFound: nodes.length,
    url: window.location.href,
    title: document.title || '',
    timestamp: Date.now(),
  };
}

export function pageReadTitleScript() {
  const headingNode = document.querySelector('h1');
  const headingTitle = (headingNode?.textContent ?? '').replace(/\s+/g, ' ').trim();
  return {
    documentTitle: document.title || '',
    ...(headingTitle ? { headingTitle } : {}),
    url: window.location.href,
    timestamp: Date.now(),
  };
}

export function pageReadTitlesScript(args: PageReadTitlesScriptArgs) {
  const validLevels = args.levels.filter((lvl) => lvl >= 1 && lvl <= 6);
  const effectiveLevels = validLevels.length > 0 ? validLevels : [1, 2, 3];
  const headingSelector = effectiveLevels.map((lvl) => `h${lvl}`).join(', ');
  const root: ParentNode =
    (args.selector ? document.querySelector(args.selector) : null) ?? document;
  const nodes = Array.from(root.querySelectorAll(headingSelector));

  const titles = nodes.slice(0, args.limit).map((el) => {
    const level = Number(el.tagName.slice(1)) || 1;
    const idAttr = el.getAttribute('id');
    const selector = idAttr ? `#${CSS.escape(idAttr)}` : el.tagName.toLowerCase();
    const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
    return { level, text, selector };
  });

  return {
    titles,
    totalFound: nodes.length,
    url: window.location.href,
    title: document.title || '',
    timestamp: Date.now(),
  };
}

export function pageListenEventsScript(args: PageListenEventsScriptArgs) {
  return new Promise<{
    eventName: string;
    fired: boolean;
    timedOut: boolean;
    targetTag?: string;
    targetId?: string;
    targetText?: string;
    url: string;
    timestamp: number;
  }>((resolve) => {
    const eventNames = args.events.length > 0 ? args.events : ['click'];
    const target: EventTarget =
      (args.selector ? document.querySelector(args.selector) : null) ?? document;
    let settled = false;
    let timerId = 0;

    const cleanup = (listener: EventListener): void => {
      for (const name of eventNames) {
        target.removeEventListener(name, listener, true);
      }
      if (timerId !== 0) {
        window.clearTimeout(timerId);
      }
    };

    const onEvent: EventListener = (evt) => {
      if (!settled) {
        settled = true;
        cleanup(onEvent);
        const el = evt.target instanceof Element ? evt.target : null;
        const targetId = el?.getAttribute('id') ?? undefined;
        const targetText = (el?.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 120);
        resolve({
          eventName: evt.type,
          fired: true,
          timedOut: false,
          ...(el ? { targetTag: el.tagName.toLowerCase() } : {}),
          ...(targetId ? { targetId } : {}),
          ...(targetText ? { targetText } : {}),
          url: window.location.href,
          timestamp: Date.now(),
        });
      }
    };

    for (const name of eventNames) {
      target.addEventListener(name, onEvent, true);
    }

    timerId = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        cleanup(onEvent);
        resolve({
          eventName: eventNames.join(','),
          fired: false,
          timedOut: true,
          url: window.location.href,
          timestamp: Date.now(),
        });
      }
    }, args.timeoutMs);
  });
}
