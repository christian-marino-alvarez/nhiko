# Prefrontal UCA (`@nhiko/uca-prefrontal`)

- **Kind**: UCA (`Uca<PrefrontalBody>`, UCA-como-Capability catalogada por `OffscreenAssistantUca`)
- **ID**: `offscreen-prefrontal`
- **Package**: `@nhiko/uca-prefrontal`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/engine/offscreen.mts`, `src/engine/transforms/{hearing-llm-prompt,speech-turn-recorder,index}.mts`
- **Scopes**: Offscreen (`./engine/offscreen`, `./constants`, `./schema`, `./types`)
- **Catalogs**:
  - `OffscreenLlmUca` (`@nhiko/uca-llm/engine/offscreen`, Sistema 1: `LOCAL_FIRST` en Setup ↔ `REMOTE_FIRST` `CONVERSATIONAL` `gemini-3.5-flash-lite` en Explore)
  - `OffscreenSessionMemory` (`@nhiko/capability-session-memory/engine/offscreen`, persistencia `ConversationSession` y rotación de cuota `>= 75%`)
- **AIM**: Encapsular el Sistema 1 conversacional y la sesión del usuario (`ConversationSession`, `dialogs`, `activeContext`, `requirements`, `pendingBrainQueue`, `stagedBrainTurnPayload`, `isTrailingSttEcho`, recuperación de errores LLM, rotación de cuota diferida y narración de `[VISUAL_EVENT_CONTEXT]`) 100 % libre de `chrome.*`, DOM, `Communication`, `Hearing`, `Voice` y `Brain` para reutilización directa en extensión y móvil.

## Signal Contract (`SignalType`)
### Inputs (desde `OffscreenAssistantUca`):
- `prefrontal.configure`, `prefrontal.check-suitability`, `prefrontal.download`, `prefrontal.prepare`, `prefrontal.think`, `prefrontal.append`
- `prefrontal.user-stream`, `prefrontal.user-speech-start`, `prefrontal.user-speech-end`
- `prefrontal.speech-started`, `prefrontal.speech-finished`, `prefrontal.speech-stopped`, `prefrontal.speech-error`
- `prefrontal.brain-completed`, `prefrontal.brain-failed`, `prefrontal.page-changed`, `prefrontal.navigation-session-updated`, `prefrontal.navigation-sync-updated`, `prefrontal.brain-cancelled`
- `prefrontal.requirements-synced`, `prefrontal.personality-synced`, `prefrontal.pip-opened`, `prefrontal.pip-closed`, `prefrontal.muted`, `prefrontal.unmuted`, `prefrontal.cancel`
- Reacciones catalogadas: `llm.{status,progress,session-created,streamed,intent,quota,error}`, `session-memory.{hydrated,rotation-ready,error}`

### Outputs (hacia `OffscreenAssistantUca` y sus hijos):
- `prefrontal.suitability`, `prefrontal.progress`, `prefrontal.available`, `prefrontal.ready`, `prefrontal.status-changed`, `prefrontal.speech-stream`, `prefrontal.speak`, `prefrontal.brain-turn`, `prefrontal.brain-set-sync`, `prefrontal.error`
- Comandos internos: `llm.{configure,available,download,create-session,stream,append,cancel}`, `session-memory.{hydrate,persist,rotate-quota,confirm-rotated,reset-rotation}`

## Invariants
- `body: {} as PrefrontalBody` (`UCA_CHILD_NON_EMPTY_BODY`), cero campos de instancia (`UCA_NO_INSTANCE_FIELDS`), cero `async`/`await`/`timers` (`UCA_NO_ASYNC_OR_TIMER`), cero `chrome.*` y cero DOM.
- `1 Handler = 1 Pulso`, `NO_MIX_UPDATE_AND_PULSE`, `SINGLE_RETURN`, `MAX_BRANCH_DEPTH <= 1`, `NO_NESTED_CALL_AS_ARG`, `SINGLE_CALL_SITE_AFTER_BRANCH`, `CONSTANTS_NO_LOGIC`, `SCHEMA_NO_LOGIC`, `TYPES_NO_LOGIC` (`z.infer`).
- **0 ms de latencia añadida**: `prefrontal.speech-stream` reenvía la referencia directa del `ReadableStream<string>` por el trampolín síncrono de `uca-core`.
- **Gate real `brain: true/false` y flujo pausado en barge-in (`pausedFlowGoal`)**: `prefrontalTurnResponseSchema` expone `brain: z.boolean()`; `handleLlmIntent` solo emite `prefrontal.brain-turn` cuando `brain === true`, evitando despertar `Brain` en chitchat puro. Al recibir `prefrontal.brain-cancelled { pausedGoal }`, almacena `pausedFlowGoal` dentro de `<context>` para consultar brevemente al usuario si retomar o detener la tarea ante interrupciones ambiguas (o actuar directo ante órdenes claras) y se limpia al emitir `handleLlmIntent` o al mutear/cerrar PiP. `[VISUAL_EVENT_CONTEXT]` expone también `Goal: ... (status: ...)` cuando `Brain` reporta una validación de objetivo.
- **0 ms `<personality_memory>` & `<episodic_memory>` injection**: caches `personalityProfile` (`{ overridePersonality, overrideTone, overrideBehavior, activeDirectives }`) and Tier-3 `episodicMemory` pushed asynchronously by `Hippocampus` via `prefrontal.personality-synced` and injects them straight into `<context>` with zero runtime inference latency (available even when `brain: false`). Also skips `brain-set-sync` ping-pong and empty `llm.append` on `page-changed`.
- **Prompts abstractos, saludo por franja horaria/tiempo transcurrido y arranque limpio (`ASSISTANT_ABSTRACT_PROMPTS_NO_HARDCODED_SPEECH`)**: `handleLlmStatus('available')` solo reporta `prefrontal.available` sin precalentar especulativamente una sesión local `PromptApi` desechable antes de recibir `prefrontal.prepare` (`Setup` → `LOCAL_FIRST`, `Explore` → `REMOTE_FIRST`). `handlePrepare({ isExploring: true })` precalienta directamente en `REMOTE_FIRST`; `handleLlmStatus`, `handleLlmSessionCreated`, `handleConfigure`, `handleDownload` y `handlePrepare` limpian atómicamente `availableResult` y campos `pending*` no relacionados para evitar reemisiones obsoletas en `Capability.dispatchQueue`. `handleSessionMemoryHydrated` extrae únicamente `lastSessionAt` sin cargar diálogos, resúmenes ni `activePageTitle` de sesiones pasadas, y `formatTurnContext` inyecta `dateNow`, `currentDateTime` (ISO local), `hasOpenWebPage`, `openTabsCount` (derivados exclusivamente de `navigationSession` vivo) y, al abrir el PiP, `lastSessionDateTime`, `elapsedMinutesSinceLastSession` e `isSameCalendarDay` en `<context>`. `buildPipOpenedExplorePatch` abre siempre una sesión limpia con `PIP_OPEN_GREETING_DIRECTIVE`, saludando cordialmente según la hora del día y el tiempo desde la última sesión (usando `userName` o pidiéndolo brevemente) y preguntando abiertamente qué quiere hacer el usuario sin recitar sesiones antiguas ni simular webs abiertas cuando `hasOpenWebPage === false`.
