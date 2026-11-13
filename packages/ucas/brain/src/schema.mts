import { z } from 'zod';

/**
 * Esquema JSON canónico para responseConstraint de Gemini Nano (Chrome Prompt API).
 * Formato estándar JSON Schema estricto requerido por el compilador de gramáticas GBNF en Chromium.
 */
export const BRAIN_RESPONSE_JSON_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    speech: {
      type: 'string',
      description: 'Habla oral limpia sin markdown ni cifras',
    },
    chat: {
      type: 'string',
      description: 'Resumen visual conciso en Markdown',
    },
    actions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          tool: { type: 'string' },
          params: {
            type: 'object',
            properties: {
              query: { type: 'string' },
              url: { type: 'string' },
              type: { type: 'string' },
              direction: { type: 'string' },
              amount: { type: 'number' },
              location: { type: 'string' },
              minRooms: { type: 'number' },
              minFloor: { type: 'number' },
              maxPrice: { type: 'number' },
            },
            additionalProperties: true,
          },
        },
        required: ['tool', 'params'],
      },
    },
  },
  required: ['speech', 'chat'],
  additionalProperties: false,
};

export const ASSISTANT_RESPONSE_JSON_SCHEMA = BRAIN_RESPONSE_JSON_SCHEMA;

export const brainPreparePayloadSchema = z.object({
  language: z.string().optional(),
  systemInstruction: z.string().optional(),
  initialPrompts: z.array(z.any()).optional(),
  force: z.boolean().optional(),
});

export const brainStreamPayloadSchema = z.object({
  stream: z.custom<ReadableStream<{ isFinal: boolean; delta: string; accumulated?: string }>>(
    (val) => typeof val === 'object' && val !== null && 'getReader' in val,
    { message: 'Debe ser una instancia de ReadableStream' },
  ),
  language: z.string().optional(),
  systemInstruction: z.string().optional(),
  initialPrompts: z.array(z.any()).optional(),
});

export const brainInferPayloadSchema = z.object({
  prompt: z.string(),
  leadIn: z.string().optional(),
  language: z.string().optional(),
  systemInstruction: z.string().optional(),
  initialPrompts: z.array(z.any()).optional(),
});

