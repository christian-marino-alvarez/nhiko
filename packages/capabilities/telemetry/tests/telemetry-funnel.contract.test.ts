import assert from 'node:assert/strict';
import test from 'node:test';
import {
  TELEMETRY_GA4_EVENTS,
  TELEMETRY_INLINE_PREVIEW_MAX_CHARS,
} from '../src/constants.mts';
import { EngineTelemetry } from '../src/engine/index.mts';
import {
  extractSafeHost,
  mapSignalToGa4Event,
  resetFunnelCursor,
  type FunnelCursor,
} from '../src/funnel-tracker.mts';

test('extractSafeHost strips paths, query params, credentials, and non-http schemes', () => {
  assert.equal(
    extractSafeHost('https://user:pass@www.Idealista.com/buscar/madrid?email=a@b.com#top'),
    'www.idealista.com',
  );
  assert.equal(extractSafeHost('chrome-extension://abc123/index.html'), '');
  assert.equal(extractSafeHost('not-a-url'), '');
  assert.equal(extractSafeHost(undefined), '');
});

test('mapSignalToGa4Event traces a complete request funnel with shared request_id and durations', () => {
  let cursor: FunnelCursor = { activeRequestId: null, requestStartedAt: 0, stepIndex: 0 };

  const step1 = mapSignalToGa4Event(
    { property: 'prefrontal.user-speech-end', value: {}, timestamp: 1_000 },
    cursor,
    true,
  );
  cursor = step1.nextCursor;
  assert.equal(step1.event?.name, TELEMETRY_GA4_EVENTS.REQ_RECEIVED);
  assert.equal(step1.event?.params?.step_index, 1);
  assert.equal(step1.event?.params?.debug_mode, 1);

  const step2 = mapSignalToGa4Event(
    { property: 'brain.turn', value: { turnId: 'turn_42', actionHash: 'grant_1' }, timestamp: 1_200 },
    cursor,
  );
  cursor = step2.nextCursor;
  assert.equal(step2.event?.name, TELEMETRY_GA4_EVENTS.REQ_ROUTED);
  assert.equal(step2.event?.params?.request_id, 'turn_42');
  assert.equal(step2.event?.params?.brain_woken, true);
  assert.equal(step2.event?.params?.has_action_hash, true);
  assert.equal(step2.event?.params?.duration_ms, 200);

  const step3 = mapSignalToGa4Event(
    {
      property: 'task-planner.commit',
      value: {
        taskId: 'turn_42',
        steps: [
          { action: 'search' },
          { action: 'page.click_at' },
        ],
      },
      timestamp: 1_500,
    },
    cursor,
  );
  cursor = step3.nextCursor;
  assert.equal(step3.event?.name, TELEMETRY_GA4_EVENTS.REQ_PLANNED);
  assert.equal(step3.event?.params?.request_id, 'turn_42');
  assert.equal(step3.event?.params?.steps_count, 2);
  assert.equal(step3.event?.params?.tools, 'search,page.click_at');

  const step4 = mapSignalToGa4Event(
    {
      property: 'interaction.page.event',
      value: {
        kind: 'click',
        source: 'assisted',
        url: 'https://www.fotocasa.es/inmueble/123?secret=1',
      },
      timestamp: 2_100,
    },
    cursor,
  );
  cursor = step4.nextCursor;
  assert.equal(step4.event?.name, TELEMETRY_GA4_EVENTS.REQ_STEP_EXECUTED);
  assert.equal(step4.event?.params?.request_id, 'turn_42');
  assert.equal(step4.event?.params?.domain, 'interaction_page');
  assert.equal(step4.event?.params?.tool, 'page_event_click');
  assert.equal(step4.event?.params?.host, 'www.fotocasa.es');

  const step5 = mapSignalToGa4Event(
    {
      property: 'brain.completed',
      value: { requestId: 'turn_42', purpose: 'evaluate_turn', tool: 'page.click_at' },
      timestamp: 2_600,
    },
    cursor,
  );
  cursor = step5.nextCursor;
  assert.equal(step5.event?.name, TELEMETRY_GA4_EVENTS.REQ_COMPLETED);
  assert.equal(step5.event?.params?.request_id, 'turn_42');
  assert.equal(step5.event?.params?.outcome, 'completed');
  assert.equal(step5.event?.params?.duration_ms, 1_600);
  assert.equal(cursor.activeRequestId, null);
  assert.equal(cursor.stepIndex, 0);
});

test('mapSignalToGa4Event resets cursor cleanly on chitchat brain=false and maps confirmations', () => {
  const start = mapSignalToGa4Event(
    { property: 'prefrontal.user-speech-end', value: {}, timestamp: 100 },
    { activeRequestId: null, requestStartedAt: 0, stepIndex: 0 },
  );
  const chitchat = mapSignalToGa4Event(
    { property: 'llm.fields', value: { brain: false, speech: 'Hola' }, timestamp: 250 },
    start.nextCursor,
  );
  assert.equal(chitchat.event?.name, TELEMETRY_GA4_EVENTS.REQ_ROUTED);
  assert.equal(chitchat.event?.params?.brain_woken, false);
  assert.equal(chitchat.nextCursor.activeRequestId, null);

  const confirmReq = mapSignalToGa4Event(
    {
      property: 'task-planner.confirmation-required',
      value: { taskId: 'turn_99', summary: 'delete_user_data (requirements)' },
      timestamp: 500,
    },
    { activeRequestId: 'turn_99', requestStartedAt: 400, stepIndex: 3 },
  );
  assert.equal(confirmReq.event?.name, TELEMETRY_GA4_EVENTS.REQ_CONFIRMATION);
  assert.equal(confirmReq.event?.params?.gate, 'required');
});

test('mapSignalToGa4Event derives brain_woken from unified brainAim/speech schema and ignores non-turn llm.fields', () => {
  const start = mapSignalToGa4Event(
    { property: 'prefrontal.user-speech-end', value: {}, timestamp: 100 },
    resetFunnelCursor(),
  );
  const activeTurn = mapSignalToGa4Event(
    {
      property: 'llm.fields',
      value: {
        brainAim: 'Compare saved listings',
        speech: 'Abro tus pisos guardados.',
        pipMode: 'compact',
      },
      timestamp: 250,
    },
    start.nextCursor,
  );
  assert.equal(activeTurn.event?.name, TELEMETRY_GA4_EVENTS.REQ_ROUTED);
  assert.equal(activeTurn.event?.params?.brain_woken, true);
  assert.equal(activeTurn.nextCursor.activeRequestId, start.nextCursor.activeRequestId);
  assert.equal(activeTurn.nextCursor.stepIndex, 2);

  const chitchatUnified = mapSignalToGa4Event(
    {
      property: 'llm.fields',
      value: { brainAim: null, speech: 'Hola, ¿en qué puedo ayudarte?' },
      timestamp: 400,
    },
    {
      activeRequestId: 'req_prev',
      requestStartedAt: 100,
      stepIndex: 2,
      plannedTaskId: 'task_prev',
    },
  );
  assert.equal(chitchatUnified.event?.name, TELEMETRY_GA4_EVENTS.REQ_ROUTED);
  assert.equal(chitchatUnified.event?.params?.brain_woken, false);
  assert.equal(chitchatUnified.nextCursor.activeRequestId, null);
  assert.equal(chitchatUnified.nextCursor.requestStartedAt, 0);
  assert.equal(chitchatUnified.nextCursor.stepIndex, 0);
  assert.equal(chitchatUnified.nextCursor.plannedTaskId, '');

  const visualFields = mapSignalToGa4Event(
    {
      property: 'llm.fields',
      value: { visualContext: 'Two flats found', goalStatus: 'achieved' },
      timestamp: 450,
    },
    activeTurn.nextCursor,
  );
  assert.equal(visualFields.event, null);
  assert.equal(visualFields.nextCursor.activeRequestId, activeTurn.nextCursor.activeRequestId);
});

test('mapSignalToGa4Event emits nhiko_req_planned once per taskId for streamed task-planner.enqueue and re-arms on new taskId', () => {
  let cursor: FunnelCursor = resetFunnelCursor();

  const received = mapSignalToGa4Event(
    { property: 'prefrontal.user-speech-end', value: {}, timestamp: 1_000 },
    cursor,
  );
  cursor = received.nextCursor;

  const routed = mapSignalToGa4Event(
    { property: 'brain.turn', value: { turnId: 'task_stream_1' }, timestamp: 1_100 },
    cursor,
  );
  cursor = routed.nextCursor;

  const enqueue1 = mapSignalToGa4Event(
    {
      property: 'task-planner.enqueue',
      value: {
        taskId: 'task_stream_1',
        step: { id: 'step_1', action: 'search', args: { query: 'pisos madrid' } },
      },
      timestamp: 1_250,
    },
    cursor,
  );
  cursor = enqueue1.nextCursor;
  assert.equal(enqueue1.event?.name, TELEMETRY_GA4_EVENTS.REQ_PLANNED);
  assert.equal(enqueue1.event?.params?.request_id, 'task_stream_1');
  assert.equal(enqueue1.event?.params?.steps_count, 1);
  assert.equal(enqueue1.event?.params?.tool, 'search');
  assert.equal(enqueue1.event?.params?.tools, 'search');
  assert.equal(enqueue1.event?.params?.duration_ms, 250);
  assert.equal(cursor.plannedTaskId, 'task_stream_1');
  assert.equal(cursor.stepIndex, 3);

  const enqueue2SameTask = mapSignalToGa4Event(
    {
      property: 'task-planner.enqueue',
      value: {
        taskId: 'task_stream_1',
        step: { id: 'step_2', action: 'page.click_at', args: { eid: 'el_5' } },
      },
      timestamp: 1_300,
    },
    cursor,
  );
  cursor = enqueue2SameTask.nextCursor;
  assert.equal(enqueue2SameTask.event, null);
  assert.equal(cursor.plannedTaskId, 'task_stream_1');
  assert.equal(cursor.stepIndex, 3);

  const enqueueNewTask = mapSignalToGa4Event(
    {
      property: 'task-planner.enqueue',
      value: {
        taskId: 'task_stream_2',
        step: { id: 'step_1', action: 'navigate', args: { url: 'https://example.com' } },
      },
      timestamp: 1_450,
    },
    cursor,
  );
  cursor = enqueueNewTask.nextCursor;
  assert.equal(enqueueNewTask.event?.name, TELEMETRY_GA4_EVENTS.REQ_PLANNED);
  assert.equal(enqueueNewTask.event?.params?.request_id, 'task_stream_2');
  assert.equal(enqueueNewTask.event?.params?.steps_count, 1);
  assert.equal(enqueueNewTask.event?.params?.tool, 'navigate');
  assert.equal(enqueueNewTask.event?.params?.tools, 'navigate');
  assert.equal(cursor.plannedTaskId, 'task_stream_2');
  assert.equal(cursor.stepIndex, 4);

  const completed = mapSignalToGa4Event(
    { property: 'brain.completed', value: { requestId: 'task_stream_2' }, timestamp: 1_900 },
    cursor,
  );
  cursor = completed.nextCursor;
  assert.equal(cursor.plannedTaskId, '');

  const enqueueReArmedSameId = mapSignalToGa4Event(
    {
      property: 'task-planner.enqueue',
      value: {
        taskId: 'task_stream_1',
        step: { id: 'step_1', action: 'user_data.save' },
      },
      timestamp: 2_000,
    },
    cursor,
  );
  assert.equal(enqueueReArmedSameId.event?.name, TELEMETRY_GA4_EVENTS.REQ_PLANNED);
  assert.equal(enqueueReArmedSameId.event?.params?.request_id, 'task_stream_1');
  assert.equal(enqueueReArmedSameId.event?.params?.tool, 'user_data.save');
  assert.equal(enqueueReArmedSameId.nextCursor.plannedTaskId, 'task_stream_1');

  const committed = mapSignalToGa4Event(
    {
      property: 'task-planner.commit',
      value: { taskId: 'task_batch_9', steps: [{ action: 'search' }] },
      timestamp: 2_100,
    },
    resetFunnelCursor(),
  );
  assert.equal(committed.nextCursor.plannedTaskId, 'task_batch_9');
  const enqueueAfterCommitSameId = mapSignalToGa4Event(
    {
      property: 'task-planner.enqueue',
      value: { taskId: 'task_batch_9', step: { action: 'search' } },
      timestamp: 2_150,
    },
    committed.nextCursor,
  );
  assert.equal(enqueueAfterCommitSameId.event, null);
});

test('EngineTelemetry logs readable inline previews for model and error signals without leaking sensitive fields', () => {
  const telemetry = new EngineTelemetry('test-telemetry');
  const loggedLines: Array<{ header: string; payload: unknown }> = [];
  const originalConsoleLog = console.log;

  console.log = (...args: unknown[]) => {
    loggedLines.push({
      header: String(args[0] ?? ''),
      payload: args[5],
    });
  };

  try {
    telemetry.innervate();
    const emit = (property: string, value: unknown): void => {
      telemetry.target?.dispatchEvent(
        new CustomEvent('*', {
          detail: {
            source: 'offscreen-test',
            sourceKind: 'UCA',
            property,
            value,
            timestamp: Date.now(),
          },
          bubbles: true,
        }),
      );
    };

    emit('llm.response', { text: '  Hola   mundo\n\tdesde   Gemini  ' });
    emit('llm.fields', {
      brainAim: 'Compare saved listings',
      speech: 'Abro tus pisos guardados.',
      pipMode: 'compact',
    });
    emit('llm.fields', {
      brainAim: null,
      speech: 'Solo conversamos.',
    });
    emit('llm.fields', {
      brain: true,
      brainAim: 'Legacy goal',
      pipMode: 'compact',
      speech: 'Seguimos.',
    });
    emit('llm.item', {
      key: 'actions',
      index: 0,
      item: {
        tool: 'page.click_at',
        argsJson: '{"url":"https://secret.example.com/private"}',
        aim: 'Open listing filters',
        actionHash: 'secret_item_hash',
        imageDataUrl: 'data:image/jpeg;base64,SECRET_ITEM',
      },
      streamId: 'stream_1',
      timestamp: Date.now(),
    });
    emit('llm.item', {
      key: 'notes',
      index: 1,
      item: { title: 'x', actionHash: 'secret_item_hash_2', imageDataUrl: 'data:image/png;base64,X' },
      timestamp: Date.now(),
    });
    emit('llm.item', {
      key: 'highlights',
      index: 2,
      item: 'Check https://secret.example.com/flat?token=123 now',
      timestamp: Date.now(),
    });
    emit('brain.completed', {
      purpose: 'visual_event_analysis',
      tool: 'page.scroll',
      actionHash: 'secret_hash_999',
      imageDataUrl: 'data:image/jpeg;base64,SECRET',
      summary: 'Scrolled down to page 2',
      result: {
        goalStatus: 'in_progress',
        goal: 'Find 3 bedroom flats',
      },
    });
    emit('voice.spoken', { text: 'Listo, ya hemos bajado.' });
    emit('prefrontal.aim-updated', { aim: { description: 'Active goal: filter by terrace' } });
    emit('prefrontal.aim-updated', { aim: null });
    emit('brain.error', { message: 'Timeout   waiting\nfor screenshot' });
    emit('llm.response', { rawText: 'A'.repeat(TELEMETRY_INLINE_PREVIEW_MAX_CHARS + 50) });
    emit('navigation.page-changed', { url: 'https://example.com' });

    const headers = loggedLines.map((entry) => entry.header);

    assert.equal(
      headers.some((h) => h.includes('llm.response → Hola mundo desde Gemini')),
      true,
    );
    assert.equal(
      headers.some(
        (h) =>
          h.includes(
            'llm.fields → brainAim="Compare saved listings" pipMode=compact speech="Abro tus pisos guardados."',
          ) && !h.includes('brain='),
      ),
      true,
    );
    assert.equal(
      headers.some((h) => h.includes('llm.fields → brainAim=null speech="Solo conversamos."')),
      true,
    );
    assert.equal(
      headers.some((h) =>
        h.includes(
          'llm.fields → brainAim="Legacy goal" brain=true pipMode=compact speech="Seguimos."',
        ),
      ),
      true,
    );
    const llmItemActionHeader = headers.find((h) => h.includes('llm.item → actions[0]'));
    assert.equal(Boolean(llmItemActionHeader), true);
    assert.equal(
      llmItemActionHeader?.includes('actions[0] tool=page.click_at aim="Open listing filters"'),
      true,
    );
    assert.equal(llmItemActionHeader?.includes('secret.example.com'), false);
    assert.equal(llmItemActionHeader?.includes('secret_item_hash'), false);
    assert.equal(llmItemActionHeader?.includes('data:image/jpeg'), false);

    const llmItemObjectHeader = headers.find((h) => h.includes('llm.item → notes[1]'));
    assert.equal(Boolean(llmItemObjectHeader), true);
    assert.equal(llmItemObjectHeader?.includes('notes[1] keys=title'), true);
    assert.equal(llmItemObjectHeader?.includes('actionHash'), false);
    assert.equal(llmItemObjectHeader?.includes('imageDataUrl'), false);

    const llmItemScalarHeader = headers.find((h) => h.includes('llm.item → highlights[2]'));
    assert.equal(Boolean(llmItemScalarHeader), true);
    assert.equal(llmItemScalarHeader?.includes('highlights[2] "Check [url] now"'), true);
    assert.equal(llmItemScalarHeader?.includes('secret.example.com'), false);

    const brainHeader = headers.find((h) => h.includes('brain.completed →'));
    assert.equal(Boolean(brainHeader), true);
    assert.equal(brainHeader?.includes('goalStatus=in_progress'), true);
    assert.equal(brainHeader?.includes('summary="Scrolled down to page 2"'), true);
    assert.equal(brainHeader?.includes('secret_hash_999'), false);
    assert.equal(brainHeader?.includes('data:image/jpeg'), false);

    assert.equal(
      headers.some((h) => h.includes('voice.spoken → Listo, ya hemos bajado.')),
      true,
    );
    assert.equal(
      headers.some((h) =>
        h.includes('prefrontal.aim-updated → Active goal: filter by terrace'),
      ),
      true,
    );
    assert.equal(
      headers.some((h) => h.includes('prefrontal.aim-updated → null')),
      true,
    );
    assert.equal(
      headers.some((h) => h.includes('brain.error → Timeout waiting for screenshot')),
      true,
    );

    const truncatedHeader = headers.find((h) => h.includes('llm.response → AAAA'));
    assert.equal(Boolean(truncatedHeader), true);
    const previewPart = truncatedHeader?.split('llm.response → ')[1] ?? '';
    assert.equal(previewPart.length, TELEMETRY_INLINE_PREVIEW_MAX_CHARS);
    assert.equal(previewPart.endsWith('…'), true);

    const navHeader = headers.find((h) => h.includes('navigation.page-changed'));
    assert.equal(Boolean(navHeader), true);
    assert.equal(navHeader?.includes('navigation.page-changed →'), false);

    emit('firebase-ai.inferred', {
      model: 'gemini-3.5-flash',
      inferenceSource: 'in_cloud',
      durationMs: 245,
      vision: true,
      usageMetadata: {
        promptTokenCount: 120,
        cachedContentTokenCount: 40,
        thoughtsTokenCount: 15,
        candidatesTokenCount: 32,
      },
    });
    emit('firebase-ai.usage', {
      model: 'gemini-3.5-flash-lite',
      operation: 'stream',
      durationMs: 89.4,
      vision: false,
      usageMetadata: {
        promptTokenCount: 50,
        candidatesTokenCount: 12,
      },
    });
    emit('firebase-ai.usage', {
      model: 'gemini-nano',
      inferenceSource: 'on_device',
    });

    const latestHeaders = loggedLines.map((entry) => entry.header);
    assert.equal(
      latestHeaders.some((h) =>
        h.includes(
          'firebase-ai.inferred → model=gemini-3.5-flash src=in_cloud ms=245 vision=true tokens=120in(40c)/15think/32out',
        ),
      ),
      true,
    );
    assert.equal(
      latestHeaders.some((h) =>
        h.includes(
          'firebase-ai.usage → model=gemini-3.5-flash-lite ms=89 tokens=50in(0c)/0think/12out',
        ),
      ),
      true,
    );
    assert.equal(
      latestHeaders.some(
        (h) =>
          h.includes('firebase-ai.usage → model=gemini-nano src=on_device') &&
          !h.includes('ms=') &&
          !h.includes('vision=') &&
          !h.includes('tokens='),
      ),
      true,
    );
  } finally {
    console.log = originalConsoleLog;
    telemetry.denervate();
  }
});
