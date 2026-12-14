export type {
  Body,
  SignalPayload,
  TelemetryEvent,
  TelemetryLogBucket,
  TelemetryLogEntry,
} from './schema.mts';

export enum SignalType {
  OBSERVE = 'telemetry.observe',
  ACTIVITY = 'telemetry.activity',
  LIFECYCLE = 'telemetry.lifecycle',
}

export enum DataType {
  BODY = 'Body',
  EVENT = 'TelemetryEvent',
}

