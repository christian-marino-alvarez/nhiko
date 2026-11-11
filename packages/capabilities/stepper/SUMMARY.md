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
| `assistant.download` | `handleAssistantDownload` | - | - | Reaccionar al inicio de descarga del modelo para activar spinner en paso 1 |
| `assistant.ready` | `handleAssistantReady` | - | - | Reaccionar a modelo listo para completar paso 1 y activar paso 2 |
| `setup.request-mic` | `handleRequestMic` | - | - | Reaccionar a solicitud de micrófono para activar spinner en paso 2 |
| `setup.mic-granted` | `handleMicGranted` | - | - | Reaccionar a concesión de micrófono para completar paso 2 y activar paso 3 |

## Disposition Outputs (`outputs`)
| Signal | DataType | Schema | Description |
| :--- | :--- | :--- | :--- |
| `SignalType.RENDERED` | `RenderedResult` | `renderedResultSchema` | Confirmación de Stepper renderizado en el DOM |
| `SignalType.UPDATED` | `UpdatedResult` | `updatedResultSchema` | Confirmación de Stepper actualizado en el DOM |
| `SignalType.REMOVED` | `RemovedResult` | `removedResultSchema` | Confirmación de Stepper eliminado del DOM |

## Body Schema (`bodySchema`) & Payload Schemas
- `containerId`: `z.string().optional()`
- `activeStep`: `z.number().int().min(1).optional()`
- `steps`: `z.array(stepDefinitionSchema).optional()`
- `isMounted`: `z.boolean().optional()`
- `lastError`: `z.string().optional()`

## Mandatory Invariants
- **1 Handler = 1 Pulse**: Cada método handler emite estrictamente a lo sumo una señal `pulse` o actualiza su disposición.
- **Single Return**: Cada función contiene a lo sumo una sentencia `return`.
- **Material Design 3**: Aplica tokens y clases M3 de forma reactiva y encapsulada (estados `pending`, `active`, `loading`, `completed` con spinner dinámico y checkmark), liberando a los orquestadores de manipulación imperativa del DOM.
