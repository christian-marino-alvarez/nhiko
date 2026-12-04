# SiteView (`@nhiko/capability-site-view`)

- **Kind**: Capability (`Capability<Body>`)
- **ID**: `site-view`
- **Package**: `@nhiko/capability-site-view`
- **Scopes**: Pages (`./pages`), `./constants`, `./schema`, `./types`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/orb.mts`, `src/helpers.mts`, `src/pages/index.mts`
- **AIM**: Renderizar de forma declarativa la web oficial de Nhiko (en modo completo con `siteEnabled: true`, en modo lanzamiento con `siteEnabled: false`, con puerta Beta OAuth + invitación cuando `betaGateEnabled && !betaAuthorized`, y vista `/privacy` Fase 1), delegando interacciones vía `site-view.event`.

## Signal Contract (`SignalType`)
### Inputs
- `site-view.render` (`handleRender`): Renderiza el `SiteViewModel` completo (`siteEnabled`, `betaGateEnabled`, `betaAuthorized`, `betaHasInviteLink`, `launchBadge?`, `launchDate?`, `launchCtaUrl?`, etc.) en `containerSelector` e inicia la animación del orbe O3.
- `site-view.update` (`handleUpdate`): Re-renderiza declarativamente la web tras cambios de estado.

### Outputs
- `site-view.rendered`: `{ containerSelector, view, language }`
- `site-view.event`: `{ action, value?, numericValue? }` (`install-chrome`, `install-mobile`, `check-update`, `apply-update`, `open-app`, `navigate-view`, `switch-language`, `select-orb-state`, `select-question`, `select-journey`, `toggle-side-panel`, `rate-property`, `reset-rating`, `dismiss-toast`, `check-launch-status`, `beta-sign-in`, `beta-sign-out`, `join-waitlist`)

## Mandatory Invariants
- **Paleta nativa estricta**: Usa exclusivamente el fondo cálido `#FAF8F5` (`#FDFBF7 -> #FAF5EC -> #F3E9D8`), tarjetas `#FFFFFF -> #FDFBF7`, píldoras `#FFFDF9 -> #FBF3E4`, `#14213D` y `#C89B5E` / `#B5823B` (cero dependencias CSS externas).
- **Cero variables de clase**: `SiteViewRuntime` gestionado en `WeakMap<SiteView, SiteViewRuntime>`.
- **Single Return, `MAX_BRANCH_DEPTH <= 1`, `1 Handler = 1 Pulso`**, `constants.mts`/`schema.mts`/`types.mts` 100% libres de lógica.
