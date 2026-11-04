# Memory (`@nhiko/capability-memory`)

- **Kind**: Capability (`Capability<Body>`)
- **ID**: `memory`
- **Source Files**: `src/constants.mts`, `src/index.mts`, `src/schema.mts`, `src/types.mts`
- **AIM**: Persistir, cachear y recuperar en memoria local (Storage.local y caché en memoria) las plantillas y composiciones de componentes Web UCA generadas por la Prompt API para reutilizarlas instantáneamente sin re-inferencia

## Signal Contract (`SignalType`)
- `SignalType.GET` = `"memory.get"`
- `SignalType.FOUND` = `"memory.found"`
- `SignalType.SAVE` = `"memory.save"`
- `SignalType.SAVED` = `"memory.saved"`
- `SignalType.REMOVE` = `"memory.remove"`
- `SignalType.REMOVED` = `"memory.removed"`
- `SignalType.CLEAR` = `"memory.clear"`
- `SignalType.CLEARED` = `"memory.cleared"`
- `SignalType.ERROR` = `"memory.error"`

## Disposition Inputs (`inputs`)
| Signal | Handler | DataType | Schema | Description |
| :--- | :--- | :--- | :--- | :--- |
| `SignalType.GET` | `handleGet` | `DataType.GET_PAYLOAD` | `getPayloadSchema` | Consultar si existe una plantilla de componentes Web UCA cacheada para la clave o especificación solicitada |
| `SignalType.SAVE` | `handleSave` | `DataType.SAVE_PAYLOAD` | `savePayloadSchema` | Persistir y cachear en memoria local una plantilla de componentes Web UCA una vez creada |
| `SignalType.REMOVE` | `handleRemove` | `DataType.REMOVE_PAYLOAD` | `removePayloadSchema` | Eliminar una plantilla específica de la caché y del almacenamiento local |
| `SignalType.CLEAR` | `handleClear` | `DataType.CLEAR_PAYLOAD` | `clearPayloadSchema` | Vaciar todas las plantillas cacheadas del espacio de nombres |

## Disposition Outputs (`outputs`)
| Signal | DataType | Schema | Description |
| :--- | :--- | :--- | :--- |
| `SignalType.FOUND` | `DataType.FOUND_RESULT` | `foundResultSchema` | Resultado de la consulta de caché (hit: true con la plantilla encontrada o hit: false) |
| `SignalType.SAVED` | `DataType.SAVED_RESULT` | `savedResultSchema` | Confirmación de plantilla guardada en caché y en Storage.local |
| `SignalType.REMOVED` | `DataType.REMOVED_RESULT` | `removedResultSchema` | Confirmación de plantilla eliminada de la caché |
| `SignalType.CLEARED` | `DataType.CLEARED_RESULT` | `clearedResultSchema` | Confirmación de limpieza total de la caché de plantillas |
| `SignalType.ERROR` | `DataType.ERROR` | `errorResultSchema` | Error emitido durante la lectura o escritura en la memoria de plantillas |

## Body Schema (`bodySchema`) & Payload Schemas
- `id`: `z.string().optional()`
- `namespace`: `z.string().default(DEFAULT_NAMESPACE).optional()`
- `maxEntries`: `z.number().int().positive().default(DEFAULT_MAX_ENTRIES).optional()`
- **Additional Schemas**: `cachedComponentSchema`, `templateRecordSchema`, `getPayloadSchema`, `foundResultSchema`, `savePayloadSchema`, `savedResultSchema`, `removePayloadSchema`, `removedResultSchema`, `clearPayloadSchema`, `clearedResultSchema`, `errorResultSchema`

## Mandatory Invariants
- **1 Handler = 1 Pulse**: Every `handle*` method must emit at most one `this.pulse(...)` (or `this.updateDispositionBody(...)`, chaining the next pulse in `handleUpdated`).
- **Single Return**: Every method/function must have at most one `return` statement at the end.
