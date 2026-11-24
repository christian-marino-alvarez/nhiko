import { z } from 'zod';
import {
  formatJsonSchemaTemplateForPrompt,
  formatZodSchemaDescriptionsForPrompt,
  workflowStateSchema,
  workflowToolDescriptorSchema,
} from '@nhiko/capability-workflow/schema';
import { PAGE_NAVIGATION_TOOL_NAMES } from './constants.mjs';

export const dispatcherToolCallResponseSchema = z
  .object({
    tool: z
      .string()
      .describe('Exact tool name from AVAILABLE_TOOLS that satisfies PURPOSE.'),
    args: z
      .record(z.string(), z.unknown())
      .describe(
        'Arguments for the chosen tool matching its args template. Include ONLY values explicitly present in CONTEXT; omit unstated optional fields.',
      ),
  })
  .describe('Raw JSON object (no markdown fences) for a single WebMCP tool call.');

export const DISPATCHER_RESPONSE_SCHEMA_PROMPT_BLOCK =
  formatZodSchemaDescriptionsForPrompt(
    dispatcherToolCallResponseSchema,
    'RESPONSE_SCHEMA',
  );

export const dispatcherContextBundleSchema = z.object({
  context: z.record(z.string(), z.unknown()),
  state: workflowStateSchema,
  tools: z.array(workflowToolDescriptorSchema).min(1),
});

export const dispatcherDispatchPayloadSchema = z.object({
  requestId: z.string().optional(),
  language: z.string().optional(),
  purpose: z.string().min(1),
  context: dispatcherContextBundleSchema,
});

export const dispatcherCancelPayloadSchema = z
  .object({
    reason: z.string().optional(),
  })
  .optional();

export const dispatcherActiveCallSchema = z.object({
  callId: z.string(),
  requestId: z.string().optional(),
  purpose: z.string(),
  tool: z.string(),
  targetEvent: z.string(),
  args: z.record(z.string(), z.unknown()),
  state: workflowStateSchema,
  expectsNavigationLoad: z.boolean(),
  startedAt: z.number(),
});

export const dispatcherCompletedResultSchema = z.object({
  callId: z.string(),
  requestId: z.string().optional(),
  purpose: z.string(),
  tool: z.string(),
  targetEvent: z.string(),
  args: z.record(z.string(), z.unknown()),
  state: workflowStateSchema,
  result: z.record(z.string(), z.unknown()),
  summary: z.string(),
  timestamp: z.number(),
});

export const dispatcherFailedResultSchema = z.object({
  callId: z.string().optional(),
  requestId: z.string().optional(),
  purpose: z.string().optional(),
  tool: z.string().optional(),
  state: workflowStateSchema.optional(),
  operation: z.string(),
  message: z.string(),
  timestamp: z.number(),
});

export const dispatcherPageChangedResultSchema = z.object({
  title: z.string(),
  eventType: z.string().optional(),
  catalog: z.record(z.string(), z.unknown()).optional(),
  summary: z.string(),
  timestamp: z.number(),
});

export const dispatcherStoreCommandSchema = z.object({
  event: z.string(),
  value: z.record(z.string(), z.unknown()),
});

export const dispatcherBodySchema = z.object({
  llmSessionReady: z.boolean(),
  llmSessionCreationId: z.number().int(),
  llmInferEventId: z.number().int(),
  pendingLlmInferPayload: z.record(z.string(), z.unknown()).nullable(),
  activeDispatch: dispatcherDispatchPayloadSchema.nullable(),
  activeToolCall: dispatcherActiveCallSchema.nullable(),
  awaitingPageInspectForNav: z
    .object({
      title: z.string(),
      eventType: z.string().optional(),
      fromActiveCall: dispatcherActiveCallSchema.nullable(),
    })
    .nullable(),
  lastHandledNavSignature: z.string(),
  storeDispatchEventId: z.number().int(),
  pendingStoreDispatch: dispatcherStoreCommandSchema.nullable(),
  completedEventId: z.number().int(),
  pendingCompletedResult: dispatcherCompletedResultSchema.nullable(),
  failedEventId: z.number().int(),
  pendingFailedResult: dispatcherFailedResultSchema.nullable(),
  pageChangedEventId: z.number().int(),
  pendingPageChangedResult: dispatcherPageChangedResultSchema.nullable(),
});

export function isNavigationLoadTool(toolName: string): boolean {
  return (PAGE_NAVIGATION_TOOL_NAMES as readonly string[]).includes(toolName);
}

function resolveTargetToolsForPurpose(
  tools: ReadonlyArray<z.infer<typeof workflowToolDescriptorSchema>>,
  purpose?: string,
): ReadonlyArray<z.infer<typeof workflowToolDescriptorSchema>> {
  const normalizedPurpose = (purpose ?? '').trim();
  const exactMatch = normalizedPurpose
    ? tools.find((tool) => tool.name === normalizedPurpose)
    : undefined;
  return exactMatch ? [exactMatch] : tools;
}

export function buildDispatcherToolCallJsonSchema(
  tools: ReadonlyArray<z.infer<typeof workflowToolDescriptorSchema>>,
  purpose?: string,
): Record<string, unknown> {
  const scopedTools = resolveTargetToolsForPurpose(tools, purpose);
  const toolNames = scopedTools.map((tool) => tool.name);
  const mergedProperties: Record<string, unknown> = {};

  for (const tool of scopedTools) {
    const props = (tool.inputSchema?.properties ?? {}) as Record<string, unknown>;
    for (const [key, schemaDef] of Object.entries(props)) {
      if (!(key in mergedProperties)) {
        mergedProperties[key] = schemaDef;
      }
    }
  }

  return {
    type: 'object',
    properties: {
      tool: {
        type: 'string',
        enum: toolNames,
      },
      args: {
        type: 'object',
        properties: mergedProperties,
        additionalProperties: false,
      },
    },
    required: ['tool', 'args'],
    additionalProperties: false,
  };
}

const DISPATCHER_OMITTED_INPUT_KEYS = new Set([
  'savedStorageAvailable',
  'savedStorageHint',
  'savedRequirements',
  'requirements',
]);

export function buildDispatcherInferencePrompt(
  payload: z.infer<typeof dispatcherDispatchPayloadSchema>,
): string {
  const scopedTools = resolveTargetToolsForPurpose(payload.context.tools, payload.purpose);
  const toolsTemplate: Record<string, unknown> = {};
  for (const tool of scopedTools) {
    const rawSchema = (tool.inputSchema ?? {}) as Record<string, unknown>;
    const hasProps =
      rawSchema.properties &&
      typeof rawSchema.properties === 'object' &&
      Object.keys(rawSchema.properties as Record<string, unknown>).length > 0;
    toolsTemplate[tool.name] = {
      description: tool.description,
      args: hasProps ? formatJsonSchemaTemplateForPrompt(rawSchema) : {},
    };
  }

  const state = payload.context.state;
  const compactContext: Record<string, unknown> = {
    state: state.current,
  };
  const filteredInput: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(state.input)) {
    if (!DISPATCHER_OMITTED_INPUT_KEYS.has(key) && value !== undefined && value !== null) {
      filteredInput[key] = value;
    }
  }
  if (Object.keys(filteredInput).length > 0) {
    compactContext.input = filteredInput;
  }
  if (Object.keys(state.output).length > 0) {
    compactContext.output = state.output;
  }
  for (const [key, value] of Object.entries(payload.context.context)) {
    if (
      key !== 'input' &&
      key !== 'output' &&
      key !== 'state' &&
      !DISPATCHER_OMITTED_INPUT_KEYS.has(key) &&
      value !== undefined &&
      value !== null &&
      (typeof value !== 'object' || Object.keys(value as Record<string, unknown>).length > 0)
    ) {
      compactContext[key] = value;
    }
  }

  return [
    DISPATCHER_RESPONSE_SCHEMA_PROMPT_BLOCK,
    `AVAILABLE_TOOLS:\n${JSON.stringify(toolsTemplate, null, 2)}`,
    `CONTEXT: ${JSON.stringify(compactContext)}`,
    `PURPOSE: ${payload.purpose}`,
  ].join('\n\n');
}

export function parseSelectedToolCall(
  rawText: string,
  tools: ReadonlyArray<z.infer<typeof workflowToolDescriptorSchema>>,
): {
  descriptor: z.infer<typeof workflowToolDescriptorSchema>;
  args: Record<string, unknown>;
} | null {
  let resolved: {
    descriptor: z.infer<typeof workflowToolDescriptorSchema>;
    args: Record<string, unknown>;
  } | null = null;

  try {
    const trimmed = rawText.trim();
    const jsonStart = trimmed.indexOf('{');
    const jsonEnd = trimmed.lastIndexOf('}');
    if (jsonStart >= 0 && jsonEnd > jsonStart) {
      const parsed = JSON.parse(trimmed.slice(jsonStart, jsonEnd + 1)) as {
        tool?: string;
        name?: string;
        args?: Record<string, unknown>;
        arguments?: Record<string, unknown>;
        parameters?: Record<string, unknown>;
      };
      const candidateName = (parsed.tool ?? parsed.name ?? '').trim();
      const descriptor = tools.find((item) => item.name === candidateName);
      if (descriptor) {
        const fallbackParams = parsed.parameters;
        const unwrappedParams =
          fallbackParams &&
          typeof fallbackParams.properties === 'object' &&
          fallbackParams.properties !== null &&
          !Array.isArray(fallbackParams.properties)
            ? (fallbackParams.properties as Record<string, unknown>)
            : fallbackParams;
        const rawArgs = (parsed.args ?? parsed.arguments ?? unwrappedParams ?? {}) as Record<
          string,
          unknown
        >;
        const allowedProps = new Set(
          Object.keys((descriptor.inputSchema?.properties ?? {}) as Record<string, unknown>),
        );
        const prunedArgs: Record<string, unknown> = {};
        for (const [key, val] of Object.entries(rawArgs)) {
          if ((allowedProps.size === 0 || allowedProps.has(key)) && val !== undefined && val !== null) {
            prunedArgs[key] = val;
          }
        }
        resolved = { descriptor, args: prunedArgs };
      }
    }
  } catch {
    resolved = null;
  }

  return resolved;
}

function stripUrlsFromText(text: string): string {
  return text.replace(/https?:\/\/\S+/gi, '').replace(/\s+/g, ' ').trim();
}

function sanitizeListingItem(item: unknown): string {
  let result: string;
  if (typeof item === 'object' && item !== null) {
    const clean: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(item as Record<string, unknown>)) {
      if (key !== 'url' && key !== 'href' && key !== 'link' && val !== undefined && val !== null) {
        clean[key] = typeof val === 'string' ? stripUrlsFromText(val) : val;
      }
    }
    result = JSON.stringify(clean);
  } else {
    result = stripUrlsFromText(String(item ?? ''));
  }
  return result;
}

export function summarizeToolResultPayload(
  tool: string,
  rawPayload: Record<string, unknown>,
): string {
  const title = typeof rawPayload.title === 'string' ? stripUrlsFromText(rawPayload.title) : '';
  const summaryField =
    typeof rawPayload.summary === 'string'
      ? stripUrlsFromText(rawPayload.summary)
      : typeof rawPayload.message === 'string'
        ? stripUrlsFromText(rawPayload.message)
        : '';

  const listings = Array.isArray(rawPayload.listings)
    ? rawPayload.listings.slice(0, 6).map((item) => sanitizeListingItem(item)).join(' | ')
    : '';
  const links = Array.isArray(rawPayload.links)
    ? rawPayload.links
        .slice(0, 8)
        .map((item) =>
          typeof item === 'object' && item !== null && 'text' in item
            ? String((item as { text?: unknown }).text ?? '')
            : String(item ?? ''),
        )
        .filter(Boolean)
        .join(', ')
    : '';
  const filters = Array.isArray(rawPayload.filters)
    ? rawPayload.filters
        .slice(0, 6)
        .map((item) =>
          typeof item === 'object' && item !== null && 'label' in item
            ? String((item as { label?: unknown }).label ?? '')
            : '',
        )
        .filter(Boolean)
        .join(', ')
    : '';
  const texts = Array.isArray(rawPayload.texts)
    ? rawPayload.texts.slice(0, 5).map((item) => stripUrlsFromText(String(item ?? ''))).join(' | ')
    : '';
  const specs = Array.isArray(rawPayload.specs)
    ? rawPayload.specs.slice(0, 6).map((item) => stripUrlsFromText(String(item ?? ''))).join(' | ')
    : '';

  const parts: string[] = [`Tool "${tool}" completed.`];
  if (title) parts.push(`Page: ${title}`);
  if (summaryField) parts.push(`Summary: ${summaryField}`);
  if (listings) parts.push(`Listings: ${listings}`);
  if (specs) parts.push(`Specs: ${specs}`);
  if (filters) parts.push(`Filters: ${filters}`);
  if (links) parts.push(`Visible links: ${links}`);
  if (texts) parts.push(`Visible texts: ${texts}`);
  if (parts.length === 1) {
    parts.push(`Data: ${stripUrlsFromText(JSON.stringify(rawPayload)).slice(0, 900)}`);
  }

  return parts.join('\n');
}
