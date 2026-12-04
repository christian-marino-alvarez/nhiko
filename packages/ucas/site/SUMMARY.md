# Site UCA (`@nhiko/uca-site`)

- **Kind**: UCA (`Uca<SiteBody>`)
- **ID**: `site`
- **Package**: `@nhiko/uca-site`
- **Scopes**: Pages (`./pages`), `./constants`, `./schema`, `./types`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/helpers.mts`, `src/pages/index.mts`
- **AIM**: Orquestar la web oficial multiplataforma de Nhiko (Desktop Chrome + Móvil), su activación progresiva gobernada por Remote Config (`site_enabled` y `site_beta_gate_enabled`), el acceso Beta privado vía Google OAuth + link de invitación, la vista `/privacy` (Fase 1) y la detección/actualización en vivo con Chrome vía `ExtensionBridge`, `FirebaseRemoteConfig`, `SiteAuth` y `SiteView`.
- **Catalogs**:
  - `ExtensionBridge` (`@nhiko/capability-extension-bridge/pages`)
  - `FirebaseRemoteConfig` (`@nhiko/capability-firebase-remote-config/pages`)
  - `SiteAuth` (`@nhiko/capability-site-auth/pages`)
  - `SiteView` (`@nhiko/capability-site-view/pages`)

## Signal Contract (`SignalType`)
### Inputs
- `extension-bridge.status` (`handleBridgeStatus`)
- `extension-bridge.reloading` (`handleBridgeReloading`)
- `extension-bridge.opened` (`handleBridgeOpened`)
- `extension-bridge.error` (`handleBridgeError`)
- `firebase-remote-config.loaded` (`handleRemoteConfigLoaded`)
- `site-auth.status` (`handleAuthStatus`)
- `site-auth.waitlist-result` (`handleWaitlistResult`)
- `site-view.rendered` (`handleSiteRendered`)
- `site-view.event` (`handleSiteEvent`)

### Outputs (via `@onDispositionChanged`)
- `site-view.render` (cuando cambia `renderSeq`, una vez resueltos `bridgeReady`, `configReady` y `authReady`)
- `extension-bridge.{check-update, apply-update, open-app}` (cuando cambia `bridgeActionSeq`)
- `firebase-remote-config.fetch` (cuando cambia `configFetchSeq`)
- `site-auth.{sign-in, sign-out, join-waitlist}` (cuando cambia `authActionSeq`)

## Invariants
- **Cero DOM, cero `chrome.*`, cero asincronía/timers, cero campos de instancia** (`UCA_NO_DIRECT_DOM`, `UCA_NO_DIRECT_CHROME_API`, `UCA_NO_ASYNC_OR_TIMER`, `UCA_NO_INSTANCE_FIELDS`).
- **Causalidad reactiva (`1 Handler = 1 Pulso`)**: los handlers solo mutan `disposition.aim.body` vía `this.updateDisposition(...)`; las emisiones hacia `SiteView` y `ExtensionBridge` nacen exclusivamente en decoradores `@onDispositionChanged`.
- **`body: {} as Body`** en `static override disposition.aim.body` (`UCA_CHILD_NON_EMPTY_BODY`).
