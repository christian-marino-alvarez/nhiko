import type { z } from 'zod';
import type {
  ExploreTransitionPlan,
  ExploreTransitionPlanParams,
  persistedSessionMemorySchema,
  sessionActiveContextSchema,
  sessionMemoryBodySchema,
  sessionMemoryErrorSchema,
  sessionMemoryHydratedResultSchema,
  sessionMemoryHydratePayloadSchema,
  sessionMemoryPersistedResultSchema,
  sessionMemoryPersistPayloadSchema,
  sessionMemoryRotateQuotaPayloadSchema,
  sessionMemoryRotationReadyResultSchema,
  sessionPromptSeedSchema,
  sessionRotationStateContextSchema,
  sessionStateNameSchema,
  sessionTurnSchema,
} from './schema.mjs';

export type SessionStateName = z.infer<typeof sessionStateNameSchema>;
export type SessionTurn = z.infer<typeof sessionTurnSchema>;
export type SessionPromptSeed = z.infer<typeof sessionPromptSeedSchema>;
export type SessionActiveContext = z.infer<typeof sessionActiveContextSchema>;
export type SessionRotationStateContext = z.infer<typeof sessionRotationStateContextSchema>;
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
