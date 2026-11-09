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
- **`speech-recognition.chunk`**: Emite exclusivamente el nuevo fragmento delta (`delta`, `text`, `accumulated`, `isFinal`, `timestamp`) únicamente cuando se estabilizan nuevas palabras o al confirmar segmento final (nunca el texto completo acumulado ni en eventos intermedios sin deltas nuevos).
- **`speech-recognition.stream`**: Emite el `ReadableStream<TranscriptDelta>` que expide chunks de texto de deltas estable generados mediante el algoritmo Local-Agreement de Google.
- **`speech-recognition.started`**: Notifica el inicio efectivo de la sesión de reconocimiento de voz.
- **`speech-recognition.stopped`**: Notifica la detención de la sesión de reconocimiento.
- **`speech-recognition.error`**: Notifica errores del motor de reconocimiento Web Speech API o falta de soporte.

## Algoritmo de Streaming Estable (Local-Agreement-2 + Sequence Alignment)
1. **Emisión Exclusiva de Deltas Novedosos**: Solo se produce emisión (tanto en el stream como en la señal `chunk`) si se estabilizan nuevas palabras que superen las palabras ya emitidas en el segmento. Si un evento intermedio no aporta palabras estabilizadas, no se realiza ningún disparo.
2. **Escucha Continua Siempre Activa (`continuous: true`)**: Reconocimiento de voz continuo persistente con rearmado automático en `onend` (150ms debounce) mediante sesión fresca ante silencios o desconexiones nativas de Chromium, garantizando que el micrófono siempre esté transcribiendo hasta que se invoque explícitamente `stop` o `abort`.
3. **Acumulación de Resultados e Indexación (`processedFinalIndex`)**: Procesa los resultados continuos (`event.results`) manteniendo el índice del último segmento finalizado para evitar re-lecturas o duplicaciones de frases ya confirmadas.
4. **Estabilización de Prefijo por Acuerdo Local (`computeStableWordPrefix`)**: Compara hipótesis intermedias consecutivas calculando el prefijo de palabras idéntico entre hipótesis (`LocalAgreement-2`).
5. **Límite de Palabra Completa**: Retiene la última palabra de la hipótesis provisional activa (`currWords.length - 1`) ya que se encuentra en pronunciación o decodificación fonética activa.
6. **Emisión Progresiva en Tiempo Real**: Emite deltas palabra a palabra en tiempo real en cuanto dos hipótesis consecutivas confirman el prefijo (`LocalAgreement-2`), sin esperar a que el usuario termine de hablar.
7. **Alineación Monótona en Confirmación Final (`findCommittedWordsIndex`)**: Al recibir `isFinal: true`, alinea las palabras ya emitidas (`committedInterimWords`) dentro de `finalWords` buscando su ancla de subsecuencia y emitiendo exclusivamente las palabras no emitidas que van tras el ancla (`finalWords.slice(matchedIndex + committedWords.length)`). Esto previene duplicaciones y garantiza que la suma de los deltas (`delta_1 + delta_2 + ...`) coincida exactamente con la frase completa sin repeticiones ni palabras truncadas.
