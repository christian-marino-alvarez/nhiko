import { z } from 'zod';

export const orbStateSchema = z.enum([
  'idle',
  'listening',
  'thinking',
  'speaking',
]);

export const siteLanguageSchema = z.enum(['es', 'en']);

export const siteRouteViewSchema = z.enum(['landing', 'privacy']);

export const sitePlatformSchema = z.enum(['desktop', 'ios', 'android']);

export const siteExtensionStateSchema = z.enum([
  'not_installed',
  'no_update',
  'update_available',
  'throttled',
]);

export const siteFlagSourceSchema = z.enum([
  'remote',
  'default',
  'static',
  'preview',
]);

export const siteViewModelSchema = z.object({
  containerSelector: z.string(),
  language: siteLanguageSchema,
  view: siteRouteViewSchema,
  platform: sitePlatformSchema,
  extensionState: siteExtensionStateSchema,
  currentVersion: z.string().optional(),
  availableVersion: z.string().optional(),
  isUpdating: z.boolean(),
  statusToast: z.string().optional(),
  orbState: orbStateSchema,
  activeQuestionIndex: z.number(),
  activeJourneyStep: z.number(),
  sidePanelOpen: z.boolean(),
  manualRatings: z.record(z.string(), z.number()),
  chromeStoreUrl: z.string(),
  domain: z.string(),
  siteEnabled: z.boolean(),
  siteFlagSource: siteFlagSourceSchema.optional(),
  launchBadge: z.string().optional(),
  launchDate: z.string().optional(),
  launchCtaUrl: z.string().optional(),
  betaGateEnabled: z.boolean(),
  betaAuthorized: z.boolean(),
  betaUserEmail: z.string().optional(),
  betaUserName: z.string().optional(),
  betaHasInviteLink: z.boolean(),
  betaSigningIn: z.boolean(),
  betaAuthError: z.string().optional(),
  waitlistSubmitting: z.boolean(),
  waitlistSubmitted: z.boolean(),
  waitlistMessage: z.string().optional(),
  waitlistError: z.string().optional(),
});

export const siteEventActionSchema = z.enum([
  'install-chrome',
  'install-mobile',
  'check-update',
  'apply-update',
  'open-app',
  'navigate-view',
  'switch-language',
  'select-orb-state',
  'select-question',
  'select-journey',
  'toggle-side-panel',
  'rate-property',
  'reset-rating',
  'dismiss-toast',
  'check-launch-status',
  'beta-sign-in',
  'beta-sign-out',
  'join-waitlist',
]);

export const siteEventSchema = z.object({
  action: siteEventActionSchema,
  value: z.string().optional(),
  numericValue: z.number().optional(),
});

export const renderedResultSchema = z.object({
  containerSelector: z.string(),
  view: siteRouteViewSchema,
  language: siteLanguageSchema,
});

export const bodySchema = z.object({
  rendered: z.boolean().optional(),
  orbState: orbStateSchema.optional(),
});
