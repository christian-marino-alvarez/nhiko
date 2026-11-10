# Piper (`@nhiko/capability-piper`)

- **Kind**: Capability (`Capability<PiperBody>`)
- **ID**: `piper`
- **Package**: `@nhiko/capability-piper`
- **Source Files**: [constants.mts](file:///Users/milos/Documents/workspace/nhiko/packages/capabilities/piper/src/constants.mts), [schema.mts](file:///Users/milos/Documents/workspace/nhiko/packages/capabilities/piper/src/schema.mts), [types.mts](file:///Users/milos/Documents/workspace/nhiko/packages/capabilities/piper/src/types.mts), [index.mts](file:///Users/milos/Documents/workspace/nhiko/packages/capabilities/piper/src/index.mts), [phrase-stream.mts](file:///Users/milos/Documents/workspace/nhiko/packages/capabilities/piper/src/phrase-stream.mts), `src/engine/offscreen.mts`, `src/vendor/ort-wasm.mjs`, `src/vendor/piper-phonemize.mjs`
- **Scopes**: Offscreen (`.`, `./engine/offscreen`, `./constants`, `./types`, `./schema`, `./phrase-stream`)
- **AIM**: Sintetizar voz neural en tiempo real a 22.05 kHz mediante Piper VITS ONNX acelerado con WASM SIMD directamente en Offscreen con el modelo de voz propio de Nhiko (`nhiko.onnx`, finetuneado desde davefx-medium con Gemini TTS) y entrada tanto de texto directa como en streaming mediante `TransformStream` y prefetch concurrente sin llamadas de red externas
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
- `piper.stream`: Canalizar `ReadableStream<string>` mediante `TransformStream` (`createPhraseTransformStream()`) hacia un `WritableStream<string>`, sintetizando y reproduciendo frase a frase en AudioContext con gestión nativa de contrapresión (*backpressure*). Emite estrictamente 1 pulso al completar la locución total: `piper.spoken`.
- `piper.stop`: Detener reproducción activa y cancelar inferencia. Emite 1 pulso: `piper.stopped`.
- `piper.pause`: Pausar reproducción activa de AudioContext. Emite 1 pulso: `piper.paused`.
- `piper.resume`: Reanudar reproducción pausada. Emite 1 pulso: `piper.resumed`.

## Model & Local Assets
- **Modelo Local Empaquetado**: `nhiko.onnx` (~61 MB) + `nhiko.onnx.json` (VITS Medium fine-tuneado con la voz Nhiko generada con Gemini TTS).
- **Runtimes WASM Empaquetados**: `piper_phonemize.wasm` (620 KB) + `piper_phonemize.data` (17 MB) + ORT WASM SIMD en `dist/vendor/piper/` y `dist/vendor/ort/`.
- **Cero Dependencias de Red**: Se resuelven mediante `chrome.runtime.getURL('vendor/piper/...')` o paths locales del bundle. Cero peticiones de red para la síntesis de voz.
- **Hablante**: Single Speaker mono-hablante (`sid` omitido automáticamente).
- **Escalas VITS**: `noise_scale: 0.50`, `length_scale: 1.22` (cadencia más pausada, articulada y relajada), `noise_w: 0.65`, con pausa inter-frase de 120 ms.
