export type { Body, MountPayload } from './schema.mts';

export enum SignalType {
  MOUNT = 'shard.mount',
  MOUNTED = 'shard.mounted',
}

export enum DataType {
  BODY = 'Body',
  MOUNT_PAYLOAD = 'MountPayload',
}
