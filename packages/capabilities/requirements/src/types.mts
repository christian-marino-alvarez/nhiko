import type { z } from 'zod';
import type {
  onpageSearchChoiceSchema,
  requirementsBodySchema,
  requirementsErrorSchema,
  requirementsMarkSearchedPayloadSchema,
  requirementsSchema,
  requirementsSearchMarkedResultSchema,
  requirementsSyncPayloadSchema,
  requirementsUpdatedResultSchema,
  saveRequirementsCallPayloadSchema,
  CompactRequirementsOptions,
  ReconcileRequirementsOptions,
  EvaluateTurnRequirementsParams,
  EvaluateTurnRequirementsResult,
} from './schema.mjs';

export type HousingRequirements = z.infer<typeof requirementsSchema>;
export type OnpageSearchChoice = z.infer<typeof onpageSearchChoiceSchema>;
export type RequirementsSyncPayload = z.infer<typeof requirementsSyncPayloadSchema>;
export type RequirementsMarkSearchedPayload = z.infer<typeof requirementsMarkSearchedPayloadSchema>;
export type SaveRequirementsCallPayload = z.infer<typeof saveRequirementsCallPayloadSchema>;
export type RequirementsUpdatedResult = z.infer<typeof requirementsUpdatedResultSchema>;
export type RequirementsSearchMarkedResult = z.infer<typeof requirementsSearchMarkedResultSchema>;
export type RequirementsError = z.infer<typeof requirementsErrorSchema>;
export type RequirementsBody = z.infer<typeof requirementsBodySchema>;

export type {
  CompactRequirementsOptions,
  ReconcileRequirementsOptions,
  EvaluateTurnRequirementsParams,
  EvaluateTurnRequirementsResult,
};
