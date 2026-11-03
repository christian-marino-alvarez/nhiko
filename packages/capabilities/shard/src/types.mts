export type {
  ActionExecutedPayload,
  Body,
  ErrorPayload,
  ExecutePayload,
  ExtraFeature,
  FilterCriteria,
  ListingSummary,
  MountPayload,
  PageSnapshot,
  PropertyDetailSnapshot,
  ScrollDirection,
  ShardOperation,
  SortCriteria,
} from './schema.mts';

export enum SignalType {
  MOUNT = 'shard.mount',
  MOUNTED = 'shard.mounted',
  SYNC = 'shard.sync',
  SYNCED = 'shard.synced',
  EXECUTE = 'shard.execute',
  EXECUTED = 'shard.executed',
  SNAPSHOT = 'shard.snapshot',
  ERROR = 'shard.error',
}

export enum DataType {
  BODY = 'Body',
  MOUNT_PAYLOAD = 'MountPayload',
  EXECUTE_PAYLOAD = 'ExecutePayload',
  EXECUTED_PAYLOAD = 'ActionExecutedPayload',
  SNAPSHOT_PAYLOAD = 'PageSnapshot',
  ERROR_PAYLOAD = 'ErrorPayload',
}
