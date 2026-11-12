import { z } from 'zod';

export const stepStateSchema = z.enum(['pending', 'active', 'loading', 'completed']);

export const stepDefinitionSchema = z.object({
  id: z.string(),
  label: z.string(),
  index: z.number().int().min(1),
  state: stepStateSchema.optional(),
  icon: z.string().optional(),
});

export const stepperBodySchema = z.object({
  containerId: z.string().optional(),
  activeStep: z.number().int().min(1).optional(),
  steps: z.array(stepDefinitionSchema).optional(),
  isMounted: z.boolean().optional(),
  lastError: z.string().optional(),
});

export const renderPayloadSchema = z.object({
  containerId: z.string(),
  afterElementId: z.string().optional(),
  activeStep: z.number().int().min(1).optional(),
  allCompleted: z.boolean().optional(),
  steps: z.array(stepDefinitionSchema).optional(),
});

export const updatePayloadSchema = z.object({
  activeStep: z.number().int().min(1).optional(),
  allCompleted: z.boolean().optional(),
  stepId: z.string().optional(),
  state: stepStateSchema.optional(),
  steps: z.array(stepDefinitionSchema).optional(),
});

export const removePayloadSchema = z.object({
  containerId: z.string().optional(),
});

export const renderedResultSchema = z.object({
  containerId: z.string(),
  activeStep: z.number().int().min(1),
});

export const updatedResultSchema = z.object({
  activeStep: z.number().int().min(1),
  steps: z.array(stepDefinitionSchema),
});

export const removedResultSchema = z.object({
  containerId: z.string(),
});

export const errorPayloadSchema = z.object({
  message: z.string(),
});

