import type { z } from 'zod';
import type {
  authErrorCodeSchema,
  bodySchema,
  signInRequestSchema,
  signOutRequestSchema,
  siteAuthStatusSchema,
  waitlistErrorCodeSchema,
  waitlistRequestSchema,
  waitlistResultSchema,
} from './schema.mts';

export enum SignalType {
  SIGN_IN = 'site-auth.sign-in',
  SIGN_OUT = 'site-auth.sign-out',
  STATUS = 'site-auth.status',
  JOIN_WAITLIST = 'site-auth.join-waitlist',
  WAITLIST_RESULT = 'site-auth.waitlist-result',
}

export enum DataType {
  SIGN_IN_REQUEST = 'site-auth.sign-in.request',
  SIGN_OUT_REQUEST = 'site-auth.sign-out.request',
  STATUS = 'site-auth.status.result',
  WAITLIST_REQUEST = 'site-auth.waitlist-request',
  WAITLIST_RESULT = 'site-auth.waitlist-result',
}

export type AuthErrorCode = z.infer<typeof authErrorCodeSchema>;
export type SignInRequest = z.infer<typeof signInRequestSchema>;
export type SignOutRequest = z.infer<typeof signOutRequestSchema>;
export type SiteAuthStatus = z.infer<typeof siteAuthStatusSchema>;
export type WaitlistErrorCode = z.infer<typeof waitlistErrorCodeSchema>;
export type WaitlistRequest = z.infer<typeof waitlistRequestSchema>;
export type WaitlistResult = z.infer<typeof waitlistResultSchema>;
export type Body = z.infer<typeof bodySchema>;
