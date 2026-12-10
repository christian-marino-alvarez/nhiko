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
- **Outputs**: `browser.{detect,check-suitability}`, `communication.{get,set}`, `storage.{get,set}`, `onboarding.render`, `setup.{render,update,mic-granted,mic-denied}`, `explore.{render,update}`, `media.{query,request,select-device}`, `assistant.{check-suitability,configure,download,prepare,speak,think}`, `speech-recognition.stop`.

## Body Schema
- **Engine**: `{ online?: boolean, browser?: BrowserContext, language?: SupportedLanguage, setupCompleted?: boolean, pendingLifecycleSync?: { trigger: 'startup' | 'install' | 'update' | 'icon', timestamp: number } | null, pendingOpenPage?: { path: string, timestamp: number } | null }` (via `engineBodySchema` / `z.infer`)
- **Pages**: `PageBody` via `pageBodySchema` / `z.infer`: `{ online?, browser?, language?, step?: 'onboarding' | 'setup' | 'ready' | 'explore', readySyncPhase?: 'pending-listen' | 'listen' | null, exploreWarmupPhase?: 'configuring' | 'preparing' | 'ready' | null, isSpeakingInitialIntro?, queuedInitialThink?, pendingInitialIntroSpeech?, pendingAssistantThink?, pendingPipLifecycleEvent?, pendingMuteSync?, pendingSidePanelOpen?, pendingMicRequest?, pendingVoiceStop?, pendingExploreUpdate?, pendingListeningUpdate?, pendingConfirmationResponse?, ... }`

## Invariants
- **Orquestador central en Pages**: `PageAppUca` es el único owner de `PagesAssistantUca`, `PageMedia`, idiomas soportados (`SUPPORTED_LANGUAGES`, `BCP47_LOCALE_BY_LANGUAGE`) y `SETUP_STEP_DIRECTIVES` (`buildSetupThinkRequest()`); `OnboardingUca`, `SetupUca` y `ExploreUca` son vistas desacopladas.
- **Ciclo de vida Engine unificado**: `AppUca` unifica `startup`, `install`, `update` e `icon` en un único flujo `buildLifecycleSyncPatch()` (`pendingLifecycleSync` → `navigation.sync-browser-state`, y `pendingOpenPage` → `runtime.open-page` solo para `install` / `update` / `icon`, preservando `startup` sin abrir pestaña extra).
- **Sincronización Half-Duplex, presentación bootstrap pre-LLM de Paso 1, warmup uniforme (`configure` → `prepare`) y ciclo de vida PiP estructurado**: detiene `SpeechRecognition` durante `assistant.speaking` usando `resolveBcp47Locale(language)` tanto en `SpeechRecognition.start` como en `assistant.listen`; estrictamente bajo la excepción pre-LLM de §1.6 en el Paso 1 de primera instalación (`!resumeFromMicStep && !hasIntroduced`), al iniciar la descarga del modelo local emite `INITIAL_SETUP_INTRO_SPEECH_BY_LANGUAGE` vía `pendingInitialIntroSpeech` → `assistant.speak` antes de que exista ninguna sesión LLM local, difiriendo `MODEL_READY` en `queuedInitialThink` hasta `assistant.spoken` (liberando `isSpeakingInitialIntro` sin bloqueo si el audio termina antes de que finalice la descarga y limpiando banderas en `assistant.error` o avance de paso); en recarga/actualización (`nhiko.setup.completed === true` + mic concedido) fija `isExploring: true` + `hasIntroduced: true` y precalienta uniformemente vía `exploreWarmupPhase` (`assistant.configure` → `assistant.prepare { isExploring: true }`), manteniendo cero locuciones hardcodeadas en recarga/actualización/`explore`, sin prompts en español ni bifurcación `cameFromSetup`, emitiendo eventos estructurados `ASSISTANT_STORAGE_EVENTS.PIP_OPENED` / `PIP_CLOSED` vía `Communication` (nunca JSON dentro de `assistant.think`), enviando prompts de setup abstractos en inglés (`<context>` + `<directive>`, `expectIntent: false`), habilitando "Explorar" en `ExploreUca` al recibir `assistant.ready`, y coordinando pausa/mute y panel lateral desde el PiP.
- **Causalidad reactiva (`1 Handler = 1 Pulso`, cero `*EventId`)**: mutaciones vía `this.updateDisposition(...)` limpiando slots `pending*` hermanos a `null` y emisiones aisladas exclusivamente en `@onDispositionPresent`, `@onDispositionEqual` y `@onDispositionChanged` (cero manipulación directa del DOM).
- **Puente desacoplado**: estado de sesión, `nhiko.setup.completed`, confirmaciones sensibles (`brain.confirmation-required` con `{ taskId, confirmationId, title, summary, voiceCommand, expiresAt? }` o `{ cleared: true }` → `ExploreUca`/`DocumentPip` `{ pendingConfirmation | null }` → `explore.event { type: 'confirm-action' }` → `brain.confirmation-response { taskId, confirmationId, approved, source: 'pip', timestamp }` + limpieza `pendingConfirmation: null`) y avisos 1-clic de compactación/expansión del PiP por voz (`pip.compact-prompt` → `pendingExploreUpdate.compactPrompt`, sin disparador determinista en `navigation.event`) sincronizados exclusivamente vía `Communication` (`communication.set` / `@onStorageChanged`).
