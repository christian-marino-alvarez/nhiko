interface AssetsFetcher {
  fetch(request: Request): Promise<Response>;
}

interface KvNamespaceLike {
  get(key: string): Promise<string | null>;
  put(key: string, value: string): Promise<void>;
}

interface BetaGateEnv {
  ASSETS: AssetsFetcher;
  NHIKO_FIREBASE_PROJECT_ID?: string;
  NHIKO_BETA_INVITE_CODES?: string;
  NHIKO_BETA_SESSION_SECRET?: string;
  NHIKO_BETA_ALLOWED_EMAILS?: string;
  NHIKO_BETA_WAITLIST?: KvNamespaceLike;
}

interface SessionPayload {
  email: string;
  name: string;
  exp: number;
}

interface JwkKey extends JsonWebKey {
  kid?: string;
}

interface FirebaseJwtHeader {
  alg?: string;
  kid?: string;
}

interface FirebaseJwtClaims {
  aud?: string;
  iss?: string;
  sub?: string;
  iat?: number;
  auth_time?: number;
  exp?: number;
  email?: string;
  email_verified?: boolean;
  name?: string;
}

interface BoundedJsonResult {
  ok: boolean;
  status: number;
  error?: string;
  data: Record<string, unknown>;
}

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

interface JwksCacheEntry {
  keys: JwkKey[];
  expiresAt: number;
}

const SESSION_COOKIE_NAME = '__Host-nhiko_beta_session';
const LEGACY_SESSION_COOKIE_NAME = 'nhiko_beta_session';
const SESSION_MAX_AGE_SECONDS = 604_800;
const CLOCK_SKEW_SECONDS = 300;
const MAX_VERIFY_BODY_BYTES = 16_384;
const MAX_WAITLIST_BODY_BYTES = 2_048;
const RATE_LIMIT_MAX_KEYS = 2_000;
const VERIFY_RATE_LIMIT = 15;
const VERIFY_RATE_WINDOW_MS = 300_000;
const WAITLIST_RATE_LIMIT = 8;
const WAITLIST_RATE_WINDOW_MS = 600_000;
const DEFAULT_JWKS_TTL_SECONDS = 3_600;
const FIREBASE_JWK_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const ENCODER = new TextEncoder();
const DECODER = new TextDecoder();

const RATE_LIMIT_STORE = new Map<string, RateLimitBucket>();
let cachedJwks: JwksCacheEntry | null = null;

function buildClearSessionCookies(): string[] {
  return [
    `${SESSION_COOKIE_NAME}=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0`,
    `${LEGACY_SESSION_COOKIE_NAME}=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0`,
  ];
}

function jsonResponse(
  body: Record<string, unknown>,
  status: number,
  extraHeaders?: Record<string, string>,
  setCookies?: string[],
): Response {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  });
  if (extraHeaders) {
    for (const [k, v] of Object.entries(extraHeaders)) {
      headers.set(k, v);
    }
  }
  if (setCookies) {
    for (const cookieValue of setCookies) {
      headers.append('Set-Cookie', cookieValue);
    }
  }
  const serialized = JSON.stringify(body);
  return new Response(serialized, { status, headers });
}

function isSameOriginPost(request: Request, url: URL): boolean {
  const origin = (request.headers.get('Origin') ?? '').trim();
  const fetchSite = (request.headers.get('Sec-Fetch-Site') ?? '').trim().toLowerCase();
  const originMatches = origin.length > 0 && origin === url.origin;
  const fetchSiteOk = fetchSite.length === 0 || fetchSite === 'same-origin' || fetchSite === 'none';
  return originMatches && fetchSiteOk;
}

function resolveClientIp(request: Request): string {
  const cfIp = (request.headers.get('CF-Connecting-IP') ?? '').trim();
  const forwarded = (request.headers.get('X-Forwarded-For') ?? '').split(',')[0]?.trim() ?? '';
  return cfIp || forwarded || 'unknown';
}

function evictExpiredRateLimits(now: number): void {
  for (const [key, entry] of RATE_LIMIT_STORE.entries()) {
    if (entry.resetAt <= now) {
      RATE_LIMIT_STORE.delete(key);
    }
  }
}

function evictOldestRateLimitKey(): void {
  const oldestKey = RATE_LIMIT_STORE.keys().next().value;
  if (typeof oldestKey === 'string') {
    RATE_LIMIT_STORE.delete(oldestKey);
  }
}

function pruneExpiredRateLimits(now: number): void {
  if (RATE_LIMIT_STORE.size >= RATE_LIMIT_MAX_KEYS) {
    evictExpiredRateLimits(now);
  }
  if (RATE_LIMIT_STORE.size >= RATE_LIMIT_MAX_KEYS) {
    evictOldestRateLimitKey();
  }
}

function isRateLimited(
  bucketName: string,
  ip: string,
  limit: number,
  windowMs: number,
): boolean {
  const now = Date.now();
  const key = `${bucketName}:${ip}`;
  const current = RATE_LIMIT_STORE.get(key);
  let blocked = false;
  if (!current || current.resetAt <= now) {
    pruneExpiredRateLimits(now);
    RATE_LIMIT_STORE.set(key, { count: 1, resetAt: now + windowMs });
  } else {
    current.count += 1;
    blocked = current.count > limit;
  }
  return blocked;
}

function parseJsonObjectSafe(rawText: string): Record<string, unknown> | null {
  let parsed: Record<string, unknown> | null = null;
  try {
    const value: unknown = JSON.parse(rawText);
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      parsed = value as Record<string, unknown>;
    }
  } catch {
    parsed = null;
  }
  return parsed;
}

function parseBoundedText(rawText: string, maxBytes: number): BoundedJsonResult {
  const byteLength = ENCODER.encode(rawText).byteLength;
  const withinLimit = byteLength > 0 && byteLength <= maxBytes;
  const parsed = withinLimit ? parseJsonObjectSafe(rawText) : null;
  let result: BoundedJsonResult;
  if (byteLength > maxBytes) {
    result = { ok: false, status: 413, error: 'payload_too_large', data: {} };
  } else if (parsed) {
    result = { ok: true, status: 200, data: parsed };
  } else {
    result = { ok: false, status: 400, error: 'invalid_json', data: {} };
  }
  return result;
}

async function readBoundedJsonBody(
  request: Request,
  maxBytes: number,
): Promise<BoundedJsonResult> {
  const contentType = (request.headers.get('Content-Type') ?? '').trim().toLowerCase();
  const isJsonContentType = contentType.startsWith('application/json');
  let result: BoundedJsonResult = { ok: false, status: 415, error: 'unsupported_media_type', data: {} };

  if (isJsonContentType) {
    const rawText = await request.text().catch(() => '');
    result = parseBoundedText(rawText, maxBytes);
  }

  return result;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(input: string): Uint8Array<ArrayBuffer> {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  const padded = `${normalized}${'='.repeat(padLen)}`;
  const binary = atob(padded);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function encodeUtf8(text: string): Uint8Array<ArrayBuffer> {
  const encoded = ENCODER.encode(text);
  const buffer = new ArrayBuffer(encoded.byteLength);
  const copy = new Uint8Array(buffer);
  copy.set(encoded);
  return copy;
}

async function sha256Bytes(text: string): Promise<Uint8Array> {
  const raw = encodeUtf8(text);
  const digest = await crypto.subtle.digest('SHA-256', raw);
  return new Uint8Array(digest);
}

async function constantTimeEqualText(a: string, b: string): Promise<boolean> {
  const hashA = await sha256Bytes(a);
  const hashB = await sha256Bytes(b);
  let diff = 0;
  for (let i = 0; i < hashA.length; i += 1) {
    diff |= hashA[i] ^ hashB[i];
  }
  return diff === 0;
}

function parseCsvItems(raw?: string): string[] {
  const value = typeof raw === 'string' ? raw : '';
  return value
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

async function isInviteCodeValid(provided: string, configuredCsv?: string): Promise<boolean> {
  const allowedCodes = parseCsvItems(configuredCsv);
  let matched = false;
  for (const candidate of allowedCodes) {
    const equal = await constantTimeEqualText(provided, candidate);
    if (equal) {
      matched = true;
    }
  }
  return matched;
}

function isEmailAllowed(email: string, allowlistCsv?: string): boolean {
  const allowed = parseCsvItems(allowlistCsv).map((item) => item.toLowerCase());
  const normalized = email.toLowerCase();
  return allowed.length === 0 || allowed.includes(normalized);
}

async function importHmacKey(secret: string, usage: 'sign' | 'verify'): Promise<CryptoKey> {
  const keyBytes = encodeUtf8(secret);
  return crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    [usage],
  );
}

async function signSessionCookieValue(
  payload: SessionPayload,
  secret: string,
): Promise<string> {
  const payloadBytes = encodeUtf8(JSON.stringify(payload));
  const encodedPayload = toBase64Url(payloadBytes);
  const key = await importHmacKey(secret, 'sign');
  const signingBytes = encodeUtf8(encodedPayload);
  const sigBuf = await crypto.subtle.sign('HMAC', key, signingBytes);
  const sigB64 = toBase64Url(new Uint8Array(sigBuf));
  return `${encodedPayload}.${sigB64}`;
}

async function verifySessionCookieValue(
  cookieVal: string,
  secret: string,
): Promise<SessionPayload | null> {
  let result: SessionPayload | null = null;
  const parts = cookieVal.split('.');
  if (parts.length === 2) {
    const encodedPayload = parts[0];
    const encodedSig = parts[1];
    try {
      const key = await importHmacKey(secret, 'verify');
      const sigBytes = fromBase64Url(encodedSig);
      const signingBytes = encodeUtf8(encodedPayload);
      const valid = await crypto.subtle.verify('HMAC', key, sigBytes, signingBytes);
      const decodedBytes = valid ? fromBase64Url(encodedPayload) : null;
      const decodedText = decodedBytes ? DECODER.decode(decodedBytes) : '';
      const parsed = decodedText ? (JSON.parse(decodedText) as SessionPayload) : null;
      const nowSeconds = Math.floor(Date.now() / 1000);
      const isFresh = Boolean(parsed && parsed.email && parsed.exp > nowSeconds);
      result = isFresh ? parsed : null;
    } catch {
      result = null;
    }
  }
  return result;
}

function readCookie(request: Request, name: string): string | null {
  let found: string | null = null;
  const cookieHeader = request.headers.get('Cookie') ?? '';
  const prefix = `${name}=`;
  for (const part of cookieHeader.split(';')) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      const rawValue = trimmed.slice(prefix.length);
      try {
        found = decodeURIComponent(rawValue);
      } catch {
        found = null;
      }
    }
  }
  return found;
}

function parseMaxAgeSeconds(cacheControlHeader: string | null): number {
  const match = (cacheControlHeader ?? '').match(/max-age=(\d+)/i);
  const parsed = match ? Number.parseInt(match[1], 10) : DEFAULT_JWKS_TTL_SECONDS;
  const safeVal = Number.isFinite(parsed) ? parsed : DEFAULT_JWKS_TTL_SECONDS;
  const minBound = Math.max(60, safeVal);
  return Math.min(86_400, minBound);
}

async function refreshFirebaseJwksFromRemote(now: number): Promise<JwkKey[]> {
  let keys: JwkKey[] = [];
  const cfOptions = { cf: { cacheEverything: true, cacheTtl: DEFAULT_JWKS_TTL_SECONDS } };
  const jwkRes = await fetch(FIREBASE_JWK_URL, cfOptions as RequestInit);
  if (jwkRes.ok) {
    const body = (await jwkRes.json()) as { keys?: JwkKey[] };
    keys = Array.isArray(body.keys) ? body.keys : [];
    const ttlSeconds = parseMaxAgeSeconds(jwkRes.headers.get('Cache-Control'));
    cachedJwks = { keys, expiresAt: now + ttlSeconds * 1000 };
  }
  return keys;
}

async function fetchFirebaseJwks(forceRefresh: boolean): Promise<JwkKey[]> {
  const now = Date.now();
  const useCache = Boolean(!forceRefresh && cachedJwks && cachedJwks.expiresAt > now);
  return useCache && cachedJwks
    ? cachedJwks.keys
    : refreshFirebaseJwksFromRemote(now);
}

function isValidFirebaseJwtMetadata(
  header: FirebaseJwtHeader,
  claims: FirebaseJwtClaims,
  projectId: string,
  nowSeconds: number,
): boolean {
  const maxAllowedIssuedAt = nowSeconds + CLOCK_SKEW_SECONDS;
  const validAuthTime =
    claims.auth_time === undefined ||
    (typeof claims.auth_time === 'number' && claims.auth_time <= maxAllowedIssuedAt);
  return (
    header.alg === 'RS256' &&
    typeof header.kid === 'string' &&
    header.kid.length > 0 &&
    claims.aud === projectId &&
    claims.iss === `https://securetoken.google.com/${projectId}` &&
    typeof claims.sub === 'string' &&
    claims.sub.length > 0 &&
    claims.sub.length <= 128 &&
    typeof claims.exp === 'number' &&
    claims.exp > nowSeconds &&
    typeof claims.iat === 'number' &&
    claims.iat <= maxAllowedIssuedAt &&
    validAuthTime &&
    typeof claims.email === 'string' &&
    claims.email.length > 0 &&
    claims.email_verified === true
  );
}

async function findMatchingFirebaseJwk(kid: string): Promise<JwkKey | undefined> {
  const keys = await fetchFirebaseJwks(false);
  let matchedKey = keys.find((k) => k.kid === kid);
  if (!matchedKey) {
    const refreshed = await fetchFirebaseJwks(true);
    matchedKey = refreshed.find((k) => k.kid === kid);
  }
  return matchedKey;
}

async function verifyJwtSignature(
  segments: string[],
  kid: string,
  claims: FirebaseJwtClaims,
): Promise<FirebaseJwtClaims | null> {
  let result: FirebaseJwtClaims | null = null;
  const matchedKey = await findMatchingFirebaseJwk(kid);
  const keyValid = Boolean(
    matchedKey && matchedKey.kty === 'RSA' && (!matchedKey.alg || matchedKey.alg === 'RS256'),
  );
  if (matchedKey && keyValid) {
    const cryptoKey = await crypto.subtle.importKey(
      'jwk',
      matchedKey,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify'],
    );
    const signature = fromBase64Url(segments[2]);
    const signingInput = encodeUtf8(`${segments[0]}.${segments[1]}`);
    const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', cryptoKey, signature, signingInput);
    result = ok ? claims : null;
  }
  return result;
}

async function verifyJwtSegments(
  segments: string[],
  projectId: string,
): Promise<FirebaseJwtClaims | null> {
  let verifiedClaims: FirebaseJwtClaims | null = null;
  try {
    const headerBytes = fromBase64Url(segments[0]);
    const claimsBytes = fromBase64Url(segments[1]);
    const header = JSON.parse(DECODER.decode(headerBytes)) as FirebaseJwtHeader;
    const claims = JSON.parse(DECODER.decode(claimsBytes)) as FirebaseJwtClaims;
    const nowSeconds = Math.floor(Date.now() / 1000);
    const validMeta = isValidFirebaseJwtMetadata(header, claims, projectId, nowSeconds);
    verifiedClaims = validMeta && header.kid
      ? await verifyJwtSignature(segments, header.kid, claims)
      : null;
  } catch {
    verifiedClaims = null;
  }
  return verifiedClaims;
}

async function verifyFirebaseIdToken(
  idToken: string,
  projectId: string,
): Promise<FirebaseJwtClaims | null> {
  const segments = idToken.split('.');
  return segments.length === 3 ? verifyJwtSegments(segments, projectId) : null;
}

async function handleSessionGet(request: Request, env: BetaGateEnv): Promise<Response> {
  const secret = (env.NHIKO_BETA_SESSION_SECRET ?? '').trim();
  const rawCookie = readCookie(request, SESSION_COOKIE_NAME);
  const session =
    secret.length > 0 && rawCookie ? await verifySessionCookieValue(rawCookie, secret) : null;
  const stillAllowed = session
    ? isEmailAllowed(session.email, env.NHIKO_BETA_ALLOWED_EMAILS)
    : false;
  let body: Record<string, unknown> = { authorized: false };
  let setCookies: string[] | undefined;

  if (session && stillAllowed) {
    body = { authorized: true, email: session.email, name: session.name };
  } else if (session && !stillAllowed) {
    setCookies = buildClearSessionCookies();
  }

  return jsonResponse(body, 200, undefined, setCookies);
}

async function buildVerifiedCookieResponse(
  claims: FirebaseJwtClaims,
  secret: string,
): Promise<Response> {
  const email = claims.email ?? '';
  const name = claims.name ?? email;
  const payload: SessionPayload = {
    email,
    name,
    exp: Math.floor(Date.now() / 1000) + SESSION_MAX_AGE_SECONDS,
  };
  const token = await signSessionCookieValue(payload, secret);
  const encodedToken = encodeURIComponent(token);
  const cookie = `${SESSION_COOKIE_NAME}=${encodedToken}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${SESSION_MAX_AGE_SECONDS}`;
  return jsonResponse({ authorized: true, email, name }, 200, undefined, [cookie]);
}

async function verifyCredentialsAndIssueCookie(
  body: Record<string, unknown>,
  env: BetaGateEnv,
  projectId: string,
  secret: string,
  inviteCodes: string,
): Promise<Response> {
  const idToken = typeof body.idToken === 'string' ? body.idToken.trim() : '';
  const inviteCode = typeof body.inviteCode === 'string' ? body.inviteCode.trim() : '';
  const claims = idToken.length > 0 ? await verifyFirebaseIdToken(idToken, projectId) : null;
  let response: Response;

  if (!claims || !claims.email) {
    response = jsonResponse({ authorized: false, error: 'invalid_token' }, 401);
  } else {
    const inviteValid =
      inviteCode.length > 0 ? await isInviteCodeValid(inviteCode, inviteCodes) : false;
    const emailOk = isEmailAllowed(claims.email, env.NHIKO_BETA_ALLOWED_EMAILS);
    response = !inviteValid
      ? jsonResponse({ authorized: false, error: 'invalid_invite' }, 403)
      : emailOk
        ? await buildVerifiedCookieResponse(claims, secret)
        : jsonResponse({ authorized: false, error: 'email_not_allowed' }, 403);
  }

  return response;
}

function resolvePostGuardError(
  request: Request,
  url: URL,
  bucketName: string,
  limit: number,
  windowMs: number,
): { error: string; status: number } | null {
  const originOk = isSameOriginPost(request, url);
  const clientIp = resolveClientIp(request);
  const limited = originOk ? isRateLimited(bucketName, clientIp, limit, windowMs) : false;
  let guardError: { error: string; status: number } | null = null;
  if (!originOk) {
    guardError = { error: 'forbidden_origin', status: 403 };
  } else if (limited) {
    guardError = { error: 'rate_limited', status: 429 };
  }
  return guardError;
}

async function handleVerifyPost(
  request: Request,
  env: BetaGateEnv,
  url: URL,
): Promise<Response> {
  const projectId = (env.NHIKO_FIREBASE_PROJECT_ID ?? '').trim();
  const secret = (env.NHIKO_BETA_SESSION_SECRET ?? '').trim();
  const inviteCodes = (env.NHIKO_BETA_INVITE_CODES ?? '').trim();
  const isConfigured = projectId.length > 0 && secret.length > 0 && inviteCodes.length > 0;
  const guardError = resolvePostGuardError(
    request,
    url,
    'verify',
    VERIFY_RATE_LIMIT,
    VERIFY_RATE_WINDOW_MS,
  );
  const precheckError =
    guardError ?? (!isConfigured ? { error: 'server_not_configured', status: 500 } : null);
  let response: Response;

  if (precheckError) {
    response = jsonResponse({ authorized: false, error: precheckError.error }, precheckError.status);
  } else {
    const parsedBody = await readBoundedJsonBody(request, MAX_VERIFY_BODY_BYTES);
    response = parsedBody.ok
      ? await verifyCredentialsAndIssueCookie(parsedBody.data, env, projectId, secret, inviteCodes)
      : jsonResponse({ authorized: false, error: parsedBody.error ?? 'invalid_json' }, parsedBody.status);
  }

  return response;
}

function handleLogoutPost(request: Request, url: URL): Response {
  const originOk = isSameOriginPost(request, url);
  const clearCookies = originOk ? buildClearSessionCookies() : undefined;
  const body = originOk ? { authorized: false } : { authorized: false, error: 'forbidden_origin' };
  const status = originOk ? 200 : 403;
  return jsonResponse(body, status, undefined, clearCookies);
}

function isValidWaitlistEmail(email: string): boolean {
  return email.length > 0 && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

async function storeWaitlistEmail(
  kv: KvNamespaceLike,
  email: string,
  language: string,
  source: string,
  domain: string,
): Promise<Response> {
  const key = `waitlist:${email}`;
  const existing = await kv.get(key);
  if (!existing) {
    const entry = JSON.stringify({
      email,
      language,
      source,
      domain,
      createdAt: new Date().toISOString(),
    });
    await kv.put(key, entry);
  }
  return jsonResponse({ ok: true, alreadyRegistered: false }, 200);
}

async function processWaitlistPayload(
  body: Record<string, unknown>,
  env: BetaGateEnv,
  hostname: string,
): Promise<Response> {
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const language = body.language === 'en' ? 'en' : 'es';
  const source = body.source === 'beta_gate' ? 'beta_gate' : 'launch';
  const kv = env.NHIKO_BETA_WAITLIST;
  const validEmail = isValidWaitlistEmail(email);
  let response: Response;

  if (validEmail && kv) {
    response = await storeWaitlistEmail(kv, email, language, source, hostname);
  } else {
    const errCode = validEmail ? 'waitlist_unconfigured' : 'invalid_email';
    const errStatus = validEmail ? 500 : 400;
    response = jsonResponse({ ok: false, error: errCode }, errStatus);
  }

  return response;
}

async function handleWaitlistPost(
  request: Request,
  env: BetaGateEnv,
  url: URL,
): Promise<Response> {
  const guardError = resolvePostGuardError(
    request,
    url,
    'waitlist',
    WAITLIST_RATE_LIMIT,
    WAITLIST_RATE_WINDOW_MS,
  );
  let response: Response;

  if (guardError) {
    response = jsonResponse({ ok: false, error: guardError.error }, guardError.status);
  } else {
    const parsedBody = await readBoundedJsonBody(request, MAX_WAITLIST_BODY_BYTES);
    response = parsedBody.ok
      ? await processWaitlistPayload(parsedBody.data, env, url.hostname)
      : jsonResponse({ ok: false, error: parsedBody.error ?? 'invalid_json' }, parsedBody.status);
  }

  return response;
}

export default {
  async fetch(request: Request, env: BetaGateEnv): Promise<Response> {
    const url = new URL(request.url);
    const routeKey = `${request.method}:${url.pathname}`;
    let response: Response;

    switch (routeKey) {
      case 'GET:/api/beta/session':
        response = await handleSessionGet(request, env);
        break;
      case 'POST:/api/beta/verify':
        response = await handleVerifyPost(request, env, url);
        break;
      case 'POST:/api/beta/logout':
        response = handleLogoutPost(request, url);
        break;
      case 'POST:/api/beta/waitlist':
        response = await handleWaitlistPost(request, env, url);
        break;
      default:
        response = await env.ASSETS.fetch(request);
        break;
    }

    return response;
  },
};
