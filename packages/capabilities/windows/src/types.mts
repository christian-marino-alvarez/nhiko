import type { z } from 'zod';
import {
  browserWindowSchema,
  createWindowSchema,
  getAllWindowsSchema,
  getCurrentWindowSchema,
  getWindowSchema,
  removeWindowSchema,
  updateWindowSchema,
  windowRemovedResultSchema,
  windowsBodySchema,
  windowsErrorSchema,
} from './schema.mts';

export type WindowsBody = z.infer<typeof windowsBodySchema>;
export type BrowserWindow = z.infer<typeof browserWindowSchema>;
export type GetWindowPayload = z.infer<typeof getWindowSchema>;
export type GetCurrentWindowPayload = z.infer<typeof getCurrentWindowSchema>;
export type GetAllWindowsPayload = z.infer<typeof getAllWindowsSchema>;
export type CreateWindowPayload = z.infer<typeof createWindowSchema>;
export type UpdateWindowPayload = z.infer<typeof updateWindowSchema>;
export type RemoveWindowPayload = z.infer<typeof removeWindowSchema>;
export type WindowRemovedResult = z.infer<typeof windowRemovedResultSchema>;
export type WindowsError = z.infer<typeof windowsErrorSchema>;
