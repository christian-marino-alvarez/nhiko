import { z } from 'zod';

export const auditDispositionPayloadSchema = z.object({
  targetId: z.string().min(1),
  disposition: z.record(z.string(), z.unknown()),
});

export const auditResultSchema = z.object({
  score: z.number().min(0).max(100),
  shouldOptimize: z.boolean(),
  diagnosis: z.string().min(1),
  optimizedStatus: z.string().optional(),
});

export const optimizedPayloadSchema = z.object({
  targetId: z.string().min(1),
  score: z.number().min(0).max(100),
  diagnosis: z.string().min(1),
  optimizedStatus: z.string().optional(),
});

export const errorReportPayloadSchema = z.object({
  source: z.string().min(1),
  error: z.string().min(1),
  context: z.record(z.string(), z.unknown()).optional(),
});

export const errorResolutionSchema = z.object({
  severity: z.enum(['low', 'medium', 'high']),
  diagnosis: z.string().min(1),
  recoveryStatus: z.string().min(1),
});

export const recoveredPayloadSchema = z.object({
  source: z.string().min(1),
  severity: z.enum(['low', 'medium', 'high']),
  diagnosis: z.string().min(1),
  recoveryStatus: z.string().min(1),
});

export const bodySchema = z.object({
  id: z.string().optional(),
  context: z.string().optional(),
  imagination: z.number().optional(),
  lastScore: z.number().optional(),
  lastDiagnosis: z.string().optional(),
});

export type AuditDispositionPayload = z.infer<typeof auditDispositionPayloadSchema>;
export type AuditResult = z.infer<typeof auditResultSchema>;
export type OptimizedPayload = z.infer<typeof optimizedPayloadSchema>;
export type ErrorReportPayload = z.infer<typeof errorReportPayloadSchema>;
export type ErrorResolution = z.infer<typeof errorResolutionSchema>;
export type RecoveredPayload = z.infer<typeof recoveredPayloadSchema>;
export type Body = z.infer<typeof bodySchema>;

