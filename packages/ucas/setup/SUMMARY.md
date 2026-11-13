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

## Signal Contract (`SignalType`)
- `SignalType.RENDER` = `"setup.render"`
- `SignalType.UPDATE` = `"setup.update"`
- `SignalType.RENDERED` = `"setup.rendered"`
- `SignalType.EVENT` = `"setup.event"`
- `SignalType.REQUEST_MIC` = `"setup.request-mic"`
- `SignalType.MIC_GRANTED` = `"setup.mic-granted"`
- `SignalType.MIC_DENIED` = `"setup.mic-denied"`
- `SignalType.SELECT_DEVICE` = `"setup.select-device"`

## Disposition Inputs (`inputs`)
- `SignalType.RENDER`: Solicitar renderizado del panel de configuración
- `SignalType.UPDATE`: Actualizar estado visual del panel de configuración desde App (`PageAppUca`)
- `card.created`: Tarjeta creada en el DOM, renderizar logo dentro de ella
- `card.removed`: Tarjeta eliminada del DOM, emitir evento `setup.event` con `action: 'explore'` hacia App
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
- `device-selector.removed`: Selector de dispositivos removido del DOM, proceder a desmontar setup (`unmounting-setup`)
- `device-selector.change`: Dispositivo de micrófono seleccionado por el usuario en el dropdown
- `setup.mic-granted`: Notificación emitida por App de que el micrófono fue autorizado por el usuario (incluye lista de `devices`)
- `setup.mic-denied`: Notificación emitida por App de que el micrófono fue denegado por el usuario o navegador

## Disposition Outputs (`outputs`)
- `card.render`: Renderizar la tarjeta principal de configuración
- `card.remove`: Eliminar la tarjeta principal de configuración del DOM al avanzar a exploración
- `picture.render`: Renderizar el logotipo de Nhiko en el panel de configuración
- `heading.render`: Renderizar el encabezado de configuración
- `heading.update`: Actualizar el encabezado de configuración (ej. transición al paso de micrófono)
- `stepper.render`: Renderizar el indicador de pasos Stepper en Material Design 3
- `stepper.update`: Actualizar estado o paso activo del Stepper
- `paragraph.render`: Renderizar el párrafo de configuración
- `paragraph.update`: Actualizar texto del párrafo según el avance de la comprobación/descarga o permisos
- `action.render`: Renderizar el botón de acción en estado inicial deshabilitado
- `action.update`: Actualizar el botón de acción según la fase (carga de modelo / continuar / permitir micrófono / comenzar a explorar)
- `device-selector.render`: Renderizar el selector de dispositivos de entrada de audio en Material Design 3
- `device-selector.update`: Actualizar opciones o selección del selector de dispositivos
- `device-selector.remove`: Remover el selector de dispositivos del DOM
- `SignalType.RENDERED`: Notificar que el panel de configuración se ha renderizado completamente hacia App (`PageAppUca`)
- `SignalType.EVENT`: Notificar eventos de interacción en el panel de configuración hacia App (`PageAppUca`) con `{ action }`
- `SignalType.REQUEST_MIC`: Solicitar a `PageAppUca` que invoque el diálogo de autorización de micrófono del navegador
- `SignalType.SELECT_DEVICE`: Notificar a `PageAppUca` la selección del micrófono preferido por el usuario (disparado exclusivamente por selección deliberada del usuario mediante `userSelectedDeviceId`, evitando pulsos automáticos espurios al conceder permisos)

## Invariants
- **Desacoplamiento Estricto con Assistant (Pure View UCA)**: `SetupUca` es una UCA de presentación pura. No cataloga a `PagesAssistantUca`, no escucha ni emite señales de Assistant, y no construye prompts. Toda la orquestación cognitiva, de inferencia, warmup y diálogo con Gemini Nano está centralizada en `PageAppUca`.
- Estructura de dominios de ejecución: implementación ubicada en `src/pages/index.mts`.
- **SetupUca es OWNER exclusivo de la vista de Setup (`#setup-card`)**: Responsable de la descarga/warmup del modelo (Paso 1) y de la solicitud de micrófono con selector de dispositivos (Paso 2). Al pulsar "Comenzar a explorar", desasocia y desmonta limpiamente su tarjeta (`card.remove`) y emite `setup.event` con `action: 'explore'` hacia `PageAppUca`, transfiriendo la responsabilidad de la exploración y de Document PiP a `ExploreUca` (`@nhiko/uca-explore`).
- **App (`PageAppUca`) es OWNER exclusivo de la comunicación con Assistant y de los streams multimedia**: Toda la interacción con `PagesAssistantUca` (`assistant.check-suitability`, `assistant.configure`, `assistant.download`, `assistant.prepare`, `assistant.think`) y la sincronización con Media y Session Storage reside en `PageAppUca`.
- **Streams nativos y transforms para PiP y Voice**: En PiP y Voice se utilizan pipelines de Web Streams (`TransformStream` + `WritableStream`), habiéndose eliminado `handleTranscriptStorageChanged` y cualquier bombeo o intermediación manual de chunks de transcripción en Setup.
- **Estados y transiciones declarados como constantes (`SetupStatus`)**: Todos los identificadores de fase y estado de disposition (`SetupStatus.RENDERING_STEPPER`, `SetupStatus.RENDERING_CARD`, etc.) y las secuencias reactivas (`CLICK_TRANSITIONS`, `ACTION_TRANSITIONS`, `PARAGRAPH_TRANSITIONS`, `STEPPER_TRANSITIONS`) están centralizados estrictamente como constantes de uso en `src/constants.mts`, erradicando literales de cadena dispersos en la implementación.
- **Gating de botones por paso y prevención de bucles degenerativos**:
  - En cada paso interactivo, el botón de acción se muestra deshabilitado (`disabled: true`, superficie `muted`) mientras el asistente realiza su inferencia y locución cognitiva.
  - Al comenzar la locución física (`assistant.speaking`), `PageAppUca` emite `setup.update` con `SetupStatus.MODEL_AVAILABLE`: `SetupUca` marca el Stepper Step 1 como completado (`✓`), actualiza el texto a `"Nhiko ya está configurado"`, y mantiene el botón "Continuar" deshabilitado mientras dura el habla.
  - Al terminar la locución (`assistant.spoken`), `PageAppUca` emite `setup.update` con `SetupStatus.MODEL_SPOKEN`: `SetupUca` habilita el botón "Continuar" (`disabled: false`, superficie `brand`, `events: ['click']`) para avanzar a `mic-stepper` al pulsar; en el Paso 2 transiciona a `SetupStatus.READY_TO_REQUEST_MIC` activando "Permitir micrófono"; y en el Paso 3 transiciona a `SetupStatus.READY_TO_EXPLORE` / `READY_TO_START_EXPLORE` activando "Comenzar a explorar".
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
     - Párrafo inicial: "Perdone las molestias, estamos preparando a Nhiko en su navegador con privacidad 100% local...".
     - Botón inicial: **"Iniciar configuración de Nhiko"** (icono Material `person`).
     - Al hacer clic, el botón se deshabilita (`disabled: true`, superficie `muted`), cambia su texto a **"Configurando..."**, y el Stepper transiciona a estado `loading` (spinner giratorio en paso 1). Se despacha `start-download` hacia App iniciando configuración (`assistant.configure`) y descarga (`assistant.download`).
     - Al confirmarse la descarga, se ejecuta el warmup de Nhiko (`assistant.prepare`) para precargar la sesión sin latencia.
     - Al completarse la preparación (`assistant.ready`), Nhiko inicia su presentación oral (`assistant.think`).
     - En el instante exacto en que Nhiko comienza a hablar (`assistant.speaking`), el Stepper marca el paso 1 como completado (`✓`), el párrafo se actualiza de inmediato a **"Nhiko ya está configurado"** y el botón se muestra como **"Continuar"** bloqueado durante la locución (`disabled: true`, superficie `muted`).
     - Al concluir la locución física de voz (`assistant.spoken`), se activa de forma interactiva el botón **"Continuar"** (`ready-model`, icono `arrow_forward`, superficie `brand`, habilitado).
  2. **Paso 2 - Presentación y Micrófono** (Icono Material `mic`):
     - Al hacer clic en "Continuar", el Stepper activa el paso 2 ("Micrófono"), el encabezado cambia a "Presentación y Micrófono", el párrafo muestra la explicación de privacidad y de forma inmediata se renderiza el selector de dispositivos Material 3 (`DeviceSelector`), permitiendo al usuario ver e interactuar con sus micrófonos desde el primer instante.
     - El botón se inicializa en **"Permitir micrófono"** desactivado (`disabled: true`, superficie `muted`) mientras Nhiko interviene por voz y texto (`continuar_paso2` -> `assistant.think`) presentando el paso 2 e informando al usuario ("Estamos en el paso 2: acceso al micrófono...").
     - Al concluir la locución (`assistant.spoken`), el botón se habilita (`ready-to-request-mic`, superficie `brand`). El usuario puede seleccionar el micrófono que prefiera en el desplegable y hacer clic en **"Permitir micrófono"**.
     - Al pulsar "Permitir micrófono", emite `setup.request-mic` delegando en `PageAppUca`.
     - **Detección reactiva y acompañamiento continuo del Asistente**:
       - *Si se concede (`setup.mic-granted`)*: marca el paso 2 como completado (`✓`), remueve de inmediato el selector de dispositivos (`device-selector.remove`) y transiciona directamente al **Paso 3 (Explorar)**.
       - *Si se deniega o cancela (`setup.mic-denied`)*: el párrafo explica la denegación, el botón ofrece **"Reintentar permiso"** y Nhiko interviene por voz (`error_microfono`) explicando con empatía que el micrófono es indispensable para conversar y animando a reintentar.
       - *Si el usuario cambia de micrófono en el selector (`device-selector.change`)*: `@onDispositionChanged('selectedDeviceId')` sincroniza la selección hacia `PageAppUca`.
       - *Si ya fue concedido previamente*: avanza directamente al paso 3.
  3. **Paso 3 - Explorar (en Setup)**:
     - Al concederse el micrófono en el Paso 2, se remueve de inmediato el selector de dispositivos (`device-selector.remove`) y Setup transiciona directamente a Step 3: el Stepper marca el paso 3 activo con todos los pasos completados (`activeStep: 3`, `allCompleted: true`), el encabezado cambia a "Modo Exploración", el párrafo muestra el mensaje de preparación ("La configuración ha finalizado con éxito. Pulsa en \"Comenzar a explorar\" para abrir la ventana flotante de Nhiko.") y el botón se renderiza inicialmente como **"Comenzar a explorar" bloqueado durante la locución** (`disabled: true`, superficie `muted`).
     - Al concluir la locución oral del asistente (`assistant.spoken` recibido en `PageAppUca`), este emite `setup.update` con `SetupStatus.READY_TO_EXPLORE`, momento en el cual `SetupUca` habilita de forma interactiva el botón **"Comenzar a explorar"** (`disabled: false`, superficie `brand`, `picture_in_picture_alt`).
     - Al pulsar "Comenzar a explorar" en este Paso 3, Setup transiciona a `unmounting-setup` emitiendo `card.remove` para desmontar limpiamente la tarjeta `#setup-card`.
     - Al confirmarse `card.removed`, emite `setup.event` con `action: 'explore'` hacia `PageAppUca`, completando la transición hacia la nueva página `ExploreUca` (`@nhiko/uca-explore`) para la apertura de Document PiP.
