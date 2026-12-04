import type { z } from 'zod';
import type {
  AllowedAuthProviderSchema,
  ErrorResponseSchema,
  IssueAppCheckRequestSchema,
  IssueAppCheckResponseSchema,
  NhikoCustomClaimsSchema,
  NhikoEnvSchema,
  SupportedPlatformSchema,
  VerifyAuthRequestSchema,
  VerifyAuthResponseSchema,
} from './schema';

export type NhikoEnv = z.infer<typeof NhikoEnvSchema>;
export type SupportedPlatform = z.infer<typeof SupportedPlatformSchema>;
export type AllowedAuthProvider = z.infer<typeof AllowedAuthProviderSchema>;
export type VerifyAuthRequest = z.infer<typeof VerifyAuthRequestSchema>;
export type IssueAppCheckRequest = z.infer<typeof IssueAppCheckRequestSchema>;
export type NhikoCustomClaims = z.infer<typeof NhikoCustomClaimsSchema>;
export type VerifyAuthResponse = z.infer<typeof VerifyAuthResponseSchema>;
export type IssueAppCheckResponse = z.infer<typeof IssueAppCheckResponseSchema>;
export type ErrorResponse = z.infer<typeof ErrorResponseSchema>;

export interface AccessEvaluationInput {
  env: NhikoEnv;
  requireBetaInvite: boolean;
  disabled: boolean;
  email: string | undefined;
  emailVerified: boolean;
  signInProvider: string | undefined;
  claims: NhikoCustomClaims | undefined;
  inviteCode: string | undefined;
  allowedInviteCodes: string[];
  allowedEmails: string[];
}

export interface RateLimitBucket {
  count: number;
  resetAt: number;
}

export interface AccessDecision {
  authorized: boolean;
  status: number;
  error?: string;
  provider?: AllowedAuthProvider;
  shouldUpdateClaims: boolean;
}
