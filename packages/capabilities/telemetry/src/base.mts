import {
  Capability,
  type Disposition,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import {
  __ID__,
  AIM,
  COLOR_PALETTE,
  DEFAULT_FILTER,
  DOMAIN_ICONS,
  INTERCEPTED_SIGNALS,
  SOURCE_COLORS,
  TELEMETRY_INLINE_PREVIEW_MAX_CHARS,
  TELEMETRY_INLINE_PREVIEW_SIGNALS,
  TELEMETRY_LOG_EVENT_PREFIX,
  TELEMETRY_LOG_STORAGE_KEY_PREFIX,
} from './constants.mts';
import {
  enqueueAndScheduleFlush,
  flushAndClearTelemetry,
} from './funnel-tracker.mts';
import {
  appendLogEntry,
  flushAndClearLogBuffer,
  formatPlainLogLine,
} from './log-buffer.mts';
import {
  telemetryEventSchema,
  type Body,
  type TelemetryEvent,
} from './schema.mts';
import {
  DataType,
  SignalType,
} from './types.mts';

interface ConsoleEventView {
  scope: string;
  source: string;
  sourceKind: NonNullable<TelemetryEvent['sourceKind']>;
  icon: string;
  header: string;
  badgeStyle: string;
  propStyle: string;
  payload: unknown;
}

export abstract class BaseTelemetry extends Capability<Body> {
  public static readonly __ID__: string = __ID__;
  public static readonly AIM: string = AIM;

  private static readonly loggedSignals = new WeakSet<Signal>();

  public static override disposition: Disposition<Body> = {
    aim: {
      description: BaseTelemetry.AIM,
      body: {
        enabled: true,
        logToConsole: true,
      },
    },
    reactTo: [
      ...INTERCEPTED_SIGNALS,
    ],
    inputs: [
      {
        signal: SignalType.OBSERVE,
        type: DataType.EVENT,
        schema: telemetryEventSchema,
        description:
          'Procesar señal explícita de observación de telemetría y actividad UCA',
        handler: BaseTelemetry.prototype.handleObserve,
      },
    ],
    outputs: [
      {
        signal: SignalType.LIFECYCLE,
        type: DataType.EVENT,
        schema: telemetryEventSchema,
        description:
          'Señal del ciclo de vida de una UCA o Capability observada en el bus',
      },
      {
        signal: SignalType.ACTIVITY,
        type: DataType.EVENT,
        schema: telemetryEventSchema,
        description:
          'Actividad funcional u operativa emitida por una UCA o Capability',
      },
    ],
  };

  public constructor(id: string = __ID__) {
    super(id);
  }

  public override denervate(): void {
    this.flushRuntimeBuffers();
    super.denervate();
  }

  protected override onDenervated(): void {
    this.flushRuntimeBuffers();
  }

  protected override react(signal: Signal): void {
    const { enabled = true } = this.body ?? {};
    const { property, source } = signal;
    const isIgnored =
      !enabled ||
      source === this.id ||
      property.startsWith('telemetry.') ||
      property.startsWith('Disposition-') ||
      this.isInternalLogTransportSignal(signal);
    if (!isIgnored && this.isAllowedSignal(property)) {
      this.recordSignal(signal);
    }
  }

  private handleObserve(signal: Signal): void {
    this.recordSignal(signal);
  }

  protected abstract getRuntimeScope(): string;

  protected persistScopeLogs(_event: string, _value: unknown): Promise<void> {
    return Promise.resolve();
  }

  private flushRuntimeBuffers(): void {
    const scope = this.getRuntimeScope();
    const persist = (logEvent: string, logValue: unknown): Promise<void> =>
      this.persistScopeLogs(logEvent, logValue);
    flushAndClearTelemetry(this, scope);
    flushAndClearLogBuffer(this, scope, persist);
  }

  private isInternalLogTransportSignal(signal: Signal): boolean {
    const { property, value } = signal;
    const isTransportProp =
      property === 'communication.changed' || property === 'communication.set-completed';
    const payload =
      value && typeof value === 'object' ? (value as { event?: unknown; key?: unknown }) : null;
    const eventName = typeof payload?.event === 'string' ? payload.event : '';
    const keyName = typeof payload?.key === 'string' ? payload.key : '';
    const isTelemetryLogEvent =
      eventName.startsWith(TELEMETRY_LOG_EVENT_PREFIX) ||
      keyName.startsWith(TELEMETRY_LOG_EVENT_PREFIX) ||
      keyName.startsWith(TELEMETRY_LOG_STORAGE_KEY_PREFIX);
    return isTransportProp && isTelemetryLogEvent;
  }

  private isAllowedSignal(property: string): boolean {
    const isError = property.endsWith('.error') || property === 'error';
    let allowed = isError;
    if (!allowed) {
      const {
        filter = DEFAULT_FILTER,
      } = this.body ?? {};
      const positivePatterns = filter.filter((p) => !p.startsWith('!'));
      const negativePatterns = filter
        .filter((p) => p.startsWith('!'))
        .map((p) => p.slice(1));
      const matchesPositive =
        positivePatterns.length === 0 ||
        positivePatterns.some((pattern) => this.matchesPattern(property, pattern));
      const matchesNegative = negativePatterns.some((pattern) =>
        this.matchesPattern(property, pattern),
      );
      allowed = matchesPositive && !matchesNegative;
    }
    return allowed;
  }

  private matchesPattern(property: string, pattern: string): boolean {
    return (
      pattern === '*' ||
      pattern === property ||
      (pattern.endsWith('*') && property.startsWith(pattern.slice(0, -1)))
    );
  }

  private recordSignal(signal: Signal): void {
    const alreadyLogged = BaseTelemetry.loggedSignals.has(signal);
    if (!alreadyLogged) {
      BaseTelemetry.loggedSignals.add(signal);
      const event = this.createTelemetryEvent(signal);
      const { logToConsole = true } = this.body ?? {};
      this.emitRecordedEvent(event, signal, logToConsole);
    }
  }

  private emitRecordedEvent(
    event: TelemetryEvent,
    signal: Signal,
    logToConsole: boolean,
  ): void {
    const view = this.buildConsoleEventView(event);
    if (logToConsole) {
      this.logEventToConsole(view);
    }
    const scope = this.getRuntimeScope();
    const plainLine = formatPlainLogLine(event, view.icon, view.header);
    const persist = (logEvent: string, logValue: unknown): Promise<void> =>
      this.persistScopeLogs(logEvent, logValue);
    appendLogEntry(this, scope, event.timestamp, plainLine, persist);
    enqueueAndScheduleFlush(this, scope, signal);
  }

  private createTelemetryEvent(signal: Signal): TelemetryEvent {
    const {
      property = '',
      sessionId,
      source,
      sourceKind,
      targetId,
      timestamp = Date.now(),
      value,
    } = signal;
    const isError = property.endsWith('.error') || property === 'error';
    const isLifecycle =
      property === 'innervated' ||
      property === 'updated' ||
      property === 'denervated' ||
      property.startsWith('lifecycle.');
    return {
      payload: value,
      property,
      scope: this.getRuntimeScope(),
      sessionId,
      source,
      sourceKind: (sourceKind as any) ?? 'UCA',
      targetId,
      timestamp,
      type: isError ? 'error' : isLifecycle ? 'lifecycle' : 'activity',
    };
  }

  private compactInlineText(raw: string): string {
    const collapsed = raw.replace(/\s+/g, ' ').trim();
    let result = collapsed;
    if (collapsed.length > TELEMETRY_INLINE_PREVIEW_MAX_CHARS) {
      const sliceLimit = Math.max(0, TELEMETRY_INLINE_PREVIEW_MAX_CHARS - 1);
      const sliced = collapsed.slice(0, sliceLimit).trimEnd();
      result = `${sliced}…`;
    }
    return result;
  }

  private formatIntentInlinePreview(rec: Record<string, unknown>): string {
    const parts: string[] = [];
    const brainAim = typeof rec.brainAim === 'string' ? rec.brainAim.trim() : '';
    if (brainAim) {
      parts.push(`brainAim="${brainAim}"`);
    } else if (rec.brainAim === null) {
      parts.push('brainAim=null');
    }
    if (typeof rec.brain === 'boolean') {
      const brainFlag = rec.brain ? 'true' : 'false';
      parts.push(`brain=${brainFlag}`);
    }
    const pipMode = typeof rec.pipMode === 'string' ? rec.pipMode.trim() : '';
    if (pipMode) {
      parts.push(`pipMode=${pipMode}`);
    }
    const speech = typeof rec.speech === 'string' ? rec.speech.trim() : '';
    if (speech) {
      parts.push(`speech="${speech}"`);
    }
    const joined = parts.join(' ');
    return this.compactInlineText(joined);
  }

  private formatBrainCompletedInlinePreview(rec: Record<string, unknown>): string {
    const resultObj =
      rec.result && typeof rec.result === 'object' && !Array.isArray(rec.result)
        ? (rec.result as Record<string, unknown>)
        : null;
    const parts: string[] = [];
    const purpose = typeof rec.purpose === 'string' ? rec.purpose.trim() : '';
    if (purpose) {
      parts.push(`purpose=${purpose}`);
    }
    const tool = typeof rec.tool === 'string' ? rec.tool.trim() : '';
    if (tool) {
      parts.push(`tool=${tool}`);
    }
    const goalStatus =
      typeof resultObj?.goalStatus === 'string' ? resultObj.goalStatus.trim() : '';
    if (goalStatus) {
      parts.push(`goalStatus=${goalStatus}`);
    }
    const goal = typeof resultObj?.goal === 'string' ? resultObj.goal.trim() : '';
    if (goal) {
      parts.push(`goal="${goal}"`);
    }
    const directSummary = typeof rec.summary === 'string' ? rec.summary.trim() : '';
    const nestedSummary =
      typeof resultObj?.summary === 'string' ? resultObj.summary.trim() : '';
    const summary = directSummary || nestedSummary;
    if (summary) {
      parts.push(`summary="${summary}"`);
    }
    const joined = parts.join(' ');
    return this.compactInlineText(joined);
  }

  private formatAimUpdatedInlinePreview(rec: Record<string, unknown>): string {
    const aimObj =
      rec.aim && typeof rec.aim === 'object' && !Array.isArray(rec.aim)
        ? (rec.aim as Record<string, unknown>)
        : null;
    const rawDesc = typeof aimObj?.description === 'string' ? aimObj.description.trim() : '';
    const desc = rawDesc || 'null';
    return this.compactInlineText(desc);
  }

  private formatStreamItemObjectPreview(itemRec: Record<string, unknown>): string {
    const parts: string[] = [];
    const rawTool =
      typeof itemRec.tool === 'string'
        ? itemRec.tool
        : typeof itemRec.action === 'string'
          ? itemRec.action
          : '';
    const tool = rawTool.trim();
    if (tool) {
      parts.push(`tool=${tool}`);
    }
    const aim = typeof itemRec.aim === 'string' ? itemRec.aim.trim() : '';
    if (aim) {
      parts.push(`aim="${aim}"`);
    }
    const safeKeys = Object.keys(itemRec).filter(
      (k) => k !== 'imageDataUrl' && k !== 'actionHash',
    );
    if (parts.length === 0 && safeKeys.length > 0) {
      const joinedKeys = safeKeys.slice(0, 6).join(',');
      parts.push(`keys=${joinedKeys}`);
    }
    return parts.join(' ');
  }

  private formatStreamItemDetail(rawItem: unknown): string {
    let detail = '';
    switch (typeof rawItem) {
      case 'object': {
        if (Array.isArray(rawItem)) {
          detail = `items=${rawItem.length}`;
        } else if (rawItem !== null) {
          detail = this.formatStreamItemObjectPreview(
            rawItem as Record<string, unknown>,
          );
        }
        break;
      }
      case 'string': {
        const redacted = rawItem
          .replace(/https?:\/\/\S+/gi, '[url]')
          .replace(/data:image\/\S+/gi, '[image]')
          .trim();
        detail = redacted ? `"${redacted}"` : '';
        break;
      }
      case 'number':
      case 'boolean':
        detail = String(rawItem);
        break;
      default:
        break;
    }
    return detail;
  }

  private formatStreamItemInlinePreview(rec: Record<string, unknown>): string {
    const rawKey = typeof rec.key === 'string' ? rec.key.trim() : '';
    const key = rawKey || 'item';
    const hasIndex = typeof rec.index === 'number' && Number.isFinite(rec.index);
    const prefix = hasIndex ? `${key}[${rec.index}]` : key;
    const detail = this.formatStreamItemDetail(rec.item);
    const joined = detail ? `${prefix} ${detail}` : prefix;
    return this.compactInlineText(joined);
  }

  private readNumericField(rec: Record<string, unknown>, key: string): number {
    const value = rec[key];
    const valid = typeof value === 'number' && Number.isFinite(value);
    return valid ? value : 0;
  }

  private formatFirebaseTokenSummary(rawUsage: unknown): string {
    const isObject = Boolean(
      rawUsage && typeof rawUsage === 'object' && !Array.isArray(rawUsage),
    );
    let summary = '';
    if (isObject) {
      const usage = rawUsage as Record<string, unknown>;
      const promptTokens = this.readNumericField(usage, 'promptTokenCount');
      const cachedTokens = this.readNumericField(usage, 'cachedContentTokenCount');
      const thoughtsTokens = this.readNumericField(usage, 'thoughtsTokenCount');
      const candidatesTokens = this.readNumericField(usage, 'candidatesTokenCount');
      summary = `tokens=${promptTokens}in(${cachedTokens}c)/${thoughtsTokens}think/${candidatesTokens}out`;
    }
    return summary;
  }

  private formatFirebaseUsageInlinePreview(rec: Record<string, unknown>): string {
    const parts: string[] = [];
    const model = typeof rec.model === 'string' ? rec.model.trim() : '';
    if (model) {
      parts.push(`model=${model}`);
    }
    const inferenceSource =
      typeof rec.inferenceSource === 'string' ? rec.inferenceSource.trim() : '';
    if (inferenceSource) {
      parts.push(`src=${inferenceSource}`);
    }
    if (typeof rec.durationMs === 'number' && Number.isFinite(rec.durationMs)) {
      const roundedMs = Math.round(rec.durationMs);
      parts.push(`ms=${roundedMs}`);
    }
    if (rec.vision === true) {
      parts.push('vision=true');
    }
    const tokenSummary = this.formatFirebaseTokenSummary(rec.usageMetadata);
    if (tokenSummary) {
      parts.push(tokenSummary);
    }
    const joined = parts.join(' ');
    return this.compactInlineText(joined);
  }

  private toRecordOrNull(value: unknown): Record<string, unknown> | null {
    const isObject = Boolean(value && typeof value === 'object' && !Array.isArray(value));
    return isObject ? (value as Record<string, unknown>) : null;
  }

  private readArrayLength(rec: Record<string, unknown>, key: string): number {
    const value = rec[key];
    return Array.isArray(value) ? value.length : 0;
  }

  private formatEmbeddingsReadyInlinePreview(rec: Record<string, unknown>): string {
    const parts: string[] = [];
    const backend = typeof rec.backend === 'string' ? rec.backend.trim() : '';
    if (backend) {
      parts.push(`backend=${backend}`);
    }
    const modelId = typeof rec.modelId === 'string' ? rec.modelId.trim() : '';
    if (modelId) {
      parts.push(`model=${modelId}`);
    }
    if (typeof rec.dim === 'number' && Number.isFinite(rec.dim)) {
      parts.push(`dim=${rec.dim}`);
    }
    const fallbackReason =
      typeof rec.fallbackReason === 'string' ? rec.fallbackReason.trim() : '';
    if (fallbackReason) {
      parts.push(`fallback="${fallbackReason}"`);
    }
    const joined = parts.join(' ');
    return this.compactInlineText(joined);
  }

  private formatEmbeddingsEmbeddedInlinePreview(rec: Record<string, unknown>): string {
    const parts: string[] = [];
    const strategy = this.toRecordOrNull(rec.strategy);
    const backend = typeof strategy?.backend === 'string' ? strategy.backend.trim() : '';
    if (backend) {
      parts.push(`backend=${backend}`);
    }
    if (typeof strategy?.dim === 'number' && Number.isFinite(strategy.dim)) {
      parts.push(`dim=${strategy.dim}`);
    }
    const role = typeof rec.role === 'string' ? rec.role.trim() : '';
    if (role) {
      parts.push(`role=${role}`);
    }
    const vecLen = Array.isArray(rec.vector) ? rec.vector.length : 'null';
    parts.push(`vec=${vecLen}`);
    const joined = parts.join(' ');
    return this.compactInlineText(joined);
  }

  private formatHippocampusReadyInlinePreview(rec: Record<string, unknown>): string {
    const parts: string[] = [];
    if (typeof rec.embeddingsReady === 'boolean') {
      parts.push(`embeddingsReady=${rec.embeddingsReady}`);
    }
    const backend =
      typeof rec.embeddingsBackend === 'string' ? rec.embeddingsBackend.trim() : '';
    if (backend) {
      parts.push(`backend=${backend}`);
    }
    if (typeof rec.llmAvailable === 'boolean') {
      parts.push(`llm=${rec.llmAvailable}`);
    }
    const joined = parts.join(' ');
    return this.compactInlineText(joined);
  }

  private formatHippocampusRecalledInlinePreview(rec: Record<string, unknown>): string {
    const parts: string[] = [];
    const purpose = typeof rec.purpose === 'string' ? rec.purpose.trim() : '';
    if (purpose) {
      parts.push(`purpose=${purpose}`);
    }
    const t1 = this.readArrayLength(rec, 'tier1');
    const t2 = this.readArrayLength(rec, 'tier2');
    const t3 = this.readArrayLength(rec, 'tier3');
    parts.push(`t1=${t1} t2=${t2} t3=${t3}`);
    const strategy = this.toRecordOrNull(rec.strategy);
    const backend = typeof strategy?.backend === 'string' ? strategy.backend.trim() : '';
    if (backend) {
      parts.push(`backend=${backend}`);
    }
    if (typeof rec.estimatedTokens === 'number' && Number.isFinite(rec.estimatedTokens)) {
      const tokens = Math.round(rec.estimatedTokens);
      parts.push(`tok=${tokens}`);
    }
    const joined = parts.join(' ');
    return this.compactInlineText(joined);
  }

  private formatErrorInlinePreview(rec: Record<string, unknown>): string {
    const raw =
      typeof rec.message === 'string'
        ? rec.message
        : typeof rec.error === 'string'
          ? rec.error
          : '';
    return raw ? this.compactInlineText(raw) : '';
  }

  private formatInlinePreview(
    property: string,
    type: TelemetryEvent['type'],
    payload: unknown,
  ): string {
    const isObject = Boolean(payload && typeof payload === 'object' && !Array.isArray(payload));
    const isPreviewSignal = (TELEMETRY_INLINE_PREVIEW_SIGNALS as readonly string[]).includes(
      property,
    );
    const shouldFormat = isObject && (type === 'error' || isPreviewSignal);
    let preview = '';

    if (shouldFormat) {
      const rec = payload as Record<string, unknown>;
      switch (property) {
        case 'llm.response': {
          const raw =
            typeof rec.text === 'string'
              ? rec.text
              : typeof rec.rawText === 'string'
                ? rec.rawText
                : '';
          preview = raw ? this.compactInlineText(raw) : '';
          break;
        }
        case 'llm.fields':
          preview = this.formatIntentInlinePreview(rec);
          break;
        case 'llm.item':
          preview = this.formatStreamItemInlinePreview(rec);
          break;
        case 'firebase-ai.inferred':
        case 'firebase-ai.usage':
          preview = this.formatFirebaseUsageInlinePreview(rec);
          break;
        case 'brain.completed':
          preview = this.formatBrainCompletedInlinePreview(rec);
          break;
        case 'voice.spoken':
        case 'thalamus.speak': {
          const raw = typeof rec.text === 'string' ? rec.text : '';
          preview = raw ? this.compactInlineText(raw) : '';
          break;
        }
        case 'thalamus.aim-updated':
          preview = this.formatAimUpdatedInlinePreview(rec);
          break;
        case 'embeddings.ready':
          preview = this.formatEmbeddingsReadyInlinePreview(rec);
          break;
        case 'embeddings.embedded':
          preview = this.formatEmbeddingsEmbeddedInlinePreview(rec);
          break;
        case 'hippocampus.ready':
          preview = this.formatHippocampusReadyInlinePreview(rec);
          break;
        case 'hippocampus.recalled':
          preview = this.formatHippocampusRecalledInlinePreview(rec);
          break;
        default:
          preview = type === 'error' ? this.formatErrorInlinePreview(rec) : '';
          break;
      }
    }
    return preview;
  }

  private buildConsoleEventView(event: TelemetryEvent): ConsoleEventView {
    const {
      payload,
      property = '',
      scope = 'uca',
      source = 'uca',
      sourceKind = 'UCA',
      targetId,
      type,
    } = event;
    const icon = this.resolveSignalIcon(property, type);
    const badgeStyle = this.resolveSourceBadgeStyle(source, type);
    const propStyle = this.resolvePropertyStyle(source, type);
    const route = targetId ? `${property} → ${targetId}` : property;
    const preview = this.formatInlinePreview(property, type, payload);
    const header = preview ? `${route} → ${preview}` : route;
    return {
      scope,
      source,
      sourceKind,
      icon,
      header,
      badgeStyle,
      propStyle,
      payload,
    };
  }

  private logEventToConsole(view: ConsoleEventView): void {
    const {
      scope,
      sourceKind,
      source,
      icon,
      header,
      badgeStyle,
      propStyle,
      payload,
    } = view;
    console.log(
      `%c[${scope}]%c %c${sourceKind}: ${source}%c ${icon} ${header}`,
      'background:#0f172a;color:#94a3b8;font-weight:600;font-size:10px;padding:2px 5px;border-radius:3px;',
      '',
      badgeStyle,
      propStyle,
      ...(payload !== undefined ? [payload] : []),
    );
  }

  private resolveSignalIcon(
    property: string,
    type: TelemetryEvent['type'],
  ): string {
    const [domain = ''] = property.split('.');
    return type === 'error'
      ? '❌'
      : property === 'innervated'
        ? '⚡'
        : property === 'updated'
          ? '🔄'
          : property === 'denervated'
            ? '🔌'
            : (DOMAIN_ICONS[domain] ?? '📡');
  }

  private resolveSourceBadgeStyle(
    source: string,
    type: TelemetryEvent['type'],
  ): string {
    const color =
      type === 'error' ? '#DC2626' : this.resolveSourceColor(source);
    return `background:${color};color:#ffffff;font-weight:700;font-size:11px;padding:2px 6px;border-radius:3px;`;
  }

  private resolvePropertyStyle(
    source: string,
    type: TelemetryEvent['type'],
  ): string {
    const color =
      type === 'error' ? '#EF4444' : this.resolveSourceColor(source);
    return `color:${color};font-weight:600;font-size:11px;margin-left:4px;`;
  }

  private resolveSourceColor(source: string): string {
    return source in SOURCE_COLORS
      ? SOURCE_COLORS[source]
      : this.hashSourceColor(source);
  }

  private hashSourceColor(source: string): string {
    const codeSum = Array.from(source).reduce(
      (acc, char) => (acc << 5) - acc + char.charCodeAt(0),
      0,
    );
    const index = Math.abs(codeSum) % COLOR_PALETTE.length;
    return COLOR_PALETTE[index] ?? '#0284C7';
  }
}

