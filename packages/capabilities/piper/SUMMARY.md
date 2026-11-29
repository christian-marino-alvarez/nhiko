# Piper (`@nhiko/capability-piper`)

- **Kind**: Capability (`Capability<PiperBody>`)
- **ID**: `piper`
- **Package**: `@nhiko/capability-piper`
- **Source Files**: [constants.mts](file:///Users/milos/Documents/workspace/nhiko/packages/capabilities/piper/src/constants.mts), [schema.mts](file:///Users/milos/Documents/workspace/nhiko/packages/capabilities/piper/src/schema.mts), [types.mts](file:///Users/milos/Documents/workspace/nhiko/packages/capabilities/piper/src/types.mts), [base.mts](file:///Users/milos/Documents/workspace/nhiko/packages/capabilities/piper/src/base.mts), [phrase-stream.mts](file:///Users/milos/Documents/workspace/nhiko/packages/capabilities/piper/src/phrase-stream.mts), [pcm-postprocess.mts](file:///Users/milos/Documents/workspace/nhiko/packages/capabilities/piper/src/pcm-postprocess.mts), `src/engine/offscreen.mts`, `app/offscreen/workers/piper-vits.worker.mts`, `src/vendor/ort-wasm.mjs`, `src/vendor/piper-phonemize.mjs`
- **Scopes**: Offscreen (`./engine/offscreen`, `./constants`, `./types`, `./schema`, `./phrase-stream`, `./pcm-postprocess`)
- **AIM**: Sintetizar voz neural en tiempo real a 22.05 kHz mediante Piper VITS ONNX acelerado con WASM SIMD ejecutado fuera del hilo principal en un Web Worker dedicado (`app/offscreen/workers/piper-vits.worker.js`, con transferencia zero-copy de `ArrayBuffer` PCM, cancelación por generación ante barge-in y carga paralela con `piper_phonemize`) con el modelo de voz propio de Nhiko (`nhiko-medium.onnx`), entrada en streaming mediante `TransformStream` y prefetch concurrente sin llamadas de red externas
- **Catalogs**: Ninguno

## Signal Contract (`SignalType`)
- `SignalType.CHECK_SUITABILITY` = `"piper.check-suitability"`
- `SignalType.PRELOAD` = `"piper.preload"`
- `SignalType.CREATE_SESSION` = `"piper.create-session"`
- `SignalType.WARM` = `"piper.warm"`
- `SignalType.PREPARE` = `"piper.prepare"`
- `SignalType.VOICES` = `"piper.voices"`
- `SignalType.LANGUAGES` = `"piper.languages"`
- `SignalType.STREAM` = `"piper.stream"`
- `SignalType.STOP` = `"piper.stop"`
- `SignalType.PAUSE` = `"piper.pause"`
- `SignalType.RESUME` = `"piper.resume"`
- `SignalType.SUITABILITY` = `"piper.suitability"`
- `SignalType.PRELOADED` = `"piper.preloaded"`
- `SignalType.SESSION_CREATED` = `"piper.session-created"`
- `SignalType.WARMED` = `"piper.warmed"`
- `SignalType.READY` = `"piper.ready"`
- `SignalType.VOICES_RESULT` = `"piper.voices.result"`
- `SignalType.LANGUAGES_RESULT` = `"piper.languages.result"`
- `SignalType.SPEAKING` = `"piper.speaking"`
- `SignalType.SPOKEN` = `"piper.spoken"`
- `SignalType.STOPPED` = `"piper.stopped"`
- `SignalType.PAUSED` = `"piper.paused"`
- `SignalType.RESUMED` = `"piper.resumed"`
- `SignalType.ERROR` = `"piper.error"`

## Disposition Inputs (`inputs`)
- `piper.check-suitability`: Validar soporte de WebAssembly SIMD y AudioContext en Offscreen. Emite 1 pulso: `piper.suitability`.
- `piper.preload`: Precargar runtimes WebAssembly (`piper_phonemize.wasm`, `ort-wasm-simd.wasm`) y datos de fonemas desde activos locales empaquetados (`dist/vendor/piper/`). Emite 1 pulso: `piper.preloaded`.
- `piper.create-session`: Crear sesión de inferencia ONNX para el modelo de voz empaquetado (`nhiko.onnx`). Emite 1 pulso: `piper.session-created`.
- `piper.warm`: Precalentar kernels de inferencia ONNX con un pase JIT silencioso. Emite 1 pulso: `piper.warmed`.
- `piper.prepare`: Orquestador de alto nivel que asegura preload + sesión ONNX + calentamiento JIT. Emite 1 pulso: `piper.ready`.
- `piper.voices`: Consultar catálogo de voces neuronales locales. Emite 1 pulso: `piper.voices.result`.
- `piper.languages`: Consultar idiomas soportados por Piper (`es-ES`, `en-US`). Emite 1 pulso: `piper.languages.result`.
- `piper.stream`: Canalizar `ReadableStream<string>` mediante `TransformStream` (`createPhraseTransformStream()`) con segmentación prosódica adaptativa y callbacks de primer chunk/frase, prefetch concurrente real en `prefetchTransform` y reproducción continua sin huecos (*gapless scheduling*) mediante programación precisa en reloj de hardware (`AudioContext.currentTime` sin requerir `AudioWorklet`), ventana de lookahead con contrapresión nativa y telemetría de 3 métricas críticas (`firstChunkToSpeechMs` latencia inicial Gemini->habla, `interSegmentGapsMs` silencio entre segmentos consecutivos con 0 ms garantizados en prefetch listo, y `interruptionLatencyMs` tiempo de detención vocal). Emite `piper.speaking` en el instante exacto en que el primer segmento de audio se programa en DAC para reproducción física, y `piper.spoken` con `metrics` al completar la locución total.
- `piper.stop`: Detener reproducción activa, silenciar instantáneamente (`< 1 ms` vía `MasterGainNode.gain.setValueAtTime(0)` y cancelación síncrona de `activeSources`), abortar prefetch/stream en curso y calcular latencia de interrupción (`interruptionLatencyMs`). Emite 1 pulso: `piper.stopped` con `metrics`.
- `piper.pause`: Pausar reproducción activa de AudioContext. Emite 1 pulso: `piper.paused`.
- `piper.resume`: Reanudar reproducción pausada. Emite 1 pulso: `piper.resumed`.

## Model & Local Assets
- **Modelo Local Empaquetado**: `nhiko-medium.onnx` (~61 MB) + `nhiko-medium.onnx.json` (VITS Medium 300 épocas / 14.400 pasos fine-tuneado con la voz Nhiko generada con Gemini TTS, manteniendo `nhiko.onnx` como respaldo histórico).
- **Runtimes WASM Empaquetados**: `piper_phonemize.wasm` (620 KB) + `piper_phonemize.data` (17 MB) + ORT WASM SIMD en `dist/vendor/piper/` y `dist/vendor/ort/`.
- **Cero Dependencias de Red**: Se resuelven mediante `chrome.runtime.getURL('vendor/piper/...')` o paths locales del bundle. Cero peticiones de red para la síntesis de voz.
- **Hablante**: Single Speaker mono-hablante (`sid` omitido automáticamente).
- **Escalas VITS, Lista Blanca Fonética Anti-Acento Extranjero y Cadena Acústica Barítono**: Calibradas empíricamente inspeccionando la tabla de embeddings `enc_p.emb.weight` (`[256, 192]`) de `nhiko-medium.onnx` y los WAV originales `voice_phaeni8ms2tg` ($F_0 = 75\text{--}135\text{ Hz}$):
  - **Escalas anti-vibrato / articulación limpia, perfiles prosódicos dinámicos y estabilización de micro-oraciones**: base `noise_scale: 0.52` (timbre barítono limpio sin grano metálico HiFi-GAN y vibrantes `ɾ`/`r` nítidas), `length_scale: 1.03`, `noise_w: 0.62` para declarativas normales (`>= 42` IDs); perfiles adaptativos por frase (`resolvePhraseVitsScales`: preguntas `¿...?` en `0.50 / 0.99 / 0.68` más ágiles/expresivas, y frases con precios/cifras en `0.50 / 1.07 / 0.58` más pausadas y nítidas); pausas respiratorias diferenciadas en reloj de `AudioContext` (`resolveInterPhrasePauseSec`: `0 ms` en primer segmento para cero TTFA extra, `95 ms` tras coma/cláusula, `210 ms` tras punto y `250 ms` antes de preguntas); y escalas adaptativas `shortNoiseScale: 0.44`, `shortLengthScale: 1.28`, `shortNoiseW: 0.48` más frontera léxica inicial `[3, 0]` y *pre-roll* mínimo garantizado de `45 ms` (`ensureLeadingPreRoll`) cuando la locución completa del turno es una frase corta aislada (`< 42` IDs).
  - **Blindaje fonético y arquitectura multi-idioma escalable**:
    - **Resolución dinámica de puntuación (`resolveModelPunctuation`)**: Lee `comma`, `period`, `question`, `space`, `bos` y `eos` directamente desde `config.phoneme_id_map` del modelo ONNX cargado, eliminando cualquier token numérico fijo en el código.
    - **Adaptadores de texto por idioma (`LocaleTextAdapter` & `resolveLocaleTextAdapter`)**: Desacopla la limpieza léxica (monedas, abreviaturas, unidades como `€`/`$`, `€/m²`, `m²`/`sqft`, `hab.`/`br.`, apócope numérica castellana ante `mil`/`millón` como `uno mil`→`un mil` y `veintiuno mil`→`veintiún mil`, siglas inmobiliarias/financieras como `CYPE`→`Cipe`, `AEDAS`→`Aedas`, `ITE`, `CIE`, `ITP`, `AJD`, `BCE`, `AHE`, `INE`, `MIVAU`, préstamos inmobiliarios frecuentes para `espeak-ng` como `Homes`→`Joms`, `parking`→`parquin`, `online`→`onlain`, `living`→`livin`, `hall`→`jol`, `suite`→`suit`, `coworking`→`coworquin`, `open space`→`open espéis`, `Google`→`Guguel`, más restauración de tildes esdrújulas frecuentes en español como `euríbor`, `crédito`, `préstamo`, `póliza`, `micrófono`, `teléfono`, `ático`, `sótano`, `dúplex`, `código`, `número`, `página`, `búsqueda`, `kilómetro`, `centímetro`) y artefactos coloquiales en adaptadores extensibles por código ISO (`es`, `en`, `fr`, `de`), delegando desde `sanitizeForSpeech(text, lang)` e incluyendo `restoreSpanishOpeningQuestionMarks()` para restaurar signos `¿` omitidos en preguntas castellanas antes de `espeak-ng`. Limpieza de muletillas protegida con lookahead negativo Unicode (`(?!\p{L})` con flag `u`), evitando truncamientos accidentales de palabras legítimas (ej. "Ahora" por "ah", "Ahead", "Achten").
    - **Segmentación prosódica de baja latencia (`FIRST_PHRASE_CLAUSE_MIN_CHARS = 28`, `FIRST_PHRASE_MAX_CHARS = 92`, `MIN_PHRASE_LENGTH_CHARS = 110`, `MAX_PHRASE_LENGTH_CHARS = 175`, `MIN_FIRST_PHRASE_TAIL_CHARS = 18`) y sellado en `flush()`**: Acota la primera frase respetando oraciones completas ya cerradas en puntuación terminal (`TERMINAL_SENTENCE_END` dentro de `maxSentenceCut = 128` en primera frase / `175` en posteriores) sin fragmentarlas antes de `flush()`, cayendo a la coma sintáctica ante oraciones largas en `voice.speak` y aplicando en límites sin puntuación retroceso recursivo sobre cadenas de palabras átonas (`a tu`, `de la`, posesivos, demostrativos, artículos, preposiciones, números) más guarda de cola mínima (`18` chars) para evitar colas huérfanas de una sola palabra y signos abiertos `¿...?`.
    - **Ejecución VITS en Web Worker dedicado (`app/offscreen/workers/piper-vits.worker.mts`)**: Saca la carga del modelo `nhiko-medium.onnx` (61 MB), la inferencia síncrona `session.run()` y el post-procesado PCM (`pcm-postprocess.mts`) del hilo principal de Offscreen (`ort.env.wasm.numThreads = 1`, `proxy = false`), transfiriendo el `Float32Array.buffer` sin copias (`Transferable`), solapando `preloadRuntimes` + `loadVoiceSession` en paralelo y descartando en 0 ms frases encoladas obsoletas al cambiar de generación por barge-in (`cancel`).
    - **Hook fonético modular en descriptor (`NeuralVoiceDescriptor.postProcessPhonemeIds`)**: Permite que modelos específicos (como el español `nhiko-medium`) apliquen remapeo de alófonos y lista blanca de 38 IDs entrenados más sinalefa homosilábica segura (protegiendo conjunciones/preposiciones monosílabas como `"o"`, `"a"`, `"e"` para no borrar `"centro o te..."`) en `sanitizeSpanishPhonemeIds()`, preservando estrictamente la alternancia nativa `[fonema, 0]` de VITS sin geminación artificial fuera de distribución sobre `ɾ`/`r`/`l`.
    - **Puente prosódico universal en streaming (`bridgeLeadingMicroSentences` & `mergeShortSentencePhonemeBlocks`)**: Enlaza aperturas cortas de 1–3 palabras (`< 42` IDs fonéticos seguidas de otra oración) mediante la coma prosódica nativa del modelo en cualquier idioma, evitando tensores huérfanos fuera de distribución.
  - **Reciclaje automático del heap WASM (`MAX_PHONEMIZE_CALLS_BEFORE_RESET = 45`)**: Recrea `piper_phonemize` en RAM cada 45 llamadas (y ante `Aborted()`) evitando el agotamiento del heap C++ (~79 llamadas) y el fallback accidental a la voz robótica `WebSpeech`.
  - **Cadena DSP barítono con compresión suave de picos y finalización exacta por `onended`**: `highpass 62 Hz` → `peaking 132 Hz +1.2 dB` cuerpo pectoral → `peaking 355 Hz -1.2 dB` anti-encajonamiento → `peaking 1160 Hz -2.0 dB (Q=2.0)` atenuación de timbre metálico HiFi-GAN → `peaking 3350 Hz -0.5 dB` aspereza alta (preservando vibrantes `ɾ`/`r` y grupos `kɾ`) → `lowpass 7900 Hz` → `DynamicsCompressorNode` (`threshold -14 dB`, `knee 12`, `ratio 3`) para uniformidad entre frases, más fade-in Hann de 6 ms y release cosenoidal de 32 ms sin recortar sílabas finales, sincronizando `piper.spoken` mediante la promesa `onended` del último `AudioBufferSourceNode` sin polling.
