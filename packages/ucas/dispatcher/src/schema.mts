import { z } from 'zod';

export const webMcpToolAnnotationsSchema = z.object({
  readOnlyHint: z.boolean().optional(),
  destructiveHint: z.boolean().optional(),
  idempotentHint: z.boolean().optional(),
  openWorldHint: z.boolean().optional(),
  consequentialHint: z.boolean().optional(),
  untrustedContentHint: z.boolean().optional(),
});

export const dispatcherToolDescriptorSchema = z.object({
  name: z.string().min(1),
  description: z.string().min(1),
  inputSchema: z.object({
    type: z.literal('object'),
    properties: z.record(z.string(), z.record(z.string(), z.unknown())),
    required: z.array(z.string()).optional(),
  }),
  annotations: webMcpToolAnnotationsSchema.optional(),
  targetEvent: z.string().min(1),
});

export const dispatcherDispatchPayloadSchema = z.object({
  requestId: z.string().optional(),
  language: z.string().optional(),
  workflowState: z.string().optional(),
  instruction: z.string().optional(),
  userText: z.string(),
  goal: z.string().optional(),
  context: z.record(z.string(), z.unknown()).optional(),
  tools: z.array(dispatcherToolDescriptorSchema).min(1),
});

export const dispatcherDecisionSchema = z.object({
  tool: z.string().min(1),
  args: z.record(z.string(), z.unknown()).default({}),
  missingFilters: z.array(z.string()).optional(),
});

type DispatcherToolDescriptorInput = z.infer<typeof dispatcherToolDescriptorSchema>;

function sanitizeSchemaPropertyForGbnf(
  propSchema: Record<string, unknown>,
): Record<string, unknown> {
  const propType = typeof propSchema.type === 'string' ? propSchema.type : 'string';
  const sanitized: Record<string, unknown> = { type: propType };

  if (Array.isArray(propSchema.enum) && propSchema.enum.length > 0) {
    sanitized.enum = [...propSchema.enum];
  }

  if (propType === 'array') {
    const rawItems =
      propSchema.items && typeof propSchema.items === 'object'
        ? (propSchema.items as Record<string, unknown>)
        : { type: 'string' };
    sanitized.items = sanitizeSchemaPropertyForGbnf(rawItems);
  } else if (
    propType === 'object' &&
    propSchema.properties &&
    typeof propSchema.properties === 'object'
  ) {
    const nestedProps: Record<string, unknown> = {};
    for (const [key, nested] of Object.entries(
      propSchema.properties as Record<string, unknown>,
    )) {
      if (nested && typeof nested === 'object') {
        nestedProps[key] = sanitizeSchemaPropertyForGbnf(
          nested as Record<string, unknown>,
        );
      }
    }
    if (Object.keys(nestedProps).length > 0) {
      sanitized.properties = nestedProps;
      sanitized.additionalProperties = false;
    }
  }

  return sanitized;
}

function mergeGbnfPropertySchemas(
  existing: Record<string, unknown>,
  incoming: Record<string, unknown>,
): Record<string, unknown> {
  let merged = existing;
  if (existing.type === incoming.type) {
    if (Array.isArray(existing.enum) && Array.isArray(incoming.enum)) {
      const union = Array.from(new Set([...existing.enum, ...incoming.enum]));
      merged = { ...existing, enum: union };
    } else if (Array.isArray(existing.enum) && !Array.isArray(incoming.enum)) {
      const { enum: _dropped, ...widened } = existing;
      merged = widened;
    }
  }
  return merged;
}

/**
 * Builds a Chrome-GBNF-compatible JSON Schema constrained strictly to the
 * active WebMCP descriptors provided for the current dispatch turn.
 */
export function buildDynamicDispatcherToolJsonSchema(
  tools: DispatcherToolDescriptorInput[],
  workflowState?: string,
): Record<string, unknown> {
  const toolNames = Array.from(new Set(tools.map((tool) => tool.name)));
  if (workflowState === 'interaction' && !toolNames.includes('report_missing_filters')) {
    toolNames.push('report_missing_filters');
  }
  const mergedProperties: Record<string, Record<string, unknown>> = {};

  for (const tool of tools) {
    const entries = Object.entries(tool.inputSchema?.properties ?? {});
    for (const [propName, propSchema] of entries) {
      if (propSchema && typeof propSchema === 'object') {
        const sanitized = sanitizeSchemaPropertyForGbnf(propSchema);
        mergedProperties[propName] = mergedProperties[propName]
          ? mergeGbnfPropertySchemas(mergedProperties[propName], sanitized)
          : sanitized;
      }
    }
  }

  const schemaProperties: Record<string, unknown> = {
    tool: {
      type: 'string',
      enum: toolNames,
    },
    args: {
      type: 'object',
      properties: mergedProperties,
      additionalProperties: false,
    },
  };
  if (workflowState === 'interaction') {
    schemaProperties.missingFilters = {
      type: 'array',
      items: { type: 'string' },
    };
  }

  return {
    type: 'object',
    properties: schemaProperties,
    required: ['tool', 'args'],
    additionalProperties: false,
  };
}

/**
 * Formats WebMCP tool descriptors into a compact prompt section for tool inference.
 */
export function formatDispatcherToolsForPrompt(
  tools: DispatcherToolDescriptorInput[],
): string {
  const lines = tools.map((tool) => {
    const requiredSet = new Set(tool.inputSchema?.required ?? []);
    const propEntries = Object.entries(tool.inputSchema?.properties ?? {});
    const paramsSummary = propEntries
      .map(([name, propSchema]) => {
        const typeLabel = typeof propSchema.type === 'string' ? propSchema.type : 'string';
        const enumLabel =
          Array.isArray(propSchema.enum) && propSchema.enum.length > 0
            ? `[${propSchema.enum.map(String).join('|')}]`
            : '';
        const reqMark = requiredSet.has(name) ? '*' : '';
        return `${name}${reqMark}:${typeLabel}${enumLabel}`;
      })
      .join(', ');
    return `- ${tool.name}: ${tool.description} | args: {${paramsSummary}}`;
  });
  return lines.join('\n');
}
