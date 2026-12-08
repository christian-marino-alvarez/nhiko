# App UCA (`@nhiko/uca-app`)

- **Kind**: UCA (`Uca<Body>`)
- **ID**: `nhiko` (Engine) / `NhikoPage` (Pages)
- **Package**: `@nhiko/uca-app`
- **Source Files**: `src/engine/index.mts`, `src/pages/index.mts`, `src/constants.mts`, `src/schema.mts`, `src/types.mts`
- **Scopes**: Engine (`./engine`) / Pages (`./pages`) / `./constants`, `./schema`, `./types`
- **AIM**: Orquestador raíz de la extensión que coordina el ciclo de vida e integraciones de dominio en Service Worker (`AppUca`) y la máquina de estados `onboarding → setup → explore`, permisos multimedia y control de `PagesAssistantUca` en Pages (`PageAppUca`).

## Catalogs
- **Engine (`AppUca`)**: `Browser`, `Communication`, `EngineRuntime`, `EngineInteractionPage`, `EngineSidePanel`, `EngineNavigationUca`, `EngineUserDataUca`.
- **Pages (`PageAppUca`)**: `Browser`, `Communication`, `PageMedia`, `PageStorage`, `PagesTelemetry`, `OnboardingUca`, `SetupUca`, `ExploreUca`, `PagesAssistantUca`.

## Signal Contract
### Engine (`AppUca`)
- **Inputs**: `browser.detected`, `browser.online`, `browser.offline`, `runtime.{installed,updated}`, `runtime.icon.clicked`, `communication.changed` (`browser.online`, `nhiko.setup.completed`).
- **Outputs**: `browser.detect`, `runtime.open-page`, `navigation.sync-browser-state`, `communication.get`, `communication.set`.

### Pages (`PageAppUca`)
- **Inputs**: `browser.{detected,suitability,online,offline}`, `communication.set-completed`, `storage.{got,error}`, `onboarding.{rendered,event}`, `setup.{rendered,event,request-mic,select-device}`, `explore.{rendered,pip-opened,pip-closed,event}`, `media.{status,devices}`, `assistant.{suitability,progress,available,ready,stream,speaking,spoken,transcript,error}`, `speech-recognition.{chunk,error}`.
- **Outputs**: `browser.{detect,check-suitability}`, `communication.{get,set}`, `storage.{get,set}`, `onboarding.render`, `setup.{render,update,mic-granted,mic-denied}`, `explore.{render,update}`, `media.{query,request,select-device}`, `assistant.{check-suitability,configure,download,prepare,think}`, `speech-recognition.stop`.

## Body Schema
- **Engine**: `{ online?: boolean, browser?: BrowserContext, reason?: string, setupCompleted?: boolean }`
- **Pages**: `{ online?: boolean, browser?: BrowserContext, step?: 'onboarding' | 'setup' | 'ready' | 'explore', ... }`

## Invariants
- **Orquestador central en Pages**: `PageAppUca` es el único owner de `PagesAssistantUca`, `PageMedia`, idiomas soportados (`SUPPORTED_LANGUAGES`) y `buildStateMachine()` / `formatActionPrompt()`; `OnboardingUca`, `SetupUca` y `ExploreUca` son vistas desacopladas.
- **Sincronización Half-Duplex, prueba de voz, warmup tras recarga y ciclo de vida PiP**: detiene `SpeechRecognition` durante `assistant.speaking`, en recarga/actualización (`step === 'explore'` + `!modelReady`) evita locuciones hardcodeadas y solicita `assistant.prepare({ language, isExploring: true })` directamente para precalentar el modelo de Explore (`REMOTE_FIRST`), usa acciones internas en inglés (`AppAssistantAction`), bloquea `assistant.listen` (`readySyncPhase = 'pending-listen'`) mientras `!isPipOpen || !modelReady || isSpeakingPipGreeting` para evitar auto-ecos en recarga, habilita el botón "Explorar" en `ExploreUca` cuando `assistant.ready` confirma el precalentamiento (`isModelActive: true`), coordina pausa/mute y apertura del panel lateral desde el PiP (`explore.event` -> `assistant.wait { muted }` / `side-panel.call`), rastrea `isPipOpen` para suprimir escuchar tras `pip_closed` y emite `assistant.listen` con `timestamp` al reabrir.
- **Causalidad reactiva (`1 Handler = 1 Pulso`)**: mutaciones vía `this.updateDisposition(...)` y emisiones aisladas en decoradores (`@onDispositionChanged`, `@onDispositionEqual`, `@onDispositionPresent`); sin manipulación directa del DOM.
- **Puente desacoplado**: estado de sesión, `nhiko.setup.completed`, confirmaciones sensibles (`brain.confirmation-required` → `ExploreUca`/`DocumentPip` → `explore.event { type: 'confirm-action' }` → `brain.confirmation-response`) y avisos 1-clic de compactación/expansión del PiP (`pip.compact-prompt` por voz o `navigation.event` tras requisitos guardados → `lastExploreUpdate.compactPrompt`) sincronizados exclusivamente vía `Communication` (`communication.set` / `@onStorageChanged`).
