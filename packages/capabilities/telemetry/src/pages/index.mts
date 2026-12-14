import { writeSignal } from '@nhiko/capability-communication/pages';
import { BaseTelemetry } from '../base.mts';

export class PagesTelemetry extends BaseTelemetry {
  protected override getRuntimeScope(): string {
    return 'page';
  }

  protected override persistScopeLogs(event: string, value: unknown): Promise<void> {
    return writeSignal(event, value, this.id);
  }
}

export { PagesTelemetry as Telemetry };
export default PagesTelemetry;

