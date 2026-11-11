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
- `DocumentPip` (`@nhiko/capability-document-pip/pages`)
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
- `CommunicationSignalType.CHANGED` (`"communication.changed"`): Receives cross-context changes (incluyendo `'assistant.transcript'` para el streaming de voz del usuario y `'assistant.stream'` para la respuesta progresiva del asistente en el Document PiP)
- `onboarding.rendered`: Notifica que la vista de bienvenida se ha renderizado
- `onboarding.event`: Evento del usuario en Onboarding (ej. clic en Comenzar) transicionando a Setup
- `setup.rendered`: Notifica que la vista de configuración se ha renderizado
- `setup.event`: Evento del usuario en Setup (clic en Comenzar a explorar), abriendo la ventana flotante Document Picture-in-Picture con la página de diálogo del asistente
- `document-pip.opened`: Notifica que la ventana flotante Document PiP se ha abierto con éxito
- `document-pip.closed`: Notifica que la ventana flotante Document PiP se ha cerrado, emitiendo `setup.pip-closed` para actualizar el botón a "Volver a explorar"

## Document Picture-in-Picture & Diálogo del Asistente
- Al pulsar **"Comenzar a explorar"** o **"Volver a explorar"** en Setup, `PageAppUca` emite directamente `DocumentPipSignalType.OPEN` (`document-pip.open`), inyectando el texto dinámico de presentación generado (`presentationText` -> `assistantGreeting`) para que la primera burbuja del asistente en el PiP sea exactamente la misma presentación reproducida, abriendo la ventana flotante `documentPictureInPicture.requestWindow({ width: 380, height: 480 })` en el gesto de usuario sin requerir un paso o pantalla intermedia en la página principal, instruye a Offscreen Assistant (`assistant.listen`) para iniciar la escucha activa del micrófono de inmediato, y notifica a `EngineNavigationUca` mediante `navigation.exploring: { exploring: true }` a través de Communication para desbloquear el modo de exploración web.
- Si la ventana PiP ya se encontraba abierta en Chromium, `DocumentPip` enfoca y actualiza la ventana existente sin arrojar excepciones `DOMException`.
- Al cerrarse la ventana PiP, `PageAppUca` emite `setup.pip-closed` a `SetupUca`, lo que reactiva el botón como **"Volver a explorar"** en estado listo.
- **Persistencia de sesión**: `PageAppUca` almacena `nhiko.setup.completed` en `localStorage` al alcanzar el estado listo. Al pulsar el icono de la extensión en la barra de herramientas o recargar la página, se monta directamente en el paso listo (`step: 'ready'`) mostrando el botón "Volver a explorar" sin forzar al usuario a pasar nuevamente por onboarding o descargas.
- La Capability `@nhiko/capability-document-pip` gestiona la interfaz estilizada con la marca Nhiko:
  - Encabezado con logotipo, título y píldora de estado `🎙️ Escuchando...` (con animación de pulso).
  - Contenedor de diálogo con mensaje de bienvenida del Asistente.
  - Burbuja del usuario con transcripción en tiempo real recibida a través del evento `'assistant.transcript'`.
  - **Ventana deslizante de 2 líneas**: Para evitar la acumulación infinita de texto, la transcripción muestra un máximo de 2 líneas en pantalla (línea anterior y línea activa en curso). Al completarse nuevas frases, las transcripciones anteriores se descartan automáticamente (`shift()`).

## Emitted Signals
- `RuntimeSignalType.OPEN_PAGE` (`"runtime.open-page"`): Opens `app/pages/index.html` on first install / icon click
- `CommunicationSignalType.GET` (`"communication.get"`): Emitted in `onReady()` by Engine to request current persisted `browser.online` state
- `CommunicationSignalType.SET` (`"communication.set"`): Emitted by Engine/Page to persist `browser.online` state across execution scopes via Session Storage bridge
- `BrowserSignalType.DETECT` (`"browser.detect"`): Requests immediate browser snapshot in `onReady()`
- `onboarding.render`: Pulso para renderizar la bienvenida
- `setup.render`: Pulso para renderizar la configuración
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
