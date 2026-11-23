import type { z } from 'zod';
import type {
  ExploreTransitionPlan,
  ExploreTransitionPlanParams,
  persistedSessionMemorySchema,
  sessionMemoryBodySchema,
  sessionMemoryErrorSchema,
  sessionMemoryHydratedResultSchema,
  sessionMemoryHydratePayloadSchema,
  sessionMemoryPersistedResultSchema,
  sessionMemoryPersistPayloadSchema,
  sessionMemoryRotateQuotaPayloadSchema,
  sessionMemoryRotationReadyResultSchema,
  sessionPromptSeedSchema,
  sessionTurnSchema,
  sessionWorkflowStateNameSchema,
} from './schema.mjs';

export type SessionWorkflowStateName = z.infer<typeof sessionWorkflowStateNameSchema>;
export type SessionTurn = z.infer<typeof sessionTurnSchema>;
export type SessionPromptSeed = z.infer<typeof sessionPromptSeedSchema>;
export type PersistedSessionMemory = z.infer<typeof persistedSessionMemorySchema>;
export type SessionMemoryHydratePayload = z.infer<typeof sessionMemoryHydratePayloadSchema>;
export type SessionMemoryPersistPayload = z.infer<typeof sessionMemoryPersistPayloadSchema>;
export type SessionMemoryRotateQuotaPayload = z.infer<typeof sessionMemoryRotateQuotaPayloadSchema>;
export type SessionMemoryHydratedResult = z.infer<typeof sessionMemoryHydratedResultSchema>;
export type SessionMemoryPersistedResult = z.infer<typeof sessionMemoryPersistedResultSchema>;
export type SessionMemoryRotationReadyResult = z.infer<
  typeof sessionMemoryRotationReadyResultSchema
>;
export type SessionMemoryError = z.infer<typeof sessionMemoryErrorSchema>;
export type SessionMemoryBody = z.infer<typeof sessionMemoryBodySchema>;

export type { ExploreTransitionPlan, ExploreTransitionPlanParams };
