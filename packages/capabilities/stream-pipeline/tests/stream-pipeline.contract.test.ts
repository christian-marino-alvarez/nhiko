import assert from 'node:assert/strict';
import test from 'node:test';
import type { Signal } from '@christian-marino-alvarez/uca-core';
import { SignalType } from '../src/constants.mjs';
import { OffscreenStreamPipeline } from '../src/engine/offscreen.mts';
import type {
  StreamPipelineDrainedEvent,
  StreamPipelineErrorEvent,
  StreamPipelineProcessEvent,
  StreamPipelineWriteEvent,
} from '../src/types.mjs';

interface RecordedSignal {
  property: string;
  source: string;
  value: unknown;
}

function createBusHarness(id?: string): {
  target: EventTarget;
  pipeline: OffscreenStreamPipeline;
  signals: RecordedSignal[];
  emit: (property: string, value?: unknown, source?: string, targetId?: string) => void;
  dispose: () => void;
} {
  const target = new EventTarget();
  const pipeline = id ? new OffscreenStreamPipeline(id) : new OffscreenStreamPipeline();
  const signals: RecordedSignal[] = [];

  const listener = (event: Event): void => {
    const detail = (event as CustomEvent<Signal>).detail;
    if (detail) {
      signals.push({
        property: detail.property,
        source: detail.source,
        value: detail.value,
      });
    }
  };

  target.addEventListener('*', listener);
  pipeline.innervate(target);

  const emit = (
    property: string,
    value: unknown = {},
    source = 'test-caller',
    targetId?: string,
  ): void => {
    const signal: Signal = {
      source,
      property,
      value,
      timestamp: Date.now(),
      ...(targetId !== undefined ? { targetId } : {}),
    };
    target.dispatchEvent(new CustomEvent(property, { detail: signal, bubbles: true }));
  };

  const dispose = (): void => {
    pipeline.denervate();
    target.removeEventListener('*', listener);
  };

  return { target, pipeline, signals, emit, dispose };
}

async function flushMicrotasks(ticks = 6): Promise<void> {
  for (let i = 0; i < ticks; i += 1) {
    await Promise.resolve();
  }
}

async function waitUntil(predicate: () => boolean, timeoutMs = 1500): Promise<void> {
  const started = Date.now();
  while (!predicate()) {
    if (Date.now() - started > timeoutMs) {
      throw new Error(`waitUntil timed out after ${timeoutMs}ms`);
    }
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

test('FIFO sequential order and strict single-in-flight backpressure across Transform -> Write', async () => {
  const { signals, emit, dispose } = createBusHarness();
  try {
    emit(SignalType.ENQUEUE, { item: 'A' });
    emit(SignalType.ENQUEUE, { item: 'B' });

    await waitUntil(() => signals.some((s) => s.property === SignalType.PROCESS));
    await flushMicrotasks();

    const processes1 = signals
      .filter((s) => s.property === SignalType.PROCESS)
      .map((s) => s.value as StreamPipelineProcessEvent);
    assert.equal(processes1.length, 1);
    assert.equal(processes1[0]?.item, 'A');
    const idA = processes1[0]!.id;
    assert.match(idA, /^sp_\d+$/);

    emit(SignalType.TRANSFORMED, { id: idA, output: 'A-transformed' });
    await waitUntil(() => signals.some((s) => s.property === SignalType.WRITE));
    await flushMicrotasks();

    // Critical backpressure check: B MUST NOT enter TransformStream while A is still writing.
    const processesBeforeWritten = signals.filter((s) => s.property === SignalType.PROCESS);
    assert.equal(processesBeforeWritten.length, 1);

    const writes1 = signals
      .filter((s) => s.property === SignalType.WRITE)
      .map((s) => s.value as StreamPipelineWriteEvent);
    assert.equal(writes1.length, 1);
    assert.deepEqual(
      { id: writes1[0]!.id, output: writes1[0]!.output },
      { id: idA, output: 'A-transformed' },
    );

    emit(SignalType.WRITTEN, { id: idA });
    await waitUntil(() => signals.filter((s) => s.property === SignalType.PROCESS).length === 2);

    const drained1 = signals
      .filter((s) => s.property === SignalType.DRAINED)
      .map((s) => s.value as StreamPipelineDrainedEvent);
    assert.equal(drained1.length, 1);
    assert.equal(drained1[0]?.id, idA);
    assert.equal(drained1[0]?.skipped, false);

    const processes2 = signals
      .filter((s) => s.property === SignalType.PROCESS)
      .map((s) => s.value as StreamPipelineProcessEvent);
    assert.equal(processes2[1]?.item, 'B');
    const idB = processes2[1]!.id;

    emit(SignalType.TRANSFORMED, { id: idB, output: 'B-transformed' });
    await waitUntil(() => signals.filter((s) => s.property === SignalType.WRITE).length === 2);
    emit(SignalType.WRITTEN, { id: idB });
    await waitUntil(() => signals.filter((s) => s.property === SignalType.DRAINED).length === 2);

    const drained2 = signals
      .filter((s) => s.property === SignalType.DRAINED)
      .map((s) => s.value as StreamPipelineDrainedEvent);
    assert.deepEqual(
      drained2.map((d) => ({ id: d.id, skipped: d.skipped })),
      [
        { id: idA, skipped: false },
        { id: idB, skipped: false },
      ],
    );
  } finally {
    dispose();
  }
});

test('skip=true bypasses WritableStream and fires drained { skipped: true }', async () => {
  const { signals, emit, dispose } = createBusHarness();
  try {
    emit(SignalType.ENQUEUE, { item: 'noop-item' });
    emit(SignalType.ENQUEUE, { item: 'real-item' });

    await waitUntil(() => signals.some((s) => s.property === SignalType.PROCESS));
    const firstProcess = signals.find((s) => s.property === SignalType.PROCESS)!
      .value as StreamPipelineProcessEvent;
    assert.equal(firstProcess.item, 'noop-item');

    emit(SignalType.TRANSFORMED, { id: firstProcess.id, skip: true });
    await waitUntil(() => signals.some((s) => s.property === SignalType.DRAINED));
    await waitUntil(() => signals.filter((s) => s.property === SignalType.PROCESS).length === 2);

    const writesBeforeSecond = signals.filter((s) => s.property === SignalType.WRITE);
    assert.equal(writesBeforeSecond.length, 0);

    const drained = signals.find((s) => s.property === SignalType.DRAINED)!
      .value as StreamPipelineDrainedEvent;
    assert.equal(drained.id, firstProcess.id);
    assert.equal(drained.skipped, true);

    const secondProcess = signals
      .filter((s) => s.property === SignalType.PROCESS)
      .map((s) => s.value as StreamPipelineProcessEvent)[1]!;
    assert.equal(secondProcess.item, 'real-item');
  } finally {
    dispose();
  }
});

test('pause/resume prevents prefetch leaks, supports synchronous pause on drained, and guards configure initialPaused', async () => {
  const { target, signals, emit, dispose } = createBusHarness();
  try {
    // Configure with initialPaused=true first
    emit(SignalType.CONFIGURE, { initialPaused: true, maxBuffered: 8 });
    emit(SignalType.ENQUEUE, { item: 'paused-first' });
    await flushMicrotasks(10);
    await new Promise((resolve) => setTimeout(resolve, 20));

    // Zero items should have entered TransformStream while paused.
    assert.equal(signals.filter((s) => s.property === SignalType.PROCESS).length, 0);

    // Reconfiguring initialPaused=false after first configure MUST NOT unpause.
    emit(SignalType.CONFIGURE, { initialPaused: false });
    await flushMicrotasks(10);
    assert.equal(signals.filter((s) => s.property === SignalType.PROCESS).length, 0);

    // Resume pumps paused-first; listener synchronously pauses when drained fires so second stays buffered.
    let pausedOnDrained = false;
    target.addEventListener(SignalType.DRAINED, () => {
      if (!pausedOnDrained) {
        pausedOnDrained = true;
        emit(SignalType.PAUSE, { reason: 'sync-pause-after-drained' });
      }
    });

    emit(SignalType.ENQUEUE, { item: 'stay-buffered' });
    emit(SignalType.RESUME, { reason: 'user-resumed' });

    await waitUntil(() => signals.some((s) => s.property === SignalType.PROCESS));
    const p1 = signals.find((s) => s.property === SignalType.PROCESS)!
      .value as StreamPipelineProcessEvent;
    assert.equal(p1.item, 'paused-first');

    emit(SignalType.TRANSFORMED, { id: p1.id, skip: true });
    await waitUntil(() => signals.some((s) => s.property === SignalType.DRAINED));
    await flushMicrotasks(10);
    await new Promise((resolve) => setTimeout(resolve, 20));

    // Synchronous pause inside drained listener must prevent stay-buffered from leaking into TransformStream.
    assert.equal(signals.filter((s) => s.property === SignalType.PROCESS).length, 1);

    // Late configure({ initialPaused: false }) must NOT overwrite manual pause toggle.
    emit(SignalType.CONFIGURE, { initialPaused: false });
    await flushMicrotasks(10);
    assert.equal(signals.filter((s) => s.property === SignalType.PROCESS).length, 1);

    // Explicit resume pumps stay-buffered.
    emit(SignalType.RESUME, {});
    await waitUntil(() => signals.filter((s) => s.property === SignalType.PROCESS).length === 2);
    const p2 = signals
      .filter((s) => s.property === SignalType.PROCESS)
      .map((s) => s.value as StreamPipelineProcessEvent)[1]!;
    assert.equal(p2.item, 'stay-buffered');
  } finally {
    dispose();
  }
});

test('coalesceKey replaces buffered item, priority orders drain, and maxBuffered drops lowest-priority oldest entry', async () => {
  const { signals, emit, dispose } = createBusHarness();
  try {
    emit(SignalType.CONFIGURE, { initialPaused: true, maxBuffered: 3 });

    emit(SignalType.ENQUEUE, { item: 'low-1', coalesceKey: 'trace', priority: 0 });
    emit(SignalType.ENQUEUE, { item: 'low-2', priority: 0 });
    emit(SignalType.ENQUEUE, { item: 'high-1', priority: 10 });
    // Coalesce replaces 'low-1' in place with 'low-1-updated' (buffer length still 3).
    emit(SignalType.ENQUEUE, { item: 'low-1-updated', coalesceKey: 'trace', priority: 0 });
    // Exceeds maxBuffered=3 -> drops lowest-priority oldest ('low-1-updated' at index 0, priority 0).
    emit(SignalType.ENQUEUE, { item: 'mid-1', priority: 5 });

    emit(SignalType.RESUME, {});

    const processedItems: unknown[] = [];
    for (let step = 0; step < 3; step += 1) {
      await waitUntil(() => signals.filter((s) => s.property === SignalType.PROCESS).length === step + 1);
      const evt = signals
        .filter((s) => s.property === SignalType.PROCESS)
        .map((s) => s.value as StreamPipelineProcessEvent)[step]!;
      processedItems.push(evt.item);
      emit(SignalType.TRANSFORMED, { id: evt.id, skip: true });
      await waitUntil(() => signals.filter((s) => s.property === SignalType.DRAINED).length === step + 1);
    }

    assert.deepEqual(processedItems, ['high-1', 'mid-1', 'low-2']);
  } finally {
    dispose();
  }
});

test('reset bumps generation, resolves in-flight deferred cleanly, ignores stale replies, and processes subsequent items', async () => {
  const { signals, emit, dispose } = createBusHarness();
  try {
    emit(SignalType.ENQUEUE, { item: 'stale-item' });
    emit(SignalType.ENQUEUE, { item: 'dropped-buffered' });

    await waitUntil(() => signals.some((s) => s.property === SignalType.PROCESS));
    const staleProc = signals.find((s) => s.property === SignalType.PROCESS)!
      .value as StreamPipelineProcessEvent;

    emit(SignalType.RESET, { reason: 'preempted' });
    // Late stale completion for pre-reset item must be ignored cleanly.
    emit(SignalType.TRANSFORMED, { id: staleProc.id, output: 'stale-output' });
    await flushMicrotasks(10);

    assert.equal(signals.filter((s) => s.property === SignalType.WRITE).length, 0);
    assert.equal(signals.filter((s) => s.property === SignalType.DRAINED).length, 0);
    assert.equal(signals.filter((s) => s.property === SignalType.ERROR).length, 0);

    // Subsequent enqueue works seamlessly on new generation (stream not poisoned).
    emit(SignalType.ENQUEUE, { item: 'fresh-item' });
    await waitUntil(() => signals.filter((s) => s.property === SignalType.PROCESS).length === 2);

    const freshProc = signals
      .filter((s) => s.property === SignalType.PROCESS)
      .map((s) => s.value as StreamPipelineProcessEvent)[1]!;
    assert.equal(freshProc.item, 'fresh-item');

    emit(SignalType.TRANSFORMED, { id: freshProc.id, output: 'fresh-out' });
    await waitUntil(() => signals.some((s) => s.property === SignalType.WRITE));
    emit(SignalType.WRITTEN, { id: freshProc.id });
    await waitUntil(() => signals.some((s) => s.property === SignalType.DRAINED));

    const drained = signals.find((s) => s.property === SignalType.DRAINED)!
      .value as StreamPipelineDrainedEvent;
    assert.equal(drained.id, freshProc.id);
    assert.equal(drained.skipped, false);
  } finally {
    dispose();
  }
});

test('watchdog timeout fires stream-pipeline.error (and NOT drained) while unlocking next buffered item', async () => {
  const { signals, emit, dispose } = createBusHarness();
  try {
    emit(SignalType.CONFIGURE, { transformTimeoutMs: 30, writeTimeoutMs: 30 });
    emit(SignalType.ENQUEUE, { item: 'hang-transform' });
    emit(SignalType.ENQUEUE, { item: 'hang-write' });
    emit(SignalType.ENQUEUE, { item: 'healthy-third' });

    // First item times out in TransformStream
    await waitUntil(() => signals.some((s) => s.property === SignalType.ERROR));
    const err1 = signals
      .filter((s) => s.property === SignalType.ERROR)
      .map((s) => s.value as StreamPipelineErrorEvent)[0]!;
    assert.equal(err1.operation, 'transform');
    assert.equal(signals.filter((s) => s.property === SignalType.DRAINED).length, 0);

    // Second item unlocks automatically and enters TransformStream
    await waitUntil(() => signals.filter((s) => s.property === SignalType.PROCESS).length === 2);
    const p2 = signals
      .filter((s) => s.property === SignalType.PROCESS)
      .map((s) => s.value as StreamPipelineProcessEvent)[1]!;
    assert.equal(p2.item, 'hang-write');

    // Second item passes transform, then times out in WritableStream
    emit(SignalType.TRANSFORMED, { id: p2.id, output: 'write-will-timeout' });
    await waitUntil(() => signals.filter((s) => s.property === SignalType.ERROR).length === 2);
    const err2 = signals
      .filter((s) => s.property === SignalType.ERROR)
      .map((s) => s.value as StreamPipelineErrorEvent)[1]!;
    assert.equal(err2.operation, 'write');
    assert.equal(err2.id, p2.id);
    assert.equal(signals.filter((s) => s.property === SignalType.DRAINED).length, 0);

    // Third item unlocks automatically and drains cleanly
    await waitUntil(() => signals.filter((s) => s.property === SignalType.PROCESS).length === 3);
    const p3 = signals
      .filter((s) => s.property === SignalType.PROCESS)
      .map((s) => s.value as StreamPipelineProcessEvent)[2]!;
    assert.equal(p3.item, 'healthy-third');
    emit(SignalType.TRANSFORMED, { id: p3.id, skip: true });
    await waitUntil(() => signals.some((s) => s.property === SignalType.DRAINED));
    const drained = signals.find((s) => s.property === SignalType.DRAINED)!
      .value as StreamPipelineDrainedEvent;
    assert.equal(drained.id, p3.id);
  } finally {
    dispose();
  }
});

test('multi-instance isSignalFromOwner isolation separates sibling pipelines on a shared EventTarget', async () => {
  const sharedTarget = new EventTarget();
  const pipeA = new OffscreenStreamPipeline('owner-a:offscreen-stream-pipeline');
  const pipeB = new OffscreenStreamPipeline('owner-b:offscreen-stream-pipeline');
  const events: Array<{ source: string; property: string; value: unknown }> = [];

  const listener = (event: Event): void => {
    const detail = (event as CustomEvent<Signal>).detail;
    if (detail) {
      events.push({ source: detail.source, property: detail.property, value: detail.value });
    }
  };

  sharedTarget.addEventListener('*', listener);
  pipeA.innervate(sharedTarget);
  pipeB.innervate(sharedTarget);

  try {
    // Dispatch without targetId so only isSignalFromOwner filters by signal.source.
    sharedTarget.dispatchEvent(
      new CustomEvent(SignalType.ENQUEUE, {
        detail: {
          source: 'owner-a',
          property: SignalType.ENQUEUE,
          value: { item: 'only-for-a' },
          timestamp: Date.now(),
        } satisfies Signal,
        bubbles: true,
      }),
    );

    await waitUntil(() => events.some((e) => e.property === SignalType.PROCESS));
    await flushMicrotasks(10);

    const processEvents = events.filter((e) => e.property === SignalType.PROCESS);
    assert.equal(processEvents.length, 1);
    assert.equal(processEvents[0]?.source, 'owner-a:offscreen-stream-pipeline');
    assert.equal((processEvents[0]?.value as StreamPipelineProcessEvent).item, 'only-for-a');

    // owner-b tries to resolve pipeA's item -> must be ignored by pipeA!
    const procIdA = (processEvents[0]!.value as StreamPipelineProcessEvent).id;
    sharedTarget.dispatchEvent(
      new CustomEvent(SignalType.TRANSFORMED, {
        detail: {
          source: 'owner-b',
          property: SignalType.TRANSFORMED,
          value: { id: procIdA, output: 'hijack' },
          timestamp: Date.now(),
        } satisfies Signal,
        bubbles: true,
      }),
    );
    await flushMicrotasks(10);
    assert.equal(events.filter((e) => e.property === SignalType.WRITE).length, 0);

    // owner-a resolves pipeA's item -> succeeds!
    sharedTarget.dispatchEvent(
      new CustomEvent(SignalType.TRANSFORMED, {
        detail: {
          source: 'owner-a',
          property: SignalType.TRANSFORMED,
          value: { id: procIdA, skip: true },
          timestamp: Date.now(),
        } satisfies Signal,
        bubbles: true,
      }),
    );
    await waitUntil(() => events.some((e) => e.property === SignalType.DRAINED));
    const drained = events.filter((e) => e.property === SignalType.DRAINED);
    assert.equal(drained.length, 1);
    assert.equal(drained[0]?.source, 'owner-a:offscreen-stream-pipeline');
  } finally {
    pipeA.denervate();
    pipeB.denervate();
    sharedTarget.removeEventListener('*', listener);
  }
});

test('denervate() cancels active watchdog timers and supports clean re-innervation', async () => {
  const { target, pipeline, signals, emit } = createBusHarness();
  emit(SignalType.CONFIGURE, { transformTimeoutMs: 60_000, writeTimeoutMs: 60_000 });
  emit(SignalType.ENQUEUE, { item: 'pending-before-denervate' });

  await waitUntil(() => signals.some((s) => s.property === SignalType.PROCESS));
  pipeline.denervate();

  // Re-innervation creates a fresh clean runtime with configured=false, paused=false.
  pipeline.innervate(target);
  emit(SignalType.ENQUEUE, { item: 'after-reinnervate' });
  await waitUntil(() => signals.filter((s) => s.property === SignalType.PROCESS).length === 2);

  const secondProc = signals
    .filter((s) => s.property === SignalType.PROCESS)
    .map((s) => s.value as StreamPipelineProcessEvent)[1]!;
  assert.equal(secondProc.item, 'after-reinnervate');
  pipeline.denervate();
});
