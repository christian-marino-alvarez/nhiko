# Onboarding UCA (`@nhiko/uca-onboarding`)

- **Kind**: UCA (`Uca<OnboardingBody>`)
- **ID**: `onboarding`
- **Package**: `@nhiko/uca-onboarding`
- **Source Files**: `src/index.mts`, `src/pages/index.mts`, `src/schema.mts`, `src/types.mts`, `src/constants.mts`
- **Scopes**: `src/pages/`
- **AIM**: Dar la bienvenida al usuario en Page mostrando una tarjeta con mensaje y botón de inicio
- **Catalogs**:
  - `Card` (`@nhiko/uca-card`)
  - `Picture` (`@nhiko/uca-picture`)
  - `Heading` (`@nhiko/uca-heading`)
  - `Paragraph` (`@nhiko/uca-paragraph`)
  - `Action` (`@nhiko/uca-action`)

## Signal Contract (`SignalType`)
- `SignalType.RENDER` = `"onboarding.render"`
- `SignalType.RENDERED` = `"onboarding.rendered"`
- `SignalType.EVENT` = `"onboarding.event"`

## Disposition Inputs (`inputs`)
- `SignalType.RENDER`: Solicitar renderizado del onboarding en el elemento especificado
- `card.created`: Tarjeta creada en el DOM, renderizar logo dentro de ella
- `picture.created`: Logo creado en el DOM, continuar con encabezado
- `heading.created`: Encabezado creado en el DOM, continuar con párrafo
- `paragraph.created`: Párrafo creado en el DOM, continuar con botón de acción
- `action.created`: Botón de acción creado en el DOM, onboarding completamente renderizado
- `action.event`: Capturar interacción con el botón de acción y emitir `onboarding.event`

## Disposition Outputs (`outputs`)
- `card.render`: Renderizar la tarjeta principal de onboarding (con alineación centrada y espaciado armónico)
- `picture.render`: Renderizar el logo oficial de Nhiko (ajustado a 56x56px, centrado y proporcionado a la resolución)
- `heading.render`: Renderizar el encabezado con el nombre oficial de la aplicación ("Nhiko App", centrado)
- `paragraph.render`: Renderizar el párrafo explicativo (centrado)
- `action.render`: Renderizar el botón de acción (centrado)
- `SignalType.RENDERED`: Notificar que el onboarding se ha renderizado completamente
- `SignalType.EVENT`: Notificar eventos de interacción en el onboarding

## Invariants
- Estructura de dominios de ejecución: implementación ubicada en `src/pages/index.mts` exportada vía `src/index.mts`.
- 100% libre de modelos o asistentes de voz en esta capa.
- Disposición reactiva con `@onDispositionEqual('status', value)` para orquestar la cadena de montaje secuencial de componentes hijos protegida por el Trampolín Síncrono del core (pila O(1)), aislando `source` en `addToCatalog`.
- Identidad visual sobria y proporcionada estilo Antigravity IDE: logotipo isotipo centrado de 56px seguido del título "Nhiko App" centrado.
