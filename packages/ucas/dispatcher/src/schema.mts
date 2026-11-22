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
  targetEvent: z.string().optional(),
});

const dispatcherContextFields = {
  userText: z.string(),
  goal: z.string().optional(),
  context: z.string().optional(),
  requirements: z.record(z.string(), z.unknown()).optional(),
  workflowState: z.string().optional(),
  tools: z.array(dispatcherToolDescriptorSchema).optional(),
};

export const dispatcherNavigatePayloadSchema = z.object({
  ...dispatcherContextFields,
  navigationStatus: z.enum(['idle', 'onsearch', 'onpage']).default('idle'),
  currentUrl: z.string().optional(),
  openTabs: z
    .array(
      z.object({
        id: z.number().optional(),
        title: z.string().optional(),
        url: z.string().optional(),
      }),
    )
    .optional(),
  visibleLinks: z
    .array(
      z.object({
        text: z.string().optional(),
        url: z.string(),
      }),
    )
    .optional(),
});

export const dispatcherInteractPayloadSchema = z.object({
  ...dispatcherContextFields,
  url: z.string(),
  title: z.string().optional(),
  clickable: z
    .array(
      z.object({
        text: z.string().optional(),
        selector: z.string().optional(),
        role: z.string().optional(),
      }),
    )
    .optional(),
  fillable: z
    .array(
      z.object({
        label: z.string().optional(),
        placeholder: z.string().optional(),
        selector: z.string().optional(),
      }),
    )
    .optional(),
  filters: z
    .array(
      z.object({
        label: z.string().optional(),
        type: z.string().optional(),
        options: z.array(z.string()).optional(),
      }),
    )
    .optional(),
});

export const dispatcherAnalyzePayloadSchema = z.object({
  ...dispatcherContextFields,
});

export const dispatcherStorePayloadSchema = z.object({
  ...dispatcherContextFields,
  userData: z.record(z.string(), z.unknown()).optional(),
});

export const dispatcherDecisionSchema = z.object({
  tool: z.string().min(1),
  args: z.record(z.string(), z.unknown()).default({}),
});

export function buildDispatcherToolJsonSchema(
  domain: 'navigate' | 'interact' | 'analyze' | 'store',
): Record<string, unknown> {
  let schema: Record<string, unknown>;

  if (domain === 'navigate') {
    schema = {
      type: 'object',
      properties: {
        tool: {
          type: 'string',
          enum: ['search', 'navigate', 'open_tab', 'focus', 'close_tab'],
        },
        args: {
          type: 'object',
          properties: {
            query: { type: 'string' },
            location: { type: 'string' },
            portal: { type: 'string' },
            url: { type: 'string' },
            tabId: { type: 'number' },
            windowId: { type: 'number' },
            active: { type: 'boolean' },
          },
          additionalProperties: false,
        },
      },
      required: ['tool', 'args'],
      additionalProperties: false,
    };
  } else if (domain === 'interact') {
    schema = {
      type: 'object',
      properties: {
        tool: {
          type: 'string',
          enum: [
            'click_element',
            'fill_input',
            'select_option',
            'filter_page',
            'scroll_page',
            'inspect_page',
          ],
        },
        args: {
          type: 'object',
          properties: {
            text: { type: 'string' },
            selector: { type: 'string' },
            role: { type: 'string' },
            value: { type: 'string' },
            submit: { type: 'boolean' },
            direction: { type: 'string', enum: ['down', 'up'] },
            propertyType: { type: 'string' },
            location: { type: 'string' },
            minPrice: { type: 'number' },
            maxPrice: { type: 'number' },
            minRooms: { type: 'number' },
          },
          additionalProperties: false,
        },
      },
      required: ['tool', 'args'],
      additionalProperties: false,
    };
  } else if (domain === 'store') {
    schema = {
      type: 'object',
      properties: {
        tool: {
          type: 'string',
          enum: ['save_requirements', 'save_user_data'],
        },
        args: {
          type: 'object',
          properties: {
            operation: {
              type: 'string',
              enum: ['buy', 'rent', 'new_build', 'investment'],
            },
            buildingType: {
              type: 'string',
              enum: ['new_build', 'resale', 'indifferent'],
            },
            propertyTypes: { type: 'array', items: { type: 'string' } },
            zones: { type: 'array', items: { type: 'string' } },
            minPrice: { type: 'number' },
            maxPrice: { type: 'number' },
            minRooms: { type: 'number' },
            minBathrooms: { type: 'number' },
            minAreaM2: { type: 'number' },
            minFloor: { type: 'number' },
            mustHave: { type: 'array', items: { type: 'string' } },
            dealBreakers: { type: 'array', items: { type: 'string' } },
            lifestyleNotes: { type: 'string' },
            name: { type: 'string' },
            phone: { type: 'string' },
            email: { type: 'string' },
            notes: { type: 'string' },
          },
          additionalProperties: false,
        },
      },
      required: ['tool', 'args'],
      additionalProperties: false,
    };
  } else {
    schema = {
      type: 'object',
      properties: {
        tool: {
          type: 'string',
          enum: [
            'save_requirements',
            'save_user_data',
            'get_requirements',
            'query_properties',
            'query_advisor_knowledge',
            'build_user_report',
          ],
        },
        args: {
          type: 'object',
          properties: {
            query: { type: 'string' },
            category: { type: 'string' },
            operation: {
              type: 'string',
              enum: ['buy', 'rent', 'new_build', 'investment'],
            },
            buildingType: {
              type: 'string',
              enum: ['new_build', 'resale', 'indifferent'],
            },
            zones: { type: 'array', items: { type: 'string' } },
            minRooms: { type: 'number' },
            maxPrice: { type: 'number' },
          },
          additionalProperties: false,
        },
      },
      required: ['tool', 'args'],
      additionalProperties: false,
    };
  }

  return schema;
}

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
 * active WebMCP descriptors provided for the current workflow state.
 */
export function buildDynamicDispatcherToolJsonSchema(
  tools: DispatcherToolDescriptorInput[] | undefined,
  fallbackDomain: 'navigate' | 'interact' | 'analyze' | 'store',
): Record<string, unknown> {
  let schema: Record<string, unknown>;

  if (tools && tools.length > 0) {
    const toolNames = Array.from(new Set(tools.map((tool) => tool.name)));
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

    schema = {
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
  } else {
    schema = buildDispatcherToolJsonSchema(fallbackDomain);
  }

  return schema;
}

/**
 * Formats WebMCP tool descriptors into a compact prompt section for Nano inference.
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
