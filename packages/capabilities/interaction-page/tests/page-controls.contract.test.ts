import assert from 'node:assert/strict';
import test from 'node:test';
import {
  INTERACTION_PAGE_PAGE_CONTROLS_MAX,
  INTERACTION_PAGE_PAGE_CONTROLS_MAX_OPTIONS,
  INTERACTION_PAGE_PAGE_CONTROLS_MAX_OPTION_CHARS,
  SignalType,
} from '../src/constants.mjs';
import { EngineInteractionPage } from '../src/engine/index.mjs';
import { pageClickAtScript, pageFillAtScript } from '../src/page-scripts.mjs';
import { pageEventSchema } from '../src/schema.mjs';
import { buildPageControls, installPageEventObserver } from '../src/shards/index.mjs';
import type { RawShardPageEvent } from '../src/types.mjs';

interface RectBox {
  left: number;
  top: number;
  width: number;
  height: number;
  right: number;
  bottom: number;
}

interface MockStyle {
  display: string;
  visibility: string;
  opacity: string;
  position: string;
  overflowY: string;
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

class MockControlElement {
  public tagName: string;
  public docRect: RectBox;
  public style: MockStyle;
  public textContent: string;
  public innerText: string;
  public value = '';
  public checked = false;
  public disabled = false;
  public selected = false;
  public selectedIndex = 0;
  public children: MockControlElement[] = [];
  public parentElement: MockControlElement | null = null;
  public shadowRoot: MockShadowRoot | null = null;
  public scrollHeight = 2000;
  public clientHeight = 800;
  public scrollWidth = 1200;
  public clientWidth = 1200;
  public scrollTop = 0;
  public clickedCount = 0;
  public submittedCount = 0;
  public dispatchedEvents: Array<Record<string, unknown>> = [];
  private attrs = new Map<string, string>();
  private getScrollY: () => number;

  public constructor(
    tagName: string,
    getScrollY: () => number,
    options?: {
      attrs?: Record<string, string>;
      rect?: RectBox;
      style?: Partial<MockStyle>;
      text?: string;
      value?: string;
      checked?: boolean;
      disabled?: boolean;
    },
  ) {
    this.tagName = tagName.toUpperCase();
    this.getScrollY = getScrollY;
    this.docRect = options?.rect ?? makeRect(0, 0, 120, 32);
    this.style = {
      display: options?.style?.display ?? 'block',
      visibility: options?.style?.visibility ?? 'visible',
      opacity: options?.style?.opacity ?? '1',
      position: options?.style?.position ?? 'static',
      overflowY: options?.style?.overflowY ?? 'visible',
    };
    this.textContent = options?.text ?? '';
    this.innerText = options?.text ?? '';
    this.value = options?.value ?? '';
    this.checked = options?.checked ?? false;
    this.disabled = options?.disabled ?? false;
    if (options?.attrs) {
      for (const [k, v] of Object.entries(options.attrs)) {
        this.attrs.set(k, v);
      }
    }
  }

  public get options(): MockControlElement[] {
    return this.children.filter((c) => c.tagName === 'OPTION');
  }

  public get text(): string {
    return this.textContent;
  }

  public append(...nodes: MockControlElement[]): void {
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
    const offsetY = this.style.position === 'fixed' ? 0 : this.getScrollY();
    return makeRect(
      this.docRect.left,
      this.docRect.top - offsetY,
      this.docRect.width,
      this.docRect.height,
    );
  }

  public matches(selector: string): boolean {
    return matchesList(this, selector);
  }

  public closest(selector: string): MockControlElement | null {
    let cursor: MockControlElement | null = this.parentElement;
    let found: MockControlElement | null = null;
    while (cursor && !found) {
      if (cursor.matches(selector)) {
        found = cursor;
      }
      cursor = cursor.parentElement;
    }
    return found;
  }

  public querySelector(selector: string): MockControlElement | null {
    const matches = querySubtree(this.children, selector);
    return matches[0] ?? null;
  }

  public querySelectorAll(selector: string): MockControlElement[] {
    return querySubtree(this.children, selector);
  }

  public dispatchEvent(event?: Record<string, unknown>): boolean {
    if (event) {
      this.dispatchedEvents.push(event);
    }
    return true;
  }

  public focus(): void {}

  public click(): void {
    this.clickedCount += 1;
  }

  public requestSubmit(): void {
    this.submittedCount += 1;
  }
}

class MockShadowRoot {
  public children: MockControlElement[] = [];

  public append(...nodes: MockControlElement[]): void {
    for (const node of nodes) {
      this.children.push(node);
    }
  }

  public querySelector(selector: string): MockControlElement | null {
    return querySubtree(this.children, selector)[0] ?? null;
  }

  public querySelectorAll(selector: string): MockControlElement[] {
    return querySubtree(this.children, selector);
  }
}

function matchesSingle(el: MockControlElement, rawSelector: string): boolean {
  const selector = rawSelector.trim();
  const tag = el.tagName.toLowerCase();
  if (selector === '*') {
    return true;
  }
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

function matchesList(el: MockControlElement, selector: string): boolean {
  return selector.split(',').some((part) => matchesSingle(el, part));
}

function querySubtree(roots: readonly MockControlElement[], selector: string): MockControlElement[] {
  const out: MockControlElement[] = [];
  const visit = (node: MockControlElement): void => {
    if (matchesList(node, selector)) {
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

interface EnvHandle {
  body: MockControlElement;
  docEl: MockControlElement;
  emitted: RawShardPageEvent[];
  scrollCalls: number[];
  getScrollY: () => number;
  setScrollY: (y: number) => void;
  setElementFromPoint: (fn: (px: number, py: number) => MockControlElement | null) => void;
  dispatchDoc: (type: string, target?: unknown) => void;
  dispatchWin: (type: string, event?: Record<string, unknown>) => void;
  cleanup: () => void;
}

function createEnv(): EnvHandle {
  const g = globalThis as Record<string, unknown>;
  const keys = [
    'window',
    'document',
    'chrome',
    'Element',
    'HTMLElement',
    'HTMLInputElement',
    'HTMLTextAreaElement',
    'Node',
    'NodeFilter',
    'MouseEvent',
    'KeyboardEvent',
    'Event',
  ] as const;
  const saved = new Map<string, unknown>(keys.map((k) => [k, g[k]]));

  let scrollY = 0;
  const getScrollY = () => scrollY;
  const emitted: RawShardPageEvent[] = [];
  const scrollCalls: number[] = [];
  const docListeners = new Map<string, Array<(ev: unknown) => void>>();
  const winListeners = new Map<string, Array<(ev: unknown) => void>>();

  const docEl = new MockControlElement('html', getScrollY, { rect: makeRect(0, 0, 1280, 3000) });
  docEl.scrollHeight = 3000;
  const body = new MockControlElement('body', getScrollY, { rect: makeRect(0, 0, 1280, 3000) });
  docEl.append(body);
  let elementFromPointHandler: (px: number, py: number) => MockControlElement | null = () => body;

  class MockEvent {
    public type: string;
    [key: string]: unknown;
    public constructor(type: string, init?: Record<string, unknown>) {
      this.type = type;
      if (init) {
        Object.assign(this, init);
      }
    }
  }

  g.window = {
    innerWidth: 1280,
    innerHeight: 800,
    scrollX: 0,
    screenX: 10,
    screenY: 20,
    get scrollY() {
      return scrollY;
    },
    location: { protocol: 'https:', href: 'https://portal.example/listings' },
    getComputedStyle: (el: MockControlElement) => el.style,
    scrollTo: (opts: { top?: number }) => {
      const nextY = Math.round(opts.top ?? 0);
      scrollCalls.push(nextY);
      scrollY = nextY;
    },
    addEventListener: (type: string, fn: (ev: unknown) => void) => {
      const list = winListeners.get(type) ?? [];
      list.push(fn);
      winListeners.set(type, list);
    },
  };
  g.document = {
    readyState: 'complete',
    title: 'Listings Search',
    visibilityState: 'visible',
    documentElement: docEl,
    body,
    activeElement: body,
    querySelectorAll: (selector: string) => querySubtree([docEl], selector),
    elementFromPoint: (px: number, py: number) => elementFromPointHandler(px, py),
    createTreeWalker: () => ({ nextNode: () => null }),
    createRange: () => ({
      selectNodeContents: () => {},
      getBoundingClientRect: () => makeRect(0, 0, 0, 0),
    }),
    dispatchEvent: () => true,
    addEventListener: (type: string, fn: (ev: unknown) => void) => {
      const list = docListeners.get(type) ?? [];
      list.push(fn);
      docListeners.set(type, list);
    },
  };
  g.Element = MockControlElement;
  g.HTMLElement = MockControlElement;
  g.HTMLInputElement = MockControlElement;
  g.HTMLTextAreaElement = MockControlElement;
  g.Node = MockControlElement;
  g.NodeFilter = { SHOW_TEXT: 4 };
  g.PointerEvent = MockEvent;
  g.MouseEvent = MockEvent;
  g.KeyboardEvent = MockEvent;
  g.Event = MockEvent;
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
    scrollCalls,
    getScrollY,
    setScrollY: (y: number) => {
      scrollY = y;
    },
    setElementFromPoint: (fn: (px: number, py: number) => MockControlElement | null) => {
      elementFromPointHandler = fn;
    },
    dispatchDoc: (type: string, target: unknown = body) => {
      for (const fn of docListeners.get(type) ?? []) {
        fn({ type, target });
      }
    },
    dispatchWin: (type: string, event: Record<string, unknown> = {}) => {
      for (const fn of winListeners.get(type) ?? []) {
        fn({ type, ...event });
      }
    },
    cleanup: () => {
      for (const [k, v] of saved.entries()) {
        if (v === undefined) {
          delete g[k];
        } else {
          g[k] = v;
        }
      }
    },
  };
}

test('buildPageControls extracts off-screen controls, shadow DOM, select options, categories, privacy masks, and caps at 45', () => {
  const env = createEnv();
  try {
    const aside = new MockControlElement('aside', env.getScrollY, {
      rect: makeRect(0, 0, 320, 2200),
    });
    const fieldset = new MockControlElement('fieldset', env.getScrollY, {
      rect: makeRect(10, 100, 300, 300),
    });
    const legend = new MockControlElement('legend', env.getScrollY, {
      text: 'Bedrooms and Layout',
    });
    const twoBedCheckbox = new MockControlElement('input', env.getScrollY, {
      attrs: { type: 'checkbox', 'aria-label': '2+ bedrooms' },
      rect: makeRect(20, 140, 20, 20),
      checked: true,
    });
    const offscreenTerrace = new MockControlElement('input', env.getScrollY, {
      attrs: { type: 'checkbox', 'aria-label': 'Terrace' },
      rect: makeRect(20, 1450, 20, 20),
    });
    const filterLink = new MockControlElement('a', env.getScrollY, {
      attrs: { href: '/listings/furnished' },
      text: 'Furnished',
      rect: makeRect(20, 220, 120, 28),
    });
    const hiddenToken = new MockControlElement('input', env.getScrollY, {
      attrs: { type: 'hidden', name: 'csrf_token' },
      rect: makeRect(20, 250, 100, 20),
      value: 'secret-csrf',
    });
    const sortSelect = new MockControlElement('select', env.getScrollY, {
      attrs: { 'aria-label': 'Sort order' },
      rect: makeRect(20, 300, 200, 36),
    });
    for (let i = 1; i <= 12; i += 1) {
      sortSelect.append(
        new MockControlElement('option', env.getScrollY, {
          text: `Option ${i} ${'x'.repeat(45)}`,
          attrs: { value: `opt_${i}` },
        }),
      );
    }
    fieldset.append(legend, twoBedCheckbox, offscreenTerrace, filterLink, hiddenToken, sortSelect);
    aside.append(fieldset);

    const form = new MockControlElement('form', env.getScrollY, {
      attrs: { 'aria-label': 'Contact Agent' },
      rect: makeRect(360, 1800, 500, 400),
    });
    const minPriceInput = new MockControlElement('input', env.getScrollY, {
      attrs: { type: 'number', 'aria-label': 'Min Price' },
      rect: makeRect(380, 1840, 180, 36),
      value: '250000',
    });
    const passwordInput = new MockControlElement('input', env.getScrollY, {
      attrs: { type: 'password', 'aria-label': 'Secret Password', placeholder: 'Secret Password' },
      rect: makeRect(380, 1890, 180, 36),
      value: 'MyPassword123',
    });
    const otpInput = new MockControlElement('input', env.getScrollY, {
      attrs: { type: 'text', autocomplete: 'one-time-code', 'aria-label': 'OTP' },
      rect: makeRect(380, 1930, 180, 36),
      value: '998877',
    });
    const submitBtn = new MockControlElement('button', env.getScrollY, {
      text: 'Send Inquiry',
      rect: makeRect(380, 1980, 160, 40),
    });
    form.append(minPriceInput, passwordInput, otpInput, submitBtn);

    const shadowHost = new MockControlElement('div', env.getScrollY, {
      rect: makeRect(360, 200, 300, 60),
    });
    const shadowSwitch = new MockControlElement('div', env.getScrollY, {
      attrs: { role: 'switch', 'aria-label': 'Map view', 'aria-checked': 'true' },
      rect: makeRect(370, 210, 60, 30),
    });
    shadowHost.shadowRoot = new MockShadowRoot();
    shadowHost.shadowRoot.append(shadowSwitch);

    // Add 45 extra navigation buttons so total > 45; priority controls must survive cap
    const navButtons: MockControlElement[] = [];
    for (let i = 0; i < 45; i += 1) {
      navButtons.push(
        new MockControlElement('button', env.getScrollY, {
          attrs: { type: 'button' },
          text: `Nav ${i}`,
          rect: makeRect(10, 2300 + i * 10, 80, 24),
        }),
      );
    }

    env.body.append(aside, form, shadowHost, ...navButtons);

    const controlsResult = buildPageControls();
    assert.ok(controlsResult);
    assert.equal(controlsResult.controls.length, INTERACTION_PAGE_PAGE_CONTROLS_MAX);

    const serialized = JSON.stringify(controlsResult);
    assert.equal(serialized.includes('secret-csrf'), false);
    assert.equal(serialized.includes('MyPassword123'), false);
    assert.equal(serialized.includes('Secret Password'), false);
    assert.equal(serialized.includes('998877'), false);
    assert.equal(serialized.includes('OTP'), false);

    const terraceCtrl = controlsResult.controls.find((c) => c.label === 'Terrace');
    assert.ok(terraceCtrl);
    assert.equal(terraceCtrl.inViewport, false);
    assert.equal(terraceCtrl.docY, 1450);
    assert.equal(terraceCtrl.group, 'Bedrooms and Layout');
    assert.equal(terraceCtrl.actionCategory, 'filter');
    assert.ok(terraceCtrl.eid);

    const selectCtrl = controlsResult.controls.find((c) => c.kind === 'select');
    assert.ok(selectCtrl?.options);
    assert.equal(selectCtrl.options.length, INTERACTION_PAGE_PAGE_CONTROLS_MAX_OPTIONS);
    assert.ok(selectCtrl.options[0].length <= INTERACTION_PAGE_PAGE_CONTROLS_MAX_OPTION_CHARS);

    const minPriceCtrl = controlsResult.controls.find((c) => c.label === 'Min Price');
    assert.equal(minPriceCtrl?.actionCategory, 'form_fill');
    assert.equal(minPriceCtrl?.value, '250000');

    const submitCtrl = controlsResult.controls.find((c) => c.label === 'Send Inquiry');
    assert.equal(submitCtrl?.actionCategory, 'form_submit');

    const switchCtrl = controlsResult.controls.find((c) => c.label === 'Map view');
    assert.equal(switchCtrl?.actionCategory, 'filter');
    assert.equal(switchCtrl?.state, 'checked');

    // Verify event-type gating for pageControls
    installPageEventObserver();
    const loadEvt = env.emitted.find((e) => e.eventType === 'load');
    assert.ok(loadEvt?.pageControls);
    const parsedLoad = pageEventSchema.safeParse({ ...loadEvt, tabId: 3 });
    assert.equal(parsedLoad.success, true);

    env.emitted.length = 0;
    env.dispatchDoc('click', submitBtn);
    env.dispatchWin('storage', { key: 'filters' });
    const clickEvt = env.emitted.find((e) => e.eventType === 'click');
    const storageEvt = env.emitted.find((e) => e.eventType === 'storage');
    assert.equal(clickEvt?.pageControls, undefined);
    assert.equal(storageEvt?.pageControls, undefined);
  } finally {
    env.cleanup();
  }
});

test('pageClickAtScript and pageFillAtScript handle eid auto-scroll, (group, label) fallback, target_not_found, and D2 native submit guard', () => {
  const env = createEnv();
  try {
    const stickyHeader = new MockControlElement('header', env.getScrollY, {
      rect: makeRect(0, 0, 1280, 80),
      style: { position: 'fixed' },
    });

    const groupA = new MockControlElement('fieldset', env.getScrollY, {
      rect: makeRect(20, 1200, 400, 160),
    });
    groupA.append(new MockControlElement('legend', env.getScrollY, { text: 'Price' }));
    const minInputA = new MockControlElement('input', env.getScrollY, {
      attrs: { type: 'text', 'aria-label': 'Minimum', 'data-nhiko-eid': 'eid_min_price' },
      rect: makeRect(30, 1250, 180, 36),
    });
    groupA.append(minInputA);

    const groupB = new MockControlElement('fieldset', env.getScrollY, {
      rect: makeRect(20, 1450, 400, 160),
    });
    groupB.append(new MockControlElement('legend', env.getScrollY, { text: 'Size' }));
    const minInputB = new MockControlElement('input', env.getScrollY, {
      attrs: { type: 'text', 'aria-label': 'Minimum', 'data-nhiko-eid': 'eid_min_size' },
      rect: makeRect(30, 1500, 180, 36),
    });
    const staleOtherBtn = new MockControlElement('button', env.getScrollY, {
      attrs: { type: 'button', 'data-nhiko-eid': 'eid_shifted' },
      text: 'Reset All',
      rect: makeRect(30, 1550, 120, 36),
    });
    const applyFilterBtn = new MockControlElement('button', env.getScrollY, {
      attrs: { type: 'button', 'data-nhiko-eid': 'eid_apply' },
      text: 'Apply Filters',
      rect: makeRect(170, 1550, 140, 36),
    });
    groupB.append(minInputB, staleOtherBtn, applyFilterBtn);

    const form = new MockControlElement('form', env.getScrollY, {
      rect: makeRect(20, 200, 400, 200),
    });
    const implicitSubmitBtn = new MockControlElement('button', env.getScrollY, {
      attrs: { 'data-nhiko-eid': 'eid_submit' },
      text: 'Submit Order',
      rect: makeRect(30, 240, 160, 40),
    });
    const explicitTypeBtn = new MockControlElement('button', env.getScrollY, {
      attrs: { type: 'button', 'data-nhiko-eid': 'eid_cancel' },
      text: 'Cancel',
      rect: makeRect(210, 240, 100, 40),
    });
    form.append(implicitSubmitBtn, explicitTypeBtn);

    env.body.append(stickyHeader, groupA, groupB, form);

    // 1. Fill off-screen element by stale eid with (group, label) fallback -> disambiguates Size vs Price & auto-scrolls
    const fillOutcome = pageFillAtScript({
      eid: 'eid_deleted_after_rerender',
      label: 'Minimum',
      group: 'Size',
      value: '90',
      clearFirst: true,
      submit: false,
      snapRadiusPx: 36,
    });
    assert.equal(fillOutcome.ok, true);
    assert.equal(fillOutcome.filled, true);
    assert.equal(minInputB.value, '90');
    assert.equal(minInputA.value, '');
    assert.ok(env.scrollCalls.length >= 1);

    // 2. Stale eid pointing to wrong label ('Reset All') when label='Apply Filters' -> falls back to 'Apply Filters', never clicks 'Reset All'
    const fallbackClick = pageClickAtScript({
      eid: 'eid_shifted',
      label: 'Apply Filters',
      snapRadiusPx: 36,
    });
    assert.equal(fallbackClick.ok, true);
    assert.equal(fallbackClick.clicked, true);
    assert.equal(applyFilterBtn.clickedCount, 1);
    assert.equal(staleOtherBtn.clickedCount, 0);

    // 3. Unmatched eid/label returns target_not_found without clicking shifted element
    const notFound = pageClickAtScript({
      eid: 'eid_shifted',
      label: 'Nonexistent Control',
      snapRadiusPx: 36,
    });
    assert.equal(notFound.ok, false);
    assert.equal(notFound.clicked, false);
    assert.equal(notFound.reason, 'target_not_found');
    assert.equal(staleOtherBtn.clickedCount, 0);

    // 4. D2 native submit guard: implicit <button> inside <form> blocked without confirmed:true
    const blockedSubmit = pageClickAtScript({
      eid: 'eid_submit',
      label: 'Submit Order',
      snapRadiusPx: 36,
    });
    assert.equal(blockedSubmit.ok, false);
    assert.equal(blockedSubmit.clicked, false);
    assert.equal(blockedSubmit.reason, 'confirmation_required');
    assert.equal(implicitSubmitBtn.clickedCount, 0);

    // Confirmed submit succeeds
    const confirmedSubmit = pageClickAtScript({
      eid: 'eid_submit',
      label: 'Submit Order',
      confirmed: true,
      snapRadiusPx: 36,
    });
    assert.equal(confirmedSubmit.ok, true);
    assert.equal(confirmedSubmit.clicked, true);
    assert.equal(implicitSubmitBtn.clickedCount, 1);

    // Non-submit button[type="button"] inside <form> clicks without confirmation
    const nonSubmitClick = pageClickAtScript({
      eid: 'eid_cancel',
      label: 'Cancel',
      snapRadiusPx: 36,
    });
    assert.equal(nonSubmitClick.ok, true);
    assert.equal(explicitTypeBtn.clickedCount, 1);

    // 5. label-only off-screen click and fill auto-scroll into view without eid or (x, y)
    env.setScrollY(0);
    env.scrollCalls.length = 0;
    const labelOnlyClick = pageClickAtScript({
      label: 'Apply Filters',
      snapRadiusPx: 36,
    });
    assert.equal(labelOnlyClick.ok, true);
    assert.equal(labelOnlyClick.clicked, true);
    assert.equal(applyFilterBtn.clickedCount, 2);
    assert.ok(env.scrollCalls.length >= 1);

    env.setScrollY(0);
    env.scrollCalls.length = 0;
    const labelOnlyFill = pageFillAtScript({
      label: 'Minimum',
      group: 'Size',
      value: '120',
      clearFirst: true,
      submit: false,
      snapRadiusPx: 36,
    });
    assert.equal(labelOnlyFill.ok, true);
    assert.equal(labelOnlyFill.filled, true);
    assert.equal(minInputB.value, '120');
    assert.ok(env.scrollCalls.length >= 1);
  } finally {
    env.cleanup();
  }
});

test('EngineInteractionPage validates hasEid||hasLabel||hasPoint, strips confirmed from tools, and settles post-action navigation conditionally (D4)', async () => {
  const env = createEnv();
  try {
    let tabStatus: 'complete' | 'loading' = 'complete';
    let tabUrl = 'https://portal.example/listings';
    let observerInjectCount = 0;
    let scriptCallCount = 0;

    const g = globalThis as Record<string, unknown>;
    g.chrome = {
      tabs: {
        query: async () => [{ id: 5, url: tabUrl, title: 'Listings', active: true, status: tabStatus }],
        get: async () => ({ id: 5, url: tabUrl, title: 'Listings', active: true, status: tabStatus }),
      },
      scripting: {
        executeScript: async (details: { func?: unknown; files?: string[] }) => {
          if (details.files) {
            observerInjectCount += 1;
            return [];
          }
          scriptCallCount += 1;
          return [{ result: { ok: true, clicked: true, filled: true, url: tabUrl, title: 'Listings' } }];
        },
      },
      runtime: {
        id: 'test-ext',
        onMessage: { addListener: () => {}, removeListener: () => {} },
      },
    };

    const engine = new EngineInteractionPage();
    const updates: Array<Record<string, unknown>> = [];
    (engine as unknown as { updateDisposition: (patch: Record<string, unknown>) => void }).updateDisposition = (
      patch,
    ) => {
      updates.push(patch);
    };

    // 1. Verify confirmed is stripped from BOTH page.click_at and page.fill_at in tools catalog
    const catalog = (
      engine as unknown as { buildToolsCatalog: () => { tools: Array<{ name: string; inputSchema: { properties?: Record<string, unknown> } }> } }
    ).buildToolsCatalog();
    const clickTool = catalog.tools.find((t) => t.name === 'page.click_at');
    const fillTool = catalog.tools.find((t) => t.name === 'page.fill_at');
    assert.ok(clickTool?.inputSchema.properties?.eid);
    assert.equal(clickTool?.inputSchema.properties?.confirmed, undefined);
    assert.ok(fillTool?.inputSchema.properties?.eid);
    assert.equal(fillTool?.inputSchema.properties?.confirmed, undefined);

    // 2. Verify hasEid || hasLabel || hasPoint validation
    const handleClickAt = (
      engine as unknown as { handleClickAt: (s: { signal: string; value: Record<string, unknown> }) => void }
    ).handleClickAt.bind(engine);
    const handleFillAt = (
      engine as unknown as { handleFillAt: (s: { signal: string; value: Record<string, unknown> }) => void }
    ).handleFillAt.bind(engine);

    handleClickAt({ signal: SignalType.CLICK_AT, value: { callId: 'c_lbl', label: 'Apply Filters' } });
    handleFillAt({ signal: SignalType.FILL_AT, value: { callId: 'f_lbl', label: 'Minimum', value: '90' } });
    await new Promise((resolve) => setTimeout(resolve, 220));
    assert.equal(scriptCallCount, 2);
    assert.equal(updates.some((u) => Boolean(u.pendingError)), false);

    updates.length = 0;
    handleClickAt({ signal: SignalType.CLICK_AT, value: { callId: 'c_bad' } });
    assert.ok(updates.some((u) => Boolean(u.pendingError)));

    updates.length = 0;
    handleFillAt({ signal: SignalType.FILL_AT, value: { callId: 'f_bad', value: 'hello', x: 100 } });
    assert.ok(updates.some((u) => Boolean(u.pendingError)));

    // 3. Verify conditional post-action settle (D4): URL change triggers observer re-injection
    updates.length = 0;
    observerInjectCount = 0;
    scriptCallCount = 0;
    handleClickAt({ signal: SignalType.CLICK_AT, value: { callId: 'c_nav', eid: 'eid_next' } });
    setTimeout(() => {
      tabUrl = 'https://portal.example/listings/page-2';
      tabStatus = 'loading';
      setTimeout(() => {
        tabStatus = 'complete';
      }, 180);
    }, 30);

    await new Promise((resolve) => setTimeout(resolve, 420));
    assert.equal(scriptCallCount, 1);
    assert.ok(observerInjectCount >= 2);
    const resultPatch = updates.find((u) => Boolean(u.pendingResult)) as
      | { pendingResult?: { url?: string } }
      | undefined;
    assert.equal(resultPatch?.pendingResult?.url, 'https://portal.example/listings/page-2');

    // 4. Verify non-navigating action probes once and does NOT re-inject observer
    updates.length = 0;
    observerInjectCount = 0;
    handleClickAt({ signal: SignalType.CLICK_AT, value: { callId: 'c_same', eid: 'eid_filter' } });
    await new Promise((resolve) => setTimeout(resolve, 220));
    assert.equal(observerInjectCount, 1);

    // 5. Verify summarizeActionResult appends rejection reason when ok === false
    const summarizeActionResult = (
      engine as unknown as {
        summarizeActionResult: (action: string, data: Record<string, unknown>) => string;
      }
    ).summarizeActionResult.bind(engine);
    assert.equal(
      summarizeActionResult('page.click_at', {
        ok: false,
        clicked: false,
        reason: 'confirmation_required',
        title: 'Checkout',
      }),
      'page.click_at on Checkout (confirmation_required)',
    );
    assert.equal(
      summarizeActionResult('page.fill_at', {
        ok: false,
        filled: false,
        reason: 'target_not_found',
      }),
      'page.fill_at executed (target_not_found)',
    );
  } finally {
    env.cleanup();
  }
});

test('pageClickAtScript dispatches exact coordinates on canvas/SVG maps without zoom button hijack, supports stale eid coordinate fallback, and preserves D2 submit guard', () => {
  const env = createEnv();
  try {
    const mapCanvas = new MockControlElement('canvas', env.getScrollY, {
      rect: makeRect(0, 0, 800, 600),
    });
    // Zoom button sits within 36 px of (320, 200)
    const zoomInBtn = new MockControlElement('button', env.getScrollY, {
      attrs: { type: 'button', 'aria-label': 'Zoom in' },
      text: '+',
      rect: makeRect(336, 190, 32, 32),
    });

    const mapSvg = new MockControlElement('svg', env.getScrollY, {
      rect: makeRect(0, 0, 800, 600),
    });
    const districtPath = new MockControlElement('path', env.getScrollY, {
      rect: makeRect(180, 140, 220, 180),
    });
    (districtPath as unknown as { click?: unknown }).click = undefined;
    mapSvg.append(districtPath);

    const form = new MockControlElement('form', env.getScrollY, {
      rect: makeRect(840, 100, 300, 260),
    });
    const inputSubmit = new MockControlElement('input', env.getScrollY, {
      attrs: { type: 'submit', value: 'Apply' },
      rect: makeRect(860, 140, 100, 36),
    });
    const buttonSubmit = new MockControlElement('button', env.getScrollY, {
      attrs: { type: 'submit' },
      text: 'Save',
      rect: makeRect(860, 190, 100, 36),
    });
    const implicitSubmit = new MockControlElement('button', env.getScrollY, {
      text: 'Continue',
      rect: makeRect(860, 240, 100, 36),
    });
    form.append(inputSubmit, buttonSubmit, implicitSubmit);

    const fallbackTile = new MockControlElement('div', env.getScrollY, {
      rect: makeRect(400, 300, 200, 200),
    });

    env.body.append(mapCanvas, zoomInBtn, mapSvg, form, fallbackTile);

    // 1. Canvas click at normalized (250, 250) -> exact (320, 200), NOT canvas center (400, 300), and NO hijack to Zoom in
    env.setElementFromPoint(() => mapCanvas);
    const canvasOutcome = pageClickAtScript({
      x: 250,
      y: 250,
      snapRadiusPx: 36,
    });
    assert.equal(canvasOutcome.ok, true);
    assert.equal(canvasOutcome.clicked, true);
    assert.equal(zoomInBtn.clickedCount, 0);
    assert.equal(env.scrollCalls.length, 0);
    assert.deepEqual(
      mapCanvas.dispatchedEvents.map((e) => e.type),
      ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'],
    );
    const canvasClickEvt = mapCanvas.dispatchedEvents.find((e) => e.type === 'click');
    assert.equal(canvasClickEvt?.clientX, 320);
    assert.equal(canvasClickEvt?.clientY, 200);
    assert.equal(canvasClickEvt?.screenX, 330);
    assert.equal(canvasClickEvt?.screenY, 220);
    assert.equal(canvasClickEvt?.composed, true);
    assert.equal(canvasClickEvt?.detail, 1);

    // 2. SVG <path> without .click() dispatches MouseEvent('click') at exact (px, py)
    env.setElementFromPoint(() => districtPath);
    const svgOutcome = pageClickAtScript({
      x: 200,
      y: 300,
      snapRadiusPx: 36,
    });
    assert.equal(svgOutcome.ok, true);
    assert.equal(svgOutcome.clicked, true);
    assert.equal(zoomInBtn.clickedCount, 0);
    const pathClickEvt = districtPath.dispatchedEvents.find((e) => e.type === 'click');
    assert.equal(pathClickEvt?.clientX, 256);
    assert.equal(pathClickEvt?.clientY, 240);
    assert.equal(pathClickEvt?.detail, 1);

    // 3. Stale eid + valid (x, y) falls back cleanly to coordinate click instead of target_not_found
    env.setElementFromPoint(() => fallbackTile);
    const fallbackOutcome = pageClickAtScript({
      eid: 'eid_stale_999',
      label: 'Missing Label',
      x: 391,
      y: 500,
      snapRadiusPx: 36,
    });
    assert.equal(fallbackOutcome.ok, true);
    assert.equal(fallbackOutcome.clicked, true);
    const tileClickEvt = fallbackTile.dispatchedEvents.find((e) => e.type === 'click');
    assert.equal(tileClickEvt?.clientX, 500);
    assert.equal(tileClickEvt?.clientY, 400);

    // 4. D2 native submit guard remains active for input[type="submit"], button[type="submit"], and implicit <button> in <form>
    for (const submitControl of [inputSubmit, buttonSubmit, implicitSubmit]) {
      env.setElementFromPoint(() => submitControl);
      const blocked = pageClickAtScript({
        x: 700,
        y: 200,
        snapRadiusPx: 36,
      });
      assert.equal(blocked.ok, false);
      assert.equal(blocked.clicked, false);
      assert.equal(blocked.reason, 'confirmation_required');
      assert.equal(submitControl.clickedCount, 0);
    }

    env.setElementFromPoint(() => buttonSubmit);
    const allowed = pageClickAtScript({
      x: 700,
      y: 258,
      confirmed: true,
      snapRadiusPx: 36,
    });
    assert.equal(allowed.ok, true);
    assert.equal(allowed.clicked, true);
    assert.equal(buttonSubmit.clickedCount, 1);
  } finally {
    env.cleanup();
  }
});
