import assert from 'node:assert/strict';
import test from 'node:test';
import { z } from 'zod';
import { MAX_STRING_FIELD_CHARS, SignalType } from '../src/constants.mts';
import { OffscreenStreamTransformer } from '../src/engine/offscreen.mts';
import type {
  StreamFieldChunk,
  StreamTransformerCompletedResult,
  StreamTransformerFieldsResult,
  StreamTransformerGatedResult,
  StreamTransformerItemResult,
  StreamTransformerTransformedResult,
} from '../src/types.mts';

function createDelayedChunkStream(chunks: string[], delayMs = 4): ReadableStream<string> {
  return new ReadableStream<string>({
    async start(controller): Promise<void> {
      for (const chunk of chunks) {
        controller.enqueue(chunk);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
      controller.close();
    },
  });
}

async function readStreamItems<T>(stream: ReadableStream<T>): Promise<T[]> {
  const reader = stream.getReader();
  const items: T[] = [];
  let reading = true;
  while (reading) {
    const { done, value } = await reader.read();
    if (done) {
      reading = false;
    } else {
      items.push(value);
    }
  }
  return items;
}

function dispatchSignal(bus: EventTarget, source: string, property: string, value: unknown): void {
  bus.dispatchEvent(
    new CustomEvent(property, {
      detail: { source, property, value },
    }),
  );
}

test('Zod v4 JSON Schema: streams scalar before string finishes, normalizes null-like values only on nullable fields, and emits fields', async () => {
  const bus = new EventTarget();
  const transformedEvents: StreamTransformerTransformedResult[] = [];
  const fieldsEvents: StreamTransformerFieldsResult[] = [];
  bus.addEventListener(SignalType.TRANSFORMED, (event) => {
    transformedEvents.push((event as CustomEvent).detail.value);
  });
  bus.addEventListener(SignalType.FIELDS, (event) => {
    fieldsEvents.push((event as CustomEvent).detail.value);
  });

  const capability = new OffscreenStreamTransformer('owner-a:offscreen-stream-transformer');
  capability.innervate(bus);

  const zodSchema = z.object({
    brain: z.boolean(),
    speech: z.string(),
    brainAim: z.string().nullable(),
    pipMode: z.enum(['compact', 'expand']).nullable(),
  });
  const jsonSchema = z.toJSONSchema(zodSchema) as Record<string, unknown>;

  let controller!: ReadableStreamDefaultController<string>;
  const stream = new ReadableStream<string>({
    start(ctrl): void {
      controller = ctrl;
    },
  });

  dispatchSignal(bus, 'owner-a', SignalType.TRANSFORM, {
    stream,
    schema: jsonSchema,
    streamId: 'zod-turn-1',
  });

  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(transformedEvents.length, 1);

  const reader = transformedEvents[0].stream.getReader();
  controller.enqueue('{"brain": true, "speech": "Hola ');
  const firstRead = await reader.read();
  assert.equal(firstRead.done, false);
  assert.deepEqual(firstRead.value, { key: 'brain', value: true, done: true });

  const secondRead = await reader.read();
  assert.equal(secondRead.done, false);
  assert.deepEqual(secondRead.value, { key: 'speech', delta: 'Hola ', done: false });

  controller.enqueue('mundo", "brainAim": "none", "pipMode": "null"}');
  controller.close();

  const remaining: StreamFieldChunk[] = [];
  let reading = true;
  while (reading) {
    const step = await reader.read();
    if (step.done) {
      reading = false;
    } else {
      remaining.push(step.value);
    }
  }

  assert.ok(
    remaining.some((item) => item.key === 'speech' && item.delta === 'mundo' && !item.done),
  );
  assert.ok(
    remaining.some((item) => item.key === 'speech' && item.value === 'Hola mundo' && item.done),
  );
  assert.ok(
    remaining.some((item) => item.key === 'brainAim' && item.value === null && item.done),
  );
  assert.ok(
    remaining.some((item) => item.key === 'pipMode' && item.value === null && item.done),
  );

  await new Promise((resolve) => setTimeout(resolve, 15));
  assert.equal(fieldsEvents.length, 1);
  assert.equal(fieldsEvents[0].streamId, 'zod-turn-1');
  assert.deepEqual(fieldsEvents[0].fields, {
    brain: true,
    speech: 'Hola mundo',
    brainAim: null,
    pipMode: null,
  });

  capability.denervate();
});

test('Domain-agnostic arbitrary non-Nhiko schema: title, score, tags[]', async () => {
  const bus = new EventTarget();
  const transformedEvents: StreamTransformerTransformedResult[] = [];
  const fieldsEvents: StreamTransformerFieldsResult[] = [];
  bus.addEventListener(SignalType.TRANSFORMED, (event) => {
    transformedEvents.push((event as CustomEvent).detail.value);
  });
  bus.addEventListener(SignalType.FIELDS, (event) => {
    fieldsEvents.push((event as CustomEvent).detail.value);
  });

  const capability = new OffscreenStreamTransformer();
  capability.innervate(bus);

  const arbitrarySchema = z.toJSONSchema(
    z.object({
      title: z.string(),
      score: z.number(),
      tags: z.array(z.string()),
    }),
  ) as Record<string, unknown>;

  const stream = createDelayedChunkStream([
    '{"title": "Alpine ',
    'Peak", "score": 98.5, ',
    '"tags": ["snow", "ridge"], "ignoredExtra": "skip-me"}',
  ]);

  dispatchSignal(bus, 'caller', SignalType.TRANSFORM, {
    stream,
    schema: arbitrarySchema,
    streamId: 'arb-1',
  });

  await new Promise((resolve) => setTimeout(resolve, 10));
  const chunks = await readStreamItems(transformedEvents[0].stream);
  assert.deepEqual(chunks, [
    { key: 'title', delta: 'Alpine ', done: false },
    { key: 'title', delta: 'Peak', done: false },
    { key: 'title', value: 'Alpine Peak', done: true },
    { key: 'score', value: 98.5, done: true },
    { key: 'tags', item: 'snow', index: 0, done: false },
    { key: 'tags', item: 'ridge', index: 1, done: false },
    { key: 'tags', value: ['snow', 'ridge'], done: true },
  ]);

  await new Promise((resolve) => setTimeout(resolve, 15));
  assert.equal(fieldsEvents.length, 1);
  assert.deepEqual(fieldsEvents[0].fields, {
    title: 'Alpine Peak',
    score: 98.5,
    tags: ['snow', 'ridge'],
  });

  capability.denervate();
});

test('Preserves CJK/Japanese, guards leaked JSON keys, aborts repetition loops, and completes on root brace', async () => {
  const bus = new EventTarget();
  const transformedEvents: StreamTransformerTransformedResult[] = [];
  const fieldsEvents: StreamTransformerFieldsResult[] = [];
  bus.addEventListener(SignalType.TRANSFORMED, (event) => {
    transformedEvents.push((event as CustomEvent).detail.value);
  });
  bus.addEventListener(SignalType.FIELDS, (event) => {
    fieldsEvents.push((event as CustomEvent).detail.value);
  });

  const capability = new OffscreenStreamTransformer();
  capability.innervate(bus);

  // 1. CJK + leaked key guard + root completion
  const leakedStream = createDelayedChunkStream([
    '{"speech": "こんにちは',
    '世界\\n"brain": true',
  ]);
  dispatchSignal(bus, 'caller', SignalType.TRANSFORM, {
    stream: leakedStream,
    streamId: 'cjk-leak',
  });
  await new Promise((resolve) => setTimeout(resolve, 10));
  const leakedChunks = await readStreamItems(transformedEvents[0].stream);
  const doneSpeech = leakedChunks.find((item) => item.key === 'speech' && item.done);
  assert.equal(doneSpeech?.value, 'こんにちは世界');

  // 2. Inline repetition loop abort
  const repeatedPhrase = 'Este piso es muy luminoso. ';
  const loopStream = createDelayedChunkStream([
    `{"speech": "${repeatedPhrase}${repeatedPhrase}${repeatedPhrase}extra"`,
    ', "brain": true}',
  ]);
  dispatchSignal(bus, 'caller', SignalType.TRANSFORM, {
    stream: loopStream,
    streamId: 'loop-abort',
  });
  await new Promise((resolve) => setTimeout(resolve, 10));
  const loopChunks = await readStreamItems(transformedEvents[1].stream);
  const loopDone = loopChunks.find((item) => item.key === 'speech' && item.done);
  assert.ok(loopDone);
  assert.equal(
    String(loopDone.value).includes('extra'),
    false,
    'Repetition loop abort should terminate before trailing extra tokens',
  );

  // 3. Fields appearing after speech still complete cleanly at root brace
  const trailingFieldsStream = createDelayedChunkStream([
    '{"speech": "Voy a buscarlo"',
    ', "brain": true, "brainAim": "buscar piso"}',
  ]);
  dispatchSignal(bus, 'caller', SignalType.TRANSFORM, {
    stream: trailingFieldsStream,
    streamId: 'trailing-fields',
  });
  await new Promise((resolve) => setTimeout(resolve, 10));
  const trailingChunks = await readStreamItems(transformedEvents[2].stream);
  assert.ok(trailingChunks.some((item) => item.key === 'brain' && item.value === true && item.done));
  assert.ok(
    trailingChunks.some(
      (item) => item.key === 'brainAim' && item.value === 'buscar piso' && item.done,
    ),
  );

  await new Promise((resolve) => setTimeout(resolve, 15));
  const lastFields = fieldsEvents[fieldsEvents.length - 1];
  assert.deepEqual(lastFields.fields, {
    speech: 'Voy a buscarlo',
    brain: true,
    brainAim: 'buscar piso',
  });

  capability.denervate();
});

test('Plain-text fallback (schema omitted -> key "text", isFallback: true) flows through gate({ key: "speech" })', async () => {
  const bus = new EventTarget();
  const transformedEvents: StreamTransformerTransformedResult[] = [];
  const gatedEvents: StreamTransformerGatedResult[] = [];
  const completedEvents: StreamTransformerCompletedResult[] = [];
  bus.addEventListener(SignalType.TRANSFORMED, (event) => {
    transformedEvents.push((event as CustomEvent).detail.value);
  });
  bus.addEventListener(SignalType.GATED, (event) => {
    gatedEvents.push((event as CustomEvent).detail.value);
  });
  bus.addEventListener(SignalType.COMPLETED, (event) => {
    completedEvents.push((event as CustomEvent).detail.value);
  });

  const capability = new OffscreenStreamTransformer();
  capability.innervate(bus);

  const plainStream = createDelayedChunkStream(['Claro, ', 'te ayudo ahora.']);
  dispatchSignal(bus, 'caller', SignalType.TRANSFORM, {
    stream: plainStream,
    streamId: 'plain-1',
  });

  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(transformedEvents.length, 1);

  dispatchSignal(bus, 'caller', SignalType.GATE, {
    stream: transformedEvents[0].stream,
    key: 'speech',
    streamId: 'gate-plain-1',
  });

  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(gatedEvents.length, 1);
  const spokenChunks = await readStreamItems(gatedEvents[0].stream);
  assert.deepEqual(spokenChunks, ['Claro, ', 'te ayudo ahora.']);

  await new Promise((resolve) => setTimeout(resolve, 15));
  assert.equal(completedEvents.length, 1);
  assert.equal(completedEvents[0].text, 'Claro, te ayudo ahora.');
  assert.equal(completedEvents[0].fields?.text, 'Claro, te ayudo ahora.');

  capability.denervate();
});

test('emitFields: false streams live StreamFieldChunks while suppressing stream-transformer.fields', async () => {
  const bus = new EventTarget();
  const transformedEvents: StreamTransformerTransformedResult[] = [];
  const fieldsEvents: StreamTransformerFieldsResult[] = [];
  bus.addEventListener(SignalType.TRANSFORMED, (event) => {
    transformedEvents.push((event as CustomEvent).detail.value);
  });
  bus.addEventListener(SignalType.FIELDS, (event) => {
    fieldsEvents.push((event as CustomEvent).detail.value);
  });

  const capability = new OffscreenStreamTransformer();
  capability.innervate(bus);

  const stream = createDelayedChunkStream(['{"speech": "Solo streaming", "brain": false}']);
  dispatchSignal(bus, 'caller', SignalType.TRANSFORM, {
    stream,
    emitFields: false,
    streamId: 'no-fields-1',
  });

  await new Promise((resolve) => setTimeout(resolve, 10));
  const chunks = await readStreamItems(transformedEvents[0].stream);
  assert.deepEqual(chunks, [
    { key: 'speech', delta: 'Solo streaming', done: false },
    { key: 'speech', value: 'Solo streaming', done: true },
    { key: 'brain', value: false, done: true },
  ]);

  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(fieldsEvents.length, 0);

  capability.denervate();
});

test('gate({ key: "speech" }) projects only speech deltas with { text, fields }, and drop suppresses completed', async () => {
  const bus = new EventTarget();
  const transformedEvents: StreamTransformerTransformedResult[] = [];
  const gatedEvents: StreamTransformerGatedResult[] = [];
  const completedEvents: StreamTransformerCompletedResult[] = [];
  bus.addEventListener(SignalType.TRANSFORMED, (event) => {
    transformedEvents.push((event as CustomEvent).detail.value);
  });
  bus.addEventListener(SignalType.GATED, (event) => {
    gatedEvents.push((event as CustomEvent).detail.value);
  });
  bus.addEventListener(SignalType.COMPLETED, (event) => {
    completedEvents.push((event as CustomEvent).detail.value);
  });

  const capA = new OffscreenStreamTransformer('offscreen-prefrontal:offscreen-stream-transformer');
  const capB = new OffscreenStreamTransformer('offscreen-llm:offscreen-stream-transformer');
  capA.innervate(bus);
  capB.innervate(bus);

  // 1. Clean flush emits speech-only string chunks + { text, fields }
  const s1 = createDelayedChunkStream([
    '{"title": "Ignored", "speech": "Buenas ',
    'tardes", "brain": true}',
  ]);
  dispatchSignal(bus, 'offscreen-prefrontal', SignalType.TRANSFORM, {
    stream: s1,
    streamId: 't-clean',
  });
  await new Promise((resolve) => setTimeout(resolve, 10));
  dispatchSignal(bus, 'offscreen-prefrontal', SignalType.GATE, {
    stream: transformedEvents[0].stream,
    key: 'speech',
    streamId: 'g-clean',
  });
  await new Promise((resolve) => setTimeout(resolve, 10));
  const gatedTexts = await readStreamItems(gatedEvents[0].stream);
  assert.deepEqual(gatedTexts, ['Buenas ', 'tardes']);

  await new Promise((resolve) => setTimeout(resolve, 15));
  assert.equal(completedEvents.length, 1);
  assert.equal(completedEvents[0].streamId, 'g-clean');
  assert.equal(completedEvents[0].text, 'Buenas tardes');
  assert.deepEqual(completedEvents[0].fields, {
    title: 'Ignored',
    speech: 'Buenas tardes',
    brain: true,
  });

  // 2. Drop ignores wrong owner, then drops matching gate and suppresses completed
  let ctrl2!: ReadableStreamDefaultController<string>;
  const s2 = new ReadableStream<string>({
    start(ctrl): void {
      ctrl2 = ctrl;
    },
  });
  dispatchSignal(bus, 'offscreen-prefrontal', SignalType.TRANSFORM, {
    stream: s2,
    streamId: 't-drop',
  });
  await new Promise((resolve) => setTimeout(resolve, 10));
  dispatchSignal(bus, 'offscreen-prefrontal', SignalType.GATE, {
    stream: transformedEvents[1].stream,
    key: 'speech',
    streamId: 'g-drop',
  });
  await new Promise((resolve) => setTimeout(resolve, 10));

  const reader = gatedEvents[1].stream.getReader();
  ctrl2.enqueue('{"speech": "Primera parte');
  const first = await reader.read();
  assert.equal(first.done, false);
  assert.equal(first.value, 'Primera parte');
  dispatchSignal(bus, 'offscreen-llm', SignalType.DROP, { streamId: 'g-drop' }); // wrong owner
  dispatchSignal(bus, 'offscreen-prefrontal', SignalType.DROP, { streamId: 'g-drop' }); // matching owner
  ctrl2.enqueue(' segunda parte"}');
  ctrl2.close();

  const tailChunks: string[] = [];
  let draining = true;
  while (draining) {
    const step = await reader.read();
    if (step.done) {
      draining = false;
    } else {
      tailChunks.push(step.value);
    }
  }
  assert.deepEqual(tailChunks, []);
  await new Promise((resolve) => setTimeout(resolve, 15));
  assert.equal(completedEvents.length, 1);

  capA.denervate();
  capB.denervate();
});

test('Empty {} JSON and empty stream emit fields: {} when emitFields is true (and suppress when false)', async () => {
  const bus = new EventTarget();
  const fieldsEvents: StreamTransformerFieldsResult[] = [];
  bus.addEventListener(SignalType.FIELDS, (event) => {
    fieldsEvents.push((event as CustomEvent).detail.value);
  });

  const capability = new OffscreenStreamTransformer();
  capability.innervate(bus);

  dispatchSignal(bus, 'caller', SignalType.TRANSFORM, {
    stream: createDelayedChunkStream(['{}']),
    streamId: 'empty-json-true',
    emitFields: true,
  });
  await new Promise((resolve) => setTimeout(resolve, 25));

  dispatchSignal(bus, 'caller', SignalType.TRANSFORM, {
    stream: createDelayedChunkStream(['   ']),
    streamId: 'empty-text-true',
  });
  await new Promise((resolve) => setTimeout(resolve, 25));

  dispatchSignal(bus, 'caller', SignalType.TRANSFORM, {
    stream: createDelayedChunkStream(['{}']),
    streamId: 'empty-json-false',
    emitFields: false,
  });
  await new Promise((resolve) => setTimeout(resolve, 25));

  assert.equal(fieldsEvents.length, 2);
  assert.equal(fieldsEvents[0].streamId, 'empty-json-true');
  assert.deepEqual(fieldsEvents[0].fields, {});
  assert.equal(fieldsEvents[1].streamId, 'empty-text-true');
  assert.deepEqual(fieldsEvents[1].fields, {});

  capability.denervate();
});

test('String field exceeding MAX_STRING_FIELD_CHARS without repetition loop caps cleanly and still parses trailing scalar + object-array fields', async () => {
  const bus = new EventTarget();
  const transformedEvents: StreamTransformerTransformedResult[] = [];
  const fieldsEvents: StreamTransformerFieldsResult[] = [];
  bus.addEventListener(SignalType.TRANSFORMED, (event) => {
    transformedEvents.push((event as CustomEvent).detail.value);
  });
  bus.addEventListener(SignalType.FIELDS, (event) => {
    fieldsEvents.push((event as CustomEvent).detail.value);
  });

  const capability = new OffscreenStreamTransformer();
  capability.innervate(bus);

  const schema = z.toJSONSchema(
    z.object({
      speech: z.string(),
      goalStatus: z.enum(['achieved', 'in_progress']),
      nextActions: z.array(
        z.object({
          tool: z.string(),
          args: z.record(z.string(), z.unknown()),
        }),
      ),
      elements: z.array(z.object({ id: z.string(), label: z.string() })),
    }),
  ) as Record<string, unknown>;

  let longNonRepeating = '';
  for (let idx = 0; idx < 150; idx += 1) {
    longNonRepeating += `Item_${idx}: price=${1000 + idx}eur. `;
  }
  assert.ok(longNonRepeating.length > MAX_STRING_FIELD_CHARS + 300);

  const payloadJson = JSON.stringify({
    speech: longNonRepeating,
    goalStatus: 'achieved',
    nextActions: [{ tool: 'page.scroll', args: { direction: 'down' } }],
    elements: [
      { id: 'e1', label: 'Balcony' },
      { id: 'e2', label: 'Kitchen' },
    ],
  });

  const mid = Math.floor(payloadJson.length / 2);
  dispatchSignal(bus, 'caller', SignalType.TRANSFORM, {
    stream: createDelayedChunkStream([payloadJson.slice(0, mid), payloadJson.slice(mid)]),
    schema,
    streamId: 'capped-non-loop',
  });

  await new Promise((resolve) => setTimeout(resolve, 10));
  const chunks = await readStreamItems(transformedEvents[0].stream);
  const doneSpeech = chunks.find((item) => item.key === 'speech' && item.done);
  assert.ok(doneSpeech);
  assert.equal(String(doneSpeech.value).length, MAX_STRING_FIELD_CHARS);

  await new Promise((resolve) => setTimeout(resolve, 25));
  assert.equal(fieldsEvents.length, 1);
  assert.equal(String(fieldsEvents[0].fields.speech).length, MAX_STRING_FIELD_CHARS);
  assert.equal(fieldsEvents[0].fields.goalStatus, 'achieved');
  assert.deepEqual(fieldsEvents[0].fields.nextActions, [
    { tool: 'page.scroll', args: { direction: 'down' } },
  ]);
  assert.deepEqual(fieldsEvents[0].fields.elements, [
    { id: 'e1', label: 'Balcony' },
    { id: 'e2', label: 'Kitchen' },
  ]);

  capability.denervate();
});

test('Two JSON array items closing in a single chunk emit stream-transformer.item in order before stream-transformer.fields without reading fieldStream', async () => {
  const bus = new EventTarget();
  const timeline: string[] = [];
  const itemEvents: StreamTransformerItemResult[] = [];
  const fieldsEvents: StreamTransformerFieldsResult[] = [];
  const transformedEvents: StreamTransformerTransformedResult[] = [];
  bus.addEventListener(SignalType.TRANSFORMED, (event) => {
    transformedEvents.push((event as CustomEvent).detail.value);
  });
  bus.addEventListener(SignalType.ITEM, (event) => {
    const item = (event as CustomEvent).detail.value as StreamTransformerItemResult;
    itemEvents.push(item);
    timeline.push(`item:${item.key}:${item.index}`);
  });
  bus.addEventListener(SignalType.FIELDS, (event) => {
    fieldsEvents.push((event as CustomEvent).detail.value);
    timeline.push('fields');
  });

  const capability = new OffscreenStreamTransformer();
  capability.innervate(bus);

  const schema = z.toJSONSchema(
    z.object({
      nextActions: z.array(
        z.object({
          tool: z.string(),
          argsJson: z.string(),
        }),
      ),
      elements: z.array(z.string()),
    }),
  ) as Record<string, unknown>;

  const stream = createDelayedChunkStream([
    '{"nextActions":[{"tool":"page.scroll","argsJson":"{}"},{"tool":"page.click_at","argsJson":"{\\"eid\\":\\"e2\\"}"}],"elements":["one","two"],"ignored":[1,2]}',
  ]);

  dispatchSignal(bus, 'caller', SignalType.TRANSFORM, {
    stream,
    schema,
    streamId: 'single-chunk-items',
    emitItemKeys: ['nextActions'],
  });

  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.equal(transformedEvents.length, 1);
  assert.deepEqual(timeline, ['item:nextActions:0', 'item:nextActions:1', 'fields']);
  assert.equal(itemEvents.length, 2);
  assert.deepEqual(itemEvents[0].item, { tool: 'page.scroll', argsJson: '{}' });
  assert.equal(itemEvents[0].index, 0);
  assert.equal(itemEvents[0].streamId, 'single-chunk-items');
  assert.deepEqual(itemEvents[1].item, { tool: 'page.click_at', argsJson: '{"eid":"e2"}' });
  assert.equal(itemEvents[1].index, 1);

  assert.equal(fieldsEvents.length, 1);
  assert.deepEqual(fieldsEvents[0].fields, {
    nextActions: [
      { tool: 'page.scroll', argsJson: '{}' },
      { tool: 'page.click_at', argsJson: '{"eid":"e2"}' },
    ],
    elements: ['one', 'two'],
  });

  const chunks = await readStreamItems(transformedEvents[0].stream);
  assert.deepEqual(chunks, [
    { key: 'nextActions', item: { tool: 'page.scroll', argsJson: '{}' }, index: 0, done: false },
    {
      key: 'nextActions',
      item: { tool: 'page.click_at', argsJson: '{"eid":"e2"}' },
      index: 1,
      done: false,
    },
    {
      key: 'nextActions',
      value: [
        { tool: 'page.scroll', argsJson: '{}' },
        { tool: 'page.click_at', argsJson: '{"eid":"e2"}' },
      ],
      done: true,
    },
    { key: 'elements', item: 'one', index: 0, done: false },
    { key: 'elements', item: 'two', index: 1, done: false },
    { key: 'elements', value: ['one', 'two'], done: true },
  ]);

  capability.denervate();
});

test('Two identical sequential array items in the same millisecond preserve distinct index 0 and 1 without isValueEqual suppression', async () => {
  const originalDateNow = Date.now;
  Date.now = () => 1700000000000;
  const capability = new OffscreenStreamTransformer();
  try {
    const bus = new EventTarget();
    const itemEvents: StreamTransformerItemResult[] = [];
    const fieldsEvents: StreamTransformerFieldsResult[] = [];
    bus.addEventListener(SignalType.ITEM, (event) => {
      itemEvents.push((event as CustomEvent).detail.value);
    });
    bus.addEventListener(SignalType.FIELDS, (event) => {
      fieldsEvents.push((event as CustomEvent).detail.value);
    });

    capability.innervate(bus);

    const stream = createDelayedChunkStream([
      '{"steps":[{"tool":"page.scroll","argsJson":"{\\"direction\\":\\"down\\"}"},{"tool":"page.scroll","argsJson":"{\\"direction\\":\\"down\\"}"}]}',
    ]);

    dispatchSignal(bus, 'caller', SignalType.TRANSFORM, {
      stream,
      streamId: 'same-ms-identical',
      emitItemKeys: ['steps'],
    });

    await new Promise((resolve) => setTimeout(resolve, 25));
    assert.equal(itemEvents.length, 2);
    assert.equal(itemEvents[0].index, 0);
    assert.equal(itemEvents[0].timestamp, 1700000000000);
    assert.deepEqual(itemEvents[0].item, {
      tool: 'page.scroll',
      argsJson: '{"direction":"down"}',
    });
    assert.equal(itemEvents[1].index, 1);
    assert.equal(itemEvents[1].timestamp, 1700000000000);
    assert.deepEqual(itemEvents[1].item, {
      tool: 'page.scroll',
      argsJson: '{"direction":"down"}',
    });
    assert.equal(fieldsEvents.length, 1);
    assert.equal((fieldsEvents[0].fields.steps as unknown[]).length, 2);
  } finally {
    Date.now = originalDateNow;
    capability.denervate();
  }
});

test('Escaped quotes and braces inside nested JSON string values inside array objects never corrupt depth across chunk boundaries', async () => {
  const bus = new EventTarget();
  const itemEvents: StreamTransformerItemResult[] = [];
  const fieldsEvents: StreamTransformerFieldsResult[] = [];
  bus.addEventListener(SignalType.ITEM, (event) => {
    itemEvents.push((event as CustomEvent).detail.value);
  });
  bus.addEventListener(SignalType.FIELDS, (event) => {
    fieldsEvents.push((event as CustomEvent).detail.value);
  });

  const capability = new OffscreenStreamTransformer();
  capability.innervate(bus);

  const payload = JSON.stringify({
    nextActions: [
      {
        tool: 'page.fill_at',
        argsJson: JSON.stringify({ query: 'braces } ] { [ "quoted" \\ backslash' }),
      },
      {
        tool: 'page.click_at',
        argsJson: JSON.stringify({ eid: 'btn-1' }),
      },
    ],
  });

  const splitA = payload.indexOf('quoted') - 2;
  const splitB = payload.indexOf('backslash') + 4;
  const stream = createDelayedChunkStream([
    payload.slice(0, splitA),
    payload.slice(splitA, splitB),
    payload.slice(splitB),
  ]);

  dispatchSignal(bus, 'caller', SignalType.TRANSFORM, {
    stream,
    streamId: 'escaped-braces',
    emitItemKeys: ['nextActions'],
  });

  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.equal(itemEvents.length, 2);
  assert.deepEqual(itemEvents[0].item, {
    tool: 'page.fill_at',
    argsJson: JSON.stringify({ query: 'braces } ] { [ "quoted" \\ backslash' }),
  });
  assert.equal(itemEvents[0].index, 0);
  assert.deepEqual(itemEvents[1].item, {
    tool: 'page.click_at',
    argsJson: JSON.stringify({ eid: 'btn-1' }),
  });
  assert.equal(itemEvents[1].index, 1);

  assert.equal(fieldsEvents.length, 1);
  assert.deepEqual(fieldsEvents[0].fields, JSON.parse(payload));

  capability.denervate();
});

test('Empty [] array emits zero item events, resolves [], and emits { key, value: [], done: true } on fieldStream', async () => {
  const bus = new EventTarget();
  const transformedEvents: StreamTransformerTransformedResult[] = [];
  const itemEvents: StreamTransformerItemResult[] = [];
  const fieldsEvents: StreamTransformerFieldsResult[] = [];
  bus.addEventListener(SignalType.TRANSFORMED, (event) => {
    transformedEvents.push((event as CustomEvent).detail.value);
  });
  bus.addEventListener(SignalType.ITEM, (event) => {
    itemEvents.push((event as CustomEvent).detail.value);
  });
  bus.addEventListener(SignalType.FIELDS, (event) => {
    fieldsEvents.push((event as CustomEvent).detail.value);
  });

  const capability = new OffscreenStreamTransformer();
  capability.innervate(bus);

  const stream = createDelayedChunkStream(['{"nextActions": [  \n ], "goalStatus": "achieved"}']);
  dispatchSignal(bus, 'caller', SignalType.TRANSFORM, {
    stream,
    streamId: 'empty-array',
    emitItemKeys: ['nextActions'],
  });

  await new Promise((resolve) => setTimeout(resolve, 10));
  const chunks = await readStreamItems(transformedEvents[0].stream);
  assert.deepEqual(chunks, [
    { key: 'nextActions', value: [], done: true },
    { key: 'goalStatus', delta: 'achieved', done: false },
    { key: 'goalStatus', value: 'achieved', done: true },
  ]);

  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(itemEvents.length, 0);
  assert.equal(fieldsEvents.length, 1);
  assert.deepEqual(fieldsEvents[0].fields, {
    nextActions: [],
    goalStatus: 'achieved',
  });

  capability.denervate();
});

test('Malformed array element skips bad item without crashing and emits valid neighbors in order', async () => {
  const bus = new EventTarget();
  const transformedEvents: StreamTransformerTransformedResult[] = [];
  const itemEvents: StreamTransformerItemResult[] = [];
  const fieldsEvents: StreamTransformerFieldsResult[] = [];
  bus.addEventListener(SignalType.TRANSFORMED, (event) => {
    transformedEvents.push((event as CustomEvent).detail.value);
  });
  bus.addEventListener(SignalType.ITEM, (event) => {
    itemEvents.push((event as CustomEvent).detail.value);
  });
  bus.addEventListener(SignalType.FIELDS, (event) => {
    fieldsEvents.push((event as CustomEvent).detail.value);
  });

  const capability = new OffscreenStreamTransformer();
  capability.innervate(bus);

  const stream = createDelayedChunkStream([
    '{"nextActions": [{"tool": "first"}, {malformed}, bad_primitive, {"tool": "second"}]}',
  ]);
  dispatchSignal(bus, 'caller', SignalType.TRANSFORM, {
    stream,
    streamId: 'malformed-resilience',
    emitItemKeys: ['nextActions'],
  });

  await new Promise((resolve) => setTimeout(resolve, 10));
  const chunks = await readStreamItems(transformedEvents[0].stream);
  assert.deepEqual(chunks, [
    { key: 'nextActions', item: { tool: 'first' }, index: 0, done: false },
    { key: 'nextActions', item: { tool: 'second' }, index: 1, done: false },
    { key: 'nextActions', value: [{ tool: 'first' }, { tool: 'second' }], done: true },
  ]);

  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(itemEvents.length, 2);
  assert.deepEqual(itemEvents[0].item, { tool: 'first' });
  assert.equal(itemEvents[0].index, 0);
  assert.deepEqual(itemEvents[1].item, { tool: 'second' });
  assert.equal(itemEvents[1].index, 1);
  assert.equal(fieldsEvents.length, 1);
  assert.deepEqual(fieldsEvents[0].fields.nextActions, [{ tool: 'first' }, { tool: 'second' }]);

  capability.denervate();
});

test('Superseded streamId mid-stream drops stale stream-transformer.item and stream-transformer.fields events', async () => {
  const bus = new EventTarget();
  const itemEvents: StreamTransformerItemResult[] = [];
  const fieldsEvents: StreamTransformerFieldsResult[] = [];
  bus.addEventListener(SignalType.ITEM, (event) => {
    itemEvents.push((event as CustomEvent).detail.value);
  });
  bus.addEventListener(SignalType.FIELDS, (event) => {
    fieldsEvents.push((event as CustomEvent).detail.value);
  });

  const capability = new OffscreenStreamTransformer();
  capability.innervate(bus);

  let ctrl1!: ReadableStreamDefaultController<string>;
  const stream1 = new ReadableStream<string>({
    start(ctrl): void {
      ctrl1 = ctrl;
    },
  });

  dispatchSignal(bus, 'caller', SignalType.TRANSFORM, {
    stream: stream1,
    streamId: 'stream-1',
    emitItemKeys: ['nextActions'],
  });
  await new Promise((resolve) => setTimeout(resolve, 10));

  ctrl1.enqueue('{"nextActions":[{"tool":"s1-item-0"}');
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(itemEvents.length, 1);
  assert.equal(itemEvents[0].streamId, 'stream-1');

  const stream2 = createDelayedChunkStream(['{"nextActions":[{"tool":"s2-item-0"}]}']);
  dispatchSignal(bus, 'caller', SignalType.TRANSFORM, {
    stream: stream2,
    streamId: 'stream-2',
    emitItemKeys: ['nextActions'],
  });

  ctrl1.enqueue(',{"tool":"s1-stale-item"}]}');
  ctrl1.close();

  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.equal(
    itemEvents.some((evt) => evt.streamId === 'stream-1' && evt.index === 1),
    false,
    'Stale item from superseded stream-1 must be dropped',
  );
  assert.equal(
    itemEvents.some((evt) => evt.streamId === 'stream-2' && evt.index === 0),
    true,
    'Active stream-2 item must be emitted',
  );
  assert.equal(fieldsEvents.length, 1);
  assert.equal(fieldsEvents[0].streamId, 'stream-2');
  assert.deepEqual(fieldsEvents[0].fields.nextActions, [{ tool: 's2-item-0' }]);

  capability.denervate();
});

test('Gate ignores array item chunks cleanly while forwarding speech deltas and recording final array fields', async () => {
  const bus = new EventTarget();
  const transformedEvents: StreamTransformerTransformedResult[] = [];
  const gatedEvents: StreamTransformerGatedResult[] = [];
  const completedEvents: StreamTransformerCompletedResult[] = [];
  bus.addEventListener(SignalType.TRANSFORMED, (event) => {
    transformedEvents.push((event as CustomEvent).detail.value);
  });
  bus.addEventListener(SignalType.GATED, (event) => {
    gatedEvents.push((event as CustomEvent).detail.value);
  });
  bus.addEventListener(SignalType.COMPLETED, (event) => {
    completedEvents.push((event as CustomEvent).detail.value);
  });

  const capability = new OffscreenStreamTransformer();
  capability.innervate(bus);

  const stream = createDelayedChunkStream([
    '{"speech": "Listo", "tags": ["uno", "dos"]}',
  ]);
  dispatchSignal(bus, 'caller', SignalType.TRANSFORM, {
    stream,
    streamId: 'gate-with-array',
  });
  await new Promise((resolve) => setTimeout(resolve, 10));

  dispatchSignal(bus, 'caller', SignalType.GATE, {
    stream: transformedEvents[0].stream,
    key: 'speech',
    streamId: 'gate-arr-1',
  });
  await new Promise((resolve) => setTimeout(resolve, 10));

  const gatedTexts = await readStreamItems(gatedEvents[0].stream);
  assert.deepEqual(gatedTexts, ['Listo']);

  await new Promise((resolve) => setTimeout(resolve, 15));
  assert.equal(completedEvents.length, 1);
  assert.equal(completedEvents[0].text, 'Listo');
  assert.deepEqual(completedEvents[0].fields, {
    speech: 'Listo',
    tags: ['uno', 'dos'],
  });

  capability.denervate();
});
