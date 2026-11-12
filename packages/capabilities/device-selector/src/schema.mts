import { z } from 'zod';

export const deviceOptionSchema = z.object({
  deviceId: z.string(),
  label: z.string(),
  isDefault: z.boolean().optional(),
});

export const deviceSelectorBodySchema = z.object({
  containerId: z.string().optional(),
  devices: z.array(deviceOptionSchema).optional(),
  selectedDeviceId: z.string().optional(),
  isMounted: z.boolean().optional(),
  lastError: z.string().optional(),
});

export const renderPayloadSchema = z.object({
  containerId: z.string(),
  afterElementId: z.string().optional(),
  devices: z.array(deviceOptionSchema),
  selectedDeviceId: z.string().optional(),
});

export const updatePayloadSchema = z.object({
  devices: z.array(deviceOptionSchema).optional(),
  selectedDeviceId: z.string().optional(),
});

export const removePayloadSchema = z.object({
  containerId: z.string().optional(),
});

export const renderedResultSchema = z.object({
  containerId: z.string(),
  deviceCount: z.number().int().min(0),
  selectedDeviceId: z.string().optional(),
});

export const updatedResultSchema = z.object({
  deviceCount: z.number().int().min(0),
  selectedDeviceId: z.string().optional(),
});

export const removedResultSchema = z.object({
  containerId: z.string(),
});

export const changePayloadSchema = z.object({
  deviceId: z.string(),
  label: z.string().optional(),
});

export const errorPayloadSchema = z.object({
  error: z.string(),
});

