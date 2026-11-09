# DocumentPip (`@nhiko/capability-document-pip`)

- **Kind**: Capability (`Capability<DocumentPipBody>`)
- **ID**: `document-pip`
- **Scopes**: Pages (`./pages`, `./constants`, `./types`, `./schema`)
- **AIM**: Encapsular la API de Document Picture-in-Picture (`documentPictureInPicture.requestWindow`) para abrir, actualizar y cerrar ventanas flotantes en el contexto de páginas de extensión, gestionando el ciclo de vida, estilos y renderizado de la ventana PiP con diálogo del asistente y streaming de transcripción con ventana deslizante de 2 líneas.

## Signal Contract (`SignalType`)
- `SignalType.OPEN` = `"document-pip.open"`
- `SignalType.UPDATE` = `"document-pip.update"`
- `SignalType.CLOSE` = `"document-pip.close"`
- `SignalType.OPENED` = `"document-pip.opened"`
- `SignalType.UPDATED` = `"document-pip.updated"`
- `SignalType.CLOSED` = `"document-pip.closed"`
- `SignalType.ERROR` = `"document-pip.error"`

## Disposition Inputs (`inputs`)
| Signal | Handler | DataType | Schema | Description |
| :--- | :--- | :--- | :--- | :--- |
| `SignalType.OPEN` | `handleOpen` | `DataType.OPEN_PAYLOAD` | `openPayloadSchema` | Solicita la apertura de la ventana Document PiP en un gesto de usuario |
| `SignalType.UPDATE` | `handleUpdate` | `DataType.UPDATE_PAYLOAD` | `updatePayloadSchema` | Actualiza el diálogo o el chunk de transcripción de voz con ventana deslizante |
| `SignalType.CLOSE` | `handleClose` | `DataType.CLOSE_PAYLOAD` | `closePayloadSchema` | Cierra la ventana Document PiP activa |

## Disposition Outputs (`outputs`)
| Signal | DataType | Schema | Description |
| :--- | :--- | :--- | :--- |
| `SignalType.OPENED` | `DataType.OPENED_RESULT` | `openedResultSchema` | Confirmación de que la ventana Document PiP ha sido abierta con éxito |
| `SignalType.UPDATED` | `DataType.UPDATED_RESULT` | `updatedResultSchema` | Confirmación de actualización del contenido del diálogo |
| `SignalType.CLOSED` | `DataType.CLOSED_RESULT` | `closedResultSchema` | Notificación de cierre de la ventana flotante PiP |
| `SignalType.ERROR` | `DataType.ERROR_RESULT` | `errorSchema` | Error de apertura o soporte de la API de Document Picture-in-Picture |

## Body Schema (`bodySchema`) & Payload Schemas
- `isOpen`: `z.boolean().optional()`
- `lines`: `z.array(z.string()).optional()`
- `currentInterim`: `z.string().optional()`
- **Additional Schemas**:
  - `openPayloadSchema`: `{ width?: number, height?: number, title?: string, assistantGreeting?: string }`
  - `updatePayloadSchema`: `{ transcriptChunk?: TranscriptDelta, assistantText?: string, statusText?: string }`
  - `closePayloadSchema`: `{}`
  - `openedResultSchema`: `{ width: number, height: number }`
  - `updatedResultSchema`: `{ lines: string[], activeText?: string }`
  - `closedResultSchema`: `{ reason?: string }`
  - `errorSchema`: `{ error: string }`

## Invariants & Design Principles
- **API Guard**: Comprueba disponibilidad de `window.documentPictureInPicture` antes de solicitar ventana.
- **Window Lifetime & Browser-Level Tracking**: Comprueba si existe una ventana activa en `this.activePipWindow` o a nivel de navegador en `window.documentPictureInPicture.window`. Si ya existe una ventana abierta, la re-vincula, enfoca y actualiza sin invocar de nuevo `requestWindow()` (evitando excepciones `DOMException` por ventanas duplicadas).
- **Ventana Deslizante de 2 Líneas con Live Preview**:
  - Acumula deltas de voz en `currentInterim` y proyecta el `preview` provisional de forma inmediata en la línea activa.
  - Al recibir `isFinal: true`, añade la frase final a `lines` y descarta frases antiguas si `lines.length > 2` (`shift()`), limpiando el `preview`.
  - Renderiza en el DOM de la ventana PiP como máximo 2 líneas (línea anterior y línea activa en tiempo real sin latencia).
- **Brand Identity & Iconography**: Utiliza el logotipo isotipo vectorial oficial de Nhiko (`NHIKO_LOGO_SVG` / `NHIKO_LOGO_DATA_URI`) con esquinas squircle alabastro (#FAF8F5), ligaduras 'nh' en Deep Architectural Navy (#14213D) y Warm Champagne Gold (#C89B5E), inyectado tanto en el encabezado de diálogo (`.brand img`) como en el favicon dinámico de la ventana PiP (`link[rel="icon"]`).
- **1 Handler = 1 Pulse**: Cada manejador emite un único pulso hacia el bus.

