import { createHash, timingSafeEqual } from 'node:crypto';
import type {
  AccessDecision,
  AccessEvaluationInput,
  AllowedAuthProvider,
  NhikoEnv,
  RateLimitBucket,
} from './types';

function normalizeListItem(item: string, lowercase: boolean): string {
  const trimmed = item.trim();
  const normalized = lowercase ? trimmed.toLowerCase() : trimmed;
  return normalized;
}

export function parseCommaSeparatedList(raw: string, lowercase = false): string[] {
  const result: string[] = [];
  const parts = raw ? raw.split(',') : [];
  for (const part of parts) {
    const normalized = normalizeListItem(part, lowercase);
    if (normalized.length > 0) {
      result.push(normalized);
    }
  }
  return result;
}

export function sha256Hex(value: string): string {
  const digest = createHash('sha256').update(value, 'utf8').digest('hex');
  return digest;
}

export function timingSafeEqualStrings(a: string, b: string): boolean {
  const digestA = createHash('sha256').update(a, 'utf8').digest();
  const digestB = createHash('sha256').update(b, 'utf8').digest();
  const matched = timingSafeEqual(digestA, digestB);
  return matched;
}

function isNormalizedSecretMatch(
  normalizedCandidate: string,
  rawAllowed: string,
  uppercase: boolean
): boolean {
  const trimmed = rawAllowed.trim();
  const normalizedAllowed = uppercase ? trimmed.toUpperCase() : trimmed.toLowerCase();
  const matched =
    normalizedAllowed.length > 0 && timingSafeEqualStrings(normalizedCandidate, normalizedAllowed);
  return matched;
}

export function matchesAnyInviteCode(candidate: string, allowedCodes: string[]): boolean {
  const normalizedCandidate = candidate.trim().toUpperCase();
  const list = normalizedCandidate.length > 0 ? allowedCodes : [];
  let matched = false;
  for (const allowedCode of list) {
    if (isNormalizedSecretMatch(normalizedCandidate, allowedCode, true)) {
      matched = true;
    }
  }
  return matched;
}

export function matchesAllowedEmail(email: string, allowedEmails: string[]): boolean {
  const normalizedEmail = email.trim().toLowerCase();
  const list = normalizedEmail.length > 0 ? allowedEmails : [];
  let matched = false;
  for (const allowedEmail of list) {
    if (isNormalizedSecretMatch(normalizedEmail, allowedEmail, false)) {
      matched = true;
    }
  }
  return matched;
}

function hasOriginMatch(origin: string, allowedOrigins: string[]): boolean {
  const normalizedOrigin = origin.trim();
  let matched = false;
  for (const candidate of allowedOrigins) {
    if (normalizedOrigin === candidate.trim()) {
      matched = true;
    }
  }
  return matched;
}

export function isOriginAllowed(origin: string | undefined, allowedOrigins: string[]): boolean {
  const allowed = origin ? hasOriginMatch(origin, allowedOrigins) : true;
  return allowed;
}

export function extractBearerToken(authorizationHeader: string | undefined): string {
  const trimmed = (authorizationHeader ?? '').trim();
  const prefix = 'Bearer ';
  const token = trimmed.startsWith(prefix) ? trimmed.slice(prefix.length).trim() : '';
  return token;
}

function toAllowedProvider(value: string | undefined): AllowedAuthProvider | null {
  let provider: AllowedAuthProvider | null = null;
  if (value === 'google.com' || value === 'apple.com') {
    provider = value;
  }
  return provider;
}

export function resolveAuthProvider(signInProvider: string | undefined): AllowedAuthProvider | null {
  const resolved = toAllowedProvider(signInProvider);
  return resolved;
}

function evictRateLimitKeys(
  store: Map<string, RateLimitBucket>,
  nowMs: number,
  maxKeys: number
): void {
  for (const [key, bucket] of store) {
    if (bucket.resetAt <= nowMs) {
      store.delete(key);
    }
  }
  const overflow = store.size - maxKeys;
  const oldestKeys = overflow > 0 ? Array.from(store.keys()).slice(0, overflow) : [];
  for (const key of oldestKeys) {
    store.delete(key);
  }
}

export function consumeRateLimit(
  store: Map<string, RateLimitBucket>,
  key: string,
  limit: number,
  windowMs: number,
  nowMs: number,
  maxKeys: number
): boolean {
  const current = store.get(key);
  const active = current && current.resetAt > nowMs ? current : undefined;
  const nextBucket: RateLimitBucket = active
    ? { count: active.count + 1, resetAt: active.resetAt }
    : { count: 1, resetAt: nowMs + windowMs };
  if (!store.has(key) && store.size >= maxKeys) {
    evictRateLimitKeys(store, nowMs, maxKeys - 1);
  }
  store.set(key, nextBucket);
  const allowed = nextBucket.count <= limit;
  return allowed;
}

export function isVerifiedProviderEmail(
  email: string | undefined,
  emailVerified: boolean,
  provider: AllowedAuthProvider
): boolean {
  const normalized = (email ?? '').trim();
  const hasEmail = normalized.length > 0;
  const verified = hasEmail && (emailVerified === true || provider === 'apple.com');
  return verified;
}

function resolveIdentityRejection(
  input: AccessEvaluationInput,
  provider: AllowedAuthProvider | null
): string | null {
  let rejection: string | null = null;
  if (input.disabled) {
    rejection = 'account_disabled';
  }
  if (!rejection && input.claims?.blocked === true) {
    rejection = 'account_blocked';
  }
  if (!rejection && !provider) {
    rejection = 'unsupported_auth_provider';
  }
  const hasUnverifiedEmail =
    !rejection &&
    provider !== null &&
    !isVerifiedProviderEmail(input.email, input.emailVerified, provider);
  if (hasUnverifiedEmail) {
    rejection = 'email_not_verified';
  }
  return rejection;
}

function hasEnvironmentClaim(input: AccessEvaluationInput): boolean {
  const hasAccess = input.claims?.nhikoAccess === true;
  const sameEnv = input.claims?.nhikoEnv === input.env;
  return hasAccess && sameEnv;
}

function evaluateBetaAccess(
  input: AccessEvaluationInput,
  provider: AllowedAuthProvider
): AccessDecision {
  const hasClaim = hasEnvironmentClaim(input);
  const emailText = (input.email ?? '').trim().toLowerCase();
  const emailAllowed = matchesAllowedEmail(emailText, input.allowedEmails);
  const inviteText = (input.inviteCode ?? '').trim();
  const inviteAllowed = matchesAnyInviteCode(inviteText, input.allowedInviteCodes);

  let decision: AccessDecision;
  if (hasClaim || emailAllowed || inviteAllowed) {
    decision = {
      authorized: true,
      status: 200,
      provider,
      shouldUpdateClaims: !hasClaim,
    };
  } else {
    const deniedError = inviteText.length > 0 ? 'invalid_invite' : 'invite_required';
    decision = {
      authorized: false,
      status: 403,
      error: deniedError,
      shouldUpdateClaims: false,
    };
  }
  return decision;
}

export function evaluateAccessDecision(input: AccessEvaluationInput): AccessDecision {
  const provider = resolveAuthProvider(input.signInProvider);
  const rejection = resolveIdentityRejection(input, provider);

  let decision: AccessDecision;
  if (rejection || !provider) {
    decision = {
      authorized: false,
      status: 403,
      error: rejection ?? 'unsupported_auth_provider',
      shouldUpdateClaims: false,
    };
  } else if (!input.requireBetaInvite) {
    const hasClaim = hasEnvironmentClaim(input);
    decision = {
      authorized: true,
      status: 200,
      provider,
      shouldUpdateClaims: !hasClaim,
    };
  } else {
    decision = evaluateBetaAccess(input, provider);
  }
  return decision;
}

export function resolveRequestedAppId(
  requestedAppId: string | undefined,
  allowedAppIds: string[]
): string | null {
  let resolved: string | null = null;
  const trimmed = (requestedAppId ?? '').trim();
  const allowDefaultSingle = trimmed.length === 0 && allowedAppIds.length === 1;
  if (allowDefaultSingle) {
    resolved = allowedAppIds[0] ?? null;
  }
  if (!resolved && trimmed.length > 0 && allowedAppIds.includes(trimmed)) {
    resolved = trimmed;
  }
  return resolved;
}

export function buildMergedCustomClaims(
  existingClaims: Record<string, unknown> | undefined,
  env: NhikoEnv,
  nowMs: number
): Record<string, unknown> {
  const base = existingClaims ? { ...existingClaims } : {};
  const merged: Record<string, unknown> = {
    ...base,
    nhikoAccess: true,
    nhikoEnv: env,
    nhikoAuthorizedAt: nowMs,
  };
  return merged;
}
