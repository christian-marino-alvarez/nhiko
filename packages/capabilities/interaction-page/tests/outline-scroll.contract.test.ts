import assert from 'node:assert/strict';
import test from 'node:test';
import {
  INTERACTION_PAGE_OUTLINE_HEADING_MARGIN_PX,
  INTERACTION_PAGE_OUTLINE_MAX_SNIPPET_CHARS,
  INTERACTION_PAGE_POST_CLICK_SETTLE_MS,
  INTERACTION_PAGE_SCROLL_RECENTER_THRESHOLD_PX,
  SignalType,
} from '../src/constants.mjs';
import { EngineInteractionPage } from '../src/engine/index.mjs';
import { pageScrollScript } from '../src/page-scripts.mjs';
import { pageEventSchema, scrollPayloadSchema } from '../src/schema.mjs';
import { buildPageOutline, installPageEventObserver } from '../src/shards/index.mjs';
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
}

interface ScheduledTimer {
  id: number;
  runAt: number;
  fn: () => void;
  cleared: boolean;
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

class MockTextNode {
  public nodeValue: string;
  public parentElement: MockElement;
  public rect: RectBox;

  public constructor(value: string, parentElement: MockElement, rect?: RectBox) {
    this.nodeValue = value;
    this.parentElement = parentElement;
    this.rect = rect ?? parentElement.docRect;
  }
}

class MockElement {
  public tagName: string;
  public docRect: RectBox;
  public style: MockStyle;
  public textContent: string;
  public innerText: string;
  public children: MockElement[] = [];
  public textNodes: MockTextNode[] = [];
  public parentElement: MockElement | null = null;
  public isConnected = true;
  public scrollHeight = 4000;
  public clientHeight = 800;
  public scrollWidth = 1280;
  public clientWidth = 1280;
  public scrollTop = 0;
  public scrollLeft = 0;
  public onGetRect?: () => RectBox;
  public shadowRoot: { elementFromPoint: (px: number, py: number) => MockElement | null } | null = null;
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
    },
  ) {
    this.tagName = tagName.toUpperCase();
    this.getScrollY = getScrollY;
    this.docRect = options?.rect ?? makeRect(0, 0, 1000, 100);
    this.style = {
      display: options?.style?.display ?? 'block',
      visibility: options?.style?.visibility ?? 'visible',
      opacity: options?.style?.opacity ?? '1',
      position: options?.style?.position ?? 'static',
    };
    this.textContent = options?.text ?? '';
    this.innerText = options?.text ?? '';
    if (options?.attrs) {
      for (const [k, v] of Object.entries(options.attrs)) {
        this.attrs.set(k, v);
      }
    }
  }

  public get nextElementSibling(): MockElement | null {
    let sibling: MockElement | null = null;
    if (this.parentElement) {
      const idx = this.parentElement.children.indexOf(this);
      sibling = idx >= 0 ? (this.parentElement.children[idx + 1] ?? null) : null;
    }
    return sibling;
  }

  public append(...nodes: MockElement[]): void {
    for (const node of nodes) {
      node.parentElement = this;
      this.children.push(node);
    }
  }

  public appendText(value: string, rect?: RectBox): MockTextNode {
    const node = new MockTextNode(value, this, rect);
    this.textNodes.push(node);
    this.textContent = this.textContent ? `${this.textContent} ${value}` : value;
    this.innerText = this.textContent;
    return node;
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
    const base = this.onGetRect ? this.onGetRect() : this.docRect;
    const isFixed = this.style.position === 'fixed';
    const offsetY = isFixed ? 0 : this.getScrollY();
    return makeRect(base.left, base.top - offsetY, base.width, base.height);
  }

  public matches(selector: string): boolean {
    const tokens = selector
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
    return tokens.some((token) => matchesToken(this, token));
  }

  public closest(selector: string): MockElement | null {
    let cursor: MockElement | null = this.parentElement;
    let found: MockElement | null = null;
    while (cursor && !found) {
      if (cursor.matches(selector)) {
        found = cursor;
      }
      cursor = cursor.parentElement;
    }
    return found;
  }

  public querySelector(selector: string): MockElement | null {
    const clean = selector.replace(/^:scope\s*>\s*/, '').trim();
    const list = clean === selector ? this.querySelectorAll(selector) : this.children.filter((c) => c.matches(clean));
    return list[0] ?? null;
  }

  public querySelectorAll(selector: string): MockElement[] {
    return querySubtree(this.children, selector);
  }
}

function matchesToken(el: MockElement, token: string): boolean {
  const tag = el.tagName.toLowerCase();
  let matched = false;
  if (token === '*') {
    matched = true;
  } else if (token.startsWith('[') && token.endsWith(']')) {
    const inner = token.slice(1, -1);
    const eqIdx = inner.indexOf('=');
    if (eqIdx === -1) {
      matched = el.hasAttribute(inner);
    } else {
      const attrName = inner.slice(0, eqIdx).trim();
      const attrVal = inner.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, '');
      matched = el.getAttribute(attrName) === attrVal;
    }
  } else {
    const bracketIdx = token.indexOf('[');
    if (bracketIdx > 0 && token.endsWith(']')) {
      const baseTag = token.slice(0, bracketIdx).toLowerCase();
      const attrPart = token.slice(bracketIdx);
      matched = tag === baseTag && matchesToken(el, attrPart);
    } else {
      matched = tag === token.toLowerCase();
    }
  }
  return matched;
}

function querySubtree(roots: readonly MockElement[], selector: string): MockElement[] {
  const matches: MockElement[] = [];
  const visit = (nodes: readonly MockElement[]): void => {
    for (const node of nodes) {
      if (node.matches(selector)) {
        matches.push(node);
      }
      if (node.children.length > 0) {
        visit(node.children);
      }
    }
  };
  visit(roots);
  return matches;
}

function collectTextNodes(root: MockElement): MockTextNode[] {
  const nodes: MockTextNode[] = [...root.textNodes];
  for (const child of root.children) {
    nodes.push(...collectTextNodes(child));
  }
  return nodes;
}

interface TestHarness {
  docElement: MockElement;
  bodyElement: MockElement;
  emitted: RawShardPageEvent[];
  scrollCalls: number[];
  getScrollY: () => number;
  setScrollY: (y: number) => void;
  setScrollHeight: (h: number) => void;
  setUrl: (url: string) => void;
  setElementFromPoint: (fn: (px: number, py: number) => MockElement | null) => void;
  setAssistedAction: (actionHash: string | null) => void;
  advance: (ms: number) => void;
  dispatchWindow: (type: string) => void;
  dispatchDocument: (type: string, target?: unknown) => void;
  cleanup: () => void;
}

function createHarness(mockTimers = true): TestHarness {
  let currentTime = 500_000;
  let nextTimerId = 1;
  const timers: ScheduledTimer[] = [];
  const emitted: RawShardPageEvent[] = [];
  const scrollCalls: number[] = [];
  const windowListeners = new Map<string, Array<(ev: unknown) => void>>();
  const docListeners = new Map<string, Array<(ev: unknown) => void>>();

  let scrollY = 0;
  let href = 'https://listings.example/madrid';
  let elementFromPointHandler: (px: number, py: number) => MockElement | null = () => bodyElement;
  const getScrollY = () => scrollY;

  const origDateNow = Date.now;
  const origSetTimeout = globalThis.setTimeout;
  const origClearTimeout = globalThis.clearTimeout;
  const g = globalThis as Record<string, unknown>;
  const savedKeys = [
    'window',
    'document',
    'chrome',
    'Element',
    'HTMLElement',
    'Node',
    'NodeFilter',
    'Event',
  ] as const;
  const savedGlobals = new Map<string, unknown>(savedKeys.map((k) => [k, g[k]]));

  if (mockTimers) {
    Date.now = () => currentTime;
    (globalThis as unknown as { setTimeout: unknown }).setTimeout = (
      fn: () => void,
      delayMs = 0,
    ): number => {
      const id = nextTimerId;
      nextTimerId += 1;
      timers.push({ id, runAt: currentTime + delayMs, fn, cleared: false });
      return id;
    };
    (globalThis as unknown as { clearTimeout: unknown }).clearTimeout = (id: number): void => {
      for (const timer of timers) {
        if (timer.id === id) {
          timer.cleared = true;
        }
      }
    };
  }

  const docElement = new MockElement('html', getScrollY, { rect: makeRect(0, 0, 1280, 4000) });
  docElement.scrollHeight = 4000;
  const bodyElement = new MockElement('body', getScrollY, { rect: makeRect(0, 0, 1280, 4000) });
  docElement.append(bodyElement);

  const mockWindow: Record<string, unknown> = {
    innerWidth: 1280,
    innerHeight: 800,
    scrollX: 0,
    get scrollY() {
      return scrollY;
    },
    location: {
      protocol: 'https:',
      get href() {
        return href;
      },
    },
    getComputedStyle: (el: MockElement) => el.style,
    scrollTo: (opts: { top?: number }) => {
      const nextY = Math.round(opts.top ?? 0);
      scrollCalls.push(nextY);
      scrollY = nextY;
    },
    addEventListener: (type: string, fn: (ev: unknown) => void) => {
      const list = windowListeners.get(type) ?? [];
      list.push(fn);
      windowListeners.set(type, list);
    },
  };

  const mockDocument: Record<string, unknown> = {
    readyState: 'complete',
    title: 'Madrid Listings',
    visibilityState: 'visible',
    documentElement: docElement,
    body: bodyElement,
    activeElement: bodyElement,
    querySelectorAll: (selector: string) => querySubtree([bodyElement], selector),
    elementFromPoint: (px: number, py: number) => elementFromPointHandler(px, py),
    createTreeWalker: (root: MockElement) => {
      const nodes = collectTextNodes(root);
      let cursor = -1;
      return {
        nextNode: () => {
          cursor += 1;
          return cursor < nodes.length ? nodes[cursor] : null;
        },
      };
    },
    createRange: () => {
      let currentNode: MockTextNode | null = null;
      return {
        selectNodeContents: (node: MockTextNode) => {
          currentNode = node;
        },
        getBoundingClientRect: () => {
          const base = currentNode?.rect ?? makeRect(0, 0, 0, 0);
          return makeRect(base.left, base.top - scrollY, base.width, base.height);
        },
      };
    },
    dispatchEvent: () => true,
    addEventListener: (type: string, fn: (ev: unknown) => void) => {
      const list = docListeners.get(type) ?? [];
      list.push(fn);
      docListeners.set(type, list);
    },
  };

  class MockEvent {
    public type: string;
    public constructor(type: string) {
      this.type = type;
    }
  }

  g.window = mockWindow;
  g.document = mockDocument;
  g.Element = MockElement;
  g.HTMLElement = MockElement;
  g.Node = MockElement;
  g.NodeFilter = { SHOW_TEXT: 4 };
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

  const flushTimersUntil = (targetTime: number): void => {
    let keepRunning = true;
    while (keepRunning) {
      const due = timers
        .filter((t) => !t.cleared && t.runAt <= targetTime)
        .sort((a, b) => a.runAt - b.runAt)[0];
      if (due) {
        due.cleared = true;
        currentTime = Math.max(currentTime, due.runAt);
        due.fn();
      } else {
        keepRunning = false;
      }
    }
    currentTime = Math.max(currentTime, targetTime);
  };

  return {
    docElement,
    bodyElement,
    emitted,
    scrollCalls,
    getScrollY,
    setScrollY: (y: number) => {
      scrollY = y;
    },
    setScrollHeight: (h: number) => {
      docElement.scrollHeight = h;
    },
    setUrl: (nextUrl: string) => {
      href = nextUrl;
    },
    setElementFromPoint: (fn: (px: number, py: number) => MockElement | null) => {
      elementFromPointHandler = fn;
    },
    setAssistedAction: (actionHash: string | null) => {
      if (actionHash) {
        mockWindow.__nhikoActiveAction = { actionHash, expiresAt: currentTime + 1500 };
      } else {
        delete mockWindow.__nhikoActiveAction;
      }
    },
    advance: (ms: number) => {
      flushTimersUntil(currentTime + ms);
    },
    dispatchWindow: (type: string) => {
      for (const fn of windowListeners.get(type) ?? []) {
        fn({ type });
      }
    },
    dispatchDocument: (type: string, target: unknown = bodyElement) => {
      for (const fn of docListeners.get(type) ?? []) {
        fn({ type, target });
      }
    },
    cleanup: () => {
      Date.now = origDateNow;
      globalThis.setTimeout = origSetTimeout;
      globalThis.clearTimeout = origClearTimeout;
      for (const [k, v] of savedGlobals.entries()) {
        if (v === undefined) {
          delete g[k];
        } else {
          g[k] = v;
        }
      }
    },
  };
}

test('buildPageOutline extracts eid, scrollTargetY (centered short vs top-aligned tall below sticky header), and privacy-safe snippet', () => {
  const harness = createHarness();
  try {
    const stickyHeader = new MockElement('header', harness.getScrollY, {
      rect: makeRect(0, 0, 1280, 80),
      style: { position: 'fixed' },
    });
    stickyHeader.appendText('Site Navigation');

    const shortWrapper = new MockElement('div', harness.getScrollY, {
      rect: makeRect(40, 1200, 900, 200),
    });
    const shortHeading = new MockElement('h2', harness.getScrollY, {
      rect: makeRect(40, 1200, 900, 32),
    });
    shortHeading.appendText('Price History');
    const visibleSummary = new MockElement('p', harness.getScrollY, {
      rect: makeRect(40, 1240, 900, 60),
    });
    visibleSummary.appendText('Sold in 2024 for 320,000 EUR with renovated terrace.');
    const hiddenNote = new MockElement('span', harness.getScrollY, {
      rect: makeRect(40, 1300, 200, 20),
      style: { display: 'none' },
    });
    hiddenNote.appendText('HIDDEN_INTERNAL_TOKEN');
    const secretInput = new MockElement('input', harness.getScrollY, {
      attrs: { type: 'password' },
      rect: makeRect(40, 1320, 200, 30),
    });
    secretInput.appendText('SECRET_PASS_123');
    const scriptNode = new MockElement('script', harness.getScrollY, {
      rect: makeRect(40, 1340, 100, 10),
    });
    scriptNode.appendText('window.__secret = true;');
    shortWrapper.append(shortHeading, visibleSummary, hiddenNote, secretInput, scriptNode);

    const tallSection = new MockElement('section', harness.getScrollY, {
      attrs: { 'aria-label': 'Property Description' },
      rect: makeRect(40, 2000, 900, 1200),
    });
    const tallBody = new MockElement('p', harness.getScrollY, {
      rect: makeRect(40, 2050, 900, 300),
    });
    tallBody.appendText('Property Description '.concat('Bright south-facing apartment '.repeat(15)));
    tallSection.append(tallBody);

    harness.bodyElement.append(stickyHeader, shortWrapper, tallSection);

    const outline = buildPageOutline();
    assert.equal(outline.scrollHeight, 4000);
    assert.equal(outline.viewportHeight, 800);

    const shortSec = outline.sections.find((s) => s.heading === 'Price History');
    assert.ok(shortSec);
    assert.ok(shortSec.eid);
    assert.equal(shortSec.docY, 1200);
    assert.equal(shortSec.height, 200);
    assert.equal(shortSec.scrollTargetY, 860);
    assert.equal(
      shortSec.snippet,
      'Sold in 2024 for 320,000 EUR with renovated terrace.',
    );

    const tallSec = outline.sections.find((s) => s.heading === 'Property Description');
    assert.ok(tallSec);
    assert.ok(tallSec.eid);
    assert.equal(tallSec.docY, 2000);
    assert.equal(tallSec.height, 1200);
    assert.equal(tallSec.scrollTargetY, 2000 - 80 - INTERACTION_PAGE_OUTLINE_HEADING_MARGIN_PX);
    assert.ok(tallSec.snippet);
    assert.ok(!tallSec.snippet.startsWith('Property Description'));
    assert.ok(tallSec.snippet.length <= INTERACTION_PAGE_OUTLINE_MAX_SNIPPET_CHARS);
  } finally {
    harness.cleanup();
  }
});

test('SPA click URL change emits load with outline+viewportMap, modal close emits focus, click emits neither, and unchanged scroll deduplicates outline', () => {
  const harness = createHarness();
  try {
    const main = new MockElement('main', harness.getScrollY, {
      attrs: { 'aria-label': 'Results' },
      rect: makeRect(0, 0, 1200, 2000),
    });
    const heading = new MockElement('h1', harness.getScrollY, {
      rect: makeRect(20, 40, 600, 40),
    });
    heading.appendText('Apartments in Madrid');
    const actionBtn = new MockElement('button', harness.getScrollY, {
      rect: makeRect(20, 100, 160, 40),
    });
    actionBtn.appendText('Open Listing');
    const lowerBtn = new MockElement('button', harness.getScrollY, {
      rect: makeRect(20, 650, 180, 40),
    });
    lowerBtn.appendText('Load More Results');
    const modal = new MockElement('div', harness.getScrollY, {
      attrs: { role: 'dialog', 'aria-label': 'Filter Modal' },
      rect: makeRect(100, 100, 500, 400),
      style: { display: 'block', position: 'fixed' },
    });
    const closeBtn = new MockElement('button', harness.getScrollY, {
      rect: makeRect(500, 120, 60, 32),
    });
    closeBtn.appendText('Close');
    modal.append(closeBtn);
    main.append(heading, actionBtn, lowerBtn, modal);
    harness.bodyElement.append(main);

    installPageEventObserver();
    const initialLoad = harness.emitted.find((e) => e.eventType === 'load');
    assert.ok(initialLoad?.outline);
    assert.ok(initialLoad?.viewportMap);
    const parsedInitial = pageEventSchema.safeParse({ ...initialLoad, tabId: 1 });
    assert.equal(parsedInitial.success, true);

    harness.emitted.length = 0;

    // 1. Click causing SPA URL change
    harness.dispatchDocument('click', actionBtn);
    assert.equal(harness.emitted.length, 1);
    assert.equal(harness.emitted[0].eventType, 'click');
    assert.equal(harness.emitted[0].outline, undefined);
    assert.equal(harness.emitted[0].viewportMap, undefined);

    harness.setUrl('https://listings.example/madrid/123');
    harness.advance(INTERACTION_PAGE_POST_CLICK_SETTLE_MS + 10);

    const spaLoad = harness.emitted.find((e) => e.eventType === 'load');
    assert.ok(spaLoad?.outline);
    assert.ok(spaLoad?.viewportMap);

    // 2. Subsequent scroll with unchanged DOM & URL deduplicates outline
    harness.emitted.length = 0;
    harness.setAssistedAction('act_scroll');
    harness.setScrollY(500);
    harness.dispatchDocument('scroll', harness.docElement);
    harness.advance(300);

    assert.equal(harness.emitted.length, 1);
    assert.equal(harness.emitted[0].eventType, 'scroll');
    assert.equal(harness.emitted[0].outline, undefined);
    assert.ok(harness.emitted[0].viewportMap);

    // 3. Click closing modal overlay (same URL) emits 'focus' with outline+viewportMap
    harness.emitted.length = 0;
    harness.dispatchDocument('click', closeBtn);
    assert.equal(harness.emitted[0].eventType, 'click');
    modal.style.display = 'none';
    harness.advance(INTERACTION_PAGE_POST_CLICK_SETTLE_MS + 10);

    const focusAfterModal = harness.emitted.find((e) => e.eventType === 'focus');
    assert.ok(focusAfterModal?.outline);
    assert.ok(focusAfterModal?.viewportMap);

    // 4. popstate triggers debounced 'load' with outline
    harness.emitted.length = 0;
    harness.setUrl('https://listings.example/madrid');
    harness.dispatchWindow('popstate');
    harness.advance(INTERACTION_PAGE_POST_CLICK_SETTLE_MS + 10);

    const popstateLoad = harness.emitted.find((e) => e.eventType === 'load');
    assert.ok(popstateLoad?.outline);
  } finally {
    harness.cleanup();
  }
});

test('scrollPayloadSchema accepts eid alone or with targetY, and pageScrollScript centers by eid and re-centers after lazy layout shift', async () => {
  const eidOnlyParsed = scrollPayloadSchema.safeParse({ direction: 'to', eid: 'eid_7' });
  assert.equal(eidOnlyParsed.success, true);

  const eidAndFallbackParsed = scrollPayloadSchema.safeParse({
    direction: 'to',
    eid: 'eid_7',
    targetY: 900,
  });
  assert.equal(eidAndFallbackParsed.success, true);

  const harness = createHarness(false);
  try {
    const stickyHeader = new MockElement('header', harness.getScrollY, {
      rect: makeRect(0, 0, 1280, 80),
      style: { position: 'fixed' },
    });
    let lazyShiftPx = 0;
    const targetCard = new MockElement('section', harness.getScrollY, {
      attrs: { 'data-nhiko-eid': 'eid_target' },
      rect: makeRect(40, 1200, 900, 200),
    });
    targetCard.onGetRect = () => makeRect(40, 1200 + lazyShiftPx, 900, 200);
    harness.bodyElement.append(stickyHeader, targetCard);

    const scrollPromise = pageScrollScript({
      direction: 'to',
      eid: 'eid_target',
      targetY: 400,
      recenterThresholdPx: INTERACTION_PAGE_SCROLL_RECENTER_THRESHOLD_PX,
      behavior: 'smooth',
      settleMs: 15,
      actionHash: 'act_eid_scroll',
    });

    // Initial instant jump centers at 1200 + 100 - (80 + 800)/2 = 860
    assert.deepEqual(harness.scrollCalls, [860]);

    // Simulate lazy image expanding page above target by 240px during settleMs
    lazyShiftPx = 240;
    harness.setScrollHeight(4240);

    const result = await scrollPromise;
    assert.equal(result.centeredEid, true);
    assert.equal(result.scrolled, true);
    assert.equal(result.scrollY, 1100);
    assert.deepEqual(harness.scrollCalls, [860, 1100]);
  } finally {
    harness.cleanup();
  }
});

test('EngineInteractionPage handleScroll accepts direction "to" with normalized (x, y) without targetY/eid and rejects incomplete target', async () => {
  const harness = createHarness(false);
  try {
    const executedCalls: Array<{ func?: unknown; args?: unknown[] }> = [];
    const g = globalThis as Record<string, unknown>;
    g.chrome = {
      tabs: {
        query: async () => [{ id: 12, url: 'https://listings.example/madrid', title: 'Listings', active: true }],
        get: async () => ({ id: 12, url: 'https://listings.example/madrid', title: 'Listings', active: true }),
      },
      scripting: {
        executeScript: async (details: { func?: unknown; args?: unknown[]; files?: string[] }) => {
          if (details.func) {
            executedCalls.push({ func: details.func, args: details.args });
            return [{ result: { scrolled: true, centeredPoint: true, url: 'https://listings.example/madrid', title: 'Listings' } }];
          }
          return [];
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

    const handleScroll = (
      engine as unknown as {
        handleScroll: (signal: { signal: string; value: Record<string, unknown> }) => void;
      }
    ).handleScroll.bind(engine);

    handleScroll({
      signal: SignalType.SCROLL,
      value: { callId: 'call_pt_1', direction: 'to', x: 520, y: 840, actionHash: 'act_pt' },
    });

    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(executedCalls.length, 1);
    assert.equal(executedCalls[0].func, pageScrollScript);
    const forwardedArgs = (executedCalls[0].args?.[0] ?? {}) as Record<string, unknown>;
    assert.equal(forwardedArgs.direction, 'to');
    assert.equal(forwardedArgs.x, 520);
    assert.equal(forwardedArgs.y, 840);
    assert.equal(forwardedArgs.targetY, undefined);
    assert.equal(forwardedArgs.eid, undefined);
    assert.ok(updates.some((u) => Boolean(u.pendingResult) && !u.pendingError));

    updates.length = 0;
    handleScroll({
      signal: SignalType.SCROLL,
      value: { callId: 'call_pt_bad', direction: 'to', x: 520 },
    });
    assert.equal(executedCalls.length, 1);
    assert.ok(updates.some((u) => Boolean(u.pendingError)));
  } finally {
    harness.cleanup();
  }
});

test('pageScrollScript direction "to" with normalized (x, y) centers an <img> directly and centers an <article> card below sticky header', async () => {
  const harness = createHarness(false);
  try {
    const stickyHeader = new MockElement('header', harness.getScrollY, {
      rect: makeRect(0, 0, 1280, 80),
      style: { position: 'fixed' },
    });

    const card = new MockElement('article', harness.getScrollY, {
      rect: makeRect(60, 1000, 500, 320),
    });
    const photo = new MockElement('img', harness.getScrollY, {
      rect: makeRect(60, 1020, 500, 180),
    });
    const priceLabel = new MockElement('span', harness.getScrollY, {
      rect: makeRect(80, 1240, 200, 24),
    });
    priceLabel.appendText('450,000 EUR');
    card.append(photo, priceLabel);

    const shadowHost = new MockElement('div', harness.getScrollY, {
      rect: makeRect(620, 1400, 400, 220),
    });
    const shadowImg = new MockElement('img', harness.getScrollY, {
      rect: makeRect(620, 1420, 400, 180),
    });
    shadowHost.shadowRoot = {
      elementFromPoint: () => shadowImg,
    };

    harness.bodyElement.append(stickyHeader, card, shadowHost);

    // 1. Hit <img> inside <article> -> centers <img> directly (1020 + 90 - 440 = 670, not card 720)
    harness.setScrollY(400);
    const pointHits: Array<[number, number]> = [];
    harness.setElementFromPoint((px, py) => {
      pointHits.push([px, py]);
      return photo;
    });

    const imgResult = await pageScrollScript({
      direction: 'to',
      x: 250,
      y: 888,
      recenterThresholdPx: INTERACTION_PAGE_SCROLL_RECENTER_THRESHOLD_PX,
      behavior: 'smooth',
      settleMs: 10,
      actionHash: 'act_img_center',
    });

    assert.deepEqual(pointHits[0], [320, 710]);
    assert.equal(imgResult.centeredPoint, true);
    assert.equal(imgResult.centeredEid, false);
    assert.equal(imgResult.scrollY, 670);
    assert.deepEqual(harness.scrollCalls, [670]);

    // 2. Hit <span> inside <article> (80 <= 320 <= 800*1.15) -> centers <article> (1000 + 160 - 440 = 720)
    //    plus lazy shift (+100px) re-centering to 820
    harness.scrollCalls.length = 0;
    harness.setScrollY(500);
    let lazyShiftPx = 0;
    card.onGetRect = () => makeRect(60, 1000 + lazyShiftPx, 500, 320);
    harness.setElementFromPoint(() => priceLabel);

    const cardScrollPromise = pageScrollScript({
      direction: 'to',
      x: 150,
      y: 940,
      recenterThresholdPx: INTERACTION_PAGE_SCROLL_RECENTER_THRESHOLD_PX,
      behavior: 'smooth',
      settleMs: 15,
      actionHash: 'act_card_center',
    });
    assert.deepEqual(harness.scrollCalls, [720]);
    lazyShiftPx = 100;
    const cardResult = await cardScrollPromise;
    assert.equal(cardResult.centeredPoint, true);
    assert.equal(cardResult.centeredEid, false);
    assert.equal(cardResult.scrollY, 820);
    assert.deepEqual(harness.scrollCalls, [720, 820]);

    // 3. Hit element inside open Shadow DOM -> traverses shadowRoot.elementFromPoint and centers shadowImg (1420 + 90 - 440 = 1070)
    harness.scrollCalls.length = 0;
    harness.setScrollY(800);
    harness.setElementFromPoint(() => shadowHost);

    const shadowResult = await pageScrollScript({
      direction: 'to',
      x: 640,
      y: 888,
      recenterThresholdPx: INTERACTION_PAGE_SCROLL_RECENTER_THRESHOLD_PX,
      behavior: 'smooth',
      settleMs: 10,
      actionHash: 'act_shadow_center',
    });
    assert.equal(shadowResult.centeredPoint, true);
    assert.equal(shadowResult.centeredEid, false);
    assert.equal(shadowResult.scrollY, 1070);
  } finally {
    harness.cleanup();
  }
});
