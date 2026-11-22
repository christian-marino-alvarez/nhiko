# Dispatcher UCA (`@nhiko/uca-dispatcher`)

- **Kind**: UCA (`Uca<DispatcherBody>`)
- **ID**: `offscreen-dispatcher`
- **Package**: `@nhiko/uca-dispatcher`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/engine/offscreen.mts`
- **Scopes**: Offscreen (`./engine/offscreen`, `./constants`, `./types`, `./schema`)
- **Catalogs**: `OffscreenLlmUca` (`@nhiko/uca-llm/engine/offscreen`, con `isolatedBridge: true` y `useFreshClone: true`), `OffscreenStorage` (`@nhiko/capability-storage/engine/offscreen`)
- **AIM**: UCA técnica stateless inervada por `OffscreenAssistantUca` que delega su inferencia en `OffscreenLlmUca` (cero acceso directo a `LanguageModel`), persiste requisitos/datos de usuario en `OffscreenStorage` y expone handlers directos por dominio para `navigate`, `interact`, `analyze` y `store`.

## Signal Contract (`SignalType`)
### Direct Inputs (declarados en `disposition.reactTo`):
- `dispatcher.navigate` (`handleNavigate`): `{ userText, goal, context, requirements, workflowState?, tools?, navigationStatus, currentUrl, openTabs, visibleLinks? }` -> acepta descriptores WebMCP dinámicos (`dispatcherToolDescriptorSchema`: `{ name, description, inputSchema, annotations?, targetEvent? }`) o respalda en `{ search, navigate, open_tab, focus, close_tab }` -> compila `responseConstraint` GBNF dinámico (`buildDynamicDispatcherToolJsonSchema`), formatea `AVAILABLE WEBMCP TOOLS:` (`formatDispatcherToolsForPrompt`), poda `args` a `selectedTool.inputSchema.properties` (`pruneToolArgs`) y enruta a `selectedTool?.targetEvent ?? DISPATCHER_TARGET_CALL_EVENT[domain]`. Aplica `sanitizeNavigateDecision` para fundamentar URLs contra contexto y `visibleLinks`, depurar placeholders genéricos en `portal` (`DISPATCHER_INVALID_PORTAL_PLACEHOLDERS`), promover homepages vacías a la URL profunda coincidente de `visibleLinks` y reconvertir URLs/rutas no fundamentadas en `search`.
- `dispatcher.interact` (`handleInteract`): `{ userText, goal, context, requirements, workflowState?, tools?, url, title, clickable, fillable, filters }` -> recibe directamente los objetos estructurados de `PageActionCatalog` (`clickable`: `{ text, selector, role }`, `fillable`: `{ label, placeholder, selector }`, `filters`: `{ label, type, options }`), compila `responseConstraint` WebMCP dinámico (`tools`) o respalda en el catálogo fijo de interacción, aplica `sanitizeInteractDecision` sobre `filter_page` (elimina límites `<= 0`/`null`, borra `minPrice` cuando iguala o supera `maxPrice` sin `requirements.minPrice` coincidente y evita `operation: 'rent'` espurio con presupuestos de compra), poda `args` y enruta según `selectedTool.targetEvent` (`page-interaction.call`, `navigation.call` para `open_tab`/`focus`, o `user-data.call` para `save_property`/`save_appointment`/`save_favorite_page`).
- `dispatcher.analyze` (`handleAnalyze`): `{ userText, goal, context, requirements, workflowState?, tools? }` -> compila `responseConstraint` WebMCP dinámico (`tools`, incluyendo `DISPATCHER_BUILTIN_STORAGE_TOOLS` para `save_user_data`) o respalda en el catálogo fijo de análisis -> enruta a `selectedTool?.targetEvent ?? 'user-data.call'`.
- `dispatcher.store` (`handleStore`): `{ userText, goal, context, requirements, workflowState?, tools?, userData }` -> si recibe `requirements` estructurados sin `userData`, persiste directamente en `OffscreenStorage` (`nhiko:user-data:requirements`) y emite `dispatcher.dispatched` (`user-data.call` / `save_requirements`) sin pisar `pendingInference`; si no, despacha vía LLM con `tools` dinámicas o `DISPATCHER_BUILTIN_STORAGE_TOOLS` (`save_user_data`).
- Persiste `currentGoal` y `currentContext` en `disposition.aim.body` para trazabilidad de cada dominio.

### Outputs:
- `dispatcher.dispatched` (`DispatcherDispatchedResult`)
- `dispatcher.error` (`{ operation, message }`)
- `llm.create-session`, `llm.infer`, `storage.set`

## Invariants
- Cero variables de clase, Single Return, 1 Handler = 1 Pulso estricto (`sessionCreationId`, `inferenceRequestId`, `storageSetEventId`, `dispatchedEventId`, `errorEventId`) y `constants.mts` 100% libre de funciones.
