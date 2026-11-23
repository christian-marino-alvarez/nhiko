import type { z } from 'zod';
import type {
  BuildDomFeedbackPromptParams,
  DomUpdateEvaluation,
  EvaluateDomUpdateParams,
  EvaluateNavigationChangedParams,
  FeedbackPromptHeaderParams,
  NavigationChangedEvaluation,
  NavigationWaitEvaluationInput,
  NavigationWaitState,
  ParsedToolOutcomeDescriptor,
  turnContextBodySchema,
  TurnContextCatalogSnapshot,
  TurnContextDomSnapshot,
  TurnContextDomToolResultSnapshot,
  turnContextErrorSchema,
  TurnContextFormField,
  TurnContextImageItem,
  TurnContextLinkItem,
  TurnContextNavigationChangedInput,
  TurnContextOpenTabItem,
  turnContextSyncedResultSchema,
  turnContextSyncPayloadSchema,
} from './schema.mjs';

export type TurnContextSyncPayload = z.infer<typeof turnContextSyncPayloadSchema>;
export type TurnContextSyncedResult = z.infer<typeof turnContextSyncedResultSchema>;
export type TurnContextError = z.infer<typeof turnContextErrorSchema>;
export type TurnContextBody = z.infer<typeof turnContextBodySchema>;

export type {
  BuildDomFeedbackPromptParams,
  DomUpdateEvaluation,
  EvaluateDomUpdateParams,
  EvaluateNavigationChangedParams,
  FeedbackPromptHeaderParams,
  NavigationChangedEvaluation,
  NavigationWaitEvaluationInput,
  NavigationWaitState,
  ParsedToolOutcomeDescriptor,
  TurnContextCatalogSnapshot,
  TurnContextDomSnapshot,
  TurnContextDomToolResultSnapshot,
  TurnContextFormField,
  TurnContextImageItem,
  TurnContextLinkItem,
  TurnContextNavigationChangedInput,
  TurnContextOpenTabItem,
};
