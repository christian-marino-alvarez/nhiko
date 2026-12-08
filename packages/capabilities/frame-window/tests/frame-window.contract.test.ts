import assert from 'node:assert/strict';
import test from 'node:test';
import { SignalType as FrameWindowSignalType } from '../src/constants.mjs';
import { OffscreenFrameWindow } from '../src/engine/offscreen.mjs';
import type { FrameWindowActionClosed, FrameWindowFrameReady } from '../src/types.mjs';
import type { PageEvent } from '@nhiko/capability-interaction-page/types';

function emitSignal(
  cap: { target?: EventTarget },
  property: string,
  value: unknown,
): void {
  cap.target?.dispatchEvent(
    new CustomEvent(property, {
      detail: { source: 'test', property, value, timestamp: Date.now() },
      bubbles: true,
    }),
  );
}

function listenSignal<T = unknown>(
  cap: { target?: EventTarget },
  property: string,
  handler: (value: T) => void,
): void {
  cap.target?.addEventListener(property, (event) => {
    const detail = (event as CustomEvent<{ value?: T }>).detail;
    if (detail && 'value' in detail) {
      handler(detail.value as T);
    }
  });
}

function makeEvent(overrides: Partial<PageEvent> = {}): PageEvent {
  return {
    eventId: `evt_${Math.random().toString(36).slice(2, 6)}`,
    eventType: 'click',
    actionHash: 'usr_1',
    origin: 'user',
    tabId: 10,
    url: 'https://example.com',
    title: 'Example',
    viewport: { width: 1280, height: 800, scrollX: 0, scrollY: 0 },
    target: {
      eid: 'eid_1',
      tag: 'button',
      elementType: 'button',
      text: 'Filter',
      rect: { x: 500, y: 200, left: 600, top: 150, width: 80, height: 32 },
    },
    timestamp: Date.now(),
    ...overrides,
  };
}

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

test('OffscreenFrameWindow coalesces rapid events per slot and caps at 2 frames per actionHash', async () => {
  const fw = new OffscreenFrameWindow();
  fw.innervate();

  const frames: FrameWindowFrameReady[] = [];
  const closed: FrameWindowActionClosed[] = [];
  listenSignal<FrameWindowFrameReady>(fw, FrameWindowSignalType.FRAME_READY, (f) => frames.push(f));
  listenSignal<FrameWindowActionClosed>(fw, FrameWindowSignalType.ACTION_CLOSED, (c) => closed.push(c));

  emitSignal(fw, FrameWindowSignalType.REGISTER_ACTION, {
    actionHash: 'act_1',
    origin: 'assisted',
    tabId: 10,
    slotMs: 60,
    maxFrames: 2,
  });

  // Burst 3 events in slot 1 (scroll + click + DOMContentLoaded)
  emitSignal(fw, FrameWindowSignalType.INGEST, { event: makeEvent({ actionHash: 'act_1', origin: 'assisted', eventType: 'scroll' }) });
  emitSignal(fw, FrameWindowSignalType.INGEST, { event: makeEvent({ actionHash: 'act_1', origin: 'assisted', eventType: 'click' }) });
  emitSignal(fw, FrameWindowSignalType.INGEST, { event: makeEvent({ actionHash: 'act_1', origin: 'assisted', eventType: 'storage', detail: { key: 'filters' } }) });

  await waitMs(80);
  assert.equal(frames.length, 1);
  assert.equal(frames[0].frameIndex, 1);
  assert.equal(frames[0].events.length, 3);
  assert.equal(frames[0].primaryEvent.eventType, 'storage');

  // Event in slot 2
  emitSignal(fw, FrameWindowSignalType.INGEST, { event: makeEvent({ actionHash: 'act_1', origin: 'assisted', eventType: 'load' }) });
  await waitMs(80);
  assert.equal(frames.length, 2);
  assert.equal(frames[1].frameIndex, 2);
  assert.equal(closed.some((c) => c.actionHash === 'act_1' && c.reason === 'max_frames'), true);

  // Late 3rd-slot event with same closed actionHash is dropped
  emitSignal(fw, FrameWindowSignalType.INGEST, { event: makeEvent({ actionHash: 'act_1', origin: 'assisted', eventType: 'scroll' }) });
  await waitMs(80);
  assert.equal(frames.length, 2);

  fw.denervate();
});

test('OffscreenFrameWindow closes quietly on empty second slot and binds NEW_TAB search loads to assisted actionHash', async () => {
  const fw = new OffscreenFrameWindow();
  fw.innervate();

  const frames: FrameWindowFrameReady[] = [];
  const closed: FrameWindowActionClosed[] = [];
  listenSignal<FrameWindowFrameReady>(fw, FrameWindowSignalType.FRAME_READY, (f) => frames.push(f));
  listenSignal<FrameWindowActionClosed>(fw, FrameWindowSignalType.ACTION_CLOSED, (c) => closed.push(c));

  // Assisted navigation/search expecting NEW_TAB (no tabId known upfront)
  emitSignal(fw, FrameWindowSignalType.REGISTER_ACTION, {
    actionHash: 'ah_search_99',
    origin: 'assisted',
    slotMs: 60,
    maxFrames: 2,
  });

  // New tab fires DOMContentLoaded + load with page-local user hash
  emitSignal(fw, FrameWindowSignalType.INGEST, {
    event: makeEvent({ actionHash: 'usr_tab42_a', origin: 'user', tabId: 42, eventType: 'DOMContentLoaded' }),
  });
  emitSignal(fw, FrameWindowSignalType.INGEST, {
    event: makeEvent({ actionHash: 'usr_tab42_b', origin: 'user', tabId: 42, eventType: 'load' }),
  });

  await waitMs(150);
  // Only 1 non-empty slot had events -> emits 1 frame, then expires cleanly without empty Frame 2
  assert.equal(frames.length, 1);
  assert.equal(frames[0].actionHash, 'ah_search_99');
  assert.equal(frames[0].origin, 'assisted');
  assert.equal(frames[0].tabId, 42);
  assert.equal(frames[0].primaryEvent.eventType, 'load');
  assert.equal(frames[0].events.length, 2);
  assert.equal(closed.some((c) => c.actionHash === 'ah_search_99' && c.reason === 'expired'), true);

  fw.denervate();
});

test('OffscreenFrameWindow expires zero-event assisted windows after 1 slot and binds focus universally', async () => {
  const fw = new OffscreenFrameWindow();
  fw.innervate();

  const frames: FrameWindowFrameReady[] = [];
  const closed: FrameWindowActionClosed[] = [];
  listenSignal<FrameWindowFrameReady>(fw, FrameWindowSignalType.FRAME_READY, (f) => frames.push(f));
  listenSignal<FrameWindowActionClosed>(fw, FrameWindowSignalType.ACTION_CLOSED, (c) => closed.push(c));

  // Zero-event assisted window expires after 1 slot
  emitSignal(fw, FrameWindowSignalType.REGISTER_ACTION, {
    actionHash: 'ah_empty_1',
    origin: 'assisted',
    tabId: 10,
    slotMs: 60,
    maxFrames: 2,
  });

  await waitMs(80);
  assert.equal(frames.length, 0);
  assert.equal(
    closed.some((c) => c.actionHash === 'ah_empty_1' && c.framesEmitted === 0 && c.reason === 'expired'),
    true,
  );

  // Assisted focus_tab without preset tabId binds first focus event on target tab
  emitSignal(fw, FrameWindowSignalType.REGISTER_ACTION, {
    actionHash: 'ah_focus_2',
    origin: 'assisted',
    slotMs: 60,
    maxFrames: 2,
  });
  emitSignal(fw, FrameWindowSignalType.INGEST, {
    event: makeEvent({ actionHash: 'usr_tab77', origin: 'user', tabId: 77, eventType: 'focus' }),
  });

  await waitMs(80);
  assert.equal(frames.length, 1);
  assert.equal(frames[0].actionHash, 'ah_focus_2');
  assert.equal(frames[0].origin, 'assisted');
  assert.equal(frames[0].tabId, 77);
  assert.equal(frames[0].primaryEvent.eventType, 'focus');

  fw.denervate();
});
