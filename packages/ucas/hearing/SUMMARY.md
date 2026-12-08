# Hearing UCA (`@nhiko/uca-hearing`)

- **Kind**: UCA (`Uca<HearingBody>`)
- **ID**: `offscreen-hearing` (Offscreen)
- **Package**: `@nhiko/uca-hearing`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/base.mts`, `src/engine/offscreen.mts`
- **Scopes**: Engine Offscreen (`./engine/offscreen`, `./offscreen`, `./constants`, `./types`, `./schema`)
- **Catalogs**:
  - `OffscreenSileroVad` (`@nhiko/capability-silero-vad/engine/offscreen`)
  - `OffscreenSpeechRecognition` (`@nhiko/capability-speech-recognition/engine/offscreen`)
  - `OffscreenSemanticTurn` (`@nhiko/capability-semantic-turn/engine/offscreen`)
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.5`, `@nhiko/capability-silero-vad@*`, `@nhiko/capability-speech-recognition@*`, `@nhiko/capability-semantic-turn@*`, `zod`
- **AIM**: Orquestador cognitivo 100% síncrono y libre de campos de instancia/timers/Workers (`body: {}` inmune a `syncCatalog()`) que coordina `SileroVad`, `SpeechRecognition` y `SemanticTurn` gobernando la puerta Half-Duplex durante TTS, el barge-in acústico neuronal sobre AEC3 y la consolidación semántica de turnos.

## Signals
### Inputs (Comandos desde Assistant)
- **`hearing.prepare`**, **`hearing.start`**, **`hearing.stop`**, **`hearing.abort`**, **`hearing.feed-stream`**, **`hearing.feed-spoken`**
- Reacciones internas a `silero-vad.*` (`silero-vad.ready` incluido), `speech-recognition.*` y `semantic-turn.*` (`semantic-turn.stream`, `semantic-turn.resume-ready`, `semantic-turn.watchdog-resume`).

### Outputs (Hacia Assistant y Capabilities)
- **`hearing.stream`**: Emite `{ stream: ReadableStream<TranscriptDelta>, lang }` con `bargeIn: true` ante interrupción vocal.
- **`hearing.started`**, **`hearing.stopped`**, **`hearing.error`**, **`silero-vad.prepare`** (precalentamiento temprano del worker ONNX).
