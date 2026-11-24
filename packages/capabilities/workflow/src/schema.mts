import { z } from 'zod';
import { DEFAULT_NAVIGATION_TOOLS } from '@nhiko/uca-navigation/constants';
import { DEFAULT_PAGE_INTERACTION_TOOLS } from '@nhiko/uca-page-interaction/constants';
import { DEFAULT_USER_DATA_TOOLS } from '@nhiko/uca-user-data/constants';
import {
  DEFAULT_WORKFLOW_LANGUAGE,
  WORKFLOW_GATES_BY_STATE,
  WORKFLOW_STATE_CONTRACTS,
  WORKFLOW_STATE_NAMES,
  WORKFLOW_TOOL_BINDINGS_BY_STATE,
} from './constants.mjs';

export const workflowStateNameSchema = z
  .enum(WORKFLOW_STATE_NAMES)
  .describe('Workflow state: "speech" > "navigate" > "interaction" > "analyze" > "results".');

export const workflowGateOwnerSchema = z
  .enum(['llm', 'system'])
  .describe('Who may satisfy this gate: "llm" (assistant) or "system" (tool/browser only, never set by assistant).');

export const workflowGateSchema = z.object({
  id: z.string().min(1).describe('Gate identifier.'),
  target: workflowStateNameSchema.describe('Destination state unlocked once all its gates have met=true.'),
  owner: workflowGateOwnerSchema.default('llm'),
  gates: z
    .array(z.string())
    .default([])
    .describe('Prerequisite gate IDs that must already be met=true first.'),
  description: z.string().min(1).describe('Condition required to satisfy this gate.'),
  met: z.boolean().describe('Whether this gate is currently satisfied.'),
});

export const workflowStatePromptSchema = z
  .object({
    current: workflowStateNameSchema,
    purpose: z.string().min(1).describe('Objective to fulfill in the current state.'),
    outputSpec: z.string().min(1).describe('Expected content of stateUpdate.output for this state.'),
    input: z
      .record(z.string(), z.unknown())
      .describe(
        'Data inherited from the previous state output, complemented by stable transcript chunks streamed incrementally during the turn until [TURN_END].',
      ),
    output: z
      .record(z.string(), z.unknown())
      .describe(
        'Structured output accumulated in this state; MUST strictly conform to the state schema (RESPONSE_SCHEMA.stateUpdate.output) and becomes the next state input upon transition.',
      ),
    gates: z.array(workflowGateSchema).describe('Current state gates controlling transitions.'),
    tools: z.array(z.string()).describe('Authorized WebMCP tools for this state (run via stateUpdate.purpose).'),
  })
  .describe('[WORKFLOW_STATE] snapshot provided at turn start.');

export const workflowToolDescriptorSchema = z.object({
  name: z.string().min(1),
  targetEvent: z.string().min(1),
  description: z.string().min(1),
  inputSchema: z.record(z.string(), z.unknown()),
  gateIds: z.array(z.string()).default([]),
});

export const workflowStateUpdateSchema = z.object({
  gatesMet: z
    .array(z.string())
    .optional()
    .describe('IDs of gates in the current state satisfied during this turn.'),
  transition: workflowStateNameSchema
    .optional()
    .describe('Target state name ONLY when all gates for that target are satisfied.'),
  purpose: z
    .string()
    .optional()
    .describe('Concise goal for WebMCP tool execution when state tools must run in this turn.'),
  output: z
    .record(z.string(), z.unknown())
    .optional()
    .describe('Key-value output data produced or updated in the current state during this turn.'),
  updateSource: workflowGateOwnerSchema.optional(),
});

export const workflowStateSchema = z.object({
  current: workflowStateNameSchema,
  purpose: z.string().min(1),
  outputSpec: z.string().min(1),
  input: z.record(z.string(), z.unknown()),
  output: z.record(z.string(), z.unknown()),
  gates: z.array(workflowGateSchema),
  tools: z.array(workflowToolDescriptorSchema),
  gatesMet: z.array(z.string()).default([]),
  transition: workflowStateNameSchema.nullable().default(null),
  updateSource: workflowGateOwnerSchema.optional(),
});

export const workflowResetPayloadSchema = z
  .object({
    language: z.string().optional(),
    input: z.record(z.string(), z.unknown()).optional(),
  })
  .optional();

export const workflowErrorSchema = z.object({
  operation: z.string(),
  message: z.string(),
});

export const workflowBodySchema = z.object({
  state: workflowStateSchema,
  language: z.string(),
  stateEventId: z.number().int(),
  lastError: workflowErrorSchema.nullable(),
  errorEventId: z.number().int(),
});

function normalizeLanguageKey(language?: string): 'es' | 'en' {
  const base = (language ?? DEFAULT_WORKFLOW_LANGUAGE).split('-')[0]?.toLowerCase() ?? 'es';
  return base === 'en' ? 'en' : 'es';
}

export function cloneDefaultGatesForState(
  stateName: z.infer<typeof workflowStateNameSchema>,
): Array<z.infer<typeof workflowGateSchema>> {
  const templates = WORKFLOW_GATES_BY_STATE[stateName];
  return templates.map((gate) => ({
    id: gate.id,
    target: gate.target,
    owner: gate.owner,
    gates: [...gate.gates],
    description: gate.description,
    met: gate.met,
  }));
}

export function resolveWorkflowToolsForState(
  stateName: z.infer<typeof workflowStateNameSchema>,
  language?: string,
): Array<z.infer<typeof workflowToolDescriptorSchema>> {
  const lang = normalizeLanguageKey(language);
  const bindings = WORKFLOW_TOOL_BINDINGS_BY_STATE[stateName];
  const descriptors: Array<z.infer<typeof workflowToolDescriptorSchema>> = [];

  for (const binding of bindings) {
    const sourceCatalog =
      binding.domain === 'userData'
        ? (DEFAULT_USER_DATA_TOOLS[lang] ?? DEFAULT_USER_DATA_TOOLS.es ?? [])
        : binding.domain === 'navigation'
          ? (DEFAULT_NAVIGATION_TOOLS[lang] ?? DEFAULT_NAVIGATION_TOOLS.es ?? [])
          : (DEFAULT_PAGE_INTERACTION_TOOLS[lang] ?? DEFAULT_PAGE_INTERACTION_TOOLS.es ?? []);

    const allowedNames = new Set<string>(binding.names);
    for (const rawTool of sourceCatalog) {
      if (allowedNames.has(rawTool.name)) {
        descriptors.push({
          name: rawTool.name,
          targetEvent: binding.targetEvent,
          description: rawTool.description,
          inputSchema: { ...(rawTool.inputSchema as Record<string, unknown>) },
          gateIds: [...binding.gateIds],
        });
      }
    }
  }

  return descriptors;
}

export function createInitialWorkflowState(
  input: Record<string, unknown> = {},
  language?: string,
): z.infer<typeof workflowStateSchema> {
  const contract = WORKFLOW_STATE_CONTRACTS.speech;
  return {
    current: 'speech',
    purpose: contract.purpose,
    outputSpec: contract.outputSpec,
    input: { ...input },
    output: {},
    gates: cloneDefaultGatesForState('speech'),
    tools: resolveWorkflowToolsForState('speech', language),
    gatesMet: [],
    transition: null,
  };
}

export function applyWorkflowStateUpdate(
  currentState: z.infer<typeof workflowStateSchema>,
  update: z.infer<typeof workflowStateUpdateSchema>,
): z.infer<typeof workflowStateSchema> {
  const mergedOutput = update.output
    ? { ...currentState.output, ...update.output }
    : { ...currentState.output };

  return {
    current: currentState.current,
    purpose: currentState.purpose,
    outputSpec: currentState.outputSpec,
    input: { ...currentState.input },
    output: mergedOutput,
    gates: currentState.gates.map((gate) => ({
      ...gate,
      gates: [...gate.gates],
    })),
    tools: currentState.tools.map((tool) => ({ ...tool })),
    gatesMet: update.gatesMet ? [...update.gatesMet] : [],
    transition: update.transition ?? null,
    updateSource: update.updateSource ?? 'llm',
  };
}

export function transitionWorkflowState(
  state: z.infer<typeof workflowStateSchema>,
  language?: string,
): z.infer<typeof workflowStateSchema> {
  const markedIds = new Set(state.gatesMet);
  const source = state.updateSource ?? 'llm';
  const baseGates =
    state.gates.length > 0
      ? state.gates.map((gate) => ({
          ...gate,
          owner: gate.owner ?? 'llm',
          gates: [...(gate.gates ?? [])],
        }))
      : cloneDefaultGatesForState(state.current);

  const previouslyMetIds = new Set(
    baseGates.filter((gate) => gate.met).map((gate) => gate.id),
  );
  const hasOutputData =
    Object.keys(state.output).length > 0 || Object.keys(state.input).length > 0;

  const updatedGates = baseGates.map((gate) => {
    const requestedMark = markedIds.has(gate.id);
    const ownerAllowed = source === 'system' || gate.owner === 'llm';
    const prerequisitesMet =
      source === 'system' ||
      gate.gates.every((reqId) => previouslyMetIds.has(reqId));
    const outputSatisfied =
      source === 'system' ||
      gate.id !== 'requirements_defined' ||
      hasOutputData;
    const canMarkNow =
      requestedMark && ownerAllowed && prerequisitesMet && outputSatisfied;

    return {
      ...gate,
      met: gate.met || canMarkNow,
    };
  });

  const requestedTarget = state.transition;
  const targetGates =
    requestedTarget && requestedTarget !== state.current
      ? updatedGates.filter((gate) => gate.target === requestedTarget)
      : [];

  const canTransition =
    Boolean(requestedTarget) &&
    requestedTarget !== state.current &&
    targetGates.length > 0 &&
    targetGates.every((gate) => gate.met);

  const nextCurrent =
    canTransition && requestedTarget ? requestedTarget : state.current;
  const nextContract = WORKFLOW_STATE_CONTRACTS[nextCurrent];
  const nextGates = canTransition
    ? cloneDefaultGatesForState(nextCurrent)
    : updatedGates;
  const nextTools = resolveWorkflowToolsForState(nextCurrent, language);
  const nextInput = canTransition
    ? Object.keys(state.output).length > 0
      ? { ...state.output }
      : { ...state.input }
    : { ...state.input };
  const nextOutput = canTransition ? {} : { ...state.output };

  return {
    current: nextCurrent,
    purpose: nextContract.purpose,
    outputSpec: nextContract.outputSpec,
    input: nextInput,
    output: nextOutput,
    gates: nextGates,
    tools: nextTools,
    gatesMet: [],
    transition: null,
    updateSource: undefined,
  };
}

export function formatCompactWorkflowStatePrompt(
  state: z.infer<typeof workflowStateSchema>,
): string {
  const hasInput = Object.keys(state.input).length > 0;
  const hasOutput = Object.keys(state.output).length > 0;
  const compactPayload = {
    current: state.current,
    purpose: state.purpose,
    outputSpec: state.outputSpec,
    ...(hasInput ? { input: state.input } : {}),
    ...(hasOutput ? { output: state.output } : {}),
    gates: state.gates.map((gate) => ({
      id: gate.id,
      target: gate.target,
      owner: gate.owner,
      ...(gate.gates.length > 0 ? { gates: gate.gates } : {}),
      ...(gate.met ? {} : { description: gate.description }),
      met: gate.met,
    })),
    tools: state.tools.map((tool) => tool.name),
  };

  return `[WORKFLOW_STATE]: ${JSON.stringify(compactPayload)}`;
}

export function formatJsonSchemaTemplateForPrompt(
  node: Record<string, unknown>,
): unknown {
  const description = typeof node.description === 'string' ? node.description.trim() : '';
  const enumValues = Array.isArray(node.enum)
    ? node.enum.filter((v): v is string => typeof v === 'string')
    : [];
  let result: unknown = description || String(node.type ?? 'any');

  if (node.properties && typeof node.properties === 'object') {
    const obj: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(node.properties as Record<string, unknown>)) {
      if (child && typeof child === 'object') {
        obj[key] = formatJsonSchemaTemplateForPrompt(child as Record<string, unknown>);
      }
    }
    result = obj;
  } else if (node.items && typeof node.items === 'object' && !Array.isArray(node.items)) {
    const itemsNode = node.items as Record<string, unknown>;
    if (itemsNode.properties && typeof itemsNode.properties === 'object') {
      result = [formatJsonSchemaTemplateForPrompt(itemsNode)];
    } else {
      const itemEnum = Array.isArray(itemsNode.enum)
        ? itemsNode.enum.filter((v): v is string => typeof v === 'string')
        : [];
      const itemHint =
        itemEnum.length > 0 ? itemEnum.join('|') : String(itemsNode.type ?? 'string');
      result = description ? `[${itemHint}] - ${description}` : `[${itemHint}]`;
    }
  } else if (enumValues.length > 0) {
    result = description ? `${enumValues.join('|')} - ${description}` : enumValues.join('|');
  }

  return result;
}

export function formatZodSchemaDescriptionsForPrompt(
  schema: z.ZodType,
  title: string,
): string {
  const rawJsonSchema = z.toJSONSchema(schema) as Record<string, unknown>;
  const rootDescription =
    typeof rawJsonSchema.description === 'string' ? rawJsonSchema.description.trim() : '';
  const template = formatJsonSchemaTemplateForPrompt(rawJsonSchema);
  const header = rootDescription ? `${title} (${rootDescription}):` : `${title}:`;
  return `${header}\n${JSON.stringify(template, null, 2)}`;
}
