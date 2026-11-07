# Setup UCA (`@nhiko/uca-setup`)

- **Kind**: UCA (`Uca<SetupBody>`)
- **ID**: `setup`
- **Package**: `@nhiko/uca-setup`
- **Source Files**: `src/index.mts`, `src/pages/index.mts`, `src/schema.mts`, `src/types.mts`, `src/constants.mts`
- **Scopes**: `src/pages/`
- **AIM**: Mostrar y gestionar en Page las configuraciones necesarias para poder comenzar nhiko
- **Catalogs**:
  - `Card` (`@nhiko/uca-card`)
  - `Picture` (`@nhiko/uca-picture`)
  - `Heading` (`@nhiko/uca-heading`)
  - `Paragraph` (`@nhiko/uca-paragraph`)
  - `Action` (`@nhiko/uca-action`)

## Signal Contract (`SignalType`)
- `SignalType.RENDER` = `"setup.render"`
- `SignalType.RENDERED` = `"setup.rendered"`
- `SignalType.EVENT` = `"setup.event"`

## Disposition Inputs (`inputs`)
- `SignalType.RENDER`: Solicitar renderizado del panel de configuración
- `card.created`: Tarjeta creada en el DOM, renderizar logo dentro de ella
- `picture.created`: Logotipo creado en el DOM, renderizar encabezado
- `heading.created`: Encabezado creado en el DOM, continuar con párrafo
- `paragraph.created`: Párrafo creado en el DOM, continuar con botón de acción
- `action.created`: Botón de acción creado en el DOM, setup completamente renderizado
- `action.event`: Capturar interacción con el botón de acción y emitir `setup.event`

## Disposition Outputs (`outputs`)
- `card.render`: Renderizar la tarjeta principal de configuración
- `picture.render`: Renderizar el logotipo de Nhiko en el panel de configuración
- `heading.render`: Renderizar el encabezado de configuración
- `paragraph.render`: Renderizar el párrafo de configuración
- `action.render`: Renderizar el botón de acción de guardado
- `SignalType.RENDERED`: Notificar que el panel de configuración se ha renderizado completamente
- `SignalType.EVENT`: Notificar eventos de interacción en el panel de configuración

## Invariants
- Estructura de dominios de ejecución: implementación ubicada en `src/pages/index.mts` exportada vía `src/index.mts`.
- 100% libre de modelos o asistentes de voz en esta capa.
- Disposición reactiva con `@onDispositionEqual('status', value)` para orquestar la cadena de montaje de componentes hijos secuencialmente de forma directa (trampoline síncrono $O(1)$ en `Capability.pulse`), aislando `source` en `addToCatalog`.
