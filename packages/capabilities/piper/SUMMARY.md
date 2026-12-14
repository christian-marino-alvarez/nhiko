# Piper (`@nhiko/capability-piper`)

- **Kind**: Capability (`Capability<PiperBody>`)
- **ID**: `piper`
- **Package**: `@nhiko/capability-piper`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/base.mts`, `src/phrase-stream.mts`, `src/pcm-postprocess.mts`, `src/engine/offscreen.mts`, `app/offscreen/workers/piper-vits.worker.mts`
- **Scopes**: Offscreen (`./engine/offscreen`, `./constants`, `./types`, `./schema`, `./phrase-stream`, `./pcm-postprocess`)
- **AIM**: Sintetizar voz neural local en tiempo real a 22.05 kHz con Piper VITS ONNX + WASM SIMD en un Web Worker dedicado (`nhiko-r.onnx`, conservando `nhiko-medium.onnx` como respaldo en `assets/`), procesando streams de texto mediante `TransformStream` con prefetch concurrente y reproducción *gapless* en `AudioContext`.
- **Catalogs**: Ninguno.

## Signal Contract (`SignalType`)
### Inputs:
- `piper.check-suitability`: Valida soporte de WebAssembly SIMD y `AudioContext`. Emite `piper.suitability`.
- `piper.preload`: Precarga runtimes WASM locales (`piper_phonemize.wasm/.data`, `ort-wasm-simd-threaded`). Emite `piper.preloaded`.
- `piper.create-session`: Crea sesión ONNX para el modelo empaquetado (`nhiko-r.onnx` + `nhiko.onnx-r.json`). Emite `piper.session-created`.
- `piper.warm`: Ejecuta pase de calentamiento JIT en ONNX. Emite `piper.warmed`.
- `piper.prepare`: Asegura `preload + create-session + warm`. Emite `piper.ready`.
- `piper.voices`: Devuelve voces locales disponibles (`piper.voices.result`).
- `piper.languages`: Devuelve idiomas soportados (`piper.languages.result`).
- `piper.stream`: Consume `ReadableStream<string>` vía `createPhraseTransformStream()`, sintetiza frases en el Web Worker y programa buffers en `AudioContext` emitiendo `piper.speaking` (al iniciar audio) y `piper.spoken` (con métricas al concluir). Ignora de forma segura un `ReadableStream` ya bloqueado (`stream.locked`) tanto al entrar como tras el preload asíncrono sin abortar la reproducción activa ni emitir `piper.error`.
- `piper.stop`: Silencia de inmediato (`MasterGainNode`), aborta stream/prefetch e inferencia pendiente y emite `piper.stopped`.
- `piper.pause` / `piper.resume`: Pausa y reanuda la reproducción activa (`piper.paused` / `piper.resumed`).

### Outputs:
- `piper.suitability`, `piper.preloaded`, `piper.session-created`, `piper.warmed`, `piper.ready`, `piper.voices.result`, `piper.languages.result`, `piper.speaking`, `piper.spoken`, `piper.stopped`, `piper.paused`, `piper.resumed`, `piper.error`.

## Assets & Runtime
- **Modo Híbrido CDN (`NHIKO_MODELS_BASE_URL`) + Caché Persistente + Respaldo Local**: cuando `NHIKO_MODELS_BASE_URL` está definido (p. ej. `https://models.nhiko.com` en Cloudflare R2), descarga `piper_phonemize.{wasm,data}`, `nhiko-r.onnx` y `nhiko.onnx-r.json` desde `<NHIKO_MODELS_BASE_URL>/piper/*` guardándolos en `Cache API` (`nhiko-models-v1`) y excluyéndolos del paquete (`dist/vendor/piper/`) salvo `NHIKO_BUNDLE_LOCAL_MODELS=true`; si falla la red o está vacío, usa `chrome.runtime.getURL('vendor/piper/*')`.
- **Web Worker dedicado**: `app/offscreen/workers/piper-vits.worker.mts` ejecuta fonemización, inferencia ONNX y postprocesado PCM (`pcm-postprocess.mts`), devolviendo `Float32Array.buffer` vía transferencia *zero-copy*.

## Invariants
- **Cero variables de instancia en clase (`CAPABILITY_NO_INSTANCE_FIELDS`)**: handles de audio, workers y controladores viven en `WeakMap` de módulo; estado reactivo en `disposition.aim.body`.
- **Cancelación por generación ante barge-in**: `piper.stop` incrementa la generación activa para descartar chunks pendientes sin latencia y reportar métricas (`interruptionLatencyMs`).
- **Estabilidad WASM**: reciclaje periódico de la instancia `piper_phonemize` (`MAX_PHONEMIZE_CALLS_BEFORE_RESET`) para prevenir agotamiento de memoria en sesiones largas.
- **Adaptación multi-idioma desacoplada y prosodia natural en streaming**: puntuación resuelta desde `config.phoneme_id_map` del modelo, adaptadores léxicos/fonéticos por idioma y umbrales de corte prosódico para la primera frase en `phrase-stream.mts` (`FIRST_PHRASE_CLAUSE_MIN_CHARS = 28`, `FIRST_PHRASE_MAX_CHARS = 92`, `MIN_SENTENCE_CHARS = 18`, `MIN_FIRST_PHRASE_TAIL_CHARS = 18`) manteniendo enlace prosódico y preservación de interrogaciones abiertas (`¿...?`).
- **Continuidad prosódica entre chunks (`isContinuation`) y calibración v3 (`nhiko-r.onnx`)**: `createPhraseTransformStream` propaga `previousEndedSentence` a `sanitizeForSpeech(text, lang, isContinuation)` para conservar minúsculas iniciales en continuaciones tras coma o watchdog (sin alterar nombres propios ni enlazar micro-oraciones a mitad de frase) y limpia `¡` huérfanos sin `!` de cierre (`stripOrphanOpeningExclamations`) antes de restaurar `¿`. Pausas prosódicas calibradas para v3: `PROSODY_PAUSE_CLAUSE_SEC = 0.10`, `PROSODY_PAUSE_SENTENCE_SEC = 0.26`, `PROSODY_PAUSE_BEFORE_QUESTION_SEC = 0.30` y `PROSODY_PAUSE_INTERNAL_SENTENCE_SEC = 0.14` (usada entre bloques internos de oración tanto en el Worker como en la ruta inline). Escalas VITS calibradas para equilibrio de `r`/`ɾ` y ritmo v3 (`nhiko-r.onnx`): base `[0.55, 1.11, 0.66]` (`noiseScale 0.55`, `lengthScale 1.11`, `noiseW 0.66`), preguntas `[0.56, 1.08, 0.70]`, frases numéricas/precios `[0.52, 1.15, 0.60]` y locuciones cortas `[0.54, 1.15, 0.64]`; DSP suavizado en `AudioContext` (`lowpass 8200 Hz`, compresor `-12 dB / ratio 2.5`); `synthesize` / `synthesizePhonemeBlocks` desactivan `shortScales` (`shortThreshold = 0`) en colas de continuación para mantener el ritmo uniforme.
- **Defensa `stream.locked`**: `handleStream` valida `!stream.locked` antes de abortar el stream anterior y de nuevo antes de `stream.pipeThrough(...)` tras `preloadRuntimes()`/`loadVoiceSession()`.
