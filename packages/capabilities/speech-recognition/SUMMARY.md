# SpeechRecognition (`@nhiko/capability-speech-recognition`)

- **Kind**: Capability (`Capability<SpeechRecognitionBody>`)
- **ID**: `speech-recognition` (Pages) / `offscreen-speech-recognition` (Offscreen)
- **Package**: `@nhiko/capability-speech-recognition`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/speech-recognition.mts`, `src/pages/index.mts`, `src/engine/offscreen.mts`
- **Scopes**: Pages / Engine Offscreen (`./pages`, `./engine/offscreen`, `./offscreen`, `./constants`, `./types`, `./schema`)
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.4`, `zod`
- **AIM**: Capturar voz mediante Web Speech API, emitiendo chunks de texto crudo y un ReadableStream con chunks de deltas de texto estable mediante el algoritmo de Google con filtro anti-eco acústico en stream en origen

## Scopes
- **`./pages` (`SpeechRecognition`)**: En ventanas o páginas visibles de la extensión.
- **`./engine/offscreen` / `./offscreen` (`OffscreenSpeechRecognition`)**: En documento Offscreen con permiso de medios.

## Signals
### Inputs
- **`speech-recognition.start`** (`handleStart`): Iniciar reconocimiento de voz con configuración opcional (`lang`, `continuous`, `interimResults`, `maxAlternatives`).
- **`speech-recognition.stop`** (`handleStop`): Detener reconocimiento de forma limpia y cerrar el stream tras confirmar pendientes.
- **`speech-recognition.abort`** (`handleAbort`): Cancelar reconocimiento inmediatamente y cerrar el stream.
- **`speech-recognition.feed-stream`** (`handleFeedStream`): Recibir `ReadableStream<string>` con el flujo de locución del asistente para acumulación progresiva y supresión continua de eco acústico en origen con 1 Handler = 1 Pulso.
- **`speech-recognition.feed-spoken`** (`handleFeedSpoken`): Alimentar frases pronunciadas por el asistente (`text`, `isSpeaking`, `durationMs`) para discriminación y supresión de autoescucha en el stream.

### Outputs
- **`speech-recognition.stream`**: Emite el `ReadableStream<TranscriptDelta>` purgado de eco mediante `createEchoFilterTransformStream`, entregando deltas estables generados mediante el algoritmo Local-Agreement de Google con campo `preview` en vivo canalizado directamente mediante el stream controller de cola (sin saturar el bus UCA con pulsos por chunk).
- **`speech-recognition.started`**: Notifica el inicio efectivo de la sesión de reconocimiento de voz.
- **`speech-recognition.stopped`**: Notifica la detención de la sesión de reconocimiento.
- **`speech-recognition.error`**: Notifica errores del motor de reconocimiento Web Speech API o falta de soporte.

## Algoritmo de Streaming Estable (Local-Agreement-2 + Sequence Alignment + Anchor Stabilization + Visual Interim Preview + Echo Cancellation Transform)
1. **Emisión Exclusiva de Deltas Novedosos & Live Preview vía Stream**: Se encolan deltas estables consolidados directamente en el `ReadableStream` en cuanto se confirman palabras, acompañados del campo `preview` con las palabras provisionales aún no consolidadas para proyección visual instantánea en la interfaz de usuario.
2. **Escucha Continua Siempre Activa (`continuous: true`)**: Reconocimiento de voz continuo persistente con rearmado automático en `onend` (150ms debounce) mediante sesión fresca ante silencios o desconexiones nativas de Chromium, garantizando que el micrófono siempre esté transcribiendo hasta que se invoque explícitamente `stop` o `abort`.
3. **Acumulación de Resultados e Indexación (`processedFinalIndex`)**: Procesa los resultados continuos (`event.results`) manteniendo el índice del último segmento finalizado para evitar re-lecturas o duplicaciones de frases ya confirmadas.
4. **Normalización Diacrítica y Fonética (`normalizeWord`)**: Normaliza a NFD eliminando acentos/diacríticos (`qué` -> `que`, `estás` -> `estas`) y equipara grafías variantes con `chr` y `ch` iniciales (`Christian`, `Cristian`, `Christián`, `Cristián` -> `cristian`), evitando que adiciones tardías de tildes o divergencias ortográficas del modelo acústico de Chromium rompan el acuerdo de prefijos.
5. **Estabilización de Prefijos Anclada (`computeNewlyStabilizedWords`)**: Busca el ancla de las palabras ya consolidadas en la hipótesis actual y evalúa el acuerdo local en las palabras no emitidas, previniendo que reescrituras retrospectivas de Chromium sobre palabras pasadas congelen la emisión de nuevas palabras en frases largas.
6. **Emisión de Baja Latencia (Zero-Choke LocalAgreement-2)**: En cuanto dos hipótesis consecutivas confirman palabras candidatas tras el ancla (`agreed > 0`), se emiten inmediatamente sin retener artificialmente palabras intermedias, eliminando el lag de 1.5-2 segundos y permitiendo un streaming fluido palabra a palabra al ritmo natural de la voz.
7. **Proyección Visual Instantánea (Zero-Latency Preview)**: Emite en cada frame de `onresult` las palabras que se están pronunciando activamente en `preview` para que la UI las dibuje en pantalla de inmediato sin esperar al detector de silencio de Chromium.
8. **Alineación Monótona en Confirmación Acústica y Desacoplamiento de Turno (`findCommittedWordsIndex` / `resolveRemainingFinalWords` / `commitFinalizedSegment`)**: Al recibir `isFinal: true` de Chromium para un bloque acústico, consolida las palabras pendientes en `accumulatedStableText` y las emite con `isFinal: false`, reprogramando el temporizador de silencio conversacional. Los segmentos acústicos de Chromium nunca fuerzan el cierre del turno del usuario, evitando cortes prematuros mientras formula frases largas o toma pausas para respirar.
9. **Endpointing Semántico Dinámico Conversacional (`SILENCE_DEBOUNCE_DEFAULT_MS = 1300`, `SILENCE_DEBOUNCE_SUSPENDED_MS = 2800`)**: Adapta de forma reactiva el debounce de silencio conversacional (`resolveAdaptiveSilenceDebounce`): si la frase termina en un conector o palabra de continuación suspendida ("que", "a", "de", "en", "para", "me", "te", "gustaria", "ayuda", etc.), otorga 2800ms para permitir pausas de formulación sin cortar oraciones a medias; en oraciones cerradas aplica 1300ms para garantizar una respuesta ágil y con baja latencia. El turno completo solo se sella y confirma (`isFinal: true`) cuando transcurre el silencio conversacional adaptado (`flushSilenceTurn`).
10. **TransformStream Anti-Eco en Origen Basado en Delta (`createEchoFilterTransformStream`)**: Encadenado mediante `pipeThrough` sobre el stream de deltas estables. Mantiene una ventana circular de frases pronunciadas por el asistente y descarta de forma instantánea cualquier delta o preview acústicamente reflejado por el altavoz evaluando exclusivamente el incremento novedoso (`chunk.delta`) con umbral de solapamiento estricto (>= 75%), evitando falsos positivos causados por el historial acumulado o por palabras funcionales comunes y garantizando que `speech-recognition.stream` entregue un canal depurado con la voz genuina del usuario.
