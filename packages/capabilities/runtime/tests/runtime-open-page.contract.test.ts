import test from 'node:test';
import assert from 'node:assert/strict';
import { EngineRuntime } from '../src/engine/index.mts';
import { SignalType } from '../src/types.mts';

interface MockTab {
  id: number;
  windowId: number;
  active: boolean;
  url: string;
}

function createNoopChromeEvent() {
  return {
    addListener: () => {},
    removeListener: () => {},
  };
}

function emitSignal(bus: EventTarget, property: string, payload: unknown): void {
  bus.dispatchEvent(
    new CustomEvent(property, {
      detail: {
        property,
        source: 'test-harness',
        value: payload,
        timestamp: Date.now(),
      },
      bubbles: true,
    }),
  );
}

function listenSignal<T = unknown>(bus: EventTarget, type: string): T[] {
  const received: T[] = [];
  bus.addEventListener(type, (event) => {
    const detail = (event as CustomEvent<{ value?: unknown }>).detail;
    const value = detail?.value as { data?: T } | T | undefined;
    if (value && typeof value === 'object' && 'data' in value && value.data !== undefined) {
      received.push(value.data);
    } else if (value !== undefined) {
      received.push(value as T);
    }
  });
  return received;
}

async function waitForCondition(predicate: () => boolean, timeoutMs = 1500): Promise<void> {
  const start = Date.now();
  while (!predicate() && Date.now() - start < timeoutMs) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  assert.equal(predicate(), true, `Condition not met within ${timeoutMs}ms`);
}

function installMockChrome(options: {
  tabsCreate: (createProperties: chrome.tabs.CreateProperties) => Promise<MockTab>;
  tabsState: MockTab[];
  updateCalls: Array<{ tabId: number; props: chrome.tabs.UpdateProperties }>;
  focusCalls: Array<{ windowId: number; focused?: boolean }>;
}): () => void {
  const prevChrome = (globalThis as { chrome?: unknown }).chrome;
  const extensionOrigin = 'chrome-extension://test-runtime-id/';
  (globalThis as { chrome?: unknown }).chrome = {
    action: {
      onClicked: createNoopChromeEvent(),
    },
    runtime: {
      id: 'test-runtime-id',
      getURL: (path: string) => `${extensionOrigin}${path.replace(/^\/+/, '')}`,
      onInstalled: createNoopChromeEvent(),
      onStartup: createNoopChromeEvent(),
      onUpdateAvailable: createNoopChromeEvent(),
      onMessageExternal: createNoopChromeEvent(),
    },
    tabs: {
      query: async (queryInfo: chrome.tabs.QueryInfo) => {
        const pattern = typeof queryInfo.url === 'string' ? queryInfo.url : '';
        const prefix = pattern.endsWith('*') ? pattern.slice(0, -1) : pattern;
        return options.tabsState.filter((tab) => tab.url.startsWith(prefix));
      },
      create: async (createProperties: chrome.tabs.CreateProperties) => {
        const created = await options.tabsCreate(createProperties);
        options.tabsState.push(created);
        return created;
      },
      update: async (tabId: number, props: chrome.tabs.UpdateProperties) => {
        options.updateCalls.push({ tabId, props });
        const target = options.tabsState.find((tab) => tab.id === tabId);
        if (target && props.url) {
          target.url = props.url;
        }
        if (target && props.active !== undefined) {
          target.active = props.active;
        }
        return target;
      },
    },
    windows: {
      update: async (windowId: number, updateInfo: { focused?: boolean }) => {
        options.focusCalls.push({ windowId, focused: updateInfo.focused });
        return { id: windowId, focused: Boolean(updateInfo.focused) };
      },
    },
  };

  return () => {
    if (prevChrome === undefined) {
      delete (globalThis as { chrome?: unknown }).chrome;
    } else {
      (globalThis as { chrome?: unknown }).chrome = prevChrome;
    }
  };
}

test('EngineRuntime serializes concurrent runtime.open-page calls for same baseUrl so tabs.create runs once', async () => {
  const tabsState: MockTab[] = [];
  const updateCalls: Array<{ tabId: number; props: chrome.tabs.UpdateProperties }> = [];
  const focusCalls: Array<{ windowId: number; focused?: boolean }> = [];
  let createCalls = 0;

  const restoreChrome = installMockChrome({
    tabsState,
    updateCalls,
    focusCalls,
    tabsCreate: async (createProperties) => {
      createCalls += 1;
      await new Promise((resolve) => setTimeout(resolve, 40));
      return {
        id: 101,
        windowId: 55,
        active: true,
        url: createProperties.url ?? '',
      };
    },
  });

  const bus = new EventTarget();
  const runtime = new EngineRuntime();
  const opened = listenSignal<{ path: string; tabId?: number }>(bus, SignalType.PAGE_OPENED);
  const errors = listenSignal<{ operation: string; message: string }>(bus, SignalType.ERROR);

  try {
    runtime.innervate(bus);
    emitSignal(bus, SignalType.OPEN_PAGE, { path: 'app/workspace/index.html#tab=history' });
    await new Promise((resolve) => setTimeout(resolve, 1));
    emitSignal(bus, SignalType.OPEN_PAGE, { path: 'app/workspace/index.html#tab=history' });

    await waitForCondition(() => opened.length === 2);

    assert.equal(createCalls, 1);
    assert.equal(tabsState.length, 1);
    assert.equal(errors.length, 0);
    assert.deepEqual(updateCalls, [{ tabId: 101, props: { active: true } }]);
    assert.deepEqual(focusCalls, [{ windowId: 55, focused: true }]);
    assert.deepEqual(opened, [
      { path: 'app/workspace/index.html#tab=history', tabId: 101 },
      { path: 'app/workspace/index.html#tab=history', tabId: 101 },
    ]);
  } finally {
    runtime.denervate();
    restoreChrome();
  }
});

test('EngineRuntime updates URL on second concurrent runtime.open-page call with different hash without duplicating tab', async () => {
  const tabsState: MockTab[] = [];
  const updateCalls: Array<{ tabId: number; props: chrome.tabs.UpdateProperties }> = [];
  const focusCalls: Array<{ windowId: number; focused?: boolean }> = [];
  let createCalls = 0;

  const restoreChrome = installMockChrome({
    tabsState,
    updateCalls,
    focusCalls,
    tabsCreate: async (createProperties) => {
      createCalls += 1;
      await new Promise((resolve) => setTimeout(resolve, 40));
      return {
        id: 202,
        windowId: 88,
        active: true,
        url: createProperties.url ?? '',
      };
    },
  });

  const bus = new EventTarget();
  const runtime = new EngineRuntime();
  const opened = listenSignal<{ path: string; tabId?: number }>(bus, SignalType.PAGE_OPENED);

  try {
    runtime.innervate(bus);
    emitSignal(bus, SignalType.OPEN_PAGE, { path: 'app/workspace/index.html#tab=history' });
    await new Promise((resolve) => setTimeout(resolve, 1));
    emitSignal(bus, SignalType.OPEN_PAGE, { path: 'app/workspace/index.html#tab=profile' });

    await waitForCondition(() => opened.length === 2);

    assert.equal(createCalls, 1);
    assert.equal(tabsState.length, 1);
    assert.deepEqual(updateCalls, [
      {
        tabId: 202,
        props: {
          active: true,
          url: 'chrome-extension://test-runtime-id/app/workspace/index.html#tab=profile',
        },
      },
    ]);
    assert.deepEqual(focusCalls, [{ windowId: 88, focused: true }]);
  } finally {
    runtime.denervate();
    restoreChrome();
  }
});

test('EngineRuntime allows concurrent retry to succeed when prior runtime.open-page fails', async () => {
  const tabsState: MockTab[] = [];
  const updateCalls: Array<{ tabId: number; props: chrome.tabs.UpdateProperties }> = [];
  const focusCalls: Array<{ windowId: number; focused?: boolean }> = [];
  let createCalls = 0;

  const restoreChrome = installMockChrome({
    tabsState,
    updateCalls,
    focusCalls,
    tabsCreate: async (createProperties) => {
      createCalls += 1;
      await new Promise((resolve) => setTimeout(resolve, 25));
      if (createCalls === 1) {
        throw new Error('Temporary tabs.create failure');
      }
      return {
        id: 303,
        windowId: 99,
        active: true,
        url: createProperties.url ?? '',
      };
    },
  });

  const bus = new EventTarget();
  const runtime = new EngineRuntime();
  const opened = listenSignal<{ path: string; tabId?: number }>(bus, SignalType.PAGE_OPENED);
  const errors = listenSignal<{ operation: string; message: string }>(bus, SignalType.ERROR);

  try {
    runtime.innervate(bus);
    emitSignal(bus, SignalType.OPEN_PAGE, { path: 'app/workspace/index.html#tab=history' });
    await new Promise((resolve) => setTimeout(resolve, 1));
    emitSignal(bus, SignalType.OPEN_PAGE, { path: 'app/workspace/index.html#tab=history' });

    await waitForCondition(() => errors.length === 1 && opened.length === 1);

    assert.equal(createCalls, 2);
    assert.equal(errors[0]?.operation, 'open-page');
    assert.equal(errors[0]?.message, 'Temporary tabs.create failure');
    assert.deepEqual(opened[0], { path: 'app/workspace/index.html#tab=history', tabId: 303 });
  } finally {
    runtime.denervate();
    restoreChrome();
  }
});
