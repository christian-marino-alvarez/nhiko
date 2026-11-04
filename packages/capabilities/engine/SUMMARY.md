# Engine (`@nhiko/capability-engine`)

- **Kind**: Capability (`Capability<Body>`)
- **ID**: `engine`
- **Source Files**: `src/constants.mts`, `src/index.mts`, `src/schema.mts`, `src/types.mts`
- **AIM**: Gestionar el ciclo de vida del ámbito Engine (Service Worker y creación del contexto Offscreen), escuchar la instalación o clic en el icono de la extensión y abrir la Page de Setup o de Onboarding

## Signal Contract (`SignalType`)
- `SignalType.INSTALL` = `"engine.install"`
- `SignalType.UPGRADE` = `"engine.upgrade"`
- `SignalType.INSTALLED` = `"engine.installed"`
- `SignalType.OPENED` = `"engine.opened"`
- `SignalType.ACTION_CLICKED` = `"engine.action-clicked"`

## Disposition Inputs (`inputs`)
| Signal | Handler | DataType | Schema | Description |
| :--- | :--- | :--- | :--- | :--- |
| `SignalType.INSTALL` | `handleInstall` | `DataType.OPEN_PAYLOAD` | `openPayloadSchema` | Abrir la página inicial (Setup o Onboarding si el modelo local ya está disponible) tras la instalación de la extensión |
| `SignalType.UPGRADE` | `handleUpgrade` | `DataType.OPEN_PAYLOAD` | `openPayloadSchema` | Abrir la página inicial (Setup o Onboarding si el modelo local ya está disponible) tras la actualización de la extensión |

## Disposition Outputs (`outputs`)
| Signal | DataType | Schema | Description |
| :--- | :--- | :--- | :--- |
| `SignalType.INSTALLED` | `DataType.INSTALLED_PAYLOAD` | `installedPayloadSchema` | Señal emitida cuando la extensión se instala o actualiza en el navegador (Runtime.onInstalled) |
| `SignalType.OPENED` | `DataType.OPEN_PAYLOAD` | `openPayloadSchema` | Confirmación de la apertura o enfoque de la página de Setup o de Onboarding en el ámbito Engine |
| `SignalType.ACTION_CLICKED` | `DataType.ACTION_CLICKED_PAYLOAD` | `actionClickedPayloadSchema` | Señal emitida cuando el usuario hace clic en el icono de la extensión en la barra de herramientas |

## Body Schema (`bodySchema`) & Payload Schemas
- `id`: `z.string().optional()`
- `namespace`: `z.string().optional()`
- `status`: `z.string().optional()`
- **Additional Schemas**: `actionClickedPayloadSchema`, `installedPayloadSchema`, `openPayloadSchema`

## Mandatory Invariants
- **1 Handler = 1 Pulse**: Every `handle*` method must emit at most one `this.pulse(...)` (or `this.updateDispositionBody(...)`, chaining the next pulse in `handleUpdated`).
- **Single Return**: Every method/function must have at most one `return` statement at the end.
