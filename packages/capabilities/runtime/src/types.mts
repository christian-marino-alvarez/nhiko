import type { z } from 'zod';
export enum SignalType {
  ICON_CLICKED = 'runtime.icon.clicked',
  INSTALLED = 'runtime.installed',
  UPDATED = 'runtime.updated',
  OPEN_PAGE = 'runtime.open-page',
  PAGE_OPENED = 'runtime.page-opened',
  ENSURE_OFFSCREEN = 'runtime.ensure-offscreen',
  OFFSCREEN_READY = 'runtime.offscreen-ready',
  ERROR = 'runtime.error',
}

export enum DataType {
  CLICK = 'runtime.click',
  INSTALL = 'runtime.install',
  OPEN_PAGE = 'runtime.open-page.request',
  PAGE_OPENED = 'runtime.page-opened.result',
  ENSURE_OFFSCREEN = 'runtime.ensure-offscreen.request',
  OFFSCREEN_READY = 'runtime.offscreen-ready.result',
  ERROR = 'runtime.error.result',
}


import type { installSchema } from './schema.mts';

export type Install = z.infer<typeof installSchema>;

export type Body = Record<string, never>;
