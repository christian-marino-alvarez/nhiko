import { z } from 'zod';
import {
  ALLOWED_AUTH_PROVIDERS,
  GA4_MAX_EVENTS_PER_BATCH,
  NHIKO_ENVIRONMENTS,
  SUPPORTED_PLATFORMS,
  TRACKING_CLIENTS,
  TRACKING_EVENT_KINDS,
  TRACKING_SURFACES,
} from './constants';

export const NhikoEnvSchema = z.enum(NHIKO_ENVIRONMENTS);
export const SupportedPlatformSchema = z.enum(SUPPORTED_PLATFORMS);
export const AllowedAuthProviderSchema = z.enum(ALLOWED_AUTH_PROVIDERS);
export const TrackingClientSchema = z.enum(TRACKING_CLIENTS);
export const TrackingSurfaceSchema = z.enum(TRACKING_SURFACES);
export const TrackingEventKindSchema = z.enum(TRACKING_EVENT_KINDS);

export const VerifyAuthRequestSchema = z.object({
  inviteCode: z.string().trim().max(128).optional(),
  platform: SupportedPlatformSchema.optional(),
});

export const IssueAppCheckRequestSchema = z.object({
  appId: z.string().trim().min(1).max(256).optional(),
});

export const TrackingParamValueSchema = z.union([
  z.string().max(256),
  z.number().finite(),
  z.boolean(),
]);

export const TrackingErrorDetailSchema = z.object({
  domain: z.string().trim().min(1).max(64),
  signal: z.string().trim().min(1).max(80).optional(),
  code: z.string().trim().min(1).max(64).optional(),
  message: z.string().trim().min(1).max(500),
  stack: z.string().max(2048).optional(),
  fatal: z.boolean().optional(),
});

export const TrackingEventSchema = z.object({
  kind: TrackingEventKindSchema,
  name: z
    .string()
    .trim()
    .regex(/^[a-zA-Z][a-zA-Z0-9_]{0,39}$/),
  timestampMicros: z.number().int().positive().optional(),
  engagementTimeMsec: z.number().int().min(1).max(86_400_000).optional(),
  params: z
    .record(
      z.string().regex(/^[a-zA-Z][a-zA-Z0-9_]{0,39}$/),
      TrackingParamValueSchema
    )
    .optional(),
  error: TrackingErrorDetailSchema.optional(),
});

export const TrackEventsRequestSchema = z.object({
  client: TrackingClientSchema,
  clientId: z.string().trim().min(8).max(128),
  sessionId: z.string().trim().min(1).max(64),
  surface: TrackingSurfaceSchema,
  appVersion: z.string().trim().min(1).max(32),
  language: z.string().trim().min(2).max(16).optional(),
  events: z.array(TrackingEventSchema).min(1).max(GA4_MAX_EVENTS_PER_BATCH),
});

export const NhikoCustomClaimsSchema = z.object({
  nhikoAccess: z.boolean().optional(),
  nhikoEnv: NhikoEnvSchema.optional(),
  nhikoAuthorizedAt: z.number().int().nonnegative().optional(),
  blocked: z.boolean().optional(),
});

export const VerifyAuthResponseSchema = z.object({
  ok: z.literal(true),
  authorized: z.literal(true),
  env: NhikoEnvSchema,
  uid: z.string(),
  email: z.string(),
  name: z.string(),
  provider: AllowedAuthProviderSchema,
  claimsUpdated: z.boolean(),
});

export const IssueAppCheckResponseSchema = z.object({
  ok: z.literal(true),
  token: z.string(),
  expireTimeMillis: z.number().int().nonnegative(),
  ttlMillis: z.number().int().positive(),
});

export const TrackEventsResponseSchema = z.object({
  ok: z.literal(true),
  env: NhikoEnvSchema,
  client: TrackingClientSchema,
  accepted: z.number().int().nonnegative(),
  errorsLogged: z.number().int().nonnegative(),
  ga4Forwarded: z.boolean(),
});

export const ErrorResponseSchema = z.object({
  ok: z.literal(false),
  error: z.string(),
});
