import type { z } from 'zod';
export enum SignalType {
  ICON_CLICKED = 'runtime.icon.clicked',
  INSTALLED = 'runtime.installed',
  UPDATED = 'runtime.updated',
  OPEN_PAGE = 'runtime.open-page',
  PAGE_OPENED = 'runtime.page-opened',
  ENSURE_OFFSCREEN = 'runtime.ensure-offscreen',
  OFFSCREEN_READY = 'runtime.offscreen-ready',
  UPDATE_AVAILABLE = 'runtime.update-available',
  ERROR = 'runtime.error',
}

export enum DataType {
  CLICK = 'runtime.click',
  INSTALL = 'runtime.install',
  OPEN_PAGE = 'runtime.open-page.request',
  PAGE_OPENED = 'runtime.page-opened.result',
  ENSURE_OFFSCREEN = 'runtime.ensure-offscreen.request',
  OFFSCREEN_READY = 'runtime.offscreen-ready.result',
  UPDATE_AVAILABLE = 'runtime.update-available.event',
  ERROR = 'runtime.error.result',
}


import type {
  externalMessageSchema,
  installSchema,
  updateAvailableSchema,
  updateCheckResponseSchema,
} from './schema.mts';

export type Install = z.infer<typeof installSchema>;
export type ExternalMessage = z.infer<typeof externalMessageSchema>;
export type UpdateAvailable = z.infer<typeof updateAvailableSchema>;
export type UpdateCheckResponse = z.infer<typeof updateCheckResponseSchema>;

export type Body = Record<string, never>;
