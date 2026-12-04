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
  exp?: number;
  email?: string;
  email_verified?: boolean;
  name?: string;
}

const SESSION_COOKIE_NAME = 'nhiko_beta_session';
const SESSION_MAX_AGE_SECONDS = 604_800;
const FIREBASE_JWK_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const ENCODER = new TextEncoder();
const DECODER = new TextDecoder();

function jsonResponse(
  body: Record<string, unknown>,
  status: number,
  extraHeaders?: Record<string, string>,
): Response {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  if (extraHeaders) {
    for (const [k, v] of Object.entries(extraHeaders)) {
      headers.set(k, v);
    }
  }
  return new Response(JSON.stringify(body), { status, headers });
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
    if (await constantTimeEqualText(provided, candidate)) {
      matched = true;
    }
  }
  return matched;
}

function isEmailAllowed(email: string, allowlistCsv?: string): boolean {
  const allowed = parseCsvItems(allowlistCsv).map((item) => item.toLowerCase());
  return allowed.length === 0 || allowed.includes(email.toLowerCase());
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
  const encodedPayload = toBase64Url(encodeUtf8(JSON.stringify(payload)));
  const key = await importHmacKey(secret, 'sign');
  const sigBuf = await crypto.subtle.sign('HMAC', key, encodeUtf8(encodedPayload));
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
      const valid = await crypto.subtle.verify('HMAC', key, sigBytes, encodeUtf8(encodedPayload));
      if (valid) {
        const parsed = JSON.parse(DECODER.decode(fromBase64Url(encodedPayload))) as SessionPayload;
        const nowSeconds = Math.floor(Date.now() / 1000);
        if (parsed.email && parsed.exp > nowSeconds) {
          result = parsed;
        }
      }
    } catch {
      result = null;
    }
  }
  return result;
}

function readCookie(request: Request, name: string): string | null {
  let found: string | null = null;
  const cookieHeader = request.headers.get('Cookie') ?? '';
  for (const part of cookieHeader.split(';')) {
    const trimmed = part.trim();
    if (trimmed.startsWith(`${name}=`)) {
      found = decodeURIComponent(trimmed.slice(name.length + 1));
    }
  }
  return found;
}

async function verifyFirebaseIdToken(
  idToken: string,
  projectId: string,
): Promise<FirebaseJwtClaims | null> {
  let verifiedClaims: FirebaseJwtClaims | null = null;
  const segments = idToken.split('.');
  if (segments.length === 3) {
    try {
      const header = JSON.parse(DECODER.decode(fromBase64Url(segments[0]))) as FirebaseJwtHeader;
      const claims = JSON.parse(DECODER.decode(fromBase64Url(segments[1]))) as FirebaseJwtClaims;
      const nowSeconds = Math.floor(Date.now() / 1000);
      const validMeta =
        header.alg === 'RS256' &&
        Boolean(header.kid) &&
        claims.aud === projectId &&
        claims.iss === `https://securetoken.google.com/${projectId}` &&
        typeof claims.sub === 'string' &&
        claims.sub.length > 0 &&
        typeof claims.exp === 'number' &&
        claims.exp > nowSeconds &&
        typeof claims.email === 'string' &&
        claims.email.length > 0 &&
        claims.email_verified !== false;

      if (validMeta && header.kid) {
        verifiedClaims = await verifyJwtSignature(segments, header.kid, claims);
      }
    } catch {
      verifiedClaims = null;
    }
  }
  return verifiedClaims;
}

async function verifyJwtSignature(
  segments: string[],
  kid: string,
  claims: FirebaseJwtClaims,
): Promise<FirebaseJwtClaims | null> {
  let result: FirebaseJwtClaims | null = null;
  const jwkRes = await fetch(FIREBASE_JWK_URL);
  if (jwkRes.ok) {
    const body = (await jwkRes.json()) as { keys?: JwkKey[] };
    const matchedKey = (body.keys ?? []).find((k) => k.kid === kid);
    if (matchedKey) {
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
      if (ok) {
        result = claims;
      }
    }
  }
  return result;
}

async function handleSessionGet(request: Request, env: BetaGateEnv): Promise<Response> {
  let response = jsonResponse({ authorized: false }, 200);
  const secret = (env.NHIKO_BETA_SESSION_SECRET ?? '').trim();
  const rawCookie = readCookie(request, SESSION_COOKIE_NAME);
  if (secret.length > 0 && rawCookie) {
    const session = await verifySessionCookieValue(rawCookie, secret);
    if (session) {
      response = jsonResponse({
        authorized: true,
        email: session.email,
        name: session.name,
      }, 200);
    }
  }
  return response;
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
  const cookie = `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${SESSION_MAX_AGE_SECONDS}`;
  return jsonResponse({ authorized: true, email, name }, 200, { 'Set-Cookie': cookie });
}

async function handleVerifyPost(request: Request, env: BetaGateEnv): Promise<Response> {
  let response: Response;
  const projectId = (env.NHIKO_FIREBASE_PROJECT_ID ?? '').trim();
  const secret = (env.NHIKO_BETA_SESSION_SECRET ?? '').trim();
  const inviteCodes = (env.NHIKO_BETA_INVITE_CODES ?? '').trim();
  const isConfigured =
    projectId.length > 0 && secret.length > 0 && inviteCodes.length > 0;

  if (!isConfigured) {
    response = jsonResponse({ authorized: false, error: 'server_not_configured' }, 500);
  } else {
    response = await processVerifyBody(request, env, projectId, secret, inviteCodes);
  }

  return response;
}

async function processVerifyBody(
  request: Request,
  env: BetaGateEnv,
  projectId: string,
  secret: string,
  inviteCodes: string,
): Promise<Response> {
  let response: Response;
  const body = (await request.json().catch(() => ({}))) as {
    idToken?: unknown;
    inviteCode?: unknown;
  };
  const inviteCode = typeof body.inviteCode === 'string' ? body.inviteCode.trim() : '';
  const idToken = typeof body.idToken === 'string' ? body.idToken.trim() : '';
  const inviteValid = inviteCode.length > 0 ? await isInviteCodeValid(inviteCode, inviteCodes) : false;

  if (!inviteValid) {
    response = jsonResponse({ authorized: false, error: 'invalid_invite' }, 403);
  } else {
    const claims = idToken.length > 0 ? await verifyFirebaseIdToken(idToken, projectId) : null;
    if (!claims || !claims.email) {
      response = jsonResponse({ authorized: false, error: 'invalid_token' }, 401);
    } else {
      const emailOk = isEmailAllowed(claims.email, env.NHIKO_BETA_ALLOWED_EMAILS);
      response = emailOk
        ? await buildVerifiedCookieResponse(claims, secret)
        : jsonResponse({ authorized: false, error: 'email_not_allowed' }, 403);
    }
  }

  return response;
}

function handleLogoutPost(): Response {
  const clearCookie = `${SESSION_COOKIE_NAME}=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0`;
  return jsonResponse({ authorized: false }, 200, { 'Set-Cookie': clearCookie });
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
  let response: Response;
  if (existing) {
    response = jsonResponse({ ok: true, alreadyRegistered: true }, 200);
  } else {
    const entry = JSON.stringify({
      email,
      language,
      source,
      domain,
      createdAt: new Date().toISOString(),
    });
    await kv.put(key, entry);
    response = jsonResponse({ ok: true, alreadyRegistered: false }, 200);
  }
  return response;
}

async function handleWaitlistPost(
  request: Request,
  env: BetaGateEnv,
  url: URL,
): Promise<Response> {
  const body = (await request.json().catch(() => ({}))) as {
    email?: unknown;
    language?: unknown;
    source?: unknown;
  };
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const language = body.language === 'en' ? 'en' : 'es';
  const source = body.source === 'beta_gate' ? 'beta_gate' : 'launch';
  const kv = env.NHIKO_BETA_WAITLIST;
  let response: Response;

  if (!isValidWaitlistEmail(email)) {
    response = jsonResponse({ ok: false, error: 'invalid_email' }, 400);
  } else if (!kv) {
    response = jsonResponse({ ok: false, error: 'waitlist_unconfigured' }, 500);
  } else {
    response = await storeWaitlistEmail(kv, email, language, source, url.hostname);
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
        response = await handleVerifyPost(request, env);
        break;
      case 'POST:/api/beta/logout':
        response = handleLogoutPost();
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
