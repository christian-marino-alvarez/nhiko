import type { z } from 'zod';
import {
  dispatcherDecisionSchema,
  dispatcherDispatchPayloadSchema,
  dispatcherToolDescriptorSchema,
  webMcpToolAnnotationsSchema,
} from './schema.mts';

export type WebMcpToolAnnotations = z.infer<typeof webMcpToolAnnotationsSchema>;
export type DispatcherToolDescriptor = z.infer<typeof dispatcherToolDescriptorSchema>;
export type DispatcherDispatchPayload = z.infer<typeof dispatcherDispatchPayloadSchema>;
export type DispatcherDecision = z.infer<typeof dispatcherDecisionSchema>;

export interface PendingDispatcherInference {
  requestId?: string;
  language?: string;
  workflowState?: string;
  prompt: string;
  responseConstraint: Record<string, unknown>;
  tools: DispatcherToolDescriptor[];
  availableFilters?: string[];
}

export interface DispatcherDispatchedResult {
  requestId?: string;
  workflowState?: string;
  targetEvent: string;
  name: string;
  tool: string;
  args: Record<string, unknown>;
  arguments: Record<string, unknown>;
  supported: boolean;
  missingFilters?: string[];
  availableFilters?: string[];
  callId: string;
  timestamp: number;
}

export interface DispatcherBody {
  hasLlmSession: boolean;
  isCreatingSession: boolean;
  sessionLanguage: string;
  sessionCreationId: number;
  inferenceRequestId: number;
  pendingInference: PendingDispatcherInference | null;
  dispatchedEventId: number;
  lastDispatched: DispatcherDispatchedResult | null;
  errorEventId: number;
  lastError: { operation: string; message: string } | null;
  currentGoal: string | null;
}
