import { z } from 'zod';
import { buildCompactTurnRequirementsJsonSchema } from '@nhiko/capability-requirements/schema';
import { sessionTurnSchema } from '@nhiko/capability-session-memory/schema';
import { DEFAULT_WORKFLOW_STATES } from '@nhiko/capability-workflow/constants';
import {
  formatWorkflowSchemaForSystemPrompt,
  workflowStateMachineSchema,
  workflowStateNameSchema,
  workflowStateSchema,
  workflowStateTurnSchema,
} from '@nhiko/capability-workflow/schema';
import type { WorkflowStateName } from '@nhiko/capability-workflow/types';

export const turnCoordinatorSyncRuntimePayloadSchema = z.object({
  assistantStatus: z.string(),
  language: z.string().optional(),
  sessionId: z.string().optional(),
  sessionGoal: z.string().optional(),
  isPendingNavigationTurn: z.boolean().optional(),
  isTurnIntentPending: z.boolean().optional(),
  isUserSpeaking: z.boolean().optional(),
  lastUserVoiceAt: z.number().optional(),
  isPipClosed: z.boolean().optional(),
  bargeIn: z.boolean().optional(),
  clearFeedbackQueues: z.boolean().optional(),
  recoveredWorkflow: workflowStateMachineSchema.optional(),
});

export const turnCoordinatorPrepareTurnPayloadSchema = z.object({
  sessionId: z.string(),
  userText: z.string(),
  goal: z.string().optional(),
  dialogs: z.array(sessionTurnSchema).default([]),
  language: z.string().optional(),
  timestamp: z.number(),
});

export const turnCoordinatorEvaluateIntentPayloadSchema = z.object({
  intent: z.record(z.string(), z.unknown()),
  dialogs: z.array(sessionTurnSchema).default([]),
  lastFinalizedUserText: z.string().nullable().optional(),
  sessionGoal: z.string().optional(),
  language: z.string().optional(),
  wasPendingNavigationTurn: z.boolean().optional(),
});

export const turnCoordinatorSpokenCompletedPayloadSchema = z.object({
  isExploring: z.boolean(),
  isPipClosed: z.boolean().optional(),
  isTurnIntentPending: z.boolean().optional(),
  interrupted: z.boolean().optional(),
  isUserSpeaking: z.boolean().optional(),
  lastUserVoiceAt: z.number().optional(),
  awaitingFeedbackDrain: z.boolean().optional(),
  sessionId: z.string().optional(),
  sessionGoal: z.string().optional(),
});

export const turnCoordinatorResetPayloadSchema = z.object({
  reason: z.string().optional(),
}).optional();

export const turnCoordinatorTurnReadyResultSchema = z.object({
  prompt: z.string(),
  userText: z.string(),
  workflow: workflowStateMachineSchema.optional(),
  workflowStatus: workflowStateNameSchema.optional(),
  responseConstraint: z.record(z.string(), z.unknown()),
  expectIntent: z.boolean(),
  isWaitTurn: z.boolean(),
  appendContent: z.string().optional(),
  preservedGoal: z.string().optional(),
});

export const turnCoordinatorPromptFeedbackModeSchema = z.enum([
  'think-now',
  'abort-wait-and-think',
  'append-only',
  'queue-updated',
  'resume-listening',
]);

export const turnCoordinatorPromptFeedbackResultSchema = z.object({
  mode: turnCoordinatorPromptFeedbackModeSchema,
  prompt: z.string().optional(),
  appendContent: z.string().optional(),
  responseConstraint: z.record(z.string(), z.unknown()).optional(),
  hasPendingFeedback: z.boolean(),
});

export const turnCoordinatorSessionStateResultSchema = z.object({
  isExploring: z.boolean().optional(),
  navigationSessionId: z.string().nullable().optional(),
  workflowStatus: workflowStateNameSchema.optional(),
  workflow: workflowStateMachineSchema.optional(),
  responseConstraint: z.record(z.string(), z.unknown()).optional(),
});

export const turnCoordinatorErrorSchema = z.object({
  operation: z.string(),
  message: z.string(),
});

/**
 * Returns true when a URL belongs to an injectable http(s) web page.
 */
export function isHttpWebUrl(url?: string): boolean {
  const valid = Boolean(url && (url.startsWith('http://') || url.startsWith('https://')));
  return valid;
}

/**
 * Formats the workflow state machine section injected into the Assistant system prompt.
 */
export function formatTurnCoordinatorSystemSupplement(): string {
  return formatWorkflowSchemaForSystemPrompt(DEFAULT_WORKFLOW_STATES);
}

/**
 * Builds the strict GBNF-compatible JSON Schema for conversational exploration turns.
 */
export function buildTurnResponseJsonSchema(
  allowedStates?: readonly WorkflowStateName[],
): Record<string, unknown> {
  const allowedStateNames: string[] =
    allowedStates && allowedStates.length > 0
      ? [...allowedStates]
      : ['analize', 'speak', 'navigate', 'interaction'];
  const stateShapes = workflowStateSchema.shape;
  const turnShapes = workflowStateTurnSchema.shape;
  const stateObjectSchema: Record<string, unknown> = {
    type: 'object',
    properties: {
      name: {
        type: 'string',
        enum: allowedStateNames,
        description: stateShapes.name.description,
      },
      status: {
        type: 'string',
        enum: ['pending', 'ready', 'done', 'blocked'],
        description: stateShapes.status.description,
      },
      transitionAvailable: {
        type: 'boolean',
        description: turnShapes.transitionAvailable.description,
      },
      transition: {
        anyOf: [
          {
            type: 'string',
            enum: allowedStateNames,
          },
          { type: 'null' },
        ],
        description: turnShapes.transition.description,
      },
    },
    required: ['name', 'status', 'transitionAvailable', 'transition'],
    additionalProperties: false,
  };

  return {
    type: 'object',
    properties: {
      state: stateObjectSchema,
      speech: {
        type: 'string',
        description:
          'Locución oral directa en español sin markdown ni símbolos (€, m², %; escribe dígitos + unidad hablada como "450.000 euros"). Si state.transitionAvailable es true hacia "navigate" o "interaction", usa SOLO 1 frase breve declarativa (5-10 palabras) confirmando la acción actual, SIN preguntas ni mencionar Google; si no, 14-22 palabras en 2 cláusulas con comas',
      },
      requirements: buildCompactTurnRequirementsJsonSchema(),
    },
    required: ['state', 'speech', 'requirements'],
    additionalProperties: false,
  };
}
