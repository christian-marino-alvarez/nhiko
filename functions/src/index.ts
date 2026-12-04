import { getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAppCheck } from 'firebase-admin/app-check';
import { getAuth, type DecodedIdToken, type UserRecord } from 'firebase-admin/auth';
import { defineBoolean, defineSecret, defineString } from 'firebase-functions/params';
import { onRequest, type Request } from 'firebase-functions/v2/https';
import type { Response } from 'express';
import {
  APP_CHECK_TTL_MILLIS,
  APP_CHECK_UID_RATE_LIMIT,
  CORS_ALLOWED_HEADERS,
  CORS_ALLOWED_METHODS,
  CORS_MAX_AGE_SECONDS,
  FUNCTION_MAX_INSTANCES,
  FUNCTION_REGION,
  IP_RATE_LIMIT,
  MAX_BODY_BYTES,
  RATE_LIMIT_MAX_KEYS,
  RATE_LIMIT_WINDOW_MS,
  SECURITY_HEADERS,
  VERIFY_UID_RATE_LIMIT,
} from './constants';
import {
  buildMergedCustomClaims,
  consumeRateLimit,
  evaluateAccessDecision,
  extractBearerToken,
  isOriginAllowed,
  parseCommaSeparatedList,
  resolveRequestedAppId,
} from './helpers';
import {
  IssueAppCheckRequestSchema,
  NhikoCustomClaimsSchema,
  NhikoEnvSchema,
  VerifyAuthRequestSchema,
} from './schema';
import type {
  AccessDecision,
  ErrorResponse,
  IssueAppCheckRequest,
  IssueAppCheckResponse,
  NhikoCustomClaims,
  NhikoEnv,
  RateLimitBucket,
  VerifyAuthRequest,
  VerifyAuthResponse,
} from './types';

const NHIKO_ENV_PARAM = defineString('NHIKO_ENV', { default: 'pro' });
const NHIKO_REQUIRE_BETA_INVITE_PARAM = defineBoolean('NHIKO_REQUIRE_BETA_INVITE', {
  default: false,
});
const NHIKO_ALLOWED_ORIGINS_PARAM = defineString('NHIKO_ALLOWED_ORIGINS', { default: '' });
const NHIKO_APP_CHECK_ALLOWED_APP_IDS_PARAM = defineString('NHIKO_APP_CHECK_ALLOWED_APP_IDS', {
  default: '',
});

const NHIKO_BETA_INVITE_CODES_SECRET = defineSecret('NHIKO_BETA_INVITE_CODES');
const NHIKO_BETA_ALLOWED_EMAILS_SECRET = defineSecret('NHIKO_BETA_ALLOWED_EMAILS');

const RATE_LIMIT_STORE = new Map<string, RateLimitBucket>();

interface RequestGuardResult {
  handled: boolean;
  allowedOrigin?: string;
}

interface VerifiedIdentityResult {
  ok: boolean;
  status: number;
  error?: string;
  decoded?: DecodedIdToken;
  user?: UserRecord;
}

interface EndpointOutcome {
  status: number;
  payload: VerifyAuthResponse | IssueAppCheckResponse | ErrorResponse;
}

interface PrecheckRejection {
  status: number;
  error: string;
  origin?: string;
}

type EndpointExecutor = (request: Request, env: NhikoEnv) => Promise<EndpointOutcome>;

function ensureAdminApp(): App {
  const existingApps = getApps();
  const app = existingApps.length > 0 ? existingApps[0] : initializeApp();
  return app;
}

function resolveEnvName(): NhikoEnv | null {
  const rawEnv = NHIKO_ENV_PARAM.value().trim().toLowerCase();
  const parsed = NhikoEnvSchema.safeParse(rawEnv);
  const env = parsed.success ? parsed.data : null;
  return env;
}

function buildErrorOutcome(status: number, error: string): EndpointOutcome {
  const outcome: EndpointOutcome = { status, payload: { ok: false, error } };
  return outcome;
}

function isWithinRateLimit(key: string, limit: number): boolean {
  const nowMs = Date.now();
  const allowed = consumeRateLimit(
    RATE_LIMIT_STORE,
    key,
    limit,
    RATE_LIMIT_WINDOW_MS,
    nowMs,
    RATE_LIMIT_MAX_KEYS
  );
  return allowed;
}

function applyResponseHeaders(res: Response, allowedOrigin?: string): void {
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    res.setHeader(key, value);
  }
  if (allowedOrigin) {
    res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
    res.setHeader('Vary', 'Origin');
  }
}

function sendJson(
  res: Response,
  status: number,
  payload: VerifyAuthResponse | IssueAppCheckResponse | ErrorResponse,
  allowedOrigin?: string
): void {
  applyResponseHeaders(res, allowedOrigin);
  res.status(status).json(payload);
}

function resolvePrecheckRejection(
  req: Request,
  originAllowed: boolean,
  reflectedOrigin?: string
): PrecheckRejection | null {
  let rejection: PrecheckRejection | null = null;
  if (!originAllowed) {
    rejection = { status: 403, error: 'origin_not_allowed' };
  }
  if (!rejection && req.method !== 'POST') {
    rejection = { status: 405, error: 'method_not_allowed', origin: reflectedOrigin };
  }
  const isJson = Boolean(req.is('application/json'));
  if (!rejection && !isJson) {
    rejection = { status: 415, error: 'unsupported_media_type', origin: reflectedOrigin };
  }
  const bodyTooLarge = Buffer.isBuffer(req.rawBody) && req.rawBody.length > MAX_BODY_BYTES;
  if (!rejection && bodyTooLarge) {
    rejection = { status: 413, error: 'payload_too_large', origin: reflectedOrigin };
  }
  return rejection;
}

function applyPrecheckRejection(
  req: Request,
  res: Response,
  originAllowed: boolean,
  reflectedOrigin?: string
): boolean {
  const rejection = resolvePrecheckRejection(req, originAllowed, reflectedOrigin);
  let rejected = false;
  if (rejection) {
    const payload: ErrorResponse = { ok: false, error: rejection.error };
    sendJson(res, rejection.status, payload, rejection.origin);
    rejected = true;
  }
  return rejected;
}

function sendPreflightResponse(res: Response, reflectedOrigin?: string): boolean {
  applyResponseHeaders(res, reflectedOrigin);
  res.setHeader('Access-Control-Allow-Methods', CORS_ALLOWED_METHODS);
  res.setHeader('Access-Control-Allow-Headers', CORS_ALLOWED_HEADERS);
  res.setHeader('Access-Control-Max-Age', CORS_MAX_AGE_SECONDS);
  res.status(204).send('');
  return true;
}

function handleCorsAndPrechecks(req: Request, res: Response): RequestGuardResult {
  const rawOriginHeader = req.get('origin');
  const origin = rawOriginHeader ? rawOriginHeader.trim() : undefined;
  const rawAllowedOrigins = NHIKO_ALLOWED_ORIGINS_PARAM.value();
  const allowedOrigins = parseCommaSeparatedList(rawAllowedOrigins);
  const originAllowed = isOriginAllowed(origin, allowedOrigins);
  const reflectedOrigin = origin && originAllowed ? origin : undefined;

  const isPreflight = originAllowed && req.method === 'OPTIONS';
  const handled = isPreflight
    ? sendPreflightResponse(res, reflectedOrigin)
    : applyPrecheckRejection(req, res, originAllowed, reflectedOrigin);

  const guard: RequestGuardResult = {
    handled,
    allowedOrigin: handled ? undefined : reflectedOrigin,
  };
  return guard;
}

function readJsonObjectBody(req: Request): Record<string, unknown> {
  const body = req.body;
  const isObject = typeof body === 'object' && body !== null && !Array.isArray(body);
  const safeBody = isObject ? (body as Record<string, unknown>) : {};
  return safeBody;
}

function parseUserClaims(customClaims: Record<string, unknown> | undefined): NhikoCustomClaims | undefined {
  const parsed = NhikoCustomClaimsSchema.safeParse(customClaims ?? {});
  const claims = parsed.success ? parsed.data : undefined;
  return claims;
}

async function fetchVerifiedIdentity(token: string): Promise<VerifiedIdentityResult> {
  let result: VerifiedIdentityResult;
  try {
    const adminApp = ensureAdminApp();
    const auth = getAuth(adminApp);
    const decoded = await auth.verifyIdToken(token, true);
    const user = await auth.getUser(decoded.uid);
    result = { ok: true, status: 200, decoded, user };
  } catch (error) {
    const code = (error as { code?: string }).code ?? '';
    const isRevoked = code === 'auth/id-token-revoked' || code === 'auth/user-disabled';
    result = {
      ok: false,
      status: 401,
      error: isRevoked ? 'token_revoked' : 'invalid_id_token',
    };
  }
  return result;
}

async function verifyBearerIdentity(req: Request): Promise<VerifiedIdentityResult> {
  const token = extractBearerToken(req.get('authorization'));
  let result: VerifiedIdentityResult = {
    ok: false,
    status: 401,
    error: 'missing_auth_token',
  };
  if (token.length > 0) {
    result = await fetchVerifiedIdentity(token);
  }
  return result;
}

function readSecretSafely(secretParam: ReturnType<typeof defineSecret>): string {
  let value = '';
  try {
    value = secretParam.value();
  } catch {
    value = '';
  }
  return value;
}

function evaluateIdentityAccess(
  env: NhikoEnv,
  decoded: DecodedIdToken,
  user: UserRecord,
  inviteCode: string,
  includeInviteCodes: boolean
): AccessDecision {
  const requireBetaInvite = NHIKO_REQUIRE_BETA_INVITE_PARAM.value();
  const inviteCodesRaw = includeInviteCodes ? readSecretSafely(NHIKO_BETA_INVITE_CODES_SECRET) : '';
  const allowedEmailsRaw = readSecretSafely(NHIKO_BETA_ALLOWED_EMAILS_SECRET);
  const allowedInviteCodes = parseCommaSeparatedList(inviteCodesRaw);
  const allowedEmails = parseCommaSeparatedList(allowedEmailsRaw, true);
  const parsedClaims = parseUserClaims(user.customClaims);
  const decision = evaluateAccessDecision({
    env,
    requireBetaInvite,
    disabled: user.disabled,
    email: user.email ?? decoded.email,
    emailVerified: user.emailVerified || decoded.email_verified === true,
    signInProvider: decoded.firebase?.sign_in_provider,
    claims: parsedClaims,
    inviteCode,
    allowedInviteCodes,
    allowedEmails,
  });
  return decision;
}

async function syncUserAccessClaimsIfNeeded(
  user: UserRecord,
  env: NhikoEnv,
  shouldUpdate: boolean
): Promise<void> {
  if (shouldUpdate) {
    const adminApp = ensureAdminApp();
    const auth = getAuth(adminApp);
    const nowMs = Date.now();
    const mergedClaims = buildMergedCustomClaims(user.customClaims, env, nowMs);
    await auth.setCustomUserClaims(user.uid, mergedClaims);
  }
}

async function buildAuthorizedVerifyOutcome(
  env: NhikoEnv,
  decoded: DecodedIdToken,
  user: UserRecord,
  decision: AccessDecision
): Promise<EndpointOutcome> {
  await syncUserAccessClaimsIfNeeded(user, env, decision.shouldUpdateClaims);
  const resolvedEmail = (user.email ?? decoded.email ?? '').toLowerCase();
  const resolvedName = user.displayName ?? String(decoded.name ?? '');
  const outcome: EndpointOutcome = {
    status: 200,
    payload: {
      ok: true,
      authorized: true,
      env,
      uid: user.uid,
      email: resolvedEmail,
      name: resolvedName,
      provider: decision.provider ?? 'google.com',
      claimsUpdated: decision.shouldUpdateClaims,
    },
  };
  return outcome;
}

async function completeVerifyAuthForIdentity(
  env: NhikoEnv,
  decoded: DecodedIdToken,
  user: UserRecord,
  requestData: VerifyAuthRequest
): Promise<EndpointOutcome> {
  const withinLimit = isWithinRateLimit(`verifyAuth:uid:${user.uid}`, VERIFY_UID_RATE_LIMIT);
  const decision = withinLimit
    ? evaluateIdentityAccess(env, decoded, user, requestData.inviteCode ?? '', true)
    : null;
  let outcome: EndpointOutcome;

  if (!decision) {
    outcome = buildErrorOutcome(429, 'rate_limited');
  } else if (!decision.authorized || !decision.provider) {
    outcome = buildErrorOutcome(decision.status, decision.error ?? 'access_denied');
  } else {
    outcome = await buildAuthorizedVerifyOutcome(env, decoded, user, decision);
  }
  return outcome;
}

async function verifyTokenAndRunAuth(
  req: Request,
  env: NhikoEnv,
  requestData: VerifyAuthRequest
): Promise<EndpointOutcome> {
  const identity = await verifyBearerIdentity(req);
  let outcome: EndpointOutcome;
  if (!identity.ok || !identity.decoded || !identity.user) {
    outcome = buildErrorOutcome(identity.status, identity.error ?? 'invalid_id_token');
  } else {
    outcome = await completeVerifyAuthForIdentity(env, identity.decoded, identity.user, requestData);
  }
  return outcome;
}

async function resolveVerifyAuthOutcome(req: Request, env: NhikoEnv): Promise<EndpointOutcome> {
  const rawBody = readJsonObjectBody(req);
  const parsedBody = VerifyAuthRequestSchema.safeParse(rawBody);
  const outcome = parsedBody.success
    ? await verifyTokenAndRunAuth(req, env, parsedBody.data)
    : buildErrorOutcome(400, 'invalid_request_body');
  return outcome;
}

async function mintAppCheckForAllowedApp(requestData: IssueAppCheckRequest): Promise<EndpointOutcome> {
  const rawAppIds = NHIKO_APP_CHECK_ALLOWED_APP_IDS_PARAM.value();
  const allowedAppIds = parseCommaSeparatedList(rawAppIds);
  const targetAppId = resolveRequestedAppId(requestData.appId, allowedAppIds);
  let outcome: EndpointOutcome;

  if (!targetAppId) {
    outcome = buildErrorOutcome(403, 'app_id_not_allowed');
  } else {
    const adminApp = ensureAdminApp();
    const appCheck = getAppCheck(adminApp);
    const minted = await appCheck.createToken(targetAppId, {
      ttlMillis: APP_CHECK_TTL_MILLIS,
    });
    const expireTimeMillis = Date.now() + minted.ttlMillis;
    outcome = {
      status: 200,
      payload: {
        ok: true,
        token: minted.token,
        expireTimeMillis,
        ttlMillis: minted.ttlMillis,
      },
    };
  }
  return outcome;
}

function mapAppCheckDeniedError(error: string | undefined): string {
  const mapped = error === 'invite_required' ? 'beta_access_required' : (error ?? 'access_denied');
  return mapped;
}

async function mintAppCheckOutcomeForIdentity(
  env: NhikoEnv,
  decoded: DecodedIdToken,
  user: UserRecord,
  requestData: IssueAppCheckRequest
): Promise<EndpointOutcome> {
  const withinLimit = isWithinRateLimit(`appCheck:uid:${user.uid}`, APP_CHECK_UID_RATE_LIMIT);
  const decision = withinLimit ? evaluateIdentityAccess(env, decoded, user, '', false) : null;
  let outcome: EndpointOutcome;

  if (!decision) {
    outcome = buildErrorOutcome(429, 'rate_limited');
  } else if (!decision.authorized) {
    const mappedError = mapAppCheckDeniedError(decision.error);
    outcome = buildErrorOutcome(decision.status, mappedError);
  } else {
    outcome = await mintAppCheckForAllowedApp(requestData);
  }
  return outcome;
}

async function verifyTokenAndMintAppCheck(
  req: Request,
  env: NhikoEnv,
  requestData: IssueAppCheckRequest
): Promise<EndpointOutcome> {
  const identity = await verifyBearerIdentity(req);
  let outcome: EndpointOutcome;
  if (!identity.ok || !identity.decoded || !identity.user) {
    outcome = buildErrorOutcome(identity.status, identity.error ?? 'invalid_id_token');
  } else {
    outcome = await mintAppCheckOutcomeForIdentity(env, identity.decoded, identity.user, requestData);
  }
  return outcome;
}

async function resolveIssueAppCheckOutcome(req: Request, env: NhikoEnv): Promise<EndpointOutcome> {
  const rawBody = readJsonObjectBody(req);
  const parsedBody = IssueAppCheckRequestSchema.safeParse(rawBody);
  const outcome = parsedBody.success
    ? await verifyTokenAndMintAppCheck(req, env, parsedBody.data)
    : buildErrorOutcome(400, 'invalid_request_body');
  return outcome;
}

async function executeGuardedEndpoint(
  req: Request,
  label: string,
  executor: EndpointExecutor
): Promise<EndpointOutcome> {
  const env = resolveEnvName();
  const clientIp = req.ip ?? 'unknown';
  const ipAllowed = isWithinRateLimit(`${label}:ip:${clientIp}`, IP_RATE_LIMIT);
  let outcome: EndpointOutcome;
  if (!env) {
    outcome = buildErrorOutcome(500, 'server_misconfigured');
  } else if (!ipAllowed) {
    outcome = buildErrorOutcome(429, 'rate_limited');
  } else {
    outcome = await executor(req, env);
  }
  return outcome;
}

async function runPostEndpoint(
  req: Request,
  res: Response,
  label: string,
  executor: EndpointExecutor
): Promise<void> {
  const guard = handleCorsAndPrechecks(req, res);
  if (!guard.handled) {
    let outcome: EndpointOutcome;
    try {
      outcome = await executeGuardedEndpoint(req, label, executor);
    } catch (error) {
      const code = (error as { code?: string }).code ?? 'unknown';
      console.error(`[${label}] Unexpected error (code=${code})`);
      outcome = buildErrorOutcome(500, 'internal_error');
    }
    sendJson(res, outcome.status, outcome.payload, guard.allowedOrigin);
  }
}

export const verifyAuth = onRequest(
  {
    region: FUNCTION_REGION,
    maxInstances: FUNCTION_MAX_INSTANCES,
    memory: '256MiB',
    timeoutSeconds: 15,
    secrets: [NHIKO_BETA_INVITE_CODES_SECRET, NHIKO_BETA_ALLOWED_EMAILS_SECRET],
  },
  async (req, res) => {
    await runPostEndpoint(req, res, 'verifyAuth', resolveVerifyAuthOutcome);
  }
);

export const issueAppCheckToken = onRequest(
  {
    region: FUNCTION_REGION,
    maxInstances: FUNCTION_MAX_INSTANCES,
    memory: '256MiB',
    timeoutSeconds: 15,
    secrets: [NHIKO_BETA_ALLOWED_EMAILS_SECRET],
  },
  async (req, res) => {
    await runPostEndpoint(req, res, 'issueAppCheckToken', resolveIssueAppCheckOutcome);
  }
);
