# SetupUca (`@nhiko/uca-setup`)

- **Kind**: UCA (`Uca<Body>`)
- **ID**: `setup`
- **Source Files**: `src/constants.mts`, `src/index.mts`, `src/schema.mts`, `src/types.mts`
- **Purpose**: Validar y chequear en la página de instalación que disponemos del modelo operativo local para que AssistantUca funcione como Nhiko, mostrando la barra de progreso de carga o descarga del modelo
- **AIM**: Presentar la página de instalación y verificación de Nhiko centrada a pantalla completa con el emblema agéntico, insignias de privacidad local, estado de validación y barra de progreso (0..100%) de carga o descarga del modelo
- **Cataloged Children (`catalog()`)**: Browser (`@nhiko/capability-browser`), Page (`@nhiko/capability-page`), Prompt (`@nhiko/capability-prompt`), Telemetry (`@nhiko/capability-telemetry`), ViewUca (`@nhiko/uca-view`)

## Signal Contract (`SignalType`)
- `SignalType.RENDER` = `"setup.render"`
- `SignalType.RENDERED` = `"setup.rendered"`
- `SignalType.COMPLETED` = `"setup.completed"`
- `SignalType.NAVIGATE` = `"setup.navigate"`

## Disposition Inputs (`inputs`)
| Signal | Handler | DataType | Schema | Description |
| :--- | :--- | :--- | :--- | :--- |
| `DispositionSignal.INNERVATED` | `handleInnervated` | `DataType.BODY` | `bodySchema` | Inicializar la página de instalación (Setup) cuando se ejecuta en surface/pages/setup/index.html |
| `SignalType.RENDER` | `handleRender` | `DataType.RENDER_PAYLOAD` | `renderPayloadSchema` | Renderizar la tarjeta de instalación y barra de progreso del modelo local |
| `SignalType.NAVIGATE` | `handleNavigate` | `DataType.NAVIGATE_PAYLOAD` | `navigatePayloadSchema` | Navegar hacia la página de bienvenida (Onboarding) una vez verificado el modelo local |
| `PageSignalType.RENDERED` | `handlePageRendered` | `PageDataType.BODY` | `pageBodySchema` | Delegar a ViewUca el renderizado de la tarjeta de instalación una vez asegurado #setup-root |
| `BrowserSignalType.DETECTED` | `handleBrowserDetected` | `DataType.BODY` | `bodySchema` | Recibir el idioma del navegador y solicitar a Page el renderizado inicial de #setup-root |
| `BrowserSignalType.CHANGED` | `handleBrowserChanged` | `DataType.BODY` | `bodySchema` | Actualizar el idioma del navegador en SetupUca |
| `PromptSignalType.PROGRESS` | `handlePromptProgress` | `PromptDataType.PROGRESS_RESULT` | `promptProgressResultSchema` | Actualizar en tiempo real la barra de progreso (0..100%) de verificación y descarga del modelo local |
| `PromptSignalType.AVAILABILITY` | `handlePromptAvailability` | `PromptDataType.AVAILABILITY_RESULT` | `promptAvailabilityResultSchema` | Confirmar que el modelo local está verificado y operativo y emitir setup.completed |
| `ViewSignalType.RENDERED` | `handleViewRendered` | `ViewDataType.BODY` | `viewBodySchema` | Iniciar la verificación y preparación real del modelo local (prompt.prepare) al mostrarse la vista de Setup |
| `ViewSignalType.COMPONENT_UPDATED` | `handleComponentUpdated` | `ViewDataType.UPDATE_COMPONENT_PAYLOAD` | `viewUpdateComponentPayloadSchema` | Continuar la cola secuencial de actualizaciones de componentes de la vista de Setup |

## Disposition Outputs (`outputs`)
| Signal | DataType | Schema | Description |
| :--- | :--- | :--- | :--- |
| `PageSignalType.RENDER` | `PageDataType.RENDER_PAYLOAD` | `pageRenderPayloadSchema` | Montar el contenedor raíz #setup-root en el documento |
| `PageSignalType.NAVIGATE` | `PageDataType.RENDER_PAYLOAD` | `pageRenderPayloadSchema` | Navegar hacia la página de Onboarding tras completar Setup |
| `PromptSignalType.PREPARE` | `PromptDataType.PREPARE_PAYLOAD` | `promptPreparePayloadSchema` | Solicitar a la capacidad Prompt la validación y carga del modelo operativo local |
| `ViewSignalType.RENDER` | `ViewDataType.RENDER_PAYLOAD` | `viewRenderPayloadSchema` | Construir la vista de instalación con barra de progreso en ViewUca |
| `ViewSignalType.UPDATE_COMPONENT` | `ViewDataType.UPDATE_COMPONENT_PAYLOAD` | `viewUpdateComponentPayloadSchema` | Actualizar la barra de progreso y etiqueta de porcentaje durante la validación del modelo |
| `SignalType.RENDERED` | `DataType.BODY` | `bodySchema` | Confirmación de que la vista de Setup se ha renderizado |
| `SignalType.COMPLETED` | `DataType.COMPLETED_PAYLOAD` | `completedPayloadSchema` | Notificar a NhikoUca que la validación y carga del modelo operativo local ha finalizado al 100% |

## Body Schema (`bodySchema`) & Payload Schemas
- `id`: `z.string().optional()`
- `namespace`: `z.string().optional()`
- `rootElementId`: `z.string().optional()`
- `title`: `z.string().optional()`
- `language`: `z.string().optional()`
- `skeletonText`: `z.string().optional()`
- `status`: `z.string().optional()`
- `progress`: `z.number().min(0).max(100).optional()`
- `specification`: `specificationSchema.optional()`
- `components`: `z.array(componentSchema).readonly().optional()`
- **Additional Schemas**: `renderPayloadSchema`, `completedPayloadSchema`, `navigatePayloadSchema`

## Mandatory Invariants
- **1 Handler = 1 Pulse**: Every `handle*` method must emit at most one `this.pulse(...)` (or `this.updateDispositionBody(...)`, chaining the next pulse in `handleUpdated`).
- **Single Return**: Every method/function must have at most one `return` statement at the end.
