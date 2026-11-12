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
  - `DeviceSelector` (`@nhiko/capability-device-selector/pages`)
  - `Action` (`@nhiko/uca-action`)
  - `DocumentPip` (`@nhiko/capability-document-pip/pages`)

## Signal Contract (`SignalType`)
- `SignalType.RENDER` = `"setup.render"`
- `SignalType.UPDATE` = `"setup.update"`
- `SignalType.RENDERED` = `"setup.rendered"`
- `SignalType.EVENT` = `"setup.event"`
- `SignalType.PIP_CLOSED` = `"setup.pip-closed"`
- `SignalType.REQUEST_MIC` = `"setup.request-mic"`
- `SignalType.MIC_GRANTED` = `"setup.mic-granted"`
- `SignalType.MIC_DENIED` = `"setup.mic-denied"`
- `SignalType.SELECT_DEVICE` = `"setup.select-device"`

## Disposition Inputs (`inputs`)
- `SignalType.RENDER`: Solicitar renderizado del panel de configuración
- `SignalType.UPDATE`: Actualizar estado visual del panel de configuración desde App (`PageAppUca`)
- `SignalType.PIP_CLOSED`: Ventana Document PiP cerrada, reactivar botón con "Volver a explorar"
- `document-pip.opened`: Ventana Document PiP abierta correctamente
- `document-pip.closed`: Ventana Document PiP cerrada directamente, reactivar botón con "Volver a explorar"
- `document-pip.error`: Error al abrir ventana Document PiP; transiciona a `pip-error-paragraph` para informar al usuario y habilitar "Reintentar apertura"
- `card.created`: Tarjeta creada en el DOM, renderizar logo dentro de ella
- `picture.created`: Logotipo creado en el DOM, renderizar encabezado
- `heading.created`: Encabezado creado en el DOM, continuar con Stepper
- `heading.updated`: Encabezado actualizado en el DOM, avanzar al siguiente paso atómico
- `stepper.rendered`: Stepper Material Design 3 renderizado en el DOM, continuar con párrafo
- `stepper.updated`: Stepper actualizado en el DOM
- `paragraph.created`: Párrafo creado en el DOM, continuar con botón de acción
- `paragraph.updated`: Párrafo actualizado en el DOM, avanzar al siguiente paso atómico
- `action.created`: Botón de acción creado en el DOM; transiciona a `mounted` y emite `setup.rendered` hacia App
- `action.updated`: Botón de acción actualizado en el DOM
- `action.event`: Capturar interacción con el botón de acción y emitir `setup.event` hacia App
- `device-selector.rendered`: Selector de dispositivos renderizado en el DOM, continuar con botón de acción
- `device-selector.updated`: Selector de dispositivos actualizado en el DOM
- `device-selector.removed`: Selector de dispositivos removido del DOM, continuar con paso de exploración
- `device-selector.change`: Dispositivo de micrófono seleccionado por el usuario en el dropdown
- `setup.mic-granted`: Notificación emitida por App de que el micrófono fue autorizado por el usuario (incluye lista de `devices`)
- `setup.mic-denied`: Notificación emitida por App de que el micrófono fue denegado por el usuario o navegador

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
- `document-pip.open`: Abrir la ventana flotante Document Picture-in-Picture
- `document-pip.update`: Actualizar diálogo y transcripción en tiempo real en Document PiP
- `device-selector.render`: Renderizar el selector de dispositivos de entrada de audio en Material Design 3
- `device-selector.update`: Actualizar opciones o selección del selector de dispositivos
- `device-selector.remove`: Remover el selector de dispositivos del DOM
- `SignalType.RENDERED`: Notificar que el panel de configuración se ha renderizado completamente hacia App (`PageAppUca`)
- `SignalType.EVENT`: Notificar eventos de interacción en el panel de configuración hacia App (`PageAppUca`) con `{ action }`
- `SignalType.REQUEST_MIC`: Solicitar a `PageAppUca` que invoque el diálogo de autorización de micrófono del navegador
- `SignalType.SELECT_DEVICE`: Notificar a `PageAppUca` la selección del micrófono preferido por el usuario (disparado exclusivamente por selección deliberada del usuario mediante `userSelectedDeviceId`, evitando pulsos automáticos espurios al conceder permisos)
- `SignalType.PIP_CLOSED`: Notificar a `PageAppUca` que la ventana Document PiP ha sido cerrada

## Invariants
- **Desacoplamiento Estricto con Assistant (Pure View UCA)**: `SetupUca` es una UCA de presentación pura. No cataloga a `PagesAssistantUca`, no escucha ni emite señales de Assistant, y no construye prompts. Toda la orquestación cognitiva, de inferencia, warmup y diálogo con Gemini Nano está centralizada en `PageAppUca`.
- Estructura de dominios de ejecución: implementación ubicada en `src/pages/index.mts`.
- **SetupUca es OWNER exclusivo de la vista de Setup y de Document Picture-in-Picture (`DocumentPip`)**: Gestiona la apertura de la ventana flotante (`document-pip.open`) y reacciona a su cierre (`document-pip.closed`) para reactivar el botón de acción y notificar a App (`setup.pip-closed`).
- **App (`PageAppUca`) es OWNER exclusivo de la comunicación con Assistant y de los streams multimedia**: Toda la interacción con `PagesAssistantUca` (`assistant.check-suitability`, `assistant.configure`, `assistant.download`, `assistant.prepare`, `assistant.think`) y la sincronización con Media y Session Storage reside en `PageAppUca`.
- **Streams nativos y transforms para PiP y Voice**: En PiP y Voice se utilizan pipelines de Web Streams (`TransformStream` + `WritableStream`), habiéndose eliminado `handleTranscriptStorageChanged` y cualquier bombeo o intermediación manual de chunks de transcripción en Setup.
- **Estados y transiciones declarados como constantes (`SetupStatus`)**: Todos los identificadores de fase y estado de disposition (`SetupStatus.RENDERING_STEPPER`, `SetupStatus.RENDERING_CARD`, etc.) y las secuencias reactivas (`CLICK_TRANSITIONS`, `ACTION_TRANSITIONS`, `PARAGRAPH_TRANSITIONS`, `STEPPER_TRANSITIONS`) están centralizados estrictamente como constantes de uso en `src/constants.mts`, erradicando literales de cadena dispersos en la implementación.
- **Gating de botones por paso y prevención de bucles degenerativos**:
  - En cada paso interactivo, el botón de acción se muestra deshabilitado (`disabled: true`, superficie `muted`) mientras el asistente realiza su inferencia y locución cognitiva.
  - El botón se habilita (`disabled: false`, superficie `brand`) únicamente tras recibir `assistant.spoken` que transiciona a `SetupStatus.READY_TO_REQUEST_MIC` o `SetupStatus.READY_TO_EXPLORE`.
- **Esquema Ontológico de Máquina de Estados y Contexto de Acciones/Errores para Gemini Nano**:
  - Warmup (`assistant.prepare`): Inyecta el esquema completo de la máquina de estados `{ step1, step2, step3 }` con `{ title, description, status: 'done' | 'pending', goal, error?: string }` y las directivas ontológicas del asistente.
  - En cada acción de usuario (`modelo_preparado`, `continuar_paso2`, `microfono_concedido`, `cambio_microfono`, `pip_cerrado`) o error (`error_microfono`, `error_pip`), SetupUca construye y envía un payload estructurado a `assistant.think`:
    ```json
    {
      "action": "...",
      "context": "descripción situada del momento o incidencia"
    }
    ```
    junto al estado vivo de la máquina de estados (`buildStateMachine()`).
  - Schema de respuesta del modelo:
    ```json
    {
      "speak": "..."
    }
    ```
    El stream transformer (`createJsonStreamDemux` en `@nhiko/capability-stream-transformer`) desmultiplexa tanto `"speak"` como `"speech"` directamente hacia Piper VITS para síntesis de voz en tiempo real con latencia mínima.
  - Persona y directivas humanas: Nhiko habla 100% en primera persona como un compañero humano cercano y cálido ("yo", "ya estoy listo", "te escucharé"), con prohibición absoluta de disclaimers de IA o tecnicismos sobre hardware o modelos ("modelo", "hardware", "algoritmo").
- **Protección contra colisiones de ciclo de vida del DOM (State Guards)**:
  - Los handlers de ciclo de vida de componentes (`handleCardCreated`, `handleLogoCreated`, `handleHeadingCreated`, `handleStepperRendered`, `handleParagraphCreated`, `handleActionCreated`, `handleDeviceSelectorRendered`) verifican estrictamente `if (this.body?.status === SetupStatus.RENDERING_*)`. Esto previene que señales tardías o actualizaciones secundarias reinicien la máquina de estados o cancelen guías del asistente.
- **Cero manipulación imperativa del DOM en el orquestador**: Toda la visualización de pasos está encapsulada en la capacidad `Stepper` (`@nhiko/capability-stepper`), liberando a `SetupUca` de `createElement`, `innerHTML` o llamadas imperativas (`mountStepsBar`, `updateStepsBar`, `renderDeviceSelector`).
- **Regla estricta 1 Handler = 1 Pulso**: Cada método handler emite estrictamente a lo sumo una señal `pulse` o actualiza su disposición.
- **Cero manipulación directa del DOM (Zero Direct DOM)**: Ningún método del UCA accede a `document.getElementById` ni manipula `innerHTML` o `textContent` directamente. Todas las actualizaciones visuales fluyen a través de pulsos hacia los componentes hijos (`Heading`, `Paragraph`, `Action`, `Stepper`, `Picture`, `Card`).
- **Flujo canónico de 3 pasos con Iconografía Material Design 3**:
  1. **Paso 1 - Configuración de Nhiko + Warmup** (Icono Material `person`, representación humana de Nhiko, no robot):
     - Párrafo: "Perdone las molestias, estamos configurando su browser para optimizar la inteligencia artificial local...".
     - Botón inicial: **"Iniciar configuración de Nhiko"** (icono Material `person`).
     - Al hacer clic, el botón se deshabilita (`disabled: true`, superficie `muted`), cambia su texto a **"Configurando..."**, y el Stepper transiciona a estado `loading` (spinner giratorio en paso 1). Se despacha `start-download` hacia App iniciando configuración (`assistant.configure`) y descarga (`assistant.download`).
     - Al confirmarse la descarga, se ejecuta el warmup de Nhiko (`assistant.prepare`) para precargar la sesión sin latencia.
     - Al completarse la descarga y warmup (`assistant.ready`), el párrafo confirma "¡Modelo preparado y optimizado para su uso!", el Stepper marca el paso 1 como completado (`✓`) y el botón permanece como **"Continuar"** desactivado (`disabled: true`, superficie `muted`). Nhiko inicia su inferencia de presentación (`assistant.think`), presentándose por primera vez ("¡Hola! Soy Nhiko, tu asistente inmobiliario personal"). Únicamente tras concluir la locución física de voz (`assistant.spoken`), se activa el botón **"Continuar"** (`ready-model`, icono `arrow_forward`, superficie `brand`, habilitado).
  2. **Paso 2 - Presentación y Micrófono** (Icono Material `mic`):
     - Al hacer clic en "Continuar", el Stepper activa el paso 2 ("Micrófono"), el encabezado cambia a "Presentación y acceso al micrófono", el botón pasa a **"Permitir micrófono"** con icono Material `mic`, y en ese mismo instante Nhiko interviene por voz y texto (`start-mic-presentation` -> `assistant.think`) presentando el paso 2 e informando al usuario de lo que ocurre ("Estamos en el paso 2: acceso al micrófono. Como tu asistente inmobiliario personal, necesito acceso a tu micrófono para que podamos conversar en tiempo real con privacidad 100% local..."), reutilizando de forma permanente la sesión de `LanguageModel` precalentada en Step 1 sin recreaciones.
     - Al pulsar "Permitir micrófono", emite `setup.request-mic` delegando en `PageAppUca`.
     - **Detección reactiva y acompañamiento continuo del Asistente**:
       - *Petición de permiso*: Nhiko se presenta y explica la necesidad del micrófono con privacidad local (`assistant.think`).
       - *Si se concede (`setup.mic-granted`)*: el Stepper marca el paso 2 como completado (`✓`), el párrafo confirma la configuración, se renderiza el selector de dispositivos Material 3 (`DeviceSelector`), el botón se actualiza a **"Comenzar a explorar"** (`picture_in_picture_alt`) y Nhiko interviene por voz (`mic-granted-guide`) celebrando la autorización, comunicando el micrófono detectado y guiando a elegirlo o continuar.
       - *Si se deniega o cancela (`setup.mic-denied`)*: el párrafo explica la denegación, el botón ofrece **"Reintentar permiso"** y Nhiko interviene por voz (`mic-denied-guide`) explicando con empatía que el micrófono es indispensable para conversar y animando a reintentar.
       - *Si el usuario cambia de micrófono en el selector (`device-selector.change`)*: `@onDispositionChanged('selectedDeviceId')` sincroniza la selección hacia `PageAppUca`, y Nhiko interviene por voz (`selecting-device`) confirmando el dispositivo seleccionado e indicando que puede comenzar cuando lo desee.
       - *Si ya fue concedido previamente*: avanza directamente marcando el paso 2 con checkmark `✓`, renderizando `DeviceSelector` y activando el botón "Comenzar a explorar".
  3. **Paso 3 - Explorar** (Icono Material `picture_in_picture_alt`):
     - Al pulsar "Comenzar a explorar", transiciona a `removing-device-selector` (`device-selector.remove`).
     - Al eliminarse el selector del DOM, el Stepper activa el paso 3 ("Explorar"), el encabezado muestra "Modo Exploración" y pulsa `document-pip.open` con las dimensiones de la ventana flotante.
     - Al confirmarse `document-pip.opened`:
       * El Stepper marca **todos los pasos como completados (`✓`)** con `allCompleted: true`.
       * El encabezado pasa a **"Modo Exploración"**.
       * El párrafo confirma que la ventana flotante está activa para buscar y conversar en tiempo real.
       * El botón se deshabilita con texto **"Ventana flotante activa"** (`disabled: true`, superficie `muted`).
       * Emite `setup.event` con `action: 'explore'` hacia `PageAppUca`, lo que dispara `assistant.think` (`pip_abierto`): Nhiko da la bienvenida en primera persona dentro del PiP y explica con calidez cómo funciona la ventana flotante (siempre visible sobre los portales para buscar y comparar por voz).
     - Si la ventana flotante se cierra (`document-pip.closed` / `SignalType.PIP_CLOSED`):
       * El párrafo informa de que la ventana se ha cerrado.
       * El botón se habilita de inmediato con texto **"Volver a explorar"** (`disabled: false`, superficie `brand`).
       * Nhiko informa oralmente con calma que la ventana se ha cerrado (`pip_cerrado`).
       * Al pulsar "Volver a explorar", reabre Document PiP y vuelve a deshabilitar el botón en modo activo.
