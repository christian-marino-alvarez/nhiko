# Assistant UCA (`@nhiko/uca-assistant`)

- **Kind**: UCA (`Uca<AssistantBody>`)
- **ID**: `assistant` (Pages) / `offscreen-assistant` (Offscreen)
- **Package**: `@nhiko/uca-assistant`
- **Source Files**: `src/engine/offscreen.mts`, `src/engine/transforms/barge-in-inspector.mts`, `src/engine/transforms/index.mts`, `src/pages/index.mts`, `src/constants.mts`, `src/schema.mts`, `src/types.mts`
- **Scopes**: Offscreen / Pages (`./engine/offscreen`, `./pages`, `./constants`, `./types`, `./schema`)
- **Catalogs**:
  - `Communication` (`@nhiko/capability-communication/engine/offscreen` / `pages`)
  - `OffscreenBrowser` (`@nhiko/capability-browser/engine/offscreen`, en Offscreen — sonda real de requisitos mínimos, RAM, CPU, almacenamiento y WebGPU)
  - `OffscreenHearingUca` (`@nhiko/uca-hearing/engine/offscreen`, in Offscreen)
  - `OffscreenVoiceUca` (`@nhiko/uca-voice/engine/offscreen`, in Offscreen)
  - `OffscreenPrefrontalUca` (`@nhiko/uca-prefrontal/engine/offscreen`, in Offscreen — Sistema 1 LLM + `SessionMemory`)
  - `OffscreenBrainUca` (`@nhiko/uca-brain/engine/offscreen`, in Offscreen — Sistema 2)
  - `OffscreenHippocampusUca` (`@nhiko/uca-hippocampus/engine/offscreen`, in Offscreen — 3-Tier Cognitive Memory + cached Nano `PersonalityProfile`)
  - `OffscreenCingulateUca` (`@nhiko/uca-cingulate/engine/offscreen`, in Offscreen — background Gemini Nano metacognition)
- **AIM**: Zero-LLM Offscreen voice orchestrator coordinating physical Half-Duplex audio (`Hearing` ↔ `Voice`, barge-in inspector, `hearing.feed-spoken`, `voice.stop`), PiP/Pages transport (`Communication`: `assistant.transcript`, `assistant.stream`, `assistant.speaking`/`spoken`/`listening`, `user-data.snapshot`), cognitive memory loop (`Hippocampus` ↔ `Cingulate`), and signal routing between `OffscreenPrefrontalUca` (Sistema 1) and `OffscreenBrainUca` (Sistema 2).

## Signal Contract (`SignalType`)
### Inputs:
- `assistant.configure`, `assistant.check-suitability`, `assistant.download`, `assistant.prepare`, `assistant.speak`, `assistant.think`, `assistant.wait`, `assistant.type`, `assistant.listen`, `assistant.append`
- `prefrontal.{suitability,progress,available,ready,status-changed,speech-stream,speak,brain-turn,brain-set-sync,pip-mode,error}`
- `hearing.stream`, `voice.speaking`, `voice.spoken`, `voice.stopped`, `voice.error`
- `brain.completed`, `brain.page-changed`, `brain.session-updated`, `brain.sync-updated`, `brain.cancelled`, `brain.failed`
- `browser.suitability`
- `hippocampus.{ready,recalled,personality-updated,consolidated,error}`, `cingulate.{ready,feedback,error}`
- `communication.changed`

### Outputs:
- `assistant.suitability`, `assistant.progress`, `assistant.available`, `assistant.ready`, `assistant.stream`, `assistant.transcript`, `assistant.response`, `assistant.downloaded`, `assistant.speaking`, `assistant.spoken`, `assistant.thinking`, `assistant.thought`, `assistant.waiting`, `assistant.typing`, `assistant.typed`, `assistant.listening`, `assistant.listened`, `assistant.error`
- `prefrontal.{configure,check-suitability,download,prepare,think,append,user-stream,user-speech-start,user-speech-end,speech-started,speech-finished,speech-stopped,speech-error,brain-completed,brain-failed,page-changed,navigation-session-updated,navigation-sync-updated,brain-cancelled,requirements-synced,personality-synced,pip-opened,pip-closed,muted,unmuted,cancel}`
- `hearing.prepare`, `hearing.start`, `hearing.stop`, `hearing.feed-stream`, `hearing.feed-spoken`
- `voice.setup`, `voice.stream`, `voice.speak`, `voice.stop`
- `brain.turn`, `brain.cancel`, `brain.set-sync`, `brain.memory-synced`
- `hippocampus.{hydrate,recall,consolidate}`, `cingulate.{configure,evaluate}`
- `browser.check-suitability`
- `communication.get`, `communication.set`

## Invariants
- **Autorización one-shot `actionHash`, secuenciación Hippocampus→Brain, pausa en barge-in, precalentamiento de `Hearing` y disparo único/diferido de `Cingulate`**: al recibir `prefrontal.brain-turn`, `OffscreenAssistantUca` genera el `actionHash` (`ACTION_HASH_TTL_MS = 45_000`), marca `hasActiveBrainTurn: true` y solicita `hippocampus.recall`; cuando `hippocampusReady` está activo, retiene el turno en `stagedBrainTurnPayload` hasta recibir `hippocampus.recalled` (o `hippocampus.error`) para inyectar `learnedMemories`, `recalledMemoryIds` y el `queryEmbedding` precalculado directamente en `brain.turn` (evitando carrera en Turno N y evitando doble embedding), además de sincronizar `tier3Formatted` como `episodicMemory` hacia `Prefrontal`. En `barge-in`, envía `brain.cancel` con `pauseFlow: true`, limpia `hasActiveBrainTurn: false` y reenvía `brain.cancelled { pausedGoal, reason }` a `Prefrontal` sin perder el flujo ni la percepción visual en curso. Deduplica `brain.session-updated` antes de reenviarlo a `Prefrontal`. Emite `hearing.prepare` durante `configure`/`prepare`/`pip_opened` para precalentar `SileroVad` antes de escuchar. `Cingulate` se evalúa en `turn_completed` (solo cuando `hasActiveBrainTurn === false`, difiriendo la evaluación local Nano durante flujos multi-paso de `Brain` para evitar contención de CPU con Piper) y `brain_failed`, sin evaluar rutinas exitosas `brain_completed`. Además, `handleCingulateFeedback` limpia `pendingHearingPreparePayload` para evitar resurrecciones en `dispatchQueue`.
- Direct `brain.set-sync` wake-up on `pip_opened`: `OffscreenAssistantUca.handleStorageThink` directly emits `pendingBrainSetSyncPayload { pendingAssistantInference: false, reason: 'pip-opened' }` to wake `OffscreenBrainUca` even when `isExploring` was already true, avoiding duplicate wakes from `Prefrontal`. `buildNavSessionDedupeKey` includes live `openTabs` alongside `currentTabId`/`currentUrl`/`history` so tab open/close transitions always propagate to `Prefrontal`. Zero class fields (`UCA_NO_INSTANCE_FIELDS`), zero `async`/`await` inside UCA, `Single Return`, `1 Handler = 1 Pulso` (`NO_MIX_UPDATE_AND_PULSE`), `constants.mts` 100% free of functions (`CONSTANTS_NO_LOGIC`), `types.mts` derived strictly via `z.infer` (`CODE_IN_ENGLISH`), startup hydration of `user-data.snapshot` and `assistant.prepare` via `communication.get` (deduplicated in `handleStoragePrepare` via `lastPrepareSignature` to prevent `Pages <-> Offscreen` boot races) alongside `session-memory.hydrate` on `startupSyncId`, `hearingTurnResetToken` flush in `handleVoiceSpeaking` to discard late trailing STT fragments before the next turn, `deal_breakers` projected into `requirementsSaved` `<context>`, immediate localized `pip_closed` farewell via `PIP_CLOSE_FAREWELL_SPEECH_BY_LANGUAGE` (`voice.speak`, suppressed if already muted) while reverting to `LOCAL_FIRST` in the background, pause/mute support via `assistant.wait { muted }` (`isMuted` stops `Hearing`, cancels active `Voice`/`LLM`, and suspends `Brain`), clean time-of-day and elapsed-gap greeting via `PIP_OPEN_GREETING_DIRECTIVE` on `pip_opened` without auto-loading prior dialogs, and `'waiting'` dormancy until unmuted or reopened.
