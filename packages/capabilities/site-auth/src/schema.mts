import { z } from 'zod';

export const authErrorCodeSchema = z.enum([
  'missing_invite',
  'invalid_invite',
  'invalid_token',
  'email_not_allowed',
  'popup_closed',
  'firebase_unconfigured',
  'server_not_configured',
  'auth_failed',
]);

export const waitlistErrorCodeSchema = z.enum([
  'invalid_email',
  'waitlist_unconfigured',
  'waitlist_failed',
]);

export const signInRequestSchema = z.object({
  inviteCode: z.string().optional(),
});

export const signOutRequestSchema = z.object({});

export const waitlistRequestSchema = z.object({
  email: z.string(),
  language: z.enum(['es', 'en']).optional(),
  source: z.enum(['launch', 'beta_gate']).optional(),
});

export const siteAuthStatusSchema = z.object({
  ready: z.boolean(),
  authorized: z.boolean(),
  email: z.string().optional(),
  name: z.string().optional(),
  hasInviteFromLink: z.boolean(),
  errorCode: authErrorCodeSchema.optional(),
  timestamp: z.number().optional(),
});

export const waitlistResultSchema = z.object({
  ok: z.boolean(),
  alreadyRegistered: z.boolean().optional(),
  email: z.string().optional(),
  errorCode: waitlistErrorCodeSchema.optional(),
  timestamp: z.number().optional(),
});

export const bodySchema = z.object({
  pendingStatus: siteAuthStatusSchema.nullable().optional(),
  pendingWaitlistResult: waitlistResultSchema.nullable().optional(),
});
