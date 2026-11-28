# Hearing UCA (`@nhiko/uca-hearing`)

- **Kind**: UCA (`Uca<HearingBody>`)
- **ID**: `hearing` (Pages) / `offscreen-hearing` (Offscreen)
- **Package**: `@nhiko/uca-hearing`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/base.mts`, `src/engine/offscreen.mts`, `src/pages/index.mts`
- **Scopes**: Engine Offscreen / Pages (`./engine/offscreen`, `./offscreen`, `./pages`, `./constants`, `./types`, `./schema`)
- **Catalogs**:
  - `OffscreenSileroVad` (`@nhiko/capability-silero-vad` en Offscreen) / `PagesSileroVad` (en Pages)
  - `OffscreenSpeechRecognition` (`@nhiko/capability-speech-recognition` en Offscreen) / `PagesSpeechRecognition` (en Pages)
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.4`, `@nhiko/capability-silero-vad@*`, `@nhiko/capability-speech-recognition@*`, `zod`
- **AIM**: Orquestador cognitivo de escucha activa (simétrico a `@nhiko/uca-voice`) que coordina la detección acústica neuronal local (`SileroVad` sobre WebRTC AEC3) con la API nativa `SpeechRecognition` (`skipMicProbe: true` cuando `SileroVad` está activo), aplicando puerta Half-Duplex durante la locución TTS, preservación estricta de estado de habla en `handleStart`/`handleFeedStream`, supresión de falsos barge-ins léxicos mediante exigencia de comandos explícitos de parada (`hasExplicitStop`), descarte de ruido ASR monoletra alfabético y muletillas puras aisladas de vacilación (`PURE_HESITATION_FILLER_PATTERN`, p. ej. `"eh"`, `"pues"`, `"mmm"`, `"em"`, `"este"`, `"o sea"`, con retención extendida `HESITATION_FILLER_HOLD_MS = 1400 ms` antes de descartar en `TurnAccumulatorTransformer.sealTurn`, preservando dígitos numéricos y respuestas reales breves como `"sí"`, `"no"`, `"vale"`), descarte de resultados `isFinal` tardíos re-tokenizados estrictamente dentro de los `2200 ms` posteriores al sellado del turno sin voz física (`isLateSealedDuplicate`, incluyendo detección de revisiones STT con solapamiento léxico `>= 65%`, sin bloqueo permanente de frases repetidas en turnos posteriores y reseteado en `resetAccumulated`), watchdog cruzado VAD→STT (`2600 ms` en habla activa / `1200 ms` al finalizar sin segmentos, forzando `speech-recognition.resume({ force: true })` con cooldown `4000 ms` ante sesiones zombi de Web Speech), y sellado dinámico de latencia ultra-rápida (400–450 ms) tras el cese de fonación física.

## Signals
### Inputs (Comandos desde Assistant)
- **`hearing.start`** (`handleStart`): Arranca `silero-vad.start` y tras `silero-vad.started` (o fallback en `silero-vad.error`) inicia `speech-recognition.start`.
- **`hearing.stop`** (`handleStop`): Detiene en cadena `silero-vad.stop` → `speech-recognition.stop` → `hearing.stopped`.
- **`hearing.abort`** (`handleAbort`): Aborta en cadena `silero-vad.stop` → `speech-recognition.abort` → `hearing.stopped`.
- **`hearing.feed-stream`** (`handleFeedStream`): Recibe el `ReadableStream<string>` de locución del asistente para alimentar el filtro léxico de eco sin activar aún `ttsActive: true` durante `thinking` (evitando falsos barge-ins antes de que haya audio físico).
- **`hearing.feed-spoken`** (`handleFeedSpoken`): Registra frases habladas; al recibir `{ isSpeaking: true }` (inicio físico en Piper) activa la puerta Half-Duplex (`silero-vad.set-mode({ ttsActive: true })` → `speech-recognition.suspend`), y al recibir `{ isSpeaking: false }` comanda `silero-vad.set-mode({ ttsActive: false })`, reanudando `speech-recognition.resume` tras 140 ms de extinción de reverberación.

### Outputs (Hacia Assistant)
- **`hearing.stream`**: Emite `{ stream: ReadableStream<TranscriptDelta>, lang }` con `bargeIn: true` en el instante en que `silero-vad.barge-in` detecta voz humana sobre el canal filtrado con AEC3.
- **`hearing.started`**, **`hearing.stopped`**, **`hearing.error`**.

