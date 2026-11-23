import { z } from 'zod';
import {
  clickInputSchema,
  fillInputSchema,
  selectInputSchema,
  filterInputSchema,
  inspectInputSchema,
  scrollInputSchema,
  pageActionCatalogSchema,
} from '@nhiko/capability-dom/schema';

export const pageInteractionVerbSchema = z.enum([
  'click',
  'fill',
  'select',
  'filter',
  'inspect',
  'scroll',
]);

export const pageInteractionPendingCommandSchema = z.object({
  verb: pageInteractionVerbSchema,
  payload: z.record(z.string(), z.unknown()),
  callId: z.string().optional(),
});

export const pageInteractionResultSchema = z.object({
  verb: pageInteractionVerbSchema,
  success: z.boolean(),
  detail: z.record(z.string(), z.unknown()).optional(),
  timestamp: z.number(),
});

export const pageInteractionErrorSchema = z.object({
  operation: z.string(),
  message: z.string(),
});

export const webMcpToolAnnotationsSchema = z.object({
  readOnlyHint: z.boolean().optional(),
  consequentialHint: z.boolean().optional(),
  untrustedContentHint: z.boolean().optional(),
});

export const pageInteractionToolDefinitionSchema = z.object({
  name: z.string().min(1).describe('WebMCP tool identifier in snake_case'),
  description: z.string().min(1).describe('Concise operational description for the agent'),
  inputSchema: z.record(z.string(), z.unknown()).describe('Strict JSON Schema of input parameters (WebMCP)'),
  annotations: webMcpToolAnnotationsSchema.describe('WebMCP safety and side-effect hints'),
});

export const pageInteractionBodySchema = z.object({
  status: z.enum(['idle', 'acting', 'error']),
  lastCatalog: pageActionCatalogSchema.optional(),
  catalogEventId: z.number().int(),
  lastDomSession: z.record(z.string(), z.unknown()).nullable().optional(),
  domSessionEventId: z.number().int().default(0),
  lastActionResult: pageInteractionResultSchema.optional(),
  resultEventId: z.number().int(),
  pendingDomCommand: pageInteractionPendingCommandSchema.optional(),
  commandSequenceId: z.number().int(),
  lastProcessedCallId: z.string().optional(),
  lastError: pageInteractionErrorSchema.optional(),
  errorEventId: z.number().int(),
});

export function sanitizePageInteractionFilterPayload(
  payload: Record<string, unknown>,
  requirements?: Record<string, unknown>,
): Record<string, unknown> {
  const cleanedArgs: Record<string, unknown> = { ...payload };
  const req = requirements ?? {};
  const positiveKeys = [
    'minPrice',
    'maxPrice',
    'minRooms',
    'minBathrooms',
    'minAreaM2',
    'minFloor',
  ];

  for (const key of positiveKeys) {
    const rawVal = cleanedArgs[key];
    if (
      rawVal === null ||
      (typeof rawVal === 'number' && (!Number.isFinite(rawVal) || rawVal <= 0))
    ) {
      delete cleanedArgs[key];
    }
  }

  const argMin = typeof cleanedArgs.minPrice === 'number' ? cleanedArgs.minPrice : NaN;
  const argMax = typeof cleanedArgs.maxPrice === 'number' ? cleanedArgs.maxPrice : NaN;
  const reqMin = typeof req.minPrice === 'number' && req.minPrice > 0 ? req.minPrice : 0;
  if (Number.isFinite(argMin) && Number.isFinite(argMax) && argMin >= argMax) {
    if (!(reqMin > 0 && reqMin === argMin)) {
      delete cleanedArgs.minPrice;
    }
  }

  const reqMax = typeof req.maxPrice === 'number' && req.maxPrice > 0 ? req.maxPrice : 0;
  const effectiveMax = Number.isFinite(argMax) && argMax > 0 ? argMax : reqMax;
  if (cleanedArgs.operation === 'rent' && req.operation !== 'rent') {
    if (req.operation === 'buy' || effectiveMax >= 50000) {
      cleanedArgs.operation = 'buy';
    } else {
      delete cleanedArgs.operation;
    }
  }

  if (Array.isArray(cleanedArgs.features)) {
    const cleanFeatures = cleanedArgs.features
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      .map((item) => item.trim());
    if (cleanFeatures.length > 0) {
      cleanedArgs.features = cleanFeatures;
    } else {
      delete cleanedArgs.features;
    }
  }

  return cleanedArgs;
}

export {
  clickInputSchema,
  fillInputSchema,
  selectInputSchema,
  filterInputSchema,
  inspectInputSchema,
  scrollInputSchema,
  pageActionCatalogSchema,
};
