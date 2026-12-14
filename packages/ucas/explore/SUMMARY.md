# Explore UCA (`@nhiko/uca-explore`)

- **Kind**: UCA (`Uca<ExploreBody>`)
- **ID**: `explore`
- **Package**: `@nhiko/uca-explore`
- **Source Files**: `src/pages/index.mts`, `src/schema.mts`, `src/types.mts`, `src/constants.mts`
- **Scopes**: `src/pages/`
- **AIM**: Gestionar la vista de exploración (`#explore-card`) y el control exclusivo de la ventana flotante Document Picture-in-Picture (`DocumentPip`)
- **Catalogs**:
  - `Card` (`@nhiko/uca-card`)
  - `Picture` (`@nhiko/uca-picture`)
  - `Heading` (`@nhiko/uca-heading`)
  - `Paragraph` (`@nhiko/uca-paragraph`)
  - `Action` (`@nhiko/uca-action`)
  - `DocumentPip` (`@nhiko/capability-document-pip/pages`)

## Signal Contract (`SignalType`)
- `SignalType.RENDER` = `"explore.render"`
- `SignalType.UPDATE` = `"explore.update"`
- `SignalType.RENDERED` = `"explore.rendered"`
- `SignalType.EVENT` = `"explore.event"`
- `SignalType.PIP_OPENED` = `"explore.pip-opened"`
- `SignalType.PIP_CLOSED` = `"explore.pip-closed"`

## Disposition Inputs (`inputs`)
- `SignalType.RENDER`: Renderizar la página de exploración en el contenedor especificado
- `SignalType.UPDATE`: Actualizar estado de exploración (incluido `isModelActive` de forma no excluyente con actualizaciones PiP) o transmitir transcripciones de habla (`assistantText`, `statusText`, `transcriptChunk`, `pendingConfirmation: { taskId, confirmationId, title, summary, summaries?, category?, origin?, rememberable?, rememberVoiceCommand?, voiceCommand, expiresAt? } | null`, `compactPrompt`) hacia Document PiP de forma atómica respetando 1 handler = 1 pulso y preservando todos los campos de confirmación o su limpieza (`null`)
- `card.created`: Tarjeta creada en el DOM, continuar con renderizado de logo
- `picture.created`: Logotipo de Nhiko creado en el DOM, continuar con encabezado
- `heading.created`: Encabezado creado en el DOM, continuar con párrafo de la aplicación
- `paragraph.created`: Párrafo creado en el DOM, continuar con botón de acción
- `action.created`: Botón de acción creado en el DOM; completa el montaje (`isMounted: true`, `status: 'mounted'`) y emite `explore.rendered`
- `action.updated`: Botón de acción actualizado en el DOM; restablece `status: 'mounted'` tras transiciones de botón PiP
- `action.event`: Interacción con el botón de acción "Explorar" (reapertura de Document PiP)
- `document-pip.opened`: Ventana flotante abierta; emite de forma unificada `pendingPipOpenedEvent` (`explore.pip-opened`) y si está montado transiciona a `pip-opened-action` para deshabilitar el botón como "Ventana flotante activa" (`surface: 'muted'`)
- `document-pip.closed`: Ventana flotante cerrada; emite `pendingPipClosedEvent` (`explore.pip-closed`) y transiciona a `pip-closed-action` para habilitar el botón como "Explorar" (`surface: 'brand'`)
- `document-pip.event`: Evento de interacción del PiP (`{ type: 'toggle-mute', muted }`, `open-side-panel`, `open-workspace`, o `confirm-action` con `taskId`/`confirmationId`/`approved`/`rememberForSite?`) reenviado hacia `App` vía `explore.event`
- `document-pip.error`: Error al abrir ventana flotante; restaura el botón a estado "Explorar" (o mantiene "Preparando..." si `isModelActive === false`)

## Disposition Outputs (`outputs`)
- `card.render`: Renderizar la tarjeta principal de exploración
- `picture.render`: Renderizar el logotipo de Nhiko
- `heading.render`: Renderizar el encabezado "Modo Exploración"
- `paragraph.render`: Renderizar párrafo descriptivo permanente ("Esta es la página de la aplicación. Por favor, evita cerrarla.")
- `action.render`: Renderizar botón de acción con 2 estados según la presencia de PiP
- `action.update`: Actualizar botón de acción ("Ventana flotante activa" deshabilitado frente a "Explorar" activo)
- `document-pip.open`: Solicitar apertura de la ventana Document PiP
- `document-pip.update`: Actualizar diálogo o transcripción en Document PiP
- `SignalType.RENDERED`: Notificar que la página de exploración se ha renderizado
- `SignalType.PIP_OPENED`: Notificar que Document PiP se ha abierto (para que App coordine bienvenida oral de Assistant)
- `SignalType.PIP_CLOSED`: Notificar que Document PiP se ha cerrado (para que App coordine mensaje de cierre de Assistant)
- `SignalType.EVENT`: Notificar eventos de interacción hacia App

## Invariants
- **Owner Exclusivo de Document PiP y Vista de Exploración**: `ExploreUca` asume la responsabilidad exclusiva de interactuar con `DocumentPip`, liberando a `SetupUca` de cualquier lógica de ventana flotante.
- **Apertura Síncrona de Document PiP por Gesto de Usuario (`openPipImmediate`)**: Al hacer clic en "Comenzar a explorar" en el Paso 3 de Setup, `PageAppUca` delega inmediatamente a `ExploreUca.handleRender` con `openPipImmediate: true` dentro de la misma pila síncrona del evento click del usuario. `ExploreUca` solicita de inmediato la apertura de la ventana Document PiP mediante `document-pip.open`, garantizando el token de activación transitorio de usuario del navegador (`navigator.userActivation.isActive`) sin excepciones `NotAllowedError`.
- **Desacoplamiento Estricto de Montaje y PiP (Eliminación de Race Condition)**: El pipeline de montaje (`card.created` -> `picture.created` -> `heading.created` -> `paragraph.created` -> `action.created`) está protegido con `!isMounted` y no depende de estados mutables sobreescritos por la apertura concurrente de PiP. Esto garantiza que `#explore-card` siempre renderice completos su logo, título, mensaje y botón.
- **Mensaje Permanente de la Aplicación**: El párrafo muestra de forma inmutable: `"Esta es la página de la aplicación. Por favor, evita cerrarla."`, según requerimiento explícito del usuario.
- **Botón de Acción de 2 Estados Estrictos**:
  1. *PiP Activo / Abierto*: Etiqueta `"Ventana flotante activa"`, `disabled: true`, `surface: 'muted'`.
  2. *PiP Inactivo / Cerrado*: Etiqueta `"Explorar"`, `disabled: false`, `surface: 'brand'`, clickable.
- **Reapertura Reactiva de PiP desde Explore**: Al pulsar "Explorar" estando la ventana cerrada, `handleActionEvent` pulsa de inmediato `document-pip.open` en ese gesto de usuario, reabriendo la ventana flotante y transitando el botón a "Ventana flotante activa".
- **Utilización Estricta de Material Design 3 y Tokens CSS**: Todos los componentes hijos (`Picture`, `Heading`, `Paragraph`, `Action`) se montan dentro de `#explore-card` mediante `parentTo: '#explore-card'`, aplicando las mismas cualidades de Material Design 3 utilizadas en Setup (`Picture` 56x56 con shape medium; `Heading` importance 2, text light centrado; `Paragraph` text light centrado, size medium; `Action` full shape, surface brand/muted y disabled reactivo).
- **Comprobación de Modelo Activo**: `ExploreUca` verifica que el modelo local esté activo (`isModelActive !== false`) antes de abrir la ventana flotante.
- **Propagación de Idioma y Requisitos de Sesión**: `ExploreRenderPayload`, `ExploreBody` y `ExploreUpdatePayload` conservan y propagan `language` y `requirements` hacia `DocumentPip` (`document-pip.open` / `document-pip.update`) incluso si llegan cuando PiP está cerrado.
- **1 Handler = 1 Pulso, `@onDispositionPresent` sin `*EventId` y Single Return**: Cada método handler o decorador (`onRenderCardPipOpen`, `onRenderCardMount`) actualiza `disposition.aim.body` limpiando slots `pending*` hermanos a `null`, usa exclusivamente `@onDispositionPresent` sobre payloads semánticos (cero contadores `*EventId` sintéticos), cumple `Single Return` y emite una única señal `pulse` reactiva.
- **Cero manipulación directa del DOM (Zero Direct DOM)**: La manipulación visual se delega íntegramente a `Card`, `Picture`, `Heading`, `Paragraph`, `Action` y `DocumentPip`.

