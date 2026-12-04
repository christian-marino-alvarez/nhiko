import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildMergedCustomClaims,
  consumeRateLimit,
  evaluateAccessDecision,
  extractBearerToken,
  isOriginAllowed,
  matchesAllowedEmail,
  matchesAnyInviteCode,
  parseCommaSeparatedList,
  resolveAuthProvider,
  resolveRequestedAppId,
} from './helpers';

test('parseCommaSeparatedList trims, drops empty items, and lowercases when requested', () => {
  assert.deepEqual(parseCommaSeparatedList(' a , , B , c '), ['a', 'B', 'c']);
  assert.deepEqual(parseCommaSeparatedList(' User@Example.com , ADMIN@nhiko.COM ', true), [
    'user@example.com',
    'admin@nhiko.com',
  ]);
  assert.deepEqual(parseCommaSeparatedList(''), []);
});

test('matchesAnyInviteCode validates case-insensitively with trimming', () => {
  const codes = ['NHIKO-BETA-1', 'EARLY-VIP'];
  assert.equal(matchesAnyInviteCode('nhiko-beta-1', codes), true);
  assert.equal(matchesAnyInviteCode('  EARLY-VIP  ', codes), true);
  assert.equal(matchesAnyInviteCode('WRONG-CODE', codes), false);
  assert.equal(matchesAnyInviteCode('', codes), false);
});

test('matchesAllowedEmail validates case-insensitively with trimming', () => {
  const allowed = ['alice@nhiko.com', 'bob@example.com'];
  assert.equal(matchesAllowedEmail(' ALICE@nhiko.com ', allowed), true);
  assert.equal(matchesAllowedEmail('charlie@nhiko.com', allowed), false);
  assert.equal(matchesAllowedEmail('', allowed), false);
});

test('isOriginAllowed permits missing Origin for native clients and strictly checks web origins', () => {
  const allowed = ['https://beta.nhiko.com', 'https://nhiko.com'];
  assert.equal(isOriginAllowed(undefined, allowed), true);
  assert.equal(isOriginAllowed('https://beta.nhiko.com', allowed), true);
  assert.equal(isOriginAllowed('https://evil.example.com', allowed), false);
});

test('extractBearerToken parses Bearer header safely', () => {
  assert.equal(extractBearerToken('Bearer abc.def.ghi'), 'abc.def.ghi');
  assert.equal(extractBearerToken('  Bearer   token123  '), 'token123');
  assert.equal(extractBearerToken('Basic xyz'), '');
  assert.equal(extractBearerToken(undefined), '');
});

test('resolveAuthProvider strictly trusts sign_in_provider google.com or apple.com', () => {
  assert.equal(resolveAuthProvider('google.com'), 'google.com');
  assert.equal(resolveAuthProvider('apple.com'), 'apple.com');
  assert.equal(resolveAuthProvider('anonymous'), null);
  assert.equal(resolveAuthProvider('password'), null);
  assert.equal(resolveAuthProvider(undefined), null);
});

test('consumeRateLimit blocks after limit, resets after window, and bounds stored keys', () => {
  const store = new Map<string, { count: number; resetAt: number }>();
  assert.equal(consumeRateLimit(store, 'uid:1', 2, 1000, 0, 10), true);
  assert.equal(consumeRateLimit(store, 'uid:1', 2, 1000, 10, 10), true);
  assert.equal(consumeRateLimit(store, 'uid:1', 2, 1000, 20, 10), false);
  assert.equal(consumeRateLimit(store, 'uid:1', 2, 1000, 1500, 10), true);
  for (let index = 0; index < 20; index += 1) {
    consumeRateLimit(store, `ip:${index}`, 5, 1000, 1600, 10);
  }
  assert.ok(store.size <= 10);
});

test('evaluateAccessDecision enforces disabled, blocked, anonymous, email verification, beta, and pro rules', () => {
  const basePro = {
    env: 'pro' as const,
    requireBetaInvite: false,
    disabled: false,
    email: 'user@nhiko.com',
    emailVerified: true,
    signInProvider: 'google.com',
    claims: undefined,
    inviteCode: undefined,
    allowedInviteCodes: [],
    allowedEmails: [],
  };

  assert.deepEqual(evaluateAccessDecision(basePro), {
    authorized: true,
    status: 200,
    provider: 'google.com',
    shouldUpdateClaims: true,
  });

  assert.deepEqual(
    evaluateAccessDecision({
      ...basePro,
      claims: { nhikoAccess: true, nhikoEnv: 'pro' },
    }),
    {
      authorized: true,
      status: 200,
      provider: 'google.com',
      shouldUpdateClaims: false,
    }
  );

  assert.deepEqual(evaluateAccessDecision({ ...basePro, disabled: true }), {
    authorized: false,
    status: 403,
    error: 'account_disabled',
    shouldUpdateClaims: false,
  });

  assert.deepEqual(evaluateAccessDecision({ ...basePro, claims: { blocked: true } }), {
    authorized: false,
    status: 403,
    error: 'account_blocked',
    shouldUpdateClaims: false,
  });

  assert.deepEqual(
    evaluateAccessDecision({ ...basePro, signInProvider: 'anonymous' }),
    {
      authorized: false,
      status: 403,
      error: 'unsupported_auth_provider',
      shouldUpdateClaims: false,
    }
  );

  assert.deepEqual(evaluateAccessDecision({ ...basePro, emailVerified: false }), {
    authorized: false,
    status: 403,
    error: 'email_not_verified',
    shouldUpdateClaims: false,
  });

  assert.deepEqual(
    evaluateAccessDecision({
      ...basePro,
      signInProvider: 'apple.com',
      email: 'privaterelay@privaterelay.appleid.com',
      emailVerified: false,
    }),
    {
      authorized: true,
      status: 200,
      provider: 'apple.com',
      shouldUpdateClaims: true,
    }
  );

  const baseBeta = {
    ...basePro,
    env: 'beta' as const,
    requireBetaInvite: true,
    allowedInviteCodes: ['BETA-OK'],
    allowedEmails: ['vip@nhiko.com'],
  };

  assert.deepEqual(evaluateAccessDecision(baseBeta), {
    authorized: false,
    status: 403,
    error: 'invite_required',
    shouldUpdateClaims: false,
  });

  assert.deepEqual(evaluateAccessDecision({ ...baseBeta, inviteCode: 'NOPE' }), {
    authorized: false,
    status: 403,
    error: 'invalid_invite',
    shouldUpdateClaims: false,
  });

  assert.deepEqual(evaluateAccessDecision({ ...baseBeta, inviteCode: 'beta-ok' }), {
    authorized: true,
    status: 200,
    provider: 'google.com',
    shouldUpdateClaims: true,
  });

  assert.deepEqual(evaluateAccessDecision({ ...baseBeta, email: 'VIP@nhiko.com' }), {
    authorized: true,
    status: 200,
    provider: 'google.com',
    shouldUpdateClaims: true,
  });

  assert.deepEqual(
    evaluateAccessDecision({
      ...baseBeta,
      claims: { nhikoAccess: true, nhikoEnv: 'beta' },
    }),
    {
      authorized: true,
      status: 200,
      provider: 'google.com',
      shouldUpdateClaims: false,
    }
  );
});

test('resolveRequestedAppId handles empty allowlist, default single appId, explicit match, and rejection', () => {
  assert.equal(resolveRequestedAppId(undefined, []), null);
  assert.equal(resolveRequestedAppId(undefined, ['app-1']), 'app-1');
  assert.equal(resolveRequestedAppId(undefined, ['app-1', 'app-2']), null);
  assert.equal(resolveRequestedAppId('app-2', ['app-1', 'app-2']), 'app-2');
  assert.equal(resolveRequestedAppId('app-evil', ['app-1', 'app-2']), null);
});

test('buildMergedCustomClaims preserves existing claims and sets access metadata', () => {
  const merged = buildMergedCustomClaims({ role: 'tester' }, 'beta', 1733350000000);
  assert.deepEqual(merged, {
    role: 'tester',
    nhikoAccess: true,
    nhikoEnv: 'beta',
    nhikoAuthorizedAt: 1733350000000,
  });
});
