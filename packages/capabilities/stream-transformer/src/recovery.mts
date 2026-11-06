import { z } from 'zod';
import {
  Mode,
  type Candidate,
  type RequestCallback,
  type RequestFields,
  type Resolution,
  type Response,
} from './types.mts';

export async function resolveObject(
  original: Record<string, unknown>,
  resolution: Resolution,
  request: RequestCallback,
): Promise<Record<string, unknown>> {
  let current: Response = { accepted: false, value: original };
  let acceptedValue: Record<string, unknown> | undefined;
  for (let attempt = 0; !acceptedValue; attempt += 1) {
    const { value = original, error } = current;
    const result =
      error !== undefined
        ? current
        : validateCandidate({ value, attempt }, resolution);
    if (result.accepted) {
      acceptedValue = result.value as Record<string, unknown>;
    } else {
      current = await retryCandidate(
        { value, error: result.error, attempt: attempt + 1 },
        resolution,
        request,
      );
    }
  }
  return acceptedValue;
}

async function retryCandidate(
  fields: RequestFields,
  resolution: Resolution,
  request: RequestCallback,
): Promise<Response> {
  const { attempt, error } = fields;
  const { maxAttempts } = resolution;
  if (attempt > maxAttempts) {
    throw error;
  }
  return request(fields, resolution);
}

function validateCandidate(
  candidate: Candidate,
  resolution: Resolution,
): Response {
  const { value, attempt } = candidate;
  const { mode, schema, acceptedKeys } = resolution;
  const recordValue = (value ?? {}) as Record<string, unknown>;
  const keys = Object.keys(recordValue);
  let response: Response;

  if (
    mode === Mode.ENTRIES &&
    ((attempt > 0 && keys.length !== 1) ||
      keys.some((key) => acceptedKeys.includes(key)))
  ) {
    response = {
      accepted: false,
      error: new Error(
        'A repaired entry must contain one key and cannot replace an accepted identifier',
      ),
    };
  } else if (!schema) {
    response = {
      accepted: true,
      value,
    };
  } else if (mode === Mode.ENTRIES && schema instanceof z.ZodObject) {
    const shape = schema.shape as Record<string, z.ZodType | undefined>;
    const [key] = keys;
    const fieldSchema = key ? shape[key] : undefined;
    if (key && fieldSchema) {
      const fieldResult = fieldSchema.safeParse(recordValue[key]);
      response = fieldResult.success
        ? {
            accepted: true,
            value: { [key]: fieldResult.data },
          }
        : {
            accepted: false,
            error: fieldResult.error,
          };
    } else {
      const fallbackResult = schema.safeParse(value);
      response = fallbackResult.success
        ? {
            accepted: true,
            value: fallbackResult.data,
          }
        : {
            accepted: false,
            error: fallbackResult.error,
          };
    }
  } else {
    const result = schema.safeParse(value);
    response = result.success
      ? {
          accepted: true,
          value: result.data,
        }
      : {
          accepted: false,
          error: result.error,
        };
  }

  return response;
}

