# SileroVad (`@nhiko/capability-silero-vad`)

- **Kind**: Capability (`Capability<SileroVadBody>`)
- **ID**: `silero-vad` (Pages) / `offscreen-silero-vad` (Offscreen)
- **Package**: `@nhiko/capability-silero-vad`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/base.mts`, `src/engine/offscreen.mts`, `assets/silero_vad.onnx`
- **Scopes**: Engine Offscreen (`./engine/offscreen`, `./offscreen`, `./constants`, `./types`, `./schema`)
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.5`, `zod`
- **Invariants**: Estado runtime (Worker ONNX, `MediaStream`, `AudioContext`, `AudioWorkletNode`) encapsulado en `WeakMap<SileroVad, SileroVadRuntime>` (cero campos de instancia en la Capability), Single Return y `1 Handler = 1 Pulso`.
- **AIM**: Detectar actividad de voz humana y barge-in acústico en tiempo real a 16 kHz mediante Silero VAD v5 ONNX WASM (`silero_vad.onnx`, 2.2 MB) sobre `getUserMedia` con WebRTC AEC3 y remuestreo antialiasing en `AudioWorklet`; soporta carga remota desde `<NHIKO_MODELS_BASE_URL>/vad/silero_vad.onnx` con `Cache API` (`nhiko-models-v1`) y fallback al asset empaquetado `vendor/vad/silero_vad.onnx`.

## Signals
### Inputs
- **`silero-vad.check-suitability`** (`handleCheckSuitability`): Verifica soporte de `AudioWorklet`, `getUserMedia` y `Worker`. Emite 1 pulso: `silero-vad.suitability`.
- **`silero-vad.prepare`** (`handlePrepare`): Inicializa y precarga el Worker ONNX WASM con `silero_vad.onnx`. Emite 1 pulso: `silero-vad.ready` (o `silero-vad.error`).
- **`silero-vad.start`** (`handleStart`): Adquiere el `MediaStream` con `echoCancellation: true`, monta `vad-capture.worklet.js` y enlaza un `MessageChannel` directo zero-copy hacia `silero-vad.worker.js`. Emite 1 pulso: `silero-vad.started` (o `silero-vad.error`).
- **`silero-vad.stop`** (`handleStop`): Desconecta el grafo `AudioWorklet`, cierra `AudioContext` y libera pistas de micrófono. Emite 1 pulso: `silero-vad.stopped`.
- **`silero-vad.set-mode`** (`handleSetMode`): Conmuta `ttsActive` en el Worker entre modo de escucha ordinaria y guardia acústica de barge-in calibrada para voces VITS 300-epoch con ventana de convergencia AEC3. Emite 1 pulso: `silero-vad.mode-changed`.

### Outputs
- **`silero-vad.suitability`**, **`silero-vad.ready`**, **`silero-vad.started`**, **`silero-vad.stopped`**, **`silero-vad.mode-changed`**, **`silero-vad.error`**
- **`silero-vad.speech-start`**: Inicio físico de fonación humana (`probability`, `rms`, `timestamp`).
- **`silero-vad.speech-end`**: Fin físico de fonación humana tras silencio sostenido (`timestamp`).
- **`silero-vad.barge-in`**: Interrupción vocal humana confirmada durante locución TTS sobre el canal filtrado por WebRTC AEC3 (`probability`, `rms`, `timestamp`).

