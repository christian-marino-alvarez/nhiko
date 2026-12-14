import { writeSignal } from '@nhiko/capability-communication/engine';
import { BaseTelemetry } from '../base.mts';

export class EngineTelemetry extends BaseTelemetry {
  protected override getRuntimeScope(): string {
    return typeof document !== 'undefined' ? 'offscreen' : 'engine';
  }

  protected override persistScopeLogs(event: string, value: unknown): Promise<void> {
    return writeSignal(event, value, this.id);
  }
}

export { EngineTelemetry as Telemetry };
export default EngineTelemetry;

