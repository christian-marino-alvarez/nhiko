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
- **Gating de botones por paso, estado continuo de carga y sincronización con reproducción oral**:
  - En cada paso interactivo y en todas las transiciones (Paso 1 -> Paso 2, Paso 2 -> Paso 3, Paso 3 -> Exploración), tanto el Stepper (indicador circular con spinner `SPINNER_SVG`, `state: 'loading'`) como el botón de acción (`content: 'Cargando...', icon: 'sync', disabled: true`, superficie `muted`) muestran activamente el estado de carga desde que se pulsa o se transiciona hasta el instante exacto en que comienza la reproducción del audio (`assistant.speaking`), momento en el cual se retira de inmediato el spinner y se activa la acción correspondiente para que el usuario interactúe sin esperas artificiales.
  - Al comenzar la locución física (`assistant.speaking`) en Step 1, `PageAppUca` emite `setup.update` con `SetupStatus.MODEL_AVAILABLE`: `SetupUca` marca el Stepper Step 1 como completado (`✓`), actualiza el texto a `"Nhiko ya está configurado"`, y mantiene el botón "Continuar" deshabilitado mientras dura el habla.
  - Al terminar la locución (`assistant.spoken`), `PageAppUca` emite `setup.update` con `SetupStatus.MODEL_SPOKEN`: `SetupUca` habilita el botón "Continuar" (`disabled: false`, superficie `brand`, `events: ['click']`) para avanzar a `mic-stepper` al pulsar (`continue-step2`).
  - En la transición hacia el Paso 2 (`continue-step2` -> `MIC_STEPPER`), el Stepper activa el paso 2 con `state: 'loading'`, el botón muestra `Cargando...` bloqueado mientras el modelo procesa y sintetiza; en el instante exacto en que comienza la reproducción del audio (`assistant.speaking`), `PageAppUca` sincroniza `READY_TO_REQUEST_MIC_STEPPER` -> `READY_TO_REQUEST_MIC`, retirando el spinner para activar el círculo en `state: 'active'` y habilitando de inmediato "Permitir micrófono".
  - Tras concederse el permiso de micrófono (`setup.mic-granted`), el Stepper marca el paso 2 como completado (`✓`), se renderiza el selector de dispositivos, el párrafo confirma la configuración y el botón se coloca en `Cargando...`; al comenzar la reproducción del audio (`assistant.speaking`), transiciona a `SetupStatus.READY_TO_CONTINUE_STEP3` habilitando el botón "Continuar" (`arrow_forward`) para emitir `continue-step3`.
  - Al pulsar "Continuar" hacia el Paso 3 (`continue-step3`), `SetupUca` remueve el selector de dispositivos, transiciona a `SetupStatus.EXPLORE_STEPPER` con el Stepper marcando el paso 3 en carga (`state: 'loading'`), el encabezado cambia a "Prueba de voz", el párrafo presenta la frase de prueba obligatoria (`STEP3_TEST_PHRASE`: «Hola Nhiko, busca un piso luminoso en el centro»), y el botón se bloquea en `Cargando...` con spinner; en cuanto comienza la reproducción del audio (`assistant.speaking`), `PageAppUca` retira el spinner (`VOICE_CHECK_LISTENING_STEPPER` -> `VOICE_CHECK_LISTENING`), activa el círculo en `state: 'active'`, sitúa el botón en `Escuchando tu voz...` e inicia la escucha con `SpeechRecognition`.
  - La validación de voz en el Paso 3 es rigurosa: no acepta palabras sueltas, monosílabos ni detección genérica de sonido; exige la pronunciación progresiva de la frase («Hola Nhiko, busca un piso luminoso en el centro») validando al menos 4 tokens de contenido secuenciales con `matchedLen >= 38` o todos los atributos clave (`busca`/`piso` + `luminoso` + `centro` con saludo/nombre/contexto). Al confirmarse, el Stepper se completa con checkmark (`✓`, `allCompleted: true`), el párrafo muestra la tarjeta en verde con "✅ OK — Frase reconocida correctamente", y el botón se coloca en `Cargando...` (`disabled: true`), manteniéndose estrictamente bloqueado durante toda la locución de confirmación (`assistant.speaking` de `voz_validada`) y activando "Comenzar a explorar" (`picture_in_picture_alt`, `READY_TO_EXPLORE`) únicamente cuando el asistente finaliza por completo su locución de confirmación (`assistant.spoken`).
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
  - Persona y directivas cercanas: Nhiko habla en primera persona como tu compañero y asesor inmobiliario cercano y cálido ("yo", "ya estoy listo", "te escucharé"), evitando decir "tu compañero humano" y con prohibición absoluta de disclaimers de IA o tecnicismos sobre hardware o modelos ("modelo", "hardware", "algoritmo").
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
       - *Si se concede (`setup.mic-granted`)*: desmonta de inmediato el selector de dispositivos (`device-selector.remove`), marca el paso 2 como completado (`✓`) y avanza de forma fluida y directa al **Paso 3 (Prueba de voz)** sin forzar al usuario a pulsar otro botón redundante en el Paso 2.
       - *Si se deniega o cancela (`setup.mic-denied`)*: el párrafo explica la denegación, el botón ofrece **"Reintentar permiso"** y Nhiko interviene por voz (`error_microfono`) explicando con empatía que el micrófono es indispensable para conversar y animando a reintentar.
       - *Si el usuario cambia de micrófono en el selector (`device-selector.change`)*: `@onDispositionChanged('selectedDeviceId')` sincroniza la selección hacia `PageAppUca`.
  3. **Paso 3 - Comprobación de Voz (en Setup)** (Icono Material `record_voice_over`):
     - Al concederse el micrófono en el Paso 2 (`setup.mic-granted`), Setup transiciona a Step 3: el Stepper marca el paso 3 activo (`activeStep: 3`), el encabezado cambia a "Prueba de voz", el párrafo presenta la frase de prueba separada visualmente en su propia tarjeta/caja destacada (`STEP3_TEST_PHRASE`: «Hola Nhiko, busca un piso luminoso en el centro»), y el botón se configura inicialmente en "Esperando voz..." deshabilitado.
     - Nhiko presenta el paso por voz (`continuar_paso3`), invitando al usuario a leer la frase en voz alta.
     - Al culminar la locución de Nhiko (`assistant.spoken`), `PageAppUca` activa la escucha con `SpeechRecognition` en tiempo real (`VOICE_CHECK_LISTENING`).
     - A medida que el usuario vocaliza la frase, la transcripción se proyecta en directo con iluminación progresiva de caracteres y palabras coincidentes en verde (`calculateMatchedTargetLength` y `renderVoiceCheckHtml`) mientras el texto pendiente permanece atenuado, mostrando el texto transcrito en vivo debajo ("🎙️ ...").
     - Una vez verificada la coincidencia léxica y vocalización con éxito (`VOICE_CHECK_VALIDATED`), la tarjeta visual se ilumina al 100% en verde mostrando el distintivo "✅ OK — Frase reconocida correctamente", `SetupUca` actualiza el Stepper completando el paso 3 (`✓`, `allCompleted: true`), transiciona a `READY_TO_EXPLORE` habilitando el botón **"Comenzar a explorar"** (`picture_in_picture_alt`, superficie `brand`), y Nhiko confirma con calidez por voz (`voz_validada`) que le ha entendido a la perfección.
     - En caso de incidencia acústica o error en el reconocedor, se muestra "❌ KO — No se pudo verificar la voz", permitiendo al usuario continuar hacia la exploración sin quedar bloqueado.
     - Al pulsar "Comenzar a explorar", Setup transiciona a `unmounting-setup` emitiendo `card.remove` para desmontar limpiamente la tarjeta `#setup-card`.
     - Al confirmarse `card.removed`, emite `setup.event` con `action: 'explore'` hacia `PageAppUca`, completando la transición hacia `ExploreUca` (`@nhiko/uca-explore`) para la apertura de Document PiP.
