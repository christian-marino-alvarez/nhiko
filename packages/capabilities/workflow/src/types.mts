import type { z } from 'zod';
import type {
  workflowBodySchema,
  workflowErrorSchema,
  workflowGatesSchema,
  workflowResetPayloadSchema,
  workflowStateNameSchema,
  workflowStateSchema,
  workflowStateUpdateSchema,
  workflowToolDescriptorSchema,
  workflowToolNameSchema,
} from './schema.mjs';

export type WorkflowStateName = z.infer<typeof workflowStateNameSchema>;
export type WorkflowToolName = z.infer<typeof workflowToolNameSchema>;
export type WorkflowGates = z.infer<typeof workflowGatesSchema>;
export type WorkflowToolDescriptor = z.infer<typeof workflowToolDescriptorSchema>;
export type WorkflowStateUpdate = z.infer<typeof workflowStateUpdateSchema>;
export type WorkflowState = z.infer<typeof workflowStateSchema>;
export type WorkflowResetPayload = z.infer<typeof workflowResetPayloadSchema>;
export type WorkflowError = z.infer<typeof workflowErrorSchema>;
export type WorkflowBody = z.infer<typeof workflowBodySchema>;
