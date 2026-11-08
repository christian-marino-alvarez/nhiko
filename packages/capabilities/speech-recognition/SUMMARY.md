# SpeechRecognition (`@nhiko/capability-speech-recognition`)

- **Kind**: Capability (`Capability<SpeechRecognitionBody>`)
- **ID**: `speech-recognition` (Pages) / `offscreen-speech-recognition` (Offscreen)
- **Package**: `@nhiko/capability-speech-recognition`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/speech-recognition.mts`, `src/pages/index.mts`, `src/engine/offscreen.mts`
- **Scopes**: Pages / Engine Offscreen (`./pages`, `./engine/offscreen`, `./offscreen`, `./constants`, `./types`, `./schema`)
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.4`, `zod`
- **AIM**: Capturar voz mediante Web Speech API, emitiendo chunks de texto crudo y un ReadableStream con chunks de deltas de texto estable mediante el algoritmo de Google

## Scopes
- **`./pages` (`SpeechRecognition`)**: En ventanas o páginas visibles de la extensión.
- **`./engine/offscreen` / `./offscreen` (`OffscreenSpeechRecognition`)**: En documento Offscreen con permiso de medios.

## Signals
### Inputs
- **`speech-recognition.start`** (`handleStart`): Iniciar reconocimiento de voz con configuración opcional (`lang`, `continuous`, `interimResults`, `maxAlternatives`).
- **`speech-recognition.stop`** (`handleStop`): Detener reconocimiento de forma limpia y cerrar el stream tras confirmar pendientes.
- **`speech-recognition.abort`** (`handleAbort`): Cancelar reconocimiento inmediatamente y cerrar el stream.

### Outputs
- **`speech-recognition.chunk`**: Emite el chunk de texto crudo (`text`, `raw`, `isFinal`, `resultIndex`, `confidence`, `timestamp`) en cada evento de reconocimiento.
- **`speech-recognition.stream`**: Emite el `ReadableStream<TranscriptDelta>` que expide chunks de texto de deltas estable generados mediante el algoritmo Local-Agreement de Google.
- **`speech-recognition.started`**: Notifica el inicio efectivo de la sesión de reconocimiento de voz.
- **`speech-recognition.stopped`**: Notifica la detención de la sesión de reconocimiento.
- **`speech-recognition.error`**: Notifica errores del motor de reconocimiento Web Speech API o falta de soporte.

## Algoritmo de Google para Cadenas de Texto Estable (Local-Agreement)
1. **Acumulación de Resultados**: Procesa los resultados continuos (`event.results`) dividiendo segmentos confirmados (`isFinal`) y provisionales (`interim`).
2. **Estabilización de Prefijo por Acuerdo Local**: Compara hipótesis intermedias consecutivas calculando el prefijo de palabras idéntico entre hipótesis (`computeStableWordPrefix`).
3. **Límite de Palabra Completa**: Retiene la última palabra de la hipótesis provisional activa (`currWords.length - 1`) ya que se encuentra en pronunciación o decodificación fonética activa.
4. **Emisión de Deltas Estables en Stream**: Sólo las nuevas palabras estabilizadas que superan el puntero de confirmación previo se emiten como deltas incrementales en el `ReadableStream`.
5. **Confirmación Final**: Al recibir `isFinal: true` o al cerrarse el stream, cualquier palabra pendiente no emitida se confirma y expide como delta final.
