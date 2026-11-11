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
  - `Stepper` (`@nhiko/capability-stepper/pages`)
  - `Paragraph` (`@nhiko/uca-paragraph`)
  - `Action` (`@nhiko/uca-action`)
  - `PagesAssistantUca` (`@nhiko/uca-assistant/pages`)
  - `DocumentPip` (`@nhiko/capability-document-pip/pages`)
  - `Communication` (`@nhiko/capability-communication/pages`)

## Signal Contract (`SignalType`)
- `SignalType.RENDER` = `"setup.render"`
- `SignalType.RENDERED` = `"setup.rendered"`
- `SignalType.EVENT` = `"setup.event"`
- `SignalType.PIP_CLOSED` = `"setup.pip-closed"`
- `SignalType.REQUEST_MIC` = `"setup.request-mic"`
- `SignalType.MIC_GRANTED` = `"setup.mic-granted"`
- `SignalType.MIC_DENIED` = `"setup.mic-denied"`
- `SignalType.SELECT_DEVICE` = `"setup.select-device"`

## Disposition Inputs (`inputs`)
- `SignalType.RENDER`: Solicitar renderizado del panel de configuración
- `SignalType.PIP_CLOSED`: Ventana Document PiP cerrada, reactivar botón con "Volver a explorar"
- `document-pip.opened`: Ventana Document PiP abierta correctamente
- `document-pip.closed`: Ventana Document PiP cerrada directamente, reactivar botón con "Volver a explorar"
- `communication.changed`: Sincronización de deltas de transcripción y stream del asistente para actualizar Document PiP
- `card.created`: Tarjeta creada en el DOM, renderizar logo dentro de ella
- `picture.created`: Logotipo creado en el DOM, renderizar encabezado
- `heading.created`: Encabezado creado en el DOM, continuar con Stepper
- `heading.updated`: Encabezado actualizado en el DOM, avanzar al siguiente paso atómico
- `stepper.rendered`: Stepper Material Design 3 renderizado en el DOM, continuar con párrafo
- `stepper.updated`: Stepper actualizado en el DOM
- `paragraph.created`: Párrafo creado en el DOM, continuar con botón de acción
- `paragraph.updated`: Párrafo actualizado en el DOM, avanzar al siguiente paso atómico
- `action.created`: Botón de acción creado en el DOM en estado inicial deshabilitado; iniciar comprobación de compatibilidad con asistente
- `action.updated`: Botón de acción actualizado en el DOM, marcar setup como listo
- `action.event`: Capturar interacción con el botón de acción y emitir `setup.event` o `setup.request-mic`
- `setup.mic-granted`: Notificación emitida por App de que el micrófono fue autorizado por el usuario (incluye lista de `devices`)
- `setup.mic-denied`: Notificación emitida por App de que el micrófono fue denegado por el usuario o navegador
- `assistant.suitability`: Informe de viabilidad y hardware emitido por Assistant
- `assistant.progress`: Progreso real de descarga o preparación del modelo emitido por Assistant
- `assistant.available`: Estado de disponibilidad del asistente/modelo
- `assistant.ready`: Confirmación de modelo 100% descargado y preparado (transiciona a `model-ready-paragraph` únicamente si se encuentra en la fase de descarga/preparación)
- `assistant.stream`: Tokens de stream en tiempo real del asistente
- `assistant.spoken`: Notificación de finalización de la locución del asistente

## Disposition Outputs (`outputs`)
- `card.render`: Renderizar la tarjeta principal de configuración
- `picture.render`: Renderizar el logotipo de Nhiko en el panel de configuración
- `heading.render`: Renderizar el encabezado de configuración
- `heading.update`: Actualizar el encabezado de configuración (ej. transición al paso de micrófono)
- `stepper.render`: Renderizar el indicador de pasos Stepper en Material Design 3
- `stepper.update`: Actualizar estado o paso activo del Stepper
- `paragraph.render`: Renderizar el párrafo de configuración
- `paragraph.update`: Actualizar texto del párrafo según el avance de la comprobación/descarga o permisos
- `action.render`: Renderizar el botón de acción en estado inicial deshabilitado
- `action.update`: Actualizar el botón de acción según la fase (carga de modelo / continuar / permitir micrófono / comenzar a explorar)
- `document-pip.open`: Abrir la ventana flotante Document Picture-in-Picture e inyectar el saludo inicial
- `document-pip.update`: Actualizar diálogo y transcripción en tiempo real en Document PiP
- `communication.set`: Sincronizar activación de escucha (`assistant.listen`) y exploración (`navigation.exploring`) hacia Session Storage
- `SignalType.RENDERED`: Notificar que el panel de configuración se ha renderizado completamente
- `SignalType.EVENT`: Notificar eventos de interacción en el panel de configuración
- `SignalType.REQUEST_MIC`: Solicitar a `PageAppUca` que invoque el diálogo de autorización de micrófono del navegador
- `SignalType.SELECT_DEVICE`: Notificar a `PageAppUca` la selección del micrófono preferido por el usuario
- `assistant.check-suitability`: Consultar viabilidad del navegador/PC para ejecutar Nhiko
- `assistant.configure`: Transmitir configuración operativa del asistente provista por App (`assistantConfig`: política `local-only`, intención `fast`, idioma), delegando al Asistente la custodia y resolución de sus directivas de sistema y configuración interna de voz
- `assistant.download`: Iniciar descarga del modelo IA
- `assistant.prepare`: Poner a punto al asistente

## Invariants
- Estructura de dominios de ejecución: implementación ubicada en `src/pages/index.mts`.
- Inerva a `PagesAssistantUca` (`@nhiko/uca-assistant/pages`) exclusivamente para interactuar con el asistente; no inerva ni gestiona drivers de voz (la voz es responsabilidad autónoma del propio Assistant).
- **Transiciones declaradas como constantes**: Las secuencias reactivas de estados están centralizadas como constantes en `src/constants.mts` (`CLICK_TRANSITIONS`, `ACTION_TRANSITIONS`, `PARAGRAPH_TRANSITIONS`), eliminando mapas locales duplicados.
- **Configuración provista por App**: `SetupUca` no define políticas (`local-only`), ni intenciones (`fast`), ni inspecciona `navigator.language`; recibe `assistantConfig` resuelto por `App` en el payload de `setup.render` y lo transmite directamente a `assistant.configure`.
- **Cero manipulación imperativa del DOM en el orquestador**: Toda la visualización de pasos está encapsulada en la capacidad `Stepper` (`@nhiko/capability-stepper`), liberando a `SetupUca` de `createElement`, `innerHTML` o llamadas imperativas (`mountStepsBar`, `updateStepsBar`, `renderDeviceSelector`).
- **Regla estricta 1 Handler = 1 Pulso**: Cada método handler emite estrictamente a lo sumo una señal `pulse` o actualiza su disposición (incluyendo `onMicGrantedParagraph` que muta únicamente el párrafo mediante `ParagraphSignalType.UPDATE` sin efectos colaterales).
- Flujo secuencial atómico de interacción en fases:
  1. **Montaje reactivo**: Card -> Picture -> Heading -> Stepper (Material Design 3) -> Paragraph -> Action.
  2. **Comprobación de compatibilidad**: Botón deshabilitado con etiqueta "Comprobando compatibilidad...".
  3. **Confirmación de compatibilidad**: Si el hardware/navegador es viable, el botón se habilita y pasa a etiqueta **"Comenzar carga de modelo"** con estilo corporativo de marca, y el párrafo confirma la compatibilidad mientras el paso 1 ("Modelo") en el Stepper se muestra activo.
  4. **Descarga o configuración de modelo**: Al hacer clic en "Comenzar carga de modelo", se inicia la configuración y descarga (`assistant.configure` -> `assistant.download`), el botón se deshabilita con etiqueta "Configurando modelo..." y el Stepper activa de forma autónoma su spinner dinámico.
  5. **Modelo listo**: Al completarse (`assistant.ready`), el Stepper transiciona el paso 1 a completado (`✓`), el botón pasa a **"Continuar"** habilitado con estilo de marca y el párrafo anuncia "¡Modelo preparado para su uso óptimo!".
  6. **Paso de permiso de micrófono**: Al hacer clic en "Continuar", el Stepper activa el paso 2 ("Micrófono"), el encabezado cambia a "Acceso al micrófono", el párrafo explica la necesidad del micrófono y el botón pasa a **"Permitir micrófono"**.
  7. **Delegación de permiso a App**: Al hacer clic en "Permitir micrófono", `SetupUca` emite `setup.request-mic` hacia `PageAppUca`. Al recibir la confirmación `setup.mic-granted`, el Stepper transiciona el paso 2 a completado (`✓`) y el paso 3 ("Explorar") a activo, el párrafo confirma la autorización y el botón pasa a "Comenzar a explorar".
  8. **Comienzo, apertura directa de PiP y sincronización**: Al hacer clic en "Comenzar a explorar", `SetupUca` abre la ventana flotante Document PiP (`document-pip.open`), sincroniza la escucha activa con `deviceId` (`assistant.listen`) y el modo exploración (`navigation.exploring: true`) en Session Storage, y emite `setup.event` para que `PageAppUca` avance su paso a `ready`. Cuando la ventana PiP se cierra, el botón se actualiza a **"Volver a explorar"**. Si se renderiza con `actionLabel: 'Volver a explorar'`, se monta directamente en estado listo con el Stepper en paso 3 sin comprobaciones redundantes.
