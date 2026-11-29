# App UCA (`@nhiko/uca-app`)

- **Kind**: UCA (`Uca<Body>`)
- **ID**: `nhiko` (Engine) / `NhikoPage` (Pages)
- **Package**: `@nhiko/uca-app`
- **Source Files**: `src/engine/index.mts`, `src/pages/index.mts`, `src/schema.mts`, `src/types.mts`
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.5`
- **AIM**: Root orchestrator coordinating lifecycle, communications, and extension entry points

## Catalogs
### In Engine context (`AppUca` in `src/engine/index.mts`):
- `Browser` (`@nhiko/capability-browser/engine`)
- `Communication` (`@nhiko/capability-communication/engine`)
- `EngineRuntime` (`@nhiko/capability-runtime/engine`)
- `EngineInteractionPage` (`@nhiko/capability-interaction-page/engine`)
- `EngineSidePanel` (`@nhiko/capability-side-panel/engine`)
- `EngineNavigationUca` (`@nhiko/uca-navigation/engine`)
- `EngineUserDataUca` (`@nhiko/uca-user-data/engine`)

### In Pages context (`PageAppUca` in `src/pages/index.mts`):
- `Browser` (`@nhiko/capability-browser/page`)
- `Communication` (`@nhiko/capability-communication/pages`)
- `PageMedia` (`@nhiko/capability-media/pages`)
- `PagesTelemetry` (`@nhiko/capability-telemetry/pages`)
- `OnboardingUca` (`@nhiko/uca-onboarding`)
- `SetupUca` (`@nhiko/uca-setup`)
- `ExploreUca` (`@nhiko/uca-explore`)
- `PagesAssistantUca` (`@nhiko/uca-assistant/pages`)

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
- `communication.set-completed`: Confirmación de persistencia en Session Storage para secuenciar de forma atómica y pura las fases de inicio (`readySyncPhase`: completed -> listen -> render) respetando estrictamente 1 pulso por handler
- `onboarding.rendered`: Notifica que la vista de bienvenida se ha renderizado
- `onboarding.event`: Evento del usuario en Onboarding (ej. clic en Comenzar) transicionando a Setup
- `setup.rendered`: Notifica que la vista de configuración se ha renderizado completamente en el DOM
- `setup.event`: Evento del usuario en Setup (`start-download`, `continue-step2`, `explore`), coordinando acciones con Assistant y transiciones
- `setup.request-mic`: Recibe la solicitud de autorización de micrófono emitida desde `SetupUca` tras interacción del usuario y delega a `media.request` incluyendo `selectedDeviceId` si fue elegido
- `setup.select-device`: Recibe la selección de micrófono preferido desde Setup y sincroniza en Communication, emitiendo `assistant.think` (`cambio_microfono`) tanto en el Paso 2 (reconociendo la elección en el selector antes de conceder permisos) como con micrófono ya concedido para que Nhiko confirme la selección oralmente
- `explore.rendered`: Notifica que la página de exploración se ha renderizado; si la sesión del asistente aún no estaba activa en frío (`!modelReady` y `!isExploreWarmupRequested`), muta `isExploreWarmupRequested: true` en la disposición para que `@onDispositionEqual('isExploreWarmupRequested', true)` despache `assistant.prepare` respetando estrictamente 1 Handler = 1 Pulso y Single Return en toda `PageAppUca`
- `explore.pip-opened`: Notifica apertura de ventana Document PiP desde `ExploreUca` para coordinar bienvenida oral como compañero y asesor inmobiliario
- `explore.pip-closed`: Notifica cierre de ventana Document PiP desde `ExploreUca` para coordinar locución oral
- `explore.event`: Notifica eventos de interacción en exploración
- `media.status`: Recibe el estado de permisos y dispositivos de hardware desde Capability Media
- `media.devices`: Recibe la lista actualizada de dispositivos de audio desde Capability Media
- `assistant.suitability`: Recibe viabilidad de hardware desde Assistant y habilita descarga en Setup
- `assistant.progress`: Recibe progreso de descarga de modelo; al 100% ejecuta warmup (`assistant.prepare`) con el esquema de pasos
- `assistant.available`: Confirmación de disponibilidad de Assistant para iniciar descarga (`assistant.download`), blindada con guard reactivo e indicador `isDownloadingModel` para ignorar emisiones duplicadas
- `assistant.ready`: Confirmación de modelo listo y precalentado; si no estaba listo previamente (`!modelReady`), registra el estado e inicia la inferencia oral de presentación (`assistant.think` con `modelo_preparado`), preservando el estado de carga (`loading`) en el Stepper del Step 1 para evitar silencios confusos con estado "OK"
- `assistant.stream`: Recibe chunks y texto acumulado en streaming; en modo exploración o presentación de PiP (`pip_abierto`), canaliza el texto hacia `ExploreUca` vía `explore.update` con `{ assistantText, statusText: isDone ? 'Escuchando...' : 'Hablando...' }` para escribir de forma inmediata en Document PiP la transcripción exacta de lo que el modelo reproduce
- `assistant.speaking`: Notificación de inicio de locución física en el sintetizador; sincroniza `statusText: 'Hablando...'` hacia PiP; aplica una estricta puerta Half-Duplex deteniendo inmediatamente `SpeechRecognition` si estuviera activo para erradicar cualquier eco acústico o auto-escucha por altavoces; en Setup retira el estado de carga (`loading`) en el Stepper en Step 1 y Step 2 (`READY_TO_REQUEST_MIC_STEPPER` -> `READY_TO_REQUEST_MIC` para activar "Permitir micrófono", y `READY_TO_CONTINUE_STEP3` para activar "Continuar" tras conceder micrófono), manteniendo `SpeechRecognition` apagado durante la locución del Paso 3 para que el modelo nunca se escuche a sí mismo pronunciar la frase de prueba, y manteniendo estrictamente bloqueado el botón de exploración en Step 3 mientras Nhiko pronuncia la confirmación de voz validada
- `assistant.spoken`: Notificación de locución finalizada; en modo exploración actualiza `statusText: 'Escuchando...'` y activa la escucha diferida (`assistant.listen`) tras culminar la locución de bienvenida de PiP (`pip_abierto`) previniendo retroalimentación acústica; en Setup asegura el estado interactivo activo idempotente (`READY_TO_REQUEST_MIC_STEPPER`, `READY_TO_CONTINUE_STEP3`, `VOICE_CHECK_LISTENING_STEPPER` o `READY_TO_EXPLORE`), manteniendo estrictamente `READY_TO_CONTINUE_STEP3` (botón "Continuar" habilitado) en el Paso 2 con micrófono concedido, y en el Paso 3, una vez que los altavoces quedan en silencio absoluto tras la instrucción oral de Nhiko, activa `VOICE_CHECK_LISTENING_STEPPER` -> `VOICE_CHECK_LISTENING` e inicia `SpeechRecognition` en silencio para escuchar exclusivamente la pronunciación humana del usuario; al concluir la locución de confirmación (`voz_validada`), activa `READY_TO_EXPLORE` habilitando el botón "Comenzar a explorar" únicamente cuando Nhiko ha terminado por completo de hablar
- `assistant.transcript`: Recibe chunks de transcripción de escucha activa desde Assistant en modo exploración y los transmite hacia `ExploreUca` (`transcriptChunk`) para renderizado dinámico en PiP
- `assistant.error`: Error emitido por Assistant; recupera el estado y desbloquea la interfaz de Setup
- `speech-recognition.chunk`: Recibe chunks de transcripción en tiempo real (`delta`, `text`, `isFinal`) durante la prueba de voz del Paso 3; realiza una validación progresiva estricta mediante `evaluateVoiceCheckMatch` sin subcadenas inversas ni saltos a tokens finales, exigiendo correspondencia semántica de los atributos clave («Hola Nhiko, busca un piso luminoso en el centro» con `busca`/`piso` + `luminoso` + `centro`) o avance progresivo validado (`matchedLen >= 38 && matchedContentCount >= 4`), rechazando monosílabos, ruido ambiental o detecciones parciales; al validarse, detiene el reconocimiento (`speech-recognition.stop`), completa el Stepper y transiciona a `SetupStatus.VOICE_CHECK_VALIDATED` con locución `voz_validada`; mientras tanto, proyecta en vivo la iluminación progresiva del texto en el párrafo de Setup vía `setup.update` (`VOICE_CHECK_LISTENING`)
- `speech-recognition.error`: Error emitido por SpeechRecognition durante la prueba de voz; previene bloqueos habilitando el avance a la exploración


## Step Orchestration & Centralized Assistant Controller
- **Punto Único de Verdad y Orquestación Centralizada de Assistant**: `PageAppUca` centraliza toda la interacción con `PagesAssistantUca` (`assistant.check-suitability`, `assistant.configure`, `assistant.download`, `assistant.prepare`, `assistant.think`). Las vistas (`OnboardingUca`, `SetupUca`, `ExploreUca`) son componentes de presentación puros que no conocen ni inervan a Assistant; simplemente renderizan el DOM y emiten sus acciones y eventos de interacción.
- **Custodia de la Máquina de Estados y Prompts Estructurados**: `PageAppUca` mantiene `buildStateMachine()` (`{ step1, step2, step3 }`) y `formatActionPrompt(action, context)` (aislando el bloque `ESTADO ACTUAL DE LOS PASOS:` exclusivamente para los pasos de Setup y emitiendo un bloque ligero `EVENTO DE VENTANA FLOTANTE:` en `pip_abierto`/`pip_cerrado` para no contaminar el KV-Cache de Explore), garantizando coherencia conversacional continua, directivas de primera persona humana cálida, y contratos de respuesta JSON `{"speech": "..."}` hacia Gemini Nano y Piper VITS. En el Paso 2 (`continue-step2` -> `continuar_paso2`), inyecta en el prompt y contexto estructurado (`thinkContext`) el listado de micrófonos detectados y el dispositivo predeterminado seleccionado (`defaultDevice`, `selectedDevice`, `availableDevices`, `devicesCount`), indicando la presencia del selector interactivo (`DeviceSelector`) y del botón "Permitir micrófono" para que Nhiko comunique con precisión qué dispositivo está preseleccionado por defecto e invite al usuario a cambiarlo o confirmar. Al cambiar de dispositivo en el selector (`setup.select-device`), `cambio_microfono` despacha una inferencia inmediata que confirma oralmente la selección específica.
- **Owner de Configuración de la Aplicación, Idiomas y Permisos de Hardware Media**: `AppUca` / `PageAppUca` es el único OWNER de la configuración operativa del asistente en la aplicación (`DEFAULT_ASSISTANT_CONFIG`: `policy: 'local-first'` cuando `__NHIKO_FIREBASE_ENABLED__` está activo vía `.env` o `'local-only'` en ausencia de configuración Firebase, `intent: 'fast'`), de los idiomas soportados (`SUPPORTED_LANGUAGES`: `['de', 'en', 'es', 'fr', 'ja']`, `DEFAULT_LANGUAGE`: `'es'`) y de la gestión de hardware multimedia a través de `PageMedia` (`@nhiko/capability-media`). Al arrancar el paso de setup (`onStartSetup`), emite `setup.render`, y al recibir `setup.rendered`, consulta compatibilidad con Assistant (`assistant.check-suitability`).
- **Dominio exclusivo de `PageAppUca`**: Orquestar de forma atómica y puramente reactiva los pasos de la aplicación en la pestaña (`onboarding` -> `setup` -> `explore`), con cero manipulación de DOM directa:
  - Al entrar en `step: 'onboarding'`, emite `onboarding.render`.
  - Al completar Onboarding (`onboarding.event`), transiciona a `step: 'setup'` y emite `setup.render`.
  - Al completar Setup (`setup.event` con `action: 'explore'`), transiciona a `step: 'explore'` persistiendo `nhiko.setup.completed`, sincronizando la escucha activa (`assistant.listen`) en Session Storage vía `Communication`, y emitiendo `explore.render`.
- **Persistencia de sesión y verificación de permisos al inicio**: `PageAppUca` almacena `nhiko.setup.completed` en `localStorage` y en Session Storage al alcanzar el estado listo. Al pulsar el icono de la extensión en la barra de herramientas o recargar la página, consulta `media.query` sin activar diálogos intrusivos: si el permiso de micrófono sigue `'granted'`, se monta directamente en la página de inicio/exploración (`step: 'explore'` -> `explore.render`); si el permiso fue revocado o está pendiente, retoma Setup directamente en el **Paso 2 (Acceso al micrófono)** (`resumeFromMicStep: true`, `stepModelDone: true`, `SetupStatus.MIC_STEPPER`, preparando Assistant en segundo plano hacia `continuar_paso2`).

## Emitted Signals
- `RuntimeSignalType.OPEN_PAGE` (`"runtime.open-page"`): Opens `app/pages/index.html` on first install / icon click
- `CommunicationSignalType.GET` (`"communication.get"`): Emitted in `onReady()` by Engine to request current persisted `browser.online` state
- `CommunicationSignalType.SET` (`"communication.set"`): Emitted by Engine/Page to persist `browser.online` state across execution scopes via Session Storage bridge
- `CommunicationSignalType.GET` (`"communication.get"`): Emitted in `PageAppUca` (`@onDispositionPresent('browser')`) to hydrate cached `'user-data.snapshot'` on page initialization
- `BrowserSignalType.DETECT` (`"browser.detect"`): Requests immediate browser snapshot in `onReady()`
- `onboarding.render`: Pulso para renderizar la bienvenida
- `setup.render`: Pulso para renderizar la configuración
- `setup.update`: Pulso para actualizar el estado visual de configuración
- `setup.mic-granted`: Pulso que notifica a Setup que el micrófono ha sido concedido por el navegador
- `setup.mic-denied`: Pulso que notifica a Setup que el micrófono ha sido denegado por el usuario o el navegador
- `explore.render`: Pulso para renderizar la página de exploración
- `explore.update`: Pulso para actualizar la página de exploración
- `assistant.check-suitability`: Consulta viabilidad de hardware a Assistant
- `assistant.configure`: Configura política e intención del asistente
- `assistant.download`: Inicia descarga del modelo de IA
- `assistant.prepare`: Precalienta el modelo con el esquema de pasos
- `assistant.think`: Solicita inferencia cognitiva en primera persona humana a Assistant

## Body Schema (`bodySchema`)
- **Engine**: `{ online?: boolean, browser?: BrowserContext, reason?: string, setupCompleted?: boolean }`
- **Pages**: `{ online?: boolean, browser?: BrowserContext, step?: 'onboarding' | 'setup' | 'ready' }`

## Core Architecture & Disposition (`@christian-marino-alvarez/uca-core@^0.1.5`)
- `Capability.updateDisposition(partial)`:
  - Método nativo heredado por todas las Capabilities y UCAs.
  - Actualiza de forma reactiva `disposition.aim.body` emitiendo `this.updateEvent`.
  - Reemplaza y elimina todas las implementaciones privadas redundantes de `updateBody`.
- `@onDispositionChanged<T = unknown>(key: string)` y `@onDispositionEqual<T = unknown>(key: string, value: T)`:
  - Exportados nativamente desde `@christian-marino-alvarez/uca-core`.
  - `@onDispositionChanged('online')` sincroniza `browser.online` hacia Session Storage vía Communication.
  - `@onDispositionEqual('reason', 'install')` reacciona a la instalación abriendo la página principal (`RuntimeSignalType.OPEN_PAGE`).
  - Permite cumplir de forma estricta la regla `1 handler = 1 pulse`: `handleInstalled` únicamente muta `reason` en `this.updateDisposition({ reason })`, delegando la emisión al método decorado.
  - `handleCommunicationChanged` actúa como enrutador síncrono para eventos a nivel de aplicación (`handleBrowserOnlineStorageChanged` con `@onStorageChanged(BrowserSignalType.ONLINE)` y `handleSetupCompletedChanged` con `@onStorageChanged('nhiko.setup.completed')`). La reactividad de comandos de navegación (`'navigation.call'`, `'navigation.result'`, `'navigation.event'`) y datos de usuario (`'user-data.call'`) fluye de forma directa y desacoplada a través de `Communication` sin intermediación de `AppUca`.
