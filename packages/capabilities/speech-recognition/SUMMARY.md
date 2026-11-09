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
- **`speech-recognition.chunk`**: Emite el nuevo fragmento delta estable (`delta`, `text`, `accumulated`, `isFinal`, `timestamp`) junto con la hipótesis provisional inmediata (`preview`) para feedback visual en tiempo real sin latencia perceptible en interfaces de usuario.
- **`speech-recognition.stream`**: Emite el `ReadableStream<TranscriptDelta>` que expide chunks de texto de deltas estable generados mediante el algoritmo Local-Agreement de Google con campo `preview` en vivo.
- **`speech-recognition.started`**: Notifica el inicio efectivo de la sesión de reconocimiento de voz.
- **`speech-recognition.stopped`**: Notifica la detención de la sesión de reconocimiento.
- **`speech-recognition.error`**: Notifica errores del motor de reconocimiento Web Speech API o falta de soporte.

## Algoritmo de Streaming Estable (Local-Agreement-2 + Sequence Alignment + Anchor Stabilization + Visual Interim Preview)
1. **Emisión Exclusiva de Deltas Novedosos & Live Preview**: Se emiten deltas estables consolidados en cuanto se confirman palabras, acompañados del campo `preview` con las palabras provisionales aún no consolidadas para proyección visual instantánea en la interfaz de usuario.
2. **Escucha Continua Siempre Activa (`continuous: true`)**: Reconocimiento de voz continuo persistente con rearmado automático en `onend` (150ms debounce) mediante sesión fresca ante silencios o desconexiones nativas de Chromium, garantizando que el micrófono siempre esté transcribiendo hasta que se invoque explícitamente `stop` o `abort`.
3. **Acumulación de Resultados e Indexación (`processedFinalIndex`)**: Procesa los resultados continuos (`event.results`) manteniendo el índice del último segmento finalizado para evitar re-lecturas o duplicaciones de frases ya confirmadas.
4. **Normalización Diacrítica y Fonética (`normalizeWord`)**: Normaliza a NFD eliminando acentos/diacríticos (`qué` -> `que`, `estás` -> `estas`) y equipara grafías variantes con `chr` y `ch` iniciales (`Christian`, `Cristian`, `Christián`, `Cristián` -> `cristian`), evitando que adiciones tardías de tildes o divergencias ortográficas del modelo acústico de Chromium rompan el acuerdo de prefijos.
5. **Estabilización de Prefijos Anclada (`computeNewlyStabilizedWords`)**: Busca el ancla de las palabras ya consolidadas en la hipótesis actual y evalúa el acuerdo local en las palabras no emitidas, previniendo que reescrituras retrospectivas de Chromium sobre palabras pasadas congelen la emisión de nuevas palabras en frases largas.
6. **Emisión de Baja Latencia (Zero-Choke LocalAgreement-2)**: En cuanto dos hipótesis consecutivas confirman palabras candidatas tras el ancla (`agreed > 0`), se emiten inmediatamente sin retener artificialmente palabras intermedias, eliminando el lag de 1.5-2 segundos y permitiendo un streaming fluido palabra a palabra al ritmo natural de la voz.
7. **Proyección Visual Instantánea (Zero-Latency Preview)**: Emite en cada frame de `onresult` las palabras que se están pronunciando activamente en `preview` para que la UI las dibuje en pantalla de inmediato sin esperar al detector de silencio de Chromium.
8. **Alineación Monótona en Confirmación Final y Deduplicación (`findCommittedWordsIndex` / `resolveRemainingFinalWords` / `lastFinalizedTranscript`)**: Al recibir `isFinal: true` de Chromium, alinea las palabras ya emitidas (`committedInterimWords`) dentro de `finalWords` buscando su ancla de subsecuencia y emitiendo exclusivamente las palabras no emitidas que van tras el ancla (`finalWords.slice(matchedIndex + committedWords.length)`). Si el segmento final coincide con un turno ya sellado anticipadamente por el temporizador de silencio (`lastFinalizedTranscript`), se ignora como duplicado evitando respuestas dobles. Esto previene duplicaciones y garantiza que la suma de los deltas (`delta_1 + delta_2 + ...`) coincida exactamente con la frase completa sin repeticiones ni palabras truncadas.
9. **Temporizador de Silencio Activo de Baja Latencia (`SILENCE_DEBOUNCE_MS = 1400`)**: Para permitir pausas naturales al hablar sin cortar prematuramente oraciones a medias (lo que provocaría prompts incompletos y respuestas múltiples en cola), programa un temporizador de 1400ms tras cada emisión de palabras o preview provisional. Si transcurren 1400ms sin nuevas palabras, se sella y confirma el turno (`isFinal: true`) de forma anticipada.
