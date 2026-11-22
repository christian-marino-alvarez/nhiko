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

export {
  clickInputSchema,
  fillInputSchema,
  selectInputSchema,
  filterInputSchema,
  inspectInputSchema,
  scrollInputSchema,
  pageActionCatalogSchema,
};
