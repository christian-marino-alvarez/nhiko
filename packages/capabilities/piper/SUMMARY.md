# Piper (`@nhiko/capability-piper`)

- **Kind**: Capability (`Capability<PiperBody>`)
- **ID**: `piper`
- **Package**: `@nhiko/capability-piper`
- **Source Files**: [constants.mts](file:///Users/milos/Documents/workspace/nhiko/packages/capabilities/piper/src/constants.mts), [schema.mts](file:///Users/milos/Documents/workspace/nhiko/packages/capabilities/piper/src/schema.mts), [types.mts](file:///Users/milos/Documents/workspace/nhiko/packages/capabilities/piper/src/types.mts), [base.mts](file:///Users/milos/Documents/workspace/nhiko/packages/capabilities/piper/src/base.mts), [phrase-stream.mts](file:///Users/milos/Documents/workspace/nhiko/packages/capabilities/piper/src/phrase-stream.mts), `src/engine/offscreen.mts`, `src/vendor/ort-wasm.mjs`, `src/vendor/piper-phonemize.mjs`
- **Scopes**: Offscreen (`./engine/offscreen`, `./constants`, `./types`, `./schema`, `./phrase-stream`)
- **AIM**: Sintetizar voz neural en tiempo real a 22.05 kHz mediante Piper VITS ONNX acelerado con WASM SIMD en Offscreen con arquitectura multi-idioma escalable (resolución dinámica de tokens de puntuación `resolveModelPunctuation` desde `config.phoneme_id_map`, adaptadores léxicos por locale `LocaleTextAdapter` para `es`, `en`, `fr`, `de`, blindaje de signos ortográficos en `sanitizeForSpeech`, restauración prosódica algorítmica de esdrújulas compuestas neoclásicas `restoreNeoclassicalProparoxytones` en `es` y hook modular `postProcessPhonemeIds` en `NeuralVoiceDescriptor`), alineación fonotáctica del ataque complejo (Complex Onset Stress Alignment en `sanitizeSpanishPhonemeIds` reordenando `[C1, C2, ˈ] -> [ˈ, C1, C2]` para grupos oclusiva/labiodental + líquida `/kɾ, pɾ, tɾ, bɾ, dɾ, gɾ, fɾ, kl, pl, bl, gl, fl/` erradicando la lenición a "dro" en palabras como "micrófono", "electrónico", etc.), puente prosódico por coma nativa para aperturas cortas de 1–3 palabras `< 42` IDs + escalas adaptativas `[0.44, 1.30, 0.36]` y *pre-roll* mínimo de `50 ms` para locuciones breves aisladas, segmentación prosódica adaptativa en streaming (prioridad a fin de oración `.!?\n`, última pausa sintáctica `[,;:—–]`, protección de sintagmas indivisibles y watchdog de seguridad a 240 caracteres con coma prosódica continuativa), blindaje fonético castellano `applyAllophoneMap: true` + sinalefa homosilábica en `nhiko-medium.onnx` (300 épocas / 14.400 pasos, registro barítono $F_0 = 75\text{--}135\text{ Hz}$), reciclaje preventivo del heap WASM cada 45 llamadas evitando `Aborted()` y caídas a WebSpeech, cadena DSP barítono sedosa de 6 etapas `highpass 62 Hz` / `warmBody 132 Hz +1.2 dB` / `deBox 355 Hz -1.4 dB` / `deHarsh 3.15 kHz -2.4 dB` / `airShelf 5.4 kHz +0.9 dB` / `lowpass 9.8 kHz` más recorte adaptativo de DC offset residual (`< 0.005`), fade-in Hann de 6 ms en el ataque y desvanecimiento respiratorio (release) cosenoidal de 32 ms eliminando por completo el ringing y calambre del vocoder HiFi-GAN en EOS, prefetch concurrente real y reproducción continua sin huecos (*gapless scheduling* mediante `AudioContext.currentTime` sin necesidad de `AudioWorklet`) con telemetría de 3 métricas críticas (`firstChunkToSpeechMs`, `interSegmentGapsMs`, `interruptionLatencyMs`) y entrada de streaming mediante canalización Web Streams (`TransformStream` + `WritableStream`) con contrapresión nativa sin llamadas de red externas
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
  - **Escalas anti-vibrato / anti-roboticidad y estabilización de micro-oraciones**: `noise_scale: 0.46` (flujo latente sólido sin zumbido armónico ni grano de vocoder), `length_scale: 1.03` (cadencia serena y fluida), `noise_w: 0.58` (estabilidad rítmica sin saltos tonales estocásticos erráticos) para tensores normales (`>= 42` IDs); y escalas adaptativas `shortNoiseScale: 0.44`, `shortLengthScale: 1.30`, `shortNoiseW: 0.36` más frontera léxica inicial `[bos, 0, space, 0]` universal en todas las oraciones que arranquen con consonante oclusiva/fonema activo y *pre-roll* acústico mínimo garantizado de `50 ms` (`ensureLeadingPreRoll` con umbral `< 0.003` para no truncar la fase oclusiva de consonantes sordas como `/t/`) junto a un colchón de arranque DAC de `25 ms` en `schedulePcm` (`startTime = now + 0.025`).
  - **Blindaje fonético y arquitectura multi-idioma escalable**:
    - **Resolución dinámica de puntuación (`resolveModelPunctuation`)**: Lee `comma`, `period`, `question`, `space`, `bos` y `eos` directamente desde `config.phoneme_id_map` del modelo ONNX cargado, eliminando cualquier token numérico fijo en el código.
    - **Adaptadores de texto por idioma y blindaje fonético de puntuación (`LocaleTextAdapter`, `resolveLocaleTextAdapter` & `sanitizeForSpeech`)**: Desacopla la limpieza léxica (monedas, abreviaturas, unidades como `€`/`$`, `m²`/`sqft`, `hab.`/`br.`) y artefactos coloquiales en adaptadores extensibles por código ISO (`es`, `en`, `fr`, `de`). En `sanitizeForSpeech`, convierte dos puntos (`:`) y punto y coma (`;`) a comas prosódicas evitando que eSpeak vocalice literalmente "dos puntos" o "punto y coma", normaliza guiones/rayas/barras para no vocalizar "guion", purga corchetes y caracteres de control, y elimina sistemáticamente palabras ortográficas residuales ("punto", "coma") al final de cláusulas o frases derivadas de contaminación de directivas del LLM.
    - **Hook fonético modular en descriptor (`NeuralVoiceDescriptor.postProcessPhonemeIds`)**: Permite que modelos específicos (como el español `nhiko-medium`) apliquen remapeo de alófonos y sinalefa homosilábica de forma aislada sin condicionar a voces de otros idiomas.
    - **Puente prosódico universal en streaming (`bridgeLeadingMicroSentences` & `mergeShortSentencePhonemeBlocks`)**: Enlaza aperturas cortas de 1–3 palabras (`< 42` IDs fonéticos seguidas de otra oración) mediante la coma prosódica nativa del modelo en cualquier idioma, evitando tensores huérfanos fuera de distribución.
  - **Reciclaje automático del heap WASM (`MAX_PHONEMIZE_CALLS_BEFORE_RESET = 45`)**: Recrea `piper_phonemize` en RAM cada 45 llamadas (y ante `Aborted()`) evitando el agotamiento del heap C++ (~79 llamadas) y el fallback accidental a la voz robótica `WebSpeech`.
  - **Cadena DSP barítono anti-metálica de 6 etapas y desvanecimiento respiratorio**: `highpass 62 Hz` → `peaking 132 Hz +1.2 dB` cuerpo pectoral → `peaking 355 Hz -1.4 dB` anti-encajonamiento → `peaking 3150 Hz -2.4 dB` corte de resonancia metálica HiFi-GAN → `highshelf 5400 Hz +0.9 dB` aire sutil → `lowpass 9800 Hz` filtro sedoso anti-aliasing, más recorte adaptativo de DC offset residual (`< 0.005`), fade-in Hann de 6 ms en el ataque y desvanecimiento respiratorio (release) cosenoidal de 32 ms (~705 muestras) eliminando por completo el ringing y calambre del vocoder HiFi-GAN en EOS.
