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
- `SignalType.UPDATE`: Actualizar estado de exploración o disponibilidad de modelo
- `card.created`: Tarjeta creada en el DOM, renderizar logo dentro de ella
- `picture.created`: Logotipo de Nhiko creado en el DOM, renderizar encabezado
- `heading.created`: Encabezado creado en el DOM, renderizar párrafo
- `paragraph.created`: Párrafo creado en el DOM, renderizar botón de acción
- `paragraph.updated`: Párrafo actualizado en el DOM
- `action.created`: Botón de acción creado en el DOM, evaluar apertura de PiP
- `action.updated`: Botón de acción actualizado en el DOM
- `action.event`: Interacción con el botón de acción (reapertura de Document PiP)
- `document-pip.opened`: Ventana flotante abierta; deshabilita el botón con texto "Ventana flotante activa" (`surface: 'muted'`) y emite `explore.pip-opened` hacia App
- `document-pip.closed`: Ventana flotante cerrada; actualiza párrafo a mensaje de reanudación, habilita el botón con texto "Volver a explorar" (`surface: 'brand'`) y emite `explore.pip-closed` hacia App
- `document-pip.error`: Error al abrir ventana flotante; habilita reintento

## Disposition Outputs (`outputs`)
- `card.render`: Renderizar la tarjeta principal de exploración
- `picture.render`: Renderizar el logotipo de Nhiko
- `heading.render`: Renderizar el encabezado "Modo Exploración"
- `heading.update`: Actualizar encabezado
- `paragraph.render`: Renderizar párrafo descriptivo
- `paragraph.update`: Actualizar párrafo al abrir o cerrar la ventana flotante
- `action.render`: Renderizar botón de acción
- `action.update`: Actualizar botón de acción ("Ventana flotante activa" / "Volver a explorar")
- `document-pip.open`: Solicitar apertura de la ventana Document PiP
- `document-pip.update`: Actualizar diálogo o transcripción en Document PiP
- `SignalType.RENDERED`: Notificar que la página de exploración se ha renderizado
- `SignalType.PIP_OPENED`: Notificar que Document PiP se ha abierto (para que App coordine bienvenida oral de Assistant)
- `SignalType.PIP_CLOSED`: Notificar que Document PiP se ha cerrado (para que App coordine mensaje de cierre de Assistant)
- `SignalType.EVENT`: Notificar eventos de interacción hacia App

## Invariants
- **Owner Exclusivo de Document PiP y Vista de Exploración**: `ExploreUca` asume la responsabilidad exclusiva de interactuar con `DocumentPip`, liberando a `SetupUca` de cualquier lógica de ventana flotante.
- **Apertura Síncrona de Document PiP por Gesto de Usuario (`openPipImmediate`)**: Al hacer clic en "Comenzar a explorar" en el Paso 3 de Setup, `PageAppUca` delega inmediatamente a `ExploreUca.handleRender` con `openPipImmediate: true` dentro de la misma pila síncrona del evento click del usuario. `ExploreUca` solicita de inmediato la apertura de la ventana Document PiP mediante `document-pip.open`, garantizando el token de activación transitorio de usuario del navegador (`navigator.userActivation.isActive`) sin excepciones `NotAllowedError`.
- **Vista Detrás de la Ventana Flotante y Gating de Botón**: `ExploreUca` monta `#explore-card` detrás de la ventana flotante con el mensaje `EXPLORING_ACTIVE_MESSAGE` y el botón deshabilitado con texto "Ventana flotante activa" (`surface: 'muted'`).
- **Detección Automática de Cierre de PiP**: Cuando el usuario cierra la ventana flotante (`document-pip.closed`), `ExploreUca` actualiza de forma puramente reactiva el párrafo al mensaje de reanudación `EXPLORING_CLOSED_MESSAGE` y reactiva el botón como **"Volver a explorar"** (`disabled: false`, `surface: 'brand'`).
- **Reapertura de PiP desde la Página Explore**: Al pulsar "Volver a explorar", `handleActionEvent` pulsa inmediatamente `document-pip.open` en ese nuevo gesto de usuario, reabriendo la ventana flotante y volviendo a deshabilitar el botón como "Ventana flotante activa".
- **Utilización Estricta de Material Design 3 y Tokens CSS**: Todos los componentes hijos (`Picture`, `Heading`, `Paragraph`, `Action`) se montan dentro de `#explore-card` mediante `parentTo: '#explore-card'`, aplicando las mismas cualidades tipográficas, de superficie, forma y espaciado de Material Design 3 utilizadas en Setup (`Picture` 56x56 con shape medium; `Heading` importance 2, text light centrado; `Paragraph` text light centrado, size medium; `Action` full shape, surface brand/muted y disabled reactivo).
- **Comprobación de Modelo Activo**: `ExploreUca` verifica que el modelo local esté activo (`isModelActive !== false`) antes de abrir la ventana flotante.
- **Regla estricta 1 Handler = 1 Pulso**: Cada método handler o decorador de disposición emite estrictamente a lo sumo una señal `pulse` o actualiza su disposición interna sin encadenar múltiples llamadas `pulse`.
- **Cero manipulación directa del DOM (Zero Direct DOM)**: La manipulación visual se delega íntegramente a `Card`, `Picture`, `Heading`, `Paragraph`, `Action` y `DocumentPip`.

