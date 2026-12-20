import {
  INTERACTION_PAGE_DRAG_THROTTLE_MS,
  INTERACTION_PAGE_FOCUS_THROTTLE_MS,
  INTERACTION_PAGE_OUTLINE_EVENT_TYPES,
  INTERACTION_PAGE_OUTLINE_HEADING_MARGIN_PX,
  INTERACTION_PAGE_OUTLINE_MAX_HEADING_CHARS,
  INTERACTION_PAGE_OUTLINE_MAX_SECTIONS,
  INTERACTION_PAGE_OUTLINE_MAX_SNIPPET_CHARS,
  INTERACTION_PAGE_OUTLINE_MAX_SNIPPET_TEXT_NODES,
  INTERACTION_PAGE_OUTLINE_MIN_DOC_Y_GAP,
  INTERACTION_PAGE_OUTLINE_SELECTOR,
  INTERACTION_PAGE_OUTLINE_STICKY_HEADER_MAX_PX,
  INTERACTION_PAGE_OUTLINE_STICKY_HEADER_TOP_PX,
  INTERACTION_PAGE_PAGE_CONTROLS_EVENT_TYPES,
  INTERACTION_PAGE_PAGE_CONTROLS_FILTER_REGION_SELECTOR,
  INTERACTION_PAGE_PAGE_CONTROLS_MAX,
  INTERACTION_PAGE_PAGE_CONTROLS_MAX_GROUP_CHARS,
  INTERACTION_PAGE_PAGE_CONTROLS_MAX_LABEL_CHARS,
  INTERACTION_PAGE_PAGE_CONTROLS_MAX_OPTIONS,
  INTERACTION_PAGE_PAGE_CONTROLS_MAX_OPTION_CHARS,
  INTERACTION_PAGE_PAGE_CONTROLS_SELECTOR,
  INTERACTION_PAGE_POST_CLICK_SETTLE_MS,
  INTERACTION_PAGE_RUNTIME_EVENT_CHANNEL,
  INTERACTION_PAGE_RUNTIME_INSPECT_VIEWPORT_CHANNEL,
  INTERACTION_PAGE_SCROLL_DEBOUNCE_MS,
  INTERACTION_PAGE_SENSITIVE_AUTOCOMPLETE_TOKENS,
  INTERACTION_PAGE_SENSITIVE_INPUT_TYPES,
  INTERACTION_PAGE_USER_FOCUS_BAND_PX,
  INTERACTION_PAGE_USER_FOCUS_DEDUPE_MS,
  INTERACTION_PAGE_USER_FOCUS_THROTTLE_MS,
  INTERACTION_PAGE_USER_SCROLL_DEBOUNCE_MS,
  INTERACTION_PAGE_USER_SCROLL_MIN_DELTA_PX,
  INTERACTION_PAGE_USER_SCROLL_MIN_INTERVAL_MS,
  INTERACTION_PAGE_VIEWPORT_CANVAS_MIN_SIZE_PX,
  INTERACTION_PAGE_VIEWPORT_CONTROL_DEDUPE_DELTA,
  INTERACTION_PAGE_VIEWPORT_CONTROL_SELECTOR,
  INTERACTION_PAGE_VIEWPORT_EVENT_TYPES,
  INTERACTION_PAGE_VIEWPORT_MAX_CONTROLS,
  INTERACTION_PAGE_VIEWPORT_MAX_CONTROL_TEXT_CHARS,
  INTERACTION_PAGE_VIEWPORT_MAX_CONTROL_VALUE_CHARS,
  INTERACTION_PAGE_VIEWPORT_MAX_SHADOW_DEPTH,
  INTERACTION_PAGE_VIEWPORT_MAX_SHADOW_SCAN_NODES,
  INTERACTION_PAGE_VIEWPORT_MAX_TEXT_CHARS,
  INTERACTION_PAGE_VIEWPORT_MAX_TEXT_NODES,
  INTERACTION_PAGE_VIEWPORT_MEDIA_MIN_HEIGHT_PX,
  INTERACTION_PAGE_VIEWPORT_MEDIA_MIN_WIDTH_PX,
  INTERACTION_PAGE_VIEWPORT_MEDIA_SELECTOR,
  INTERACTION_PAGE_VIEWPORT_MIN_TEXT_CHARS,
  INTERACTION_PAGE_VIEWPORT_MODAL_SELECTOR,
  INTERACTION_PAGE_VIEWPORT_OVERLAY_MIN_SIZE_PX,
  INTERACTION_PAGE_VIEWPORT_OVERLAY_SELECTOR,
} from '../constants.mjs';
import type {
  PageControl,
  PageControlCategory,
  PageControls,
  PageEventGroup,
  PageEventOrigin,
  PageEventRect,
  PageEventTarget,
  PageEventType,
  PageOutline,
  PageOutlineSection,
  PageViewportControl,
  PageViewportMap,
  RawShardPageEvent,
} from '../types.mjs';

interface AssistedStamp {
  actionHash: string;
  expiresAt: number;
}

interface ShardGlobalState {
  __nhikoPageEventsInstalled?: boolean;
  __nhikoEidCounter?: number;
  __nhikoActiveAction?: AssistedStamp;
  __nhikoUserDragAction?: AssistedStamp;
  __nhikoLastOutlineSignature?: string;
  __nhikoLastPageControlsSignature?: string;
}

interface ScrollEventDetail {
  scrollX: number;
  scrollY: number;
  maxScrollY: number;
  atBottom: boolean;
}

interface UserInteractionCoalesceState {
  lastUserScrollEmitAt: number;
  lastUserScrollY: number;
  lastUserScrollAtBottom: boolean;
  lastAssistedFocusEmitAt: number;
  lastUserFocusEmitAt: number;
  lastUserFocusUrl: string;
  lastUserFocusScrollBand: number;
  wasHidden: boolean;
}

const LIST_ITEM_TAGS = new Set(['li', 'option', 'dt', 'dd']);
const LIST_ITEM_ROLES = new Set(['listitem', 'option', 'menuitem', 'treeitem', 'tab']);
const LIST_CONTAINER_SELECTOR =
  'ul,ol,dl,select,optgroup,datalist,menu,[role="list"],[role="listbox"],[role="menu"],[role="tablist"],[role="tree"]';
const FORM_CONTROL_TAGS = new Set(['input', 'select', 'textarea', 'button', 'label', 'fieldset']);
const FORM_CONTROL_ROLES = new Set([
  'textbox',
  'combobox',
  'searchbox',
  'checkbox',
  'radio',
  'switch',
  'slider',
]);
const FORM_CONTAINER_SELECTOR = 'form,fieldset,[role="form"],[role="radiogroup"],[role="group"]';
const NON_VALUE_INPUT_TYPES = new Set([
  'password',
  'hidden',
  'file',
  'checkbox',
  'radio',
  'submit',
  'button',
  'reset',
]);
const EXCLUDED_TEXT_PARENT_TAGS = new Set([
  'SCRIPT',
  'STYLE',
  'NOSCRIPT',
  'TEMPLATE',
  'SVG',
  'OPTION',
]);
const VIEWPORT_MAP_EVENT_TYPE_SET: ReadonlySet<string> = new Set(
  INTERACTION_PAGE_VIEWPORT_EVENT_TYPES,
);
const OUTLINE_EVENT_TYPE_SET: ReadonlySet<string> = new Set(
  INTERACTION_PAGE_OUTLINE_EVENT_TYPES,
);
const PAGE_CONTROLS_EVENT_TYPE_SET: ReadonlySet<string> = new Set(
  INTERACTION_PAGE_PAGE_CONTROLS_EVENT_TYPES,
);
const FILTER_ROLE_SET = new Set(['checkbox', 'radio', 'switch', 'option', 'combobox', 'slider']);
const LINK_OR_ACTION_ROLE_SET = new Set(['button', 'link', 'tab', 'menuitem']);
const TEXT_INPUT_TYPE_SET = new Set([
  'text',
  'email',
  'tel',
  'number',
  'search',
  'url',
  'date',
  'datetime-local',
  'month',
  'week',
  'time',
]);
const STRUCTURAL_FILTER_HINT_PATTERN = /filter|sort|facet|search|refine/i;
const SENSITIVE_INPUT_TYPE_SET: ReadonlySet<string> = new Set(
  INTERACTION_PAGE_SENSITIVE_INPUT_TYPES,
);
const SENSITIVE_AUTOCOMPLETE_TOKEN_SET: ReadonlySet<string> = new Set(
  INTERACTION_PAGE_SENSITIVE_AUTOCOMPLETE_TOKENS,
);
let runtimeInspectViewportListenerRegistered = false;

function getShardGlobal(): ShardGlobalState {
  return window as unknown as ShardGlobalState;
}

function createCounterId(prefix: string): string {
  const globalRef = getShardGlobal();
  const nextCount = (globalRef.__nhikoEidCounter ?? 0) + 1;
  globalRef.__nhikoEidCounter = nextCount;
  return `${prefix}_${nextCount}`;
}

function createUserActionHash(prefix: string): string {
  const suffix = Math.random().toString(36).slice(2, 7);
  return `${prefix}_${Date.now().toString(36)}_${suffix}`;
}

function ensureElementEid(el: Element): string {
  const existing = el.getAttribute('data-nhiko-eid')?.trim();
  const eid = existing || createCounterId('eid');
  if (!existing) {
    try {
      el.setAttribute('data-nhiko-eid', eid);
    } catch {
      // Ignore read-only SVG/DOM elements where setAttribute fails
    }
  }
  return eid;
}

function isSensitiveInput(el: Element): boolean {
  const inputType = (el.getAttribute('type') ?? '').toLowerCase();
  const autoComplete = (el.getAttribute('autocomplete') ?? '').toLowerCase();
  return (
    inputType === 'password' ||
    autoComplete.startsWith('cc-') ||
    autoComplete === 'current-password' ||
    autoComplete === 'new-password' ||
    autoComplete === 'one-time-code'
  );
}

function hasSensitiveAutocompleteToken(autoComplete: string): boolean {
  const tokens = autoComplete.trim().toLowerCase().split(/\s+/);
  const matched = tokens.some(
    (token) => token.startsWith('cc-') || SENSITIVE_AUTOCOMPLETE_TOKEN_SET.has(token),
  );
  return matched;
}

export function isSensitiveFormField(el: Element): boolean {
  const inputType = (el.getAttribute('type') ?? '').trim().toLowerCase();
  const autoComplete = el.getAttribute('autocomplete') ?? '';
  const isSensitiveType = SENSITIVE_INPUT_TYPE_SET.has(inputType);
  const isSensitiveAutoComplete = autoComplete ? hasSensitiveAutocompleteToken(autoComplete) : false;
  const result = isSensitiveType || isSensitiveAutoComplete;
  return result;
}

function readSafeAttr(el: Element, attr: string): string | undefined {
  const raw = el.getAttribute(attr)?.trim();
  return raw ? raw.slice(0, 80) : undefined;
}

function readSafeElementText(el: Element): string | undefined {
  let result: string | undefined;
  if (!isSensitiveInput(el)) {
    const htmlEl = el as HTMLElement;
    const rawText =
      el.getAttribute('aria-label') ||
      el.getAttribute('title') ||
      el.getAttribute('placeholder') ||
      htmlEl.innerText ||
      el.textContent ||
      '';
    const clean = rawText.replace(/\s+/g, ' ').trim().slice(0, 100);
    result = clean || undefined;
  }
  return result;
}

function resolveElementType(el: Element, tag: string): string {
  let elementType = tag || 'document';
  switch (tag) {
    case 'input': {
      const inputType = (el.getAttribute('type') ?? 'text').toLowerCase();
      elementType = `input:${inputType}`;
      break;
    }
    case 'li':
    case 'dt':
    case 'dd': {
      elementType = 'list-item';
      break;
    }
    case 'a': {
      elementType = 'link';
      break;
    }
    default: {
      const role = el.getAttribute('role')?.trim().toLowerCase();
      if (role) {
        elementType = role;
      }
      break;
    }
  }
  return elementType;
}

function buildTargetRect(el: Element | null): PageEventRect {
  const vw = Math.max(1, window.innerWidth || 1);
  const vh = Math.max(1, window.innerHeight || 1);
  let rect: PageEventRect = {
    x: 500,
    y: 500,
    left: 0,
    top: 0,
    width: vw,
    height: vh,
  };
  if (el && el !== document.documentElement && el !== document.body && typeof el.getBoundingClientRect === 'function') {
    const box = el.getBoundingClientRect();
    const centerX = box.left + box.width / 2;
    const centerY = box.top + box.height / 2;
    const normX = Math.max(0, Math.min(1000, Math.round((centerX / vw) * 1000)));
    const normY = Math.max(0, Math.min(1000, Math.round((centerY / vh) * 1000)));
    rect = {
      x: normX,
      y: normY,
      left: Math.round(box.left),
      top: Math.round(box.top),
      width: Math.round(box.width),
      height: Math.round(box.height),
    };
  }
  return rect;
}

function buildGroupDescriptor(
  kind: 'list' | 'form',
  targetEl: Element,
  container: Element,
  itemSelector: string,
): PageEventGroup {
  const containerEid = ensureElementEid(container);
  const tag = container.tagName.toLowerCase();
  const id = readSafeAttr(container, 'id');
  const name = readSafeAttr(container, 'name');
  const role = readSafeAttr(container, 'role');
  const legendText =
    container.querySelector(':scope > legend')?.textContent?.replace(/\s+/g, ' ').trim().slice(0, 80) ??
    undefined;
  const label = readSafeAttr(container, 'aria-label') ?? legendText;
  const siblings = Array.from(container.querySelectorAll(itemSelector));
  const rawIdx = siblings.indexOf(targetEl);
  return {
    kind,
    eid: containerEid,
    tag,
    ...(id ? { id } : {}),
    ...(name ? { name } : {}),
    ...(role ? { role } : {}),
    ...(label ? { label } : {}),
    ...(rawIdx >= 0 ? { itemIndex: rawIdx } : {}),
    itemCount: siblings.length,
  };
}

function resolveListGroup(el: Element): PageEventGroup | undefined {
  const listContainer = el.closest(LIST_CONTAINER_SELECTOR);
  let group: PageEventGroup | undefined;
  if (listContainer) {
    group = buildGroupDescriptor(
      'list',
      el,
      listContainer,
      'li,option,dt,dd,[role="listitem"],[role="option"],[role="menuitem"],[role="treeitem"],[role="tab"]',
    );
  }
  return group;
}

function resolveFormGroup(el: Element): PageEventGroup | undefined {
  const formContainer = el.closest(FORM_CONTAINER_SELECTOR);
  let group: PageEventGroup | undefined;
  if (formContainer) {
    group = buildGroupDescriptor(
      'form',
      el,
      formContainer,
      'input,select,textarea,button,[role="textbox"],[role="combobox"],[role="searchbox"],[role="checkbox"],[role="radio"],[role="switch"],[role="slider"]',
    );
  }
  return group;
}

function resolveElementGroup(el: Element, tag: string): PageEventGroup | undefined {
  const role = (el.getAttribute('role') ?? '').toLowerCase();
  const isListItem = LIST_ITEM_TAGS.has(tag) || LIST_ITEM_ROLES.has(role);
  const isFormItem = FORM_CONTROL_TAGS.has(tag) || FORM_CONTROL_ROLES.has(role);
  let group: PageEventGroup | undefined;

  if (isListItem) {
    group = resolveListGroup(el);
  } else if (isFormItem) {
    group = resolveFormGroup(el);
  }

  return group;
}

function normalizeTargetElement(rawTarget: EventTarget | null): Element | null {
  let element: Element | null = null;
  if (rawTarget instanceof Element) {
    element = rawTarget;
  } else if (rawTarget instanceof Node) {
    element = rawTarget.parentElement;
  } else {
    element = document.body ?? document.documentElement;
  }
  return element;
}

function buildTargetDescriptor(rawTarget: EventTarget | null): PageEventTarget {
  const el = normalizeTargetElement(rawTarget);
  const eid = el ? ensureElementEid(el) : 'eid_document';
  const tag = el ? el.tagName.toLowerCase() : 'document';
  const elementType = el ? resolveElementType(el, tag) : 'document';
  const id = el ? readSafeAttr(el, 'id') : undefined;
  const name = el ? readSafeAttr(el, 'name') : undefined;
  const role = el ? readSafeAttr(el, 'role') : undefined;
  const text = el ? readSafeElementText(el) : undefined;
  const rect = buildTargetRect(el);
  const group = el ? resolveElementGroup(el, tag) : undefined;
  return {
    eid,
    tag,
    elementType,
    ...(id ? { id } : {}),
    ...(name ? { name } : {}),
    ...(role ? { role } : {}),
    ...(text ? { text } : {}),
    rect,
    ...(group ? { group } : {}),
  };
}

function createAndRecordUserAction(
  eventType: PageEventType,
  now: number,
): { actionHash: string; origin: PageEventOrigin } {
  const globalRef = getShardGlobal();
  const newHash = createUserActionHash('usr');
  if (eventType === 'drag') {
    globalRef.__nhikoUserDragAction = { actionHash: newHash, expiresAt: now + 2000 };
  }
  return { actionHash: newHash, origin: 'user' };
}

function hasActiveAssistedStamp(now: number): boolean {
  const globalRef = getShardGlobal();
  const activeAssisted = globalRef.__nhikoActiveAction;
  return Boolean(activeAssisted && activeAssisted.actionHash && activeAssisted.expiresAt > now);
}

function resolveEventActionStamp(eventType: PageEventType): {
  actionHash: string;
  origin: PageEventOrigin;
} {
  const globalRef = getShardGlobal();
  const now = Date.now();
  const activeAssisted = globalRef.__nhikoActiveAction;
  const hasActiveAssisted = hasActiveAssistedStamp(now);
  const activeDrag = globalRef.__nhikoUserDragAction;
  const hasActiveDrag = Boolean(
    (eventType === 'drag' || eventType === 'drop') &&
      activeDrag &&
      activeDrag.actionHash &&
      activeDrag.expiresAt > now,
  );
  let stamp: { actionHash: string; origin: PageEventOrigin };
  if (hasActiveAssisted && activeAssisted) {
    stamp = { actionHash: activeAssisted.actionHash, origin: 'assisted' };
  } else if (hasActiveDrag && activeDrag) {
    stamp = { actionHash: activeDrag.actionHash, origin: 'user' };
  } else {
    stamp = createAndRecordUserAction(eventType, now);
  }
  return stamp;
}

function isOutlineElementVisible(el: Element): boolean {
  const ariaHidden = el.getAttribute('aria-hidden');
  const isHiddenAttr = el.hasAttribute('hidden');
  let visible = false;
  if (ariaHidden !== 'true' && !isHiddenAttr) {
    const style = window.getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    visible = style.display !== 'none' && style.visibility !== 'hidden' && rect.height >= 4;
  }
  return visible;
}

function normalizeOutlineHeadingText(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, INTERACTION_PAGE_OUTLINE_MAX_HEADING_CHARS);
}

function readOutlineHeading(el: Element): string {
  const ariaLabel = (el.getAttribute('aria-label') ?? '').trim();
  const tag = el.tagName.toLowerCase();
  const isHeadingTag = tag === 'h1' || tag === 'h2' || tag === 'h3';
  const childHeading =
    !ariaLabel && !isHeadingTag
      ? el.querySelector(':scope > h1, :scope > h2, :scope > h3')
      : null;
  const childText = childHeading ? (childHeading.textContent ?? '').trim() : '';
  const fallbackText = !ariaLabel && !childText ? (readSafeElementText(el) ?? '') : '';
  const rawHeading = ariaLabel || childText || fallbackText;
  return normalizeOutlineHeadingText(rawHeading);
}

function readStickyHeaderBottom(el: Element, maxAllowedHeight: number): number {
  let bottom = 0;
  const hasStyleFn = typeof window.getComputedStyle === 'function';
  const style = hasStyleFn ? (window.getComputedStyle(el) as CSSStyleDeclaration | null) : null;
  const pos = style?.position ?? '';
  const isFixedOrSticky = pos === 'fixed' || pos === 'sticky';
  const isVisible = Boolean(
    style &&
      style.display !== 'none' &&
      style.visibility !== 'hidden' &&
      style.opacity !== '0' &&
      isFixedOrSticky,
  );
  if (isVisible && typeof el.getBoundingClientRect === 'function') {
    const rect = el.getBoundingClientRect();
    const nearTop =
      rect.top <= INTERACTION_PAGE_OUTLINE_STICKY_HEADER_TOP_PX &&
      rect.bottom > 0 &&
      rect.height <= maxAllowedHeight;
    bottom = nearTop ? Math.round(rect.bottom) : 0;
  }
  return bottom;
}

function detectStickyHeaderHeight(viewportHeight: number): number {
  let maxBottom = 0;
  const maxAllowedHeight = Math.min(
    INTERACTION_PAGE_OUTLINE_STICKY_HEADER_MAX_PX,
    viewportHeight * 0.25,
  );
  const candidates =
    typeof document.querySelectorAll === 'function'
      ? document.querySelectorAll('header,nav,[role="banner"]')
      : [];
  for (let i = 0; i < candidates.length; i += 1) {
    const bottom = readStickyHeaderBottom(candidates[i], maxAllowedHeight);
    maxBottom = Math.max(maxBottom, bottom);
  }
  const boundedBottom = Math.max(0, maxBottom);
  return Math.min(INTERACTION_PAGE_OUTLINE_STICKY_HEADER_MAX_PX, boundedBottom);
}

function canUseParentAsContentRoot(parent: Element | null): parent is Element {
  let usable = false;
  if (parent && parent !== document.body && parent !== document.documentElement) {
    const headingCount =
      typeof parent.querySelectorAll === 'function'
        ? parent.querySelectorAll('h1,h2,h3').length
        : 1;
    usable = headingCount <= 1;
  }
  return usable;
}

function resolveOutlineContentRoot(el: Element): Element {
  const tag = el.tagName.toLowerCase();
  const isHeading = tag === 'h1' || tag === 'h2' || tag === 'h3';
  let root: Element = el;
  if (isHeading) {
    const parent = el.parentElement ?? null;
    const sibling = (el as { nextElementSibling?: Element | null }).nextElementSibling ?? null;
    const useParent = canUseParentAsContentRoot(parent);
    root = useParent && parent ? parent : (sibling ?? el);
  }
  return root;
}

function isOutlineSnippetParentValid(parent: Element | null): boolean {
  let valid = false;
  if (parent) {
    const tagUpper = parent.tagName.toUpperCase();
    const isAllowedTag = !EXCLUDED_TEXT_PARENT_TAGS.has(tagUpper);
    const isNotSensitive = !isSensitiveInput(parent);
    const isVisible = isElementVisibleStyle(parent);
    valid = isAllowedTag && isNotSensitive && isVisible;
  }
  return valid;
}

function walkOutlineSnippetText(walker: TreeWalker, maxCollectChars: number): string {
  const parts: string[] = [];
  let totalChars = 0;
  let visited = 0;
  let current = walker.nextNode();

  while (
    current !== null &&
    visited < INTERACTION_PAGE_OUTLINE_MAX_SNIPPET_TEXT_NODES &&
    totalChars < maxCollectChars
  ) {
    visited += 1;
    const rawPart = (current.nodeValue ?? '').replace(/\s+/g, ' ').trim();
    const parentValid = rawPart.length > 0 && isOutlineSnippetParentValid(current.parentElement);
    if (parentValid) {
      parts.push(rawPart);
      totalChars += rawPart.length + 1;
    }
    current = walker.nextNode();
  }

  return parts.join(' ');
}

function stripLeadingHeadingPrefix(text: string, heading: string): string {
  let result = text;
  const cleanHeading = heading.trim();
  const hasPrefix =
    cleanHeading.length > 0 && text.toLowerCase().startsWith(cleanHeading.toLowerCase());
  if (hasPrefix) {
    result = text.slice(cleanHeading.length).replace(/^[\s:|\-–—·]+/, '').trim();
  }
  return result;
}

function collectOutlineSectionSnippet(contentRoot: Element, heading: string): string | undefined {
  const maxCollectChars = INTERACTION_PAGE_OUTLINE_MAX_SNIPPET_CHARS + heading.length + 16;
  let rawText = '';
  if (typeof document.createTreeWalker === 'function') {
    const showText = typeof NodeFilter !== 'undefined' ? NodeFilter.SHOW_TEXT : 4;
    const walker = document.createTreeWalker(contentRoot, showText);
    rawText = walkOutlineSnippetText(walker, maxCollectChars);
  } else if (!isSensitiveInput(contentRoot) && isElementVisibleStyle(contentRoot)) {
    rawText = contentRoot.textContent ?? '';
  }
  const normalized = rawText.replace(/\s+/g, ' ').trim();
  const stripped = stripLeadingHeadingPrefix(normalized, heading);
  const clipped = stripped.slice(0, INTERACTION_PAGE_OUTLINE_MAX_SNIPPET_CHARS).trim();
  return clipped || undefined;
}

function computeOutlineScrollTargetY(
  docY: number,
  blockTop: number,
  height: number,
  scrollHeight: number,
  viewportHeight: number,
  stickyHeaderHeight: number,
): number {
  const maxScrollY = Math.max(0, scrollHeight - viewportHeight);
  const usableHeight = Math.max(0, viewportHeight - stickyHeaderHeight);
  const fitsInUsableViewport = height > 0 && height <= usableHeight - 32;
  const rawTarget = fitsInUsableViewport
    ? blockTop + height / 2 - (stickyHeaderHeight + viewportHeight) / 2
    : docY - stickyHeaderHeight - INTERACTION_PAGE_OUTLINE_HEADING_MARGIN_PX;
  const rounded = Math.round(rawTarget);
  const boundedLow = Math.max(0, rounded);
  return Math.min(maxScrollY, boundedLow);
}

function isFixedElement(el: Element): boolean {
  const hasStyleFn = typeof window.getComputedStyle === 'function';
  const style = hasStyleFn ? (window.getComputedStyle(el) as CSSStyleDeclaration | null) : null;
  return style?.position === 'fixed';
}

function toOutlineSectionCandidate(
  el: Element,
  scrollY: number,
  scrollHeight: number,
  viewportHeight: number,
  stickyHeaderHeight: number,
): PageOutlineSection | null {
  const visible = isOutlineElementVisible(el);
  const heading = visible ? readOutlineHeading(el) : '';
  let section: PageOutlineSection | null = null;
  if (visible && heading) {
    const eid = ensureElementEid(el);
    const rect = el.getBoundingClientRect();
    const effectiveScrollY = isFixedElement(el) ? 0 : scrollY;
    const rawDocY = Math.round(rect.top + effectiveScrollY);
    const docY = Math.max(0, rawDocY);
    const rawPct = scrollHeight > 0 ? Math.round((docY / scrollHeight) * 100) : 0;
    const yPct = Math.min(100, rawPct);
    const contentRoot = resolveOutlineContentRoot(el);
    const contentRect =
      typeof contentRoot.getBoundingClientRect === 'function'
        ? contentRoot.getBoundingClientRect()
        : rect;
    const blockTop = Math.max(0, Math.round(contentRect.top + effectiveScrollY));
    const height = Math.max(0, Math.round(contentRect.height));
    const scrollTargetY = computeOutlineScrollTargetY(
      docY,
      blockTop,
      height,
      scrollHeight,
      viewportHeight,
      stickyHeaderHeight,
    );
    const snippet = collectOutlineSectionSnippet(contentRoot, heading);
    section = {
      eid,
      heading,
      docY,
      yPct,
      height,
      scrollTargetY,
      ...(snippet ? { snippet } : {}),
    };
  }
  return section;
}

function tryAppendOutlineSection(
  acc: { sections: PageOutlineSection[]; seenKeys: Set<string>; lastDocY: number },
  candidate: PageOutlineSection,
): void {
  const key = candidate.heading.toLowerCase();
  const isSeen = acc.seenKeys.has(key);
  const gap = acc.lastDocY >= 0 ? Math.abs(candidate.docY - acc.lastDocY) : Infinity;
  const isTooClose = gap < INTERACTION_PAGE_OUTLINE_MIN_DOC_Y_GAP;
  const underCap = acc.sections.length < INTERACTION_PAGE_OUTLINE_MAX_SECTIONS;
  if (underCap && !isSeen && !isTooClose) {
    acc.seenKeys.add(key);
    acc.lastDocY = candidate.docY;
    acc.sections.push(candidate);
  }
}

export function buildPageOutline(): PageOutline {
  const docEl = document.documentElement;
  const rawScrollHeight = Math.round(docEl?.scrollHeight || 0);
  const scrollHeight = Math.max(0, rawScrollHeight);
  const rawViewportHeight = Math.round(window.innerHeight || 0);
  const viewportHeight = Math.max(0, rawViewportHeight);
  const scrollY = window.scrollY || 0;
  const stickyHeaderHeight = detectStickyHeaderHeight(viewportHeight);
  const nodeList = document.querySelectorAll(INTERACTION_PAGE_OUTLINE_SELECTOR);
  const elements = Array.from(nodeList);
  const candidates = elements
    .map((el) =>
      toOutlineSectionCandidate(el, scrollY, scrollHeight, viewportHeight, stickyHeaderHeight),
    )
    .filter((item): item is PageOutlineSection => item !== null);
  candidates.sort((a, b) => a.docY - b.docY);
  const acc = {
    sections: [] as PageOutlineSection[],
    seenKeys: new Set<string>(),
    lastDocY: -1,
  };
  for (const candidate of candidates) {
    tryAppendOutlineSection(acc, candidate);
  }
  return {
    scrollHeight,
    viewportHeight,
    sections: acc.sections,
  };
}

interface ViewportBounds {
  vw: number;
  vh: number;
}

interface ShadowRootEntry {
  root: ParentNode;
  depth: number;
}

interface TextExcerptAccumulator {
  parts: string[];
  totalChars: number;
  lastSnippet: string;
}

interface IndexedPageControlEntry {
  element: Element;
  control: PageControl;
}

interface PageControlsCollection {
  pageControls: PageControls | null;
  indexedElements: Set<Element>;
}

interface ResolvedPageControls {
  pageControls: PageControls | null;
  indexedElements: ReadonlySet<Element>;
}

function normalizeSnippet(raw: string, maxChars: number): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, maxChars);
}

function clampViewportCoordinate(value: number): number {
  const clampedHigh = Math.min(1000, value);
  const clamped = Math.max(0, clampedHigh);
  return clamped;
}

function rectIntersectsViewport(rect: DOMRect, bounds: ViewportBounds): boolean {
  return (
    rect.bottom > 0 &&
    rect.top < bounds.vh &&
    rect.right > 0 &&
    rect.left < bounds.vw
  );
}

function isElementVisibleStyle(el: Element): boolean {
  const ariaHidden = el.getAttribute('aria-hidden');
  const isHiddenAttr = el.hasAttribute('hidden');
  let visible = false;
  if (ariaHidden !== 'true' && !isHiddenAttr) {
    const style = window.getComputedStyle(el);
    visible =
      style.display !== 'none' &&
      style.visibility !== 'hidden' &&
      style.opacity !== '0';
  }
  return visible;
}

function getVisibleViewportRect(
  el: Element,
  bounds: ViewportBounds,
  minWidth: number,
  minHeight: number,
): DOMRect | null {
  let visibleRect: DOMRect | null = null;
  const styleVisible = isElementVisibleStyle(el);
  if (styleVisible && typeof el.getBoundingClientRect === 'function') {
    const rect = el.getBoundingClientRect();
    const bigEnough = rect.width >= minWidth && rect.height >= minHeight;
    const inViewport = rectIntersectsViewport(rect, bounds);
    visibleRect = bigEnough && inViewport ? rect : null;
  }
  return visibleRect;
}

function enqueueOpenShadowRootsFromList(
  nodes: ArrayLike<Element>,
  limit: number,
  nextDepth: number,
  queue: ShadowRootEntry[],
  seenRoots: Set<ParentNode>,
): void {
  for (let i = 0; i < limit; i += 1) {
    const shadow = (nodes[i] as Element & { shadowRoot?: ShadowRoot | null }).shadowRoot;
    if (shadow && !seenRoots.has(shadow)) {
      seenRoots.add(shadow);
      queue.push({ root: shadow, depth: nextDepth });
    }
  }
}

function collectReachableRoots(startRoot: ParentNode): ParentNode[] {
  const roots: ParentNode[] = [startRoot];
  const seenRoots = new Set<ParentNode>([startRoot]);
  const queue: ShadowRootEntry[] = [{ root: startRoot, depth: 0 }];
  const directShadow = (startRoot as Element & { shadowRoot?: ShadowRoot | null }).shadowRoot;
  if (directShadow && !seenRoots.has(directShadow)) {
    seenRoots.add(directShadow);
    queue.push({ root: directShadow, depth: 1 });
  }
  let remainingBudget = INTERACTION_PAGE_VIEWPORT_MAX_SHADOW_SCAN_NODES;
  let cursor = 0;

  while (cursor < queue.length) {
    const current = queue[cursor];
    cursor += 1;
    const canDescend =
      current.depth < INTERACTION_PAGE_VIEWPORT_MAX_SHADOW_DEPTH &&
      remainingBudget > 0 &&
      typeof current.root.querySelectorAll === 'function';
    if (canDescend) {
      const nodes = current.root.querySelectorAll('*');
      const limit = Math.min(nodes.length, remainingBudget);
      remainingBudget -= limit;
      enqueueOpenShadowRootsFromList(nodes, limit, current.depth + 1, queue, seenRoots);
    }
  }

  for (let i = 1; i < queue.length; i += 1) {
    roots.push(queue[i].root);
  }
  return roots;
}

function readAssociatedLabelText(el: Element): string {
  const labelledEl = el as { labels?: ArrayLike<Element> | null };
  const firstLabel =
    labelledEl.labels && labelledEl.labels.length > 0 ? labelledEl.labels[0] : null;
  const wrappingLabel =
    !firstLabel && typeof el.closest === 'function' ? el.closest('label') : null;
  const labelNode = firstLabel ?? wrappingLabel;
  return labelNode ? (labelNode.textContent ?? '') : '';
}

function readChildImgAlt(el: Element): string {
  const img = typeof el.querySelector === 'function' ? el.querySelector('img[alt]') : null;
  return img ? (img.getAttribute('alt') ?? '') : '';
}

function readViewportControlText(el: Element, tag: string): string | undefined {
  let result: string | undefined;
  if (!isSensitiveInput(el)) {
    const ariaLabel = el.getAttribute('aria-label') ?? '';
    const assocLabel = ariaLabel ? '' : readAssociatedLabelText(el);
    const titleAttr = el.getAttribute('title') ?? '';
    const placeholderAttr = el.getAttribute('placeholder') ?? '';
    const htmlEl = el as HTMLElement;
    const bodyText = tag === 'select' ? '' : (htmlEl.innerText || el.textContent || '');
    const imgAlt = readChildImgAlt(el);
    const raw = ariaLabel || assocLabel || titleAttr || placeholderAttr || bodyText || imgAlt;
    const clean = normalizeSnippet(raw, INTERACTION_PAGE_VIEWPORT_MAX_CONTROL_TEXT_CHARS);
    result = clean || undefined;
  }
  return result;
}

function readSelectSelectedText(el: Element): string {
  const selectEl = el as HTMLSelectElement;
  const selectedIdx = typeof selectEl.selectedIndex === 'number' ? selectEl.selectedIndex : -1;
  const options = selectEl.options;
  const selectedOption =
    options && selectedIdx >= 0 && selectedIdx < options.length ? options[selectedIdx] : null;
  return selectedOption ? (selectedOption.textContent ?? selectedOption.text ?? '') : '';
}

function readViewportControlValue(
  el: Element,
  tag: string,
  inputType?: string,
): string | undefined {
  let raw = '';
  const allowed = !isSensitiveInput(el);
  const isValueInput =
    tag === 'input' && Boolean(inputType) && !NON_VALUE_INPUT_TYPES.has(inputType ?? '');
  if (allowed && tag === 'select') {
    raw = readSelectSelectedText(el);
  } else if (allowed && (isValueInput || tag === 'textarea')) {
    const field = el as { value?: unknown };
    raw = typeof field.value === 'string' ? field.value : (el.getAttribute('value') ?? '');
  }
  const clean = normalizeSnippet(raw, INTERACTION_PAGE_VIEWPORT_MAX_CONTROL_VALUE_CHARS);
  return clean || undefined;
}

function readViewportControlState(el: Element): string | undefined {
  const states: string[] = [];
  const field = el as { checked?: unknown; disabled?: unknown; selected?: unknown };
  const isChecked = field.checked === true || el.getAttribute('aria-checked') === 'true';
  const isSelected = field.selected === true || el.getAttribute('aria-selected') === 'true';
  const isExpanded = el.getAttribute('aria-expanded') === 'true';
  const isPressed = el.getAttribute('aria-pressed') === 'true';
  const ariaCurrent = (el.getAttribute('aria-current') ?? '').trim().toLowerCase();
  const isCurrent = Boolean(ariaCurrent) && ariaCurrent !== 'false';
  const isDisabled =
    field.disabled === true ||
    el.hasAttribute('disabled') ||
    el.getAttribute('aria-disabled') === 'true';

  if (isChecked) {
    states.push('checked');
  }
  if (isSelected) {
    states.push('selected');
  }
  if (isExpanded) {
    states.push('expanded');
  }
  if (isPressed) {
    states.push('pressed');
  }
  if (isCurrent) {
    states.push('current');
  }
  if (isDisabled) {
    states.push('disabled');
  }
  return states.length > 0 ? states.join(',') : undefined;
}

function toViewportControl(el: Element, bounds: ViewportBounds): PageViewportControl | null {
  const tag = el.tagName.toLowerCase();
  const inputType =
    tag === 'input'
      ? (el.getAttribute('type') ?? 'text').trim().toLowerCase() || 'text'
      : undefined;
  const isHiddenInput = tag === 'input' && inputType === 'hidden';
  const rect = isHiddenInput ? null : getVisibleViewportRect(el, bounds, 4, 4);
  let control: PageViewportControl | null = null;

  if (rect) {
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const rawX = Math.round((centerX / bounds.vw) * 1000);
    const rawY = Math.round((centerY / bounds.vh) * 1000);
    const x = clampViewportCoordinate(rawX);
    const y = clampViewportCoordinate(rawY);
    const role = readSafeAttr(el, 'role');
    const text = readViewportControlText(el, tag);
    const value = readViewportControlValue(el, tag, inputType);
    const state = readViewportControlState(el);
    control = {
      tag,
      ...(role ? { role } : {}),
      ...(inputType ? { type: inputType } : {}),
      ...(text ? { text } : {}),
      ...(value ? { value } : {}),
      ...(state ? { state } : {}),
      x,
      y,
    };
  }
  return control;
}

function isNearDuplicateControl(
  existing: readonly PageViewportControl[],
  candidate: PageViewportControl,
): boolean {
  const candidateText = (candidate.text ?? '').toLowerCase();
  return existing.some((item) => {
    const itemText = (item.text ?? '').toLowerCase();
    const sameText = itemText === candidateText;
    const closeX = Math.abs(item.x - candidate.x) <= INTERACTION_PAGE_VIEWPORT_CONTROL_DEDUPE_DELTA;
    const closeY = Math.abs(item.y - candidate.y) <= INTERACTION_PAGE_VIEWPORT_CONTROL_DEDUPE_DELTA;
    return sameText && closeX && closeY;
  });
}

function pushControlIfValid(
  controls: PageViewportControl[],
  control: PageViewportControl | null,
  shouldPush: boolean,
): number {
  let added = 0;
  if (shouldPush && control !== null) {
    controls.push(control);
    added = 1;
  }
  return added;
}

function appendMatchedControls(
  matches: ArrayLike<Element>,
  bounds: ViewportBounds,
  controls: PageViewportControl[],
  seenElements: Set<Element>,
): number {
  let addedCount = 0;
  for (let i = 0; i < matches.length; i += 1) {
    const underCap = controls.length < INTERACTION_PAGE_VIEWPORT_MAX_CONTROLS;
    const el = matches[i];
    const isNew = underCap && !seenElements.has(el);
    if (isNew) {
      seenElements.add(el);
      const control = toViewportControl(el, bounds);
      const shouldPush = control !== null && !isNearDuplicateControl(controls, control);
      addedCount += pushControlIfValid(controls, control, shouldPush);
    }
  }
  return addedCount;
}

function appendControlsFromRoot(
  root: ParentNode,
  bounds: ViewportBounds,
  controls: PageViewportControl[],
  seenElements: Set<Element>,
): number {
  let addedCount = 0;
  const canQuery =
    controls.length < INTERACTION_PAGE_VIEWPORT_MAX_CONTROLS &&
    typeof root.querySelectorAll === 'function';
  if (canQuery) {
    const matches = root.querySelectorAll(INTERACTION_PAGE_VIEWPORT_CONTROL_SELECTOR);
    addedCount = appendMatchedControls(matches, bounds, controls, seenElements);
  }
  return addedCount;
}

function isModalOverlayElement(el: Element): boolean {
  let isModal = false;
  if (typeof el.matches === 'function') {
    isModal = el.matches(INTERACTION_PAGE_VIEWPORT_MODAL_SELECTOR);
  } else {
    const tag = el.tagName.toLowerCase();
    const role = (el.getAttribute('role') ?? '').trim().toLowerCase();
    const ariaModal = (el.getAttribute('aria-modal') ?? '').trim().toLowerCase();
    isModal =
      role === 'dialog' || ariaModal === 'true' || (tag === 'dialog' && el.hasAttribute('open'));
  }
  return isModal;
}

function compareOverlayPriority(a: Element, b: Element): number {
  const aModal = isModalOverlayElement(a) ? 1 : 0;
  const bModal = isModalOverlayElement(b) ? 1 : 0;
  return bModal - aModal;
}

function appendUniqueVisibleOverlays(
  found: ArrayLike<Element>,
  bounds: ViewportBounds,
  overlays: Element[],
  seen: Set<Element>,
): void {
  for (let i = 0; i < found.length; i += 1) {
    const el = found[i];
    const isNew = !seen.has(el);
    const rect = isNew
      ? getVisibleViewportRect(
          el,
          bounds,
          INTERACTION_PAGE_VIEWPORT_OVERLAY_MIN_SIZE_PX,
          INTERACTION_PAGE_VIEWPORT_OVERLAY_MIN_SIZE_PX,
        )
      : null;
    if (rect !== null) {
      seen.add(el);
      overlays.push(el);
    }
  }
}

function collectVisibleOverlays(roots: readonly ParentNode[], bounds: ViewportBounds): Element[] {
  const overlays: Element[] = [];
  const seen = new Set<Element>();
  for (const root of roots) {
    if (typeof root.querySelectorAll === 'function') {
      const found = root.querySelectorAll(INTERACTION_PAGE_VIEWPORT_OVERLAY_SELECTOR);
      appendUniqueVisibleOverlays(found, bounds, overlays, seen);
    }
  }
  overlays.sort(compareOverlayPriority);
  return overlays;
}

function collectOverlayControls(
  overlays: readonly Element[],
  bounds: ViewportBounds,
  controls: PageViewportControl[],
  seenElements: Set<Element>,
): boolean {
  let modalContributed = false;
  for (const overlay of overlays) {
    const overlayRoots = collectReachableRoots(overlay);
    let addedForOverlay = 0;
    for (const root of overlayRoots) {
      addedForOverlay += appendControlsFromRoot(root, bounds, controls, seenElements);
    }
    if (addedForOverlay > 0 && isModalOverlayElement(overlay)) {
      modalContributed = true;
    }
  }
  return modalContributed;
}

function isTextParentReadableInViewport(parent: Element | null, bounds: ViewportBounds): boolean {
  let readable = false;
  if (parent) {
    const tagUpper = parent.tagName.toUpperCase();
    const isAllowedTag = !EXCLUDED_TEXT_PARENT_TAGS.has(tagUpper);
    const isNotSensitive = !isSensitiveInput(parent);
    const visibleParentRect =
      isAllowedTag && isNotSensitive ? getVisibleViewportRect(parent, bounds, 1, 1) : null;
    readable = visibleParentRect !== null;
  }
  return readable;
}

function isTextNodeInViewport(textNode: Node, range: Range, bounds: ViewportBounds): boolean {
  let inViewport = false;
  const parent = textNode.parentElement;
  if (isTextParentReadableInViewport(parent, bounds)) {
    range.selectNodeContents(textNode);
    const rect = range.getBoundingClientRect();
    inViewport = rect.width >= 1 && rect.height >= 1 && rectIntersectsViewport(rect, bounds);
  }
  return inViewport;
}

function appendTextExcerptSnippet(acc: TextExcerptAccumulator, snippet: string): void {
  const separatorLen = acc.parts.length > 0 ? 3 : 0;
  const remaining = INTERACTION_PAGE_VIEWPORT_MAX_TEXT_CHARS - acc.totalChars - separatorLen;
  const canAppend = snippet.length > 0 && snippet !== acc.lastSnippet && remaining > 0;
  if (canAppend) {
    const clipped = snippet.slice(0, remaining);
    acc.parts.push(clipped);
    acc.totalChars += separatorLen + clipped.length;
    acc.lastSnippet = snippet;
  }
}

function walkViewportTextNodes(
  walker: TreeWalker,
  range: Range,
  bounds: ViewportBounds,
): string {
  const acc: TextExcerptAccumulator = { parts: [], totalChars: 0, lastSnippet: '' };
  let visited = 0;
  let current = walker.nextNode();

  while (
    current !== null &&
    visited < INTERACTION_PAGE_VIEWPORT_MAX_TEXT_NODES &&
    acc.totalChars < INTERACTION_PAGE_VIEWPORT_MAX_TEXT_CHARS
  ) {
    visited += 1;
    const rawText = (current.nodeValue ?? '').replace(/\s+/g, ' ').trim();
    const isVisibleText = rawText.length > 0 && isTextNodeInViewport(current, range, bounds);
    if (isVisibleText) {
      appendTextExcerptSnippet(acc, rawText);
    }
    current = walker.nextNode();
  }

  return acc.parts.join(' | ');
}

function collectViewportTextExcerpt(bounds: ViewportBounds): string {
  let excerpt = '';
  const body = document.body;
  const canWalk =
    Boolean(body) &&
    typeof document.createTreeWalker === 'function' &&
    typeof document.createRange === 'function';
  if (canWalk && body) {
    const showText = typeof NodeFilter !== 'undefined' ? NodeFilter.SHOW_TEXT : 4;
    const walker = document.createTreeWalker(body, showText);
    const range = document.createRange();
    excerpt = walkViewportTextNodes(walker, range, bounds);
  }
  return excerpt;
}

function isLargeVisibleMedia(el: Element, bounds: ViewportBounds): boolean {
  const isCanvas = el.tagName.toLowerCase() === 'canvas';
  const minW = isCanvas
    ? INTERACTION_PAGE_VIEWPORT_CANVAS_MIN_SIZE_PX
    : INTERACTION_PAGE_VIEWPORT_MEDIA_MIN_WIDTH_PX;
  const minH = isCanvas
    ? INTERACTION_PAGE_VIEWPORT_CANVAS_MIN_SIZE_PX
    : INTERACTION_PAGE_VIEWPORT_MEDIA_MIN_HEIGHT_PX;
  const rect = getVisibleViewportRect(el, bounds, minW, minH);
  return rect !== null;
}

function rootHasVisibleMedia(root: ParentNode, bounds: ViewportBounds): boolean {
  let found = false;
  if (typeof root.querySelectorAll === 'function') {
    const nodes = root.querySelectorAll(INTERACTION_PAGE_VIEWPORT_MEDIA_SELECTOR);
    for (let i = 0; i < nodes.length && !found; i += 1) {
      found = isLargeVisibleMedia(nodes[i], bounds);
    }
  }
  return found;
}

function detectViewportMedia(roots: readonly ParentNode[], bounds: ViewportBounds): boolean {
  let hasMedia = false;
  for (let i = 0; i < roots.length && !hasMedia; i += 1) {
    hasMedia = rootHasVisibleMedia(roots[i], bounds);
  }
  return hasMedia;
}

function isExcludedElementVisibleInViewport(el: Element, bounds: ViewportBounds): boolean {
  const visible = isElementVisibleStyle(el);
  const rect = visible ? getVisibleViewportRect(el, bounds, 4, 4) : null;
  return rect !== null;
}

function excludeIndexedPageControls(
  excludedElements: ReadonlySet<Element> | undefined,
  bounds: ViewportBounds,
  seenElements: Set<Element>,
): boolean {
  let hasExcludedViewportControl: boolean = false;
  if (excludedElements) {
    for (const el of excludedElements) {
      seenElements.add(el);
      const inViewport: boolean = hasExcludedViewportControl
        ? false
        : isExcludedElementVisibleInViewport(el, bounds);
      hasExcludedViewportControl = hasExcludedViewportControl || inViewport;
    }
  }
  return hasExcludedViewportControl;
}

export function buildPageViewportMap(
  excludedElements?: ReadonlySet<Element>,
): PageViewportMap | null {
  const rawVw = window.innerWidth || 0;
  const rawVh = window.innerHeight || 0;
  const vw = Math.max(1, rawVw);
  const vh = Math.max(1, rawVh);
  const bounds: ViewportBounds = { vw, vh };
  const roots = collectReachableRoots(document);
  const overlays = collectVisibleOverlays(roots, bounds);
  const controls: PageViewportControl[] = [];
  const seenElements = new Set<Element>();
  const inOverlay = collectOverlayControls(overlays, bounds, controls, seenElements);
  const hasExcludedViewportControl = excludeIndexedPageControls(
    excludedElements,
    bounds,
    seenElements,
  );

  for (const root of roots) {
    appendControlsFromRoot(root, bounds, controls, seenElements);
  }

  const textExcerpt = collectViewportTextExcerpt(bounds);
  const hasMedia = detectViewportMedia(roots, bounds);
  const isMeaningful =
    controls.length > 0 ||
    hasExcludedViewportControl ||
    textExcerpt.length >= INTERACTION_PAGE_VIEWPORT_MIN_TEXT_CHARS;

  let map: PageViewportMap | null = null;
  if (isMeaningful) {
    map = {
      controls,
      textExcerpt,
      hasMedia,
      ...(inOverlay ? { inOverlay: true } : {}),
    };
  }
  return map;
}

function hasFilterAttributeHint(el: Element): boolean {
  let cursor: Element | null = el;
  let matched = false;
  for (let depth = 0; depth < 3 && cursor && !matched; depth += 1) {
    const idVal = cursor.getAttribute('id') ?? '';
    const classVal = cursor.getAttribute('class') ?? '';
    const nameVal = cursor.getAttribute('name') ?? '';
    const ariaVal = cursor.getAttribute('aria-label') ?? '';
    const testIdVal = cursor.getAttribute('data-testid') ?? '';
    const combined = `${idVal} ${classVal} ${nameVal} ${ariaVal} ${testIdVal}`;
    matched = STRUCTURAL_FILTER_HINT_PATTERN.test(combined);
    cursor = cursor.parentElement;
  }
  return matched;
}

function isInFilterOrSearchRegion(el: Element): boolean {
  const closestRegion =
    typeof el.closest === 'function'
      ? el.closest(INTERACTION_PAGE_PAGE_CONTROLS_FILTER_REGION_SELECTOR)
      : null;
  const regionTag = closestRegion ? closestRegion.tagName.toLowerCase() : '';
  const isAsideOrSearch =
    regionTag === 'aside' ||
    closestRegion?.getAttribute('role') === 'search' ||
    closestRegion?.getAttribute('role') === 'region' ||
    regionTag === 'fieldset';
  const hasHint = isAsideOrSearch ? true : hasFilterAttributeHint(el);
  return hasHint;
}

function isEligiblePageControl(
  el: Element,
  tag: string,
  inputType: string | undefined,
  role: string | undefined,
): boolean {
  let eligible = false;
  if (tag === 'input') {
    eligible = inputType !== 'hidden';
  } else if (tag === 'select' || tag === 'textarea' || tag === 'button') {
    eligible = true;
  } else if (role && FILTER_ROLE_SET.has(role)) {
    eligible = true;
  } else {
    const closestRegion =
      typeof el.closest === 'function'
        ? el.closest(INTERACTION_PAGE_PAGE_CONTROLS_FILTER_REGION_SELECTOR)
        : null;
    const inRegion = Boolean(closestRegion);
    eligible = inRegion || hasFilterAttributeHint(el);
  }
  return eligible;
}

function classifyPageControlCategory(
  el: Element,
  tag: string,
  inputType: string | undefined,
  role: string | undefined,
): PageControlCategory {
  const rawType = (el.getAttribute('type') ?? '').trim().toLowerCase();
  const closestForm = typeof el.closest === 'function' ? el.closest('form') : null;
  const isInsideForm = Boolean(closestForm);
  const isFormSubmit =
    (tag === 'input' && inputType === 'submit') ||
    (tag === 'button' && rawType === 'submit') ||
    (tag === 'button' && rawType !== 'button' && rawType !== 'reset' && isInsideForm);
  const inFilterRegion = isInFilterOrSearchRegion(el);
  const isFilterControl =
    inputType === 'checkbox' ||
    inputType === 'radio' ||
    role === 'checkbox' ||
    role === 'radio' ||
    role === 'switch' ||
    role === 'slider' ||
    role === 'option' ||
    (tag === 'select' && (!isInsideForm || inFilterRegion)) ||
    ((tag === 'a' || LINK_OR_ACTION_ROLE_SET.has(role ?? '')) && inFilterRegion);
  const editableAttr = el.getAttribute('contenteditable');
  const isFormFill =
    tag === 'textarea' ||
    tag === 'select' ||
    (tag === 'input' && TEXT_INPUT_TYPE_SET.has(inputType ?? 'text')) ||
    role === 'textbox' ||
    role === 'searchbox' ||
    role === 'combobox' ||
    editableAttr === 'true' ||
    editableAttr === '';

  let category: PageControlCategory = 'navigation';
  if (isFormSubmit) {
    category = 'form_submit';
  } else if (isFilterControl) {
    category = 'filter';
  } else if (isFormFill) {
    category = 'form_fill';
  }
  return category;
}

function readPageControlGroup(el: Element): string | undefined {
  const fieldset = typeof el.closest === 'function' ? el.closest('fieldset') : null;
  const legend = fieldset && typeof fieldset.querySelector === 'function'
    ? fieldset.querySelector('legend')
    : null;
  const container =
    !legend && typeof el.closest === 'function'
      ? el.closest('aside,form,section,[role="group"],[role="radiogroup"],[role="region"],[role="search"]')
      : null;
  const containerAria = container ? (container.getAttribute('aria-label') ?? '') : '';
  const containerHeading =
    container && !containerAria && typeof container.querySelector === 'function'
      ? container.querySelector('h1,h2,h3,h4,h5,h6,[role="heading"],legend')
      : null;
  const rawGroup =
    legend?.textContent ?? containerAria ?? containerHeading?.textContent ?? '';
  const cleanGroup = normalizeSnippet(rawGroup, INTERACTION_PAGE_PAGE_CONTROLS_MAX_GROUP_CHARS);
  return cleanGroup || undefined;
}

function readPageControlLabel(el: Element, tag: string, inputType?: string): string {
  let labelText = '';
  if (isSensitiveInput(el)) {
    labelText = inputType === 'password' ? 'password' : 'protected';
  } else {
    const ariaLabel = el.getAttribute('aria-label') ?? '';
    const assocLabel = ariaLabel ? '' : readAssociatedLabelText(el);
    const titleAttr = el.getAttribute('title') ?? '';
    const placeholderAttr = el.getAttribute('placeholder') ?? '';
    const htmlEl = el as HTMLElement;
    const bodyText = tag === 'select' ? '' : (htmlEl.innerText || el.textContent || '');
    const imgAlt = readChildImgAlt(el);
    const raw =
      ariaLabel || assocLabel || titleAttr || placeholderAttr || bodyText || imgAlt || inputType || tag;
    labelText = normalizeSnippet(raw, INTERACTION_PAGE_PAGE_CONTROLS_MAX_LABEL_CHARS);
  }
  return labelText || tag;
}

function readPageControlOptions(el: Element, tag: string): string[] | undefined {
  const selectEl = el as HTMLSelectElement;
  const domOptions =
    tag === 'select' && typeof el.querySelectorAll === 'function' ? el.querySelectorAll('option') : [];
  const rawOptions =
    tag !== 'select'
      ? []
      : selectEl.options && selectEl.options.length > 0
        ? Array.from(selectEl.options)
        : Array.from(domOptions);
  const collected: string[] = [];
  for (
    let i = 0;
    i < rawOptions.length && collected.length < INTERACTION_PAGE_PAGE_CONTROLS_MAX_OPTIONS;
    i += 1
  ) {
    const opt = rawOptions[i];
    const clean = normalizeSnippet(
      opt.textContent ?? (opt as HTMLOptionElement).text ?? '',
      INTERACTION_PAGE_PAGE_CONTROLS_MAX_OPTION_CHARS,
    );
    if (clean) {
      collected.push(clean);
    }
  }
  return collected.length > 0 ? collected : undefined;
}

function resolvePageControlKind(
  tag: string,
  inputType: string | undefined,
  role: string | undefined,
): string {
  let kind = tag;
  if (tag === 'input' && inputType) {
    kind = inputType;
  } else if (role) {
    kind = role;
  } else if (tag === 'a') {
    kind = 'link';
  }
  return kind;
}

function toPageControl(el: Element, bounds: ViewportBounds): PageControl | null {
  const tag = el.tagName.toLowerCase();
  const inputType =
    tag === 'input'
      ? (el.getAttribute('type') ?? 'text').trim().toLowerCase() || 'text'
      : undefined;
  const role = readSafeAttr(el, 'role');
  const eligible = isEligiblePageControl(el, tag, inputType, role);
  const styleVisible = eligible && isElementVisibleStyle(el);
  const rawRect =
    styleVisible && typeof el.getBoundingClientRect === 'function'
      ? el.getBoundingClientRect()
      : null;
  const rect = rawRect && rawRect.width >= 4 && rawRect.height >= 4 ? rawRect : null;
  let control: PageControl | null = null;

  if (rect) {
    const eid = ensureElementEid(el);
    const kind = resolvePageControlKind(tag, inputType, role);
    const label = readPageControlLabel(el, tag, inputType);
    const group = readPageControlGroup(el);
    const state = readViewportControlState(el);
    const value = readViewportControlValue(el, tag, inputType);
    const options = readPageControlOptions(el, tag);
    const scrollOffset = isFixedElement(el) ? 0 : window.scrollY || 0;
    const rawDocY = Math.round(rect.top + scrollOffset);
    const docY = Math.max(0, rawDocY);
    const inViewport = rectIntersectsViewport(rect, bounds);
    const actionCategory = classifyPageControlCategory(el, tag, inputType, role);
    const sensitive = isSensitiveFormField(el);
    control = {
      eid,
      kind,
      label,
      ...(group ? { group } : {}),
      ...(state ? { state } : {}),
      ...(value ? { value } : {}),
      ...(options ? { options } : {}),
      docY,
      inViewport,
      actionCategory,
      ...(sensitive ? { sensitive: true } : {}),
    };
  }
  return control;
}

function pushCategorizedPageControl(
  el: Element,
  control: PageControl | null,
  priorityEntries: IndexedPageControlEntry[],
  navigationEntries: IndexedPageControlEntry[],
): void {
  if (control) {
    const targetList =
      control.actionCategory === 'navigation' ? navigationEntries : priorityEntries;
    targetList.push({ element: el, control });
  }
}

function appendPageControlsFromRoot(
  root: ParentNode,
  bounds: ViewportBounds,
  priorityEntries: IndexedPageControlEntry[],
  navigationEntries: IndexedPageControlEntry[],
  seenElements: Set<Element>,
): void {
  const matches =
    typeof root.querySelectorAll === 'function'
      ? root.querySelectorAll(INTERACTION_PAGE_PAGE_CONTROLS_SELECTOR)
      : [];
  for (let i = 0; i < matches.length; i += 1) {
    const el = matches[i];
    if (!seenElements.has(el)) {
      seenElements.add(el);
      const control = toPageControl(el, bounds);
      pushCategorizedPageControl(el, control, priorityEntries, navigationEntries);
    }
  }
}

function collectPageControlsWithElements(): PageControlsCollection {
  const vw = Math.round(window.innerWidth || 0);
  const vh = Math.round(window.innerHeight || 0);
  const bounds: ViewportBounds = { vw, vh };
  let pageControls: PageControls | null = null;
  const indexedElements = new Set<Element>();
  if (bounds.vw > 0 && bounds.vh > 0) {
    const roots = collectReachableRoots(document);
    const priorityEntries: IndexedPageControlEntry[] = [];
    const navigationEntries: IndexedPageControlEntry[] = [];
    const seenElements = new Set<Element>();
    for (const root of roots) {
      appendPageControlsFromRoot(root, bounds, priorityEntries, navigationEntries, seenElements);
    }
    const mergedEntries = [...priorityEntries, ...navigationEntries].slice(
      0,
      INTERACTION_PAGE_PAGE_CONTROLS_MAX,
    );
    const controls: PageControl[] = [];
    for (const entry of mergedEntries) {
      controls.push(entry.control);
      indexedElements.add(entry.element);
    }
    pageControls = controls.length > 0 ? { controls } : null;
  }
  return { pageControls, indexedElements };
}

export function buildPageControls(): PageControls | null {
  const collected = collectPageControlsWithElements();
  return collected.pageControls;
}

function buildPageControlsSignature(url: string, pageControls: PageControls): string {
  const keys = pageControls.controls.map(
    (ctrl) => `${ctrl.eid}:${ctrl.kind}:${ctrl.label}:${ctrl.state ?? ''}:${ctrl.value ?? ''}`,
  );
  const joined = keys.join('|');
  return `${url}::${joined}`;
}

function resolvePageControlsForEvent(
  eventType: PageEventType,
  url: string,
): ResolvedPageControls {
  let pageControls: PageControls | null = null;
  let indexedElements: ReadonlySet<Element> = new Set<Element>();
  const isAllowedEvent = PAGE_CONTROLS_EVENT_TYPE_SET.has(eventType);
  const collected = isAllowedEvent ? collectPageControlsWithElements() : null;
  const candidate = collected?.pageControls ?? null;
  const hasControls = Boolean(candidate && candidate.controls.length > 0);
  if (hasControls && candidate && collected) {
    const globalRef = getShardGlobal();
    const signature = buildPageControlsSignature(url, candidate);
    const shouldEmit =
      eventType === 'load' || signature !== globalRef.__nhikoLastPageControlsSignature;
    globalRef.__nhikoLastPageControlsSignature = shouldEmit
      ? signature
      : globalRef.__nhikoLastPageControlsSignature;
    pageControls = shouldEmit ? candidate : null;
    indexedElements = shouldEmit ? collected.indexedElements : new Set<Element>();
  }
  return { pageControls, indexedElements };
}

function buildOutlineSignature(url: string, outline: PageOutline): string {
  const sectionKeys = outline.sections.map(
    (section) =>
      `${section.eid ?? ''}:${section.heading}:${section.docY}:${section.height ?? 0}:${section.snippet?.length ?? 0}`,
  );
  const joined = sectionKeys.join('|');
  return `${url}::${outline.scrollHeight}::${joined}`;
}

function resolveOutlineForEvent(eventType: PageEventType, url: string): PageOutline | null {
  let result: PageOutline | null = null;
  const candidate = OUTLINE_EVENT_TYPE_SET.has(eventType) ? buildPageOutline() : null;
  const hasSections = Boolean(candidate && candidate.sections.length > 0);
  if (hasSections && candidate) {
    const globalRef = getShardGlobal();
    const signature = buildOutlineSignature(url, candidate);
    const shouldEmit =
      eventType === 'load' || signature !== globalRef.__nhikoLastOutlineSignature;
    globalRef.__nhikoLastOutlineSignature = shouldEmit
      ? signature
      : globalRef.__nhikoLastOutlineSignature;
    result = shouldEmit ? candidate : null;
  }
  return result;
}

function emitPageEvent(
  eventType: PageEventType,
  rawTarget: EventTarget | null,
  detail?: Record<string, unknown>,
): void {
  const stamp = resolveEventActionStamp(eventType);
  const url = window.location.href;
  const outline = resolveOutlineForEvent(eventType, url);
  const { pageControls, indexedElements } = resolvePageControlsForEvent(eventType, url);
  const excludedElements = pageControls ? indexedElements : undefined;
  const shouldIncludeViewportMap = VIEWPORT_MAP_EVENT_TYPE_SET.has(eventType);
  const viewportMap = shouldIncludeViewportMap ? buildPageViewportMap(excludedElements) : null;
  const payload: RawShardPageEvent = {
    eventId: createCounterId('evt'),
    eventType,
    actionHash: stamp.actionHash,
    origin: stamp.origin,
    url,
    title: document.title || '',
    viewport: {
      width: Math.round(window.innerWidth || 0),
      height: Math.round(window.innerHeight || 0),
      scrollX: Math.round(window.scrollX || 0),
      scrollY: Math.round(window.scrollY || 0),
    },
    target: buildTargetDescriptor(rawTarget),
    ...(detail && Object.keys(detail).length > 0 ? { detail } : {}),
    ...(outline ? { outline } : {}),
    ...(viewportMap ? { viewportMap } : {}),
    ...(pageControls ? { pageControls } : {}),
    timestamp: Date.now(),
  };
  try {
    if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
      const sending = chrome.runtime.sendMessage({
        channel: INTERACTION_PAGE_RUNTIME_EVENT_CHANNEL,
        payload,
      });
      void Promise.resolve(sending).catch(() => undefined);
    }
  } catch {
    // Ignore invalidated extension context after reload
  }
}

function registerLifecycleListeners(): void {
  const readyState = document.readyState;
  switch (readyState) {
    case 'interactive': {
      emitPageEvent('DOMContentLoaded', document.documentElement);
      window.addEventListener(
        'load',
        () => {
          emitPageEvent('load', document.documentElement);
        },
        { once: true },
      );
      break;
    }
    case 'complete': {
      emitPageEvent('DOMContentLoaded', document.documentElement);
      emitPageEvent('load', document.documentElement);
      break;
    }
    default: {
      document.addEventListener(
        'DOMContentLoaded',
        () => {
          emitPageEvent('DOMContentLoaded', document.documentElement);
        },
        { once: true },
      );
      window.addEventListener(
        'load',
        () => {
          emitPageEvent('load', document.documentElement);
        },
        { once: true },
      );
      break;
    }
  }
}

function buildScrollEventDetail(target: EventTarget | null): ScrollEventDetail {
  const isElementContainer =
    target instanceof HTMLElement &&
    target !== document.body &&
    target !== document.documentElement;
  const scrollX = Math.round(isElementContainer ? target.scrollLeft : window.scrollX || 0);
  const scrollY = Math.round(isElementContainer ? target.scrollTop : window.scrollY || 0);
  const maxScrollY = isElementContainer
    ? Math.max(0, Math.round(target.scrollHeight - target.clientHeight))
    : Math.max(
        0,
        Math.round((document.documentElement?.scrollHeight || 0) - window.innerHeight),
      );
  const atBottom = maxScrollY <= 0 || scrollY >= maxScrollY - 4;
  return {
    scrollX,
    scrollY,
    maxScrollY,
    atBottom,
  };
}

function shouldEmitUserScroll(
  state: UserInteractionCoalesceState,
  detail: ScrollEventDetail,
  now: number,
): boolean {
  const elapsed = now - state.lastUserScrollEmitAt;
  const withinCooldown =
    state.lastUserScrollEmitAt > 0 && elapsed < INTERACTION_PAGE_USER_SCROLL_MIN_INTERVAL_MS;
  const deltaY = Math.abs(detail.scrollY - state.lastUserScrollY);
  const reachedTop = detail.scrollY === 0 && state.lastUserScrollY > 0;
  const reachedBottom = detail.atBottom && !state.lastUserScrollAtBottom;
  const belowDelta =
    deltaY < INTERACTION_PAGE_USER_SCROLL_MIN_DELTA_PX && !reachedTop && !reachedBottom;
  return !withinCooldown && !belowDelta;
}

function recordUserScrollEmission(
  state: UserInteractionCoalesceState,
  detail: ScrollEventDetail,
  now: number,
): void {
  state.lastUserScrollEmitAt = now;
  state.lastUserScrollY = detail.scrollY;
  state.lastUserScrollAtBottom = detail.atBottom;
}

function emitCoalescedScrollEvent(
  state: UserInteractionCoalesceState,
  target: EventTarget | null,
): void {
  const now = Date.now();
  const isAssisted = hasActiveAssistedStamp(now);
  const detail = buildScrollEventDetail(target);
  const shouldRecordUser = !isAssisted && shouldEmitUserScroll(state, detail, now);
  const shouldEmit = isAssisted || shouldRecordUser;
  if (shouldRecordUser) {
    recordUserScrollEmission(state, detail, now);
  }
  if (shouldEmit) {
    emitPageEvent('scroll', target, { ...detail });
  }
}

function shouldEmitUserFocus(
  state: UserInteractionCoalesceState,
  url: string,
  scrollYBand: number,
  becameVisibleFromHidden: boolean,
  now: number,
): boolean {
  const elapsed = now - state.lastUserFocusEmitAt;
  const hasPrior = state.lastUserFocusEmitAt > 0;
  const withinThrottle = hasPrior && elapsed < INTERACTION_PAGE_USER_FOCUS_THROTTLE_MS;
  const isSameContext =
    url === state.lastUserFocusUrl && scrollYBand === state.lastUserFocusScrollBand;
  const withinDedupe =
    hasPrior &&
    !becameVisibleFromHidden &&
    elapsed < INTERACTION_PAGE_USER_FOCUS_DEDUPE_MS &&
    isSameContext;
  return !withinThrottle && !withinDedupe;
}

function recordUserFocusEmission(
  state: UserInteractionCoalesceState,
  url: string,
  scrollYBand: number,
  now: number,
): void {
  state.lastUserFocusEmitAt = now;
  state.lastUserFocusUrl = url;
  state.lastUserFocusScrollBand = scrollYBand;
}

function handleVisibleFocusEvent(state: UserInteractionCoalesceState): void {
  const now = Date.now();
  const becameVisibleFromHidden = state.wasHidden;
  state.wasHidden = false;
  const isAssisted = hasActiveAssistedStamp(now);
  const url = window.location.href;
  const rawScrollY = window.scrollY || 0;
  const scrollY = Math.round(rawScrollY);
  const scrollYBand = Math.floor(scrollY / INTERACTION_PAGE_USER_FOCUS_BAND_PX);
  const assistedElapsed = now - state.lastAssistedFocusEmitAt;
  const shouldEmitAssisted =
    isAssisted &&
    (state.lastAssistedFocusEmitAt === 0 || assistedElapsed >= INTERACTION_PAGE_FOCUS_THROTTLE_MS);
  const shouldEmitUser =
    !isAssisted && shouldEmitUserFocus(state, url, scrollYBand, becameVisibleFromHidden, now);
  if (shouldEmitAssisted) {
    state.lastAssistedFocusEmitAt = now;
  }
  if (shouldEmitUser) {
    recordUserFocusEmission(state, url, scrollYBand, now);
  }
  if (shouldEmitAssisted || shouldEmitUser) {
    emitPageEvent('focus', document.activeElement ?? document.documentElement);
  }
}

function isVisibleModalElement(el: Element): boolean {
  let visible = false;
  if (isElementVisibleStyle(el) && typeof el.getBoundingClientRect === 'function') {
    const rect = el.getBoundingClientRect();
    visible =
      rect.width >= INTERACTION_PAGE_VIEWPORT_OVERLAY_MIN_SIZE_PX &&
      rect.height >= INTERACTION_PAGE_VIEWPORT_OVERLAY_MIN_SIZE_PX;
  }
  return visible;
}

function countVisibleModalOverlays(): number {
  let count = 0;
  const modals =
    typeof document.querySelectorAll === 'function'
      ? document.querySelectorAll(INTERACTION_PAGE_VIEWPORT_MODAL_SELECTOR)
      : [];
  for (let i = 0; i < modals.length; i += 1) {
    count += isVisibleModalElement(modals[i]) ? 1 : 0;
  }
  return count;
}

function emitPostClickSettleEvent(clickUrl: string, clickModalCount: number): void {
  const isVisible =
    typeof window !== 'undefined' &&
    typeof document !== 'undefined' &&
    document.visibilityState === 'visible';
  const routeChanged = isVisible && window.location.href !== clickUrl;
  const modalChanged =
    isVisible && !routeChanged && countVisibleModalOverlays() !== clickModalCount;
  if (routeChanged) {
    emitPageEvent('load', document.documentElement);
  } else if (modalChanged) {
    emitPageEvent('focus', document.activeElement ?? document.documentElement);
  }
}

function registerInteractionListeners(): void {
  let scrollTimer: ReturnType<typeof setTimeout> | null = null;
  let postClickTimer: ReturnType<typeof setTimeout> | null = null;
  let routeChangeTimer: ReturnType<typeof setTimeout> | null = null;
  let lastScrollTarget: EventTarget | null = null;
  let lastDragEmitAt = 0;
  const initialScrollY = Math.round(window.scrollY || 0);
  const coalesceState: UserInteractionCoalesceState = {
    lastUserScrollEmitAt: 0,
    lastUserScrollY: initialScrollY,
    lastUserScrollAtBottom: false,
    lastAssistedFocusEmitAt: 0,
    lastUserFocusEmitAt: 0,
    lastUserFocusUrl: '',
    lastUserFocusScrollBand: -1,
    wasHidden: document.visibilityState === 'hidden',
  };

  const emitFocusIfReady = (): void => {
    if (document.visibilityState === 'visible') {
      handleVisibleFocusEvent(coalesceState);
    } else {
      coalesceState.wasHidden = true;
    }
  };

  window.addEventListener('focus', emitFocusIfReady);
  document.addEventListener('visibilitychange', emitFocusIfReady);

  const schedulePostClickSettle = (clickUrl: string, clickModalCount: number): void => {
    if (postClickTimer) {
      clearTimeout(postClickTimer);
    }
    postClickTimer = setTimeout(() => {
      postClickTimer = null;
      emitPostClickSettleEvent(clickUrl, clickModalCount);
    }, INTERACTION_PAGE_POST_CLICK_SETTLE_MS);
  };

  const scheduleRouteChangeLoad = (): void => {
    if (postClickTimer) {
      clearTimeout(postClickTimer);
      postClickTimer = null;
    }
    if (routeChangeTimer) {
      clearTimeout(routeChangeTimer);
    }
    routeChangeTimer = setTimeout(() => {
      routeChangeTimer = null;
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        emitPageEvent('load', document.documentElement);
      }
    }, INTERACTION_PAGE_POST_CLICK_SETTLE_MS);
  };

  window.addEventListener('popstate', scheduleRouteChangeLoad);
  window.addEventListener('hashchange', scheduleRouteChangeLoad);

  document.addEventListener(
    'click',
    (event) => {
      const clickUrl = window.location.href;
      const clickModalCount = countVisibleModalOverlays();
      emitPageEvent('click', event.target);
      schedulePostClickSettle(clickUrl, clickModalCount);
    },
    { capture: true, passive: true },
  );

  const scheduleScrollEvent = (target: EventTarget | null): void => {
    lastScrollTarget = target;
    if (scrollTimer) {
      clearTimeout(scrollTimer);
    }
    const now = Date.now();
    const debounceMs = hasActiveAssistedStamp(now)
      ? INTERACTION_PAGE_SCROLL_DEBOUNCE_MS
      : INTERACTION_PAGE_USER_SCROLL_DEBOUNCE_MS;
    scrollTimer = setTimeout(() => {
      scrollTimer = null;
      emitCoalescedScrollEvent(coalesceState, lastScrollTarget);
    }, debounceMs);
  };

  document.addEventListener(
    'scroll',
    (event) => {
      if (document.visibilityState === 'visible') {
        scheduleScrollEvent(event.target ?? document.documentElement);
      }
    },
    { capture: true, passive: true },
  );

  const handleDrag = (event: DragEvent): void => {
    const now = Date.now();
    if (now - lastDragEmitAt >= INTERACTION_PAGE_DRAG_THROTTLE_MS) {
      lastDragEmitAt = now;
      emitPageEvent('drag', event.target);
    }
  };

  document.addEventListener('dragstart', handleDrag, { capture: true, passive: true });
  document.addEventListener('drag', handleDrag, { capture: true, passive: true });
  document.addEventListener(
    'drop',
    (event) => {
      emitPageEvent('drop', event.target);
    },
    { capture: true, passive: true },
  );

  window.addEventListener('storage', (event) => {
    if (document.visibilityState === 'visible') {
      emitPageEvent('storage', document.documentElement, {
        key: event.key ?? '',
      });
    }
  });
}

export interface LiveViewportSnapshot {
  ok: true;
  url: string;
  title: string;
  viewportMap?: PageViewportMap;
  pageControls?: PageControls;
  outline?: PageOutline;
}

export function inspectLiveViewportSnapshot(): LiveViewportSnapshot {
  const url = typeof window !== 'undefined' ? (window.location?.href ?? '') : '';
  const title = typeof document !== 'undefined' ? document.title || '' : '';
  const outline = resolveOutlineForEvent('focus', url);
  const { pageControls, indexedElements } = resolvePageControlsForEvent('focus', url);
  const excludedElements = pageControls ? indexedElements : undefined;
  const viewportMap = buildPageViewportMap(excludedElements);
  return {
    ok: true,
    url,
    title,
    ...(viewportMap ? { viewportMap } : {}),
    ...(pageControls ? { pageControls } : {}),
    ...(outline ? { outline } : {}),
  };
}

function handleInspectViewportRuntimeMessage(
  message: unknown,
  _sender: chrome.runtime.MessageSender,
  sendResponse: (response?: unknown) => void,
): boolean {
  const envelope =
    message && typeof message === 'object' ? (message as Record<string, unknown>) : null;
  if (envelope?.channel === INTERACTION_PAGE_RUNTIME_INSPECT_VIEWPORT_CHANNEL) {
    const snapshot = inspectLiveViewportSnapshot();
    sendResponse(snapshot);
  }
  return false;
}

export function registerRuntimeInspectViewportListener(): void {
  const hasOnMessage =
    typeof chrome !== 'undefined' && typeof chrome.runtime?.onMessage?.addListener === 'function';
  if (!runtimeInspectViewportListenerRegistered && hasOnMessage) {
    runtimeInspectViewportListenerRegistered = true;
    chrome.runtime.onMessage.addListener(handleInspectViewportRuntimeMessage);
  }
}

export function installPageEventObserver(): void {
  const globalRef = getShardGlobal();
  const isHttpPage =
    typeof window !== 'undefined' && /^https?:$/i.test(window.location?.protocol ?? '');
  if (isHttpPage && !globalRef.__nhikoPageEventsInstalled) {
    globalRef.__nhikoPageEventsInstalled = true;
    registerLifecycleListeners();
    registerInteractionListeners();
    registerRuntimeInspectViewportListener();
  }
}
