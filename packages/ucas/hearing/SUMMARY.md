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

## Invariants
- `PURE_HESITATION_FILLER_PATTERN` es 100 % agnóstico de idioma (solo vocalizaciones de duda no léxicas, cero palabras en español u otros idiomas per `LANGUAGE_AGNOSTIC_ABSTRACT_RULES`).
- Constantes de temporización alineadas con `@nhiko/capability-semantic-turn`: `REVERB_TAIL_SETTLE_MS = 40`, `STT_WATCHDOG_SPEECH_MS = 3200`, `STT_WATCHDOG_MIN_UTTERANCE_MS = 750`, `HESITATION_FILLER_HOLD_MS = 1400`.
- Todos los disparos reactivos hacia capacidades hijas y salida de error (`pendingVadPrepare`, `pendingSemanticConfig`, `pendingVadStart`, `pendingVadStop`, `pendingVadMode`, `pendingSttStart`, `pendingSttStop`, `pendingSttSuspend`, `pendingSttResume`, `pendingAttachStream`, `pendingFeedSpoken`, `pendingBargeIn`, `pendingScheduleResume`, `pendingCancelResume`, `pendingSemanticStop`, `pendingError`) usan `@onDispositionPresent` sobre objetos nullable tipados con `timestamp` monotónico (`nextTriggerTimestamp`), cero contadores sintéticos `*Id` y limpieza atómica `buildClearedPendingSlotsPatch()` en cada `updateDisposition(...)` (estricto `MEMBER_ORDER` y orden causal de decoradores).
- Post-TTS `schedule-resume` (`resolveVadModeChangedPatch` → `pendingScheduleResume` vía `@onDispositionPresent('pendingScheduleResume')`), `semantic-turn.resume-ready` (`handleSemanticTurnResumeReady`), y `silero-vad.barge-in` (`handleVadBargeIn`) reanudan `SpeechRecognition` de forma incondicional (idempotente) sin depender de que `isWebSpeechSuspended` sobreviva a barridos de `syncCatalog()` del padre y eliminando reemisiones duplicadas de `semantic-turn.schedule-resume` bajo `syncCatalog()`.
- Paridad Half-Duplex sin VAD (`vadActive === false`): `handleFeedSpoken` aplica `resolveFallbackHalfDuplexPatch(isSpeaking)` mediante `resolveVadModeChangedPatch` cuando `isListening && !vadActive`, emitiendo `speech-recognition.suspend`, `semantic-turn.configure { isWebSpeechSuspended: true }` y `semantic-turn.cancel-resume` al iniciar locución (`isSpeaking: true`), y `semantic-turn.schedule-resume` → `speech-recognition.resume` al finalizar (`isSpeaking: false` solo si `isAssistantSpeaking || isWebSpeechSuspended`), preservando intacta la ruta `silero-vad.set-mode` → `silero-vad.mode-changed` cuando `vadActive === true`.
