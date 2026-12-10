# FirebaseRemoteConfig (`@nhiko/capability-firebase-remote-config`)

- **Kind**: Capability (`Capability<Body>`)
- **ID**: `firebase-remote-config`
- **Package**: `@nhiko/capability-firebase-remote-config`
- **Scopes**: Pages (`./pages`), `./constants`, `./schema`, `./types`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/helpers.mts`, `src/pages/index.mts`
- **Dependencies**: `@christian-marino-alvarez/uca-core@^0.1.5`, `firebase@^13.4.0`, `zod@^4.0.0`
- **AIM**: Consultar `firebase/remote-config` en la web oficial de Nhiko para resolver el feature flag `site_enabled` (`true` = web completa / `false` = landing de lanzamiento) junto con textos/URL de prelanzamiento (`site_launch_badge`, `site_launch_date`, `site_launch_cta_url`).

## Signal Contract (`SignalType`)
### Inputs
- `firebase-remote-config.fetch` (`handleFetch`): `{ forceRefresh?: boolean }` — Fuerza refresco (`minimumFetchIntervalMillis = 0`) o usa caché normal (`60_000 ms` por defecto).

### Outputs (via `@onDispositionPresent('pendingLoaded')`)
- `firebase-remote-config.loaded`: `{ siteEnabled, betaGateEnabled, source: 'remote' | 'default' | 'static' | 'preview', launchBadge?, launchDate?, launchCtaUrl?, configured, fetchedAt, timestamp?, fallbackReason? }`

## Remote Config Parameters
- `site_enabled` (boolean): `false` muestra la landing de lanzamiento; `true` activa la web completa sin redeploy.
- `site_beta_gate_enabled` (boolean): `true` exige puerta de acceso Beta (código/link de invitación + Google OAuth verificado en Cloudflare); `false` deja el acceso público según `site_enabled`.
- `site_launch_badge` (string, opcional): insignia superior en la landing de lanzamiento.
- `site_launch_date` (string, opcional): texto de fecha o ventana estimada.
- `site_launch_cta_url` (string `https://`, opcional): enlace de acceso anticipado / lista de espera validado estrictamente con `new URL(...)` (`protocol === 'https:'`).

## Mandatory Invariants
- **Cero variables de instancia en clase (`CAPABILITY_NO_INSTANCE_FIELDS`)**: `RemoteConfig`, `inFlight` y `lastEventTimestamp` residen en `REMOTE_CONFIG_RUNTIME` (`WeakMap`).
- **Causalidad reactiva (`NO_MIX_UPDATE_AND_PULSE`, cero `*EventId`)**: los handlers/runners solo actualizan `disposition.aim.body` limpiando slots `pending*` vía `buildClearedOutputSlotsPatch()` con `timestamp` único; la emisión `firebase-remote-config.loaded` ocurre únicamente en `@onDispositionPresent('pendingLoaded')`.
- **Resolución segura por defecto**: si Firebase no está configurado, falla la red o no soporta Remote Config, devuelve `siteEnabled: defaults.siteEnabled` (`false` por defecto) con `source: 'default'`. En `localhost`/`127.0.0.1` o con `NHIKO_SITE_ALLOW_PREVIEW_PARAM=true` acepta `?site=live` / `?site=launch`.
