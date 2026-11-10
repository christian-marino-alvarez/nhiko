# Setup UCA (`@nhiko/uca-setup`)

- **Kind**: UCA (`Uca<SetupBody>`)
- **ID**: `setup`
- **Package**: `@nhiko/uca-setup`
- **Source Files**: `src/pages/index.mts`, `src/schema.mts`, `src/types.mts`, `src/constants.mts`
- **Scopes**: `src/pages/`
- **AIM**: Mostrar y gestionar en Page las configuraciones necesarias para poder comenzar nhiko
- **Catalogs**:
  - `Card` (`@nhiko/uca-card`)
  - `Picture` (`@nhiko/uca-picture`)
  - `Heading` (`@nhiko/uca-heading`)
  - `Paragraph` (`@nhiko/uca-paragraph`)
  - `Action` (`@nhiko/uca-action`)
  - `PagesAssistantUca` (`@nhiko/uca-assistant/pages`)
  - `PagesVoiceUca` (`@nhiko/uca-voice/pages`)

## Signal Contract (`SignalType`)
- `SignalType.RENDER` = `"setup.render"`
- `SignalType.RENDERED` = `"setup.rendered"`
- `SignalType.EVENT` = `"setup.event"`
- `SignalType.PIP_CLOSED` = `"setup.pip-closed"`

## Disposition Inputs (`inputs`)
- `SignalType.RENDER`: Solicitar renderizado del panel de configuración
- `SignalType.PIP_CLOSED`: Ventana Document PiP cerrada, reactivar botón con "Volver a explorar"
- `card.created`: Tarjeta creada en el DOM, renderizar logo dentro de ella
- `picture.created`: Logotipo creado en el DOM, renderizar encabezado
- `heading.created`: Encabezado creado en el DOM, continuar con párrafo
- `heading.updated`: Encabezado actualizado en el DOM, avanzar al siguiente paso atómico
- `paragraph.created`: Párrafo creado en el DOM, montar contenedor de progreso y continuar con botón de acción
- `paragraph.updated`: Párrafo actualizado en el DOM, avanzar al siguiente paso atómico
- `action.created`: Botón de acción creado en el DOM en estado inicial deshabilitado; iniciar comprobación de compatibilidad con asistente
- `action.updated`: Botón de acción actualizado en el DOM, marcar setup como listo
- `action.event`: Capturar interacción con el botón de acción y emitir `setup.event`
- `assistant.suitability`: Informe de viabilidad y hardware emitido por Assistant
- `assistant.progress`: Progreso real de descarga o preparación del modelo emitido por Assistant
- `assistant.available`: Estado de disponibilidad del asistente/modelo
- `assistant.ready`: Confirmación de modelo 100% descargado y preparado
- `assistant.stream`: Tokens de stream en tiempo real del asistente
- `voice.setup-completed`: Confirmación de configuración de voz del sistema antes de entrar a sesión

## Disposition Outputs (`outputs`)
- `card.render`: Renderizar la tarjeta principal de configuración
- `picture.render`: Renderizar el logotipo de Nhiko en el panel de configuración
- `heading.render`: Renderizar el encabezado de configuración
- `heading.update`: Actualizar el encabezado de configuración (ej. transición al paso de micrófono)
- `paragraph.render`: Renderizar el párrafo de configuración
- `paragraph.update`: Actualizar texto del párrafo según el avance de la comprobación/descarga o permisos
- `action.render`: Renderizar el botón de acción en estado inicial deshabilitado
- `action.update`: Actualizar el botón de acción según la fase (carga de modelo / continuar / permitir micrófono / comenzar a explorar)
- `SignalType.RENDERED`: Notificar que el panel de configuración se ha renderizado completamente
- `SignalType.EVENT`: Notificar eventos de interacción en el panel de configuración
- `assistant.check-suitability`: Consultar viabilidad del navegador/PC para ejecutar Nhiko
- `assistant.configure`: Configurar política (local-only), intención (fast), idioma exclusivo del navegador (navigator.language normalizado a BCP-47 soportado: es, en, de, fr, ja) y systemInstruction con reglas estrictas de síntesis de voz (prohibiendo emojis, formato Markdown, URLs y caracteres especiales conflictivos)
- `assistant.download`: Iniciar descarga del modelo IA
- `assistant.prepare`: Poner a punto al asistente
- `voice.setup`: Configurar la UCA Voice con idioma y driver por defecto antes de entrar a sesión

## Invariants
- Estructura de dominios de ejecución: implementación ubicada en `src/pages/index.mts`.
- Inerva a `PagesAssistantUca` (`@nhiko/uca-assistant/pages`) y a `PagesVoiceUca` (`@nhiko/uca-voice/pages`).
- Flujo secuencial atómico de interacción en fases con regla estricta (1 Handler = 1 Pulso/updateDisposition, sin if/else ni múltiples pulsos):
  1. **Comprobación de compatibilidad**: Botón deshabilitado con etiqueta "Comprobando compatibilidad...".
  2. **Confirmación de compatibilidad**: Si el hardware/navegador es viable, el botón se habilita y pasa a etiqueta **"Comenzar carga de modelo"** con estilo corporativo de marca, y el párrafo confirma la compatibilidad.
  3. **Descarga o configuración de modelo**: Al hacer clic en "Comenzar carga de modelo", se inicia la configuración y descarga (`assistant.configure` -> `assistant.download`), el botón se deshabilita con etiqueta "Configurando modelo..." (o "Descargando modelo...") y la barra de progreso refleja el avance o se sitúa al 100% si ya está en disco (`readily`).
  4. **Modelo listo**: Al completarse (100% / estado `ready`), el botón pasa a **"Continuar"** habilitado con estilo de marca y el párrafo anuncia "¡Modelo preparado para su uso óptimo!".
  5. **Paso de permiso de micrófono**: Al hacer clic en "Continuar", se oculta la barra de progreso, el encabezado cambia a "Permiso de micrófono", el párrafo explica la necesidad del micrófono y el botón pasa a **"Permitir micrófono"**.
  6. **Resolución de permiso y configuración de voz**: Al hacer clic en "Permitir micrófono", se solicita acceso con `navigator.mediaDevices.getUserMedia({ audio: true })`. Al ser concedido, se liberan las pistas temporales (`track.stop()`), el párrafo confirma el micrófono, transiciona a `configuring-voice` y emite `voice.setup` para inicializar y rankear las voces del sistema en `VoiceUca`. Al recibir `voice.setup-completed`, el botón pasa a **"Comenzar a explorar"**.
  7. **Comienzo y reapertura**: Al hacer clic en "Comenzar a explorar", se emite `setup.event` para abrir la ventana Document PiP con modelo, micrófono y voz completamente inicializados. Si la ventana PiP se cierra, se recibe `setup.pip-closed`, transitando a `re-explore-action`, actualizando el botón a **"Volver a explorar"** habilitado en color de marca, listo para reabrir PiP sin reiniciar el ciclo. Si se renderiza con `actionLabel: 'Volver a explorar'`, se monta configurando la voz de forma transparente en `configuring-voice` y queda en estado listo sin barra de progreso ni comprobación redundante.
