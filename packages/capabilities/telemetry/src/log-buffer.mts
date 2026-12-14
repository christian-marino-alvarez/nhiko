import {
  TELEMETRY_LOG_EVENT_PREFIX,
  TELEMETRY_LOG_FLUSH_DEBOUNCE_MS,
  TELEMETRY_LOG_MAX_ENTRIES_PER_SCOPE,
  TELEMETRY_LOG_MAX_LINE_CHARS,
  TELEMETRY_LOG_NEWLINE_REGEX,
  TELEMETRY_LOG_STORAGE_KEY_PREFIX,
  TELEMETRY_REDACT_ACTION_HASH_REGEX,
  TELEMETRY_REDACT_DATA_IMAGE_REGEX,
  TELEMETRY_REDACT_IMAGE_DATA_URL_REGEX,
} from './constants.mts';
import type {
  TelemetryEvent,
  TelemetryLogBucket,
  TelemetryLogEntry,
} from './types.mts';

export type LogPersistFn = (event: string, value: unknown) => Promise<void>;

interface LogBufferRuntime {
  dirty: boolean;
  seq: number;
  entries: TelemetryLogEntry[];
  timer: ReturnType<typeof setTimeout> | null;
}

const logBuffers = new WeakMap<object, LogBufferRuntime>();

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function formatLogTimestamp(rawTimestamp: number): string {
  const safeTs = Number.isFinite(rawTimestamp) ? rawTimestamp : Date.now();
  const date = new Date(safeTs);
  const hours = date.getHours().toString().padStart(2, '0');
  const minutes = date.getMinutes().toString().padStart(2, '0');
  const seconds = date.getSeconds().toString().padStart(2, '0');
  const millis = date.getMilliseconds().toString().padStart(3, '0');
  return `${hours}:${minutes}:${seconds}.${millis}`;
}

function redactPlainLine(rawLine: string): string {
  const singleLine = rawLine.replace(TELEMETRY_LOG_NEWLINE_REGEX, ' ').trimEnd();
  const withoutDataImage = singleLine.replace(
    TELEMETRY_REDACT_DATA_IMAGE_REGEX,
    '[image]',
  );
  const withoutImageDataUrl = withoutDataImage.replace(
    TELEMETRY_REDACT_IMAGE_DATA_URL_REGEX,
    '$1[redacted]',
  );
  return withoutImageDataUrl.replace(
    TELEMETRY_REDACT_ACTION_HASH_REGEX,
    '$1[redacted]',
  );
}

function capPlainLineLength(line: string): string {
  let result = line;
  if (line.length > TELEMETRY_LOG_MAX_LINE_CHARS) {
    const sliceLimit = Math.max(0, TELEMETRY_LOG_MAX_LINE_CHARS - 1);
    const sliced = line.slice(0, sliceLimit).trimEnd();
    result = `${sliced}…`;
  }
  return result;
}

function getOrCreateLogBuffer(owner: object): LogBufferRuntime {
  let rt = logBuffers.get(owner);
  if (!rt) {
    rt = {
      dirty: false,
      seq: 0,
      entries: [],
      timer: null,
    };
    logBuffers.set(owner, rt);
  }
  return rt;
}

function clearLogTimer(rt: LogBufferRuntime): void {
  if (rt.timer) {
    clearTimeout(rt.timer);
    rt.timer = null;
  }
}

async function persistLogSnapshot(
  rt: LogBufferRuntime,
  scope: string,
  persist: LogPersistFn,
): Promise<void> {
  if (rt.dirty) {
    rt.dirty = false;
    const eventName = `${TELEMETRY_LOG_EVENT_PREFIX}${scope}`;
    const bucket: TelemetryLogBucket = {
      scope,
      entries: [...rt.entries],
      updatedAt: Date.now(),
    };
    try {
      await persist(eventName, bucket);
    } catch {
      // Best-effort log persistence; never disrupt runtime
    }
  }
}

function unwrapBucketCandidate(raw: unknown): unknown {
  let candidate = raw;
  if (isRecord(raw) && 'value' in raw && raw.value !== undefined) {
    candidate = raw.value;
  }
  return candidate;
}

function parseValidLogEntry(
  rawEntry: unknown,
  clearedAt: number,
  bucketScope: string,
): TelemetryLogEntry | null {
  let parsed: TelemetryLogEntry | null = null;
  const rec = isRecord(rawEntry) ? rawEntry : null;
  const ts = rec?.ts;
  const seq = rec?.seq;
  const line = rec?.line;
  const scope = typeof rec?.scope === 'string' ? rec.scope : bucketScope;
  const isValid =
    typeof ts === 'number' &&
    Number.isFinite(ts) &&
    typeof seq === 'number' &&
    Number.isFinite(seq) &&
    typeof line === 'string' &&
    ts > clearedAt;
  if (isValid) {
    parsed = { ts, seq, scope, line };
  }
  return parsed;
}

function extractBucketEntries(
  rawValue: unknown,
  clearedAt: number,
  fallbackScope: string,
): TelemetryLogEntry[] {
  const candidate = unwrapBucketCandidate(rawValue);
  const result: TelemetryLogEntry[] = [];
  const bucketRec = isRecord(candidate) ? candidate : null;
  const rawEntries = Array.isArray(bucketRec?.entries) ? bucketRec.entries : [];
  const bucketScope =
    typeof bucketRec?.scope === 'string' ? bucketRec.scope : fallbackScope;
  for (const rawEntry of rawEntries) {
    const entry = parseValidLogEntry(rawEntry, clearedAt, bucketScope);
    if (entry) {
      result.push(entry);
    }
  }
  return result;
}

function compareScopeStrings(aScope: string, bScope: string): number {
  let order = 0;
  if (aScope < bScope) {
    order = -1;
  } else if (aScope > bScope) {
    order = 1;
  }
  return order;
}

function compareLogEntries(a: TelemetryLogEntry, b: TelemetryLogEntry): number {
  let diff = a.ts - b.ts;
  if (diff === 0) {
    diff = a.seq - b.seq;
  }
  if (diff === 0) {
    diff = compareScopeStrings(a.scope, b.scope);
  }
  return diff;
}

export function formatPlainLogLine(
  event: TelemetryEvent,
  icon: string,
  header: string,
): string {
  const timeLabel = formatLogTimestamp(event.timestamp);
  const scope = event.scope || 'uca';
  const sourceKind = event.sourceKind || 'UCA';
  const source = event.source || 'uca';
  const prefix = `${timeLabel}  [${scope}] ${sourceKind}: ${source}`;
  const cleanIcon = icon.trim();
  const cleanHeader = header.trim();
  const suffixParts = [cleanIcon, cleanHeader].filter((part) => part.length > 0);
  const suffix = suffixParts.join(' ');
  const rawLine = suffix ? `${prefix} ${suffix}` : prefix;
  const redacted = redactPlainLine(rawLine);
  return capPlainLineLength(redacted);
}

export function appendLogEntry(
  owner: object,
  scope: string,
  ts: number,
  line: string,
  persist: LogPersistFn,
): void {
  const rt = getOrCreateLogBuffer(owner);
  const safeTs = Number.isFinite(ts) ? ts : Date.now();
  rt.seq += 1;
  rt.entries.push({ ts: safeTs, seq: rt.seq, scope, line });
  if (rt.entries.length > TELEMETRY_LOG_MAX_ENTRIES_PER_SCOPE) {
    const overflow = rt.entries.length - TELEMETRY_LOG_MAX_ENTRIES_PER_SCOPE;
    rt.entries.splice(0, overflow);
  }
  rt.dirty = true;
  if (!rt.timer) {
    rt.timer = setTimeout(() => {
      rt.timer = null;
      void persistLogSnapshot(rt, scope, persist);
    }, TELEMETRY_LOG_FLUSH_DEBOUNCE_MS);
  }
}

export function flushAndClearLogBuffer(
  owner: object,
  scope: string,
  persist?: LogPersistFn,
): void {
  const rt = logBuffers.get(owner);
  if (rt) {
    clearLogTimer(rt);
    logBuffers.delete(owner);
  }
  const shouldFlush = Boolean(rt && rt.dirty && rt.entries.length > 0 && persist);
  if (rt && shouldFlush && persist) {
    void persistLogSnapshot(rt, scope, persist);
  }
}

export function collectPlainTelemetryLogs(
  sessionEntries: Record<string, unknown>,
  clearedAt: number = 0,
): { count: number; text: string } {
  const safeClearedAt = Number.isFinite(clearedAt) ? clearedAt : 0;
  const collected: TelemetryLogEntry[] = [];
  const keys = Object.keys(sessionEntries);
  for (const key of keys) {
    if (key.startsWith(TELEMETRY_LOG_STORAGE_KEY_PREFIX)) {
      const fallbackScope = key.slice(TELEMETRY_LOG_STORAGE_KEY_PREFIX.length);
      const rawValue = sessionEntries[key];
      const entries = extractBucketEntries(rawValue, safeClearedAt, fallbackScope);
      collected.push(...entries);
    }
  }
  collected.sort(compareLogEntries);
  const lines = collected.map((entry) => entry.line);
  const text = lines.join('\n');
  return { count: collected.length, text };
}
