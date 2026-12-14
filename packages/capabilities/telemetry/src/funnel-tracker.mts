import {
  TELEMETRY_BATCH_MAX_EVENTS,
  TELEMETRY_CLIENT_ID_STORAGE_KEY,
  TELEMETRY_FLUSH_INTERVAL_MS,
  TELEMETRY_GA4_EVENTS,
  TELEMETRY_SCOPE_TO_SURFACE,
  TELEMETRY_SESSION_IDLE_MS,
} from './constants.mts';

export interface TrackingBuildConfig {
  endpoint?: string;
  token?: string;
  debugMode?: boolean;
  appVersion?: string;
}

declare const __NHIKO_TRACKING_BUILD_CONFIG__: TrackingBuildConfig | undefined;

export interface Ga4TrackingEvent {
  kind: 'event' | 'error';
  name: string;
  timestampMicros?: number;
  engagementTimeMsec?: number;
  params?: Record<string, string | number | boolean>;
  error?: {
    domain: string;
    signal?: string;
    code?: string;
    message: string;
    fatal?: boolean;
  };
}

export interface FunnelCursor {
  activeRequestId: string | null;
  requestStartedAt: number;
  stepIndex: number;
  plannedTaskId?: string;
}

interface TelemetryTransportState extends FunnelCursor {
  plannedTaskId: string;
  clientId: string | null;
  sessionId: string;
  lastActivityAt: number;
  queue: Ga4TrackingEvent[];
  flushTimer: ReturnType<typeof setTimeout> | null;
}

export function resetFunnelCursor(): FunnelCursor {
  return {
    activeRequestId: null,
    requestStartedAt: 0,
    stepIndex: 0,
    plannedTaskId: '',
  };
}

const transportStates = new WeakMap<object, TelemetryTransportState>();

function readTrackingConfig(): TrackingBuildConfig {
  let config: TrackingBuildConfig = {};
  if (typeof __NHIKO_TRACKING_BUILD_CONFIG__ !== 'undefined' && __NHIKO_TRACKING_BUILD_CONFIG__) {
    config = __NHIKO_TRACKING_BUILD_CONFIG__;
  }
  return config;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function toShortString(value: unknown, maxLen: number = 80): string {
  const raw = typeof value === 'string' ? value.trim() : '';
  return raw.length > maxLen ? raw.slice(0, maxLen) : raw;
}

export function extractSafeHost(rawUrl?: unknown): string {
  let host = '';
  const candidate = typeof rawUrl === 'string' ? rawUrl.trim() : '';
  if (candidate.startsWith('http://') || candidate.startsWith('https://')) {
    try {
      host = new URL(candidate).hostname.toLowerCase().slice(0, 80);
    } catch {
      host = '';
    }
  }
  return host;
}

function createId(prefix: string): string {
  const random =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 12)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${random}`;
}

function sanitizeEventName(raw: string): string {
  const clean = raw.replace(/[^a-zA-Z0-9_]/g, '_').replace(/^[^a-zA-Z]+/, 'e_');
  return clean.slice(0, 40) || 'nhiko_event';
}

function buildBaseParams(
  requestId: string | null,
  stepIndex: number,
  durationMs: number,
  debugMode: boolean,
): Record<string, string | number | boolean> {
  return {
    ...(requestId ? { request_id: requestId.slice(0, 80) } : {}),
    step_index: stepIndex,
    ...(durationMs > 0 ? { duration_ms: durationMs } : {}),
    ...(debugMode ? { debug_mode: 1 } : {}),
  };
}

function mapStepSignal(
  property: string,
  val: Record<string, unknown>,
  baseParams: Record<string, string | number | boolean>,
  tsMicros: number,
): Ga4TrackingEvent | null {
  let event: Ga4TrackingEvent | null = null;
  switch (property) {
    case 'navigation.completed': {
      const data = asRecord(val.data);
      const host = extractSafeHost(data.url ?? val.url);
      event = {
        kind: 'event',
        name: TELEMETRY_GA4_EVENTS.REQ_STEP_EXECUTED,
        timestampMicros: tsMicros,
        params: {
          ...baseParams,
          domain: 'navigation',
          tool: toShortString(val.tool ?? val.action ?? 'navigation', 40) || 'navigation',
          ok: true,
          ...(host ? { host } : {}),
        },
      };
      break;
    }
    case 'navigation.page-changed': {
      const host = extractSafeHost(val.url);
      event = {
        kind: 'event',
        name: TELEMETRY_GA4_EVENTS.REQ_STEP_EXECUTED,
        timestampMicros: tsMicros,
        params: {
          ...baseParams,
          domain: 'navigation',
          tool: 'page_changed',
          source: toShortString(val.source ?? 'manual', 24) || 'manual',
          ok: true,
          ...(host ? { host } : {}),
        },
      };
      break;
    }
    case 'interaction.page.event': {
      const host = extractSafeHost(val.url);
      const kind = toShortString(val.eventType ?? val.kind ?? 'event', 24) || 'event';
      event = {
        kind: 'event',
        name: TELEMETRY_GA4_EVENTS.REQ_STEP_EXECUTED,
        timestampMicros: tsMicros,
        params: {
          ...baseParams,
          domain: 'interaction_page',
          tool: `page_event_${kind}`,
          source: toShortString(val.origin ?? val.source ?? 'user', 24) || 'user',
          ok: kind !== 'error',
          ...(host ? { host } : {}),
        },
      };
      break;
    }
    case 'interaction.page.result': {
      const data = asRecord(val.data);
      const host = extractSafeHost(val.url ?? data.url);
      event = {
        kind: 'event',
        name: TELEMETRY_GA4_EVENTS.REQ_STEP_EXECUTED,
        timestampMicros: tsMicros,
        params: {
          ...baseParams,
          domain: 'interaction_page',
          tool: toShortString(val.action ?? 'page', 40) || 'page',
          ok: val.ok !== false,
          ...(host ? { host } : {}),
        },
      };
      break;
    }
    case 'user-data.result': {
      event = {
        kind: 'event',
        name: TELEMETRY_GA4_EVENTS.REQ_STEP_EXECUTED,
        timestampMicros: tsMicros,
        params: {
          ...baseParams,
          domain: 'user_data',
          tool: toShortString(val.tool ?? 'user_data', 40) || 'user_data',
          collection: toShortString(val.collection ?? 'unknown', 40) || 'unknown',
          ok: val.ok !== false,
        },
      };
      break;
    }
    default:
      break;
  }
  return event;
}

function mapErrorSignal(
  property: string,
  val: Record<string, unknown>,
  baseParams: Record<string, string | number | boolean>,
  tsMicros: number,
): Ga4TrackingEvent {
  const domain = property.split('.')[0] || 'runtime';
  const rawMessage = toShortString(val.message ?? val.error ?? 'Unknown error', 240) || 'Unknown error';
  const isBrainFailed = property === 'brain.failed';
  const name = isBrainFailed
    ? TELEMETRY_GA4_EVENTS.REQ_FAILED
    : sanitizeEventName(`${domain}_error`);
  return {
    kind: 'error',
    name,
    timestampMicros: tsMicros,
    params: {
      ...baseParams,
      ...(isBrainFailed ? { outcome: 'failed' } : {}),
      ...(typeof val.operation === 'string' ? { tool: toShortString(val.operation, 40) } : {}),
    },
    error: {
      domain: domain.slice(0, 64),
      signal: property.slice(0, 80),
      message: rawMessage,
      fatal: false,
    },
  };
}

function buildEnqueuedPlannedEvent(
  taskId: string,
  rawStep: unknown,
  stepIndex: number,
  durationMs: number,
  tsMicros: number,
  debugMode: boolean,
): Ga4TrackingEvent {
  const step = asRecord(rawStep);
  const toolName = toShortString(step.action, 32);
  const baseParams = buildBaseParams(taskId, stepIndex, durationMs, debugMode);
  return {
    kind: 'event',
    name: TELEMETRY_GA4_EVENTS.REQ_PLANNED,
    timestampMicros: tsMicros,
    params: {
      ...baseParams,
      steps_count: 1,
      ...(toolName ? { tool: toolName, tools: toolName } : {}),
    },
  };
}

export function mapSignalToGa4Event(
  signal: { property?: string; value?: unknown; timestamp?: number },
  cursor: FunnelCursor,
  debugMode: boolean = false,
): {
  event: Ga4TrackingEvent | null;
  nextCursor: FunnelCursor;
} {
  const property = signal.property ?? '';
  const now = typeof signal.timestamp === 'number' ? signal.timestamp : Date.now();
  const tsMicros = now * 1000;
  const val = asRecord(signal.value);
  let activeRequestId = cursor.activeRequestId;
  let requestStartedAt = cursor.requestStartedAt;
  let stepIndex = cursor.stepIndex;
  let plannedTaskId = cursor.plannedTaskId ?? '';
  let event: Ga4TrackingEvent | null = null;

  switch (property) {
    case 'prefrontal.user-speech-end': {
      const freshCursor = resetFunnelCursor();
      activeRequestId = createId('req');
      requestStartedAt = now;
      stepIndex = 1;
      plannedTaskId = freshCursor.plannedTaskId ?? '';
      const baseParams = buildBaseParams(activeRequestId, stepIndex, 0, debugMode);
      event = {
        kind: 'event',
        name: TELEMETRY_GA4_EVENTS.REQ_RECEIVED,
        timestampMicros: tsMicros,
        params: baseParams,
      };
      break;
    }
    case 'llm.fields': {
      const hasPrefrontalTurn =
        'brainAim' in val || typeof val.speech === 'string' || typeof val.brain === 'boolean';
      if (hasPrefrontalTurn) {
        const hasNonEmptyAim = typeof val.brainAim === 'string' && val.brainAim.trim().length > 0;
        const brainWoken = hasNonEmptyAim || val.brain === true;
        const reqId = activeRequestId ?? createId('req');
        const started = requestStartedAt || now;
        const reset = resetFunnelCursor();
        const nextStep = brainWoken ? stepIndex + 1 : reset.stepIndex;
        const routedStep = Math.max(2, nextStep);
        const durationMs = now - started;
        activeRequestId = brainWoken ? reqId : reset.activeRequestId;
        requestStartedAt = brainWoken ? started : reset.requestStartedAt;
        stepIndex = nextStep;
        plannedTaskId = brainWoken ? plannedTaskId : (reset.plannedTaskId ?? '');
        const baseParams = buildBaseParams(reqId, routedStep, durationMs, debugMode);
        event = {
          kind: 'event',
          name: TELEMETRY_GA4_EVENTS.REQ_ROUTED,
          timestampMicros: tsMicros,
          params: { ...baseParams, brain_woken: brainWoken },
        };
      }
      break;
    }
    case 'prefrontal.brain-turn':
    case 'brain.turn': {
      const turnId = toShortString(val.turnId, 80);
      activeRequestId = turnId || activeRequestId || createId('req');
      requestStartedAt = requestStartedAt || now;
      stepIndex = Math.max(2, stepIndex + 1);
      if (property === 'brain.turn') {
        const durationMs = now - requestStartedAt;
        const baseParams = buildBaseParams(
          activeRequestId,
          stepIndex,
          durationMs,
          debugMode,
        );
        event = {
          kind: 'event',
          name: TELEMETRY_GA4_EVENTS.REQ_ROUTED,
          timestampMicros: tsMicros,
          params: {
            ...baseParams,
            brain_woken: true,
            has_action_hash: Boolean(val.actionHash),
          },
        };
      }
      break;
    }
    case 'task-planner.commit': {
      const taskId = toShortString(val.taskId, 80);
      activeRequestId = taskId || activeRequestId || createId('req');
      plannedTaskId = taskId || activeRequestId || '';
      requestStartedAt = requestStartedAt || now;
      stepIndex += 1;
      const steps = Array.isArray(val.steps) ? (val.steps as Array<Record<string, unknown>>) : [];
      const toolNames = steps
        .map((step) => toShortString(step.action, 32))
        .filter((name) => name.length > 0);
      const durationMs = now - requestStartedAt;
      const baseParams = buildBaseParams(
        activeRequestId,
        stepIndex,
        durationMs,
        debugMode,
      );
      const joinedTools = toolNames.join(',').slice(0, 80);
      event = {
        kind: 'event',
        name: TELEMETRY_GA4_EVENTS.REQ_PLANNED,
        timestampMicros: tsMicros,
        params: {
          ...baseParams,
          steps_count: steps.length,
          ...(toolNames[0] ? { tool: toolNames[0] } : {}),
          ...(toolNames.length > 0 ? { tools: joinedTools } : {}),
        },
      };
      break;
    }
    case 'task-planner.enqueue': {
      const taskId = toShortString(val.taskId, 80);
      if (taskId.length > 0 && taskId !== plannedTaskId) {
        plannedTaskId = taskId;
        activeRequestId = taskId;
        requestStartedAt = requestStartedAt || now;
        stepIndex += 1;
        const durationMs = now - requestStartedAt;
        event = buildEnqueuedPlannedEvent(
          taskId,
          val.step,
          stepIndex,
          durationMs,
          tsMicros,
          debugMode,
        );
      }
      break;
    }
    case 'task-planner.confirmation-required':
    case 'task-planner.confirm':
    case 'task-planner.reject': {
      stepIndex += 1;
      const gate =
        property === 'task-planner.confirmation-required'
          ? 'required'
          : property === 'task-planner.confirm'
            ? 'approved'
            : val.reason === 'confirmation_timeout'
              ? 'timeout'
              : 'rejected';
      const confirmTaskId = toShortString(val.taskId, 80) || activeRequestId;
      const confirmDuration = requestStartedAt ? now - requestStartedAt : 0;
      const baseParams = buildBaseParams(
        confirmTaskId,
        stepIndex,
        confirmDuration,
        debugMode,
      );
      event = {
        kind: 'event',
        name: TELEMETRY_GA4_EVENTS.REQ_CONFIRMATION,
        timestampMicros: tsMicros,
        params: {
          ...baseParams,
          gate,
          ...(typeof val.summary === 'string' ? { tool: toShortString(val.summary, 40) } : {}),
        },
      };
      break;
    }
    case 'navigation.completed':
    case 'navigation.page-changed':
    case 'interaction.page.event':
    case 'interaction.page.result':
    case 'user-data.result': {
      stepIndex += 1;
      const stepDuration = requestStartedAt ? now - requestStartedAt : 0;
      const baseParams = buildBaseParams(
        activeRequestId,
        stepIndex,
        stepDuration,
        debugMode,
      );
      event = mapStepSignal(property, val, baseParams, tsMicros);
      break;
    }
    case 'brain.completed': {
      const reqId = toShortString(val.requestId, 80) || activeRequestId;
      stepIndex += 1;
      const durationMs = requestStartedAt ? now - requestStartedAt : 0;
      const baseParams = buildBaseParams(
        reqId,
        stepIndex,
        durationMs,
        debugMode,
      );
      event = {
        kind: 'event',
        name: TELEMETRY_GA4_EVENTS.REQ_COMPLETED,
        timestampMicros: tsMicros,
        params: {
          ...baseParams,
          outcome: 'completed',
          ...(typeof val.purpose === 'string' ? { purpose: toShortString(val.purpose, 40) } : {}),
          ...(typeof val.tool === 'string' ? { tool: toShortString(val.tool, 40) } : {}),
        },
      };
      const reset = resetFunnelCursor();
      activeRequestId = reset.activeRequestId;
      requestStartedAt = reset.requestStartedAt;
      stepIndex = reset.stepIndex;
      plannedTaskId = reset.plannedTaskId ?? '';
      break;
    }
    case 'brain.cancelled': {
      stepIndex += 1;
      const durationMs = requestStartedAt ? now - requestStartedAt : 0;
      const baseParams = buildBaseParams(
        activeRequestId,
        stepIndex,
        durationMs,
        debugMode,
      );
      event = {
        kind: 'event',
        name: TELEMETRY_GA4_EVENTS.REQ_CANCELLED,
        timestampMicros: tsMicros,
        params: {
          ...baseParams,
          outcome: 'cancelled',
          reason: toShortString(val.reason ?? 'cancelled', 40) || 'cancelled',
        },
      };
      const reset = resetFunnelCursor();
      activeRequestId = reset.activeRequestId;
      requestStartedAt = reset.requestStartedAt;
      stepIndex = reset.stepIndex;
      plannedTaskId = reset.plannedTaskId ?? '';
      break;
    }
    default: {
      const isErrorProp =
        property.endsWith('.error') || property.endsWith('.failed') || property === 'error';
      if (isErrorProp) {
        stepIndex += 1;
        const errRequestId = toShortString(val.requestId, 80) || activeRequestId;
        const errDuration = requestStartedAt ? now - requestStartedAt : 0;
        const baseParams = buildBaseParams(
          errRequestId,
          stepIndex,
          errDuration,
          debugMode,
        );
        event = mapErrorSignal(property, val, baseParams, tsMicros);
        const resetCursor = property === 'brain.failed';
        const reset = resetFunnelCursor();
        activeRequestId = resetCursor ? reset.activeRequestId : activeRequestId;
        requestStartedAt = resetCursor ? reset.requestStartedAt : requestStartedAt;
        stepIndex = resetCursor ? reset.stepIndex : stepIndex;
        plannedTaskId = resetCursor ? (reset.plannedTaskId ?? '') : plannedTaskId;
      }
      break;
    }
  }

  return {
    event,
    nextCursor: { activeRequestId, requestStartedAt, stepIndex, plannedTaskId },
  };
}

function getOrCreateTransportState(owner: object): TelemetryTransportState {
  let state = transportStates.get(owner);
  if (!state) {
    const now = Date.now();
    const initialCursor = resetFunnelCursor();
    state = {
      ...initialCursor,
      plannedTaskId: initialCursor.plannedTaskId ?? '',
      clientId: null,
      sessionId: String(Math.floor(now / 1000)),
      lastActivityAt: now,
      queue: [],
      flushTimer: null,
    };
    transportStates.set(owner, state);
  }
  return state;
}

async function loadOrPersistClientId(): Promise<string> {
  let clientId = createId('cid');
  try {
    const storage = typeof chrome !== 'undefined' ? chrome.storage?.local : undefined;
    const stored = storage ? await storage.get(TELEMETRY_CLIENT_ID_STORAGE_KEY) : undefined;
    const existing = stored?.[TELEMETRY_CLIENT_ID_STORAGE_KEY];
    const hasExisting = typeof existing === 'string' && existing.length >= 8;
    clientId = hasExisting ? existing : clientId;
    if (storage && !hasExisting) {
      await storage.set({ [TELEMETRY_CLIENT_ID_STORAGE_KEY]: clientId });
    }
  } catch {
    clientId = createId('cid');
  }
  return clientId;
}

async function resolveClientId(state: TelemetryTransportState): Promise<string> {
  let clientId = state.clientId;
  if (!clientId) {
    clientId = await loadOrPersistClientId();
    state.clientId = clientId;
  }
  return clientId;
}

function clearFlushTimer(state: TelemetryTransportState): void {
  if (state.flushTimer) {
    clearTimeout(state.flushTimer);
    state.flushTimer = null;
  }
}

async function dispatchBatch(
  state: TelemetryTransportState,
  scope: string,
  config: TrackingBuildConfig,
): Promise<void> {
  const endpoint = config.endpoint?.trim() ?? '';
  const token = config.token?.trim() ?? '';
  const batch = state.queue.splice(0, TELEMETRY_BATCH_MAX_EVENTS);
  if (endpoint && token && batch.length > 0 && typeof fetch === 'function') {
    const clientId = await resolveClientId(state);
    const surface = TELEMETRY_SCOPE_TO_SURFACE[scope] ?? 'extension_engine';
    const language =
      typeof navigator !== 'undefined' && navigator.language
        ? navigator.language.slice(0, 16)
        : 'es';
    try {
      await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          client: 'mv3',
          clientId,
          sessionId: state.sessionId,
          surface,
          appVersion: config.appVersion || '1.0.0',
          language,
          events: batch,
        }),
      });
    } catch {
      // Best-effort telemetry; never impact extension runtime
    }
  }
}

function scheduleOrDispatchBatch(
  state: TelemetryTransportState,
  scope: string,
  config: TrackingBuildConfig,
): void {
  if (state.queue.length >= TELEMETRY_BATCH_MAX_EVENTS) {
    clearFlushTimer(state);
    void dispatchBatch(state, scope, config);
  } else if (!state.flushTimer) {
    state.flushTimer = setTimeout(() => {
      state.flushTimer = null;
      void dispatchBatch(state, scope, config);
    }, TELEMETRY_FLUSH_INTERVAL_MS);
  }
}

function recordMappedEvent(
  state: TelemetryTransportState,
  scope: string,
  config: TrackingBuildConfig,
  signal: { property?: string; value?: unknown; timestamp?: number },
): void {
  const now = Date.now();
  const isIdle = now - state.lastActivityAt > TELEMETRY_SESSION_IDLE_MS;
  state.sessionId = isIdle ? String(Math.floor(now / 1000)) : state.sessionId;
  state.lastActivityAt = now;
  const mapped = mapSignalToGa4Event(signal, state, Boolean(config.debugMode));
  state.activeRequestId = mapped.nextCursor.activeRequestId;
  state.requestStartedAt = mapped.nextCursor.requestStartedAt;
  state.stepIndex = mapped.nextCursor.stepIndex;
  state.plannedTaskId = mapped.nextCursor.plannedTaskId ?? '';
  if (mapped.event) {
    state.queue.push(mapped.event);
    scheduleOrDispatchBatch(state, scope, config);
  }
}

export function enqueueAndScheduleFlush(
  owner: object,
  scope: string,
  signal: { property?: string; value?: unknown; timestamp?: number },
): void {
  const config = readTrackingConfig();
  const hasTransport = Boolean(config.endpoint?.trim() && config.token?.trim());
  if (hasTransport) {
    const state = getOrCreateTransportState(owner);
    recordMappedEvent(state, scope, config, signal);
  }
}

export function flushAndClearTelemetry(owner: object, scope: string): void {
  const state = transportStates.get(owner);
  const config = readTrackingConfig();
  const canDispatch = Boolean(state && state.queue.length > 0 && config.endpoint && config.token);
  if (state) {
    clearFlushTimer(state);
  }
  if (state && canDispatch) {
    void dispatchBatch(state, scope, config);
  }
}
