import { z } from 'zod';

export {
  getPayloadSchema as communicationChangeSchema,
  changedPayloadSchema as communicationStorageSchema,
  setPayloadSchema as communicationSetSchema,
} from '@nhiko/capability-communication/schema';

export { installSchema } from '@nhiko/capability-runtime/schema';

export const bodySchema = z.object({});

export type Body = z.infer<typeof bodySchema>;