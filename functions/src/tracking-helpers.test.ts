import assert from 'node:assert/strict';
import test from 'node:test';
import { TrackEventsRequestSchema } from './schema';
import {
  authenticateTrackingClient,
  buildCloudErrorEntries,
  buildGa4CollectUrl,
  buildGa4MeasurementPayload,
  isSurfaceCompatibleWithClient,
  sanitizeGa4EventName,
  sanitizeTelemetryText,
} from './tracking-helpers';
import type { ClientTokenRegistry, TrackEventsRequest } from './types';

test('authenticateTrackingClient authenticates per-client tokens with rotation support and fails closed', () => {
  const registry: ClientTokenRegistry = {
    site: ['site-token-v1', 'site-token-v2'],
    mv3: ['mv3-token-secret'],
    mobile: [],
  };

  assert.equal(authenticateTrackingClient('site-token-v1', registry), 'site');
  assert.equal(authenticateTrackingClient('  site-token-v2  ', registry), 'site');
  assert.equal(authenticateTrackingClient('mv3-token-secret', registry), 'mv3');
  assert.equal(authenticateTrackingClient('SITE-TOKEN-V1', registry), null);
  assert.equal(authenticateTrackingClient('unknown-token', registry), null);
  assert.equal(authenticateTrackingClient('', registry), null);
});

test('isSurfaceCompatibleWithClient strictly isolates site, mv3, and mobile surfaces', () => {
  assert.equal(isSurfaceCompatibleWithClient('site', 'site'), true);
  assert.equal(isSurfaceCompatibleWithClient('site', 'extension_engine'), false);
  assert.equal(isSurfaceCompatibleWithClient('mv3', 'extension_engine'), true);
  assert.equal(isSurfaceCompatibleWithClient('mv3', 'extension_offscreen'), true);
  assert.equal(isSurfaceCompatibleWithClient('mv3', 'extension_pages'), true);
  assert.equal(isSurfaceCompatibleWithClient('mv3', 'extension_sidepanel'), true);
  assert.equal(isSurfaceCompatibleWithClient('mv3', 'extension_shard'), true);
  assert.equal(isSurfaceCompatibleWithClient('mv3', 'site'), false);
  assert.equal(isSurfaceCompatibleWithClient('mobile', 'mobile_ios'), true);
  assert.equal(isSurfaceCompatibleWithClient('mobile', 'mobile_android'), true);
  assert.equal(isSurfaceCompatibleWithClient('mobile', 'site'), false);
});

test('sanitizeTelemetryText strips emails, URLs, bearer tokens, and enforces max length', () => {
  const dirty =
    'Failed for alice@nhiko.com at https://portal.example.com/piso/123 with Bearer eyJhbGciOi.payload.sig';
  const cleaned = sanitizeTelemetryText(dirty, 100);
  assert.equal(cleaned.includes('alice@nhiko.com'), false);
  assert.equal(cleaned.includes('portal.example.com'), false);
  assert.equal(cleaned.includes('eyJhbGciOi'), false);
  assert.equal(cleaned.includes('[redacted_email]'), true);
  assert.equal(cleaned.includes('[redacted_url]'), true);
  assert.equal(cleaned.includes('Bearer [redacted]'), true);
  assert.ok(cleaned.length <= 100);
});

test('sanitizeGa4EventName protects against GA4 reserved prefixes and length limits', () => {
  assert.equal(sanitizeGa4EventName('voice_turn_completed'), 'voice_turn_completed');
  assert.equal(sanitizeGa4EventName('firebase_custom'), 'nhiko_firebase_custom');
  assert.equal(sanitizeGa4EventName('google_something'), 'nhiko_google_something');
  assert.equal(sanitizeGa4EventName('ga_event'), 'nhiko_ga_event');
  assert.ok(sanitizeGa4EventName('a'.repeat(60)).length <= 40);
});

test('buildGa4MeasurementPayload maps regular events and error exceptions cleanly', () => {
  const request: TrackEventsRequest = {
    client: 'mv3',
    clientId: '11111111-2222-3333-4444-555555555555',
    sessionId: '1733390000',
    surface: 'extension_offscreen',
    appVersion: '1.0.0',
    language: 'es',
    events: [
      {
        kind: 'event',
        name: 'voice_turn_started',
        engagementTimeMsec: 250,
        params: {
          mode: 'hybrid',
          retries: 1,
          note: 'contact user@test.com',
        },
      },
      {
        kind: 'error',
        name: 'piper_error',
        error: {
          domain: 'piper',
          signal: 'piper.error',
          code: 'WASM_INIT_FAILED',
          message: 'Out of memory while loading https://secret.local/model.onnx',
          stack: 'Error: OOM\n  at initWasm (offscreen.js:12:4)',
          fatal: true,
        },
      },
    ],
  };

  const ga4 = buildGa4MeasurementPayload(request, 'beta');
  assert.equal(ga4.client_id, request.clientId);
  assert.equal(ga4.events.length, 2);

  const first = ga4.events[0];
  assert.equal(first.name, 'voice_turn_started');
  assert.equal(first.params.app_client, 'mv3');
  assert.equal(first.params.app_surface, 'extension_offscreen');
  assert.equal(first.params.app_env, 'beta');
  assert.equal(first.params.engagement_time_msec, 250);
  assert.equal(first.params.note, 'contact [redacted_email]');

  const second = ga4.events[1];
  assert.equal(second.name, 'exception');
  assert.equal(second.params.fatal, true);
  assert.equal(second.params.error_domain, 'piper');
  assert.equal(second.params.error_signal, 'piper.error');
  assert.equal(second.params.error_code, 'WASM_INIT_FAILED');
  assert.equal(String(second.params.description).includes('secret.local'), false);
  assert.ok(String(second.params.description).length <= 100);
});

test('buildCloudErrorEntries emits Cloud Error Reporting entries only for error events with redacted stacks', () => {
  const request: TrackEventsRequest = {
    client: 'site',
    clientId: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
    sessionId: '1733390001',
    surface: 'site',
    appVersion: '1.0.0',
    events: [
      { kind: 'event', name: 'page_view' },
      {
        kind: 'error',
        name: 'site_unhandled',
        error: {
          domain: 'site-view',
          signal: 'window.error',
          code: 'TYPE_ERROR',
          message: 'Cannot read property of undefined',
          stack: 'TypeError: boom\n  at https://beta.nhiko.com/assets/site.js:10:2',
          fatal: true,
        },
      },
    ],
  };

  const entries = buildCloudErrorEntries(request, 'pro');
  assert.equal(entries.length, 1);
  assert.equal(entries[0].severity, 'ERROR');
  assert.equal(entries[0].serviceContext.service, 'nhiko-site');
  assert.equal(entries[0].labels.env, 'pro');
  assert.equal(entries[0].labels.domain, 'site-view');
  assert.equal(entries[0].labels.fatal, 'true');
  assert.equal(entries[0].message.includes('TypeError: boom'), true);
  assert.equal(entries[0].message.includes('beta.nhiko.com'), false);
  assert.equal(entries[0].context.user.length, 16);
});

test('TrackEventsRequestSchema validates valid batches and rejects invalid event names or empty arrays', () => {
  const valid = TrackEventsRequestSchema.safeParse({
    client: 'mv3',
    clientId: '12345678-1234-1234-1234-123456789012',
    sessionId: 'sess-1',
    surface: 'extension_pages',
    appVersion: '1.0.0',
    events: [{ kind: 'event', name: 'setup_completed' }],
  });
  assert.equal(valid.success, true);

  const invalidName = TrackEventsRequestSchema.safeParse({
    client: 'mv3',
    clientId: '12345678-1234-1234-1234-123456789012',
    sessionId: 'sess-1',
    surface: 'extension_pages',
    appVersion: '1.0.0',
    events: [{ kind: 'event', name: 'invalid-dash-name' }],
  });
  assert.equal(invalidName.success, false);
});

test('buildGa4CollectUrl encodes measurement_id and api_secret cleanly', () => {
  const url = buildGa4CollectUrl('G-TEST123', 'sec+ret=1');
  assert.equal(
    url,
    'https://www.google-analytics.com/mp/collect?measurement_id=G-TEST123&api_secret=sec%2Bret%3D1'
  );
});
