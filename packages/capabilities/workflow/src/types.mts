import type { z } from 'zod';
import type {
  workflowStateNameSchema,
  workflowStateStatusSchema,
  workflowStateSchema,
  workflowStateTurnSchema,
  workflowStateMachineSchema,
  workflowConfigurePayloadSchema,
  workflowTransitionPayloadSchema,
  workflowSyncNavigationPayloadSchema,
  workflowPrepareTurnPayloadSchema,
  workflowTurnReadyResultSchema,
  workflowErrorSchema,
  workflowBodySchema,
  WorkflowToolAnnotations,
  WorkflowToolSourceEntry,
  WorkflowResolvedToolDescriptor,
  BuildWorkflowDispatchBundleParams,
  WorkflowDispatchBundleResult,
} from './schema.mjs';

export type WorkflowStateName = z.infer<typeof workflowStateNameSchema>;
export type WorkflowStateStatus = z.infer<typeof workflowStateStatusSchema>;
export type WorkflowState = z.infer<typeof workflowStateSchema>;
export type WorkflowStateTurn = z.infer<typeof workflowStateTurnSchema>;
export type WorkflowStateMachine = z.infer<typeof workflowStateMachineSchema>;
export type WorkflowConfigurePayload = z.infer<typeof workflowConfigurePayloadSchema>;
export type WorkflowTransitionPayload = z.infer<typeof workflowTransitionPayloadSchema>;
export type WorkflowSyncNavigationPayload = z.infer<typeof workflowSyncNavigationPayloadSchema>;
export type WorkflowPrepareTurnPayload = z.infer<typeof workflowPrepareTurnPayloadSchema>;
export type WorkflowTurnReadyResult = z.infer<typeof workflowTurnReadyResultSchema>;
export type WorkflowError = z.infer<typeof workflowErrorSchema>;
export type WorkflowBody = z.infer<typeof workflowBodySchema>;

export type {
  WorkflowToolAnnotations,
  WorkflowToolSourceEntry,
  WorkflowResolvedToolDescriptor,
  BuildWorkflowDispatchBundleParams,
  WorkflowDispatchBundleResult,
};
