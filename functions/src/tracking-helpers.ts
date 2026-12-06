import {
  CLOUD_ERROR_REPORTING_TYPE,
  GA4_DEFAULT_ENGAGEMENT_TIME_MSEC,
  GA4_MAX_CUSTOM_PARAMS,
  GA4_MAX_PARAM_VALUE_LENGTH,
  GA4_MEASUREMENT_PROTOCOL_URL,
  GA4_RESERVED_EVENT_PREFIXES,
  TRACKING_CLIENTS,
} from './constants';
import { sha256Hex, timingSafeEqualStrings } from './helpers';
import type {
  ClientTokenRegistry,
  CloudErrorReportEntry,
  Ga4EventPayload,
  Ga4MeasurementPayload,
  NhikoEnv,
  TrackEventsRequest,
  TrackingClient,
  TrackingErrorDetail,
  TrackingEvent,
  TrackingParamValue,
  TrackingSurface,
} from './types';

const EMAIL_PATTERN = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const URL_PATTERN = /\bhttps?:\/\/[^\s"'<>]+/gi;
const BEARER_PATTERN = /\bBearer\s+[A-Za-z0-9._-]+/gi;
const MAX_GA4_EVENT_NAME_LENGTH = 40;

const CLIENT_SURFACES: Record<TrackingClient, readonly TrackingSurface[]> = {
  site: ['site'],
  mv3: [
    'extension_engine',
    'extension_offscreen',
    'extension_pages',
    'extension_sidepanel',
    'extension_shard',
  ],
  mobile: ['mobile_ios', 'mobile_android'],
};

function matchesExactSecretList(candidate: string, allowedTokens: string[]): boolean {
  let matched = false;
  for (const allowed of allowedTokens) {
    const trimmed = allowed.trim();
    if (trimmed.length > 0 && timingSafeEqualStrings(candidate, trimmed)) {
      matched = true;
    }
  }
  return matched;
}

export function authenticateTrackingClient(
  rawToken: string,
  registry: ClientTokenRegistry
): TrackingClient | null {
  const token = rawToken.trim();
  const clientsToCheck = token.length > 0 ? TRACKING_CLIENTS : [];
  let matchedClient: TrackingClient | null = null;
  for (const client of clientsToCheck) {
    const allowedTokens = registry[client];
    if (!matchedClient && matchesExactSecretList(token, allowedTokens)) {
      matchedClient = client;
    }
  }
  return matchedClient;
}

export function isSurfaceCompatibleWithClient(
  client: TrackingClient,
  surface: TrackingSurface
): boolean {
  const allowedSurfaces = CLIENT_SURFACES[client];
  const compatible = allowedSurfaces.includes(surface);
  return compatible;
}

function redactSensitivePatterns(raw: string): string {
  const withoutEmails = raw.replace(EMAIL_PATTERN, '[redacted_email]');
  const withoutUrls = withoutEmails.replace(URL_PATTERN, '[redacted_url]');
  const withoutBearer = withoutUrls.replace(BEARER_PATTERN, 'Bearer [redacted]');
  return withoutBearer;
}

export function sanitizeTelemetryText(raw: string, maxLength: number): string {
  const redacted = redactSensitivePatterns(raw);
  const collapsed = redacted.replace(/\s+/g, ' ').trim();
  const sanitized = collapsed.slice(0, maxLength);
  return sanitized;
}

function sanitizeStackText(raw: string, maxLength: number): string {
  const redacted = redactSensitivePatterns(raw);
  const trimmed = redacted.trim();
  const sanitized = trimmed.slice(0, maxLength);
  return sanitized;
}

export function sanitizeGa4EventName(name: string): string {
  const lowered = name.trim().toLowerCase();
  let isReserved = false;
  for (const prefix of GA4_RESERVED_EVENT_PREFIXES) {
    if (lowered.startsWith(prefix)) {
      isReserved = true;
    }
  }
  const prefixed = isReserved ? `nhiko_${lowered}` : lowered;
  const normalized = prefixed.slice(0, MAX_GA4_EVENT_NAME_LENGTH);
  return normalized;
}

function sanitizeParamValue(value: TrackingParamValue): string | number | boolean {
  const sanitized =
    typeof value === 'string'
      ? sanitizeTelemetryText(value, GA4_MAX_PARAM_VALUE_LENGTH)
      : value;
  return sanitized;
}

function buildBaseContextParams(
  request: TrackEventsRequest,
  event: TrackingEvent,
  env: NhikoEnv
): Record<string, string | number | boolean> {
  const engagementTime = event.engagementTimeMsec ?? GA4_DEFAULT_ENGAGEMENT_TIME_MSEC;
  const params: Record<string, string | number | boolean> = {
    app_client: request.client,
    app_surface: request.surface,
    app_version: sanitizeTelemetryText(request.appVersion, GA4_MAX_PARAM_VALUE_LENGTH),
    app_env: env,
    session_id: sanitizeTelemetryText(request.sessionId, GA4_MAX_PARAM_VALUE_LENGTH),
    engagement_time_msec: engagementTime,
  };
  if (request.language) {
    params.app_language = sanitizeTelemetryText(request.language, GA4_MAX_PARAM_VALUE_LENGTH);
  }
  return params;
}

function appendSanitizedCustomParams(
  target: Record<string, string | number | boolean>,
  customParams: Record<string, TrackingParamValue> | undefined
): void {
  const entries = customParams ? Object.entries(customParams).slice(0, GA4_MAX_CUSTOM_PARAMS) : [];
  for (const [key, value] of entries) {
    if (!(key in target)) {
      target[key] = sanitizeParamValue(value);
    }
  }
}

function buildErrorDescription(event: TrackingEvent): string {
  const detail = event.error;
  let rawDescription = event.name;
  if (detail) {
    const tag = detail.code ?? detail.signal ?? event.name;
    rawDescription = `${detail.domain}:${tag}: ${detail.message}`;
  }
  const sanitized = sanitizeTelemetryText(rawDescription, GA4_MAX_PARAM_VALUE_LENGTH);
  return sanitized;
}

function appendErrorMetadataParams(
  target: Record<string, string | number | boolean>,
  detail: TrackingErrorDetail | undefined
): void {
  if (detail) {
    target.error_domain = sanitizeTelemetryText(detail.domain, GA4_MAX_PARAM_VALUE_LENGTH);
    if (detail.signal) {
      target.error_signal = sanitizeTelemetryText(detail.signal, GA4_MAX_PARAM_VALUE_LENGTH);
    }
    if (detail.code) {
      target.error_code = sanitizeTelemetryText(detail.code, GA4_MAX_PARAM_VALUE_LENGTH);
    }
  }
}

function mapTrackingEventToGa4(
  request: TrackEventsRequest,
  event: TrackingEvent,
  env: NhikoEnv
): Ga4EventPayload {
  const params = buildBaseContextParams(request, event, env);
  let eventName = sanitizeGa4EventName(event.name);
  if (event.kind === 'error') {
    eventName = 'exception';
    params.description = buildErrorDescription(event);
    params.fatal = Boolean(event.error?.fatal);
    appendErrorMetadataParams(params, event.error);
  } else {
    appendSanitizedCustomParams(params, event.params);
  }
  const payload: Ga4EventPayload = { name: eventName, params };
  return payload;
}

export function buildGa4MeasurementPayload(
  request: TrackEventsRequest,
  env: NhikoEnv
): Ga4MeasurementPayload {
  const events: Ga4EventPayload[] = [];
  for (const event of request.events) {
    const mapped = mapTrackingEventToGa4(request, event, env);
    events.push(mapped);
  }
  const payload: Ga4MeasurementPayload = {
    client_id: request.clientId,
    events,
  };
  return payload;
}

function buildCloudErrorMessage(event: TrackingEvent): string {
  const detail = event.error;
  const header = detail
    ? `[${detail.domain}] ${detail.code ?? detail.signal ?? event.name}: ${sanitizeTelemetryText(detail.message, 400)}`
    : `[unknown] ${event.name}`;
  const stackPart = detail?.stack ? `\n${sanitizeStackText(detail.stack, 1800)}` : '';
  const combined = `${header}${stackPart}`;
  return combined;
}

function buildSingleCloudErrorEntry(
  request: TrackEventsRequest,
  event: TrackingEvent,
  env: NhikoEnv,
  clientIdHash: string
): CloudErrorReportEntry {
  const detail = event.error;
  const entry: CloudErrorReportEntry = {
    severity: 'ERROR',
    '@type': CLOUD_ERROR_REPORTING_TYPE,
    serviceContext: {
      service: `nhiko-${request.client}`,
      version: request.appVersion,
    },
    message: buildCloudErrorMessage(event),
    context: {
      user: clientIdHash,
    },
    labels: {
      env,
      client: request.client,
      surface: request.surface,
      domain: detail?.domain ?? 'unknown',
      signal: detail?.signal ?? event.name,
      code: detail?.code ?? 'none',
      fatal: String(Boolean(detail?.fatal)),
    },
  };
  return entry;
}

export function buildCloudErrorEntries(
  request: TrackEventsRequest,
  env: NhikoEnv
): CloudErrorReportEntry[] {
  const clientIdHash = sha256Hex(request.clientId).slice(0, 16);
  const entries: CloudErrorReportEntry[] = [];
  for (const event of request.events) {
    if (event.kind === 'error') {
      const entry = buildSingleCloudErrorEntry(request, event, env, clientIdHash);
      entries.push(entry);
    }
  }
  return entries;
}

export function buildGa4CollectUrl(measurementId: string, apiSecret: string): string {
  const url = new URL(GA4_MEASUREMENT_PROTOCOL_URL);
  url.searchParams.set('measurement_id', measurementId.trim());
  url.searchParams.set('api_secret', apiSecret.trim());
  const resolved = url.toString();
  return resolved;
}
