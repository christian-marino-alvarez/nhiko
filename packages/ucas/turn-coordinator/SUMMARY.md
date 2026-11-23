# TurnCoordinator UCA (`@nhiko/uca-turn-coordinator`)

- **Kind**: UCA (`Uca<TurnCoordinatorBody>`)
- **ID**: `turn-coordinator` (Engine) / `offscreen-turn-coordinator` (Offscreen)
- **Package**: `@nhiko/uca-turn-coordinator`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/engine/index.mts`, `src/engine/offscreen.mts`
- **Scopes**: Engine / Offscreen (`./engine`, `./engine/offscreen`, `./constants`, `./types`, `./schema`)
- **Catalogs**:
  - `Communication` (`@nhiko/capability-communication/engine/offscreen`)
  - `OffscreenWorkflow` (`@nhiko/capability-workflow/engine/offscreen`)
  - `OffscreenRequirements` (`@nhiko/capability-requirements/engine/offscreen`)
  - `OffscreenTurnContext` (`@nhiko/capability-turn-context/engine/offscreen`)
  - `OffscreenDispatcherUca` (`@nhiko/uca-dispatcher/engine/offscreen`)
- **AIM**: Encapsular la coordinación operativa y de dominio por turno (máquina de estados `OffscreenWorkflow`, coherencia y persistencia de `OffscreenRequirements`, compilación de contexto de página/pestañas `OffscreenTurnContext`, selección de herramientas WebMCP `OffscreenDispatcherUca`, esquemas GBNF ligeros sin `sessionId` ni `timestamp` —`TURN_FEEDBACK_JSON_SCHEMA` `{"speech"}`, `TURN_PENDING_NAVIGATION_JSON_SCHEMA` `{"speech", "state"}` y `buildTurnResponseJsonSchema` `{"state", "speech", "requirements"}` sobre `buildCompactTurnRequirementsJsonSchema`—, y cierre de bucle sobre `navigation.*`, `dom.changed`, `page-interaction.*` y `user-data.*`), desacoplando por completo a `@nhiko/uca-assistant` de los dominios de navegación, interacción DOM, requisitos, workflow y datos de usuario.

## Signal Contract (`SignalType`)
### Inputs:
- `turn-coordinator.sync-runtime` (`handleSyncRuntime`): Sincroniza el estado conversacional en tiempo real de `Assistant` (`assistantStatus`, `language`, `sessionId`, `sessionGoal`, `isPendingNavigationTurn`, `isTurnIntentPending`, `isUserSpeaking`, `lastUserVoiceAt`, `isPipClosed`, `bargeIn`, `recoveredWorkflow`).
- `turn-coordinator.prepare-turn` (`handlePrepareTurn`): Evalúa si existe una carga activa en espera (`evaluateNavigationWaitState` -> `buildPendingNavigationWaitPrompt` con `TURN_PENDING_NAVIGATION_JSON_SCHEMA`) o delega la compilación determinista del turno a `OffscreenWorkflow` (`workflow.prepare-turn`).
- `turn-coordinator.evaluate-intent` (`handleEvaluateIntent`): Reconcilia `requirements` (`evaluateTurnRequirements` -> `requirements.sync` -> `user-data.call`), gestiona cancelaciones de espera (`cancel_navigation`), resuelve elecciones `new_tab | replace | filter` en página activa y solicita la transición determinista en `OffscreenWorkflow` (`workflow.transition` -> `workflow.transitioned` -> `dispatcher.dispatch` -> `CommunicationSignalType.SET`).
- `turn-coordinator.spoken-completed` (`handleSpokenCompleted`): Al finalizar una locución física (`voice.spoken`), drena en orden de prioridad las colas pendientes (`pendingDomFeedback`, `pendingToolFeedbackPrompt`, `pendingTabEventPrompt`) o devuelve la máquina de estados a `'speak'`.
- `turn-coordinator.reset` (`handleReset`): Limpia el estado transitorio y las colas de feedback pendientes.
- Reacciones internas: `communication.changed` (`navigation.exploring`, `navigation.session`, `navigation.changed`, `navigation.tabs`, `navigation.history`, `navigation.error`, `dom.changed`, `page-interaction.catalog`, `page-interaction.result`, `page-interaction.error`, `user-data.result`, `user-data.error`), `workflow.*`, `dispatcher.*`, `requirements.*`, `turn-context.*`.

### Outputs:
- `turn-coordinator.turn-ready`: `{ prompt, userText, workflow?, workflowStatus?, responseConstraint, expectIntent, isWaitTurn, appendContent?, preservedGoal? }`.
- `turn-coordinator.prompt-feedback`: `{ mode: 'think-now' | 'abort-wait-and-think' | 'append-only' | 'queue-updated' | 'resume-listening', prompt?, appendContent?, responseConstraint?, hasPendingFeedback }`.
- `turn-coordinator.session-state`: `{ isExploring?, navigationSessionId?, workflowStatus?, workflow?, responseConstraint? }`.
- `turn-coordinator.error`: `{ operation, message }`.
- `communication.set`, `dispatcher.dispatch`, `requirements.sync`, `requirements.mark-searched`, `turn-context.sync`, `workflow.configure`, `workflow.transition`, `workflow.sync-navigation`, `workflow.prepare-turn`.

## Invariants
- Cero variables de clase (`UCA_NO_INSTANCE_FIELDS`), estado 100 % en `disposition.aim.body` (`TurnCoordinatorBody`).
- Cero `async`/`await` o `Promise` (orquestación 100 % reactiva mediante `updateDisposition` + `@onDispositionChanged`).
- `1 Handler = 1 Pulso` estricto y `Single Return` en todos los métodos y funciones.
- `constants.mts` 100 % libre de funciones (`CONSTANTS_NO_LOGIC`) y código fuente estrictamente en inglés (`CODE_IN_ENGLISH`).
