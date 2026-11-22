import type { z } from 'zod';
import {
  dispatcherAnalyzePayloadSchema,
  dispatcherDecisionSchema,
  dispatcherInteractPayloadSchema,
  dispatcherNavigatePayloadSchema,
  dispatcherStorePayloadSchema,
  dispatcherToolDescriptorSchema,
  webMcpToolAnnotationsSchema,
} from './schema.mts';

export type DispatcherDomain = 'navigate' | 'interact' | 'analyze' | 'store';
export type WebMcpToolAnnotations = z.infer<typeof webMcpToolAnnotationsSchema>;
export type DispatcherToolDescriptor = z.infer<typeof dispatcherToolDescriptorSchema>;
export type DispatcherNavigatePayload = z.infer<typeof dispatcherNavigatePayloadSchema>;
export type DispatcherInteractPayload = z.infer<typeof dispatcherInteractPayloadSchema>;
export type DispatcherAnalyzePayload = z.infer<typeof dispatcherAnalyzePayloadSchema>;
export type DispatcherStorePayload = z.infer<typeof dispatcherStorePayloadSchema>;
export type DispatcherDecision = z.infer<typeof dispatcherDecisionSchema>;

export interface PendingDispatcherInference {
  domain: DispatcherDomain;
  prompt: string;
  responseConstraint: Record<string, unknown>;
  userText?: string;
  goal?: string;
  context?: string;
  requirements?: Record<string, unknown>;
  workflowState?: string;
  tools?: DispatcherToolDescriptor[];
  visibleLinks?: Array<{ text?: string; url: string }>;
}

export interface DispatcherDispatchedResult {
  domain: DispatcherDomain;
  targetEvent: string;
  name: string;
  tool: string;
  args: Record<string, unknown>;
  arguments: Record<string, unknown>;
  supported: boolean;
  callId: string;
  timestamp: number;
}

export interface DispatcherBody {
  hasLlmSession: boolean;
  isCreatingSession: boolean;
  sessionCreationId: number;
  inferenceRequestId: number;
  pendingInference: PendingDispatcherInference | null;
  dispatchedEventId: number;
  lastDispatched: DispatcherDispatchedResult | null;
  storageSetEventId: number;
  pendingStorageSet: { key: string; value: unknown } | null;
  errorEventId: number;
  lastError: { operation: string; message: string } | null;
  currentGoal: string | null;
  currentContext: string | null;
}
