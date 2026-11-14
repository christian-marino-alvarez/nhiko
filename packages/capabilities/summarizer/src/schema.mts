import { z } from 'zod';
import {
  SummarizerType,
  SummarizerFormat,
  SummarizerLength,
} from './constants.mjs';

export const summarizerSummarizePayloadSchema = z.object({
  text: z.string().min(1),
  context: z.string().optional(),
  type: z
    .enum([
      SummarizerType.KEY_POINTS,
      SummarizerType.TLDR,
      SummarizerType.TEASER,
      SummarizerType.HEADLINE,
    ])
    .optional(),
  format: z
    .enum([SummarizerFormat.PLAIN_TEXT, SummarizerFormat.MARKDOWN])
    .optional(),
  length: z
    .enum([
      SummarizerLength.SHORT,
      SummarizerLength.MEDIUM,
      SummarizerLength.LONG,
    ])
    .optional(),
  language: z.string().optional(),
  requestId: z.string().optional(),
});

export const summarizerSummarizedResultSchema = z.object({
  summary: z.string(),
  requestId: z.string().optional(),
  sourceLength: z.number().int().nonnegative(),
  summaryLength: z.number().int().nonnegative(),
  usedFallback: z.boolean().optional(),
});

export const summarizerDestroyPayloadSchema = z.object({}).passthrough();

export const summarizerErrorSchema = z.object({
  operation: z.string(),
  message: z.string(),
  requestId: z.string().optional(),
});

export const summarizerBodySchema = z.object({
  summarizedEventId: z.number().optional(),
  errorEventId: z.number().optional(),
  lastSummarized: summarizerSummarizedResultSchema.optional(),
  lastError: summarizerErrorSchema.optional(),
});
