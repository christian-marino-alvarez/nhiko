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

export async function pageClickScript(args: PageClickScriptArgs): Promise<ClickedResult> {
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
    let sel = el.tagName.toLowerCase();
    const elId = (el.getAttribute('id') ?? '').trim();
    const elName = (el.getAttribute('name') ?? '').trim();
    const elAriaLabel = (el.getAttribute('aria-label') ?? '').trim();
    if (elId) {
      sel = `#${CSS.escape(elId)}`;
    } else if (elName) {
      sel = `${sel}[name="${CSS.escape(elName)}"]`;
    } else if (elAriaLabel) {
      sel = `${sel}[aria-label="${CSS.escape(elAriaLabel)}"]`;
    }
    return sel;
  };

  const unescapedSelector = args.selector
    .trim()
    .replace(/\\+"/g, '"')
    .replace(/\\+'/g, "'");
  const nhikoIdMatch = unescapedSelector.match(
    /^\[?\s*data-nhiko-id\s*=\s*["']?([A-Za-z0-9_-]+)["']?\s*\]?$/i,
  );
  const rawSelector = nhikoIdMatch
    ? `[data-nhiko-id="${nhikoIdMatch[1]}"]`
    : unescapedSelector;
  const hasTextFallbackMatch = !args.text.trim()
    ? rawSelector.match(/:(?:has-text|contains)\(\s*["']([^"']+)["']\s*\)/i)
    : null;
  const targetText = normalize(args.text || hasTextFallbackMatch?.[1] || '');
  const targetRole = normalize(args.role);
  const targetIndex = args.index >= 0 ? args.index : 0;
  let target: HTMLElement | null = null;
  const asksForAccountOrNav =
    /\b(cuenta de google|iniciar sesion|accesibilidad|sign in|google account|menu|acceder|idioma)\b/i.test(
      targetText,
    );
  const asksNextImage =
    /\b(siguiente|next|otra foto|otra imagen|pasar foto|pasar imagen|avanzar|derecha|slide next|next photo|next image)\b/i.test(
      targetText,
    );
  const asksPrevImage =
    /\b(anterior|prev|previous|foto anterior|imagen anterior|izquierda|slide prev|previous photo|previous image)\b/i.test(
      targetText,
    );
  const resolveClickLabel = (el: HTMLElement): string =>
    el.innerText ||
    el.textContent ||
    el.getAttribute('aria-label') ||
    el.getAttribute('title') ||
    el.querySelector('img[alt]')?.getAttribute('alt') ||
    el.querySelector('svg title')?.textContent ||
    '';

  const isGoogleUtilityElement = (el: Element): boolean => {
    const anchor = el.tagName === 'A' ? (el as HTMLAnchorElement) : (el.closest('a[href]') as HTMLAnchorElement | null);
    let isUtil = false;
    if (anchor) {
      const href = (anchor.href || anchor.getAttribute('href') || '').toLowerCase();
      isUtil =
        /^https?:\/\/(accounts|support|policies|myaccount)\.google\./i.test(href) ||
        href.includes('accounts.google.com/signoutoptions') ||
        href.includes('accounts.google.com/servicelogin');
    }
    return isUtil;
  };

  const isGenericTag = /^(a|button|span|div|li|p|h[1-6]|summary|label|input)$/i.test(rawSelector);
  const isNhikoIdSelector = /^\[data-nhiko-id=/i.test(rawSelector);
  if (rawSelector && !isGenericTag && !/^https?:\/\//i.test(rawSelector)) {
    try {
      const matches = Array.from(document.querySelectorAll<HTMLElement>(rawSelector)).filter(isVisible);
      if (isNhikoIdSelector) {
        const candidate = matches[0] ?? null;
        if (candidate && targetText) {
          const candidateLabel = normalize(resolveClickLabel(candidate));
          const labelMatches =
            candidateLabel === targetText ||
            candidateLabel.includes(targetText) ||
            targetText.includes(candidateLabel);
          target = labelMatches ? candidate : null;
        } else {
          target = candidate;
        }
      } else if (matches.length > 0) {
        const contentMatches = asksForAccountOrNav
          ? matches
          : matches.filter((el) => !isGoogleUtilityElement(el) && !el.closest('header, nav, [role="navigation"]'));
        const pool = contentMatches.length > 0 ? contentMatches : asksForAccountOrNav ? matches : [];
        if (targetText && pool.length > 0) {
          const textFiltered = pool.filter((el) => {
            const label = normalize(resolveClickLabel(el));
            return label === targetText || label.includes(targetText) || targetText.includes(label);
          });
          target = textFiltered[targetIndex] ?? textFiltered[0] ?? null;
        } else {
          target = pool[targetIndex] ?? pool[0] ?? null;
        }
      }
    } catch {
      target = null;
    }
  }

  if (!target && (targetText || targetRole || isGenericTag)) {
    const normalizePunct = (raw: string): string =>
      raw
        .replace(/[—–\-|/:]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    const resolveCardHeading = (el: Element, ownNormText: string): string => {
      let heading = '';
      let node = el.parentElement;
      let depth = 0;
      while (
        node &&
        depth < 4 &&
        !/^(MAIN|BODY|HTML|NAV|HEADER|FOOTER)$/i.test(node.tagName)
      ) {
        if (node.querySelectorAll('a[href]').length <= 5) {
          const candidates = Array.from(
            node.querySelectorAll<HTMLElement>(
              'h1, h2, h3, h4, [class*="title"], [class*="name"], [class*="heading"], strong',
            ),
          );
          for (const candidate of candidates) {
            if (!isVisible(candidate) || candidate === el || candidate.contains(el)) continue;
            const text = (candidate.innerText || candidate.textContent || '')
              .replace(/\s+/g, ' ')
              .trim();
            const textNorm = normalizePunct(normalize(text));
            if (
              text.length >= 3 &&
              text.length <= 65 &&
              /[a-zA-Z\u00C0-\u017F]{3,}/.test(text) &&
              textNorm !== ownNormText &&
              !ownNormText.includes(textNorm)
            ) {
              heading = textNorm;
              break;
            }
          }
          if (heading) break;
        }
        node = node.parentElement;
        depth += 1;
      }
      return heading;
    };

    const isInteractiveElement = (el: HTMLElement): boolean =>
      el.matches(
        'a[href], button, summary, label, [role="button"], [role="link"], [role="tab"], [role="menuitem"], [aria-expanded], input[type="submit"], input[type="button"]',
      ) ||
      Boolean(
        el.closest(
          'a[href], button, summary, label, [role="button"], [role="link"], [role="tab"], [role="menuitem"], [aria-expanded]',
        ),
      );

    const preferNonChrome = (items: HTMLElement[]): HTMLElement[] => {
      if (asksForAccountOrNav || items.length === 0) {
        return items;
      }
      const nonChrome = items.filter(
        (el) => !isGoogleUtilityElement(el) && !el.closest('header, nav, [role="navigation"]'),
      );
      return nonChrome.length > 0 ? nonChrome : items;
    };

    const targetNorm = normalizePunct(targetText);
    const targetTokens = targetNorm.split(' ').filter((token) => token.length >= 2);
    const defaultInteractiveQuery =
      'a, button, summary, label, [role="button"], [role="link"], [role="tab"], [role="menuitem"], [aria-expanded], input[type="submit"], input[type="button"], h1, h2, h3, h4';

    const matchInteractivePool = (queryStr: string): HTMLElement[] => {
      let candidates: HTMLElement[] = [];
      try {
        candidates = Array.from(document.querySelectorAll<HTMLElement>(queryStr)).filter(isVisible);
      } catch {
        candidates = Array.from(
          document.querySelectorAll<HTMLElement>(
            'a, button, summary, label, [role="button"], [role="link"], [role="tab"], [role="menuitem"]',
          ),
        ).filter(isVisible);
      }

      const exactMatches: HTMLElement[] = [];
      const cardExactMatches: HTMLElement[] = [];
      const partialMatches: HTMLElement[] = [];
      const cardPartialMatches: HTMLElement[] = [];
      const headingFallback: HTMLElement[] = [];

      for (const el of candidates) {
        const label = normalize(resolveClickLabel(el));
        const labelNorm = normalizePunct(label);
        const interactive = isInteractiveElement(el);

        if (!targetText) {
          if (interactive) {
            exactMatches.push(el);
          } else {
            headingFallback.push(el);
          }
        } else if (label === targetText || labelNorm === targetNorm) {
          if (interactive) {
            exactMatches.push(el);
          } else {
            headingFallback.push(el);
          }
        } else if (label.includes(targetText) || labelNorm.includes(targetNorm)) {
          if (interactive) {
            partialMatches.push(el);
          } else {
            headingFallback.push(el);
          }
        } else if (interactive && targetNorm) {
          const cardHeading = resolveCardHeading(el, labelNorm);
          if (cardHeading) {
            const combined = `${cardHeading} ${labelNorm}`.trim();
            if (combined === targetNorm) {
              cardExactMatches.push(el);
            } else if (
              combined.includes(targetNorm) ||
              (targetTokens.length >= 2 && targetTokens.every((token) => combined.includes(token)))
            ) {
              cardPartialMatches.push(el);
            }
          }
        }
      }

      const winningTier =
        exactMatches.length > 0
          ? exactMatches
          : cardExactMatches.length > 0
            ? cardExactMatches
            : partialMatches.length > 0
              ? partialMatches
              : cardPartialMatches.length > 0
                ? cardPartialMatches
                : headingFallback;
      return preferNonChrome(winningTier);
    };

    const initialQuery = targetRole
      ? `[role="${targetRole}"], ${targetRole}`
      : isGenericTag
        ? rawSelector
        : defaultInteractiveQuery;
    let pool = matchInteractivePool(initialQuery);

    if (pool.length === 0 && targetRole && targetText) {
      pool = matchInteractivePool(defaultInteractiveQuery);
    }

    if (pool.length === 0 && targetText.length >= 2) {
      const genericExact: HTMLElement[] = [];
      const genericPartial: HTMLElement[] = [];
      const maxGenericLen = Math.max(targetText.length + 14, 52);
      const genericCandidates = Array.from(
        document.querySelectorAll<HTMLElement>('span, div, label, p, li'),
      ).filter(isVisible);

      for (const el of genericCandidates) {
        if (el.children.length > 2) continue;
        const label = normalize(el.innerText || el.textContent || '');
        if (!label || label.length > maxGenericLen) continue;
        const labelNorm = normalizePunct(label);
        const isExact = label === targetText || labelNorm === targetNorm;
        const isPartial = !isExact && (label.includes(targetText) || labelNorm.includes(targetNorm));
        if (!isExact && !isPartial) continue;
        const hasSameTextChild = Array.from(el.children).some((child) => {
          const childLabel = normalize((child as HTMLElement).innerText || child.textContent || '');
          return childLabel.length > 0 && (childLabel === label || normalizePunct(childLabel) === labelNorm);
        });
        if (hasSameTextChild) continue;
        const style = window.getComputedStyle(el);
        const looksClickable =
          style.cursor === 'pointer' ||
          el.tabIndex >= 0 ||
          typeof el.onclick === 'function' ||
          el.tagName === 'LABEL' ||
          Boolean(el.closest('button, a, [role="button"], label'));
        if (!looksClickable) continue;
        if (isExact) {
          genericExact.push(el);
        } else {
          genericPartial.push(el);
        }
      }

      pool = preferNonChrome(genericExact.length > 0 ? genericExact : genericPartial);
    }

    if (pool.length === 0 && (asksNextImage || asksPrevImage)) {
      const dirPattern = asksNextImage
        ? /\b(next|siguiente|arrow[-_]?right|chevron[-_]?right|right[-_]?arrow|slide[-_]?next|carousel[-_]?next|gallery[-_]?next|swiper[-_]?button[-_]?next|slick[-_]?next|icon[-_]?arrow[-_]?right|forward|adelante)\b/i
        : /\b(prev(?:ious)?|anterior|arrow[-_]?left|chevron[-_]?left|left[-_]?arrow|slide[-_]?prev|carousel[-_]?prev|gallery[-_]?prev|swiper[-_]?button[-_]?prev|slick[-_]?prev|icon[-_]?arrow[-_]?left|atras)\b/i;
      const galleryRootSel =
        '[role="dialog"], [aria-modal="true"], dialog[open], [class*="modal" i], [class*="lightbox" i], [class*="gallery" i], [id*="gallery" i], [class*="multimedia" i], [id*="multimedia" i], [class*="carousel" i], [class*="slider" i], [class*="swiper" i], [class*="viewer" i]';
      const arrowCandidates = Array.from(
        document.querySelectorAll<HTMLElement>('button, [role="button"], a, div, span'),
      ).filter((el) => {
        if (!isVisible(el) || el.closest('header, nav, [role="navigation"], footer')) return false;
        const iconChild = el.querySelector(
          '[class*="arrow" i], [class*="chevron" i], [class*="next" i], [class*="prev" i]',
        );
        const probe = normalize(
          [
            el.getAttribute('aria-label') ?? '',
            el.getAttribute('title') ?? '',
            el.getAttribute('class') ?? '',
            el.getAttribute('id') ?? '',
            el.getAttribute('data-direction') ?? '',
            el.getAttribute('data-action') ?? '',
            el.getAttribute('data-testid') ?? '',
            iconChild?.getAttribute('class') ?? '',
          ].join(' '),
        );
        if (!dirPattern.test(probe)) return false;
        const style = window.getComputedStyle(el);
        return (
          el.tagName === 'BUTTON' ||
          el.tagName === 'A' ||
          el.getAttribute('role') === 'button' ||
          style.cursor === 'pointer' ||
          el.tabIndex >= 0 ||
          typeof el.onclick === 'function'
        );
      });
      const galleryArrows = arrowCandidates.filter((el) => Boolean(el.closest(galleryRootSel)));
      pool = galleryArrows.length > 0 ? galleryArrows : arrowCandidates;
    }

    const chosen = pool[targetIndex] ?? pool[0] ?? null;
    if (chosen) {
      target =
        (chosen.closest(
          'a[href], button, summary, label, [role="button"], [role="link"], [role="tab"], [role="menuitem"], [aria-expanded]',
        ) as HTMLElement | null) ?? chosen;
    }
  }

  let clicked = false;
  let matchedText: string | undefined;
  let matchedSelector: string | undefined;
  let tagName: string | undefined;
  let triggersNavigation = false;
  let revealedText: string | undefined;

  if (target) {
    const navAnchor = (
      target.tagName === 'A' ? target : target.closest('a[href]')
    ) as HTMLAnchorElement | null;
    const rawHref = (navAnchor?.getAttribute('href') ?? '').trim();
    triggersNavigation = Boolean(
      navAnchor &&
        rawHref.length > 0 &&
        rawHref !== '#' &&
        !rawHref.startsWith('#') &&
        !/^javascript:/i.test(rawHref),
    );
    const urlBefore = window.location.href;
    const revealContainer = (target.closest(
      'article, section, [role="region"], [role="dialog"], main',
    ) ??
      target.parentElement?.parentElement ??
      target.parentElement) as HTMLElement | null;
    const textBeforeRaw = revealContainer?.innerText ?? '';
    const textBefore = textBeforeRaw.replace(/\s+/g, ' ').trim();

    if (target.tagName === 'A' && target.getAttribute('target') === '_blank') {
      target.removeAttribute('target');
    }
    const targetRect = target.getBoundingClientRect();
    const isTargetInViewport =
      targetRect.top >= 0 &&
      targetRect.bottom <= window.innerHeight &&
      targetRect.left >= 0 &&
      targetRect.right <= window.innerWidth;
    if (!isTargetInViewport) {
      target.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    }
    target.focus?.();
    target.click();
    clicked = true;
    matchedText = resolveClickLabel(target).replace(/\s+/g, ' ').trim().slice(0, 120);
    if (!matchedText && (args.text || asksNextImage || asksPrevImage)) {
      if (asksNextImage || asksPrevImage) {
        matchedText = asksNextImage ? 'Siguiente foto' : 'Foto anterior';
      }
    }
    matchedSelector = buildSelector(target);
    tagName = target.tagName.toLowerCase();

    if (!triggersNavigation && revealContainer) {
      await new Promise<void>((resolve) => {
        window.setTimeout(resolve, 180);
      });
      if (window.location.href === urlBefore) {
        const textAfterRaw = revealContainer.innerText ?? '';
        const textAfter = textAfterRaw.replace(/\s+/g, ' ').trim();
        if (textAfter.length > textBefore.length + 40) {
          let delta = '';
          if (textBefore && textAfter.startsWith(textBefore)) {
            delta = textAfter.slice(textBefore.length).trim();
          } else {
            const beforeLower = textBefore.toLowerCase();
            const addedLines = textAfterRaw
              .split(/\n+/)
              .map((line) => line.replace(/\s+/g, ' ').trim())
              .filter((line) => line.length > 0 && !beforeLower.includes(line.toLowerCase()));
            delta = (addedLines.length > 0 ? addedLines.join(' ') : textAfter).trim();
          }
          if (delta.length > 0) {
            revealedText = delta.slice(0, 1000);
          }
        }
      }
    }
  } else if (asksNextImage || asksPrevImage) {
    const galleryActive =
      Boolean(
        document.querySelector(
          '[role="dialog"], [aria-modal="true"], dialog[open], [class*="lightbox" i], [class*="gallery" i], [id*="gallery" i], [class*="multimedia" i], [id*="multimedia" i], [class*="carousel" i], [class*="swiper" i]',
        ),
      ) ||
      Array.from(document.querySelectorAll('img')).filter(isVisible).length >= 2;
    if (galleryActive) {
      const key = asksNextImage ? 'ArrowRight' : 'ArrowLeft';
      const keyCode = asksNextImage ? 39 : 37;
      const dispatchTarget = (document.activeElement as HTMLElement | null) ?? document.body;
      dispatchTarget?.dispatchEvent(
        new KeyboardEvent('keydown', { key, code: key, keyCode, which: keyCode, bubbles: true }),
      );
      dispatchTarget?.dispatchEvent(
        new KeyboardEvent('keyup', { key, code: key, keyCode, which: keyCode, bubbles: true }),
      );
      document.dispatchEvent(
        new KeyboardEvent('keydown', { key, code: key, keyCode, which: keyCode, bubbles: true }),
      );
      clicked = true;
      matchedText = key;
      tagName = 'keyboard';
    }
  }

  return {
    clicked,
    ...(matchedText ? { matchedText } : {}),
    ...(matchedSelector ? { matchedSelector } : {}),
    ...(tagName ? { tagName } : {}),
    ...(triggersNavigation ? { triggersNavigation } : {}),
    ...(revealedText ? { revealedText } : {}),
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
      const matched = document.querySelector<HTMLElement>(selector);
      if (matched && matched.scrollHeight > matched.clientHeight + 20) {
        container = matched;
      }
    } catch {
      container = null;
    }
  }

  const amount = args.amount > 0 ? args.amount : Math.round(window.innerHeight * 0.8);
  const computeExpectedY = (prevY: number, maxY: number): number => {
    let targetY = prevY;
    if (args.direction === 'top') {
      targetY = 0;
    } else if (args.direction === 'bottom') {
      targetY = maxY;
    } else if (args.direction === 'up') {
      targetY = Math.max(0, prevY - amount);
    } else {
      targetY = Math.min(maxY, prevY + amount);
    }
    return Math.round(targetY);
  };

  const docEl = document.documentElement;
  const windowMaxY = Math.max(
    0,
    (docEl.scrollHeight || document.body.scrollHeight) - window.innerHeight,
  );

  if (!container && (windowMaxY <= 0 || Boolean(selector))) {
    let bestArea = 0;
    for (const candidate of Array.from(
      document.querySelectorAll<HTMLElement>(
        'main, [role="main"], [role="dialog"], [aria-modal="true"], aside, section, div',
      ),
    )) {
      if (candidate.scrollHeight <= candidate.clientHeight + 50) continue;
      const style = window.getComputedStyle(candidate);
      if (style.overflowY !== 'auto' && style.overflowY !== 'scroll') continue;
      const rect = candidate.getBoundingClientRect();
      const area = rect.width * rect.height;
      if (rect.width > 120 && rect.height > 120 && area > bestArea) {
        bestArea = area;
        container = candidate;
      }
    }
  }

  let scrollX = 0;
  let scrollY = 0;
  let maxScrollY = 0;

  if (container) {
    const maxY = Math.max(0, container.scrollHeight - container.clientHeight);
    const prevY = Math.round(container.scrollTop);
    const expectedY = computeExpectedY(prevY, maxY);
    if (args.direction === 'top') {
      container.scrollTo({ top: 0, behavior });
    } else if (args.direction === 'bottom') {
      container.scrollTo({ top: maxY, behavior });
    } else if (args.direction === 'up') {
      container.scrollBy({ top: -amount, behavior });
    } else {
      container.scrollBy({ top: amount, behavior });
    }
    const actualY = Math.round(container.scrollTop);
    scrollX = Math.round(container.scrollLeft);
    scrollY = behavior === 'smooth' && actualY === prevY && expectedY !== prevY ? expectedY : actualY;
    maxScrollY = Math.round(maxY);
  } else {
    const prevY = Math.round(window.scrollY);
    const expectedY = computeExpectedY(prevY, windowMaxY);
    if (args.direction === 'top') {
      window.scrollTo({ top: 0, behavior });
    } else if (args.direction === 'bottom') {
      window.scrollTo({ top: windowMaxY, behavior });
    } else if (args.direction === 'up') {
      window.scrollBy({ top: -amount, behavior });
    } else {
      window.scrollBy({ top: amount, behavior });
    }
    const actualY = Math.round(window.scrollY);
    scrollX = Math.round(window.scrollX);
    scrollY = behavior === 'smooth' && actualY === prevY && expectedY !== prevY ? expectedY : actualY;
    maxScrollY = Math.round(windowMaxY);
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

  const isUtilityGoogleLink = (anchor: HTMLAnchorElement, text: string): boolean => {
    const href = (anchor.href || anchor.getAttribute('href') || '').toLowerCase();
    const normText = normalize(text);
    return (
      /^https?:\/\/(accounts|support|policies|myaccount)\.google\./i.test(href) ||
      href.includes('accounts.google.com/') ||
      /^(ayuda sobre la accesibilidad|ir a la pagina principal de google|iniciar sesion|accessibility help|skip to main content|google home)$/i.test(
        normText,
      )
    );
  };

  const resolveSemanticContainerContext = (el: Element, ownText: string): string => {
    const container = el.closest(
      'article, [role="listitem"], [role="dialog"], [role="region"], section',
    );
    if (
      !container ||
      /^(MAIN|BODY|HTML|NAV|HEADER|FOOTER)$/i.test(container.tagName) ||
      container.querySelector('main')
    ) {
      return '';
    }

    const ownLower = ownText.replace(/\s+/g, ' ').trim().toLowerCase();
    const fragments: string[] = [];
    const seenLower: string[] = ownLower ? [ownLower] : [];

    const pushFragment = (raw: string): void => {
      const cleaned = raw.replace(/\s+/g, ' ').trim().slice(0, 70);
      const lower = cleaned.toLowerCase();
      if (
        cleaned.length >= 2 &&
        /[a-zA-Z0-9\u00C0-\u017F]/.test(cleaned) &&
        !seenLower.some((existing) => existing === lower || existing.includes(lower))
      ) {
        fragments.push(cleaned);
        seenLower.push(lower);
      }
    };

    const labelledBy = (container.getAttribute('aria-labelledby') ?? '').trim();
    if (labelledBy) {
      const labelText = labelledBy
        .split(/\s+/)
        .map((id) => document.getElementById(id)?.textContent ?? '')
        .join(' ')
        .trim();
      pushFragment(labelText);
    }

    if (fragments.length === 0) {
      const ariaLabel = (container.getAttribute('aria-label') ?? '').trim();
      if (ariaLabel) {
        pushFragment(ariaLabel);
      }
    }

    if (fragments.length === 0) {
      const headings = Array.from(
        container.querySelectorAll<HTMLElement>(
          'h1, h2, h3, h4, h5, h6, [role="heading"]',
        ),
      );
      for (const candidate of headings) {
        if (!isVisible(candidate) || candidate === el || candidate.contains(el) || el.contains(candidate)) {
          continue;
        }
        pushFragment(candidate.innerText || candidate.textContent || '');
        if (fragments.length > 0) break;
      }
    }

    if (container.matches('article, [role="listitem"]') && fragments.length < 2) {
      const summaryNodes = Array.from(
        container.querySelectorAll<HTMLElement>('strong, b, p, span, dd, li, div'),
      );
      for (const candidate of summaryNodes) {
        if (fragments.length >= 2) break;
        if (
          !isVisible(candidate) ||
          candidate === el ||
          candidate.contains(el) ||
          el.contains(candidate) ||
          candidate.closest('a, button, nav, form, script, style, h1, h2, h3, h4, h5, h6, [role="heading"]') ||
          candidate.querySelector('a, button, input, select, textarea, h1, h2, h3, h4, h5, h6, [role="heading"]') ||
          candidate.children.length > 2
        ) {
          continue;
        }
        const text = (candidate.innerText || candidate.textContent || '').replace(/\s+/g, ' ').trim();
        if (text.length >= 2 && text.length <= 50) {
          pushFragment(text);
        }
      }
    }

    return fragments.join(' · ').slice(0, 100);
  };

  const escapeAttrValue = (val: string): string =>
    val.replace(/[\r\n]+/g, '').replace(/\\/g, '\\\\').replace(/"/g, '\\"');

  const filter = normalize(args.filterText);
  const limit = Math.max(1, args.limit || 40);
  const anchors = Array.from(root.querySelectorAll<HTMLAnchorElement>('a[href]')).filter(
    (anchor) => isVisible(anchor) && (Boolean(rootSelector) || !anchor.closest('nav, header, [role="navigation"]')),
  );
  const scoreContentLink = (
    anchor: HTMLAnchorElement,
    rawText: string,
    rawHref: string,
  ): number => {
    let score = 0;
    const isSidebarOrFilter = Boolean(
      anchor.closest(
        'aside, footer, [role="complementary"], [role="contentinfo"], [class*="sidebar"], [class*="side-bar"], [class*="filter"], [class*="facet"], [id*="filter"], [id*="sidebar"], [id*="aside"]',
      ),
    );
    const isListingCard = Boolean(
      anchor.closest(
        'article, [class*="item-info"], [class*="item-link"], [class*="listing"], [class*="property"], [class*="promo"], [class*="card"], [data-element-id], [data-adid], [data-property-id]',
      ),
    );
    const isMainContent = Boolean(anchor.closest('main, [role="main"], #search, #rso'));
    const hasHeadingContext =
      Boolean(anchor.querySelector('h1, h2, h3, h4')) || Boolean(anchor.closest('h1, h2, h3, h4'));
    const hrefTarget = rawHref || anchor.href || '';
    const isDetailPath =
      /\/(?:obra-nueva|inmueble|promocion(?:es)?|vivienda(?:s)?|piso(?:s)?|casa(?:s)?|atico(?:s)?|chalet(?:s)?|property|listing|detail|detalle|project|proyecto)\b/i.test(
        hrefTarget,
      );
    const hasDeepDetailSlug =
      /\/(?:obra-nueva|inmueble|promocion(?:es)?|vivienda(?:s)?|piso(?:s)?|property|listing)\/[^/?#]{2,}/i.test(
        hrefTarget,
      );

    if (isSidebarOrFilter) {
      score -= 60;
    }
    if (anchor.closest('form') && !isListingCard) {
      score -= 20;
    }
    if (/^[\d.,\s€$%+\-<>]+$/.test(rawText)) {
      score -= 30;
    }
    if (rawText.length <= 16 && !isListingCard && !isDetailPath) {
      score -= 10;
    }
    if (isListingCard) {
      score += 45;
    }
    if (isMainContent && !isSidebarOrFilter) {
      score += 25;
    }
    if (hasHeadingContext) {
      score += 25;
    }
    if (isDetailPath) {
      score += 25;
    }
    if (hasDeepDetailSlug) {
      score += 15;
    }
    if (rawText.length >= 20) {
      score += 10;
    }
    return score;
  };

  const prepared: Array<{
    anchor: HTMLAnchorElement;
    rawText: string;
    rawHref: string;
    score: number;
    domIndex: number;
  }> = [];
  for (const anchor of anchors) {
    const rawText = (
      anchor.innerText ||
      anchor.textContent ||
      anchor.getAttribute('aria-label') ||
      anchor.getAttribute('title') ||
      ''
    )
      .replace(/\s+/g, ' ')
      .trim();
    if (!rawText || (!rootSelector && isUtilityGoogleLink(anchor, rawText))) continue;
    const rawHref = (anchor.getAttribute('href') ?? '').trim();
    prepared.push({
      anchor,
      rawText,
      rawHref,
      score: rootSelector ? 0 : scoreContentLink(anchor, rawText, rawHref),
      domIndex: prepared.length,
    });
  }

  if (!rootSelector) {
    prepared.sort((a, b) => b.score - a.score || a.domIndex - b.domIndex);
  }

  const seen = new Set<string>();
  const hrefSeen = new Set<string>();
  const links: Array<{ text: string; context?: string; href?: string; selector: string }> = [];
  let totalFound = 0;

  for (const { anchor, rawText, rawHref } of prepared) {
    const context = resolveSemanticContainerContext(anchor, rawText);
    const text = rawText.slice(0, 140);
    if (
      filter &&
      !normalize(text).includes(filter) &&
      !normalize(context).includes(filter) &&
      !normalize(anchor.href).includes(filter)
    ) {
      continue;
    }
    const hasNavigableHref =
      rawHref.length > 0 && rawHref !== '#' && !/^javascript:/i.test(rawHref);
    const normalizedHrefKey = hasNavigableHref ? rawHref.slice(0, 160).toLowerCase() : '';
    const dedupeKey = `${normalize(text)}|${anchor.href}`;
    if (seen.has(dedupeKey) || (normalizedHrefKey && hrefSeen.has(normalizedHrefKey))) continue;
    seen.add(dedupeKey);
    if (normalizedHrefKey) {
      hrefSeen.add(normalizedHrefKey);
    }
    totalFound += 1;

    if (links.length < limit) {
      const existingNhikoId = anchor.getAttribute('data-nhiko-id');
      const selector = existingNhikoId
        ? `[data-nhiko-id="${existingNhikoId}"]`
        : anchor.id
          ? `#${CSS.escape(anchor.id)}`
          : rawHref.length > 0 && rawHref.length <= 140
            ? `a[href="${escapeAttrValue(rawHref)}"]`
            : rawHref.length > 140
              ? `a[href^="${escapeAttrValue(rawHref.slice(0, 140))}"]`
              : 'a';
      links.push({
        text,
        ...(context ? { context } : {}),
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
      const formId = (htmlForm?.getAttribute('id') ?? '').trim();
      const formName = (htmlForm?.getAttribute('name') ?? '').trim();
      const formAction = (htmlForm?.getAttribute('action') ?? '').trim();
      const formMethod = (htmlForm?.getAttribute('method') ?? '').trim();
      const formSelector = formId
        ? `#${CSS.escape(formId)}`
        : formName
          ? `form[name="${CSS.escape(formName)}"]`
          : htmlForm
            ? `form:nth-of-type(${formIdx + 1})`
            : 'body';
      forms.push({
        selector: formSelector,
        ...(formId ? { id: formId } : {}),
        ...(formName ? { name: formName } : {}),
        ...(formAction ? { action: formAction } : {}),
        ...(formMethod ? { method: formMethod } : {}),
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

  const isInViewport = (el: Element): boolean => {
    const r = el.getBoundingClientRect();
    return r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth;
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

  const resolveSemanticContainerContext = (el: Element, ownText: string): string => {
    let container = el.closest(
      'article, [role="listitem"], [role="dialog"], [aria-modal="true"], [role="region"], figure, section',
    );
    if (
      container &&
      (/^(MAIN|BODY|HTML|NAV|HEADER|FOOTER)$/i.test(container.tagName) || container.querySelector('main'))
    ) {
      container = null;
    }

    // Tier 2 fallback: walk up to 5 ancestors for non-semantic div/li cards or media wrappers
    if (!container) {
      let node = el.parentElement;
      let depth = 0;
      while (
        node &&
        depth < 5 &&
        !/^(MAIN|BODY|HTML|NAV|HEADER|FOOTER)$/i.test(node.tagName) &&
        !node.querySelector('main')
      ) {
        const interactiveCount = node.querySelectorAll('a, button').length;
        const hasSemanticSignal = Boolean(
          node.getAttribute('aria-label') ||
            node.getAttribute('aria-labelledby') ||
            node.querySelector('h1, h2, h3, h4, h5, h6, [role="heading"], img'),
        );
        if (interactiveCount <= 12 && hasSemanticSignal) {
          container = node;
          break;
        }
        node = node.parentElement;
        depth += 1;
      }
    }

    if (!container) {
      return '';
    }

    const ownLower = ownText.replace(/\s+/g, ' ').trim().toLowerCase();
    const fragments: string[] = [];
    const seenLower: string[] = ownLower ? [ownLower] : [];

    const pushFragment = (raw: string): void => {
      const cleaned = raw.replace(/\s+/g, ' ').trim().slice(0, 70);
      const lower = cleaned.toLowerCase();
      if (
        cleaned.length >= 2 &&
        /[a-zA-Z0-9\u00C0-\u017F]/.test(cleaned) &&
        !seenLower.some((existing) => existing === lower || existing.includes(lower))
      ) {
        fragments.push(cleaned);
        seenLower.push(lower);
      }
    };

    const labelledBy = (container.getAttribute('aria-labelledby') ?? '').trim();
    if (labelledBy) {
      const labelText = labelledBy
        .split(/\s+/)
        .map((id) => document.getElementById(id)?.textContent ?? '')
        .join(' ')
        .trim();
      pushFragment(labelText);
    }

    if (fragments.length === 0) {
      const ariaLabel = (container.getAttribute('aria-label') ?? '').trim();
      if (ariaLabel) {
        pushFragment(ariaLabel);
      }
    }

    if (fragments.length === 0) {
      const headingNodes = Array.from(
        container.querySelectorAll<HTMLElement>(
          'h1, h2, h3, h4, h5, h6, [role="heading"]',
        ),
      );
      for (const candidate of headingNodes) {
        if (!isVisible(candidate) || candidate === el || candidate.contains(el) || el.contains(candidate)) {
          continue;
        }
        pushFragment(candidate.innerText || candidate.textContent || '');
        if (fragments.length > 0) break;
      }
    }

    if (fragments.length === 0) {
      const captionEl = container.querySelector('figcaption');
      if (captionEl && isVisible(captionEl)) {
        pushFragment(captionEl.textContent || '');
      }
      if (fragments.length === 0) {
        const imgAlt = container.querySelector<HTMLImageElement>('img[alt]')?.alt ?? '';
        if (imgAlt.trim()) {
          pushFragment(imgAlt);
        }
      }
    }

    if (container.matches('article, [role="listitem"], div, li') && fragments.length < 2) {
      const summaryNodes = Array.from(
        container.querySelectorAll<HTMLElement>('strong, b, p, span, dd, li, div'),
      );
      for (const candidate of summaryNodes) {
        if (fragments.length >= 2) break;
        if (
          !isVisible(candidate) ||
          candidate === el ||
          candidate.contains(el) ||
          el.contains(candidate) ||
          candidate.closest('a, button, nav, form, script, style, h1, h2, h3, h4, h5, h6, [role="heading"]') ||
          candidate.querySelector('a, button, input, select, textarea, h1, h2, h3, h4, h5, h6, [role="heading"]') ||
          candidate.children.length > 2
        ) {
          continue;
        }
        const text = (candidate.innerText || candidate.textContent || '').replace(/\s+/g, ' ').trim();
        if (text.length >= 2 && text.length <= 50) {
          pushFragment(text);
        }
      }
    }

    return fragments.join(' · ').slice(0, 100);
  };

  const buildSelector = (el: Element): string => {
    let sel = el.tagName.toLowerCase();
    const elId = (el.getAttribute('id') ?? '').trim();
    const elName = (el.getAttribute('name') ?? '').trim();
    const elAriaLabel = (el.getAttribute('aria-label') ?? '').trim();
    const elPlaceholder = (el.getAttribute('placeholder') ?? '').trim();
    if (elId) {
      sel = `#${CSS.escape(elId)}`;
    } else if (elName) {
      sel = `${sel}[name="${CSS.escape(elName)}"]`;
    } else if (elAriaLabel) {
      sel = `${sel}[aria-label="${CSS.escape(elAriaLabel)}"]`;
    } else if (elPlaceholder) {
      sel = `${sel}[placeholder="${CSS.escape(elPlaceholder)}"]`;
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

    const controlName = (control.getAttribute('name') ?? '').trim();
    const controlId = (control.getAttribute('id') ?? '').trim();
    const context = resolveSemanticContainerContext(control, label || placeholder || '');

    return {
      selector: buildSelector(control),
      tag,
      type: inputType,
      ...(controlName ? { name: controlName } : {}),
      ...(controlId ? { id: controlId } : {}),
      ...(label ? { label } : {}),
      ...(context ? { context } : {}),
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
      const formId = (formEl.getAttribute('id') ?? '').trim();
      const formName = (formEl.getAttribute('name') ?? '').trim();
      const selector = formId
        ? `#${CSS.escape(formId)}`
        : formName
          ? `form[name="${CSS.escape(formName)}"]`
          : `form:nth-of-type(${idx + 1})`;
      return {
        selector,
        ...(formId ? { id: formId } : {}),
        ...(formName ? { name: formName } : {}),
        visible: isVisible(formEl),
        fields,
      };
    });

  for (const stale of Array.from(document.querySelectorAll('[data-nhiko-id]'))) {
    stale.removeAttribute('data-nhiko-id');
  }

  const scoreInputCandidate = (
    control: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement,
    described: ReturnType<typeof describeInput>,
  ): number => {
    let score = described.visible ? 100 : -200;
    if (described.visible) {
      if (isInViewport(control)) {
        score += 40;
      }
      if (control.closest('main, [role="main"], [role="dialog"], [aria-modal="true"]')) {
        score += 25;
      }
      if (control.closest('header, nav, [role="navigation"], footer, [role="contentinfo"]')) {
        score -= 30;
      }
      if (described.disabled) {
        score -= 50;
      }
      if (described.type === 'password') {
        score -= 80;
      }
    }
    return score;
  };

  let inputCounter = 0;
  const inputs = Array.from(
    document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
      'input:not([type="hidden"]), textarea, select',
    ),
  )
    .slice(0, 120)
    .map((control, domIndex) => {
      const described = describeInput(control);
      return {
        control,
        described,
        score: scoreInputCandidate(control, described),
        domIndex,
      };
    })
    .sort((a, b) => b.score - a.score || a.domIndex - b.domIndex)
    .slice(0, 35)
    .map(({ control, described }) => {
      let tagged = described;
      if (described.visible) {
        inputCounter += 1;
        const nhikoId = `I${inputCounter}`;
        control.setAttribute('data-nhiko-id', nhikoId);
        tagged = {
          ...described,
          selector: `[data-nhiko-id="${nhikoId}"]`,
        };
      }
      return tagged;
    });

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

  const normalizeButtonText = (raw: string): string =>
    raw
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();

  const expanderLabelPattern =
    /\b(leer mas|ver mas|mostrar mas|mostrar tod[oa]s?|ver descripcion|descripcion completa|mostrar etiqueta|ver caracteristicas|mas detalles|read more|show more|see more|view more|show all|full description|expand)\b/i;

  const galleryNextAttrPattern =
    /\b(next|siguiente|arrow[-_]?right|chevron[-_]?right|right[-_]?arrow|slide[-_]?next|carousel[-_]?next|gallery[-_]?next|swiper[-_]?button[-_]?next|slick[-_]?next|icon[-_]?arrow[-_]?right|forward|adelante)\b/i;

  const galleryPrevAttrPattern =
    /\b(prev(?:ious)?|anterior|arrow[-_]?left|chevron[-_]?left|left[-_]?arrow|slide[-_]?prev|carousel[-_]?prev|gallery[-_]?prev|swiper[-_]?button[-_]?prev|slick[-_]?prev|icon[-_]?arrow[-_]?left|atras)\b/i;

  const modalOverlaySelector =
    '[role="dialog"], [role="alertdialog"], [aria-modal="true"], dialog[open], [class*="modal" i], [id*="modal" i], [class*="popup" i], [class*="dialog" i], [id*="didomi" i], [class*="cookie" i]';

  const modalCloseLabelPattern =
    /^(x|×|✕|✖|cerrar|cerrar modal|cerrar ventana|salir de pantalla completa|exit fullscreen|cancelar|deshacer|close|dismiss|ocultar|aceptar|aceptar todo|aceptar y cerrar|rechazar|rechazar todo|solo necesarias|no gracias|ahora no|continuar sin aceptar|saltar|entendido|ok)$/i;

  const modalCloseAttrPattern =
    /\b(close|cerrar|dismiss|modal[-_]?close|popup[-_]?close|btn[-_]?close|icon[-_]?close|didomi[-_]?notice[-_]?(?:agree|disagree))\b/i;

  const scoreContentButton = (el: HTMLElement, text: string): number => {
    const norm = normalizeButtonText(text);
    let score = 0;
    const inModal = Boolean(el.closest(modalOverlaySelector));
    const inViewport = isInViewport(el);
    const inChrome = Boolean(
      el.closest('header, nav, [role="navigation"], footer, [role="contentinfo"]'),
    );
    const inMain = Boolean(el.closest('main, [role="main"], article'));
    const attrProbe = normalizeButtonText(
      [
        el.getAttribute('aria-label') ?? '',
        el.getAttribute('title') ?? '',
        el.getAttribute('class') ?? '',
        el.getAttribute('id') ?? '',
      ].join(' '),
    );
    const isModalClose =
      modalCloseLabelPattern.test(norm) || modalCloseAttrPattern.test(attrProbe);
    const isExpander =
      expanderLabelPattern.test(norm) || el.hasAttribute('aria-expanded') || el.tagName === 'SUMMARY';

    if (inModal && isModalClose) {
      score += 220;
    } else if (inModal) {
      score += 90;
    }
    if (inViewport && !inChrome) {
      score += 60;
    }
    if (inChrome && !inModal) {
      score -= 80;
    }
    if (inMain && !inChrome && !(inModal && isModalClose)) {
      score += 35;
    }
    if (isExpander && !inChrome) {
      score += 40;
    }
    return score;
  };

  const rawButtonCandidates = Array.from(
    document.querySelectorAll<HTMLElement>(
      'button, [role="button"], [role="tab"], input[type="submit"], input[type="button"], summary, [aria-expanded]',
    ),
  );
  const buttonCandidateSet = new Set<HTMLElement>(rawButtonCandidates);

  // Also capture clickable close controls inside visible modals/dialogs (e.g. <span class="icon-close"> or <a class="close">)
  const modalCloseCandidates = Array.from(
    document.querySelectorAll<HTMLElement>(
      '[role="dialog"] [class*="close" i], [role="alertdialog"] [class*="close" i], [aria-modal="true"] [class*="close" i], dialog[open] [class*="close" i], [class*="modal" i] [class*="close" i], [class*="popup" i] [class*="close" i], [role="dialog"] a, [aria-modal="true"] a',
    ),
  );
  for (const el of modalCloseCandidates) {
    if (!buttonCandidateSet.has(el) && isVisible(el)) {
      const attrProbe = normalizeButtonText(
        [
          el.innerText || el.textContent || '',
          el.getAttribute('aria-label') ?? '',
          el.getAttribute('title') ?? '',
          el.getAttribute('class') ?? '',
          el.getAttribute('id') ?? '',
        ].join(' '),
      );
      if (modalCloseLabelPattern.test(attrProbe) || modalCloseAttrPattern.test(attrProbe)) {
        buttonCandidateSet.add(el);
        rawButtonCandidates.push(el);
      }
    }
  }

  const expanderScanRoot = document.querySelector('main, [role="main"]') ?? document.body;
  if (expanderScanRoot && typeof expanderScanRoot.querySelectorAll === 'function') {
    const extraCandidates = Array.from(
      expanderScanRoot.querySelectorAll<HTMLElement>(
        'a:not([href]), a[href^="#"], a[href^="javascript:"], span, div, label, p',
      ),
    );
    for (const el of extraCandidates) {
      if (buttonCandidateSet.has(el)) continue;
      if (!isVisible(el) || el.closest('header, nav, [role="navigation"], footer')) continue;
      if (el.children.length > 2) continue;
      const rawText = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
      if (rawText.length < 4 || rawText.length > 50) continue;
      if (!expanderLabelPattern.test(normalizeButtonText(rawText))) continue;
      const hasSameTextChild = Array.from(el.children).some((child) => {
        const childText = ((child as HTMLElement).innerText || child.textContent || '')
          .replace(/\s+/g, ' ')
          .trim();
        return childText.length > 0 && childText.toLowerCase() === rawText.toLowerCase();
      });
      if (hasSameTextChild) continue;
      const style = window.getComputedStyle(el);
      const looksInteractive =
        el.tagName === 'A' ||
        el.tagName === 'LABEL' ||
        style.cursor === 'pointer' ||
        el.tabIndex >= 0 ||
        typeof el.onclick === 'function' ||
        Boolean(el.closest('button, a, [role="button"], label'));
      if (!looksInteractive) continue;
      const clickableTarget =
        (el.closest('button, a, [role="button"], label') as HTMLElement | null) ?? el;
      if (!buttonCandidateSet.has(clickableTarget)) {
        buttonCandidateSet.add(clickableTarget);
        rawButtonCandidates.push(clickableTarget);
      }
    }
  }

  // Also capture icon-only or non-button gallery/carousel next & previous navigation controls
  const galleryArrowCandidates = Array.from(
    document.querySelectorAll<HTMLElement>(
      '[class*="next" i], [class*="prev" i], [class*="arrow-right" i], [class*="arrow-left" i], [class*="chevron-right" i], [class*="chevron-left" i], [data-direction]',
    ),
  );
  for (const el of galleryArrowCandidates) {
    if (
      buttonCandidateSet.has(el) ||
      !isVisible(el) ||
      el.closest('header, nav, [role="navigation"], footer')
    ) {
      continue;
    }
    const style = window.getComputedStyle(el);
    const looksClickable =
      el.tagName === 'BUTTON' ||
      el.tagName === 'A' ||
      el.getAttribute('role') === 'button' ||
      style.cursor === 'pointer' ||
      el.tabIndex >= 0 ||
      typeof el.onclick === 'function';
    if (!looksClickable) continue;
    const probe = normalizeButtonText(
      [
        el.getAttribute('aria-label') ?? '',
        el.getAttribute('title') ?? '',
        el.getAttribute('class') ?? '',
        el.getAttribute('id') ?? '',
        el.getAttribute('data-direction') ?? '',
        el.getAttribute('data-action') ?? '',
        el.getAttribute('data-testid') ?? '',
      ].join(' '),
    );
    if (galleryNextAttrPattern.test(probe) || galleryPrevAttrPattern.test(probe)) {
      const clickableTarget =
        (el.closest('button, a, [role="button"]') as HTMLElement | null) ?? el;
      if (!buttonCandidateSet.has(clickableTarget)) {
        buttonCandidateSet.add(clickableTarget);
        rawButtonCandidates.push(clickableTarget);
      }
    }
  }

  // Tier-3: generic visible non-semantic clickable controls in viewport (e.g. <div onclick> or cursor:pointer pill/CTA)
  let nonSemanticClickableAdded = 0;
  if (document.body) {
    const tier3Candidates = Array.from(
      document.body.querySelectorAll<HTMLElement>(
        'div, span, a:not([href]), a[href^="#"], a[href^="javascript:"]',
      ),
    );
    for (const el of tier3Candidates) {
      if (nonSemanticClickableAdded >= 20) break;
      if (
        buttonCandidateSet.has(el) ||
        !isVisible(el) ||
        !isInViewport(el) ||
        el.closest('header, nav, [role="navigation"], footer') ||
        el.children.length > 2
      ) {
        continue;
      }
      const rawText = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
      if (rawText.length < 2 || rawText.length > 36) continue;
      const hasSameTextChild = Array.from(el.children).some((child) => {
        const childText = ((child as HTMLElement).innerText || child.textContent || '')
          .replace(/\s+/g, ' ')
          .trim();
        return childText.length > 0 && childText.toLowerCase() === rawText.toLowerCase();
      });
      if (hasSameTextChild) continue;
      const style = window.getComputedStyle(el);
      const isClickable =
        style.cursor === 'pointer' || el.tabIndex >= 0 || typeof el.onclick === 'function';
      if (!isClickable) continue;
      const clickableTarget =
        (el.closest('button, [role="button"]') as HTMLElement | null) ?? el;
      if (!buttonCandidateSet.has(clickableTarget)) {
        buttonCandidateSet.add(clickableTarget);
        rawButtonCandidates.push(clickableTarget);
        nonSemanticClickableAdded += 1;
      }
    }
  }

  const preparedButtons: Array<{
    el: HTMLElement;
    text: string;
    score: number;
    domIndex: number;
  }> = [];
  for (const el of rawButtonCandidates) {
    if (!isVisible(el)) continue;
    let text = (
      el.innerText ||
      el.textContent ||
      el.getAttribute('aria-label') ||
      el.getAttribute('title') ||
      (el as HTMLInputElement).value ||
      el.querySelector('img[alt]')?.getAttribute('alt') ||
      el.querySelector('svg title')?.textContent ||
      ''
    )
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 80);
    if (!text && Boolean(el.closest(modalOverlaySelector))) {
      const closeAttrProbe = normalizeButtonText(
        [el.getAttribute('class') ?? '', el.getAttribute('id') ?? ''].join(' '),
      );
      if (modalCloseAttrPattern.test(closeAttrProbe)) {
        text = 'Cerrar modal';
      }
    }
    if (!text) {
      const iconChild = el.querySelector(
        '[class*="arrow" i], [class*="chevron" i], [class*="next" i], [class*="prev" i]',
      );
      const galleryAttrProbe = normalizeButtonText(
        [
          el.getAttribute('class') ?? '',
          el.getAttribute('id') ?? '',
          el.getAttribute('data-direction') ?? '',
          el.getAttribute('data-action') ?? '',
          el.getAttribute('data-testid') ?? '',
          iconChild?.getAttribute('class') ?? '',
        ].join(' '),
      );
      if (galleryNextAttrPattern.test(galleryAttrProbe)) {
        text = 'Next item';
      } else if (galleryPrevAttrPattern.test(galleryAttrProbe)) {
        text = 'Previous item';
      }
    }
    if (!text) continue;
    preparedButtons.push({
      el,
      text,
      score: scoreContentButton(el, text),
      domIndex: preparedButtons.length,
    });
  }

  preparedButtons.sort((a, b) => b.score - a.score || a.domIndex - b.domIndex);

  const buttonSeen = new Set<string>();
  const buttons: PageMap['buttons'] = [];
  for (const { el, text } of preparedButtons) {
    if (buttons.length >= 30) break;
    const context = resolveSemanticContainerContext(el, text);
    const key = context ? `${context.toLowerCase()}|${text.toLowerCase()}` : text.toLowerCase();
    if (buttonSeen.has(key)) continue;
    buttonSeen.add(key);
    const nhikoId = `B${buttons.length + 1}`;
    el.setAttribute('data-nhiko-id', nhikoId);
    buttons.push({
      text,
      ...(context ? { context } : {}),
      selector: `[data-nhiko-id="${nhikoId}"]`,
      ...(el.getAttribute('role') ? { role: el.getAttribute('role') ?? undefined } : {}),
      visible: true,
      rect: getRect(el),
    });
  }

  const isUtilityGoogleLink = (anchor: HTMLAnchorElement, text: string): boolean => {
    const href = (anchor.href || anchor.getAttribute('href') || '').toLowerCase();
    const normText = text
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
    return (
      /^https?:\/\/(accounts|support|policies|myaccount)\.google\./i.test(href) ||
      href.includes('accounts.google.com/') ||
      /^(ayuda sobre la accesibilidad|ir a la pagina principal de google|iniciar sesion|accessibility help|skip to main content|google home)$/i.test(
        normText,
      )
    );
  };

  const linkSeen = new Set<string>();
  const hrefSeen = new Set<string>();
  const links: PageMap['links'] = [];
  const anchorCandidates = Array.from(document.querySelectorAll<HTMLAnchorElement>('a[href]')).filter(
    (a) => isVisible(a) && !a.closest('nav, header, [role="navigation"]'),
  );
  const scoreContentLink = (
    anchor: HTMLAnchorElement,
    rawText: string,
  ): number => {
    let score = 0;
    const isSidebarOrFilter = Boolean(
      anchor.closest(
        'aside, footer, [role="complementary"], [role="contentinfo"], [class*="sidebar"], [class*="side-bar"], [class*="filter"], [class*="facet"], [id*="filter"], [id*="sidebar"], [id*="aside"]',
      ),
    );
    const isArticleOrCard = Boolean(
      anchor.closest('article, [role="listitem"], figure'),
    );
    const isMainContent = Boolean(anchor.closest('main, [role="main"], #search, #rso'));
    const hasHeadingContext =
      Boolean(anchor.querySelector('h1, h2, h3, h4, h5, h6, [role="heading"]')) ||
      Boolean(anchor.closest('h1, h2, h3, h4, h5, h6, [role="heading"]'));

    if (isInViewport(anchor)) {
      score += 40;
    }
    if (isSidebarOrFilter) {
      score -= 60;
    }
    if (anchor.closest('form') && !isArticleOrCard) {
      score -= 20;
    }
    if (/^[\d.,\s€$%+\-<>]+$/.test(rawText)) {
      score -= 20;
    }
    if (isArticleOrCard) {
      score += 35;
    }
    if (isMainContent && !isSidebarOrFilter) {
      score += 30;
    }
    if (hasHeadingContext) {
      score += 25;
    }
    if (rawText.length >= 16) {
      score += 10;
    }
    return score;
  };

  const preparedAnchors: Array<{
    anchor: HTMLAnchorElement;
    rawText: string;
    rawHref: string;
    score: number;
    domIndex: number;
  }> = [];
  for (const anchor of anchorCandidates) {
    const rawText = (
      anchor.innerText ||
      anchor.textContent ||
      anchor.getAttribute('aria-label') ||
      ''
    )
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 100);
    if (!rawText || isUtilityGoogleLink(anchor, rawText)) continue;
    const rawHref = (anchor.getAttribute('href') ?? '').trim();
    preparedAnchors.push({
      anchor,
      rawText,
      rawHref,
      score: scoreContentLink(anchor, rawText),
      domIndex: preparedAnchors.length,
    });
  }

  preparedAnchors.sort((a, b) => b.score - a.score || a.domIndex - b.domIndex);

  for (const { anchor, rawText, rawHref } of preparedAnchors) {
    if (links.length >= 20) break;
    const context = resolveSemanticContainerContext(anchor, rawText);
    const text = rawText;
    const hasNavigableHref =
      rawHref.length > 0 && rawHref !== '#' && !/^javascript:/i.test(rawHref);
    const normalizedHrefKey = hasNavigableHref ? rawHref.slice(0, 160).toLowerCase() : '';
    const dedupeKey = hasNavigableHref
      ? `${text.toLowerCase()}|${normalizedHrefKey}`
      : text.toLowerCase();

    if (linkSeen.has(dedupeKey) || (normalizedHrefKey && hrefSeen.has(normalizedHrefKey))) {
      continue;
    }
    linkSeen.add(dedupeKey);
    if (normalizedHrefKey) {
      hrefSeen.add(normalizedHrefKey);
    }

    const safeHref = /^https?:\/\//i.test(anchor.href) && anchor.href.length <= 180 ? anchor.href : undefined;
    const nhikoId = `L${links.length + 1}`;
    anchor.setAttribute('data-nhiko-id', nhikoId);
    const selector = `[data-nhiko-id="${nhikoId}"]`;

    links.push({
      text,
      ...(context ? { context } : {}),
      selector,
      ...(safeHref ? { href: safeHref } : {}),
    });
  }

  // Tier 1 + Tier 3: Semantic headings (h1..h6, [role="heading"]) + typography fallback
  const contentRoot = document.querySelector('main, [role="main"]') ?? document.body;
  const headingSeen = new Set<string>();
  const headings: NonNullable<PageMap['headings']> = [];
  const headingCandidates = Array.from(
    document.querySelectorAll<HTMLElement>('h1, h2, h3, h4, h5, h6, [role="heading"]'),
  );
  for (const el of headingCandidates) {
    if (headings.length >= 20) break;
    if (!isVisible(el) || el.closest('nav, header, footer, [role="navigation"]')) continue;
    const text = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 120);
    if (text.length < 2) continue;
    const key = text.toLowerCase();
    if (headingSeen.has(key)) continue;
    headingSeen.add(key);
    const tagMatch = /^H([1-6])$/i.exec(el.tagName);
    const ariaLevel = Number.parseInt(el.getAttribute('aria-level') ?? '', 10);
    const level = tagMatch
      ? Number.parseInt(tagMatch[1], 10)
      : Number.isFinite(ariaLevel) && ariaLevel >= 1 && ariaLevel <= 6
        ? ariaLevel
        : 2;
    const context = resolveSemanticContainerContext(el, text);
    headings.push({
      level,
      text,
      ...(context ? { context } : {}),
    });
  }

  if (headings.length < 2 && contentRoot) {
    const typoCandidates = Array.from(
      contentRoot.querySelectorAll<HTMLElement>('p, div, span, strong, b'),
    );
    for (const el of typoCandidates) {
      if (headings.length >= 10) break;
      if (
        !isVisible(el) ||
        el.closest('nav, header, footer, [role="navigation"]') ||
        el.children.length > 2
      ) {
        continue;
      }
      const text = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 110);
      if (text.length < 3) continue;
      const key = text.toLowerCase();
      if (headingSeen.has(key)) continue;
      const style = window.getComputedStyle(el);
      const fontSize = Number.parseFloat(style.fontSize) || 0;
      const fontWeight = Number.parseInt(style.fontWeight, 10) || 400;
      if (fontSize >= 18 || (fontSize >= 15 && fontWeight >= 600)) {
        headingSeen.add(key);
        const context = resolveSemanticContainerContext(el, text);
        headings.push({
          level: 2,
          text,
          ...(context ? { context } : {}),
        });
      }
    }
  }

  // Tier 1 + Tier 3: Semantic text blocks (p, li, dd, figcaption, blockquote) + leaf fallback
  const textBlockSeen = new Set<string>();
  const preparedTextBlocks: Array<{
    text: string;
    context: string;
    inView: number;
    domIndex: number;
  }> = [];
  const textRoot =
    document.querySelector('main, [role="main"], article, [role="dialog"]') ?? document.body;
  if (textRoot) {
    const semanticTextNodes = Array.from(
      textRoot.querySelectorAll<HTMLElement>('p, li, dd, figcaption, blockquote'),
    );
    for (const el of semanticTextNodes) {
      if (preparedTextBlocks.length >= 40) break;
      if (
        !isVisible(el) ||
        el.closest('nav, header, footer, aside, [role="navigation"], [role="complementary"]')
      ) {
        continue;
      }
      const text = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
      if (text.length < 20 || text.length > 240) continue;
      const key = text.toLowerCase();
      if (textBlockSeen.has(key)) continue;
      textBlockSeen.add(key);
      preparedTextBlocks.push({
        text,
        context: resolveSemanticContainerContext(el, text),
        inView: isInViewport(el) ? 1 : 0,
        domIndex: preparedTextBlocks.length,
      });
    }

    if (preparedTextBlocks.length < 3) {
      const leafCandidates = Array.from(textRoot.querySelectorAll<HTMLElement>('div, span'));
      for (const el of leafCandidates) {
        if (preparedTextBlocks.length >= 10) break;
        if (
          !isVisible(el) ||
          el.children.length > 2 ||
          el.closest('a, button, nav, header, footer, aside, [role="navigation"]')
        ) {
          continue;
        }
        const text = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
        if (text.length < 25 || text.length > 240) continue;
        const key = text.toLowerCase();
        if (textBlockSeen.has(key)) continue;
        textBlockSeen.add(key);
        preparedTextBlocks.push({
          text,
          context: resolveSemanticContainerContext(el, text),
          inView: isInViewport(el) ? 1 : 0,
          domIndex: preparedTextBlocks.length,
        });
      }
    }
  }
  preparedTextBlocks.sort((a, b) => b.inView - a.inView || a.domIndex - b.domIndex);
  const textBlocks: NonNullable<PageMap['textBlocks']> = preparedTextBlocks
    .slice(0, 14)
    .map(({ text, context }) => ({
      text,
      ...(context ? { context } : {}),
    }));

  // Viewport + area prioritized images with semantic/figcaption context
  const rawImgCandidates = Array.from(
    document.querySelectorAll<HTMLElement>('img, [role="img"]'),
  );
  const scoredImages: Array<{
    item: PageMap['images'][number];
    score: number;
    domIndex: number;
  }> = [];
  for (let i = 0; i < rawImgCandidates.length; i += 1) {
    const el = rawImgCandidates[i];
    const isImgTag = el.tagName === 'IMG';
    const imgEl = isImgTag ? (el as HTMLImageElement) : null;
    const visible = isVisible(el);
    const rect = getRect(el);
    const figcaptionText = (el.closest('figure')?.querySelector('figcaption')?.textContent ?? '')
      .replace(/\s+/g, ' ')
      .trim();
    const alt = (
      (imgEl?.alt || el.getAttribute('aria-label') || figcaptionText || '').trim()
    ).slice(0, 100);
    if (!visible && !alt) continue;
    if (rect.width > 0 && rect.width < 40 && rect.height < 40) continue;
    const rawSrc = imgEl ? imgEl.currentSrc || imgEl.getAttribute('src') || '' : '';
    const safeSrc =
      /^https?:\/\//i.test(rawSrc) && !rawSrc.startsWith('data:') && rawSrc.length <= 180
        ? rawSrc
        : undefined;
    const context = resolveSemanticContainerContext(el, alt);
    const areaScore = Math.min(80, Math.round((rect.width * rect.height) / 5000));
    const score = (visible && isInViewport(el) ? 100 : visible ? 20 : 0) + areaScore;
    scoredImages.push({
      item: {
        alt,
        ...(context ? { context } : {}),
        selector: el.id ? `#${CSS.escape(el.id)}` : `img:nth-of-type(${i + 1})`,
        visible,
        rect,
        ...(safeSrc ? { src: safeSrc } : {}),
      },
      score,
      domIndex: i,
    });
  }
  scoredImages.sort((a, b) => b.score - a.score || a.domIndex - b.domIndex);
  const images: PageMap['images'] = scoredImages.slice(0, 15).map((entry) => entry.item);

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
    ...(headings.length > 0 ? { headings } : {}),
    ...(textBlocks.length > 0 ? { textBlocks } : {}),
    forms,
    inputs,
    menu,
    buttons,
    links,
    images,
    timestamp: Date.now(),
  };
}
