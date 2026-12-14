# Voice UCA (`@nhiko/uca-voice`)

- **Kind**: UCA (`Uca<VoiceBody>`)
- **ID**: `voice` (Pages) / `offscreen-voice` (Offscreen)
- **Package**: `@nhiko/uca-voice`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/engine/offscreen.mts`, `src/pages/index.mts`
- **Scopes**: Engine Offscreen / Pages (`./engine/offscreen`, `./offscreen`, `./pages`, `./constants`, `./types`, `./schema`)
- **Catalogs**:
  - `OffscreenPiper` (`@nhiko/capability-piper` en Offscreen)
  - `OffscreenWebSpeech` (`@nhiko/capability-web-speech` en Offscreen)
  - `PagesWebSpeech` (`@nhiko/capability-web-speech` en Pages)
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.5`, `@nhiko/capability-piper@*`, `@nhiko/capability-web-speech@*`, `zod`
- **AIM**: Orquestador cognitivo de síntesis de voz que desacopla drivers de audio, priorizando el motor neuronal Piper VITS en WASM con modelo propio empaquetado de Nhiko (`nhiko-r.onnx`, 100% local, cero backend ni llamadas de red), con fallback automático a Web Speech restringido estrictamente a voces locales (`localOnly: true`) si Piper no está disponible

## Drivers Soportados
- `VoiceDriver.PIPER` (`'piper'`): Driver principal por defecto en Offscreen mediante Piper VITS neural acelerado por WASM SIMD y modelo empaquetado `nhiko-r.onnx`.
- `VoiceDriver.WEB_SPEECH` (`'web-speech'`): Driver de respaldo en Offscreen (con `localOnly: true`) y driver primario en Pages (donde no existe contexto de audio offscreen).

## Scopes
- **`./engine/offscreen` / `./offscreen` (`OffscreenVoiceUca`)**: Orquestador en el documento Offscreen (ID: `'offscreen-voice'`).
- **`./pages` (`PagesVoiceUca`)**: Orquestador en páginas visibles (ID: `'voice'`).

## Signals
### Inputs (Comandos desde Assistant / Sistema)
- **`voice.setup`** (`handleSetup`): Configuración de driver, idioma (`lang`), velocidad (`rate`), tono (`pitch`), volumen (`volume`) y voz preferida (`preferredVoice`). Despacha al driver activo (`piper.prepare` o `web-speech.setup`).
- **`voice.stream`** (`handleStream`): Recibe un `ReadableStream<string>` y lo canaliza hacia el driver configurado (`piper.stream` o `web-speech.stream`).
- **`voice.speak`** (`handleSpeak`): Locución de texto discreto a través del driver activo (canalizado transparentemente como stream unitario hacia `piper.stream` o hacia `web-speech.speak`).
- **`voice.stop`** (`handleStop`): Detiene la locución activa en el driver activo.
- **`voice.pause`** (`handlePause`): Pausa la reproducción en el driver activo.
- **`voice.resume`** (`handleResume`): Reanuda la reproducción en el driver activo.
- **`voice.check-suitability`** (`handleCheckSuitability`): Comprueba compatibilidad WASM SIMD / AudioContext con Piper y disponibilidad de Web Speech.

### Outputs (Hacia Assistant / Bus UCA)
- **`voice.setup-completed`**: Notificación de setup completado con detalles de la voz seleccionada y el driver activo.
- **`voice.speaking`**: Notificación de inicio de reproducción física de audio en DAC/altavoces.
- **`voice.spoken`**: Notificación de fin de locución emitida tras completarse la reproducción del stream o texto.
- **`voice.stopped`**: Notificación de reproducción detenida.
- **`voice.paused`**: Notificación de reproducción pausada.
- **`voice.resumed`**: Notificación de reproducción reanudada.
- **`voice.suitability`**: Reporte de compatibilidad y soporte del driver de voz.
- **`voice.error`**: Notificación de errores del driver o del pipeline de voz.

## Invariante 1 Handler = 1 Pulso, Single Return y Estado `speaking`
- Cada handler comanda estrictamente un pulso hacia el driver catalogado o muta `disposition` delegando en reactores `@onDisposition*` sin `return;` anticipados.
- `handlePiperSpeaking` muta `{ speaking: true, paused: false, pendingSpeakingPayload: { timestamp } }` (disparando `@onDispositionPresent('pendingSpeakingPayload')` -> `voice.speaking` incluso cuando una nueva locución solapa e interrumpe la anterior sin `piper.spoken`/`piper.stopped`), mientras `handlePiperSpoken`, `handleDriverSpoken`, `handleDriverStopped`, `handlePiperError`, `handleDriverError` y `handlePiperSuitability` aplican `buildClearedPendingSlotsPatch()` (`pendingSpeakingPayload: null`, `lastSpoken: null`, `lastStopped: null`, `lastDriverError: null`) en la base de sus actualizaciones de disposición y emiten mediante `@onDispositionPresent` sobre dichos slots nullable (`lastSpoken`, `lastStopped`, `lastDriverError`) para que los slots transitorios de salida nunca persistan indefinidamente en `Voice.body` ni se supriman pulsos repetidos. Todos los handlers mantienen `1 Handler = 1 Pulso` (`multiPulse: 0`).
- Si Piper arroja un error (`piper.error`), `handlePiperError` actualiza la disposición (`speaking: false, driver: VoiceDriver.WEB_SPEECH, lastDriverError`) y el decorador `@onDispositionEqual('driver', VoiceDriver.WEB_SPEECH)` conmuta y reconfigura Web Speech con `localOnly: true`, mientras `@onDispositionPresent('lastDriverError')` emite `voice.error`.
