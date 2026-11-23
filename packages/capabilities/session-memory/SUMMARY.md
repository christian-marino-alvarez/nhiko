# SessionMemory Capability (`@nhiko/capability-session-memory`)

- **Kind**: Capability (`Capability<SessionMemoryBody>`)
- **ID**: `session-memory`
- **Package**: `@nhiko/capability-session-memory`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/engine/offscreen.mts`, `src/engine/index.mts`
- **Scopes**: Engine / Offscreen (`./engine`, `./engine/offscreen`, `./constants`, `./schema`, `./types`)
- **AIM**: Gestionar la persistencia de la memoria conversacional (`nhiko.assistant.session.memory` en `chrome.storage.local` con fallback a `localStorage`), preservar el objetivo raíz (`resolveSessionGoalCandidate`), acumular y deduplicar turnos (`appendConversationTurn`), preparar transiciones `Setup → Explore` (`resolveExploreTransitionPlan`) y orquestar la rotación de contexto ante presión de cuota (`>= 80%` u `overflow`) mediante Chrome Built-in AI `Summarizer` con fallback extractivo determinista (`buildExtractiveFallbackSummary` + `buildExploreRotationSeedPrompts`, reteniendo `DEFAULT_EXPLORE_RETAINED_TURNS = 4`).

## Signal Contract (`SignalType`)
### Inputs:
- `session-memory.hydrate` (`handleHydrate`): Hidrata la sesión persistida desde almacenamiento local.
- `session-memory.persist` (`handlePersist`): Persiste el snapshot actualizado de `ConversationSession`.
- `session-memory.rotate-quota` (`handleRotateQuota`): Evalúa la cuota de contexto con guardia de enfriamiento (`15 s`), resume el diálogo con `Summarizer` (o fallback extractivo) y prepara los `seedPrompts` para clonación limpia.
- `session-memory.confirm-rotated` (`handleConfirmRotated`): Libera el bloqueo de rotación al confirmarse `llm.session-created`.
- `session-memory.reset-rotation` (`handleResetRotation`): Reinicia el estado de rotación en vuelo al cerrar PiP.

### Outputs:
- `session-memory.hydrated`: Emite `{ id, goal, navigationSessionId, status, workflow?, timestamp, summary?, dialogs, initialPrompts }`.
- `session-memory.persisted`: Emite `{ key, timestamp }`.
- `session-memory.rotation-ready`: Emite `{ mode, summary, retainedTurns, seedPrompts, usedFallback? }`.
- `session-memory.error`: Emite `{ operation, message }`.

## Invariants
- Cero variables de clase (instancia nativa `Summarizer` y bloqueo de rotación aislados en `WeakMap<OffscreenSessionMemory, SessionMemoryRuntime>`).
- `1 Handler = 1 Pulso` estricto y `Single Return` en todos los métodos y funciones.
- `constants.mts` 100% libre de funciones (`CONSTANTS_NO_LOGIC`) y código fuente estrictamente en inglés (`CODE_IN_ENGLISH`).
