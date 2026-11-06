# Browser (`@nhiko/capability-browser`)

- **Kind**: Capability (`Capability<Body>`)
- **ID**: `browser`
- **Source Files**: `src/constants.mts`, `src/index.mts`, `src/schema.mts`, `src/types.mts`
- **AIM**: Detectar y transmitir reactivamente el contexto de entorno del navegador, idioma preferido, viewport y pantalla

## Signal Contract (`SignalType`)
- `SignalType.DETECT` = `"browser.detect"`
- `SignalType.DETECTED` = `"browser.detected"`
- `SignalType.CHANGED` = `"browser.changed"`
- `SignalType.DESTROY` = `"browser.destroy"`
- `SignalType.DESTROYED` = `"browser.destroyed"`

## Disposition Inputs (`inputs`)
| Signal | Handler | DataType | Schema | Description |
| :--- | :--- | :--- | :--- | :--- |
| `SignalType.DETECT` | `handleDetect` | `DataType.DETECT_PAYLOAD` | `detectPayloadSchema` | Solicitar captura actualizada del contexto de navegador, idioma preferido y viewport |
| `SignalType.DESTROY` | `handleDestroy` | `DataType.DESTROY_PAYLOAD` | `destroyPayloadSchema` | Desvincular escuchadores de ventana y finalizar la sesión de observación |

## Disposition Outputs (`outputs`)
| Signal | DataType | Schema | Description |
| :--- | :--- | :--- | :--- |
| `SignalType.DETECTED` | `DataType.CONTEXT` | `browserContextSchema` | Contexto inicial o bajo demanda del navegador, idioma, viewport y pantalla |
| `SignalType.CHANGED` | `DataType.CONTEXT` | `browserContextSchema` | Contexto actualizado del navegador tras cambio de tamaño, orientación o idioma |
| `SignalType.DESTROYED` | `DataType.DESTROYED_RESULT` | `destroyedResultSchema` | Confirmación de desvinculación de los escuchadores de ventana |

## Body Schema (`bodySchema`) & Payload Schemas
- `id`: `z.string().optional()`
- `context`: `browserContextSchema.optional()`
- **Additional Schemas**: `viewportContextSchema`, `screenContextSchema`, `navigatorContextSchema`, `browserContextSchema`, `detectPayloadSchema`, `destroyPayloadSchema`, `destroyedResultSchema`

## Mandatory Invariants
- **Auto-Detection on Innervation (`onInnervated`)**: `Browser.onInnervated()` schedules `queueMicrotask(...)` to capture browser context, bind window listeners, and emit `SignalType.DETECTED` (`browser.detected`) once all sibling capabilities in the parent UCA's `catalog()` are registered.
- **Canonical Language Resolution (`resolveBrowserLanguage`)**: Normalizes raw navigator tags into canonical BCP-47 tags (`es-ES`, `en-US`, etc.) using `DEFAULT_REGION_BY_SUBTAG`.
- **1 Handler = 1 Pulse**: Every `handle*` method must emit at most one `this.pulse(...)` (or `this.updateDispositionBody(...)`, chaining the next pulse in `handleUpdated`).
- **Single Return**: Every method/function must have at most one `return` statement at the end.
