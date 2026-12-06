import assert from 'node:assert/strict';
import test from 'node:test';
import { TELEMETRY_GA4_EVENTS } from '../src/constants.mts';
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
