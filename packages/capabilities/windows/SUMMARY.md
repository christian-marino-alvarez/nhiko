# Windows (`@nhiko/capability-windows`)

- **Kind**: Capability (`Capability<WindowsBody>`)
- **ID**: `windows` / `engine-windows` (Engine) / `offscreen-windows` (Offscreen) / `pages-windows` (Pages) / `shard-windows` (Shard)
- **Package**: `@nhiko/capability-windows`
- **Source Files**: `src/base.mts`, `src/schema.mts`, `src/types.mts`, `src/constants.mts`, `src/engine/index.mts`, `src/engine/offscreen.mts`, `src/pages/index.mts`, `src/shard/index.mts`
- **Scopes**: Engine / Offscreen / Pages / Shard (`./engine`, `./engine/offscreen`, `./pages`, `./shard`, `./constants`, `./types`, `./schema`)
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.3`
- **AIM**: Facade reactivo de la API `chrome.windows` para consulta, gestión y observación de ventanas del navegador en extensiones

## Signal Contract (`SignalType`)

### Comandos de Entrada (Inputs):
- `SignalType.GET` = `"windows.get"`: Obtener ventana por ID (`chrome.windows.get`)
- `SignalType.GET_CURRENT` = `"windows.get-current"`: Obtener ventana actual (`chrome.windows.getCurrent`)
- `SignalType.GET_ALL` = `"windows.get-all"`: Listar todas las ventanas abiertas con sus pestañas (`chrome.windows.getAll`)
- `SignalType.CREATE` = `"windows.create"`: Crear una nueva ventana (`chrome.windows.create`)
- `SignalType.UPDATE` = `"windows.update"`: Actualizar propiedades o foco de una ventana (`chrome.windows.update`)
- `SignalType.REMOVE` = `"windows.remove"`: Cerrar una ventana (`chrome.windows.remove`)

### Outputs:
- `SignalType.GOT` = `"windows.got"`
- `SignalType.CURRENT` = `"windows.current"`
- `SignalType.ALL` = `"windows.all"`
- `SignalType.CREATED` = `"windows.created"`
- `SignalType.UPDATED` = `"windows.updated"`
- `SignalType.REMOVED` = `"windows.removed"`
- `SignalType.ERROR` = `"windows.error"`
- `SignalType.ON_CREATED` = `"windows.on-created"` (`chrome.windows.onCreated`)
- `SignalType.ON_REMOVED` = `"windows.on-removed"` (`chrome.windows.onRemoved`)
- `SignalType.ON_FOCUS_CHANGED` = `"windows.on-focus-changed"` (`chrome.windows.onFocusChanged`)

## Invariantes UCA Implementadas
1. **Pure Facade Pattern**: Facade reactivo 1:1 de `chrome.windows`, sin estado interno en disposition (`WindowsBody = Record<string, never>`).
2. **Single Pulse per Handler (`1 handler = 1 pulse`)**: Cero emisiones duales.
3. **Single Return**: Todos los handlers y métodos implementan un único `return` al final.
4. **Lifecycle Hooks & Cleanup**: Listeners registrados en `onInnervated()` y limpiados en `denervate()`.
