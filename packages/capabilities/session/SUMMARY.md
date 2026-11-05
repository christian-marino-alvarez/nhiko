# Session (`@nhiko/capability-session`)

- **Kind**: Capability (`Capability<Body>`)
- **ID**: `session`
- **Source Files**: `src/constants.mts`, `src/index.mts`, `src/schema.mts`, `src/types.mts`
- **AIM**: Gestionar y persistir el snapshot de la sesión conversacional en `localStorage` (y `chrome.storage.local`), controlar la vigencia temporal del saludo tras 15 minutos de inactividad y generar el resumen contextual con la Summarizer API de Chrome.

## Signal Contract (`SignalType`)
- `SignalType.GET` = `"session.get"`
- `SignalType.UPDATE` = `"session.update"`
- `SignalType.STATE` = `"session.state"`
- `SignalType.UPDATED` = `"session.updated"`
- `SignalType.EXPIRED` = `"session.expired"`
- `SignalType.ERROR` = `"session.error"`

## Disposition Inputs (`inputs`)
| Signal | Handler | DataType | Schema | Description |
| :--- | :--- | :--- | :--- | :--- |
| `SignalType.GET` | `handleGet` | `DataType.GET_PAYLOAD` | `getPayloadSchema` | Recuperar y validar el `SessionSnapshot` persistido en `localStorage` evaluando la expiración temporal de `saludo` |
| `SignalType.UPDATE` | `handleUpdate` | `DataType.UPDATE_PAYLOAD` | `updatePayloadSchema` | Fusionar incrementalmente `snapshotUpdated` y `lastIteration` en el `SessionSnapshot`, persistir en `localStorage`, añadir el turno al historial (`nhiko:assistant:session-history`, máx. `SESSION_HISTORY_MAX_TURNS`), reiniciar el timer de 15 minutos y programar la síntesis de `resumen` con `Summarizer` API |

## Disposition Outputs (`outputs`)
| Signal | DataType | Schema | Description |
| :--- | :--- | :--- | :--- |
| `SignalType.STATE` | `DataType.STATE_PAYLOAD` | `statePayloadSchema` | Emitir el `SessionSnapshot` hidratado al iniciar (`onInnervated`) o consultar la sesión |
| `SignalType.UPDATED` | `DataType.STATE_PAYLOAD` | `statePayloadSchema` | Emitir el `SessionSnapshot` actualizado tras aplicar los cambios de una iteración o resumen |
| `SignalType.EXPIRED` | `DataType.STATE_PAYLOAD` | `statePayloadSchema` | Notificar que han transcurrido 15 minutos sin actividad y `saludo.value` ha pasado a `false` |
| `SignalType.ERROR` | `DataType.ERROR_PAYLOAD` | `errorPayloadSchema` | Notificar un error en la gestión del `SessionSnapshot` |

## Body Schema (`bodySchema`) & Payload Schemas
- `id`: `z.string().optional()`
- `language`: `z.string().optional()`
- `storageKey`: `z.string().optional()`
- `inactivityTimeoutMs`: `z.number().optional()`
- **Additional Schemas**: `housingOperationTypeSchema`, `housingTypeSchema`, `housingConditionSchema`, `housingExtraFeatureSchema`, `housingRequirementSchema`, `favoritePageSchema`, `saludoStateSchema`, `lastIterationSchema`, `sessionSnapshotSchema`, `snapshotUpdatedSchema`, `getPayloadSchema`, `updatePayloadSchema`, `statePayloadSchema`, `errorPayloadSchema`

## Mandatory Invariants
- **1 Handler = 1 Pulse**: Every `handle*` method must emit at most one `this.pulse(...)`.
- **Single Return**: Every method/function must have at most one `return` statement at the end.

