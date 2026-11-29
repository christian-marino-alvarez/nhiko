import { z } from 'zod';

export const windowTypeSchema = z.enum(['normal', 'popup', 'panel', 'app', 'devtools']);
export const windowStateSchema = z.enum(['normal', 'minimized', 'maximized', 'fullscreen', 'locked-fullscreen']);

export const windowTabSummarySchema = z.object({
  id: z.number().optional(),
  windowId: z.number().optional(),
  index: z.number().optional(),
  url: z.string().optional(),
  title: z.string().optional(),
  active: z.boolean().optional(),
  pinned: z.boolean().optional(),
  status: z.string().optional(),
  favIconUrl: z.string().optional(),
});

export const browserWindowSchema = z.object({
  id: z.number().optional(),
  focused: z.boolean(),
  top: z.number().optional(),
  left: z.number().optional(),
  width: z.number().optional(),
  height: z.number().optional(),
  tabs: z.array(windowTabSummarySchema).optional(),
  incognito: z.boolean(),
  type: windowTypeSchema.optional(),
  state: windowStateSchema.optional(),
  alwaysOnTop: z.boolean(),
  sessionId: z.string().optional(),
});

export const getWindowSchema = z.object({
  windowId: z.number(),
  populate: z.boolean().optional(),
  windowTypes: z.array(windowTypeSchema).optional(),
});

export const getCurrentWindowSchema = z.object({
  populate: z.boolean().optional(),
  windowTypes: z.array(windowTypeSchema).optional(),
});

export const getAllWindowsSchema = z.object({
  populate: z.boolean().optional(),
  windowTypes: z.array(windowTypeSchema).optional(),
});

export const createWindowSchema = z.object({
  url: z.union([z.string(), z.array(z.string())]).optional(),
  tabId: z.number().optional(),
  left: z.number().optional(),
  top: z.number().optional(),
  width: z.number().optional(),
  height: z.number().optional(),
  focused: z.boolean().optional(),
  incognito: z.boolean().optional(),
  type: z.enum(['normal', 'popup', 'panel']).optional(),
  state: windowStateSchema.optional(),
});

export const updateWindowSchema = z.object({
  windowId: z.number(),
  left: z.number().optional(),
  top: z.number().optional(),
  width: z.number().optional(),
  height: z.number().optional(),
  focused: z.boolean().optional(),
  drawAttention: z.boolean().optional(),
  state: windowStateSchema.optional(),
});

export const removeWindowSchema = z.object({
  windowId: z.number(),
});

export const windowRemovedResultSchema = z.object({
  windowId: z.number(),
});

export const windowsErrorSchema = z.object({
  operation: z.string(),
  message: z.string(),
  code: z.string().optional(),
});

export const windowsBodySchema = z.object({}).strict();
export const DEFAULT_WINDOWS_BODY: Record<string, never> = {};
