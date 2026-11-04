# OnboardingUca (`@nhiko/uca-onboarding`)

- **Kind**: UCA (`Uca<Body>`)
- **ID**: `onboarding`
- **Source Files**: `src/constants.mts`, `src/index.mts`, `src/schema.mts`, `src/types.mts`
- **Purpose**: Dar la bienvenida al usuario a Nhiko una vez verificado el modelo local en SetupUca, explicando las condiciones de uso de privacidad 100% local y ofreciendo el botón Start para abrir la ventana Picture-in-Picture
- **AIM**: Presentar la vista de bienvenida y condiciones de uso de Nhiko con el emblema agéntico centrado, insignias apiladas sin solapamiento y el botón Start para abrir la ventana Picture-in-Picture donde Nhiko se presenta
- **Cataloged Children (`catalog()`)**: Browser (`@nhiko/capability-browser`), Page (`@nhiko/capability-page`), Telemetry (`@nhiko/capability-telemetry`), ViewUca (`@nhiko/uca-view`)

## Signal Contract (`SignalType`)
- `SignalType.RENDER` = `"onboarding.render"`
- `SignalType.RENDERED` = `"onboarding.rendered"`
- `SignalType.READY` = `"onboarding.ready"`
- `SignalType.PRESENT` = `"onboarding.present"`
- `SignalType.PRESENTED` = `"onboarding.presented"`
- `SignalType.EVENT` = `"onboarding.event"`

## Disposition Inputs (`inputs`)
| Signal | Handler | DataType | Schema | Description |
| :--- | :--- | :--- | :--- | :--- |
| `DispositionSignal.INNERVATED` | `handleInnervated` | `DataType.BODY` | `bodySchema` | Inicializar la página de bienvenida (Onboarding) cuando se ejecuta en surface/pages/onboarding/index.html |
| `SignalType.RENDER` | `handleRender` | `DataType.RENDER_PAYLOAD` | `renderPayloadSchema` | Solicitar a Page el montaje de #onboarding-root y delegar a ViewUca la tarjeta de bienvenida con las condiciones de uso y el botón Start |
| `SignalType.READY` | `handleReady` | `DataType.READY_PAYLOAD` | `readyPayloadSchema` | Habilitar el botón Start y mostrar el estado listo cuando AssistantUca termina el warmup de la sesión |
| `SignalType.PRESENT` | `handlePresent` | `DataType.PRESENT_PAYLOAD` | `presentPayloadSchema` | Reflejar en la tarjeta de bienvenida que Nhiko se ha presentado en la ventana Picture-in-Picture tras pulsar Start |
| `PageSignalType.RENDERED` | `handlePageRendered` | `PageDataType.BODY` | `pageBodySchema` | Delegar a ViewUca la construcción de la vista una vez que Page ha asegurado el contenedor #onboarding-root |
| `BrowserSignalType.DETECTED` | `handleBrowserDetected` | `DataType.BODY` | `bodySchema` | Recibir el idioma configurado del navegador y aplicarlo a la especificación del onboarding |
| `BrowserSignalType.CHANGED` | `handleBrowserChanged` | `DataType.BODY` | `bodySchema` | Actualizar el idioma de la sesión cuando cambie la configuración de idioma del navegador |
| `ViewSignalType.RENDERED` | `handleViewRendered` | `ViewDataType.BODY` | `viewBodySchema` | Propagar la confirmación cuando ViewUca ha renderizado la tarjeta de bienvenida con el botón Start |
| `ViewSignalType.COMPONENT_UPDATED` | `handleComponentUpdated` | `ViewDataType.UPDATE_COMPONENT_PAYLOAD` | `viewUpdateComponentPayloadSchema` | Continuar la cola secuencial de actualizaciones de componentes de la vista de bienvenida |
| `ViewSignalType.EVENT` | `handleViewEvent` | `ViewDataType.EVENT_CONTEXT` | `viewEventContextSchema` | Propagar el clic en el botón Start capturado por ViewUca hacia onboarding.event |

## Disposition Outputs (`outputs`)
| Signal | DataType | Schema | Description |
| :--- | :--- | :--- | :--- |
| `PageSignalType.RENDER` | `PageDataType.RENDER_PAYLOAD` | `pageRenderPayloadSchema` | Solicitar a Page el montaje del contenedor raíz #onboarding-root y su título |
| `PageSignalType.NAVIGATE` | `PageDataType.RENDER_PAYLOAD` | `pageRenderPayloadSchema` | Redirigir hacia la página de Setup si la sesión aún requiere verificación del modelo local |
| `ViewSignalType.RENDER` | `ViewDataType.RENDER_PAYLOAD` | `viewRenderPayloadSchema` | Delegar a ViewUca la construcción de la tarjeta de bienvenida y condiciones de uso de Nhiko |
| `ViewSignalType.UPDATE_COMPONENT` | `ViewDataType.UPDATE_COMPONENT_PAYLOAD` | `viewUpdateComponentPayloadSchema` | Actualizar los componentes de la tarjeta de bienvenida cuando Nhiko se presenta en Picture-in-Picture |
| `SignalType.RENDERED` | `DataType.BODY` | `bodySchema` | Confirmación de que la página de bienvenida se ha renderizado |
| `SignalType.PRESENTED` | `DataType.PRESENT_PAYLOAD` | `presentPayloadSchema` | Confirmación de que la presentación de Nhiko se ha reflejado en la página de bienvenida |
| `SignalType.EVENT` | `DataType.EVENT_CONTEXT` | `eventContextSchema` | Evento de interacción del usuario emitido desde la página de bienvenida (clic en Start) |

## Body Schema (`bodySchema`) & Payload Schemas
- `id`: `z.string().optional()`
- `namespace`: `z.string().optional()`
- `rootElementId`: `z.string().optional()`
- `title`: `z.string().optional()`
- `language`: `z.string().optional()`
- `skeletonText`: `z.string().optional()`
- `status`: `z.string().optional()`
- `specification`: `specificationSchema.optional()`
- `components`: `z.array(componentSchema).readonly().optional()`
- **Additional Schemas**: `readyPayloadSchema`, `presentPayloadSchema`, `renderPayloadSchema`

## Mandatory Invariants
- **1 Handler = 1 Pulse**: Every `handle*` method must emit at most one `this.pulse(...)` (or `this.updateDispositionBody(...)`, chaining the next pulse in `handleUpdated`).
- **Single Return**: Every method/function must have at most one `return` statement at the end.
