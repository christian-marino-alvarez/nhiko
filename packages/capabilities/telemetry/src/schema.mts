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

export const telemetryLogEntrySchema = z.object({
  ts: z.number(),
  seq: z.number(),
  scope: z.string(),
  line: z.string(),
});

export const telemetryLogBucketSchema = z.object({
  scope: z.string(),
  entries: z.array(telemetryLogEntrySchema),
  updatedAt: z.number(),
});

export type SignalPayload = z.infer<typeof signalSchema>;
export type TelemetryEvent = z.infer<typeof telemetryEventSchema>;
export type Body = z.infer<typeof bodySchema>;
export type TelemetryLogEntry = z.infer<typeof telemetryLogEntrySchema>;
export type TelemetryLogBucket = z.infer<typeof telemetryLogBucketSchema>;

