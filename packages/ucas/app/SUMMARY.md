# App UCA (`@nhiko/uca-app`)

- **Kind**: UCA (`Uca<Body>`)
- **ID**: `nhiko` (Engine) / `NhikoPage` (Pages)
- **Package**: `@nhiko/uca-app`
- **Source Files**: `src/index.mts`, `src/schema.mts`, `src/types.mts`, `src/engine/index.mts`, `src/pages/index.mts`
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.3`
- **AIM**: Root orchestrator coordinating lifecycle, communications, and extension entry points

## Catalogs
### In Engine context (`AppUca` in `src/engine/index.mts`):
- `Browser` (`@nhiko/capability-browser/engine`)
- `Communication` (`@nhiko/capability-communication/engine`)
- `EngineRuntime` (`@nhiko/capability-runtime/engine`)
- `EngineNavigationUca` (`@nhiko/uca-navigation/engine`)
- `EngineDom` (`@nhiko/capability-dom/engine`)

### In Pages context (`PageAppUca` in `src/pages/index.mts`):
- `Browser` (`@nhiko/capability-browser/page`)
- `Communication` (`@nhiko/capability-communication/pages`)
- `PageMedia` (`@nhiko/capability-media/pages`)
- `PagesTelemetry` (`@nhiko/capability-telemetry/pages`)
- `OnboardingUca` (`@nhiko/uca-onboarding`)
- `SetupUca` (`@nhiko/uca-setup`)

## Signal Reactions (`reactTo`)
### Engine context:
- `BrowserSignalType.DETECTED` (`"browser.detected"`): Snapshot inicial en el Service Worker
- `BrowserSignalType.ONLINE` (`"browser.online"`): Conexión activa detectada en el Service Worker
- `BrowserSignalType.OFFLINE` (`"browser.offline"`): Conexión perdida detectada en el Service Worker
- `RuntimeSignalType.INSTALLED` (`"runtime.installed"`): Handles extension installation and opens `app/pages/index.html` on first install
- `RuntimeSignalType.ICON_CLICKED` (`"runtime.icon.clicked"`): Emits `RuntimeSignalType.OPEN_PAGE`
- `CommunicationSignalType.CHANGED` (`"communication.changed"`): Receives cross-context changes (`browser.online`, `nhiko.setup.completed` para el ciclo de vida de la aplicación)

### Pages context:
- `BrowserSignalType.DETECTED` (`"browser.detected"`): Receives full browser snapshot with User Agent and network status, updating disposition body and syncing `browser.online` to Communication
- `BrowserSignalType.ONLINE` (`"browser.online"`): Updates disposition `online: true` and syncs to Communication
- `BrowserSignalType.OFFLINE` (`"browser.offline"`): Updates disposition `online: false` and syncs to Communication
- `onboarding.rendered`: Notifica que la vista de bienvenida se ha renderizado
- `onboarding.event`: Evento del usuario en Onboarding (ej. clic en Comenzar) transicionando a Setup
- `setup.rendered`: Notifica que la vista de configuración se ha renderizado
- `setup.event`: Evento del usuario en Setup (clic en Comenzar a explorar), transicionando exclusivamente la orquestación a `step: 'ready'`
- `setup.request-mic`: Recibe la solicitud de autorización de micrófono emitida desde `SetupUca` tras interacción del usuario
- `setup.select-device`: Recibe la selección de micrófono preferido desde Setup y sincroniza en Communication
- `media.status`: Recibe el estado de permisos y dispositivos de hardware desde Capability Media
- `media.devices`: Recibe la lista actualizada de dispositivos de audio desde Capability Media

## Step Orchestration & Language Domain
- **Owner de Configuración de la Aplicación, Idiomas y Permisos de Hardware Media**: `AppUca` / `PageAppUca` es el único OWNER de la configuración operativa del asistente en la aplicación (`DEFAULT_ASSISTANT_CONFIG`: `policy: 'local-only'`, `intent: 'fast'`), de los idiomas soportados (`SUPPORTED_LANGUAGES`: `['de', 'en', 'es', 'fr', 'ja']`, `DEFAULT_LANGUAGE`: `'es'`) y de la gestión de hardware multimedia a través de `PageMedia` (`@nhiko/capability-media`). Al arrancar el paso de setup (`onStartSetup`), consulta proactivamente el estado previo de permisos vía `media.query` (`navigator.permissions.query({ name: 'microphone' })`). Si el permiso ya fue concedido previamente, `PageMedia` enumera los dispositivos y `PageAppUca` emite `setup.mic-granted` con la lista de `devices`. Si no ha sido concedido, al recibir `setup.request-mic` pulsa `media.request`, delegando en `PageMedia` la invocación de `getUserMedia({ audio: true })`, la detención de tracks y la enumeración de dispositivos reales. Al recibir la selección de dispositivo (`setup.select-device`), persiste `media.selected-audio-device` hacia Session Storage vía `Communication` para que `HearingUca` / `SileroVad` utilice el micrófono elegido. Con el origen de la extensión autorizado (`chrome-extension://<id>`), el documento Offscreen puede instanciar libremente su propio stream persistente con cancelación de eco hardware (`echoCancellation: true`) sin nuevos prompts al usuario. Al recibir `browser.detected` desde Capability Browser, resuelve deterministamente el idioma mediante `resolveSupportedLanguage(context.navigator.language)` y emite el payload canónico `assistantConfig` (`resolveAssistantConfiguration(language)`) hacia `SetupUca` en el pulso `setup.render`.
- **Dominio exclusivo de `PageAppUca`**: Orquestar de forma atómica y puramente reactiva los pasos de la aplicación en la pestaña (`onboarding` -> `setup` -> `ready`), con cero manipulación de DOM directa (sin `innerHTML`, sin selectores DOM y sin inspección de tarjetas):
  - Al entrar en `step: 'onboarding'`, emite `onboarding.render`.
  - Al completar Onboarding (`onboarding.event`), transiciona a `step: 'setup'` y emite `setup.render` con `{ language, assistantConfig }`.
  - Al recibir `setup.event`, transiciona a `step: 'ready'` persistiendo `nhiko.setup.completed` y emitiendo `setup.render` con `actionLabel: 'Volver a explorar'`, `{ language, assistantConfig }`.
  - Cada UCA especializada (`OnboardingUca`, `SetupUca`) es el OWNER exclusivo del montaje y limpieza de su propio contenedor visual.
  - La apertura de la ventana flotante Document Picture-in-Picture (`document-pip.open`), la actualización del diálogo en vivo (`document-pip.update`), la activación del asistente (`assistant.listen`) y el desbloqueo del modo de exploración web (`navigation.exploring`) son propiedad y dominio exclusivo de **`SetupUca`**.
- **Persistencia de sesión**: `PageAppUca` almacena `nhiko.setup.completed` en `localStorage` y en Session Storage al alcanzar el estado listo. Al pulsar el icono de la extensión en la barra de herramientas o recargar la página, se monta directamente en el paso listo (`step: 'ready'`) emitiendo `setup.render` con el botón "Volver a explorar" sin forzar al usuario a pasar nuevamente por onboarding o descargas.

## Emitted Signals
- `RuntimeSignalType.OPEN_PAGE` (`"runtime.open-page"`): Opens `app/pages/index.html` on first install / icon click
- `CommunicationSignalType.GET` (`"communication.get"`): Emitted in `onReady()` by Engine to request current persisted `browser.online` state
- `CommunicationSignalType.SET` (`"communication.set"`): Emitted by Engine/Page to persist `browser.online` state across execution scopes via Session Storage bridge
- `BrowserSignalType.DETECT` (`"browser.detect"`): Requests immediate browser snapshot in `onReady()`
- `onboarding.render`: Pulso para renderizar la bienvenida
- `setup.render`: Pulso para renderizar la configuración
- `setup.mic-granted`: Pulso que notifica a Setup que el micrófono ha sido concedido por el navegador
- `setup.mic-denied`: Pulso que notifica a Setup que el micrófono ha sido denegado por el usuario o el navegador
- `setup.pip-closed`: Pulso emitido a Setup cuando se cierra la ventana flotante Document PiP
- `document-pip.open`: Pulso para solicitar la apertura de la ventana Document PiP
- `document-pip.update`: Pulso para actualizar el contenido o la transcripción en Document PiP

## Body Schema (`bodySchema`)
- **Engine**: `{ online?: boolean, browser?: BrowserContext, reason?: string, setupCompleted?: boolean }`
- **Pages**: `{ online?: boolean, browser?: BrowserContext, step?: 'onboarding' | 'setup' | 'ready' }`

## Core Architecture & Disposition (`@christian-marino-alvarez/uca-core@0.1.4`)
- `Capability.updateDisposition(partial)`:
  - Método nativo heredado por todas las Capabilities y UCAs.
  - Actualiza de forma reactiva `disposition.aim.body` emitiendo `this.updateEvent`.
  - Reemplaza y elimina todas las implementaciones privadas redundantes de `updateBody`.
- `@onDispositionChanged<T = unknown>(key: string)` y `@onDispositionEqual<T = unknown>(key: string, value: T)`:
  - Exportados nativamente desde `@christian-marino-alvarez/uca-core`.
  - `@onDispositionChanged('online')` sincroniza `browser.online` hacia Session Storage vía Communication.
  - `@onDispositionEqual('reason', 'install')` reacciona a la instalación abriendo la página principal (`RuntimeSignalType.OPEN_PAGE`).
  - Permite cumplir de forma estricta la regla `1 handler = 1 pulse`: `handleInstalled` únicamente muta `reason` en `this.updateDisposition({ reason })`, delegando la emisión al método decorado.
  - `handleCommunicationChanged` actúa como enrutador síncrono para eventos a nivel de aplicación (`handleBrowserOnlineStorageChanged` con `@onStorageChanged(BrowserSignalType.ONLINE)` y `handleSetupCompletedChanged` con `@onStorageChanged('nhiko.setup.completed')`). La reactividad de comandos de herramientas inmobiliarias (`'assistant.call'`) fluye de forma directa y desacoplada entre `OffscreenAssistantUca` y `EngineNavigationUca` a través de `Communication` sin intermediación de `AppUca`.
