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
} from './constants.mts';
import {
  telemetryEventSchema,
  type Body,
  type TelemetryEvent,
} from './schema.mts';
import {
  DataType,
  SignalType,
} from './types.mts';

export abstract class BaseTelemetry extends Capability<Body> {
  public static readonly __ID__: string = __ID__;
  public static readonly AIM: string = AIM;

  protected abstract readonly runtimeScope: string;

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

  protected override react(signal: Signal): void {
    const {
      enabled = true,
    } = this.body ?? {};
    const {
      property,
      source,
    } = signal;
    if (
      !enabled ||
      source === this.id ||
      property.startsWith('telemetry.') ||
      property.startsWith('Disposition-')
    ) {
      return;
    }
    if (this.isAllowedSignal(property)) {
      this.recordSignal(signal);
    }
  }

  private handleObserve(signal: Signal): void {
    this.recordSignal(signal);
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
    if (pattern === '*' || pattern === property) {
      return true;
    }
    return (
      pattern.endsWith('*') && property.startsWith(pattern.slice(0, -1))
    );
  }

  private recordSignal(signal: Signal): void {
    if (BaseTelemetry.loggedSignals.has(signal)) {
      return;
    }
    BaseTelemetry.loggedSignals.add(signal);
    const event = this.createTelemetryEvent(signal);
    const {
      logToConsole = true,
    } = this.body ?? {};
    if (logToConsole) {
      this.logEventToConsole(event);
    }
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
      scope: this.runtimeScope,
      sessionId,
      source,
      sourceKind: (sourceKind as any) ?? 'UCA',
      targetId,
      timestamp,
      type: isError ? 'error' : isLifecycle ? 'lifecycle' : 'activity',
    };
  }

  private logEventToConsole(event: TelemetryEvent): void {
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
    console.log(
      `%c[${scope}]%c %c${sourceKind}: ${source}%c ${icon} ${route}`,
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
    if (type === 'error') {
      return '❌';
    }
    if (property === 'innervated') {
      return '⚡';
    }
    if (property === 'updated') {
      return '🔄';
    }
    if (property === 'denervated') {
      return '🔌';
    }
    const [domain = ''] = property.split('.');
    return DOMAIN_ICONS[domain] ?? '📡';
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
    if (source in SOURCE_COLORS) {
      return SOURCE_COLORS[source];
    }
    return this.hashSourceColor(source);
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

