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
- `prefrontal.{suitability,progress,available,ready,status-changed,speech-stream,speak,brain-turn,brain-set-sync,aim-updated,pip-mode,error}`
- `hearing.stream`, `voice.speaking`, `voice.spoken`, `voice.stopped`, `voice.error`
- `brain.completed`, `brain.page-changed`, `brain.session-updated`, `brain.sync-updated`, `brain.cancelled`, `brain.failed`
- `browser.{suitability,online,offline}`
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
- **Autorización one-shot `actionHash`, sincronización de `taskAim`/`taskLimits`, secuenciación Hippocampus→Brain, pausa en barge-in, precalentamiento deduplicado y disparo consistente de `Cingulate`**: al recibir `prefrontal.aim-updated`, `OffscreenAssistantUca` actualiza `taskAim` y `taskLimits` en su body para sincronizarlos automáticamente por `syncCatalog()` hacia `OffscreenBrainUca` (y los limpia a `null` al mutear o cerrar el PiP). Al recibir `prefrontal.brain-turn`, `OffscreenAssistantUca` genera el `actionHash` (`ACTION_HASH_TTL_MS = 45_000`), marca `hasActiveBrainTurn: true` y solicita `hippocampus.recall`; cuando `hippocampusReady` está activo, retiene el turno en `stagedBrainTurnPayload` hasta recibir `hippocampus.recalled` (distinguiendo hidratación por `purpose === 'hydrate'` sin prefix sniffing) o `hippocampus.error` para inyectar `learnedMemories`, `recalledMemoryIds` y el `queryEmbedding` precalculado directamente en `brain.turn` (evitando carrera en Turno N y evitando doble embedding), además de emitir `{ episodicMemory, learnedMemory }` por su slot dedicado `pendingEpisodicMemorySyncPayload` separado de `pendingPersonalitySyncPayload` (`{ profile }`) para evitar colisiones síncronas con `hippocampus.personality-updated`. `resolveCognitiveWarmupPatch` deduplica `Hippocampus.HYDRATE` y `Cingulate.CONFIGURE` mediante `cognitiveWarmupStarted` entre `configure` y `prepare` (y `handleStorageUserDataSnapshot` valida `profile.name` con `/\p{L}/u` limpiando slots hermanos). **El 100 % de los handlers y callbacks que llaman a `this.updateDisposition(...)` en `OffscreenAssistantUca`** (incluidos `handlePrefrontalSpeechStream`, `handlePrefrontalBrainTurn`, `handlePrefrontalStatusChanged`, `handlePrefrontalAvailable`, `handlePrefrontalProgress`, `handlePrefrontalReady`, `handlePrefrontalSpeak`, `handleVoice*`, `handleHearingStream` y sus callbacks `onUserSpeechStart`/`onUserSpeechEnd`, `interruptSpeechOnBargeIn`, `handleBrowserSuitability`, `handleHippocampus*`, `handleCingulateFeedback`, `handleBrain*` y `handleStorage*`) aplican `buildClearedPendingSlotsPatch()` antes de su patch propio para que los bursts síncronos en `Capability.dispatchQueue` jamás resuciten `pendingVoiceStream`, `pendingUserStream` o `pendingBrainCompletedPayload`. En `barge-in`, envía `brain.cancel` con `pauseFlow: true`, limpia `hasActiveBrainTurn: false` y reenvía `brain.cancelled { pausedGoal, reason }` a `Prefrontal` sin perder el flujo ni la percepción visual en curso. Deduplica `brain.session-updated` antes de reenviarlo a `Prefrontal`. Emite `Hearing.PREPARE` durante `configure`/`prepare` (no de forma perezosa en `pip_opened`). `Cingulate` se evalúa consistentemente en `turn_completed` (cuando `hasActiveBrainTurn === false`), `brain_completed` (para resultados no pasivos ni omitidos) y `brain_failed`.
- **Ciclo de vida PiP estructurado (`ASSISTANT_STORAGE_EVENTS`) y conectividad Offscreen**: `OffscreenAssistantUca` se suscribe explícitamente vía `@onStorageChanged` a `ASSISTANT_STORAGE_EVENTS.PIP_OPENED` (`'assistant.pip-opened'`) y `ASSISTANT_STORAGE_EVENTS.PIP_CLOSED` (`'assistant.pip-closed'`) sin sniffing JSON sobre `assistant.think`, y propaga `browser.online` / `browser.offline` de `OffscreenBrowser` mediante `pendingOnlineSync` → `communication.set` (`{ event: 'browser.online', value: { online } }`). `handleStoragePipOpened` emite `pendingBrainSetSyncPayload { pendingAssistantInference: false, reason: 'pip-opened' }` y `pendingPipOpenedPayload` para saludo contextual en `Prefrontal`. `handleStorageWait` (unmute) usa `this.body?.listenLanguage ?? DEFAULT_LANGUAGE` sin hardcoded `'es-ES'`. `buildNavSessionDedupeKey` incluye `openTabs` vivos junto con `currentTabId`/`currentUrl`/`history`. Cero campos de instancia (`UCA_NO_INSTANCE_FIELDS`), zero `async`/`await` inside UCA, `Single Return`, `1 Handler = 1 Pulso` (`NO_MIX_UPDATE_AND_PULSE`), `constants.mts` 100% libre de funciones (`CONSTANTS_NO_LOGIC`), `types.mts` derivado estrictamente vía `z.infer` (`CODE_IN_ENGLISH`).
