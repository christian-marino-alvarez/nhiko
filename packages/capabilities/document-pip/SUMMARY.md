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
- `SignalType.EVENT` = `"document-pip.event"`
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
| `SignalType.EVENT` | `DataType.EVENT_RESULT` | `eventResultSchema` | Evento de interacción desde el PiP (`toggle-mute`, `open-side-panel`, `open-workspace` con `tab?` o `confirm-action` con `taskId`/`confirmationId`/`approved`/`rememberForSite?`) |
| `SignalType.ERROR` | `DataType.ERROR_RESULT` | `errorSchema` | Error de apertura o soporte de la API de Document Picture-in-Picture |

## Body Schema (`bodySchema`) & Payload Schemas
- `isOpen`: `z.boolean().optional()`
- `lines`: `z.array(z.string()).optional()`
- `currentInterim`: `z.string().optional()`
- `activePipWindow`, `pipLines`, `pipCurrentInterim`, `pipPreview`, `pipAssistantText`, `pipRequirements`, `transcriptInputController`, `transcriptInputStream`, `pipelineAbortController`, `pendingOpened`, `pendingUpdated`, `pendingClosed`, `pendingEvent`, `pendingError`: todo el estado de ventana, streams y slots de salida reside en `disposition.aim.body` (`cero variables de clase`, con `WeakMap` exclusivo para `pipOrbRuntimes` y `pipEventTimestamps`).
- **Additional Schemas**:
  - `openPayloadSchema`: `{ width?: number, height?: number, title?: string, assistantGreeting?: string, requirements?: Record<string, unknown> }`
  - `updatePayloadSchema`: `{ transcriptChunk?: TranscriptDelta, transcriptStream?: ReadableStream<TranscriptDelta>, assistantText?: string, statusText?: string, requirements?: Record<string, unknown>, pendingConfirmation?: { taskId: string, confirmationId: string, title: string, summary: string, summaries?: string[], category?: 'site_access' | 'page_interaction' | 'filters' | 'form_fill' | 'form_submit', origin?: string, rememberable?: boolean, rememberVoiceCommand?: string, voiceCommand: string, expiresAt?: number } | null, compactPrompt?: { mode: 'compact' | 'expand', reason?: 'voice' | 'navigation', timestamp?: number } | null }`
  - `closePayloadSchema`: `{ reason?: string }`
  - `openedResultSchema`: `{ width: number, height: number, timestamp?: number }`
  - `updatedResultSchema`: `{ lines: string[], activeText?: string, timestamp?: number }`
  - `closedResultSchema`: `{ reason?: string, timestamp?: number }`
  - `eventResultSchema`: `{ type: 'toggle-mute' | 'open-side-panel' | 'open-workspace' | 'confirm-action', muted?: boolean, tab?: string, taskId?: string, confirmationId?: string, approved?: boolean, rememberForSite?: boolean, timestamp?: number }`
  - `errorSchema`: `{ error: string, timestamp?: number }`

## Invariants & Design Principles
- **API Guard**: Comprueba disponibilidad de `window.documentPictureInPicture` antes de solicitar ventana.
- **Window Lifetime & Browser-Level Tracking**: Comprueba si existe una ventana activa en `this.body?.activePipWindow` o a nivel de navegador en `window.documentPictureInPicture.window` (`resolveActivePipWindow()`). Si ya existe una ventana abierta, la re-vincula, enfoca y actualiza sin invocar de nuevo `requestWindow()` (evitando excepciones `DOMException` por ventanas duplicadas).
- **Cero variables de clase, Single Return y 1 Handler = 1 Pulso**: Todos los métodos cumplen `Single Return` sin retornos tempranos y el estado reside al 100% en `disposition.aim.body`.
- **Requirements Bar (Material Symbols Outlined)**: Renderiza `buildingType` (`Obra nueva` / `Segunda mano`), `operation`, `propertyTypes`, `zones`, `minPrice`/`maxPrice`, `minRooms`, `minBathrooms`, `minAreaM2`, `mustHave`, `newBuild` y `resale` en `#requirements-bar` usando `GOOGLE_FONTS_STYLESHEET_URL`.
- **Web Streams Pipeline Reactivo (`TransformStream` + `WritableStream`)**:
  - `TranscriptSlidingWindowTransform`: `TransformStream<TranscriptDelta, PipViewModel>` que desacopla la lógica de formateo y acumulación. Extrae el texto autoritativo (`chunk.accumulated || chunk.delta`), mantiene histórico limitado (hasta 5 turnos), gestiona previews y produce `PipViewModel` (`pastLine`, `activeLine`, `preview`, `isFinal`, `isEmpty`).
  - `createPipRenderSink`: `WritableStream<PipViewModel>` que actúa como render sink en el DOM del PiP. Utiliza `requestAnimationFrame` para sincronización a 60fps con backpressure nativo y ejecuta auto-scroll (`scrollTop = scrollHeight`).
  - `bindTranscriptStream(stream)`: Permite conectar directamente un `ReadableStream<TranscriptDelta>` nativo a la tubería `pipeThrough(transform).pipeTo(sink)`.
  - Ciclo de vida y cancelación limpia: `AbortController` cancela la tubería en `pagehide`, `handleClose` o `onDenervated` sin memory leaks, ignorando limpiamente los `DOMException` de tipo `AbortError` resultantes de la cancelación esperada del stream y render sink protegido ante desmontajes concurrentes.
- **Ventana Deslizante de 2 Líneas Dinámica con Auto-Scroll (`.transcript-viewport`)**:
  - Captura autoritativamente `chunk.accumulated || chunk.delta` en cada actualización para eliminar cualquier retraso de refresco o pérdida de texto acumulado entre turnos de SpeechRecognition/Hearing.
  - Al hablar, la burbuja comienza con 1 línea, se expande de forma natural a 2 líneas (`max-height: 38px`, `word-break: break-word`, `line-height: 1.4`), y si la locución continúa creciendo hacia 3 o más líneas, auto-desplaza el visor al fondo (`scrollTop = scrollHeight`) manteniendo siempre visibles las 2 líneas más recientes (la anterior y la activa con preview).
  - Al recibir `isFinal: true`, archiva la frase final en el histórico (`lines`), limpiando el `preview` y manteniendo la última locución visible en el viewport.
- **Brand Identity & Liquid Silk Orb («Seda Líquida»)**: Inyecta el logotipo isotipo vectorial de Nhiko (`NHIKO_LOGO_DATA_URI`) en el favicon dinámico de la ventana PiP (`link[rel="icon"]`) y muestra el medallón circular centrado con el isotipo `nh` (`NHIKO_LOGO_MARK_SVG`) sobre el **orbe orgánico «Seda Líquida»** (dos lóbulos Fourier en `#14213D` y oro champán `#C89B5E` / verde esmeralda en escucha) dibujado en `<canvas id="pip-orb-canvas">` con `pip.requestAnimationFrame` en `WeakMap` (`idle` / `listening` / `thinking` / `speaking`, `40×40` en vista expandida y `34×34` en modo compacto).
- **Sincronización en Vivo de Diálogo y Transcripción de Presentación Oral (`#assistant-message-bubble`)**:
  - Al recibir `assistantText` a través de `document-pip.update`, actualiza en tiempo real el contenido textual de la burbuja del asistente `#assistant-message-bubble` y ejecuta auto-scroll continuo (`scrollTop = scrollHeight`), garantizando que la transcripción de la locución reproducida físicamente por el sintetizador (Piper VITS) se proyecte de forma inmediata e idéntica en pantalla.
  - Almacena el último texto en `pipAssistantText` para asegurar que, si la inferencia y locución comienzan antes de completarse la inyección DOM de la ventana flotante, `setupPipDom` pinte directamente la locución viva en lugar del saludo estático por defecto.
  - Sincroniza dinámicamente el estado del indicador de cabecera `#status-text` (con `greetingFallback` neutral de reactivación tras recarga en los 5 idiomas soportados), muestra un badge híbrido en tiempo real `#hybrid-mode-badge` (`⚡ Local` / `⚡ On-Device` vs `☁️ Cloud`, sincronizado vía `chrome.storage.local` sobre `nhiko:hybrid:runtime-status` con limpieza en `pagehide`), incorpora un botón interactivo localizado `#open-side-panel-btn` (`★ Pisos` / `★ Saved` con contador `#saved-panel-count` sincronizado vía `chrome.storage.local` sobre la clave canónica `nhiko:user-data:properties` —soportando arrays, `{ items: [] }` o mapas de objeto plano— y limpieza en `pagehide`) que invoca `chrome.sidePanel.open({ windowId })` dentro del gesto de clic (con respaldo vía señal UCA `document-pip.event { type: 'open-side-panel' }` → `PageAppUca` → `side-panel.call`, eliminando `chrome.runtime.sendMessage`), añade el botón localizado `#open-workspace-btn` (`space_dashboard` + `workspaceLabel` en 5 idiomas, modo compacto solo icono sin desbordar `304×122`) que emite `document-pip.event { type: 'open-workspace', tab: 'properties', timestamp }`, y renderiza siempre la barra superior de tags `#requirements-bar` (`flex-shrink: 0`) en el idioma de sesión (`language` + `PIP_REQUIREMENTS_LABELS_BY_LANGUAGE`), mostrando un estado neutro cuando aún no hay criterios, resolviendo `pipRequirements` dentro del `.then` de `requestWindow()` para evitar condiciones de carrera, y traduciendo `operation`, `buildingType`, `constructionPhase`, `condition`, `minFloor`, `dealBreakers` y demás filtros a chips localizados.
  - **Compact / Expand PiP Resize Toggle (`#toggle-compact-btn`) & 1-Line Conversation Strip (`#compact-conversation-line`)**: Invoca `pip.resizeTo()` síncronamente dentro del clic de usuario (`304×122` compacto ↔ dimensiones expandidas `380×480` o tamaño personalizado previo), colapsando el DOM (`body[data-compact="true"]`) para mostrar el medallón `nh` con el orbe «Seda Líquida» (`34×34`), estado, pausa/reanudar, contador de pisos guardados, expandir, confirmación sensible (`#confirm-action-banner` con `#confirm-action-origin`, `#confirm-action-title`, `#confirm-action-summary` oculto cuando coincide con `title` o está vacío, `#confirm-action-voice-hint` con el comando de voz exacto entrecomillado, checkbox localizado `#confirm-action-remember-wrap` / `#confirm-action-remember` / `#confirm-action-remember-label` visible solo cuando `rememberable === true` emitiendo `rememberForSite` al confirmar y reiniciado en cada nuevo `confirmationId`, y etiquetas localizadas en los 5 idiomas vía `PIP_REQUIREMENTS_LABELS_BY_LANGUAGE`, alternando `body[data-confirming="true"|"false"]` para ocultar `.compact-conversation-line`, `#confirm-action-origin` y `.confirm-action-summary` en compacto `304×122` sin recortes con estilos centralizados en `PIP_STYLES`) y una línea viva de conversación (`#compact-conversation-line` con speaker + texto truncado en `ellipsis` reflejando la última frase de Nhiko o la transcripción activa del usuario). Persiste la preferencia en `chrome.storage.local` (`nhiko:pip:compact-mode`, hidratada en `onInnervated()` sin romper el *user activation* de `requestWindow()`), abre automáticamente en modo compacto cuando ya existen requisitos guardados (si no hay preferencia previa) o en pantallas `<= 1366px`, y muestra el pill de 1 clic `#compact-prompt-banner` al recibir `compactPrompt` (por petición oral o inicio de navegación con requisitos).
- **Invariants**: `0 helpers.mts`, cero variables de clase (estado en `disposition.aim.body` + `WeakMap`), cero `*EventId` ni casts `as any` sobre claves de `disposition` (`@onDispositionPresent` sobre `pendingOpened`/`pendingUpdated`/`pendingClosed`/`pendingEvent`/`pendingError` con `timestamp` único y limpieza vía `buildClearedOutputSlotsPatch()`), Single Return, `1 Handler = 1 Pulse` y código estrictamente en inglés con valores de UI localizados al idioma de la sesión.

