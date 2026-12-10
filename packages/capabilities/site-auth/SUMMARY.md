# SiteAuth (`@nhiko/capability-site-auth`)

- **Kind**: Capability (`Capability<Body>`)
- **ID**: `site-auth`
- **Package**: `@nhiko/capability-site-auth`
- **Scopes**: Pages (`./pages`), `./constants`, `./schema`, `./types`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/helpers.mts`, `src/pages/index.mts`
- **Dependencies**: `@christian-marino-alvarez/uca-core@^0.1.5`, `firebase@^13.4.0`, `zod@^4.0.0`
- **AIM**: Gestionar acceso OAuth con Google (`firebase/auth`), validación de enlaces o códigos de invitación (`?invite=...`) y suscripción a lista de espera beta (`/api/beta/session`, `/api/beta/verify`, `/api/beta/logout`, `/api/beta/waitlist`) contra el Worker de Cloudflare.

## Signal Contract (`SignalType`)
### Inputs
- `site-auth.sign-in` (`handleSignIn`): `{ inviteCode?: string }` — Toma el código recibido o el capturado de `?invite=` y ejecuta Google OAuth + verificación HMAC en `/api/beta/verify`.
- `site-auth.sign-out` (`handleSignOut`): `{}` — Limpia la cookie HttpOnly en `/api/beta/logout` y cierra sesión en Firebase Auth.
- `site-auth.join-waitlist` (`handleJoinWaitlist`): `{ email, language?, source? }` — Valida el correo y lo envía a `/api/beta/waitlist` para persistirlo en Cloudflare KV (`NHIKO_BETA_WAITLIST`).

### Outputs (via `@onDispositionPresent('pendingStatus')` / `@onDispositionPresent('pendingWaitlistResult')`)
- `site-auth.status`: `{ ready, authorized, email?, name?, hasInviteFromLink, errorCode?, timestamp? }`
- `site-auth.waitlist-result`: `{ ok, alreadyRegistered?, email?, errorCode?, timestamp? }`

## Mandatory Invariants
- **Cero variables de instancia en clase (`CAPABILITY_NO_INSTANCE_FIELDS`)**: `linkInviteCode`, `inFlight`, `waitlistInFlight` y `lastEventTimestamp` residen en `SITE_AUTH_RUNTIME` (`WeakMap`).
- **Seguridad del parámetro de invitación (`#invite=` / `?invite=`)**: `captureAndStripInviteParam()` prioriza el fragmento `#invite=` (nunca enviado al servidor ni en `Referer`) con respaldo en `?invite=`, retirándolo de la URL del navegador mediante `history.replaceState` al arrancar y guardándolo solo en el `WeakMap` en memoria.
- **Causalidad reactiva (`NO_MIX_UPDATE_AND_PULSE`, cero `*EventId`)**: ningún handler/runner pulsa directamente; todas las mutaciones limpian los slots `pending*` hermanos vía `buildClearedOutputSlotsPatch()` y todas las emisiones `site-auth.status` y `site-auth.waitlist-result` pasan por `@onDispositionPresent('pendingStatus')` y `@onDispositionPresent('pendingWaitlistResult')` con `timestamp` único.
