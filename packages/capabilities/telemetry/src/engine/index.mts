import { BaseTelemetry } from '../base.mts';

export class EngineTelemetry extends BaseTelemetry {
  protected override readonly runtimeScope = 'engine';
}

export { EngineTelemetry as Telemetry };
export default EngineTelemetry;

