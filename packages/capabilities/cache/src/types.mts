import type { z } from 'zod';
import type {
  cacheBodySchema,
  deletePayloadSchema,
  deletedResultSchema,
  errorResultSchema,
  inspectPayloadSchema,
  inspectedResultSchema,
} from './schema.mts';

export type InspectPayload = z.infer<typeof inspectPayloadSchema>;
export type DeletePayload = z.infer<typeof deletePayloadSchema>;
export type InspectedResult = z.infer<typeof inspectedResultSchema>;
export type DeletedResult = z.infer<typeof deletedResultSchema>;
export type ErrorResult = z.infer<typeof errorResultSchema>;
export type CacheBody = z.infer<typeof cacheBodySchema>;
