import { z } from 'zod';

export const mediaKindSchema = z.enum(['audioinput', 'audiooutput', 'videoinput']);

export const mediaPermissionStateSchema = z.enum(['granted', 'prompt', 'denied']);

export const mediaDeviceSchema = z.object({
  deviceId: z.string(),
  kind: mediaKindSchema,
  label: z.string(),
  groupId: z.string().optional(),
  isDefault: z.boolean().optional(),
});

export const mediaStatusSchema = z.object({
  audio: mediaPermissionStateSchema.optional(),
  video: mediaPermissionStateSchema.optional(),
  devices: z.array(mediaDeviceSchema).optional(),
  error: z.string().optional(),
});

export const mediaQueryPayloadSchema = z.object({
  kind: z.enum(['audio', 'video', 'all']).optional(),
});

export const mediaRequestPayloadSchema = z.object({
  audio: z.union([z.boolean(), z.record(z.string(), z.unknown())]).optional(),
  video: z.union([z.boolean(), z.record(z.string(), z.unknown())]).optional(),
});

export const mediaSelectPayloadSchema = z.object({
  deviceId: z.string(),
  kind: mediaKindSchema.optional(),
});

export const mediaBodySchema = z.object({
  status: mediaStatusSchema.optional(),
  devices: z.array(mediaDeviceSchema).optional(),
  selectedAudioDeviceId: z.string().optional(),
  selectedVideoDeviceId: z.string().optional(),
  lastError: z.string().optional(),
});

export type MediaKind = z.infer<typeof mediaKindSchema>;
export type MediaPermissionState = z.infer<typeof mediaPermissionStateSchema>;
export type MediaDevice = z.infer<typeof mediaDeviceSchema>;
export type MediaStatus = z.infer<typeof mediaStatusSchema>;
export type MediaQueryPayload = z.infer<typeof mediaQueryPayloadSchema>;
export type MediaRequestPayload = z.infer<typeof mediaRequestPayloadSchema>;
export type MediaSelectPayload = z.infer<typeof mediaSelectPayloadSchema>;
export type MediaBody = z.infer<typeof mediaBodySchema>;
