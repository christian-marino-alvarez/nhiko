# WebSpeech (`@nhiko/capability-web-speech`)

- **Kind**: Capability (`Capability<WebSpeechBody>`)
- **ID**: `offscreen-web-speech` (Offscreen)
- **Package**: `@nhiko/capability-web-speech`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/engine/offscreen.mts`
- **Scopes**: Engine Offscreen (`./engine/offscreen`, `./offscreen`, `./constants`, `./types`, `./schema`)
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.5`, `zod`
- **Invariants**: Estado runtime (`config`, voces seleccionadas, `activeUtterances`, watchdog, `AbortController`) encapsulado en `WeakMap<OffscreenWebSpeech, WebSpeechRuntime>` (cero campos de instancia), tipos Zod-first (`z.infer`), Single Return y `1 Handler = 1 Pulso`.
- **AIM**: Sintetizar voz hablada nativa mediante Web Speech API procesando streams de texto en tiempo real (`ReadableStream<string>`) mediante una canalización Web Streams con `TransformStream` y `WritableStream` directamente en la API de Offscreen (`engine/offscreen.mts`) sin helpers externos, extrayendo chunks reproducibles y seleccionando voces de alta calidad o restringidas a voces locales del sistema (`localOnly: true`) para garantizar cero tráfico hacia servidores remotos
- **Catalogs**: Ninguno

## Scopes
- **`./engine/offscreen` / `./offscreen` (`OffscreenWebSpeech`)**: Implementación directa y autónoma de la API Web Speech en el documento Offscreen con la razón `AUDIO_PLAYBACK` (ID: `offscreen-web-speech`).

## Signals
### Inputs
- **`web-speech.setup`** (`handleSetup`): Configuración de voz, idioma (`lang`), velocidad (`rate`), tono (`pitch`), volumen (`volume`), voz preferida (`preferredVoice`) y modo local (`localOnly`). Cuando `localOnly: true` está activo, descalifica voces de red (`!localService`) con fuerte penalización (-5000 pts) y filtra candidatos exclusivamente a voces locales del SO. Emite exactamente 1 pulso: `web-speech.setup-completed`.
- **`web-speech.stream`** (`handleStream`): Consume un `ReadableStream<string>` canalizándolo a través de `TransformStream<string, string>` (`createPhraseTransformStream`) y `WritableStream<string>` (`createSpeechWritableStream`). Ignora de forma segura streams ya bloqueados (`stream.locked`) antes de abortar `activeStreamAbortController` o canalizar, evitando abortar audio activo o emitir `web-speech.error`. Transforma deltas de texto en oraciones reproducibles y las reproduce secuencialmente con contrapresión nativa. Emite estrictamente 1 pulso al completar la locución íntegra del stream: `web-speech.spoken`.
- **`web-speech.speak`** (`handleSpeak`): Locución de texto discreto (`text`) con parámetros opcionales. Emite estrictamente 1 pulso al completar la locución: `web-speech.spoken`.
- **`web-speech.stop`** (`handleStop`): Cancela inmediatamente cualquier locución en curso y aborta la lectura del stream activo. Emite 1 pulso: `web-speech.stopped`.
- **`web-speech.pause`** (`handlePause`): Pausa temporalmente la síntesis de voz. Emite 1 pulso: `web-speech.paused`.
- **`web-speech.resume`** (`handleResume`): Reanuda la síntesis de voz pausada. Emite 1 pulso: `web-speech.resumed`.
- **`web-speech.voices`** (`handleVoices`): Consulta las voces disponibles del sistema clasificadas por orden de puntuación y calidad (respetando `localOnly`). Emite 1 pulso: `web-speech.voices.result`.
- **`web-speech.check-suitability`** (`handleCheckSuitability`): Comprueba la disponibilidad de la API Web Speech en el entorno y el recuento de voces disponibles y mejoradas. Emite 1 pulso: `web-speech.suitability`.

### Outputs
- **`web-speech.setup-completed`**: Notifica la compleción de la configuración indicando la voz seleccionada (`selectedVoice`), idioma y total de voces disponibles.
- **`web-speech.suitability`**: Reporte de compatibilidad del sistema y recuento de voces mejoradas.
- **`web-speech.voices.result`**: Listado clasificado de voces (`VoiceDescriptor[]`).
- **`web-speech.spoken`**: Notifica la finalización exitosa de la locución (`text`, `voice`, `lang`, `durationMs`, `timestamp`).
- **`web-speech.stopped`**: Notifica la detención forzada de la síntesis.
- **`web-speech.paused`**: Notifica la pausa de la síntesis.
- **`web-speech.resumed`**: Notifica la reanudación de la síntesis.
- **`web-speech.started`**: Declarado en catálogo para compatibilidad.
- **`web-speech.error`**: Notifica errores de síntesis, flujo o parámetros en caso de excepción en cualquier handler.

## Pipeline Web Streams (`TransformStream` + `WritableStream`)
1. **`createPhraseTransformStream()` (`TransformStream<string, string>`)**:
   - Acumula los fragmentos entrantes del `ReadableStream`.
   - Extrae oraciones completas delimitadas por `. `, `? `, `! `, `\n` o cláusulas intermedias (`, `, `; `, `: `) si se alcanza la longitud mínima (`MIN_PHRASE_LENGTH_CHARS = 24`).
   - Al cerrar el stream (`flush`), emite cualquier remanente final reproducible hacia la salida sin cortar oraciones.
2. **`createSpeechWritableStream()` (`WritableStream<string>`)**:
   - Consume cada oración reproducible secuencialmente invocando `await this.playPhrase(phrase)`.
   - Proporciona gestión nativa de contrapresión (*backpressure*), garantizando que una oración termine de reproducirse en el hardware de audio antes de demandar la siguiente al transform stream.
3. **Invariante 1 Handler = 1 Pulso**:
   - Ningún pulso se emite dentro del pipeline de streaming ni por cada chunk individual.
   - `handleStream` emite un único pulso unívoco `web-speech.spoken` tras completarse la locución total del stream.
4. **Sanitización de Texto para Voz (`sanitizeForSpeech`)**:
   - Previo a cada locución en `SpeechSynthesisUtterance`, limpia automáticamente emojis, formato Markdown (`*`, `**`, `#`, `` ` ``, `~`), texto incidental entre paréntesis `(...)`, corchetes, llaves y viñetas de lista sueltas, garantizando que el motor TTS pronuncie exclusivamente texto hablado natural sin tropezar con artefactos de formato.
