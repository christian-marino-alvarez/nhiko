import test from 'node:test';
import assert from 'node:assert/strict';
import { OffscreenSessionMemory } from '../src/engine/offscreen.mts';
import {
  ASSISTANT_SESSION_STORAGE_KEY,
  DEFAULT_PERSIST_DEBOUNCE_MS,
  SignalType,
} from '../src/constants.mts';
import type {
  SessionMemoryHydratedResult,
  SessionMemoryPersistedResult,
} from '../src/types.mts';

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

async function waitForCondition(predicate: () => boolean, timeoutMs = 2000): Promise<void> {
  const start = Date.now();
  while (!predicate() && Date.now() - start < timeoutMs) {
    await new Promise((resolve) => setTimeout(resolve, 15));
  }
  assert.equal(predicate(), true, `Condition not met within ${timeoutMs}ms`);
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildSessionSnapshot(goal: string, text: string): Record<string, unknown> {
  return {
    id: 'session-1',
    goal,
    status: 'active',
    workflow: null,
    timestamp: Date.now(),
    summary: null,
    activeContext: null,
    dialogs: [{ role: 'user', text, timestamp: Date.now() }],
  };
}

interface MockStorageController {
  store: Map<string, unknown>;
  setCalls: Array<Record<string, unknown>>;
  getCalls: string[];
  restore: () => void;
}

function installMockChromeStorage(options?: { setDelayMs?: number }): MockStorageController {
  const prevChrome = (globalThis as { chrome?: unknown }).chrome;
  const store = new Map<string, unknown>();
  const setCalls: Array<Record<string, unknown>> = [];
  const getCalls: string[] = [];

  (globalThis as { chrome?: unknown }).chrome = {
    storage: {
      local: {
        get: async (key: string) => {
          getCalls.push(key);
          return { [key]: store.get(key) };
        },
        set: async (record: Record<string, unknown>) => {
          setCalls.push(record);
          if (options?.setDelayMs) {
            await delay(options.setDelayMs);
          }
          for (const [k, v] of Object.entries(record)) {
            store.set(k, v);
          }
        },
      },
    },
  };

  return {
    store,
    setCalls,
    getCalls,
    restore: () => {
      if (prevChrome === undefined) {
        delete (globalThis as { chrome?: unknown }).chrome;
      } else {
        (globalThis as { chrome?: unknown }).chrome = prevChrome;
      }
    },
  };
}

test('OffscreenSessionMemory debounces rapid persist calls and writes only the latest snapshot once', async () => {
  const mock = installMockChromeStorage();
  const bus = new EventTarget();
  const capability = new OffscreenSessionMemory();
  const persisted = listenSignal<SessionMemoryPersistedResult>(bus, SignalType.PERSISTED);

  try {
    capability.innervate(bus);
    emitSignal(bus, SignalType.PERSIST, {
      session: buildSessionSnapshot('goal-1', 'first turn'),
    });
    await delay(50);
    emitSignal(bus, SignalType.PERSIST, {
      session: buildSessionSnapshot('goal-2', 'second turn'),
    });
    await delay(50);
    emitSignal(bus, SignalType.PERSIST, {
      session: buildSessionSnapshot('goal-3', 'third turn'),
    });

    assert.equal(mock.setCalls.length, 0);
    assert.equal(persisted.length, 0);

    await waitForCondition(() => persisted.length === 1);

    assert.equal(mock.setCalls.length, 1);
    assert.equal(persisted[0]?.key, ASSISTANT_SESSION_STORAGE_KEY);
    const saved = mock.store.get(ASSISTANT_SESSION_STORAGE_KEY) as {
      goal?: string;
      dialogs?: Array<{ text?: string }>;
    };
    assert.equal(saved?.goal, 'goal-3');
    assert.equal(saved?.dialogs?.[0]?.text, 'third turn');
  } finally {
    capability.denervate();
    mock.restore();
  }
});

test('OffscreenSessionMemory flushes pending debounced persist immediately before hydrate reads storage', async () => {
  const mock = installMockChromeStorage();
  const bus = new EventTarget();
  const capability = new OffscreenSessionMemory();
  const persisted = listenSignal<SessionMemoryPersistedResult>(bus, SignalType.PERSISTED);
  const hydrated = listenSignal<SessionMemoryHydratedResult>(bus, SignalType.HYDRATED);

  try {
    capability.innervate(bus);
    emitSignal(bus, SignalType.PERSIST, {
      session: buildSessionSnapshot('fresh-goal', 'latest un-flushed turn'),
    });
    assert.equal(mock.setCalls.length, 0);

    emitSignal(bus, SignalType.HYDRATE, {});

    await waitForCondition(() => hydrated.length === 1);

    assert.equal(mock.setCalls.length, 1);
    assert.equal(persisted.length, 1);
    assert.equal(hydrated[0]?.goal, 'fresh-goal');
    assert.equal(hydrated[0]?.dialogs[0]?.text, 'latest un-flushed turn');

    await delay(DEFAULT_PERSIST_DEBOUNCE_MS + 100);
    assert.equal(mock.setCalls.length, 1);
  } finally {
    capability.denervate();
    mock.restore();
  }
});

test('OffscreenSessionMemory waits for in-flight persist write before hydrate reads storage', async () => {
  const mock = installMockChromeStorage({ setDelayMs: 120 });
  const bus = new EventTarget();
  const capability = new OffscreenSessionMemory();
  const hydrated = listenSignal<SessionMemoryHydratedResult>(bus, SignalType.HYDRATED);

  try {
    capability.innervate(bus);
    emitSignal(bus, SignalType.PERSIST, {
      session: buildSessionSnapshot('slow-write-goal', 'in-flight turn'),
    });

    await waitForCondition(() => mock.setCalls.length === 1);
    assert.equal(mock.store.has(ASSISTANT_SESSION_STORAGE_KEY), false);

    emitSignal(bus, SignalType.HYDRATE, {});

    await waitForCondition(() => hydrated.length === 1);

    assert.equal(hydrated[0]?.goal, 'slow-write-goal');
    assert.equal(hydrated[0]?.dialogs[0]?.text, 'in-flight turn');
  } finally {
    capability.denervate();
    mock.restore();
  }
});

test('OffscreenSessionMemory cancels debounce timer and flushes pending persist on denervate()', async () => {
  const mock = installMockChromeStorage();
  const bus = new EventTarget();
  const capability = new OffscreenSessionMemory();
  const persisted = listenSignal<SessionMemoryPersistedResult>(bus, SignalType.PERSISTED);

  try {
    capability.innervate(bus);
    emitSignal(bus, SignalType.PERSIST, {
      session: buildSessionSnapshot('teardown-goal', 'final turn before close'),
    });
    assert.equal(mock.setCalls.length, 0);

    capability.denervate();

    await waitForCondition(() => mock.store.has(ASSISTANT_SESSION_STORAGE_KEY));

    assert.equal(mock.setCalls.length, 1);
    assert.equal(persisted.length, 0);
    const saved = mock.store.get(ASSISTANT_SESSION_STORAGE_KEY) as {
      goal?: string;
      dialogs?: Array<{ text?: string }>;
    };
    assert.equal(saved?.goal, 'teardown-goal');
    assert.equal(saved?.dialogs?.[0]?.text, 'final turn before close');

    await delay(DEFAULT_PERSIST_DEBOUNCE_MS + 100);
    assert.equal(mock.setCalls.length, 1);
  } finally {
    mock.restore();
  }
});
