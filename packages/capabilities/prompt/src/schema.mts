import { z } from 'zod';

export const jsonSchema = z
  .record(z.string(), z.unknown())
  .describe('Especificación estándar de JSON Schema');

export const contractSchema = z.object({
  id: z.string().optional().describe('Identificador de la UCA emisora'),
  purpose: z.string().min(1).describe('Propósito ontológico fundamental de la UCA'),
  personality: z.union([
    z.string(),
    z.record(z.string(), z.unknown()),
  ]).optional().describe('Rasgos de personalidad, tono, actitud y coherencia expresiva de la UCA'),
  intention: z.string().optional().describe('Intención operativa que guía la inferencia'),
  goal: z.string().optional().describe('Objetivo operativo auxiliar o derivado de la intención'),
  limits: z.array(z.string()).readonly().optional().describe('Limitaciones y fronteras estrictas de la inferencia'),
  imagination: z.number().optional().describe('Temperatura o grado de libertad estocástica'),
  outputSchema: z.union([
    z.instanceof(z.ZodType),
    jsonSchema,
  ]).optional().describe('Esquema formal esperado de respuesta (ZodType o JSON Schema)'),
  context: z.record(z.string(), z.unknown()).optional().describe('Contexto de hechos, propiedades y límites de la disposición'),
  systemInstruction: z.string().optional().describe('Instrucción de sistema para la sesión de LanguageModel'),
});

export const promptDeltaChunkSchema = z.object({
  delta: z.string(),
  accumulated: z.string(),
  isLast: z.boolean(),
});

export const inferPayloadSchema = contractSchema.extend({
  sessionId: z.string().optional(),
  streamId: z.string().optional(),
  delta: z.string().optional(),
  accumulated: z.string().optional(),
  isLast: z.boolean().optional(),
  stream: z.instanceof(ReadableStream).optional(),
});

export const streamMetricsSchema = z.object({
  sessionAcquireMs: z.number().nonnegative().describe('Tiempo empleado en adquirir o clonar la sesión de LanguageModel (ms)'),
  firstChunkMs: z.number().nonnegative().describe('Tiempo hasta el primer chunk (TTFT) desde el inicio del stream (ms)'),
  totalDurationMs: z.number().nonnegative().describe('Tiempo total de recepción y procesamiento del stream (ms)'),
  chunkCount: z.number().int().nonnegative().describe('Número total de chunks delta recibidos en el stream'),
  totalChars: z.number().int().nonnegative().describe('Longitud total en caracteres de la respuesta acumulada'),
});

export const firstChunkResultSchema = z.object({
  firstChunkMs: z.number().nonnegative(),
  sessionAcquireMs: z.number().nonnegative(),
  firstChunk: z.string(),
  firstChunkLength: z.number().int().nonnegative(),
  streamId: z.string().optional(),
  purpose: z.string().optional(),
  intention: z.string().optional(),
});

export const inferResultSchema = z.object({
  request: inferPayloadSchema.optional(),
  response: z.string().optional(),
  data: z.unknown().optional(),
  context: z.unknown().optional(),
  metrics: streamMetricsSchema.optional(),
});

export const streamResultSchema = z.object({
  request: inferPayloadSchema.optional(),
  streamId: z.string().optional(),
  stream: z.instanceof(ReadableStream),
  context: z.unknown().optional(),
});

export const abortPayloadSchema = z.object({
  sessionId: z.string().optional(),
  streamId: z.string().optional(),
});

export const preparePayloadSchema = z.object({
  sessionId: z.string().optional(),
  systemInstruction: z.string().optional(),
  outputSchema: z.union([
    z.instanceof(z.ZodType),
    jsonSchema,
  ]).optional(),
}).optional();

export const progressResultSchema = z.object({
  loaded: z.number().nonnegative(),
  total: z.number().positive(),
  percent: z.number().min(0).max(100),
  stage: z.enum(['checking', 'downloading', 'configuring', 'ready']).optional(),
});

export const availabilityResultSchema = z.object({
  availability: z.string(),
  supported: z.boolean(),
  percent: z.number().min(0).max(100).optional(),
});

export const errorPayloadSchema = z.object({
  error: z.string(),
  context: z.unknown().optional(),
});

export const bodySchema = z.object({
  id: z.string().optional(),
  language: z.string().optional(),
  imagination: z.number().optional(),
  systemInstruction: z.string().optional(),
});

export type Contract = z.infer<typeof contractSchema>;
export type PromptDeltaChunk = z.infer<typeof promptDeltaChunkSchema>;
export type InferPayload = z.infer<typeof inferPayloadSchema>;
export type StreamMetrics = z.infer<typeof streamMetricsSchema>;
export type FirstChunkResult = z.infer<typeof firstChunkResultSchema>;
export type InferResult = z.infer<typeof inferResultSchema>;
export type StreamResult = {
  readonly request?: InferPayload;
  readonly streamId?: string;
  readonly stream: ReadableStream<string>;
  readonly context?: unknown;
};
export type AbortPayload = z.infer<typeof abortPayloadSchema>;
export type PreparePayload = z.infer<typeof preparePayloadSchema>;
export type ProgressResult = z.infer<typeof progressResultSchema>;
export type AvailabilityResult = z.infer<typeof availabilityResultSchema>;
export type ErrorPayload = z.infer<typeof errorPayloadSchema>;
export type Body = z.infer<typeof bodySchema>;
