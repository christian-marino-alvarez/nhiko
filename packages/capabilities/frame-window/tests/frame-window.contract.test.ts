import assert from 'node:assert/strict';
import test from 'node:test';
import { SignalType as FrameWindowSignalType } from '../src/constants.mjs';
import { OffscreenFrameWindow } from '../src/engine/offscreen.mjs';
import type {
  FrameWindowActionClosed,
  FrameWindowFrameReady,
  FrameWindowSlotWaiting,
} from '../src/types.mjs';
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
    aim: 'Apply filters and paginate listings',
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
    aim: 'Open search results tab for apartments',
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
  assert.equal(frames[0].aim, 'Open search results tab for apartments');
  assert.equal(frames[0].tabId, 42);
  assert.equal(frames[0].primaryEvent.eventType, 'load');
  assert.equal(frames[0].events.length, 2);
  assert.equal(closed.some((c) => c.actionHash === 'ah_search_99' && c.reason === 'expired'), true);

  fw.denervate();
});

test('OffscreenFrameWindow enforces NO_ACTION_WITHOUT_AIM, rolls empty Window 1 into slot-waiting -> Window 2, moves Window 2 empty to pending, and resolves late events', async () => {
  const fw = new OffscreenFrameWindow();
  fw.innervate();

  const frames: FrameWindowFrameReady[] = [];
  const waiting: FrameWindowSlotWaiting[] = [];
  const closed: FrameWindowActionClosed[] = [];
  listenSignal<FrameWindowFrameReady>(fw, FrameWindowSignalType.FRAME_READY, (f) => frames.push(f));
  listenSignal<FrameWindowSlotWaiting>(fw, FrameWindowSignalType.SLOT_WAITING, (w) => waiting.push(w));
  listenSignal<FrameWindowActionClosed>(fw, FrameWindowSignalType.ACTION_CLOSED, (c) => closed.push(c));

  // NO_ACTION_WITHOUT_AIM: missing aim is rejected cleanly without registering a window
  emitSignal(fw, FrameWindowSignalType.REGISTER_ACTION, {
    actionHash: 'ah_no_aim',
    origin: 'assisted',
    tabId: 10,
    slotMs: 50,
    maxFrames: 2,
  });
  await waitMs(70);
  assert.equal(waiting.length, 0);
  assert.equal(closed.length, 0);

  // Zero-event Window 1 rolls into Window 2 with slot-waiting, then Window 2 moves to pending
  emitSignal(fw, FrameWindowSignalType.REGISTER_ACTION, {
    actionHash: 'ah_empty_1',
    origin: 'assisted',
    aim: 'Open details modal for flat 1',
    tabId: 10,
    slotMs: 55,
    maxFrames: 2,
  });

  await waitMs(70);
  assert.equal(frames.length, 0);
  assert.equal(waiting.length, 1);
  assert.equal(waiting[0].actionHash, 'ah_empty_1');
  assert.equal(waiting[0].aim, 'Open details modal for flat 1');
  assert.equal(waiting[0].windowIndex, 2);
  assert.equal(closed.length, 0);

  await waitMs(75);
  assert.equal(frames.length, 0);
  assert.equal(
    closed.some(
      (c) =>
        c.actionHash === 'ah_empty_1' &&
        c.framesEmitted === 0 &&
        c.reason === 'moved_to_pending' &&
        c.movedToPending === true,
    ),
    true,
  );

  // User starts another action on tab 88 while ah_empty_1 sits in pending for tab 10
  emitSignal(fw, FrameWindowSignalType.REGISTER_ACTION, {
    actionHash: 'ah_tab88',
    origin: 'assisted',
    aim: 'Scroll listings on tab 88',
    tabId: 88,
    slotMs: 60,
    maxFrames: 2,
  });

  // Late load arrives on tab 10 without disrupting ah_tab88 -> resolves ah_empty_1!
  emitSignal(fw, FrameWindowSignalType.INGEST, {
    event: makeEvent({ actionHash: 'usr_late_tab10', origin: 'user', tabId: 10, eventType: 'load' }),
  });

  assert.equal(frames.length, 1);
  assert.equal(frames[0].actionHash, 'ah_empty_1');
  assert.equal(frames[0].aim, 'Open details modal for flat 1');
  assert.equal(frames[0].isPendingResolution, true);
  assert.equal(frames[0].tabId, 10);

  // Assisted focus_tab without preset tabId binds first focus event on target tab
  emitSignal(fw, FrameWindowSignalType.REGISTER_ACTION, {
    actionHash: 'ah_focus_2',
    origin: 'assisted',
    aim: 'Focus property tab 77',
    slotMs: 60,
    maxFrames: 2,
  });
  emitSignal(fw, FrameWindowSignalType.INGEST, {
    event: makeEvent({ actionHash: 'usr_tab77', origin: 'user', tabId: 77, eventType: 'focus' }),
  });

  await waitMs(80);
  assert.equal(frames.length, 2);
  assert.equal(frames[1].actionHash, 'ah_focus_2');
  assert.equal(frames[1].origin, 'assisted');
  assert.equal(frames[1].tabId, 77);
  assert.equal(frames[1].primaryEvent.eventType, 'focus');

  fw.denervate();
});

test('OffscreenFrameWindow does not pin active.tabId on storage events so mixed save_user_data + NEW_TAB search binds cleanly without superseded', async () => {
  const fw = new OffscreenFrameWindow();
  fw.innervate();

  const frames: FrameWindowFrameReady[] = [];
  const closed: FrameWindowActionClosed[] = [];
  listenSignal<FrameWindowFrameReady>(fw, FrameWindowSignalType.FRAME_READY, (f) => frames.push(f));
  listenSignal<FrameWindowActionClosed>(fw, FrameWindowSignalType.ACTION_CLOSED, (c) => closed.push(c));

  emitSignal(fw, FrameWindowSignalType.REGISTER_ACTION, {
    actionHash: 'ah_mixed_1',
    origin: 'assisted',
    aim: 'Save search criteria and open search results tab',
    slotMs: 80,
    maxFrames: 2,
  });

  emitSignal(fw, FrameWindowSignalType.INGEST, {
    event: makeEvent({
      actionHash: 'ah_mixed_1',
      origin: 'assisted',
      tabId: 10,
      eventType: 'storage',
      detail: { key: 'nhiko:user-data:requirements' },
    }),
  });

  emitSignal(fw, FrameWindowSignalType.INGEST, {
    event: makeEvent({
      actionHash: 'usr_tab99_dom',
      origin: 'user',
      tabId: 99,
      url: 'https://www.google.com/search?q=bilbao',
      eventType: 'DOMContentLoaded',
    }),
  });

  assert.equal(
    closed.some((c) => c.reason === 'superseded'),
    false,
  );

  await waitMs(100);

  assert.equal(
    closed.some((c) => c.reason === 'superseded'),
    false,
  );
  assert.equal(frames.length, 1);
  assert.equal(frames[0].actionHash, 'ah_mixed_1');
  assert.equal(frames[0].origin, 'assisted');
  assert.equal(frames[0].tabId, 99);
  assert.equal(frames[0].events.length, 2);
  assert.equal(frames[0].primaryEvent.eventType, 'DOMContentLoaded');

  fw.denervate();
});

test('OffscreenFrameWindow assisted window is tab-agnostic and binds target="_blank" cross-tab load without superseded', async () => {
  const fw = new OffscreenFrameWindow();
  fw.innervate();

  const frames: FrameWindowFrameReady[] = [];
  const closed: FrameWindowActionClosed[] = [];
  listenSignal<FrameWindowFrameReady>(fw, FrameWindowSignalType.FRAME_READY, (f) => frames.push(f));
  listenSignal<FrameWindowActionClosed>(fw, FrameWindowSignalType.ACTION_CLOSED, (c) => closed.push(c));

  emitSignal(fw, FrameWindowSignalType.REGISTER_ACTION, {
    actionHash: 'ah_blank_1',
    origin: 'assisted',
    aim: 'Click target=_blank listing and load opened tab',
    tabId: 10,
    slotMs: 70,
    maxFrames: 2,
  });

  emitSignal(fw, FrameWindowSignalType.INGEST, {
    event: makeEvent({
      actionHash: 'ah_blank_1',
      origin: 'assisted',
      tabId: 10,
      eventType: 'click',
    }),
  });

  emitSignal(fw, FrameWindowSignalType.INGEST, {
    event: makeEvent({
      actionHash: 'usr_tab55_load',
      origin: 'user',
      tabId: 55,
      url: 'https://example.com/listing/55',
      eventType: 'load',
    }),
  });

  await waitMs(90);

  assert.equal(
    closed.some((c) => c.reason === 'superseded'),
    false,
  );
  assert.equal(frames.length, 1);
  assert.equal(frames[0].actionHash, 'ah_blank_1');
  assert.equal(frames[0].origin, 'assisted');
  assert.equal(frames[0].tabId, 55);
  assert.equal(frames[0].events.length, 2);
  assert.equal(frames[0].primaryEvent.eventType, 'load');

  fw.denervate();
});

test('OffscreenFrameWindow does not blacklist actionHash in closedHashes on cancelled or expired closures', async () => {
  const fw = new OffscreenFrameWindow();
  fw.innervate();

  const frames: FrameWindowFrameReady[] = [];
  const closed: FrameWindowActionClosed[] = [];
  listenSignal<FrameWindowFrameReady>(fw, FrameWindowSignalType.FRAME_READY, (f) => frames.push(f));
  listenSignal<FrameWindowActionClosed>(fw, FrameWindowSignalType.ACTION_CLOSED, (c) => closed.push(c));

  // 1) CANCEL closure must not blacklist actionHash
  emitSignal(fw, FrameWindowSignalType.REGISTER_ACTION, {
    actionHash: 'ah_cancel_1',
    origin: 'assisted',
    aim: 'Capture visible and await page load',
    tabId: 12,
    slotMs: 55,
    maxFrames: 2,
  });
  emitSignal(fw, FrameWindowSignalType.CANCEL, {
    actionHash: 'ah_cancel_1',
    reason: 'capture_visible_completed',
  });

  assert.equal(
    closed.some((c) => c.actionHash === 'ah_cancel_1' && c.reason === 'cancelled'),
    true,
  );

  emitSignal(fw, FrameWindowSignalType.INGEST, {
    event: makeEvent({
      actionHash: 'ah_cancel_1',
      origin: 'assisted',
      tabId: 12,
      eventType: 'load',
    }),
  });

  await waitMs(1050);
  assert.equal(frames.length, 1);
  assert.equal(frames[0].actionHash, 'ah_cancel_1');
  assert.equal(frames[0].primaryEvent.eventType, 'load');

  // 2) expired closure (after 1 frame + empty Window 2) must not blacklist actionHash
  emitSignal(fw, FrameWindowSignalType.REGISTER_ACTION, {
    actionHash: 'ah_expire_1',
    origin: 'assisted',
    aim: 'Navigate and wait for delayed load',
    tabId: 20,
    slotMs: 50,
    maxFrames: 2,
  });
  emitSignal(fw, FrameWindowSignalType.INGEST, {
    event: makeEvent({
      actionHash: 'ah_expire_1',
      origin: 'assisted',
      tabId: 20,
      eventType: 'click',
    }),
  });

  await waitMs(130);
  assert.equal(frames.length, 2);
  assert.equal(
    closed.some((c) => c.actionHash === 'ah_expire_1' && c.reason === 'expired'),
    true,
  );

  emitSignal(fw, FrameWindowSignalType.INGEST, {
    event: makeEvent({
      actionHash: 'ah_expire_1',
      origin: 'assisted',
      tabId: 20,
      eventType: 'load',
    }),
  });

  await waitMs(1050);
  assert.equal(frames.length, 3);
  assert.equal(frames[2].actionHash, 'ah_expire_1');
  assert.equal(frames[2].primaryEvent.eventType, 'load');

  fw.denervate();
});

test('OffscreenFrameWindow resolves tab-agnostic pending action on subsequent load while activeAction is null', async () => {
  const fw = new OffscreenFrameWindow();
  fw.innervate();

  const frames: FrameWindowFrameReady[] = [];
  const closed: FrameWindowActionClosed[] = [];
  listenSignal<FrameWindowFrameReady>(fw, FrameWindowSignalType.FRAME_READY, (f) => frames.push(f));
  listenSignal<FrameWindowActionClosed>(fw, FrameWindowSignalType.ACTION_CLOSED, (c) => closed.push(c));

  emitSignal(fw, FrameWindowSignalType.REGISTER_ACTION, {
    actionHash: 'ah_pending_notab',
    origin: 'assisted',
    aim: 'Wait for async navigation load without preset tabId',
    slotMs: 45,
    maxFrames: 2,
  });

  await waitMs(115);
  assert.equal(frames.length, 0);
  assert.equal(
    closed.some(
      (c) =>
        c.actionHash === 'ah_pending_notab' &&
        c.reason === 'moved_to_pending' &&
        c.movedToPending === true,
    ),
    true,
  );

  emitSignal(fw, FrameWindowSignalType.INGEST, {
    event: makeEvent({
      actionHash: 'usr_tab77_load',
      origin: 'user',
      tabId: 77,
      url: 'https://example.com/async-result',
      eventType: 'load',
    }),
  });

  assert.equal(frames.length, 1);
  assert.equal(frames[0].actionHash, 'ah_pending_notab');
  assert.equal(frames[0].origin, 'assisted');
  assert.equal(frames[0].aim, 'Wait for async navigation load without preset tabId');
  assert.equal(frames[0].isPendingResolution, true);
  assert.equal(frames[0].tabId, 77);
  assert.equal(frames[0].primaryEvent.eventType, 'load');

  fw.denervate();
});
