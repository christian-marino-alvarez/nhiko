# SemanticTurn (`@nhiko/capability-semantic-turn`)

- **Kind**: Capability (`Capability<SemanticTurnBody>`)
- **ID**: `offscreen-semantic-turn` (Offscreen)
- **Package**: `@nhiko/capability-semantic-turn`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/pipeline.mts`, `src/engine/offscreen.mts`
- **Scopes**: Engine Offscreen (`./engine/offscreen`, `./pipeline`, `./constants`, `./schema`, `./types`)
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.5`, `@nhiko/capability-runtime@*`, `@nhiko/capability-speech-recognition@*`, `zod`
- **AIM**: Encapsular el pipeline asíncrono de cancelación de eco léxico (`EchoCancelTransformer`), acumulación semántica de turnos (`TurnAccumulatorTransformer`, retención de muletillas `HESITATION_FILLER_HOLD_MS = 1400 ms`, ventana post-watchdog `POST_WATCHDOG_SETTLE_MS = 2500 ms` / `POST_WATCHDOG_SINGLE_WORD_HOLD_MS = 1200 ms` y descarte de duplicados tardíos), Web Worker (`semantic-turn.worker.js`), temporizador de reverberación post-TTS (`REVERB_TAIL_SETTLE_MS = 40 ms` con aceleración inmediata ante `semantic-turn.vad-speech-start`) y watchdog cruzado VAD→STT (`3200 ms` activo / `750 ms` min locución + `600 ms` gracia post-`speech-end`) como Capability hoja pura con cero campos de instancia (`WeakMap`), permitiendo que `@nhiko/uca-hearing` permanezca 100% síncrono y libre de timers/Workers.

## Signal Contract (`SignalType`)
### Inputs:
- `semantic-turn.configure`, `semantic-turn.attach-stream`, `semantic-turn.feed-stream`, `semantic-turn.feed-spoken`, `semantic-turn.vad-speech-start`, `semantic-turn.vad-speech-end`, `semantic-turn.vad-barge-in`, `semantic-turn.schedule-resume`, `semantic-turn.cancel-resume`, `semantic-turn.stop`

### Outputs:
- `semantic-turn.stream`: `{ stream: ReadableStream<TranscriptDelta>, lang }`
- `semantic-turn.resume-ready`: `{ timestamp }`
- `semantic-turn.watchdog-resume`: `{ force: true, reason, timestamp? }`

## Invariants
- Fallback lexical barge-in (`hasFallbackBargeInTokens`) in `EchoCancelTransformer` and `PURE_HESITATION_FILLER_PATTERN` / `normalizeWord` / post-watchdog clipped-interim guard in `TurnAccumulatorTransformer` are 100% language-agnostic (triggers on `>= 4` non-TTS words with `length > 1`, zero TTS overlap `overlapCount === 0`, and non-stale `lastFinalized`; `isPostTtsResidualEcho` keeps `words.length >= 4` for short-reply protection; Unicode-safe word normalization and non-lexical hesitation vocalizations only; zero hardcoded language words per `LANGUAGE_AGNOSTIC_ABSTRACT_RULES`).
- Post-watchdog clipped-interim protection (`POST_WATCHDOG_SETTLE_MS = 2500 ms`, `POST_WATCHDOG_SINGLE_WORD_HOLD_MS = 1200 ms`): `isBriefUtteranceCandidate` requires `accumulated.length > 0` (at least one finalized segment; unfinalized interim-only `preview` never fast-seals in 250–450 ms) and `!isInsidePostWatchdogWindow()`; single non-numeric words inside the post-watchdog settle window are held `>= 1200 ms` (both on initial scheduling and worker debounce updates) so continuation speech merges into a single turn; unfinalized 1-word `<= 3`-letter non-numeric interim fragments inside the post-watchdog window are dropped in `emitSealedCandidate` while finalized short replies (`accumulated.length > 0`) stay fast (`<= 500 ms`). `OffscreenSemanticTurn` notifies `turnAccumulator.notifyWatchdogResume(now)` on `semantic-turn.watchdog-resume` and preserves the window across `semantic-turn.attach-stream` recycles.
- Semantic `@onDispositionPresent` output slots (`pendingStream`, `pendingResumeReady`, `pendingWatchdogResume`, nullable with `null` defaults in `DEFAULT_SEMANTIC_TURN_BODY`), zero synthetic `*EventId` counters, `WeakMap`-backed monotonic `timestamp` (`nextUniqueTimestamp`) on emitted slots, and atomic `buildClearedOutputSlotsPatch()` cleanup on every `this.updateDisposition(...)`.
- `semantic-turn.vad-barge-in` arms the VAD→STT watchdog (`armVadWatchdog`) identically to `semantic-turn.vad-speech-start` right after clearing suspension, confirming acoustic barge-in, and emitting the immediate barge-in delta, so post-barge-in utterances (`>= 750 ms` ended empty or `>= 3200 ms` active with 0 STT segments) trigger `semantic-turn.watchdog-resume` cleanly while real STT segment activity suppresses it.
- Zero class fields on `OffscreenSemanticTurn` (`WeakMap` runtime), `Single Return`, `MAX_BRANCH_DEPTH <= 1`, and `1 Handler = 1 Pulso`.
