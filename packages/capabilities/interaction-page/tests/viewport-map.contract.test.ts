import assert from 'node:assert/strict';
import test from 'node:test';
import {
  INTERACTION_PAGE_VIEWPORT_MAX_TEXT_CHARS,
  INTERACTION_PAGE_VIEWPORT_MEDIA_SELECTOR,
  INTERACTION_PAGE_VIEWPORT_OVERLAY_SELECTOR,
} from '../src/constants.mts';
import {
  clickAtPayloadSchema,
  dragDropPayloadSchema,
  fillAtPayloadSchema,
  pageEventSchema,
  pressKeyPayloadSchema,
  scrollPayloadSchema,
} from '../src/schema.mts';
import { buildPageViewportMap, installPageEventObserver } from '../src/shards/index.mts';
import type { RawShardPageEvent } from '../src/types.mts';

interface RectBox {
  left: number;
  top: number;
  width: number;
  height: number;
  right: number;
  bottom: number;
}

function makeRect(left: number, top: number, width: number, height: number): RectBox {
  return {
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
  };
}

interface MockStyle {
  display: string;
  visibility: string;
  opacity: string;
}

class MockTextNode {
  public nodeValue: string;
  public parentElement: MockDomElement;
  public rect: RectBox;

  public constructor(value: string, parentElement: MockDomElement, rect?: RectBox) {
    this.nodeValue = value;
    this.parentElement = parentElement;
    this.rect = rect ?? parentElement.rect;
  }
}

class MockShadowRoot {
  public children: MockDomElement[] = [];

  public append(...nodes: MockDomElement[]): void {
    this.children.push(...nodes);
  }

  public querySelectorAll(selector: string): MockDomElement[] {
    return querySubtree(this.children, selector);
  }
}

class MockDomElement {
  public tagName: string;
  public rect: RectBox;
  public style: MockStyle;
  public textContent: string;
  public innerText: string;
  public value?: string;
  public checked?: boolean;
  public disabled?: boolean;
  public selected?: boolean;
  public selectedIndex?: number;
  public options?: Array<{ textContent: string; text: string }>;
  public labels?: MockDomElement[];
  public shadowRoot: MockShadowRoot | null = null;
  public children: MockDomElement[] = [];
  public parentElement: MockDomElement | null = null;
  public scrollHeight = 2000;
  public clientHeight = 800;
  public scrollTop = 0;
  public scrollLeft = 0;
  private attrs = new Map<string, string>();

  public constructor(
    tagName: string,
    options?: {
      attrs?: Record<string, string>;
      rect?: RectBox;
      style?: Partial<MockStyle>;
      text?: string;
      value?: string;
      checked?: boolean;
      disabled?: boolean;
      selected?: boolean;
      selectedIndex?: number;
      selectOptions?: string[];
      labels?: MockDomElement[];
    },
  ) {
    this.tagName = tagName.toUpperCase();
    this.rect = options?.rect ?? makeRect(10, 10, 100, 30);
    this.style = {
      display: options?.style?.display ?? 'block',
      visibility: options?.style?.visibility ?? 'visible',
      opacity: options?.style?.opacity ?? '1',
    };
    this.textContent = options?.text ?? '';
    this.innerText = options?.text ?? '';
    this.value = options?.value;
    this.checked = options?.checked;
    this.disabled = options?.disabled;
    this.selected = options?.selected;
    this.selectedIndex = options?.selectedIndex;
    if (options?.selectOptions) {
      this.options = options.selectOptions.map((item) => ({ textContent: item, text: item }));
    }
    this.labels = options?.labels;
    if (options?.attrs) {
      for (const [k, v] of Object.entries(options.attrs)) {
        this.attrs.set(k, v);
      }
    }
  }

  public append(...nodes: MockDomElement[]): void {
    for (const node of nodes) {
      node.parentElement = this;
      this.children.push(node);
    }
  }

  public getAttribute(name: string): string | null {
    return this.attrs.get(name) ?? null;
  }

  public setAttribute(name: string, value: string): void {
    this.attrs.set(name, value);
  }

  public hasAttribute(name: string): boolean {
    return this.attrs.has(name);
  }

  public getBoundingClientRect(): RectBox {
    return this.rect;
  }

  public closest(selector: string): MockDomElement | null {
    let cursor: MockDomElement | null = this.parentElement;
    while (cursor) {
      if (matchesSimpleSelector(cursor, selector)) {
        return cursor;
      }
      cursor = cursor.parentElement;
    }
    return null;
  }

  public matches(selector: string): boolean {
    return matchesSelectorList(this, selector);
  }

  public querySelector(selector: string): MockDomElement | null {
    const found = querySubtree(this.children, selector);
    return found[0] ?? null;
  }

  public querySelectorAll(selector: string): MockDomElement[] {
    return querySubtree(this.children, selector);
  }
}

function matchesSimpleSelector(el: MockDomElement, rawSelector: string): boolean {
  const selector = rawSelector.trim();
  if (selector === '*') {
    return true;
  }
  const tag = el.tagName.toLowerCase();
  if (selector === 'a[href]') {
    return tag === 'a' && el.hasAttribute('href');
  }
  if (selector === 'dialog[open]') {
    return tag === 'dialog' && el.hasAttribute('open');
  }
  if (selector === 'img[alt]') {
    return tag === 'img' && el.hasAttribute('alt');
  }
  const attrEq = /^\[([^=\]]+)="([^"]+)"\]$/.exec(selector);
  if (attrEq) {
    return el.getAttribute(attrEq[1]) === attrEq[2];
  }
  return tag === selector.toLowerCase();
}

function matchesSelectorList(el: MockDomElement, selectorList: string): boolean {
  const parts = selectorList.split(',');
  return parts.some((part) => matchesSimpleSelector(el, part));
}

function querySubtree(roots: readonly MockDomElement[], selector: string): MockDomElement[] {
  const out: MockDomElement[] = [];
  const visit = (node: MockDomElement): void => {
    if (matchesSelectorList(node, selector)) {
      out.push(node);
    }
    for (const child of node.children) {
      visit(child);
    }
  };
  for (const root of roots) {
    visit(root);
  }
  return out;
}

interface DomEnvHandle {
  body: MockDomElement;
  docEl: MockDomElement;
  emitted: RawShardPageEvent[];
  dispatchDoc: (type: string, target?: unknown) => void;
  dispatchWin: (type: string, event?: Record<string, unknown>) => void;
  setTextNodes: (nodes: MockTextNode[]) => void;
  cleanup: () => void;
}

function installDomEnv(options?: {
  vw?: number;
  vh?: number;
  textNodes?: MockTextNode[];
}): DomEnvHandle {
  const g = globalThis as Record<string, unknown>;
  const keys = [
    'window',
    'document',
    'chrome',
    'Element',
    'HTMLElement',
    'Node',
    'NodeFilter',
  ] as const;
  const saved = new Map<string, unknown>(keys.map((k) => [k, g[k]]));

  const vw = options?.vw ?? 1000;
  const vh = options?.vh ?? 1000;
  let textNodes = options?.textNodes ?? [];
  const emitted: RawShardPageEvent[] = [];
  const docListeners = new Map<string, Array<(ev: unknown) => void>>();
  const winListeners = new Map<string, Array<(ev: unknown) => void>>();

  const docEl = new MockDomElement('html', { rect: makeRect(0, 0, vw, vh) });
  const body = new MockDomElement('body', { rect: makeRect(0, 0, vw, vh) });
  docEl.append(body);

  const mockWindow: Record<string, unknown> = {
    innerWidth: vw,
    innerHeight: vh,
    scrollX: 0,
    scrollY: 0,
    location: { protocol: 'https:', href: 'https://portal.example/search' },
    getComputedStyle: (el: MockDomElement) => el.style,
    addEventListener: (type: string, fn: (ev: unknown) => void) => {
      const list = winListeners.get(type) ?? [];
      list.push(fn);
      winListeners.set(type, list);
    },
  };

  const mockDocument: Record<string, unknown> = {
    readyState: 'complete',
    title: 'Search Results',
    visibilityState: 'visible',
    documentElement: docEl,
    body,
    activeElement: body,
    querySelectorAll: (selector: string) => querySubtree([docEl], selector),
    createTreeWalker: () => {
      let idx = 0;
      return {
        nextNode: () => {
          const next = idx < textNodes.length ? textNodes[idx] : null;
          idx += 1;
          return next;
        },
      };
    },
    createRange: () => {
      let selected: MockTextNode | null = null;
      return {
        selectNodeContents: (node: MockTextNode) => {
          selected = node;
        },
        getBoundingClientRect: () => selected?.rect ?? makeRect(0, 0, 0, 0),
      };
    },
    addEventListener: (type: string, fn: (ev: unknown) => void) => {
      const list = docListeners.get(type) ?? [];
      list.push(fn);
      docListeners.set(type, list);
    },
  };

  g.Element = MockDomElement;
  g.HTMLElement = MockDomElement;
  g.Node = MockDomElement;
  g.NodeFilter = { SHOW_TEXT: 4 };
  g.window = mockWindow;
  g.document = mockDocument;
  g.chrome = {
    runtime: {
      sendMessage: (msg: { payload?: RawShardPageEvent }) => {
        if (msg?.payload) {
          emitted.push(msg.payload);
        }
        return Promise.resolve();
      },
    },
  };

  return {
    body,
    docEl,
    emitted,
    dispatchDoc: (type: string, target: unknown = docEl) => {
      for (const fn of docListeners.get(type) ?? []) {
        fn({ target });
      }
    },
    dispatchWin: (type: string, event: Record<string, unknown> = {}) => {
      for (const fn of winListeners.get(type) ?? []) {
        fn({ target: mockWindow, ...event });
      }
    },
    setTextNodes: (nextNodes: MockTextNode[]) => {
      textNodes = nextNodes;
    },
    cleanup: () => {
      for (const key of keys) {
        const prev = saved.get(key);
        if (prev === undefined) {
          delete g[key];
        } else {
          g[key] = prev;
        }
      }
    },
  };
}

test('buildPageViewportMap extracts normalized controls, select value, active states, shadow controls, hidden omission, and near-duplicate dedupe', () => {
  const env = installDomEnv({ vw: 1000, vh: 800 });
  try {
    const labelForSearch = new MockDomElement('label', { text: 'City search' });
    const searchInput = new MockDomElement('input', {
      attrs: { type: 'search' },
      rect: makeRect(100, 80, 200, 40), // center (200, 100) -> x=200, y=125
      value: 'Madrid Centro',
      labels: [labelForSearch],
    });
    const hiddenInput = new MockDomElement('input', {
      attrs: { type: 'hidden' },
      rect: makeRect(10, 10, 20, 20),
      value: 'csrf-secret',
    });
    const selectEl = new MockDomElement('select', {
      attrs: { 'aria-label': 'Sort by' },
      rect: makeRect(400, 160, 200, 40), // center (500, 180) -> x=500, y=225
      selectedIndex: 1,
      selectOptions: ['Relevance', 'Lowest price'],
    });
    const checkboxEl = new MockDomElement('input', {
      attrs: { type: 'checkbox', 'aria-label': 'Elevator', 'aria-expanded': 'true' },
      rect: makeRect(50, 300, 20, 20), // center (60, 310) -> x=60, y=388
      checked: true,
      disabled: true,
    });
    const primaryBtn = new MockDomElement('button', {
      text: 'Apply filters',
      rect: makeRect(700, 400, 100, 40), // center (750, 420) -> x=750, y=525
    });
    const dupOverlayLink = new MockDomElement('a', {
      attrs: { href: '#apply' },
      text: 'Apply filters',
      rect: makeRect(704, 402, 100, 40), // center (754, 422) -> delta x=4, y=3 <= 8 -> deduped
    });

    const shadowHost = new MockDomElement('div', { rect: makeRect(20, 500, 300, 80) });
    const shadowRoot = new MockShadowRoot();
    const shadowButton = new MockDomElement('button', {
      text: 'Shadow Action',
      rect: makeRect(40, 520, 120, 40), // center (100, 540) -> x=100, y=675
    });
    shadowRoot.append(shadowButton);
    shadowHost.shadowRoot = shadowRoot;

    env.body.append(
      searchInput,
      hiddenInput,
      selectEl,
      checkboxEl,
      primaryBtn,
      dupOverlayLink,
      shadowHost,
    );

    const map = buildPageViewportMap();
    assert.ok(map);
    assert.equal(map.inOverlay, undefined);

    // hidden input omitted & near-duplicate Apply filters deduped -> 5 controls
    assert.equal(map.controls.length, 5);
    assert.equal(
      map.controls.some((c) => c.type === 'hidden'),
      false,
    );

    const searchCtrl = map.controls.find((c) => c.type === 'search');
    assert.deepEqual(searchCtrl, {
      tag: 'input',
      type: 'search',
      text: 'City search',
      value: 'Madrid Centro',
      x: 200,
      y: 125,
    });

    const selectCtrl = map.controls.find((c) => c.tag === 'select');
    assert.deepEqual(selectCtrl, {
      tag: 'select',
      text: 'Sort by',
      value: 'Lowest price',
      x: 500,
      y: 225,
    });

    const checkboxCtrl = map.controls.find((c) => c.type === 'checkbox');
    assert.equal(checkboxCtrl?.value, undefined);
    assert.equal(checkboxCtrl?.state, 'checked,expanded,disabled');

    const applyControls = map.controls.filter((c) => c.text === 'Apply filters');
    assert.equal(applyControls.length, 1);

    const shadowCtrl = map.controls.find((c) => c.text === 'Shadow Action');
    assert.equal(shadowCtrl?.x, 100);
    assert.equal(shadowCtrl?.y, 675);
  } finally {
    env.cleanup();
  }
});

test('buildPageViewportMap strictly masks password, cc-number, and one-time-code fields', () => {
  const env = installDomEnv({ vw: 1000, vh: 1000 });
  try {
    const pwdInput = new MockDomElement('input', {
      attrs: { type: 'password', 'aria-label': 'Account Password', placeholder: 'Enter password' },
      rect: makeRect(100, 100, 200, 36),
      value: 'SuperSecret123!',
    });
    const ccInput = new MockDomElement('input', {
      attrs: { type: 'text', autocomplete: 'cc-number', 'aria-label': 'Card Number' },
      rect: makeRect(100, 200, 200, 36),
      value: '4111 1111 1111 1111',
    });
    const otpInput = new MockDomElement('input', {
      attrs: { type: 'text', autocomplete: 'one-time-code', 'aria-label': 'SMS Code' },
      rect: makeRect(100, 300, 200, 36),
      value: '987654',
    });

    env.body.append(pwdInput, ccInput, otpInput);

    const map = buildPageViewportMap();
    assert.ok(map);
    assert.equal(map.controls.length, 3);
    for (const control of map.controls) {
      assert.equal(control.value, undefined);
      assert.equal(control.text, undefined);
    }
    const serialized = JSON.stringify(map);
    assert.equal(serialized.includes('SuperSecret123!'), false);
    assert.equal(serialized.includes('4111'), false);
    assert.equal(serialized.includes('987654'), false);
    assert.equal(serialized.includes('Account Password'), false);
    assert.equal(serialized.includes('Card Number'), false);
    assert.equal(serialized.includes('SMS Code'), false);
  } finally {
    env.cleanup();
  }
});

test('buildPageViewportMap prioritizes modal overlays non-exclusively and does not set inOverlay for permanent menus', () => {
  const env = installDomEnv({ vw: 1000, vh: 1000 });
  try {
    // Scenario 1: permanent [role="menu"] + main page button -> inOverlay is undefined and page button is included
    const navMenu = new MockDomElement('div', {
      attrs: { role: 'menu' },
      rect: makeRect(0, 0, 1000, 60),
    });
    const menuItem = new MockDomElement('a', {
      attrs: { href: '/home', role: 'menuitem' },
      text: 'Home',
      rect: makeRect(20, 10, 80, 36),
    });
    navMenu.append(menuItem);

    const pageBtn = new MockDomElement('button', {
      text: 'Explore listings',
      rect: makeRect(400, 400, 160, 40),
    });
    env.body.append(navMenu, pageBtn);

    const menuMap = buildPageViewportMap();
    assert.ok(menuMap);
    assert.equal(menuMap.inOverlay, undefined);
    assert.equal(menuMap.controls.length, 2);
    assert.equal(menuMap.controls[0]?.text, 'Home');
    assert.equal(menuMap.controls[1]?.text, 'Explore listings');

    // Scenario 2: add visible [role="dialog"] -> dialog button comes FIRST, inOverlay: true, AND page controls still fill remaining slots
    const dialog = new MockDomElement('div', {
      attrs: { role: 'dialog' },
      rect: makeRect(200, 200, 500, 300),
    });
    const acceptBtn = new MockDomElement('button', {
      text: 'Accept cookies',
      rect: makeRect(350, 420, 150, 40),
    });
    dialog.append(acceptBtn);
    env.body.append(dialog);

    assert.equal(dialog.matches(INTERACTION_PAGE_VIEWPORT_OVERLAY_SELECTOR), true);
    const modalMap = buildPageViewportMap();
    assert.ok(modalMap);
    assert.equal(modalMap.inOverlay, true);
    assert.equal(modalMap.controls.length, 3);
    assert.equal(modalMap.controls[0]?.text, 'Accept cookies');
    assert.equal(
      modalMap.controls.some((c) => c.text === 'Explore listings'),
      true,
    );
  } finally {
    env.cleanup();
  }
});

test('buildPageViewportMap bounds visible textExcerpt, skips hidden/offscreen/script text, and detects visible media', () => {
  const env = installDomEnv({ vw: 1000, vh: 800 });
  try {
    const visibleP = new MockDomElement('p', { rect: makeRect(20, 40, 600, 30) });
    const hiddenP = new MockDomElement('p', {
      rect: makeRect(20, 80, 600, 30),
      style: { display: 'none' },
    });
    const offscreenP = new MockDomElement('p', { rect: makeRect(20, 1200, 600, 30) });
    const scriptEl = new MockDomElement('script', { rect: makeRect(0, 0, 100, 20) });
    const heroImg = new MockDomElement('img', { rect: makeRect(20, 120, 320, 200) });

    assert.equal(heroImg.matches(INTERACTION_PAGE_VIEWPORT_MEDIA_SELECTOR), true);
    env.body.append(visibleP, hiddenP, offscreenP, scriptEl, heroImg);

    const longChunk = 'Bright penthouse near Retiro Park with sunny terrace and 3 bedrooms. '.repeat(30);
    env.setTextNodes([
      new MockTextNode('Visible headline', visibleP),
      new MockTextNode('Visible headline', visibleP), // adjacent duplicate -> deduped
      new MockTextNode('Hidden secret text', hiddenP),
      new MockTextNode('Offscreen footer text', offscreenP),
      new MockTextNode('window.__INTERNAL_SCRIPT__ = true;', scriptEl),
      new MockTextNode(longChunk, visibleP),
    ]);

    const map = buildPageViewportMap();
    assert.ok(map);
    assert.equal(map.hasMedia, true);
    assert.equal(map.textExcerpt.startsWith('Visible headline | Bright penthouse'), true);
    assert.equal(map.textExcerpt.includes('Hidden secret text'), false);
    assert.equal(map.textExcerpt.includes('Offscreen footer text'), false);
    assert.equal(map.textExcerpt.includes('__INTERNAL_SCRIPT__'), false);
    assert.equal(map.textExcerpt.length <= INTERACTION_PAGE_VIEWPORT_MAX_TEXT_CHARS, true);

    // Canvas >= 80x80 also sets hasMedia: true even without <img>
    const canvasEnv = installDomEnv({ vw: 1000, vh: 800 });
    try {
      const canvasEl = new MockDomElement('canvas', { rect: makeRect(20, 20, 90, 90) });
      const infoBtn = new MockDomElement('button', { text: 'Inspect chart', rect: makeRect(20, 140, 120, 36) });
      canvasEnv.body.append(canvasEl, infoBtn);
      const canvasMap = buildPageViewportMap();
      assert.ok(canvasMap);
      assert.equal(canvasMap.hasMedia, true);
    } finally {
      canvasEnv.cleanup();
    }
  } finally {
    env.cleanup();
  }
});

test('buildPageViewportMap returns null on empty/canvas-only viewports and emitPageEvent deduplicates pageControls from viewportMap while scoping allowed event types', () => {
  const env = installDomEnv({ vw: 1000, vh: 800 });
  try {
    const canvas = new MockDomElement('canvas', { rect: makeRect(0, 0, 800, 600) });
    const shortSpan = new MockDomElement('span', { rect: makeRect(10, 10, 100, 20) });
    env.body.append(canvas, shortSpan);
    env.setTextNodes([new MockTextNode('Loading...', shortSpan)]);

    // 0 controls + textExcerpt.length (10) < 40 -> returns null to trigger capture_visible fallback
    assert.equal(buildPageViewportMap(), null);

    // Adding a button indexed in pageControls keeps viewportMap non-null even when controls=[]
    const btn = new MockDomElement('button', {
      text: 'Open details',
      rect: makeRect(100, 100, 140, 40),
    });
    env.body.append(btn);
    const nonNullExcludedMap = buildPageViewportMap(new Set([btn]));
    assert.ok(nonNullExcludedMap);
    assert.deepEqual(nonNullExcludedMap.controls, []);
    assert.equal(nonNullExcludedMap.hasMedia, true);

    // Add a visible non-filter <a href="/details"> link (excluded from pageControls, kept in viewportMap)
    const detailsLink = new MockDomElement('a', {
      attrs: { href: '/details' },
      text: 'View details',
      rect: makeRect(300, 100, 140, 40), // center (370, 120) -> x=370, y=150
    });
    env.body.append(detailsLink);

    installPageEventObserver();

    // readyState === 'complete' emits DOMContentLoaded + load (both carry viewportMap & pageControls)
    const dclEvent = env.emitted.find((ev) => ev.eventType === 'DOMContentLoaded');
    const loadEvent = env.emitted.find((ev) => ev.eventType === 'load');
    assert.ok(dclEvent?.viewportMap);
    assert.ok(loadEvent?.viewportMap);
    assert.ok(loadEvent?.pageControls);
    assert.equal(
      loadEvent.pageControls.controls.some((c) => c.label === 'Open details'),
      true,
    );
    assert.equal(
      loadEvent.pageControls.controls.some((c) => c.label === 'View details'),
      false,
    );
    assert.equal(
      loadEvent.viewportMap.controls.some((c) => c.text === 'Open details'),
      false,
    );
    assert.deepEqual(loadEvent.viewportMap.controls, [
      { tag: 'a', text: 'View details', x: 370, y: 150 },
    ]);

    // click and storage MUST NOT carry viewportMap
    env.dispatchDoc('click', btn);
    env.dispatchWin('storage', { key: 'theme' });
    const clickEvent = env.emitted.find((ev) => ev.eventType === 'click');
    const storageEvent = env.emitted.find((ev) => ev.eventType === 'storage');
    assert.ok(clickEvent);
    assert.ok(storageEvent);
    assert.equal(clickEvent.viewportMap, undefined);
    assert.equal(storageEvent.viewportMap, undefined);

    // focus carries viewportMap (when pageControls is deduplicated, viewportMap includes button too)
    env.dispatchWin('focus');
    const focusEvent = env.emitted.find((ev) => ev.eventType === 'focus');
    assert.ok(focusEvent?.viewportMap);
    assert.equal(focusEvent.pageControls, undefined);
    assert.equal(
      focusEvent.viewportMap.controls.some((c) => c.text === 'Open details'),
      true,
    );

    // pageEventSchema accepts both events with and without viewportMap
    const parsedWithMap = pageEventSchema.safeParse({ ...loadEvent, tabId: 7 });
    const parsedWithoutMap = pageEventSchema.safeParse({ ...clickEvent, tabId: 7 });
    assert.equal(parsedWithMap.success, true);
    assert.equal(parsedWithoutMap.success, true);
  } finally {
    env.cleanup();
  }
});

test('buildPageViewportMap and emitPageEvent preserve modal overlay controls even when indexed in pageControls', () => {
  const env = installDomEnv({ vw: 1000, vh: 800 });
  try {
    const pageBtn = new MockDomElement('button', {
      text: 'Apply filters',
      rect: makeRect(40, 40, 140, 40),
    });
    const dialog = new MockDomElement('div', {
      attrs: { role: 'dialog' },
      rect: makeRect(200, 200, 460, 260),
    });
    const acceptBtn = new MockDomElement('button', {
      text: 'Accept cookies',
      rect: makeRect(320, 360, 160, 40),
    });
    dialog.append(acceptBtn);
    env.body.append(pageBtn, dialog);

    const directMap = buildPageViewportMap(new Set([pageBtn, acceptBtn]));
    assert.ok(directMap);
    assert.equal(directMap.inOverlay, true);
    assert.equal(directMap.controls.length, 1);
    assert.equal(directMap.controls[0]?.text, 'Accept cookies');

    installPageEventObserver();
    const loadEvent = env.emitted.find((ev) => ev.eventType === 'load');
    assert.ok(loadEvent?.pageControls);
    assert.ok(loadEvent?.viewportMap);
    assert.equal(
      loadEvent.pageControls.controls.some((c) => c.label === 'Apply filters'),
      true,
    );
    assert.equal(
      loadEvent.pageControls.controls.some((c) => c.label === 'Accept cookies'),
      true,
    );
    assert.equal(loadEvent.viewportMap.inOverlay, true);
    assert.equal(
      loadEvent.viewportMap.controls.some((c) => c.text === 'Accept cookies'),
      true,
    );
    assert.equal(
      loadEvent.viewportMap.controls.some((c) => c.text === 'Apply filters'),
      false,
    );
  } finally {
    env.cleanup();
  }
});

test('interaction-page tool schema descriptions are compact and contain zero inline examples', () => {
  const toolSchemas = [
    clickAtPayloadSchema,
    dragDropPayloadSchema,
    fillAtPayloadSchema,
    scrollPayloadSchema,
    pressKeyPayloadSchema,
  ];
  let totalChars = 0;
  for (const schema of toolSchemas) {
    for (const fieldSchema of Object.values(schema.shape)) {
      const desc = (fieldSchema as { description?: string }).description;
      if (desc !== undefined) {
        assert.ok(desc.length > 0);
        assert.equal(/\b(?:e\.g\.|such as)\b/i.test(desc), false);
        totalChars += desc.length;
      }
    }
  }
  assert.ok(totalChars <= 1700, `Expected compact descriptions <= 1700 chars, got ${totalChars}`);
});
