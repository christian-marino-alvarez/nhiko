import test from 'node:test';
import assert from 'node:assert/strict';
import { EngineTabs } from '../src/engine/index.mts';
import { SignalType } from '../src/types.mts';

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
    await new Promise((resolve) => setTimeout(resolve, 15));
  }
  assert.equal(predicate(), true, `Condition not met within ${timeoutMs}ms`);
}

function installMockChrome(options: {
  captureVisibleTab: (...args: unknown[]) => Promise<string>;
  focusCalls: Array<{ windowId: number; updateInfo: { focused?: boolean } }>;
}): () => void {
  const prevChrome = (globalThis as { chrome?: unknown }).chrome;
  (globalThis as { chrome?: unknown }).chrome = {
    tabs: {
      get: async (tabId: number) => ({
        id: tabId,
        windowId: 77,
        active: true,
        url: 'https://example.com/listing',
      }),
      query: async () => [
        {
          id: 12,
          windowId: 77,
          active: true,
          url: 'https://example.com/listing',
        },
      ],
      update: async (tabId: number) => ({
        id: tabId,
        windowId: 77,
        active: true,
        url: 'https://example.com/listing',
      }),
      captureVisibleTab: options.captureVisibleTab,
      onCreated: createNoopChromeEvent(),
      onUpdated: createNoopChromeEvent(),
      onMoved: createNoopChromeEvent(),
      onActivated: createNoopChromeEvent(),
      onHighlighted: createNoopChromeEvent(),
      onDetached: createNoopChromeEvent(),
      onAttached: createNoopChromeEvent(),
      onRemoved: createNoopChromeEvent(),
      onReplaced: createNoopChromeEvent(),
    },
    windows: {
      update: async (windowId: number, updateInfo: { focused?: boolean }) => {
        options.focusCalls.push({ windowId, updateInfo });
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

test('EngineTabs focuses window and retries captureVisibleTab on transient readback failure', async () => {
  const focusCalls: Array<{ windowId: number; updateInfo: { focused?: boolean } }> = [];
  let captureCalls = 0;

  const restoreChrome = installMockChrome({
    focusCalls,
    captureVisibleTab: async () => {
      captureCalls += 1;
      if (captureCalls === 1) {
        throw new Error('Failed to capture tab: image readback failed');
      }
      return 'data:image/jpeg;base64,RETRY_OK';
    },
  });

  const bus = new EventTarget();
  const tabs = new EngineTabs();
  const captured = listenSignal<{ dataUrl: string; windowId?: number; tabId?: number; requestId?: string }>(
    bus,
    SignalType.CAPTURED_VISIBLE,
  );
  const errors = listenSignal<{ operation: string; message: string }>(bus, SignalType.ERROR);

  try {
    tabs.innervate(bus);
    emitSignal(bus, SignalType.CAPTURE_VISIBLE, {
      tabId: 12,
      format: 'jpeg',
      requestId: 'req-retry-1',
    });

    await waitForCondition(() => captured.length === 1);

    assert.equal(captureCalls, 2);
    assert.equal(errors.length, 0);
    assert.equal(focusCalls.length, 1);
    assert.deepEqual(focusCalls[0], { windowId: 77, updateInfo: { focused: true } });
    assert.equal(captured[0]?.dataUrl, 'data:image/jpeg;base64,RETRY_OK');
    assert.equal(captured[0]?.windowId, 77);
    assert.equal(captured[0]?.tabId, 12);
    assert.equal(captured[0]?.requestId, 'req-retry-1');
  } finally {
    tabs.denervate();
    restoreChrome();
  }
});

test('EngineTabs does not retry captureVisibleTab on non-transient permission error', async () => {
  const focusCalls: Array<{ windowId: number; updateInfo: { focused?: boolean } }> = [];
  let captureCalls = 0;

  const restoreChrome = installMockChrome({
    focusCalls,
    captureVisibleTab: async () => {
      captureCalls += 1;
      throw new Error('Cannot access contents of url "chrome://extensions"');
    },
  });

  const bus = new EventTarget();
  const tabs = new EngineTabs();
  const captured = listenSignal(bus, SignalType.CAPTURED_VISIBLE);
  const errors = listenSignal<{ operation: string; message: string; tabId?: number }>(
    bus,
    SignalType.ERROR,
  );

  try {
    tabs.innervate(bus);
    emitSignal(bus, SignalType.CAPTURE_VISIBLE, {
      tabId: 12,
      format: 'jpeg',
      requestId: 'req-perm-err',
    });

    await waitForCondition(() => errors.length === 1);

    assert.equal(captureCalls, 1);
    assert.equal(captured.length, 0);
    assert.equal(focusCalls.length, 0);
    assert.equal(errors[0]?.operation, 'captureVisible');
    assert.match(errors[0]?.message ?? '', /Cannot access contents of url/);
  } finally {
    tabs.denervate();
    restoreChrome();
  }
});

test('EngineTabs retries and succeeds when first captureVisibleTab call hangs past timeoutMs', async () => {
  const focusCalls: Array<{ windowId: number; updateInfo: { focused?: boolean } }> = [];
  let captureCalls = 0;

  const restoreChrome = installMockChrome({
    focusCalls,
    captureVisibleTab: async () => {
      captureCalls += 1;
      if (captureCalls === 1) {
        return new Promise<string>(() => undefined);
      }
      return 'data:image/jpeg;base64,AFTER_TIMEOUT_OK';
    },
  });

  const bus = new EventTarget();
  const tabs = new EngineTabs();
  const captured = listenSignal<{ dataUrl: string; windowId?: number; tabId?: number; requestId?: string }>(
    bus,
    SignalType.CAPTURED_VISIBLE,
  );
  const errors = listenSignal<{ operation: string; message: string }>(bus, SignalType.ERROR);

  try {
    tabs.innervate(bus);
    emitSignal(bus, SignalType.CAPTURE_VISIBLE, {
      tabId: 12,
      format: 'jpeg',
      timeoutMs: 40,
      requestId: 'req-timeout-retry',
    });

    await waitForCondition(() => captured.length === 1);

    assert.equal(captureCalls, 2);
    assert.equal(focusCalls.length, 1);
    assert.equal(errors.length, 0);
    assert.equal(captured[0]?.dataUrl, 'data:image/jpeg;base64,AFTER_TIMEOUT_OK');
  } finally {
    tabs.denervate();
    restoreChrome();
  }
});

test('EngineTabs emits tabs.error when captureVisibleTab hangs past timeoutMs on all attempts', async () => {
  const focusCalls: Array<{ windowId: number; updateInfo: { focused?: boolean } }> = [];
  let captureCalls = 0;

  const restoreChrome = installMockChrome({
    focusCalls,
    captureVisibleTab: async () => {
      captureCalls += 1;
      return new Promise<string>(() => undefined);
    },
  });

  const bus = new EventTarget();
  const tabs = new EngineTabs();
  const captured = listenSignal(bus, SignalType.CAPTURED_VISIBLE);
  const errors = listenSignal<{ operation: string; message: string; tabId?: number }>(
    bus,
    SignalType.ERROR,
  );

  try {
    tabs.innervate(bus);
    emitSignal(bus, SignalType.CAPTURE_VISIBLE, {
      tabId: 12,
      format: 'jpeg',
      timeoutMs: 30,
      requestId: 'req-timeout-fail',
    });

    await waitForCondition(() => errors.length === 1);

    assert.equal(captureCalls, 3);
    assert.equal(captured.length, 0);
    assert.equal(errors.length, 1);
    assert.equal(errors[0]?.operation, 'captureVisible');
    assert.equal(errors[0]?.message.includes('captureVisibleTab timed out'), true);
  } finally {
    tabs.denervate();
    restoreChrome();
  }
});

test('EngineTabs retries captureVisibleTab on transient empty-URL permission error and succeeds', async () => {
  const focusCalls: Array<{ windowId: number; updateInfo: { focused?: boolean } }> = [];
  let captureCalls = 0;

  const restoreChrome = installMockChrome({
    focusCalls,
    captureVisibleTab: async () => {
      captureCalls += 1;
      if (captureCalls === 1) {
        throw new Error(
          'Cannot access contents of url "". Extension manifest must request permission to access this host.',
        );
      }
      return 'data:image/jpeg;base64,EMPTY_URL_RETRY_OK';
    },
  });

  const bus = new EventTarget();
  const tabs = new EngineTabs();
  const captured = listenSignal<{ dataUrl: string; windowId?: number; tabId?: number; requestId?: string }>(
    bus,
    SignalType.CAPTURED_VISIBLE,
  );
  const errors = listenSignal<{ operation: string; message: string }>(bus, SignalType.ERROR);

  try {
    tabs.innervate(bus);
    emitSignal(bus, SignalType.CAPTURE_VISIBLE, {
      tabId: 12,
      format: 'jpeg',
      requestId: 'req-empty-url-retry',
    });

    await waitForCondition(() => captured.length === 1);

    assert.equal(captureCalls, 2);
    assert.equal(focusCalls.length, 1);
    assert.equal(errors.length, 0);
    assert.equal(captured[0]?.dataUrl, 'data:image/jpeg;base64,EMPTY_URL_RETRY_OK');
    assert.equal(captured[0]?.requestId, 'req-empty-url-retry');
  } finally {
    tabs.denervate();
    restoreChrome();
  }
});

test('EngineTabs does not retry captureVisibleTab on restricted chrome://settings/ host error', async () => {
  const focusCalls: Array<{ windowId: number; updateInfo: { focused?: boolean } }> = [];
  let captureCalls = 0;

  const restoreChrome = installMockChrome({
    focusCalls,
    captureVisibleTab: async () => {
      captureCalls += 1;
      throw new Error(
        'Cannot access contents of url "chrome://settings/". Extension manifest must request permission to access this host.',
      );
    },
  });

  const bus = new EventTarget();
  const tabs = new EngineTabs();
  const captured = listenSignal(bus, SignalType.CAPTURED_VISIBLE);
  const errors = listenSignal<{ operation: string; message: string; tabId?: number }>(
    bus,
    SignalType.ERROR,
  );

  try {
    tabs.innervate(bus);
    emitSignal(bus, SignalType.CAPTURE_VISIBLE, {
      tabId: 12,
      format: 'jpeg',
      requestId: 'req-restricted-settings',
    });

    await waitForCondition(() => errors.length === 1);

    assert.equal(captureCalls, 1);
    assert.equal(captured.length, 0);
    assert.equal(focusCalls.length, 0);
    assert.equal(errors[0]?.operation, 'captureVisible');
    assert.equal(errors[0]?.message.includes('chrome://settings/'), true);
  } finally {
    tabs.denervate();
    restoreChrome();
  }
});
