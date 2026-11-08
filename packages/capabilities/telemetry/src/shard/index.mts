import { BaseTelemetry } from '../base.mts';

export class ShardTelemetry extends BaseTelemetry {
  protected override readonly runtimeScope = 'shard';
}

export { ShardTelemetry as Telemetry };
export default ShardTelemetry;

