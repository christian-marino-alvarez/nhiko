import assert from 'node:assert/strict';
import test from 'node:test';
import { InferenceMode, type HybridParams, type ModelParams } from 'firebase/ai';
import {
  FIREBASE_RESPONSE_SCHEMA_STRIPPED_KEYS,
  FirebaseAiInferenceMode,
} from '../src/constants.mts';
import {
  buildGenerativeModelParams,
  sanitizeResponseJsonSchemaForLlm,
} from '../src/helpers.mts';

const STRIPPED_KEY_SET: ReadonlySet<string> = new Set(FIREBASE_RESPONSE_SCHEMA_STRIPPED_KEYS);

function assertNoStrippedSchemaKeys(node: unknown, path = 'root'): void {
  if (Array.isArray(node)) {
    for (let index = 0; index < node.length; index += 1) {
      assertNoStrippedSchemaKeys(node[index], `${path}[${index}]`);
    }
    return;
  }

  if (node && typeof node === 'object') {
    const record = node as Record<string, unknown>;
    for (const [key, value] of Object.entries(record)) {
      if (key === 'properties' && value && typeof value === 'object' && !Array.isArray(value)) {
        for (const [propName, propSchema] of Object.entries(value as Record<string, unknown>)) {
          assertNoStrippedSchemaKeys(propSchema, `${path}.properties.${propName}`);
        }
      } else {
        assert.equal(
          STRIPPED_KEY_SET.has(key),
          false,
          `Stripped schema keyword "${key}" leaked at ${path}`,
        );
        assertNoStrippedSchemaKeys(value, `${path}.${key}`);
      }
    }
  }
}

function buildVisualEventEquivalentSchema(): Record<string, unknown> {
  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    type: 'object',
    additionalProperties: false,
    required: ['verdict', 'summary', 'visibleItems', 'availableControls', 'nextAction'],
    properties: {
      verdict: {
        type: 'string',
        enum: ['on_track', 'needs_action', 'blocked'],
        default: 'on_track',
        description: 'High-level visual assessment verdict.',
      },
      summary: {
        type: 'string',
        minLength: 1,
        maxLength: 500,
        description: 'Concise visual summary.',
      },
      confidence: {
        type: 'number',
        minimum: 0,
        maximum: 1,
        multipleOf: 0.05,
        exclusiveMinimum: -0.01,
        exclusiveMaximum: 1.01,
      },
      visibleItems: {
        type: 'array',
        minItems: 0,
        maxItems: 12,
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['title', 'highlights'],
          properties: {
            title: { type: 'string', minLength: 1, maxLength: 120 },
            highlights: {
              type: 'array',
              minItems: 0,
              maxItems: 8,
              items: { type: 'string', minLength: 1, maxLength: 80 },
            },
            bbox: {
              type: 'object',
              additionalProperties: false,
              required: ['x', 'y'],
              properties: {
                x: { type: 'integer', minimum: 0, maximum: 1000 },
                y: { type: 'integer', minimum: 0, maximum: 1000 },
              },
            },
          },
        },
      },
      availableControls: {
        type: 'array',
        minItems: 0,
        maxItems: 24,
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['eid', 'label'],
          properties: {
            eid: { type: 'string', minLength: 1 },
            label: { type: 'string', minLength: 1 },
          },
        },
      },
      recentTags: {
        type: 'array',
        minItems: 0,
        maxItems: 16,
        items: { type: 'string', minLength: 1 },
      },
      nextAction: {
        title: 'NextActionUnion',
        anyOf: [
          {
            type: 'object',
            additionalProperties: false,
            required: ['kind', 'x', 'y'],
            properties: {
              kind: { type: 'string', const: 'click' },
              x: { type: 'number', minimum: 0, maximum: 1000 },
              y: { type: 'number', minimum: 0, maximum: 1000 },
            },
          },
          {
            type: 'null',
            nullable: true,
          },
        ],
      },
    },
  };
}

test('sanitizeResponseJsonSchemaForLlm recursively strips FSM-exploding keywords while preserving structural schema', () => {
  const rawSchema = buildVisualEventEquivalentSchema();
  const originalSnapshot = JSON.stringify(rawSchema);

  const sanitized = sanitizeResponseJsonSchemaForLlm(rawSchema);

  assert.equal(JSON.stringify(rawSchema), originalSnapshot);
  assertNoStrippedSchemaKeys(sanitized);

  assert.equal(sanitized.type, 'object');
  assert.deepEqual(sanitized.required, [
    'verdict',
    'summary',
    'visibleItems',
    'availableControls',
    'nextAction',
  ]);

  const props = sanitized.properties as Record<string, Record<string, unknown>>;
  assert.deepEqual(props.verdict.enum, ['on_track', 'needs_action', 'blocked']);
  assert.equal(props.verdict.description, 'High-level visual assessment verdict.');
  assert.equal(props.summary.type, 'string');

  const visibleItemSchema = props.visibleItems.items as Record<string, unknown>;
  const visibleItemProps = visibleItemSchema.properties as Record<string, Record<string, unknown>>;
  assert.equal(visibleItemProps.highlights.type, 'array');
  assert.equal((visibleItemProps.highlights.items as Record<string, unknown>).type, 'string');
  assert.deepEqual(
    (visibleItemProps.bbox.properties as Record<string, Record<string, unknown>>).x,
    { type: 'integer' },
  );

  const nextAction = props.nextAction;
  assert.equal(nextAction.title, 'NextActionUnion');
  const branches = nextAction.anyOf as Array<Record<string, unknown>>;
  assert.equal(branches.length, 2);
  const clickBranchProps = branches[0].properties as Record<string, Record<string, unknown>>;
  assert.equal(clickBranchProps.kind.const, 'click');
  assert.deepEqual(clickBranchProps.x, { type: 'number' });
  assert.equal(branches[1].nullable, true);
});

test('sanitizeResponseJsonSchemaForLlm handles oneOf/allOf and preserves user properties named like stripped keywords', () => {
  const schemaWithUnions: Record<string, unknown> = {
    type: 'object',
    additionalProperties: false,
    properties: {
      minimum: { type: 'number', minimum: 10, maximum: 50 },
      choice: {
        oneOf: [
          { type: 'string', minLength: 2, maxLength: 20 },
          { type: 'integer', minimum: 1, maximum: 10 },
        ],
      },
      merged: {
        allOf: [
          { type: 'object', additionalProperties: false, properties: { id: { type: 'string', minLength: 1 } } },
        ],
      },
    },
  };

  const sanitized = sanitizeResponseJsonSchemaForLlm(schemaWithUnions);
  assertNoStrippedSchemaKeys(sanitized);

  const props = sanitized.properties as Record<string, Record<string, unknown>>;
  assert.deepEqual(props.minimum, { type: 'number' });
  assert.deepEqual(props.choice.oneOf, [{ type: 'string' }, { type: 'integer' }]);
  assert.deepEqual(props.merged.allOf, [
    { type: 'object', properties: { id: { type: 'string' } } },
  ]);
});

test('buildGenerativeModelParams passes sanitized responseJsonSchema to both cloud Vertex AI and on-device Gemini Nano', () => {
  const rawSchema = buildVisualEventEquivalentSchema();

  const hybridParams = buildGenerativeModelParams({
    payload: {
      prompt: 'Evaluate current viewport screenshot',
      mode: FirebaseAiInferenceMode.PREFER_IN_CLOUD,
      responseJsonSchema: rawSchema,
    },
  }) as HybridParams;

  assert.equal(hybridParams.mode, InferenceMode.PREFER_IN_CLOUD);

  const cloudGenConfig = hybridParams.inCloudParams.generationConfig as {
    responseMimeType?: string;
    responseJsonSchema?: Record<string, unknown>;
  };
  assert.equal(cloudGenConfig.responseMimeType, 'application/json');
  assert.ok(cloudGenConfig.responseJsonSchema);
  assertNoStrippedSchemaKeys(cloudGenConfig.responseJsonSchema);

  const onDeviceConstraint = hybridParams.onDeviceParams?.promptOptions?.responseConstraint as
    | Record<string, unknown>
    | undefined;
  assert.ok(onDeviceConstraint);
  assertNoStrippedSchemaKeys(onDeviceConstraint);
  assert.deepEqual(cloudGenConfig.responseJsonSchema, onDeviceConstraint);

  const cloudOnlyParams = buildGenerativeModelParams({
    payload: {
      prompt: 'Cloud only structured validation',
      mode: FirebaseAiInferenceMode.ONLY_IN_CLOUD,
      responseJsonSchema: rawSchema,
    },
  }) as ModelParams;

  const cloudOnlyGenConfig = cloudOnlyParams.generationConfig as {
    responseMimeType?: string;
    responseJsonSchema?: Record<string, unknown>;
  };
  assert.equal(cloudOnlyGenConfig.responseMimeType, 'application/json');
  assert.ok(cloudOnlyGenConfig.responseJsonSchema);
  assertNoStrippedSchemaKeys(cloudOnlyGenConfig.responseJsonSchema);
});
