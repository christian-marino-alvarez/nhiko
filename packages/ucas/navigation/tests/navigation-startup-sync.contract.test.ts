import assert from 'node:assert/strict';
import test from 'node:test';
import { SignalType as CommunicationSignalType } from '@nhiko/capability-communication/engine/offscreen';
import { SignalType as StorageSignalType } from '@nhiko/capability-storage/constants';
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
  assert.equal(afterHydrate.history.length, 1);
  assert.equal(afterHydrate.history[0].url, 'https://previous.example/saved');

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
