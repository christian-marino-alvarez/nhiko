import assert from 'node:assert/strict';
import test from 'node:test';
import { SignalType as CommunicationSignalType } from '@nhiko/capability-communication/engine';
import { SIDE_PANEL_WORKSPACE_OPEN_EVENT } from '@nhiko/capability-side-panel/constants';
import { AppUca } from '../src/engine/index.mjs';
import { RuntimeSignalType } from '../src/types.mjs';

function createNoopEvent() {
  return {
    addListener: () => {},
    removeListener: () => {},
  };
}

function createMockEngineChrome(): void {
  const g = globalThis as unknown as { chrome?: unknown };
  g.chrome = {
    storage: {
      local: {
        get: async () => ({}),
        set: async () => {},
        remove: async () => {},
        clear: async () => {},
        onChanged: createNoopEvent(),
      },
      session: {
        get: async () => ({}),
        set: async () => {},
        remove: async () => {},
        clear: async () => {},
        onChanged: createNoopEvent(),
      },
      onChanged: createNoopEvent(),
    },
    runtime: {
      id: 'test-ext-id',
      getManifest: () => ({ version: '1.0.0' }),
      getURL: (path: string) => `chrome-extension://test-ext-id/${path}`,
      sendMessage: async () => undefined,
      getContexts: async () => [],
      onInstalled: createNoopEvent(),
      onStartup: createNoopEvent(),
      onMessage: createNoopEvent(),
      onMessageExternal: createNoopEvent(),
    },
    action: {
      onClicked: createNoopEvent(),
    },
    tabs: {
      query: async () => [],
      onCreated: createNoopEvent(),
      onUpdated: createNoopEvent(),
      onMoved: createNoopEvent(),
      onActivated: createNoopEvent(),
      onHighlighted: createNoopEvent(),
      onDetached: createNoopEvent(),
      onAttached: createNoopEvent(),
      onRemoved: createNoopEvent(),
      onReplaced: createNoopEvent(),
    },
    windows: {
      getAll: async () => [],
      onCreated: createNoopEvent(),
      onRemoved: createNoopEvent(),
      onFocusChanged: createNoopEvent(),
    },
    sidePanel: {
      setPanelBehavior: async () => {},
      setOptions: async () => {},
    },
    bookmarks: {
      getTree: async () => [],
      onCreated: createNoopEvent(),
      onRemoved: createNoopEvent(),
      onChanged: createNoopEvent(),
      onMoved: createNoopEvent(),
      onChildrenReordered: createNoopEvent(),
    },
    permissions: {
      contains: async () => false,
    },
  };
}

function emitBusSignal(
  bus: EventTarget,
  property: string,
  value: unknown,
  source = 'test-source',
): void {
  bus.dispatchEvent(
    new CustomEvent(property, {
      detail: { source, property, value, timestamp: Date.now() },
      bubbles: true,
    }),
  );
}

function listenBusSignal<T = unknown>(
  bus: EventTarget,
  property: string,
  handler: (value: T) => void,
): void {
  bus.addEventListener(property, (event) => {
    const detail = (event as CustomEvent<{ value?: T }>).detail;
    if (detail && 'value' in detail) {
      handler(detail.value as T);
    }
  });
}

test('AppUca deduplicates duplicate workspace.open communication.changed deliveries with the same timestamp', async () => {
  const prevChrome = (globalThis as { chrome?: unknown }).chrome;
  createMockEngineChrome();

  const bus = new EventTarget();
  const app = new AppUca();
  const openPageCalls: Array<{ path?: string }> = [];

  listenBusSignal<{ path?: string }>(bus, RuntimeSignalType.OPEN_PAGE, (val) => {
    openPageCalls.push(val);
  });

  app.innervate(bus);
  await new Promise((resolve) => setTimeout(resolve, 20));
  const baselineCount = openPageCalls.length;

  const ts1 = 1_700_000_001_000;
  emitBusSignal(
    bus,
    CommunicationSignalType.CHANGED,
    {
      event: SIDE_PANEL_WORKSPACE_OPEN_EVENT,
      key: `signal::${SIDE_PANEL_WORKSPACE_OPEN_EVENT}`,
      value: { tab: 'properties', propertyId: 'prop_1', timestamp: ts1 },
    },
    'Nhiko:communication',
  );
  // Duplicate delivery with identical timestamp (simulating duplicate storage/bus delivery)
  emitBusSignal(
    bus,
    CommunicationSignalType.CHANGED,
    {
      event: SIDE_PANEL_WORKSPACE_OPEN_EVENT,
      key: `signal::${SIDE_PANEL_WORKSPACE_OPEN_EVENT}`,
      value: { tab: 'properties', propertyId: 'prop_1', timestamp: ts1 },
    },
    'Nhiko:communication',
  );

  assert.equal(openPageCalls.length - baselineCount, 1);
  assert.equal(
    openPageCalls[openPageCalls.length - 1]?.path,
    'app/workspace/index.html#tab=properties&property=prop_1',
  );

  // Distinct timestamp emits runtime.open-page again
  emitBusSignal(
    bus,
    CommunicationSignalType.CHANGED,
    {
      event: SIDE_PANEL_WORKSPACE_OPEN_EVENT,
      key: `signal::${SIDE_PANEL_WORKSPACE_OPEN_EVENT}`,
      value: { tab: 'history', timestamp: ts1 + 50 },
    },
    'Nhiko:communication',
  );

  assert.equal(openPageCalls.length - baselineCount, 2);
  assert.equal(
    openPageCalls[openPageCalls.length - 1]?.path,
    'app/workspace/index.html#tab=history',
  );

  app.denervate();
  (globalThis as { chrome?: unknown }).chrome = prevChrome;
});
