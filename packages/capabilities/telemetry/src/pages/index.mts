import { BaseTelemetry } from '../base.mts';

export class PagesTelemetry extends BaseTelemetry {
  protected override readonly runtimeScope = 'page';
}

export { PagesTelemetry as Telemetry };
export default PagesTelemetry;

