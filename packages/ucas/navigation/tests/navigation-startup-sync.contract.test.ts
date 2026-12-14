import assert from 'node:assert/strict';
import test from 'node:test';
import { SignalType as CommunicationSignalType } from '@nhiko/capability-communication/engine/offscreen';
import { SignalType as StorageSignalType } from '@nhiko/capability-storage/constants';
import { SignalType as TabsSignalType } from '@nhiko/capability-tabs/types';
import { SignalType as WindowsSignalType } from '@nhiko/capability-windows/constants';
import { EngineWindows } from '../../../capabilities/windows/src/engine/index.mjs';
import {
  NAVIGATION_SESSION_STORAGE_KEY,
  NAVIGATION_STORAGE_EVENTS,
  SignalType as NavigationSignalType,
} from '../src/constants.mjs';
import { EngineNavigationUca } from '../src/engine/index.mjs';
import { OffscreenNavigationUca } from '../src/engine/offscreen.mjs';

function emitSignal(
  uca: { target?: EventTarget },
  property: string,
  value: unknown,
  source = 'test',
): void {
  uca.target?.dispatchEvent(
    new CustomEvent(property, {
      detail: { source, property, value, timestamp: Date.now() },
      bubbles: true,
    }),
  );
}

function listenSignal<T = unknown>(
  uca: { target?: EventTarget },
  property: string,
  handler: (value: T) => void,
): void {
  uca.target?.addEventListener(property, (event) => {
    const detail = (event as CustomEvent<{ value?: T }>).detail;
    if (detail && 'value' in detail) {
      handler(detail.value as T);
    }
  });
}

function createNoopChromeEvent() {
  return {
    addListener: () => {},
    removeListener: () => {},
  };
}

function createChromeTabsStub() {
  return {
    query: async () => [],
    onCreated: createNoopChromeEvent(),
    onUpdated: createNoopChromeEvent(),
    onMoved: createNoopChromeEvent(),
    onActivated: createNoopChromeEvent(),
    onHighlighted: createNoopChromeEvent(),
    onDetached: createNoopChromeEvent(),
    onAttached: createNoopChromeEvent(),
    onRemoved: createNoopChromeEvent(),
    onReplaced: createNoopChromeEvent(),
  };
}

function createChromeWindowsStub(mockWindows: unknown[]) {
  return {
    getAll: async () => mockWindows,
    onCreated: createNoopChromeEvent(),
    onRemoved: createNoopChromeEvent(),
    onFocusChanged: createNoopChromeEvent(),
  };
}

function flushMicrotasks(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 10));
}

test('EngineWindows dispatches GET_ALL polymorphically via WindowsCapability base disposition', async () => {
  const prevChrome = (globalThis as { chrome?: unknown }).chrome;
  (globalThis as { chrome?: unknown }).chrome = {
    windows: createChromeWindowsStub([
      {
        id: 10,
        focused: true,
        incognito: false,
        alwaysOnTop: false,
        type: 'normal',
        tabs: [
          {
            id: 21,
            windowId: 10,
            index: 0,
            active: true,
            url: 'https://listings.example/flat/1',
            title: 'Listing 1',
          },
        ],
      },
    ]),
  };

  const bus = new EventTarget();
  const winCap = new EngineWindows();

  const receivedAll: unknown[] = [];
  listenSignal({ target: bus }, WindowsSignalType.ALL, (val) => receivedAll.push(val));

  winCap.innervate(bus);

  emitSignal({ target: bus }, WindowsSignalType.GET_ALL, { populate: true, windowTypes: ['normal'] });
  await flushMicrotasks();

  assert.equal(receivedAll.length, 1);
  const windows = receivedAll[0] as Array<{ id: number; tabs: Array<{ id: number; url: string }> }>;
  assert.equal(windows.length, 1);
  assert.equal(windows[0].id, 10);
  assert.equal(windows[0].tabs[0].url, 'https://listings.example/flat/1');

  winCap.denervate();
  (globalThis as { chrome?: unknown }).chrome = prevChrome;
});

test('EngineNavigationUca publishes navigable openTabs[] on startup and on navigation.sync-browser-state update trigger', async () => {
  const prevChrome = (globalThis as { chrome?: unknown }).chrome;
  (globalThis as { chrome?: unknown }).chrome = {
    windows: createChromeWindowsStub([
      {
        id: 1,
        focused: true,
        incognito: false,
        alwaysOnTop: false,
        type: 'normal',
        tabs: [
          {
            id: 99,
            windowId: 1,
            index: 0,
            active: true,
            url: 'chrome-extension://abcdef/app/pages/index.html',
            title: 'Nhiko Setup',
          },
          {
            id: 101,
            windowId: 1,
            index: 1,
            active: false,
            url: 'https://listings.example/flat/1',
            title: 'Flat 1',
          },
          {
            id: 102,
            windowId: 1,
            index: 2,
            active: false,
            url: 'https://search.example/?q=madrid',
            title: 'Search Results',
          },
        ],
      },
    ]),
  };

  const bus = new EventTarget();
  const nav = new EngineNavigationUca();
  const publishedEvents: Array<{
    kind: string;
    trigger?: string;
    windowId?: number | null;
    tabId?: number | null;
    url?: string | null;
    openTabs?: Array<{ tabId: number; windowId: number; url: string; active: boolean }>;
  }> = [];

  listenSignal<{ event?: string; value?: unknown }>({ target: bus }, CommunicationSignalType.SET, (val) => {
    if (val?.event === NAVIGATION_STORAGE_EVENTS.EVENT && val.value) {
      publishedEvents.push(val.value as (typeof publishedEvents)[number]);
    }
  });

  nav.innervate(bus);
  await flushMicrotasks();

  assert.equal(publishedEvents.length, 1);
  assert.equal(publishedEvents[0].kind, 'session-sync');
  assert.equal(publishedEvents[0].trigger, 'startup');
  assert.equal(publishedEvents[0].tabId, 101);
  assert.equal(publishedEvents[0].url, 'https://listings.example/flat/1');
  assert.equal(publishedEvents[0].openTabs?.length, 2);
  assert.deepEqual(
    publishedEvents[0].openTabs?.map((t) => t.tabId),
    [101, 102],
  );

  emitSignal(nav, NavigationSignalType.SYNC_BROWSER_STATE, { trigger: 'update' }, 'Nhiko');
  await flushMicrotasks();

  assert.equal(publishedEvents.length, 2);
  assert.equal(publishedEvents[1].kind, 'session-sync');
  assert.equal(publishedEvents[1].trigger, 'update');
  assert.equal(publishedEvents[1].openTabs?.length, 2);

  nav.denervate();
  (globalThis as { chrome?: unknown }).chrome = prevChrome;
});

test('OffscreenNavigationUca reconciles live openTabs across session-sync, storage.got, and tab-removed', () => {
  const bus = new EventTarget();
  const offscreenNav = new OffscreenNavigationUca();
  const sessionUpdates: Array<{
    session: {
      currentWindowId: number | null;
      currentTabId: number | null;
      currentUrl: string | null;
      openTabs: Array<{ tabId: number; windowId: number; url: string; active: boolean }>;
      history: Array<{ url: string }>;
    };
  }> = [];

  listenSignal<(typeof sessionUpdates)[number]>(
    { target: bus },
    NavigationSignalType.SESSION_UPDATED,
    (val) => sessionUpdates.push(val),
  );

  offscreenNav.innervate(bus);

  emitSignal(
    offscreenNav,
    CommunicationSignalType.CHANGED,
    {
      event: NAVIGATION_STORAGE_EVENTS.EVENT,
      key: `signal::${NAVIGATION_STORAGE_EVENTS.EVENT}`,
      value: {
        kind: 'session-sync',
        trigger: 'update',
        windowId: 1,
        tabId: 101,
        url: 'https://listings.example/flat/1',
        title: 'Flat 1',
        openTabs: [
          { tabId: 101, windowId: 1, url: 'https://listings.example/flat/1', title: 'Flat 1', active: false },
          { tabId: 102, windowId: 1, url: 'https://search.example/?q=madrid', title: 'Search', active: false },
        ],
        source: 'manual',
        timestamp: Date.now(),
      },
    },
    'offscreen-navigation:communication',
  );

  const afterSync = sessionUpdates[sessionUpdates.length - 1]?.session;
  assert.equal(afterSync.currentTabId, 101);
  assert.equal(afterSync.openTabs.length, 2);

  // Storage hydration arrives after live session-sync: live openTabs[] must be kept while history[] merges
  emitSignal(
    offscreenNav,
    StorageSignalType.GOT,
    {
      entries: {
        [NAVIGATION_SESSION_STORAGE_KEY]: {
          currentWindowId: 99,
          currentTabId: 999,
          currentUrl: 'https://stale.example/',
          currentTitle: 'Stale',
          openTabs: [],
          history: [{ url: 'https://previous.example/saved', visitedAt: Date.now() - 5000 }],
          updatedAt: Date.now() - 5000,
        },
      },
    },
    'offscreen-navigation:offscreenstorage',
  );

  const afterHydrate = sessionUpdates[sessionUpdates.length - 1]?.session;
  assert.equal(afterHydrate.currentTabId, 101);
  assert.equal(afterHydrate.openTabs.length, 2);
  assert.equal(afterHydrate.history.length, 2);
  assert.equal(afterHydrate.history[0].url, 'https://previous.example/saved');
  assert.equal(afterHydrate.history[1].url, 'https://listings.example/flat/1');

  // Closing background tab 102 removes it from openTabs[] without clearing currentTabId 101
  emitSignal(
    offscreenNav,
    CommunicationSignalType.CHANGED,
    {
      event: NAVIGATION_STORAGE_EVENTS.EVENT,
      key: `signal::${NAVIGATION_STORAGE_EVENTS.EVENT}`,
      value: {
        kind: 'tab-removed',
        tabId: 102,
        windowId: 1,
        source: 'manual',
        timestamp: Date.now(),
      },
    },
    'offscreen-navigation:communication',
  );

  const afterRemove = sessionUpdates[sessionUpdates.length - 1]?.session;
  assert.equal(afterRemove.currentTabId, 101);
  assert.equal(afterRemove.openTabs.length, 1);
  assert.equal(afterRemove.openTabs[0].tabId, 101);

  offscreenNav.denervate();
});

test('EngineNavigationUca emits page-changed on SPA changeInfo.url with tab.status complete while ignoring loading', async () => {
  const prevChrome = (globalThis as { chrome?: unknown }).chrome;
  (globalThis as { chrome?: unknown }).chrome = {
    tabs: createChromeTabsStub(),
    windows: createChromeWindowsStub([
      {
        id: 1,
        focused: true,
        incognito: false,
        alwaysOnTop: false,
        type: 'normal',
        tabs: [
          {
            id: 101,
            windowId: 1,
            index: 0,
            active: true,
            url: 'https://portal.example/search',
            title: 'Search',
          },
        ],
      },
    ]),
  };

  const bus = new EventTarget();
  const nav = new EngineNavigationUca();
  const pageChangedEvents: Array<{ kind: string; url?: string; tabId?: number }> = [];

  listenSignal<{ event?: string; value?: { kind?: string; url?: string; tabId?: number } }>(
    { target: bus },
    CommunicationSignalType.SET,
    (val) => {
      if (val?.event === NAVIGATION_STORAGE_EVENTS.EVENT && val.value?.kind === 'page-changed') {
        pageChangedEvents.push(val.value as { kind: string; url?: string; tabId?: number });
      }
    },
  );

  nav.innervate(bus);
  await flushMicrotasks();
  assert.equal(pageChangedEvents.length, 0);

  // Full-page loading transition must NOT emit page-changed
  emitSignal(
    nav,
    TabsSignalType.ON_UPDATED,
    {
      tabId: 101,
      changeInfo: { status: 'loading', url: 'https://portal.example/loading-step' },
      tab: {
        id: 101,
        windowId: 1,
        active: true,
        status: 'loading',
        url: 'https://portal.example/loading-step',
        title: 'Loading',
      },
    },
    'engine-navigation:engine-tabs',
  );
  assert.equal(pageChangedEvents.length, 0);

  // SPA pushState/replaceState fires changeInfo.url while tab.status === 'complete' and changeInfo.status === undefined
  emitSignal(
    nav,
    TabsSignalType.ON_UPDATED,
    {
      tabId: 101,
      changeInfo: { url: 'https://portal.example/listing/42' },
      tab: {
        id: 101,
        windowId: 1,
        active: true,
        status: 'complete',
        url: 'https://portal.example/listing/42',
        title: 'Listing 42',
      },
    },
    'engine-navigation:engine-tabs',
  );
  assert.equal(pageChangedEvents.length, 1);
  assert.equal(pageChangedEvents[0].url, 'https://portal.example/listing/42');

  // Re-emitting same URL does not duplicate page-changed
  emitSignal(
    nav,
    TabsSignalType.ON_UPDATED,
    {
      tabId: 101,
      changeInfo: { url: 'https://portal.example/listing/42' },
      tab: {
        id: 101,
        windowId: 1,
        active: true,
        status: 'complete',
        url: 'https://portal.example/listing/42',
        title: 'Listing 42',
      },
    },
    'engine-navigation:engine-tabs',
  );
  assert.equal(pageChangedEvents.length, 1);

  nav.denervate();
  (globalThis as { chrome?: unknown }).chrome = prevChrome;
});

test('OffscreenNavigationUca records visible http(s) session-sync and focus-changed URLs in history[] without emitting page-changed', () => {
  const bus = new EventTarget();
  const offscreenNav = new OffscreenNavigationUca();
  const sessionUpdates: Array<{ session: { history: Array<{ url: string; tabId?: number }> } }> = [];
  const pageChanges: unknown[] = [];

  listenSignal<(typeof sessionUpdates)[number]>(
    { target: bus },
    NavigationSignalType.SESSION_UPDATED,
    (val) => sessionUpdates.push(val),
  );
  listenSignal({ target: bus }, NavigationSignalType.PAGE_CHANGED, (val) => pageChanges.push(val));

  offscreenNav.innervate(bus);

  emitSignal(
    offscreenNav,
    CommunicationSignalType.CHANGED,
    {
      event: NAVIGATION_STORAGE_EVENTS.EVENT,
      key: `signal::${NAVIGATION_STORAGE_EVENTS.EVENT}`,
      value: {
        kind: 'session-sync',
        trigger: 'startup',
        windowId: 1,
        tabId: 10,
        url: 'https://portal.example/start',
        title: 'Start',
        isCurrentTabVisible: true,
        openTabs: [
          { tabId: 10, windowId: 1, url: 'https://portal.example/start', title: 'Start', active: true },
        ],
        source: 'manual',
        timestamp: Date.now(),
      },
    },
    'offscreen-navigation:communication',
  );

  emitSignal(
    offscreenNav,
    CommunicationSignalType.CHANGED,
    {
      event: NAVIGATION_STORAGE_EVENTS.EVENT,
      key: `signal::${NAVIGATION_STORAGE_EVENTS.EVENT}`,
      value: {
        kind: 'focus-changed',
        windowId: 1,
        tabId: 11,
        url: 'https://portal.example/focused',
        title: 'Focused',
        isCurrentTabVisible: true,
        source: 'manual',
        timestamp: Date.now(),
      },
    },
    'offscreen-navigation:communication',
  );

  // Invisible or non-http(s) focus-changed must not pollute history[]
  emitSignal(
    offscreenNav,
    CommunicationSignalType.CHANGED,
    {
      event: NAVIGATION_STORAGE_EVENTS.EVENT,
      key: `signal::${NAVIGATION_STORAGE_EVENTS.EVENT}`,
      value: {
        kind: 'focus-changed',
        windowId: 1,
        tabId: 12,
        url: 'https://portal.example/hidden',
        isCurrentTabVisible: false,
        source: 'manual',
        timestamp: Date.now(),
      },
    },
    'offscreen-navigation:communication',
  );

  assert.equal(pageChanges.length, 0);
  const latest = sessionUpdates[sessionUpdates.length - 1]?.session;
  assert.deepEqual(
    latest.history.map((entry) => entry.url),
    ['https://portal.example/start', 'https://portal.example/focused'],
  );

  offscreenNav.denervate();
});

test('OffscreenNavigationUca falls back go_back empty-history error to previous history URL via navigate and fails cleanly when absent', () => {
  const bus = new EventTarget();
  const offscreenNav = new OffscreenNavigationUca();
  const engineCalls: Array<{ callId: string; requestId?: string; name: string; args: Record<string, unknown> }> = [];
  const completed: Array<{ requestId?: string; tool: string; summary: string; data?: Record<string, unknown> }> = [];
  const failed: Array<{ requestId?: string; tool?: string; message: string }> = [];

  listenSignal<{ event?: string; value?: unknown }>(
    { target: bus },
    CommunicationSignalType.SET,
    (val) => {
      if (val?.event === NAVIGATION_STORAGE_EVENTS.CALL && val.value) {
        engineCalls.push(val.value as (typeof engineCalls)[number]);
      }
    },
  );
  listenSignal<(typeof completed)[number]>(
    { target: bus },
    NavigationSignalType.COMPLETED,
    (val) => completed.push(val),
  );
  listenSignal<(typeof failed)[number]>(
    { target: bus },
    NavigationSignalType.FAILED,
    (val) => failed.push(val),
  );

  offscreenNav.innervate(bus);

  // Seed history across two tabs: tab 10 -> prior-other-tab, tab 20 -> prior-same-tab, then current on tab 20
  emitSignal(
    offscreenNav,
    CommunicationSignalType.CHANGED,
    {
      event: NAVIGATION_STORAGE_EVENTS.EVENT,
      key: `signal::${NAVIGATION_STORAGE_EVENTS.EVENT}`,
      value: {
        kind: 'page-changed',
        windowId: 1,
        tabId: 20,
        url: 'https://portal.example/list',
        title: 'List',
        source: 'manual',
        timestamp: Date.now(),
      },
    },
    'offscreen-navigation:communication',
  );
  emitSignal(
    offscreenNav,
    CommunicationSignalType.CHANGED,
    {
      event: NAVIGATION_STORAGE_EVENTS.EVENT,
      key: `signal::${NAVIGATION_STORAGE_EVENTS.EVENT}`,
      value: {
        kind: 'page-changed',
        windowId: 1,
        tabId: 10,
        url: 'https://portal.example/other-tab',
        title: 'Other Tab',
        source: 'manual',
        timestamp: Date.now(),
      },
    },
    'offscreen-navigation:communication',
  );
  emitSignal(
    offscreenNav,
    CommunicationSignalType.CHANGED,
    {
      event: NAVIGATION_STORAGE_EVENTS.EVENT,
      key: `signal::${NAVIGATION_STORAGE_EVENTS.EVENT}`,
      value: {
        kind: 'page-changed',
        windowId: 1,
        tabId: 20,
        url: 'https://portal.example/detail/1',
        title: 'Detail 1',
        source: 'manual',
        timestamp: Date.now(),
      },
    },
    'offscreen-navigation:communication',
  );

  // Execute go_back on tab 20 (with a queued reload to verify queue advancement after fallback)
  emitSignal(offscreenNav, NavigationSignalType.EXECUTE, {
    requestId: 'req_back_1',
    tool: 'go_back',
    args: { tabId: 20 },
  });
  emitSignal(offscreenNav, NavigationSignalType.EXECUTE, {
    requestId: 'req_reload_2',
    tool: 'reload',
    args: { tabId: 20 },
  });

  assert.equal(engineCalls.length, 1);
  assert.equal(engineCalls[0].name, 'go_back');

  // Engine returns Chrome empty-history error -> must NOT emit failed, must dispatch navigate to same-tab prior URL
  emitSignal(
    offscreenNav,
    CommunicationSignalType.CHANGED,
    {
      event: NAVIGATION_STORAGE_EVENTS.RESULT,
      key: `signal::${NAVIGATION_STORAGE_EVENTS.RESULT}`,
      value: {
        callId: engineCalls[0].callId,
        requestId: 'req_back_1',
        name: 'go_back',
        ok: false,
        tabId: 20,
        windowId: 1,
        error: 'Cannot find a next page in history.',
        timestamp: Date.now(),
      },
    },
    'offscreen-navigation:communication',
  );

  assert.equal(failed.length, 0);
  assert.equal(completed.length, 0);
  assert.equal(engineCalls.length, 2);
  assert.equal(engineCalls[1].name, 'navigate');
  assert.equal(engineCalls[1].args.url, 'https://portal.example/list');
  assert.equal(engineCalls[1].args.tabId, 20);

  // Fallback navigate succeeds -> settles as go_back with restoredFromHistory: true, and dequeues reload
  emitSignal(
    offscreenNav,
    CommunicationSignalType.CHANGED,
    {
      event: NAVIGATION_STORAGE_EVENTS.RESULT,
      key: `signal::${NAVIGATION_STORAGE_EVENTS.RESULT}`,
      value: {
        callId: engineCalls[1].callId,
        requestId: 'req_back_1',
        name: 'navigate',
        ok: true,
        tabId: 20,
        windowId: 1,
        url: 'https://portal.example/list',
        title: 'List',
        timestamp: Date.now(),
      },
    },
    'offscreen-navigation:communication',
  );

  assert.equal(failed.length, 0);
  assert.equal(completed.length, 1);
  assert.equal(completed[0].requestId, 'req_back_1');
  assert.equal(completed[0].tool, 'go_back');
  assert.equal(completed[0].data?.restoredFromHistory, true);
  assert.equal(completed[0].data?.url, 'https://portal.example/list');
  assert.equal(engineCalls.length, 3);
  assert.equal(engineCalls[2].name, 'reload');

  // Complete queued reload
  emitSignal(
    offscreenNav,
    CommunicationSignalType.CHANGED,
    {
      event: NAVIGATION_STORAGE_EVENTS.RESULT,
      key: `signal::${NAVIGATION_STORAGE_EVENTS.RESULT}`,
      value: {
        callId: engineCalls[2].callId,
        requestId: 'req_reload_2',
        name: 'reload',
        ok: true,
        tabId: 20,
        windowId: 1,
        timestamp: Date.now(),
      },
    },
    'offscreen-navigation:communication',
  );

  // Now reset session to only current URL (no prior distinct URL in history[]) and verify clean failure without looping
  emitSignal(offscreenNav, NavigationSignalType.DELETE_SESSION, {});
  emitSignal(
    offscreenNav,
    CommunicationSignalType.CHANGED,
    {
      event: NAVIGATION_STORAGE_EVENTS.EVENT,
      key: `signal::${NAVIGATION_STORAGE_EVENTS.EVENT}`,
      value: {
        kind: 'session-sync',
        trigger: 'manual',
        windowId: 1,
        tabId: 30,
        url: 'https://portal.example/only-page',
        title: 'Only Page',
        isCurrentTabVisible: true,
        openTabs: [
          { tabId: 30, windowId: 1, url: 'https://portal.example/only-page', title: 'Only Page', active: true },
        ],
        source: 'manual',
        timestamp: Date.now(),
      },
    },
    'offscreen-navigation:communication',
  );

  emitSignal(offscreenNav, NavigationSignalType.EXECUTE, {
    requestId: 'req_back_fail',
    tool: 'go_back',
    args: { tabId: 30 },
  });
  const callIdx = engineCalls.length - 1;
  assert.equal(engineCalls[callIdx].name, 'go_back');

  emitSignal(
    offscreenNav,
    CommunicationSignalType.CHANGED,
    {
      event: NAVIGATION_STORAGE_EVENTS.RESULT,
      key: `signal::${NAVIGATION_STORAGE_EVENTS.RESULT}`,
      value: {
        callId: engineCalls[callIdx].callId,
        requestId: 'req_back_fail',
        name: 'go_back',
        ok: false,
        tabId: 30,
        windowId: 1,
        error: 'Cannot find a next page in history.',
        timestamp: Date.now(),
      },
    },
    'offscreen-navigation:communication',
  );

  assert.equal(engineCalls.length, callIdx + 1);
  assert.equal(failed.length, 1);
  assert.equal(failed[0].requestId, 'req_back_fail');
  assert.equal(failed[0].tool, 'go_back');

  offscreenNav.denervate();
});

test('OffscreenNavigationUca deduplicates same-page #hash visits and walks consecutive go_back fallbacks strictly backward without ping-pong', () => {
  const bus = new EventTarget();
  const offscreenNav = new OffscreenNavigationUca();
  const engineCalls: Array<{ callId: string; requestId?: string; name: string; args: Record<string, unknown> }> = [];
  const completed: Array<{
    requestId?: string;
    tool: string;
    session: { currentUrl: string | null; history: Array<{ url: string }> };
    data?: Record<string, unknown>;
  }> = [];
  const sessionUpdates: Array<{ session: { history: Array<{ url: string }> } }> = [];

  listenSignal<{ event?: string; value?: unknown }>(
    { target: bus },
    CommunicationSignalType.SET,
    (val) => {
      if (val?.event === NAVIGATION_STORAGE_EVENTS.CALL && val.value) {
        engineCalls.push(val.value as (typeof engineCalls)[number]);
      }
    },
  );
  listenSignal<(typeof completed)[number]>(
    { target: bus },
    NavigationSignalType.COMPLETED,
    (val) => completed.push(val),
  );
  listenSignal<(typeof sessionUpdates)[number]>(
    { target: bus },
    NavigationSignalType.SESSION_UPDATED,
    (val) => sessionUpdates.push(val),
  );

  offscreenNav.innervate(bus);

  const emitPageVisit = (url: string, title: string) => {
    emitSignal(
      offscreenNav,
      CommunicationSignalType.CHANGED,
      {
        event: NAVIGATION_STORAGE_EVENTS.EVENT,
        key: `signal::${NAVIGATION_STORAGE_EVENTS.EVENT}`,
        value: {
          kind: 'page-changed',
          windowId: 1,
          tabId: 50,
          url,
          title,
          source: 'manual',
          timestamp: Date.now(),
        },
      },
      'offscreen-navigation:communication',
    );
  };

  // Visit home -> listado -> anuncio -> same-page #hash gallery transitions
  emitPageVisit('https://portal.example/', 'Home');
  emitPageVisit('https://portal.example/listado', 'Listado');
  emitPageVisit('https://portal.example/inmueble/123/', 'Anuncio 123');
  emitPageVisit('https://portal.example/inmueble/123/#foto2', 'Anuncio 123 Foto 2');
  emitPageVisit('https://portal.example/inmueble/123/#foto3', 'Anuncio 123 Foto 3');

  // Verify same-page #hash visits deduplicated into a single entry in history[]
  emitSignal(offscreenNav, NavigationSignalType.GET_SESSION, {});
  const preBackSession = sessionUpdates[sessionUpdates.length - 1]?.session;
  assert.deepEqual(
    preBackSession.history.map((e) => e.url),
    [
      'https://portal.example/',
      'https://portal.example/listado',
      'https://portal.example/inmueble/123/#foto3',
    ],
  );

  // First go_back fails with empty history -> skips #foto variants and navigates to /listado
  emitSignal(offscreenNav, NavigationSignalType.EXECUTE, {
    requestId: 'req_back_step_1',
    tool: 'go_back',
    args: { tabId: 50 },
  });
  assert.equal(engineCalls.length, 1);
  assert.equal(engineCalls[0].name, 'go_back');

  emitSignal(
    offscreenNav,
    CommunicationSignalType.CHANGED,
    {
      event: NAVIGATION_STORAGE_EVENTS.RESULT,
      key: `signal::${NAVIGATION_STORAGE_EVENTS.RESULT}`,
      value: {
        callId: engineCalls[0].callId,
        requestId: 'req_back_step_1',
        name: 'go_back',
        ok: false,
        tabId: 50,
        windowId: 1,
        error: 'Cannot find a next page in history.',
        timestamp: Date.now(),
      },
    },
    'offscreen-navigation:communication',
  );

  assert.equal(engineCalls.length, 2);
  assert.equal(engineCalls[1].name, 'navigate');
  assert.equal(engineCalls[1].args.url, 'https://portal.example/listado');

  emitSignal(
    offscreenNav,
    CommunicationSignalType.CHANGED,
    {
      event: NAVIGATION_STORAGE_EVENTS.RESULT,
      key: `signal::${NAVIGATION_STORAGE_EVENTS.RESULT}`,
      value: {
        callId: engineCalls[1].callId,
        requestId: 'req_back_step_1',
        name: 'navigate',
        ok: true,
        tabId: 50,
        windowId: 1,
        url: 'https://portal.example/listado',
        title: 'Listado',
        timestamp: Date.now(),
      },
    },
    'offscreen-navigation:communication',
  );

  assert.equal(completed.length, 1);
  assert.equal(completed[0].tool, 'go_back');
  assert.equal(completed[0].session.currentUrl, 'https://portal.example/listado');
  assert.deepEqual(
    completed[0].session.history.map((e) => e.url),
    ['https://portal.example/', 'https://portal.example/listado'],
  );

  // Second consecutive go_back fails with empty history -> walks strictly backward to Home (not back to anuncio!)
  emitSignal(offscreenNav, NavigationSignalType.EXECUTE, {
    requestId: 'req_back_step_2',
    tool: 'go_back',
    args: { tabId: 50 },
  });
  assert.equal(engineCalls.length, 3);
  assert.equal(engineCalls[2].name, 'go_back');

  emitSignal(
    offscreenNav,
    CommunicationSignalType.CHANGED,
    {
      event: NAVIGATION_STORAGE_EVENTS.RESULT,
      key: `signal::${NAVIGATION_STORAGE_EVENTS.RESULT}`,
      value: {
        callId: engineCalls[2].callId,
        requestId: 'req_back_step_2',
        name: 'go_back',
        ok: false,
        tabId: 50,
        windowId: 1,
        error: 'Cannot find a next page in history.',
        timestamp: Date.now(),
      },
    },
    'offscreen-navigation:communication',
  );

  assert.equal(engineCalls.length, 4);
  assert.equal(engineCalls[3].name, 'navigate');
  assert.equal(engineCalls[3].args.url, 'https://portal.example/');

  emitSignal(
    offscreenNav,
    CommunicationSignalType.CHANGED,
    {
      event: NAVIGATION_STORAGE_EVENTS.RESULT,
      key: `signal::${NAVIGATION_STORAGE_EVENTS.RESULT}`,
      value: {
        callId: engineCalls[3].callId,
        requestId: 'req_back_step_2',
        name: 'navigate',
        ok: true,
        tabId: 50,
        windowId: 1,
        url: 'https://portal.example/',
        title: 'Home',
        timestamp: Date.now(),
      },
    },
    'offscreen-navigation:communication',
  );

  assert.equal(completed.length, 2);
  assert.equal(completed[1].tool, 'go_back');
  assert.equal(completed[1].session.currentUrl, 'https://portal.example/');
  assert.deepEqual(
    completed[1].session.history.map((e) => e.url),
    ['https://portal.example/'],
  );

  offscreenNav.denervate();
});
