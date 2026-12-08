import {
  INTERACTION_PAGE_DRAG_THROTTLE_MS,
  INTERACTION_PAGE_FOCUS_THROTTLE_MS,
  INTERACTION_PAGE_RUNTIME_EVENT_CHANNEL,
  INTERACTION_PAGE_SCROLL_DEBOUNCE_MS,
} from '../constants.mjs';
import type {
  PageEventGroup,
  PageEventOrigin,
  PageEventRect,
  PageEventTarget,
  PageEventType,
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
    autoComplete === 'new-password'
  );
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

function resolveEventActionStamp(eventType: PageEventType): {
  actionHash: string;
  origin: PageEventOrigin;
} {
  const globalRef = getShardGlobal();
  const now = Date.now();
  const activeAssisted = globalRef.__nhikoActiveAction;
  const hasActiveAssisted = Boolean(
    activeAssisted && activeAssisted.actionHash && activeAssisted.expiresAt > now,
  );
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

function emitPageEvent(
  eventType: PageEventType,
  rawTarget: EventTarget | null,
  detail?: Record<string, unknown>,
): void {
  const stamp = resolveEventActionStamp(eventType);
  const payload: RawShardPageEvent = {
    eventId: createCounterId('evt'),
    eventType,
    actionHash: stamp.actionHash,
    origin: stamp.origin,
    url: window.location.href,
    title: document.title || '',
    viewport: {
      width: Math.round(window.innerWidth || 0),
      height: Math.round(window.innerHeight || 0),
      scrollX: Math.round(window.scrollX || 0),
      scrollY: Math.round(window.scrollY || 0),
    },
    target: buildTargetDescriptor(rawTarget),
    ...(detail && Object.keys(detail).length > 0 ? { detail } : {}),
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

function buildScrollEventDetail(target: EventTarget | null): Record<string, unknown> {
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

function registerInteractionListeners(): void {
  let scrollTimer: ReturnType<typeof setTimeout> | null = null;
  let lastScrollTarget: EventTarget | null = null;
  let lastDragEmitAt = 0;
  let lastFocusEmitAt = 0;

  const emitFocusIfReady = (): void => {
    const now = Date.now();
    if (
      document.visibilityState === 'visible' &&
      now - lastFocusEmitAt >= INTERACTION_PAGE_FOCUS_THROTTLE_MS
    ) {
      lastFocusEmitAt = now;
      emitPageEvent('focus', document.activeElement ?? document.documentElement);
    }
  };

  window.addEventListener('focus', emitFocusIfReady);
  document.addEventListener('visibilitychange', emitFocusIfReady);

  document.addEventListener(
    'click',
    (event) => {
      emitPageEvent('click', event.target);
    },
    { capture: true, passive: true },
  );

  document.addEventListener(
    'scroll',
    (event) => {
      if (document.visibilityState === 'visible') {
        lastScrollTarget = event.target ?? document.documentElement;
        if (scrollTimer) {
          clearTimeout(scrollTimer);
        }
        scrollTimer = setTimeout(() => {
          scrollTimer = null;
          const detail = buildScrollEventDetail(lastScrollTarget);
          emitPageEvent('scroll', lastScrollTarget, detail);
        }, INTERACTION_PAGE_SCROLL_DEBOUNCE_MS);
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

export function installPageEventObserver(): void {
  const globalRef = getShardGlobal();
  const isHttpPage =
    typeof window !== 'undefined' && /^https?:$/i.test(window.location?.protocol ?? '');
  if (isHttpPage && !globalRef.__nhikoPageEventsInstalled) {
    globalRef.__nhikoPageEventsInstalled = true;
    registerLifecycleListeners();
    registerInteractionListeners();
  }
}
