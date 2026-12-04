import type { z } from 'zod';
import type { bridgeActionSchema, siteBodySchema } from './schema.mts';

export enum SignalType {
  READY = 'site.ready',
}

export enum DataType {
  READY = 'site.ready.result',
}

export type BridgeAction = z.infer<typeof bridgeActionSchema>;
export type Body = z.infer<typeof siteBodySchema>;
