# Page (`@nhiko/capability-page`)

- **Kind**: Capability (`Capability<Body>`)
- **ID**: `page`
- **Source Files**: `src/constants.mts`, `src/index.mts`, `src/schema.mts`, `src/types.mts`
- **AIM**: Montar el contenedor raíz de documento en el ámbito Page de Extensio y gestionar la apertura o navegación de las páginas de la extensión

## Signal Contract (`SignalType`)
- `SignalType.RENDER` = `"page.render"`
- `SignalType.RENDERED` = `"page.rendered"`
- `SignalType.NAVIGATE` = `"page.navigate"`
- `SignalType.NAVIGATED` = `"page.navigated"`
- `SignalType.ACTION_CLICKED` = `"page.action-clicked"`

## Disposition Inputs (`inputs`)
| Signal | Handler | DataType | Schema | Description |
| :--- | :--- | :--- | :--- | :--- |
| `SignalType.RENDER` | `handleRender` | `DataType.RENDER_PAYLOAD` | `renderPayloadSchema` | Asegurar el contenedor raíz del documento y aplicar el título de la página en el ámbito Page de Extensio |
| `SignalType.NAVIGATE` | `handleNavigate` | `DataType.RENDER_PAYLOAD` | `renderPayloadSchema` | Navegar a otra página de la extensión |

## Disposition Outputs (`outputs`)
| Signal | DataType | Schema | Description |
| :--- | :--- | :--- | :--- |
| `SignalType.RENDERED` | `DataType.BODY` | `bodySchema` | Confirmación de que el contenedor raíz del documento y el ámbito Page de Extensio están listos |
| `SignalType.NAVIGATED` | `DataType.RENDER_PAYLOAD` | `renderPayloadSchema` | Confirmación de navegación hacia otra página de la extensión |
| `SignalType.ACTION_CLICKED` | `DataType.ACTION_CLICKED_PAYLOAD` | `actionClickedPayloadSchema` | Señal emitida cuando el usuario hace clic en el icono de la extensión y Page abre o enfoca la página activa |

## Body Schema (`bodySchema`) & Payload Schemas
- `id`: `z.string().optional()`
- `namespace`: `z.string().optional()`
- `rootElementId`: `z.string().optional()`
- `title`: `z.string().optional()`
- `status`: `z.string().optional()`
- `path`: `z.string().optional()`
- **Additional Schemas**: `renderPayloadSchema`, `actionClickedPayloadSchema`

## Mandatory Invariants
- **1 Handler = 1 Pulse**: Every `handle*` method must emit at most one `this.pulse(...)` (or `this.updateDispositionBody(...)`, chaining the next pulse in `handleUpdated`).
- **Single Return**: Every method/function must have at most one `return` statement at the end.
