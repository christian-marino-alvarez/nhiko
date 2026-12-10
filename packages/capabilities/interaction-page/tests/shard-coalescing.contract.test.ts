import assert from 'node:assert/strict';
import test from 'node:test';
import {
  INTERACTION_PAGE_FOCUS_THROTTLE_MS,
  INTERACTION_PAGE_SCROLL_DEBOUNCE_MS,
  INTERACTION_PAGE_USER_FOCUS_BAND_PX,
  INTERACTION_PAGE_USER_FOCUS_DEDUPE_MS,
  INTERACTION_PAGE_USER_FOCUS_THROTTLE_MS,
  INTERACTION_PAGE_USER_SCROLL_DEBOUNCE_MS,
  INTERACTION_PAGE_USER_SCROLL_MIN_DELTA_PX,
  INTERACTION_PAGE_USER_SCROLL_MIN_INTERVAL_MS,
} from '../src/constants.mjs';
import { installPageEventObserver } from '../src/shards/index.mjs';
import type { RawShardPageEvent } from '../src/types.mjs';

interface ScheduledTimer {
  id: number;
  runAt: number;
  fn: () => void;
  cleared: boolean;
}

class MockElement {
  public tagName: string;
  public scrollTop = 0;
  public scrollLeft = 0;
  public scrollHeight = 2000;
  public clientHeight = 800;
  public textContent = '';
  private attrs = new Map<string, string>();

  public constructor(tagName: string) {
    this.tagName = tagName.toUpperCase();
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

  public closest(): null {
    return null;
  }

  public querySelector(): null {
    return null;
  }

  public querySelectorAll(): MockElement[] {
    return [];
  }

  public getBoundingClientRect() {
    return { left: 0, top: 0, width: 100, height: 100, right: 100, bottom: 100 };
  }
}

interface ShardHarness {
  emitted: RawShardPageEvent[];
  now: () => number;
  advance: (ms: number) => void;
  setScrollY: (y: number) => void;
  setScrollHeight: (height: number) => void;
  setUrl: (url: string) => void;
  setVisibility: (state: 'visible' | 'hidden') => void;
  setAssistedAction: (actionHash: string | null, ttlMs?: number) => void;
  dispatchWindow: (type: string) => void;
  dispatchDocument: (type: string, target?: unknown) => void;
  cleanup: () => void;
}

function createShardHarness(initialScrollY = 0, initialScrollHeight = 2000): ShardHarness {
  let currentTime = 100_000;
  let nextTimerId = 1;
  const timers: ScheduledTimer[] = [];
  const emitted: RawShardPageEvent[] = [];
  const windowListeners = new Map<string, Array<(ev: unknown) => void>>();
  const docListeners = new Map<string, Array<(ev: unknown) => void>>();

  const origDateNow = Date.now;
  const origSetTimeout = globalThis.setTimeout;
  const origClearTimeout = globalThis.clearTimeout;
  const g = globalThis as Record<string, unknown>;
  const savedKeys = ['window', 'document', 'chrome', 'Element', 'HTMLElement', 'Node'] as const;
  const savedGlobals = new Map<string, unknown>(savedKeys.map((k) => [k, g[k]]));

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

  const docElement = new MockElement('html');
  docElement.scrollHeight = initialScrollHeight;
  const bodyElement = new MockElement('body');

  let visibilityState: 'visible' | 'hidden' = 'visible';
  let scrollY = initialScrollY;
  let href = 'https://listings.example/madrid';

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
    getComputedStyle: () => ({ display: 'block', visibility: 'visible' }),
    addEventListener: (type: string, fn: (ev: unknown) => void) => {
      const list = windowListeners.get(type) ?? [];
      list.push(fn);
      windowListeners.set(type, list);
    },
  };

  const mockDocument: Record<string, unknown> = {
    readyState: 'complete',
    title: 'Listings Madrid',
    documentElement: docElement,
    body: bodyElement,
    activeElement: bodyElement,
    get visibilityState() {
      return visibilityState;
    },
    querySelectorAll: () => [],
    addEventListener: (type: string, fn: (ev: unknown) => void) => {
      const list = docListeners.get(type) ?? [];
      list.push(fn);
      docListeners.set(type, list);
    },
  };

  const mockChrome = {
    runtime: {
      sendMessage: (msg: { payload?: RawShardPageEvent }) => {
        if (msg?.payload) {
          emitted.push(msg.payload);
        }
        return Promise.resolve();
      },
    },
  };

  g.Element = MockElement;
  g.HTMLElement = MockElement;
  g.Node = MockElement;
  g.window = mockWindow;
  g.document = mockDocument;
  g.chrome = mockChrome;

  installPageEventObserver();
  emitted.length = 0;

  const advance = (ms: number): void => {
    const targetTime = currentTime + ms;
    let keepRunning = true;
    while (keepRunning) {
      const due = timers
        .filter((t) => !t.cleared && t.runAt <= targetTime)
        .sort((a, b) => a.runAt - b.runAt)[0];
      if (due) {
        due.cleared = true;
        currentTime = due.runAt;
        due.fn();
      } else {
        keepRunning = false;
      }
    }
    currentTime = targetTime;
  };

  return {
    emitted,
    now: () => currentTime,
    advance,
    setScrollY: (y: number) => {
      scrollY = y;
    },
    setScrollHeight: (height: number) => {
      docElement.scrollHeight = height;
    },
    setUrl: (nextUrl: string) => {
      href = nextUrl;
    },
    setVisibility: (nextState: 'visible' | 'hidden') => {
      visibilityState = nextState;
      const listeners = docListeners.get('visibilitychange') ?? [];
      for (const listener of listeners) {
        listener({ target: mockDocument });
      }
    },
    setAssistedAction: (actionHash: string | null, ttlMs = 1500) => {
      if (actionHash) {
        mockWindow.__nhikoActiveAction = {
          actionHash,
          expiresAt: currentTime + ttlMs,
        };
      } else {
        delete mockWindow.__nhikoActiveAction;
      }
    },
    dispatchWindow: (type: string) => {
      const listeners = windowListeners.get(type) ?? [];
      for (const listener of listeners) {
        listener({ target: mockWindow });
      }
    },
    dispatchDocument: (type: string, target: unknown = docElement) => {
      const listeners = docListeners.get(type) ?? [];
      for (const listener of listeners) {
        listener({ target });
      }
    },
    cleanup: () => {
      Date.now = origDateNow;
      globalThis.setTimeout = origSetTimeout;
      globalThis.clearTimeout = origClearTimeout;
      for (const key of savedKeys) {
        const prev = savedGlobals.get(key);
        if (prev === undefined) {
          delete g[key];
        } else {
          g[key] = prev;
        }
      }
    },
  };
}

test('user scroll debounces at 500ms, enforces 800ms interval and 80px delta, and allows top/atBottom transitions', () => {
  const h = createShardHarness(0, 2000);
  try {
    // Small delta (< 80px) from 0 -> 40 is suppressed after 500ms debounce
    h.setScrollY(INTERACTION_PAGE_USER_SCROLL_MIN_DELTA_PX - 40);
    h.dispatchDocument('scroll');
    h.advance(INTERACTION_PAGE_SCROLL_DEBOUNCE_MS);
    assert.equal(h.emitted.length, 0);
    h.advance(INTERACTION_PAGE_USER_SCROLL_DEBOUNCE_MS);
    assert.equal(h.emitted.length, 0);

    // Meaningful delta (>= 80px) emits once after 500ms debounce
    h.setScrollY(200);
    h.dispatchDocument('scroll');
    h.advance(INTERACTION_PAGE_USER_SCROLL_DEBOUNCE_MS - 1);
    assert.equal(h.emitted.length, 0);
    h.advance(1);
    assert.equal(h.emitted.length, 1);
    assert.equal(h.emitted[0]?.eventType, 'scroll');
    assert.equal(h.emitted[0]?.origin, 'user');

    // Another big scroll whose callback lands within < 800ms min interval is suppressed
    h.advance(200);
    h.setScrollY(500);
    h.dispatchDocument('scroll');
    h.advance(INTERACTION_PAGE_USER_SCROLL_DEBOUNCE_MS);
    assert.equal(h.emitted.length, 1);

    // After >= 800ms since last emission, delta < 80px from last emitted Y (200 -> 240) is suppressed
    h.advance(INTERACTION_PAGE_USER_SCROLL_MIN_INTERVAL_MS);
    h.setScrollY(240);
    h.dispatchDocument('scroll');
    h.advance(INTERACTION_PAGE_USER_SCROLL_DEBOUNCE_MS);
    assert.equal(h.emitted.length, 1);

    // Reaching bottom transitions atBottom false -> true even with delta < 80px
    h.setScrollY(1150);
    h.dispatchDocument('scroll');
    h.advance(INTERACTION_PAGE_USER_SCROLL_DEBOUNCE_MS);
    assert.equal(h.emitted.length, 2);
    assert.equal(h.emitted[1]?.detail?.atBottom, false);

    h.advance(INTERACTION_PAGE_USER_SCROLL_MIN_INTERVAL_MS);
    h.setScrollY(1200); // maxScrollY = 2000 - 800 = 1200, delta = 50 < 80, atBottom false -> true
    h.dispatchDocument('scroll');
    h.advance(INTERACTION_PAGE_USER_SCROLL_DEBOUNCE_MS);
    assert.equal(h.emitted.length, 3);
    assert.equal(h.emitted[2]?.detail?.atBottom, true);

    // Rubber-band at bottom (atBottom stays true, delta 0) is suppressed
    h.advance(INTERACTION_PAGE_USER_SCROLL_MIN_INTERVAL_MS);
    h.dispatchDocument('scroll');
    h.advance(INTERACTION_PAGE_USER_SCROLL_DEBOUNCE_MS);
    assert.equal(h.emitted.length, 3);

    // Jump to y = 50 (emits because delta = 1150 >= 80), then scroll to top y = 0 (delta = 50 < 80, reaches top)
    h.advance(INTERACTION_PAGE_USER_SCROLL_MIN_INTERVAL_MS);
    h.setScrollY(50);
    h.dispatchDocument('scroll');
    h.advance(INTERACTION_PAGE_USER_SCROLL_DEBOUNCE_MS);
    assert.equal(h.emitted.length, 4);

    h.advance(INTERACTION_PAGE_USER_SCROLL_MIN_INTERVAL_MS);
    h.setScrollY(0);
    h.dispatchDocument('scroll');
    h.advance(INTERACTION_PAGE_USER_SCROLL_DEBOUNCE_MS);
    assert.equal(h.emitted.length, 5);
    assert.equal(h.emitted[4]?.detail?.scrollY, 0);

    // Rubber-band already at y = 0 is suppressed
    h.advance(INTERACTION_PAGE_USER_SCROLL_MIN_INTERVAL_MS);
    h.dispatchDocument('scroll');
    h.advance(INTERACTION_PAGE_USER_SCROLL_DEBOUNCE_MS);
    assert.equal(h.emitted.length, 5);
  } finally {
    h.cleanup();
  }
});

test('assisted scroll keeps 250ms debounce and never drops delta===0 synthetic scrolls or rapid assisted follow-ups', () => {
  const h = createShardHarness(0, 2000);
  try {
    // First emit a user scroll to arm user cooldown
    h.setScrollY(300);
    h.dispatchDocument('scroll');
    h.advance(INTERACTION_PAGE_USER_SCROLL_DEBOUNCE_MS);
    assert.equal(h.emitted.length, 1);

    // Immediately trigger assisted synthetic scroll at identical scrollY (delta === 0) within user cooldown
    h.advance(50);
    h.setAssistedAction('act_scroll_to_1', 1500);
    h.dispatchDocument('scroll');
    h.advance(INTERACTION_PAGE_SCROLL_DEBOUNCE_MS);
    assert.equal(h.emitted.length, 2);
    assert.equal(h.emitted[1]?.origin, 'assisted');
    assert.equal(h.emitted[1]?.actionHash, 'act_scroll_to_1');
    assert.equal(h.emitted[1]?.detail?.scrollY, 300);

    // Second assisted scroll 100ms later also fires at 250ms with zero cooldown suppression
    h.advance(100);
    h.setAssistedAction('act_scroll_to_2', 1500);
    h.dispatchDocument('scroll');
    h.advance(INTERACTION_PAGE_SCROLL_DEBOUNCE_MS);
    assert.equal(h.emitted.length, 3);
    assert.equal(h.emitted[2]?.origin, 'assisted');
    assert.equal(h.emitted[2]?.actionHash, 'act_scroll_to_2');
  } finally {
    h.cleanup();
  }
});

test('user focus throttles at 2000ms, dedupes within 10000ms per {url, scrollYBand}, and bypasses dedupe on hidden->visible', () => {
  const h = createShardHarness(0, 3000);
  try {
    // Initial user focus emits
    h.dispatchWindow('focus');
    assert.equal(h.emitted.length, 1);
    assert.equal(h.emitted[0]?.eventType, 'focus');
    assert.equal(h.emitted[0]?.origin, 'user');

    // Focus within 2000ms throttle is suppressed even if band changes
    h.advance(INTERACTION_PAGE_USER_FOCUS_THROTTLE_MS - 100);
    h.setScrollY(INTERACTION_PAGE_USER_FOCUS_BAND_PX * 2);
    h.dispatchWindow('focus');
    assert.equal(h.emitted.length, 1);

    // Reset to same band (0) and advance past 2000ms throttle but within 10000ms dedupe -> suppressed
    h.setScrollY(150);
    h.advance(500);
    h.dispatchWindow('focus');
    assert.equal(h.emitted.length, 1);

    // Switching to another scrollYBand (>= 400px) after >= 2000ms emits
    h.setScrollY(INTERACTION_PAGE_USER_FOCUS_BAND_PX + 20);
    h.dispatchWindow('focus');
    assert.equal(h.emitted.length, 2);

    // Same URL & same band within 10000ms is deduped
    h.advance(INTERACTION_PAGE_USER_FOCUS_THROTTLE_MS + 500);
    h.dispatchWindow('focus');
    assert.equal(h.emitted.length, 2);

    // Visibility transition hidden -> visible bypasses 10000ms dedupe on same URL & band
    h.setVisibility('hidden');
    h.advance(100);
    h.setVisibility('visible');
    assert.equal(h.emitted.length, 3);

    // Immediate window focus 10ms after visibilitychange is suppressed by 2000ms throttle
    h.advance(10);
    h.dispatchWindow('focus');
    assert.equal(h.emitted.length, 3);

    // URL change after >= 2000ms bypasses dedupe
    h.advance(INTERACTION_PAGE_USER_FOCUS_THROTTLE_MS);
    h.setUrl('https://listings.example/madrid/flat-42');
    h.dispatchWindow('focus');
    assert.equal(h.emitted.length, 4);

    // Same URL & band after >= 10000ms emits again
    h.advance(INTERACTION_PAGE_USER_FOCUS_DEDUPE_MS);
    h.dispatchWindow('focus');
    assert.equal(h.emitted.length, 5);
  } finally {
    h.cleanup();
  }
});

test('assisted focus preserves 200ms throttle and ignores user 2000ms throttle and 10000ms dedupe', () => {
  const h = createShardHarness(0, 2000);
  try {
    // Emit a user focus first
    h.dispatchWindow('focus');
    assert.equal(h.emitted.length, 1);
    assert.equal(h.emitted[0]?.origin, 'user');

    // 50ms later, assisted focus fires immediately despite user 2000ms throttle & 10000ms dedupe
    h.advance(50);
    h.setAssistedAction('act_focus_1', 1500);
    h.dispatchWindow('focus');
    assert.equal(h.emitted.length, 2);
    assert.equal(h.emitted[1]?.origin, 'assisted');
    assert.equal(h.emitted[1]?.actionHash, 'act_focus_1');

    // Within 200ms assisted throttle, duplicate assisted focus is throttled
    h.advance(INTERACTION_PAGE_FOCUS_THROTTLE_MS - 50);
    h.dispatchWindow('focus');
    assert.equal(h.emitted.length, 2);

    // At 200ms assisted throttle boundary, next assisted focus emits
    h.advance(50);
    h.setAssistedAction('act_focus_2', 1500);
    h.dispatchWindow('focus');
    assert.equal(h.emitted.length, 3);
    assert.equal(h.emitted[2]?.origin, 'assisted');
    assert.equal(h.emitted[2]?.actionHash, 'act_focus_2');
  } finally {
    h.cleanup();
  }
});
