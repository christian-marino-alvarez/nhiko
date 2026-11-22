# Workflow Capability (`@nhiko/capability-workflow`)

- **Kind**: Capability (`Capability<WorkflowBody>`)
- **ID**: `workflow`
- **Package**: `@nhiko/capability-workflow`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/engine/offscreen.mts`, `src/engine/index.mts`
- **Scopes**: Engine / Offscreen (`./engine`, `./engine/offscreen`, `./constants`, `./schema`, `./types`)
- **AIM**: Gestionar de forma desacoplada la máquina de estados del workflow (`analize | speak | navigate | interaction`), validar sus transiciones, formatear el bloque compacto `[MAQUINA DE ESTADOS]` y el esquema para el SystemPrompt, y sincronizar los estados con la navegación web activa.

## Signal Contract (`SignalType`)
### Inputs:
- `workflow.configure` (`handleConfigure`): Hidrata o reconfigura el snapshot completo de `WorkflowStateMachine`.
- `workflow.transition` (`handleTransition`): Aplica una transición validada `{ activeName, nextState, status, transition }`.
- `workflow.sync-navigation` (`handleSyncNavigation`): Sincroniza `WorkflowStateMachine` con la URL y el estado de carga de navegación.
- `workflow.prepare-turn` (`handlePrepareTurn`): Evalúa el estado actual y construye el prompt completo del turno con `[SESIÓN DE ASISTENTE]`, `[MAQUINA DE ESTADOS]`, pestañas y página activa.
- `workflow.reset` (`handleReset`): Reinicia la máquina de estados a `DEFAULT_WORKFLOW_BODY`.

### Outputs:
- `workflow.state`: Snapshot actualizado `{ machine: WorkflowStateMachine }`.
- `workflow.transitioned`: Confirmación tras una transición explícita `{ machine: WorkflowStateMachine }`.
- `workflow.turn-ready`: Prompt de inferencia listo `{ prompt, userText, machine }` para `Assistant`.
- `workflow.error`: Error de validación o transición `{ operation, message }`.

## Invariants
- Cero variables de instancia; todo el estado reside en `disposition.aim.body` (`WorkflowBody`).
- `1 Handler = 1 Pulso` estricto y `Single Return` en todos los métodos.
- `constants.mts` 100% libre de funciones (`DEFAULT_WORKFLOW_BODY.machine.current` inicia en `'speak'`; `analize` queda acotado exclusivamente a consultas de datos guardados o RAG técnico como tasación, hipoteca, Euríbor o informe, prohibiendo saltos desde `speak`/`navigate`/`interaction` hacia `analize` por aportar criterios de búsqueda o confirmaciones).
- **WebMCP Tool Alignment (`DEFAULT_WORKFLOW_STATES[state].tools`)**: cada estado declara exclusivamente nombres canónicos reales de herramientas WebMCP (`analize`: herramientas de `UserData` + `save_user_data`; `speak`: `[]`; `navigate`: 12 herramientas de `Navigation` sin `move_tab`/`ungroup_tabs`/`discard_tab`; `interaction`: 6 de `PageInteraction` + `open_tab`, `focus`, `save_property`, `save_appointment`, `save_favorite_page`, sin el fantasma `summarize_page`).
