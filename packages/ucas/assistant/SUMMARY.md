# Assistant UCA (`@nhiko/uca-assistant`)

- **Kind**: UCA (`Uca<AssistantBody>`)
- **ID**: `assistant` (Engine / Pages) / `offscreen-assistant` (Offscreen)
- **Package**: `@nhiko/uca-assistant`
- **Source Files**: `src/engine/index.mts`, `src/engine/offscreen.mts`, `src/engine/transforms/*`, `src/pages/index.mts`, `src/constants.mts`, `src/schema.mts`, `src/types.mts`
- **Scopes**: Engine / Offscreen / Pages (`./engine`, `./engine/offscreen`, `./pages`, `./constants`, `./types`, `./schema`)
- **Catalogs**:
  - `Communication` (`@nhiko/capability-communication/engine` / `engine/offscreen` / `pages`)
  - `LlmUca` / `OffscreenLlmUca` (`@nhiko/uca-llm/engine` / `engine/offscreen`)
  - `OffscreenHearingUca` (`@nhiko/uca-hearing/engine/offscreen`, en Offscreen)
  - `OffscreenVoiceUca` (`@nhiko/uca-voice/engine/offscreen`, en Offscreen)
  - `OffscreenSessionMemory` (`@nhiko/capability-session-memory/engine/offscreen`, en Offscreen)
  - `OffscreenTurnCoordinatorUca` (`@nhiko/uca-turn-coordinator/engine/offscreen`, en Offscreen)
- **Core Dependency**: `@christian-marino-alvarez/uca-core`, `@nhiko/capability-communication`, `@nhiko/capability-session-memory`, `@nhiko/uca-hearing`, `@nhiko/uca-llm`, `@nhiko/uca-turn-coordinator`, `@nhiko/uca-voice`
- **AIM**: Orquestar exclusivamente el bucle conversacional puro de voz, inferencia y memoria (`Hearing ↔ LLM ↔ Voice ↔ SessionMemory ↔ Communication`), empleando esquemas GBNF ultraligeros (`ASSISTANT_FEEDBACK_JSON_SCHEMA` `{"speech"}` y contrato `{"state", "speech", "requirements"}` sin `sessionId` ni `timestamp`), normalizando el código base de idioma en `resolveVoiceSetupPatch` para evitar preparaciones duplicadas de Piper, y delegando el 100 % de la coordinación de máquina de estados (`Workflow`), requisitos (`Requirements`), contexto de página/pestañas (`TurnContext`), selección de herramientas WebMCP (`Dispatcher`) y eventos de dominio (`Navigation`, `PageInteraction`, `UserData`, `Dom`) en `@nhiko/uca-turn-coordinator`.

## Statuses (`AssistantStatus`)
- `'downloading'`: Modelo o recursos del asistente en proceso de descarga e inicialización acústica paralela de Piper.
- `'downloaded'`: Modelo o recursos del asistente descargados y presentes localmente.
- `'preparing'`: Creación y precalentamiento JIT de la sesión de inferencia en curso.
- `'ready'`: Asistente preparado, inicializado y listo para recibir órdenes.
- `'speaking'`: Asistente ejecutando una locución o emitiendo habla en el DAC físico.
- `'thinking'`: Asistente procesando, razonando o esperando respuesta de inferencia.
- `'waiting'`: Asistente en reposo / espera activa de la siguiente interacción.
- `'typing'`: Asistente generando o simulando texto / mecanografía.
- `'listening'`: Asistente escuchando activamente la entrada de audio / voz.

## Signal Contract (`SignalType`)
### Inputs:
- `assistant.configure`, `assistant.check-suitability`, `assistant.download`, `assistant.prepare`, `assistant.speak`, `assistant.think`, `assistant.wait`, `assistant.type`, `assistant.listen`, `assistant.append`
- `llm.status`, `llm.progress`, `llm.session-created`, `llm.response`, `llm.streamed`, `llm.intent`, `llm.call`, `llm.quota`, `llm.error`
- `hearing.stream`, `voice.speaking`, `voice.spoken`, `voice.stopped`, `voice.error`
- `session-memory.hydrated`, `session-memory.rotation-ready`, `session-memory.error`
- `turn-coordinator.turn-ready`, `turn-coordinator.prompt-feedback`, `turn-coordinator.session-state`, `turn-coordinator.error`
- `communication.changed` (`assistant.*` en Offscreen y Pages)

### Outputs:
- `assistant.suitability`, `assistant.progress`, `assistant.available`, `assistant.ready`, `assistant.stream`, `assistant.transcript`, `assistant.response`, `assistant.call`, `assistant.downloaded`, `assistant.speaking`, `assistant.spoken`, `assistant.thinking`, `assistant.thought`, `assistant.waiting`, `assistant.typing`, `assistant.typed`, `assistant.listening`, `assistant.listened`, `assistant.error`
- `hearing.start`, `hearing.stop`, `hearing.feed-stream`, `hearing.feed-spoken`
- `llm.configure`, `llm.download`, `llm.available`, `llm.stream`, `llm.create-session`, `llm.append`, `llm.cancel`
- `voice.setup`, `voice.stream`, `voice.speak`, `voice.stop`
- `session-memory.hydrate`, `session-memory.persist`, `session-memory.rotate-quota`, `session-memory.confirm-rotated`, `session-memory.reset-rotation`
- `turn-coordinator.sync-runtime`, `turn-coordinator.prepare-turn`, `turn-coordinator.evaluate-intent`, `turn-coordinator.spoken-completed`
- `communication.set`

## Architectural Invariants
- **Cero acoplamiento de dominio**: `@nhiko/uca-assistant` no importa ni referencia `Navigation`, `PageInteraction`, `UserData`, `Dispatcher`, `Dom`, `Requirements`, `TurnContext` ni `Workflow`.
- **Cero `async`/`await` o `Promise`**: Orquestación 100 % reactiva mediante `updateDisposition` + `@onDisposition*` y pipelines `TransformStream` (`createBargeInInspectorTransform`, `createHearingLlmPromptTransform`, `createSpeechTurnRecorderTransform`).
- **Cero variables de clase (`UCA_NO_INSTANCE_FIELDS`), `Single Return` y `1 Handler = 1 Pulso` estricto**: `onAppendRequestIdChanged` precede a `onThinkRequestIdChanged` para garantizar que toda inyección contextual preceda a `llm.stream`, y `coordinatorSyncId` mantiene sincronizado el espejo de ejecución en `OffscreenTurnCoordinatorUca`.
