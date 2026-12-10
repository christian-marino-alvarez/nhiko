# DeviceSelector (`@nhiko/capability-device-selector`)

- **Kind**: Capability (`Capability<DeviceSelectorBody>`)
- **ID**: `device-selector`
- **Package**: `@nhiko/capability-device-selector`
- **Source Files**: `src/constants.mts`, `src/pages/index.mts`, `src/schema.mts`, `src/types.mts`
- **Scopes**: Pages (`./pages`, `./constants`, `./types`, `./schema`)
- **AIM**: Renderizar y gestionar la selección interactiva de dispositivos de audio (micrófonos) conforme a Material Design 3 en el DOM

## Signal Contract (`SignalType`)
- `SignalType.RENDER` = `"device-selector.render"`
- `SignalType.UPDATE` = `"device-selector.update"`
- `SignalType.REMOVE` = `"device-selector.remove"`
- `SignalType.RENDERED` = `"device-selector.rendered"`
- `SignalType.UPDATED` = `"device-selector.updated"`
- `SignalType.REMOVED` = `"device-selector.removed"`
- `SignalType.CHANGE` = `"device-selector.change"`
- `SignalType.ERROR` = `"device-selector.error"`

## Disposition Inputs (`inputs`)
| Signal | Handler | DataType | Schema | Description |
| :--- | :--- | :--- | :--- | :--- |
| `SignalType.RENDER` | `handleRender` | `RenderPayload` | `renderPayloadSchema` | Renderizar el selector de dispositivos conforme a Material Design 3 |
| `SignalType.UPDATE` | `handleUpdate` | `UpdatePayload` | `updatePayloadSchema` | Actualizar la lista de dispositivos o dispositivo seleccionado |
| `SignalType.REMOVE` | `handleRemove` | `RemovePayload` | `removePayloadSchema` | Eliminar el selector de dispositivos del DOM |

## Disposition Outputs (`outputs`)
| Signal | DataType | Schema | Description |
| :--- | :--- | :--- | :--- |
| `SignalType.RENDERED` | `RenderedResult` | `renderedResultSchema` | Confirmación de selector renderizado en el DOM |
| `SignalType.UPDATED` | `UpdatedResult` | `updatedResultSchema` | Confirmación de selector actualizado en el DOM |
| `SignalType.REMOVED` | `RemovedResult` | `removedResultSchema` | Confirmación de selector eliminado del DOM |
| `SignalType.CHANGE` | `ChangePayload` | `changePayloadSchema` | Evento emitido al seleccionar un nuevo micrófono |

## Body Schema (`bodySchema`) & Payload Schemas
- `containerId`: `z.string().optional()`
- `devices`: `z.array(deviceOptionSchema).optional()` (`deviceId`, `label`, `isDefault`)
- `selectedDeviceId`: `z.string().optional()`
- `isMounted`: `z.boolean().optional()`
- `lastError`: `z.string().optional()`
- `pendingRendered`, `pendingUpdated`, `pendingRemoved`, `pendingChange`: slots semánticos nullable de salida (con `timestamp?: number` en `renderedResultSchema`, `updatedResultSchema`, `removedResultSchema`, `changePayloadSchema`).

## Mandatory Invariants
- **1 Handler = 1 Pulse y Causalidad Reactiva (`NO_MIX_UPDATE_AND_PULSE`)**: Cada método handler actualiza `disposition.aim.body` limpiando los slots `pending*` hermanos vía `buildClearedOutputSlotsPatch()` con `timestamp` único (`WeakMap`), y todas las emisiones salen por `@onDispositionPresent` al final de la clase (`cero *EventId`, `cero as any`).
- **Single Return**: Cada función contiene a lo sumo una sentencia `return`.
- **Material Design 3**: Encapsula el contenedor tonal `#FAF8F5`, selector sin bordes nativos bruscos, icono vectorial SVG de micrófono y flecha chevron, borde hover/focus `#C89B5E`, liberando a los orquestadores de manipulación directa del DOM.

