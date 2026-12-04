import type { z } from 'zod';
import type {
  bodySchema,
  orbStateSchema,
  renderedResultSchema,
  siteEventActionSchema,
  siteEventSchema,
  siteExtensionStateSchema,
  siteFlagSourceSchema,
  siteLanguageSchema,
  sitePlatformSchema,
  siteRouteViewSchema,
  siteViewModelSchema,
} from './schema.mts';

export enum SignalType {
  RENDER = 'site-view.render',
  UPDATE = 'site-view.update',
  RENDERED = 'site-view.rendered',
  EVENT = 'site-view.event',
}

export enum DataType {
  VIEW_MODEL = 'site-view.view-model',
  RENDERED_RESULT = 'site-view.rendered.result',
  EVENT = 'site-view.event.payload',
}

export type OrbState = z.infer<typeof orbStateSchema>;
export type SiteLanguage = z.infer<typeof siteLanguageSchema>;
export type SiteRouteView = z.infer<typeof siteRouteViewSchema>;
export type SitePlatform = z.infer<typeof sitePlatformSchema>;
export type SiteExtensionState = z.infer<typeof siteExtensionStateSchema>;
export type SiteFlagSource = z.infer<typeof siteFlagSourceSchema>;
export type SiteViewModel = z.infer<typeof siteViewModelSchema>;
export type SiteEventAction = z.infer<typeof siteEventActionSchema>;
export type SiteEvent = z.infer<typeof siteEventSchema>;
export type RenderedResult = z.infer<typeof renderedResultSchema>;
export type Body = z.infer<typeof bodySchema>;
