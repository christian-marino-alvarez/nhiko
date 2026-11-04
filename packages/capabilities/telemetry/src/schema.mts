import { z } from 'zod';

export const signalSchema = z.object({
  source: z.string().optional(),
  sourceKind: z.enum(['UCA', 'CAPABILITY', 'EXTERNAL']).optional(),
  targetId: z.string().optional(),
  property: z.string().optional(),
  payload: z.unknown().optional(),
  timestamp: z.number(),
  sessionId: z.string().optional(),
});

export const telemetryEventSchema = signalSchema.extend({
  type: z.enum([
    'lifecycle',
    'activity',
    'error',
  ]),
  scope: z.string().optional(),
});

export const bodySchema = z.object({
  id: z.string().min(1).optional(),
  scope: z.string().optional(),
  enabled: z.boolean().optional(),
  logToConsole: z.boolean().optional(),
  filter: z.array(z.string()).readonly().optional(),
});

export type SignalPayload = z.infer<typeof signalSchema>;
export type TelemetryEvent = z.infer<typeof telemetryEventSchema>;
export type Body = z.infer<typeof bodySchema>;

