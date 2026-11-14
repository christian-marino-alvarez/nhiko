import { z } from 'zod';
import {
  summarizerSummarizePayloadSchema,
  summarizerSummarizedResultSchema,
  summarizerDestroyPayloadSchema,
  summarizerErrorSchema,
  summarizerBodySchema,
} from './schema.mjs';

export type SummarizerSummarizePayload = z.infer<typeof summarizerSummarizePayloadSchema>;
export type SummarizerSummarizedResult = z.infer<typeof summarizerSummarizedResultSchema>;
export type SummarizerDestroyPayload = z.infer<typeof summarizerDestroyPayloadSchema>;
export type SummarizerError = z.infer<typeof summarizerErrorSchema>;
export type SummarizerBody = z.infer<typeof summarizerBodySchema>;
