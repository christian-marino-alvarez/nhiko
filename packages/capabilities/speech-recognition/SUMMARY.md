# SpeechRecognition (`@nhiko/capability-speech-recognition`)

- **Kind**: Capability (`Capability<SpeechRecognitionBody>`)
- **ID**: `speech-recognition` (Pages) / `offscreen-speech-recognition` (Offscreen)
- **Package**: `@nhiko/capability-speech-recognition`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/speech-recognition.mts`, `src/pages/index.mts`, `src/engine/offscreen.mts`
- **Scopes**: Pages / Engine Offscreen (`./pages`, `./engine/offscreen`, `./offscreen`, `./constants`, `./types`, `./schema`)
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.4`, `zod`
- **AIM**: Capturar voz mediante Web Speech API, emitiendo un ReadableStream de deltas estables mediante un pipeline de streams (segmentos Google → cancelación de eco → acumulador de turno) con barge-in señalizado dentro del propio stream

## Scopes
- **`./pages` (`SpeechRecognition`)**: En ventanas o páginas visibles de la extensión.
- **`./engine/offscreen` / `./offscreen` (`OffscreenSpeechRecognition`)**: En documento Offscreen con permiso de medios.

## Signals
### Inputs
- **`speech-recognition.start`** (`handleStart`): Iniciar reconocimiento de voz con configuración opcional (`lang`, `continuous`, `interimResults`, `maxAlternatives`). Asegura y ceba el hardware de micrófono adquiriendo un `MediaStream` activo (`navigator.mediaDevices.getUserMedia`) en el contexto del documento (indispensable en Chromium Offscreen con razón `USER_MEDIA` para que el servicio de reconocimiento de audio reciba el flujo de hardware) antes de iniciar `recognizer.start()`.
- **`speech-recognition.stop`** (`handleStop`): Detener reconocimiento de forma limpia, liberar las pistas de `MediaStream` del micrófono y cerrar el stream tras confirmar pendientes.
- **`speech-recognition.abort`** (`handleAbort`): Cancelar reconocimiento inmediatamente, liberar las pistas de micrófono y cerrar el stream.
- **`speech-recognition.feed-stream`** (`handleFeedStream`): Recibir `ReadableStream<string>` con el flujo de locución del asistente para acumulación progresiva y supresión continua de eco acústico en origen con 1 Handler = 1 Pulso. Marca el TTS como activo en `EchoCancelTransformer`; el EOF del stream de tokens NO lo desactiva (la locución física continúa después).
- **`speech-recognition.feed-spoken`** (`handleFeedSpoken`): Alimentar frases pronunciadas por el asistente (`text`, `isSpeaking`, `durationMs`) para discriminación y supresión de autoescucha en el stream. `{ isSpeaking: false }` es la única vía (junto al barge-in) que da el TTS por terminado; el Assistant la emite tras `voice.spoken` / `voice.error`.

### Outputs
- **`speech-recognition.stream`**: Emite el `ReadableStream<TranscriptDelta>` (`{ delta, accumulated, preview?, isFinal, bargeIn?, timestamp }`) resultante del pipeline de streams. `bargeIn: true` indica voz del usuario (tras cancelación de eco) con el TTS activo: el consumidor debe detener la locución. No existe señal de barge-in separada: todo viaja por el stream.
- **`speech-recognition.started`**: Notifica el inicio efectivo de la sesión de reconocimiento de voz.
- **`speech-recognition.stopped`**: Notifica la detención de la sesión de reconocimiento.
- **`speech-recognition.error`**: Notifica errores del motor de reconocimiento Web Speech API o falta de soporte.

## Pipeline de Streams (eventos → segmentos → eco → turnos)
`onresult` encola un `RecognitionEvent` (snapshot de `event.results`) en un `ReadableStream` fuente; el reinicio de sesión encola `reset` y `abort`/error fatal encolan `discard`. La fuente se encadena con `pipeThrough` a tres `Transformer` (definidos en `speech-recognition.mts`, sin archivos auxiliares):

1. **`SegmentTransformer`** (algoritmo canónico de Google): un único recorrido de `results` desde `processedFinalIndex` separando segmento final nuevo e hipótesis provisional. `reset` reinicia el índice.
2. **`EchoCancelTransformer`** (instancia persistente, alimentada por `feed-stream` / `feed-spoken`):
   - **Prefijo consumido por posición y deduplicación de turno tardío**: elimina las palabras iniciales de la hipótesis en vuelo ya contabilizadas — selladas en un turno por silencio (el final tardío de Chromium no es voz nueva ni puede disparar un falso barge-in sobre la respuesta en curso) o detectadas como eco al inicio del segmento mientras `isEchoActive` está activo (impidiendo que el eco acumulado en `event.results[i]` reviva al expirar `SPEECH_COOLDOWN_MS = 600ms` o en el `isFinal` tardío de Chromium). `consumeInFlightHypothesis` registra el texto sellado para que `detectBargeIn` descarte cualquier repetición tardía de Chromium mientras el asistente empieza a hablar.
   - **Vocabulario TTS**: mientras el TTS está activo (o `SPEECH_COOLDOWN_MS = 600ms` tras `voice.spoken`, salvo tras barge-in) elimina cada palabra pronunciada por el asistente. La última palabra de una hipótesis provisional (aún en decodificación: "por" → "portu" → "portugalete") se considera eco si es prefijo de alguna palabra del TTS, evitando barge-ins falsos por palabras parciales.
   - **Barge-in robusto y discriminación léxica de comandos**: durante la locución del TTS (`isAssistantSpeaking`), `bargeIn: true` se activa únicamente ante un comando intencional explícito de interrupción (`para`, `parate`, `espera`, `esperate`, `stop`, `alto`, `callate`, `calla`, `silencio`, `basta`, `corta`) o una frase sustancial de al menos 3 palabras completas que NO pertenezcan al vocabulario activo del TTS (`!ttsWords.has(word)`). Esto previene que frases del propio asistente (como "me quedo a la espera") disparen un barge-in accidental al reconocer la palabra "espera".
   - **Supresión total de residuo acústico en altavoces**: si el asistente está hablando o en ventana de enfriamiento y no se confirma un barge-in genuino, tanto `effectiveFinal` como `effectiveInterim` se neutralizan a cadena vacía y se resetea el buffer de acumulación en `TurnAccumulatorTransformer` para impedir cualquier filtración o autoescucha al reanudar la inferencia.
   - El fin del stream de tokens (`feed-stream` EOF) NO termina el TTS; sólo `feed-spoken { isSpeaking: false }` o el barge-in legítimo.
3. **`TurnAccumulatorTransformer`** (uno por stream): buffer estable, `preview` en vivo, deduplicación de finales ya sellados, promoción del preview al buffer cuando Chromium re-decodifica un final que queda vacío tras la limpieza (las palabras promovidas se eliminan del inicio de la siguiente hipótesis para no duplicarlas), endpointing por silencio (850ms tras final acústico / 1800ms en interim, ajustado por el Worker semántico ONNX vía `applyDebounceRecommendation`) y `flush()` del turno pendiente al cerrar la fuente (`stop`). El flag `bargeIn` viaja en el primer delta emitido para ese evento.

**Escucha continua**: `continuous: true` con rearmado automático en `onend` (150ms) mediante sesión fresca; el turno en curso se conserva a través del `reset`.

**Endpointing semántico (`app/offscreen/workers/semantic-turn.worker.js`)**: cláusula cerrada → 400–600ms; conectores suspensivos → 2800ms.
