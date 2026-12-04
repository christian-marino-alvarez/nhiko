import type { z } from 'zod';
import type {
  bodySchema,
  fetchRequestSchema,
  flagSourceSchema,
  remoteFlagsSchema,
} from './schema.mts';

export enum SignalType {
  FETCH = 'firebase-remote-config.fetch',
  LOADED = 'firebase-remote-config.loaded',
}

export enum DataType {
  FETCH_REQUEST = 'firebase-remote-config.fetch.request',
  REMOTE_FLAGS = 'firebase-remote-config.loaded.result',
}

export type FlagSource = z.infer<typeof flagSourceSchema>;
export type FetchRequest = z.infer<typeof fetchRequestSchema>;
export type RemoteFlags = z.infer<typeof remoteFlagsSchema>;
export type Body = z.infer<typeof bodySchema>;
