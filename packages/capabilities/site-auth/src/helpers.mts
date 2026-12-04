import { getApp, getApps, initializeApp, type FirebaseApp, type FirebaseOptions } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import {
  BETA_LOGOUT_ENDPOINT,
  BETA_SESSION_ENDPOINT,
  BETA_VERIFY_ENDPOINT,
  BETA_WAITLIST_ENDPOINT,
  FIREBASE_SITE_APP_NAME,
  INVITE_QUERY_PARAM,
} from './constants.mts';
import { authErrorCodeSchema, waitlistErrorCodeSchema } from './schema.mts';
import type {
  AuthErrorCode,
  SiteAuthStatus,
  WaitlistErrorCode,
  WaitlistResult,
} from './types.mts';

interface BetaSessionApiResponse {
  authorized?: boolean;
  email?: string;
  name?: string;
  error?: string;
}

declare const __NHIKO_FIREBASE_SITE_CONFIG__: FirebaseOptions | null | undefined;

function replaceBrowserUrl(querySuffix: string, hashSuffix: string): void {
  const canReplace =
    typeof window !== 'undefined' &&
    typeof window.history?.replaceState === 'function';
  if (canReplace) {
    const nextUrl = `${window.location.pathname}${querySuffix}${hashSuffix}`;
    window.history.replaceState(null, '', nextUrl);
  }
}

function extractInviteFromHash(): { code?: string; nextHash: string } {
  const rawHash = typeof window !== 'undefined' ? window.location.hash : '';
  const stripped = rawHash.startsWith('#') ? rawHash.slice(1) : rawHash;
  const hashParams = new URLSearchParams(stripped);
  const raw = hashParams.get(INVITE_QUERY_PARAM);
  const code = raw ? raw.trim() : '';
  let nextHash = rawHash;
  if (code.length > 0) {
    hashParams.delete(INVITE_QUERY_PARAM);
    const remaining = hashParams.toString();
    nextHash = remaining.length > 0 ? `#${remaining}` : '';
  }
  return { code: code.length > 0 ? code : undefined, nextHash };
}

function extractInviteFromSearch(): { code?: string; nextQuery: string } {
  const rawSearch = typeof window !== 'undefined' ? window.location.search : '';
  const params = new URLSearchParams(rawSearch);
  const raw = params.get(INVITE_QUERY_PARAM);
  const code = raw ? raw.trim() : '';
  let nextQuery = rawSearch;
  if (code.length > 0) {
    params.delete(INVITE_QUERY_PARAM);
    const remaining = params.toString();
    nextQuery = remaining.length > 0 ? `?${remaining}` : '';
  }
  return { code: code.length > 0 ? code : undefined, nextQuery };
}

export function captureAndStripInviteParam(): string | undefined {
  const hasWindow = typeof window !== 'undefined';
  const fromHash = hasWindow ? extractInviteFromHash() : { code: undefined, nextHash: '' };
  const fromSearch = hasWindow ? extractInviteFromSearch() : { code: undefined, nextQuery: '' };
  const inviteCode = fromHash.code ?? fromSearch.code;
  if (hasWindow && Boolean(fromHash.code || fromSearch.code)) {
    replaceBrowserUrl(fromSearch.nextQuery, fromHash.nextHash);
  }
  return inviteCode;
}

export function ensureSiteFirebaseApp(): FirebaseApp | null {
  let app: FirebaseApp | null = null;
  const candidate =
    typeof __NHIKO_FIREBASE_SITE_CONFIG__ !== 'undefined'
      ? __NHIKO_FIREBASE_SITE_CONFIG__
      : null;
  const isValidConfig = Boolean(
    candidate &&
      typeof candidate.apiKey === 'string' &&
      candidate.apiKey.trim().length > 0 &&
      typeof candidate.projectId === 'string' &&
      candidate.projectId.trim().length > 0 &&
      typeof candidate.appId === 'string' &&
      candidate.appId.trim().length > 0,
  );
  if (isValidConfig && candidate) {
    const existing = getApps().find((item) => item.name === FIREBASE_SITE_APP_NAME);
    app = existing
      ? getApp(FIREBASE_SITE_APP_NAME)
      : initializeApp(candidate, FIREBASE_SITE_APP_NAME);
  }
  return app;
}

function mapVerifyErrorCode(rawError?: string): AuthErrorCode {
  const parsed = authErrorCodeSchema.safeParse(rawError);
  return parsed.success ? parsed.data : 'auth_failed';
}

function mapFirebasePopupError(err: unknown): AuthErrorCode {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code ?? '')
      : '';
  const isPopupClosed =
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request';
  return isPopupClosed ? 'popup_closed' : 'auth_failed';
}

async function safeFirebaseSignOut(app: FirebaseApp): Promise<void> {
  try {
    const auth = getAuth(app);
    await signOut(auth);
  } catch {
    // Ignore local Firebase sign-out cleanup failures.
  }
}

export async function fetchBetaSessionAsync(
  hasInviteFromLink: boolean,
): Promise<SiteAuthStatus> {
  let status: SiteAuthStatus = {
    ready: true,
    authorized: false,
    hasInviteFromLink,
  };
  try {
    const response = await fetch(BETA_SESSION_ENDPOINT, {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
    });
    if (response.ok) {
      const data = (await response.json()) as BetaSessionApiResponse;
      status = {
        ready: true,
        authorized: Boolean(data.authorized),
        email: typeof data.email === 'string' ? data.email : undefined,
        name: typeof data.name === 'string' ? data.name : undefined,
        hasInviteFromLink,
      };
    }
  } catch {
    // Fallback safely when running static local preview without worker endpoints.
  }
  return status;
}

async function verifyIdTokenWithWorker(
  app: FirebaseApp,
  idToken: string,
  inviteCode: string,
  hasInviteFromLink: boolean,
): Promise<SiteAuthStatus> {
  let status: SiteAuthStatus = {
    ready: true,
    authorized: false,
    hasInviteFromLink,
    errorCode: 'auth_failed',
  };
  const response = await fetch(BETA_VERIFY_ENDPOINT, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken, inviteCode }),
  });
  const data = (await response.json().catch(() => ({}))) as BetaSessionApiResponse;
  if (response.ok && data.authorized) {
    status = {
      ready: true,
      authorized: true,
      email: typeof data.email === 'string' ? data.email : undefined,
      name: typeof data.name === 'string' ? data.name : undefined,
      hasInviteFromLink: false,
    };
  } else {
    await safeFirebaseSignOut(app);
    const mapped = mapVerifyErrorCode(data.error);
    status = {
      ready: true,
      authorized: false,
      hasInviteFromLink,
      errorCode: mapped,
    };
  }
  return status;
}

async function executeGooglePopupAndVerify(
  app: FirebaseApp,
  inviteCode: string,
  hasInviteFromLink: boolean,
): Promise<SiteAuthStatus> {
  let status: SiteAuthStatus;
  try {
    const auth = getAuth(app);
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const credential = await signInWithPopup(auth, provider);
    const idToken = await credential.user.getIdToken();
    status = await verifyIdTokenWithWorker(app, idToken, inviteCode, hasInviteFromLink);
  } catch (err) {
    const errorCode = mapFirebasePopupError(err);
    status = {
      ready: true,
      authorized: false,
      hasInviteFromLink,
      errorCode,
    };
  }
  return status;
}

export async function performGoogleBetaSignInAsync(
  inviteCode: string,
  hasInviteFromLink: boolean,
): Promise<SiteAuthStatus> {
  let status: SiteAuthStatus;
  const trimmedInvite = inviteCode.trim();
  const app = ensureSiteFirebaseApp();

  if (trimmedInvite.length === 0) {
    status = {
      ready: true,
      authorized: false,
      hasInviteFromLink,
      errorCode: 'missing_invite',
    };
  } else {
    status = app
      ? await executeGooglePopupAndVerify(app, trimmedInvite, hasInviteFromLink)
      : {
          ready: true,
          authorized: false,
          hasInviteFromLink,
          errorCode: 'firebase_unconfigured',
        };
  }

  return status;
}

export async function performBetaSignOutAsync(
  hasInviteFromLink: boolean,
): Promise<SiteAuthStatus> {
  try {
    await fetch(BETA_LOGOUT_ENDPOINT, {
      method: 'POST',
      credentials: 'same-origin',
    });
  } catch {
    // Ignore logout network failures on static previews.
  }
  const app = ensureSiteFirebaseApp();
  if (app) {
    await safeFirebaseSignOut(app);
  }
  return {
    ready: true,
    authorized: false,
    hasInviteFromLink,
  };
}

function isValidEmailFormat(email: string): boolean {
  return email.length > 0 && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

function mapWaitlistErrorCode(rawError?: string): WaitlistErrorCode {
  const parsed = waitlistErrorCodeSchema.safeParse(rawError);
  return parsed.success ? parsed.data : 'waitlist_failed';
}

async function postWaitlistToWorker(
  email: string,
  language: 'es' | 'en',
  source: 'launch' | 'beta_gate',
): Promise<WaitlistResult> {
  let result: WaitlistResult;
  try {
    const response = await fetch(BETA_WAITLIST_ENDPOINT, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, language, source }),
    });
    const data = (await response.json().catch(() => ({}))) as {
      ok?: boolean;
      alreadyRegistered?: boolean;
      error?: string;
    };
    if (response.ok && data.ok) {
      result = {
        ok: true,
        alreadyRegistered: Boolean(data.alreadyRegistered),
        email,
      };
    } else {
      const mapped = mapWaitlistErrorCode(data.error);
      result = { ok: false, errorCode: mapped };
    }
  } catch {
    result = { ok: false, errorCode: 'waitlist_failed' };
  }
  return result;
}

export async function submitBetaWaitlistAsync(
  email: string,
  language: 'es' | 'en' = 'es',
  source: 'launch' | 'beta_gate' = 'launch',
): Promise<WaitlistResult> {
  const normalized = email.trim().toLowerCase();
  let result: WaitlistResult;

  if (!isValidEmailFormat(normalized)) {
    result = { ok: false, errorCode: 'invalid_email' };
  } else {
    result = await postWaitlistToWorker(normalized, language, source);
  }

  return result;
}
