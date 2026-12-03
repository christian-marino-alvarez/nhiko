import { z } from 'zod';

/**
 * Runtime guard for Web ReadableStream values passed into LlmStreamPayload.
 */
export function isReadableStreamLike(val: unknown): boolean {
  return typeof val === 'object' && val !== null && 'getReader' in val;
}

/**
 * Refinement guard ensuring either prompt text or an input stream is provided.
 */
export function hasPromptOrStream(data: {
  prompt?: string;
  stream?: ReadableStream<unknown>;
}): boolean {
  return Boolean(data.prompt?.trim() || data.stream);
}

function resolveEnumTypeName(
  enumValues: readonly string[],
  enumRegistry?: Record<string, readonly string[]>,
): string | null {
  let matchedName: string | null = null;
  if (enumRegistry && enumValues.length > 0) {
    for (const [enumName, registeredValues] of Object.entries(enumRegistry)) {
      const isExactMatch =
        registeredValues.length === enumValues.length &&
        registeredValues.every((value, index) => value === enumValues[index]);
      if (isExactMatch) {
        matchedName = enumName;
        break;
      }
    }
  }
  return matchedName;
}

/**
 * Formats named finite enum lists into a readable ENUMS prompt block.
 */
export function formatEnumsForPrompt(
  enums: Record<string, readonly string[]>,
  title: string = 'ENUMS',
): string {
  const normalized: Record<string, string[]> = {};
  for (const [key, values] of Object.entries(enums)) {
    normalized[key] = [...values];
  }
  return `${title}:\n${JSON.stringify(normalized, null, 2)}`;
}

/**
 * Formats enum dictionaries with per-value descriptions for prompt headers.
 */
export function formatDescribedEnumsForPrompt(
  enums: Record<string, Record<string, string>>,
  title: string = 'ENUMS',
  description?: string,
): string {
  const header = description ? `${title} (${description}):` : `${title}:`;
  return `${header}\n${JSON.stringify(enums, null, 2)}`;
}

function formatObjectPropertiesTemplate(
  properties: Record<string, unknown>,
  enumRegistry?: Record<string, readonly string[]>,
): Record<string, unknown> {
  const obj: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(properties)) {
    if (child && typeof child === 'object') {
      obj[key] = formatJsonSchemaTemplateForPrompt(
        child as Record<string, unknown>,
        enumRegistry,
      );
    }
  }
  return obj;
}

function formatArrayItemsTemplate(
  itemsNode: Record<string, unknown>,
  description: string,
  enumRegistry?: Record<string, readonly string[]>,
): unknown {
  let formatted: unknown;
  if (itemsNode.properties && typeof itemsNode.properties === 'object') {
    formatted = [formatJsonSchemaTemplateForPrompt(itemsNode, enumRegistry)];
  } else {
    const itemEnum = Array.isArray(itemsNode.enum)
      ? itemsNode.enum.filter((v): v is string => typeof v === 'string')
      : [];
    const itemEnumRef = resolveEnumTypeName(itemEnum, enumRegistry);
    const fallbackEnum = itemEnum.length > 0 ? itemEnum.join('|') : String(itemsNode.type ?? 'string');
    const itemHint = itemEnumRef ?? fallbackEnum;
    formatted = description ? `[${itemHint}] - ${description}` : `[${itemHint}]`;
  }
  return formatted;
}

/**
 * Converts a JSON Schema node into a concise key:value template for system prompts.
 */
export function formatJsonSchemaTemplateForPrompt(
  node: Record<string, unknown>,
  enumRegistry?: Record<string, readonly string[]>,
): unknown {
  const description = typeof node.description === 'string' ? node.description.trim() : '';
  const enumValues = Array.isArray(node.enum)
    ? node.enum.filter((v): v is string => typeof v === 'string')
    : [];
  let result: unknown = description || String(node.type ?? 'any');

  const isArrayWithItems =
    Boolean(node.items && typeof node.items === 'object' && !Array.isArray(node.items));

  if (node.properties && typeof node.properties === 'object') {
    result = formatObjectPropertiesTemplate(
      node.properties as Record<string, unknown>,
      enumRegistry,
    );
  } else if (isArrayWithItems) {
    result = formatArrayItemsTemplate(
      node.items as Record<string, unknown>,
      description,
      enumRegistry,
    );
  } else if (enumValues.length > 0) {
    const enumRef = resolveEnumTypeName(enumValues, enumRegistry);
    const enumHint = enumRef ?? enumValues.join('|');
    result = description ? `${enumHint} - ${description}` : enumHint;
  }

  return result;
}

/**
 * Serializes a Zod schema into a compact described prompt block.
 */
export function formatZodSchemaDescriptionsForPrompt(
  schema: z.ZodType,
  title: string,
  enumRegistry?: Record<string, readonly string[]>,
): string {
  const rawJsonSchema = z.toJSONSchema(schema) as Record<string, unknown>;
  const rootDescription =
    typeof rawJsonSchema.description === 'string' ? rawJsonSchema.description.trim() : '';
  const template = formatJsonSchemaTemplateForPrompt(rawJsonSchema, enumRegistry);
  const header = rootDescription ? `${title} (${rootDescription}):` : `${title}:`;
  return `${header}\n${JSON.stringify(template, null, 2)}`;
}
