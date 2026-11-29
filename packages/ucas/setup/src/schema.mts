import { z } from 'zod';
import type { MediaDevice } from '@nhiko/capability-media/types';

export const setupStepStatusSchema = z.enum(['waiting', 'error', 'success']);
export type SetupStepStatus = z.infer<typeof setupStepStatusSchema>;

export const setupStepSchema = z.object({
  id: z.string(),
  titulo: z.string(),
  description: z.string(),
  goal: z.string(),
  done: z.boolean(),
  status: setupStepStatusSchema,
});
export type SetupStep = z.infer<typeof setupStepSchema>;

export const setupRenderPayloadSchema = z.object({
  parentTo: z.string().optional(),
  title: z.string().optional(),
  message: z.string().optional(),
  actionLabel: z.string().optional(),
  language: z.string().optional(),
});

export const setupUpdatePayloadSchema = z.object({
  status: z.string().optional(),
  currentStepId: z.string().optional(),
  activeStep: z.number().optional(),
  message: z.string().optional(),
  title: z.string().optional(),
  actionLabel: z.string().optional(),
  devices: z.array(z.custom<MediaDevice>()).optional(),
  selectedDeviceId: z.string().optional(),
  userSelectedDeviceId: z.string().optional(),
});

export const setupBodySchema = z.object({
  parentTo: z.string().optional(),
  title: z.string().optional(),
  message: z.string().optional(),
  actionLabel: z.string().optional(),
  language: z.string().optional(),
  status: z.string().optional(),
  currentStepId: z.string().optional(),
  steps: z.array(setupStepSchema).optional(),
  activeStep: z.number().optional(),
  micGranted: z.boolean().optional(),
  isStep2UiMounted: z.boolean().optional(),
  pendingReadyToRequestMic: z.boolean().optional(),
  actionEventPending: z.string().optional(),
  pipOpenedPending: z.boolean().optional(),
  isPipActive: z.boolean().optional(),
  pipClosed: z.boolean().optional(),
  devices: z.array(z.custom<MediaDevice>()).optional(),
  selectedDeviceId: z.string().optional(),
  userSelectedDeviceId: z.string().optional(),
});

export const setupEventPayloadSchema = z.object({
  action: z.string(),
  elementId: z.string().optional(),
  presentationText: z.string().optional(),
  data: z.unknown().optional(),
});
