import type { z } from 'zod';
import type {
  AllowedAuthProviderSchema,
  ErrorResponseSchema,
  IssueAppCheckRequestSchema,
  IssueAppCheckResponseSchema,
  NhikoCustomClaimsSchema,
  NhikoEnvSchema,
  SupportedPlatformSchema,
  TrackEventsRequestSchema,
  TrackEventsResponseSchema,
  TrackingClientSchema,
  TrackingErrorDetailSchema,
  TrackingEventKindSchema,
  TrackingEventSchema,
  TrackingParamValueSchema,
  TrackingSurfaceSchema,
  VerifyAuthRequestSchema,
  VerifyAuthResponseSchema,
} from './schema';

export type NhikoEnv = z.infer<typeof NhikoEnvSchema>;
export type SupportedPlatform = z.infer<typeof SupportedPlatformSchema>;
export type AllowedAuthProvider = z.infer<typeof AllowedAuthProviderSchema>;
export type TrackingClient = z.infer<typeof TrackingClientSchema>;
export type TrackingSurface = z.infer<typeof TrackingSurfaceSchema>;
export type TrackingEventKind = z.infer<typeof TrackingEventKindSchema>;
export type TrackingParamValue = z.infer<typeof TrackingParamValueSchema>;
export type TrackingErrorDetail = z.infer<typeof TrackingErrorDetailSchema>;
export type TrackingEvent = z.infer<typeof TrackingEventSchema>;
export type TrackEventsRequest = z.infer<typeof TrackEventsRequestSchema>;
export type TrackEventsResponse = z.infer<typeof TrackEventsResponseSchema>;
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

export interface ClientTokenRegistry {
  site: string[];
  mv3: string[];
  mobile: string[];
}

export interface Ga4EventPayload {
  name: string;
  params: Record<string, string | number | boolean>;
}

export interface Ga4MeasurementPayload {
  client_id: string;
  timestamp_micros?: number;
  events: Ga4EventPayload[];
}

export interface CloudErrorReportEntry {
  severity: 'ERROR';
  '@type': string;
  serviceContext: {
    service: string;
    version: string;
  };
  message: string;
  context: {
    user: string;
  };
  labels: Record<string, string>;
}
