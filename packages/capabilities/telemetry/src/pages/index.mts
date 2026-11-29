import { BaseTelemetry } from '../base.mts';

export class PagesTelemetry extends BaseTelemetry {
  protected override getRuntimeScope(): string {
    return 'page';
  }
}

export { PagesTelemetry as Telemetry };
export default PagesTelemetry;

