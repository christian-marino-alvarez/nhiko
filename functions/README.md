# Nhiko Firebase Cloud Functions v2 (`functions/`)

Shared Cloud Functions v2 codebase deployed cleanly to both **Beta** (`nhiko-beta-app`) and **Pro** (`nhiko-9ebd9`), serving Web, Chrome MV3, iOS, Android, and macOS/Safari.

---

## Endpoints (`europe-west1`)

### 1. `POST /verifyAuth`
Verifies Firebase Auth OAuth ID tokens (`google.com` or `apple.com`, `checkRevoked = true`, rejects anonymous/disabled/blocked users), validates Beta invites/allowlists when `NHIKO_REQUIRE_BETA_INVITE=true`, and sets minimal Firebase Auth custom claims (`nhikoAccess`, `nhikoEnv`, `nhikoAuthorizedAt`) with zero Firestore usage.

- **Headers**: `Authorization: Bearer <firebaseIdToken>` (required; the token is never accepted in the body), `Content-Type: application/json` (required, `415` otherwise)
- **Provider**: only `decoded.firebase.sign_in_provider` of `google.com` or `apple.com` is accepted (linked providers are not used as fallback).
- **Rate limits** (per instance, `429 rate_limited`): 60 req / 10 min per IP, 10 req / 10 min per `uid`. Invalid `NHIKO_ENV` fails closed with `500 server_misconfigured`.
- **Body**:
  ```json
  {
    "inviteCode": "OPTIONAL_BETA_CODE",
    "platform": "chrome_extension"
  }
  ```
- **Response (`200`)**:
  ```json
  {
    "ok": true,
    "authorized": true,
    "env": "beta",
    "uid": "...",
    "email": "user@example.com",
    "name": "User Name",
    "provider": "google.com",
    "claimsUpdated": true
  }
  ```

### 2. `POST /issueAppCheckToken`
Verifies a non-anonymous, authorized Firebase ID Token (`checkRevoked = true`, Beta claim/allowlist checked when `NHIKO_REQUIRE_BETA_INVITE=true`), checks `appId` against `NHIKO_APP_CHECK_ALLOWED_APP_IDS`, and mints a short-lived App Check token (`ttlMillis = 3600000`) for Firebase JS SDK `CustomProvider`.

- **Headers**: `Authorization: Bearer <firebaseIdToken>`, `Content-Type: application/json`
- **Rate limits** (per instance, `429 rate_limited`): 60 req / 10 min per IP, 30 req / 10 min per `uid`.
- **Body**:
  ```json
  {
    "appId": "OPTIONAL_IF_SINGLE_APP_ID"
  }
  ```
- **Response (`200`)**:
  ```json
  {
    "ok": true,
    "token": "<appCheckJwt>",
    "expireTimeMillis": 1733353600000,
    "ttlMillis": 3600000
  }
  ```

---

## Secrets & Environment Setup

Non-secret parameters live in:
- `.env.nhiko-beta-app` (`beta`)
- `.env.nhiko-9ebd9` (`pro`)

When adding iOS / Android / macOS Firebase apps later, append their Firebase `appId` values (comma-separated) to `NHIKO_APP_CHECK_ALLOWED_APP_IDS` in the corresponding `.env.nhiko-*` file.

Set Secret Manager values before deploying:

```bash
# Beta (nhiko-beta-app)
npx firebase-tools functions:secrets:set NHIKO_BETA_INVITE_CODES -P beta
npx firebase-tools functions:secrets:set NHIKO_BETA_ALLOWED_EMAILS -P beta

# Pro (nhiko-9ebd9) — at least initialize empty/optional allowlist secret once
npx firebase-tools functions:secrets:set NHIKO_BETA_INVITE_CODES -P pro
npx firebase-tools functions:secrets:set NHIKO_BETA_ALLOWED_EMAILS -P pro
```

> Note: Cloud Functions v2 requires the **Blaze** billing plan on each target Firebase project.

---

## Build, Test, and Deploy

```bash
# Compile & test locally
npm run build:functions
npm run test:functions

# Deploy to Beta or Pro
npm run deploy:functions:beta
npm run deploy:functions:pro
```
