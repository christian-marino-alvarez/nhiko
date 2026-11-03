export type { Body, MountPayload } from './schema.mts';

export enum SignalType {
  MOUNT = 'shard.mount',
  MOUNTED = 'shard.mounted',
  SYNC = 'shard.sync',
  SYNCED = 'shard.synced',
}

export enum DataType {
  BODY = 'Body',
  MOUNT_PAYLOAD = 'MountPayload',
}

