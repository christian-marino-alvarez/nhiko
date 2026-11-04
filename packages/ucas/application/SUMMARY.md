# NhikoUca (`@nhiko/uca-application`)

- **Kind**: UCA (`Uca<Body>`)
- **ID**: `nhiko`
- **Source Files**: `src/constants.mts`, `src/index.mts`, `src/schema.mts`, `src/types.mts`
- **Purpose**: Clasificar, ordenar y priorizar pisos siguiendo los requerimientos del usuario para poder conseguir comprar el mejor piso
- **AIM**: Ayudar mediante la navegación por voz atendiendo a los comandos de voz de guardar, ordenar, comparar, etc. que el usuario requiera tras la búsqueda de su piso
- **Cataloged Children (`catalog()`)**: Communication (`@nhiko/capability-communication`), DocumentPip (`@nhiko/capability-document-pip`), Engine (`@nhiko/capability-engine`), Shard (`@nhiko/capability-shard`), Telemetry (`@nhiko/capability-telemetry`), AssistantUca (`@nhiko/uca-assistant`), OnboardingUca (`@nhiko/uca-onboarding`), SetupUca (`@nhiko/uca-setup`)

## Signal Contract (`SignalType`)
- `SignalType.SYNC` = `"nhiko.sync"`
- `SignalType.SYNCED` = `"nhiko.synced"`

## Disposition Inputs (`inputs`)
| Signal | Handler | DataType | Schema | Description |
| :--- | :--- | :--- | :--- | :--- |
| `DispositionSignal.INNERVATED` | `handleInnervated` | `DataType.BODY` | `bodySchema` | Consultar en Communication el estado actual de señales publicadas por otros ámbitos al iniciar este contexto |
| `DispositionSignal.UPDATED` | `handleUpdated` | `DataType.BODY` | `bodySchema` | Actualizar la disposición de la aplicación y despachar el pulso correspondiente según el estado activo |
| `CommunicationSignalType.CHANGED` | `handleCommunicationChanged` | `CommunicationDataType.CHANGED_PAYLOAD` | `communicationChangedPayloadSchema` | Reaccionar a las señales inter-ámbito publicadas en Session Storage (`signal::<EVENT_NAME>`) por otros contextos |
| `CommunicationSignalType.SET_COMPLETED` | `handleCommunicationSetCompleted` | `CommunicationDataType.CHANGED_PAYLOAD` | `communicationChangedPayloadSchema` | Confirmar la persistencia de una señal en Session Storage y continuar las transiciones locales cuando corresponda |
| `EngineSignalType.INSTALLED` | `handleEngineInstalled` | `EngineDataType.INSTALLED_PAYLOAD` | `installedPayloadSchema` | Reaccionar al evento de instalación o actualización de la extensión actualizando la disposición con reason |
| `EngineSignalType.ACTION_CLICKED` | `handleEngineActionClicked` | `EngineDataType.ACTION_CLICKED_PAYLOAD` | `engineActionClickedPayloadSchema` | Reactivar el estado de bienvenida con el botón Start disponible cuando el usuario hace clic en el icono de la extensión en la barra de herramientas |
| `SetupSignalType.COMPLETED` | `handleSetupCompleted` | `SetupDataType.COMPLETED_PAYLOAD` | `setupCompletedPayloadSchema` | Recibir la confirmación de que SetupUca ha verificado el modelo operativo local al 100% y actualizar la disposición a ready |
| `OnboardingSignalType.RENDERED` | `handleOnboardingRendered` | `OnboardingDataType.BODY` | `onboardingBodySchema` | Precalentar la sesión de AssistantUca y pre-generar la presentación inicial de Nhiko mientras el usuario revisa la página de bienvenida |
| `OnboardingSignalType.EVENT` | `handleOnboardingEvent` | `OnboardingDataType.EVENT_CONTEXT` | `onboardingEventContextSchema` | Recibir el clic en Start desde OnboardingUca y abrir la ventana Document PiP |
| `DocumentPipSignalType.OPENED` | `handleDocumentPipOpened` | `DocumentPipDataType.STATE_PAYLOAD` | `documentPipStatePayloadSchema` | Reflejar inmediatamente la presentación precalentada en OnboardingUca si la sesión en Offscreen ya está lista, o solicitar a AssistantUca presentarse como Nhiko en caso contrario |
| `DocumentPipSignalType.UPDATED` | `handleDocumentPipUpdated` | `DocumentPipDataType.STATE_PAYLOAD` | `documentPipStatePayloadSchema` | Reflejar la presentación de Nhiko en OnboardingUca una vez actualizada la ventana Document PiP |
| `DocumentPipSignalType.CLOSED` | `handleDocumentPipClosed` | `DocumentPipDataType.STATE_PAYLOAD` | `documentPipStatePayloadSchema` | Restablecer el estado a assistant-ready y reactivar la opción Start en OnboardingUca cuando se cierra la ventana Document PiP |
| `AssistantSignalType.READY` | `handleAssistantReady` | `AssistantDataType.READY_PAYLOAD` | `assistantReadyPayloadSchema` | Recibir la confirmación de que AssistantUca ha finalizado el warmup y habilitar el botón Start en OnboardingUca |
| `AssistantSignalType.PRESENTED` | `handleAssistantPresented` | `AssistantDataType.PRESENTED_PAYLOAD` | `assistantPresentedPayloadSchema` | Recibir la presentación inicial { speakText, actions } de AssistantUca y actualizar la disposición a presented |
| `AssistantSignalType.RESPONDED` | `handleAssistantResponded` | `AssistantDataType.RESPONDED_PAYLOAD` | `assistantRespondedPayloadSchema` | Recibir la respuesta { speakText, actions } de AssistantUca y mostrarla en la ventana Document PiP junto al texto del usuario |

## Disposition Outputs (`outputs`)
| Signal | DataType | Schema | Description |
| :--- | :--- | :--- | :--- |
| `CommunicationSignalType.SET` | `CommunicationDataType.SET_PAYLOAD` | `communicationSetPayloadSchema` | Publicar una señal inter-ámbito en Session Storage con formato `signal::<EVENT_NAME>` |
| `CommunicationSignalType.GET` | `CommunicationDataType.GET_PAYLOAD` | `communicationGetPayloadSchema` | Consultar en Session Storage las señales inter-ámbito publicadas previamente por otros contextos |
| `EngineSignalType.INSTALL` | `EngineDataType.OPEN_PAYLOAD` | `engineOpenPayloadSchema` | Abrir la página inicial de Setup o de Onboarding tras la instalación (reason === "install") en Engine |
| `EngineSignalType.UPGRADE` | `EngineDataType.OPEN_PAYLOAD` | `engineOpenPayloadSchema` | Abrir la página inicial de Setup o de Onboarding tras la actualización de la extensión (reason === "update") en Engine |
| `SetupSignalType.RENDER` | `SetupDataType.RENDER_PAYLOAD` | `setupRenderPayloadSchema` | Ordenar a SetupUca renderizar y verificar el modelo operativo local con la barra de progreso |
| `SetupSignalType.NAVIGATE` | `SetupDataType.NAVIGATE_PAYLOAD` | `setupNavigatePayloadSchema` | Ordenar a SetupUca navegar hacia la página de bienvenida (OnboardingUca) una vez verificado el modelo |
| `DocumentPipSignalType.OPEN` | `DocumentPipDataType.OPEN_PAYLOAD` | `documentPipOpenPayloadSchema` | Abrir la ventana flotante Document Picture-in-Picture al pulsar Start en el onboarding |
| `DocumentPipSignalType.UPDATE` | `DocumentPipDataType.UPDATE_PAYLOAD` | `documentPipUpdatePayloadSchema` | Actualizar en Document Picture-in-Picture el texto del usuario y la respuesta speakText de Nhiko |
| `OnboardingSignalType.RENDER` | `OnboardingDataType.RENDER_PAYLOAD` | `onboardingRenderPayloadSchema` | Ordenar a OnboardingUca renderizar y sincronizar la vista principal de bienvenida y condiciones de uso |
| `OnboardingSignalType.READY` | `OnboardingDataType.READY_PAYLOAD` | `onboardingReadyPayloadSchema` | Notificar a OnboardingUca que el warmup ha terminado para activar el botón Start |
| `OnboardingSignalType.PRESENT` | `OnboardingDataType.PRESENT_PAYLOAD` | `onboardingPresentPayloadSchema` | Ordenar a OnboardingUca reflejar en la página la presentación generada por AssistantUca |
| `AssistantSignalType.PREPARE` | `AssistantDataType.PREPARE_PAYLOAD` | `assistantPreparePayloadSchema` | Ordenar a AssistantUca precalentar la sesión de LanguageModel y preparar la presentación de Nhiko en segundo plano |
| `AssistantSignalType.INTRODUCE` | `AssistantDataType.INTRODUCE_PAYLOAD` | `assistantIntroducePayloadSchema` | Ordenar a AssistantUca presentarse como Nhiko devolviendo { speakText, actions } tras abrir Document PiP |
| `ShardSignalType.MOUNT` | `ShardDataType.MOUNT_PAYLOAD` | `mountPayloadSchema` | Montar y sincronizar el ámbito Shard en la página activa |

## Body Schema (`bodySchema`) & Payload Schemas
- `id`: `z.string().optional()`
- `context`: `z.string().optional()`
- `source`: `z.string().optional()`
- `language`: `z.string().optional()`
- `status`: `z.string().optional()`
- `userText`: `z.string().optional()`
- `speakText`: `z.string().optional()`
- `actions`: `z.array(assistantActionSchema).optional()`
- `heading`: `z.string().optional()`
- `presentation`: `z.string().optional()`
- **Additional Schemas**: `statusPayloadSchema`

## Mandatory Invariants
- **1 Handler = 1 Pulse**: Every `handle*` method must emit at most one `this.pulse(...)` (or `this.updateDispositionBody(...)`, chaining the next pulse in `handleUpdated`).
- **Single Return**: Every method/function must have at most one `return` statement at the end.
