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
    { property: 'llm.intent', value: { brain: false, speech: 'Hola' }, timestamp: 250 },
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
    emit('llm.intent', {
      brain: true,
      brainAim: 'Compare saved listings',
      pipMode: 'compact',
      speech: 'Abro tus pisos guardados.',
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
          h.includes('llm.intent →') &&
          h.includes('brain=true') &&
          h.includes('brainAim="Compare saved listings"') &&
          h.includes('pipMode=compact') &&
          h.includes('speech="Abro tus pisos guardados."'),
      ),
      true,
    );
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
  } finally {
    console.log = originalConsoleLog;
    telemetry.denervate();
  }
});
