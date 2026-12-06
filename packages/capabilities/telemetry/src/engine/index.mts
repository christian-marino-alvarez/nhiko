import { BaseTelemetry } from '../base.mts';

export class EngineTelemetry extends BaseTelemetry {
  protected override getRuntimeScope(): string {
    return typeof document !== 'undefined' ? 'offscreen' : 'engine';
  }
}

export { EngineTelemetry as Telemetry };
export default EngineTelemetry;

