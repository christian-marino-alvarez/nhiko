# Dispatcher UCA (`@nhiko/uca-dispatcher`)

- **Kind**: UCA (`Uca<DispatcherBody>`)
- **ID**: `offscreen-dispatcher`
- **Package**: `@nhiko/uca-dispatcher`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/engine/offscreen.mts`
- **Scopes**: Offscreen (`./engine/offscreen`, `./constants`, `./types`, `./schema`)
- **Catalogs**: `OffscreenLlmUca` (`@nhiko/uca-llm/engine/offscreen`, con `isolatedBridge: true` y `useFreshClone: true`)
- **AIM**: UCA técnica *stateless* y **100 % agnóstica de dominio** inervada por `@nhiko/uca-turn-coordinator` que recibe un lote dinámico de descriptores WebMCP (`tools: DispatcherToolDescriptor[]`), compila su `responseConstraint` GBNF (`buildDynamicDispatcherToolJsonSchema`) y su sección de prompt (`formatDispatcherToolsForPrompt`), delega la selección `{ tool, args }` en `OffscreenLlmUca` (`intent: 'tooling'`, omitiendo la creación anticipada de `PromptApi` local en arranque cuando `__NHIKO_FIREBASE_ENABLED__` está activo para eliminar contención de GPU), valida que la herramienta pertenezca al catálogo activo, poda `args` a `selectedTool.inputSchema.properties` (`pruneToolArgs`) y emite `dispatcher.dispatched` con el `targetEvent` declarado por el descriptor. Cero acoplamiento a `Storage`, `UserData`, `Navigation`, `PageInteraction` ni heurísticas inmobiliarias.

## Signal Contract (`SignalType`)
### Direct Inputs (declarados en `disposition.reactTo`):
- `dispatcher.dispatch` (`handleDispatch`): `{ requestId?, language?, workflowState?, instruction?, userText, goal?, context?, tools: DispatcherToolDescriptor[] }`.
- `llm.session-created` (`handleLlmSessionCreated`), `llm.response` (`handleLlmResponse`), `llm.error` (`handleLlmError`).

### Outputs:
- `dispatcher.dispatched` (`DispatcherDispatchedResult`: `{ requestId?, workflowState?, targetEvent, name, tool, args, arguments, supported, callId, timestamp }`)
- `dispatcher.error` (`{ operation, message }`)
- `llm.create-session`, `llm.infer` (`{ prompt, intent: 'tooling', systemInstruction: DISPATCHER_SYSTEM_INSTRUCTION, tools, useFreshClone: true, omitResponseConstraintInput: true, responseConstraint }`)

## Invariants
- Cero variables de clase, Single Return, 1 Handler = 1 Pulso estricto (`sessionCreationId`, `inferenceRequestId`, `dispatchedEventId`, `errorEventId`), cero dependencias de almacenamiento ni dominios de negocio, y `constants.mts` 100 % libre de funciones.
