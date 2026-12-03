# SpeechRecognition (`@nhiko/capability-speech-recognition`)

- **Kind**: Capability (`Capability<SpeechRecognitionBody>`)
- **ID**: `speech-recognition` (Pages) / `offscreen-speech-recognition` (Offscreen)
- **Package**: `@nhiko/capability-speech-recognition`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/helpers.mts`, `src/speech-recognition.mts`, `src/engine/offscreen.mts`
- **Scopes**: Engine Offscreen (`./engine/offscreen`, `./offscreen`, `./constants`, `./types`, `./schema`)
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.5`, `zod`
- **Invariants**: Estado runtime del reconocedor nativo, timers y stream encapsulado en `WeakMap<SpeechRecognition, SpeechRecognitionRuntime>` (cero campos de instancia en la Capability), Single Return y `1 Handler = 1 Pulso`.
- **AIM**: Encapsular exclusivamente la API nativa del navegador `SpeechRecognition` / `webkitSpeechRecognition`, emitiendo un `ReadableStream<SpeechRecognitionSegmentEvent>` canónico (algoritmo de Google con unión segura por espacios entre segmentos contiguos en `SegmentTransformer`) con rearmado continuo automático (`RESTART_BACKOFF_MS = 40 ms`), watchdog de `onaudiostart` (`1800 ms`), soporte de `skipMicProbe` cuando `SileroVad` ya retiene el micrófono y soporte de `suspend` / `resume` (incluyendo reciclaje forzado `force: true`) sin cerrar el stream

## Signals
### Inputs
- **`speech-recognition.start`** (`handleStart`): Inicia `webkitSpeechRecognition` (omitiendo `getUserMedia` redundante si `skipMicProbe: true`), arma watchdog de `onaudiostart` y emite 1 pulso: `speech-recognition.stream` (o `speech-recognition.error` si la API no está soportada).
- **`speech-recognition.stop`** (`handleStop`): Detiene limpiamente el reconocedor y cierra el `ReadableStream`. Emite 1 pulso: `speech-recognition.stopped`.
- **`speech-recognition.abort`** (`handleAbort`): Aborta inmediatamente el reconocedor, encola `discard` y cierra el stream. Emite 1 pulso: `speech-recognition.stopped`.
- **`speech-recognition.suspend`** (`handleSuspend`): Desacopla y aborta la instancia activa de `webkitSpeechRecognition` preservando el `ReadableStream` abierto (encola `reset`). Emite 1 pulso: `speech-recognition.suspended`.
- **`speech-recognition.resume`** (`handleResume`): Rearma una instancia fresca de `webkitSpeechRecognition` sobre el mismo `ReadableStream` abierto (tanto al salir de `suspend` como en reciclaje forzado `{ force: true, reason }` desde el watchdog de `HearingUca`, con margen mínimo de asentamiento post-`abort`). Emite 1 pulso: `speech-recognition.resumed`.

### Outputs
- **`speech-recognition.stream`**: Emite `{ stream: ReadableStream<SpeechRecognitionSegmentEvent>, lang }`.
- **`speech-recognition.chunk`**, **`speech-recognition.started`**, **`speech-recognition.stopped`**, **`speech-recognition.suspended`**, **`speech-recognition.resumed`**, **`speech-recognition.error`**.
