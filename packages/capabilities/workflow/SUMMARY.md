# Workflow Capability (`@nhiko/capability-workflow`)

- **Kind**: Capability (`Capability<WorkflowBody>`)
- **ID**: `workflow`
- **Package**: `@nhiko/capability-workflow`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/engine/offscreen.mts`, `src/engine/index.mts`
- **Scopes**: Engine / Offscreen (`./engine`, `./engine/offscreen`, `./constants`, `./schema`, `./types`)
- **AIM**: Gobernador determinista único de la máquina de estados del workflow (`analize | speak | navigate | interaction`): pre-calcula `plannedState` e inyecta `[DECISIÓN DETERMINISTA DE WORKFLOW]` en `workflow.prepare-turn`, resuelve y sanea determinísticamente cada transición de usuario o resultado de herramienta (`toolOutcome`) en `workflow.transition` (`resolveDeterministicTurnTarget`, `resolveValidatedTransition`), formatea `[MAQUINA DE ESTADOS]` y el esquema para el SystemPrompt, y sincroniza los estados con la navegación web activa.

## Signal Contract (`SignalType`)
### Inputs:
- `workflow.configure` (`handleConfigure`): Hidrata o reconfigura el snapshot completo de `WorkflowStateMachine`.
- `workflow.transition` (`handleTransition`): Resuelve determinísticamente y aplica la transición (`{ activeName?, nextState?, status?, transition?, navigationStatus?, incomingState?, fallbackWorkflowState?, originState?, userText?, currentUrl?, hasAssistantOffer?, needsFreshSearch?, pendingOnpageSearchDecision?, onpageSearchChoice?, toolOutcome? }`), bloqueando saltos espurios a `analize`, imponiendo `navigate` en `idle`/`onsearch` o `speak` (pregunta de 3 opciones: nueva pestaña, reemplazar o filtrar) en `onpage` cuando `needsFreshSearch` es true, enrutando la selección/apertura de enlaces o resultados visibles en cualquier página web cargada (`onsearch` u `onpage`) hacia `interaction` (`click_element`), resolviendo `onpageSearchChoice` (`new_tab`/`replace` -> `navigate`, `filter` -> `interaction`), impidiendo falsos `blocked` sin intención explícita de cancelar, y cerrando resultados/errores de tools (`toolOutcome`: `analyze -> speak`, `navigate/interact -> interaction` si hay página web cargada o `speak` si `idle`).
- `workflow.sync-navigation` (`handleSyncNavigation`): Sincroniza `WorkflowStateMachine` con la URL y el estado de carga de navegación.
- `workflow.prepare-turn` (`handlePrepareTurn`): Evalúa determinísticamente `plannedState` / `isActionTurn` (incluyendo `needsFreshSearch` y `WORKFLOW_ONPAGE_SEARCH_CHOICE_DIRECTIVE` en `onpage`) y construye el prompt completo del turno con `[SESIÓN DE ASISTENTE]` (incluyendo `goal` estable, `requirements` acumulados y `plannedState`), `[MAQUINA DE ESTADOS]`, directiva determinista de acción breve, pestañas y página activa.
- `workflow.reset` (`handleReset`): Reinicia la máquina de estados a `DEFAULT_WORKFLOW_BODY`.

### Outputs:
- `workflow.state`: Snapshot actualizado `{ machine: WorkflowStateMachine }`.
- `workflow.transitioned`: Confirmación tras una transición explícita `{ machine: WorkflowStateMachine }`.
- `workflow.turn-ready`: Prompt de inferencia listo `{ prompt, userText, machine, plannedState?, isActionTurn? }` para `Assistant`.
- `workflow.error`: Error de validación o transición `{ operation, message }`.

## Invariants
- Cero variables de instancia; todo el estado reside en `disposition.aim.body` (`WorkflowBody`).
- `1 Handler = 1 Pulso` estricto y `Single Return` en todos los métodos.
- `constants.mts` 100% libre de funciones (`DEFAULT_WORKFLOW_BODY.machine.current` inicia en `'speak'`; `analize` queda acotado exclusivamente a consultas de datos guardados o RAG técnico como tasación, hipoteca, Euríbor o informe, prohibiendo saltos desde `speak`/`navigate`/`interaction` hacia `analize` por aportar criterios de búsqueda o confirmaciones).
- **WebMCP Tool Alignment & State Dispatch Directives (`DEFAULT_WORKFLOW_STATES[state].tools`, `DEFAULT_WORKFLOW_DISPATCH_INSTRUCTIONS`, `resolveAuthorizedWorkflowTools` & `buildWorkflowDispatchBundle`)**: cada estado declara exclusivamente nombres canónicos reales de herramientas WebMCP (`analize`: 9 herramientas de `UserData` incluyendo `save_user_data`; `speak`: `[]`; `navigate`: 12 herramientas de `Navigation` sin `visibleLinks` ni `href`; `interaction`: 6 de `PageInteraction` + `open_tab`, `focus`, `save_property`, `save_appointment`, `save_favorite_page`, recibiendo `links` por texto limpio para `click_element`), custodia en `DEFAULT_WORKFLOW_DISPATCH_INSTRUCTIONS` la directiva operativa por estado y resuelve determinísticamente en `schema.mts` los descriptores autorizados y el bundle `dispatcher.dispatch` + `turnContext`.
