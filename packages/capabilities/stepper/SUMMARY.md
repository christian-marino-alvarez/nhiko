# Stepper (`@nhiko/capability-stepper`)

- **Kind**: Capability (`Capability<StepperBody>`)
- **ID**: `stepper`
- **Package**: `@nhiko/capability-stepper`
- **Source Files**: `src/constants.mts`, `src/pages/index.mts`, `src/schema.mts`, `src/types.mts`
- **Scopes**: Pages (`./pages`, `./constants`, `./types`, `./schema`)
- **AIM**: Renderizar y actualizar un indicador de pasos (Stepper / Steps Bar) conforme a Material Design 3 en el DOM

## Signal Contract (`SignalType`)
- `SignalType.RENDER` = `"stepper.render"`
- `SignalType.UPDATE` = `"stepper.update"`
- `SignalType.REMOVE` = `"stepper.remove"`
- `SignalType.RENDERED` = `"stepper.rendered"`
- `SignalType.UPDATED` = `"stepper.updated"`
- `SignalType.REMOVED` = `"stepper.removed"`
- `SignalType.ERROR` = `"stepper.error"`

## Disposition Inputs (`inputs`)
| Signal | Handler | DataType | Schema | Description |
| :--- | :--- | :--- | :--- | :--- |
| `SignalType.RENDER` | `handleRender` | `RenderPayload` | `renderPayloadSchema` | Renderizar el componente Stepper conforme a Material Design 3 |
| `SignalType.UPDATE` | `handleUpdate` | `UpdatePayload` | `updatePayloadSchema` | Actualizar el estado o paso activo del Stepper |
| `SignalType.REMOVE` | `handleRemove` | `RemovePayload` | `removePayloadSchema` | Eliminar el Stepper del DOM |

## Disposition Outputs (`outputs`)
| Signal | DataType | Schema | Description |
| :--- | :--- | :--- | :--- |
| `SignalType.RENDERED` | `RenderedResult` | `renderedResultSchema` | Confirmación de Stepper renderizado en el DOM |
| `SignalType.UPDATED` | `UpdatedResult` | `updatedResultSchema` | Confirmación de Stepper actualizado en el DOM |
| `SignalType.REMOVED` | `RemovedResult` | `removedResultSchema` | Confirmación de Stepper eliminado del DOM |

## Body Schema (`bodySchema`) & Payload Schemas
- `containerId`: `z.string().optional()`
- `activeStep`: `z.number().int().min(1).optional()`
- `allCompleted`: `z.boolean().optional()` (marca todos los pasos como completados con checkmark `✓` al culminar el flujo de exploración)
- `steps`: `z.array(stepDefinitionSchema).optional()` (`id`, `label`, `index`, `state`, `icon`)
- `isMounted`: `z.boolean().optional()`
- `lastError`: `z.string().optional()`
- `pendingRendered`, `pendingUpdated`, `pendingRemoved`: slots semánticos nullable de salida (con `timestamp?: number` en `renderedResultSchema`, `updatedResultSchema`, `removedResultSchema`).

## 3 Pasos Canónicos e Iconografía Material Design 3
1. **Paso 1 - Nhiko (`model`)**: Icono Material `person`. Inicialización y configuración de Nhiko como compañero de IA local.
2. **Paso 2 - Micrófono (`mic`)**: Icono Material `mic`. Presentación del asistente, explicación por voz y selección de hardware de micrófono.
3. **Paso 3 - Voz (`voice-check`)**: Icono Material `record_voice_over`. Prueba y comprobación de vocalización y transcripción en tiempo real antes de abrir la exploración.

## Mandatory Invariants
- **1 Handler = 1 Pulse y Causalidad Reactiva (`NO_MIX_UPDATE_AND_PULSE`)**: Cada método handler actualiza `disposition.aim.body` limpiando los slots `pending*` hermanos vía `buildClearedOutputSlotsPatch()` con `timestamp` único (`WeakMap`), y todas las emisiones salen por `@onDispositionPresent` al final de la clase (`cero *EventId`, `cero as any`).
- **Single Return**: Cada función contiene a lo sumo una sentencia `return`.
- **Material Design 3**: Aplica tokens y clases M3 de forma reactiva y encapsulada (estados `pending`, `active`, `loading`, `completed` con spinner dinámico, checkmark e iconografía Material vectorial SVG integrada), liberando a los orquestadores de manipulación imperativa del DOM.
- **Preservación Invariante de Estados Previos**: En `handleUpdate`, cuando se actualiza `activeStep`, todos los pasos con `index < activeStep` quedan preservados de forma determinista e inmutable en estado `completed` (checkmark `✓`), evitando que pasos anteriores (como el paso 1) pierdan su marca de verificación al actualizar o seleccionar pasos posteriores.

