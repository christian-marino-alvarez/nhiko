import { z } from 'zod';
import {
  ALLOWED_AUTH_PROVIDERS,
  NHIKO_ENVIRONMENTS,
  SUPPORTED_PLATFORMS,
} from './constants';

export const NhikoEnvSchema = z.enum(NHIKO_ENVIRONMENTS);
export const SupportedPlatformSchema = z.enum(SUPPORTED_PLATFORMS);
export const AllowedAuthProviderSchema = z.enum(ALLOWED_AUTH_PROVIDERS);

export const VerifyAuthRequestSchema = z.object({
  inviteCode: z.string().trim().max(128).optional(),
  platform: SupportedPlatformSchema.optional(),
});

export const IssueAppCheckRequestSchema = z.object({
  appId: z.string().trim().min(1).max(256).optional(),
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

export const ErrorResponseSchema = z.object({
  ok: z.literal(false),
  error: z.string(),
});
