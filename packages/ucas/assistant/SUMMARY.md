# Assistant UCA (`@nhiko/uca-assistant`)

- **Kind**: UCA (`Uca<AssistantBody>`)
- **ID**: `assistant`
- **Package**: `@nhiko/uca-assistant`
- **Source Files**: `src/engine/index.mts`, `src/constants.mts`, `src/schema.mts`, `src/types.mts`
- **Scopes**: Engine (`./engine`, `./constants`, `./types`, `./schema`)
- **Catalogs**:
  - `Communication` (`@nhiko/capability-communication/engine`)
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.3`, `@nhiko/capability-communication@^1.0.0`
- **AIM**: Gestionar las acciones, habla, navegación y pensamiento del asistente cognitivo con máquina de estados finita

## Catalogs
- `Communication` (`@nhiko/capability-communication/engine`)

## Statuses (`AssistantStatus`)
- `'downloaded'`: Modelo o recursos del asistente descargados y presentes localmente.
- `'ready'`: Asistente preparado, inicializado y listo para recibir órdenes.
- `'speaking'`: Asistente ejecutando una locución o emitiendo habla.
- `'thinking'`: Asistente procesando, razonando o esperando respuesta de inferencia.
- `'waiting'`: Asistente en reposo / espera activa de la siguiente interacción.
- `'typing'`: Asistente generando o simulando texto / mecanografía.
- `'navigating'`: Asistente ejecutando una redirección o navegación de página.
- `'listening'`: Asistente escuchando activamente la entrada de audio / voz.

## Signal Contract (`SignalType`)
### Verbos de entrada (Input Action Verbs):
- `SignalType.DOWNLOAD` = `"assistant.download"`
- `SignalType.PREPARE` = `"assistant.prepare"`
- `SignalType.SPEAK` = `"assistant.speak"`
- `SignalType.THINK` = `"assistant.think"`
- `SignalType.WAIT` = `"assistant.wait"`
- `SignalType.TYPE` = `"assistant.type"`
- `SignalType.NAVIGATE` = `"assistant.navigate"`
- `SignalType.LISTEN` = `"assistant.listen"`

### Salidas de estado y ciclo de vida (Outputs):
- `SignalType.DOWNLOADED` = `"assistant.downloaded"`
- `SignalType.READY` = `"assistant.ready"`
- `SignalType.SPEAKING` = `"assistant.speaking"`
- `SignalType.SPOKEN` = `"assistant.spoken"`
- `SignalType.THINKING` = `"assistant.thinking"`
- `SignalType.THOUGHT` = `"assistant.thought"`
- `SignalType.WAITING` = `"assistant.waiting"`
- `SignalType.TYPING` = `"assistant.typing"`
- `SignalType.TYPED` = `"assistant.typed"`
- `SignalType.NAVIGATING` = `"assistant.navigating"`
- `SignalType.NAVIGATED` = `"assistant.navigated"`
- `SignalType.LISTENING` = `"assistant.listening"`
- `SignalType.LISTENED` = `"assistant.listened"`
- `SignalType.ERROR` = `"assistant.error"`

### Reacciones a eventos externos de LLM:
- `"llm.availability"`: Transiciona a `'ready'` si el modelo está disponible.
- `"llm.progress"`: Transiciona a `'downloaded'` al alcanzar el 100%.
- `"llm.infer"`: Transiciona a `'thinking'` mientras se computa la inferencia.
- `"llm.inferred"`: Transiciona a `'speaking'` (con el texto generado) o a `'waiting'`.
- `"llm.error"`: Registra el error y transiciona a `'waiting'`.

## Disposition Inputs (`inputs`)
| Signal | Handler | DataType | Schema | Description |
| :--- | :--- | :--- | :--- | :--- |
| `SignalType.DOWNLOAD` | `handleDownload` | `DataType.DOWNLOAD_PAYLOAD` | `assistantDownloadPayloadSchema` | Iniciar o marcar la descarga del asistente |
| `SignalType.PREPARE` | `handlePrepare` | `DataType.PREPARE_PAYLOAD` | `assistantPreparePayloadSchema` | Preparar y poner a punto al asistente |
| `SignalType.SPEAK` | `handleSpeak` | `DataType.SPEAK_PAYLOAD` | `assistantSpeakPayloadSchema` | Emitir locución o habla |
| `SignalType.THINK` | `handleThink` | `DataType.THINK_PAYLOAD` | `assistantThinkPayloadSchema` | Procesar o razonar una consulta |
| `SignalType.WAIT` | `handleWait` | `DataType.WAIT_PAYLOAD` | `assistantWaitPayloadSchema` | Poner al asistente en reposo / espera activa |
| `SignalType.TYPE` | `handleType` | `DataType.TYPE_PAYLOAD` | `assistantTypePayloadSchema` | Indicar mecanografía o emisión de texto |
| `SignalType.NAVIGATE` | `handleNavigate` | `DataType.NAVIGATE_PAYLOAD` | `assistantNavigatePayloadSchema` | Ordenar una navegación web |
| `SignalType.LISTEN` | `handleListen` | `DataType.LISTEN_PAYLOAD` | `assistantListenPayloadSchema` | Activar la escucha del asistente |
| `llm.availability` | `handleLlmAvailability` | `DataType.STATUS` | - | Reaccionar a la disponibilidad del LLM |
| `llm.progress` | `handleLlmProgress` | `DataType.STATUS` | - | Reaccionar al progreso de descarga del LLM |
| `llm.infer` | `handleLlmInfer` | `DataType.THINK_PAYLOAD` | - | Reaccionar al inicio de inferencia del LLM |
| `llm.inferred` | `handleLlmInferred` | `DataType.SPEAK_PAYLOAD` | - | Reaccionar a la respuesta inferida del LLM |
| `llm.error` | `handleLlmError` | `DataType.ERROR_RESULT` | - | Reaccionar a un fallo del LLM |

## Disposition Outputs (`outputs`)
| Signal | DataType | Schema | Description |
| :--- | :--- | :--- | :--- |
| `SignalType.DOWNLOADED` | `DataType.DOWNLOADED_RESULT` | `assistantStatusResultSchema` | Notificación de modelo o asistente descargado |
| `SignalType.READY` | `DataType.READY_RESULT` | `assistantStatusResultSchema` | Notificación de asistente listo para interactuar |
| `SignalType.SPEAKING` | `DataType.SPEAKING_RESULT` | `assistantSpeakResultSchema` | Notificación de locución en curso |
| `SignalType.SPOKEN` | `DataType.SPOKEN_RESULT` | `assistantSpeakResultSchema` | Notificación de locución concluida |
| `SignalType.THINKING` | `DataType.THINKING_RESULT` | `assistantThinkResultSchema` | Notificación de pensamiento o inferencia en curso |
| `SignalType.THOUGHT` | `DataType.THOUGHT_RESULT` | `assistantThinkResultSchema` | Notificación de proceso de pensamiento concluido |
| `SignalType.WAITING` | `DataType.WAITING_RESULT` | `assistantStatusResultSchema` | Notificación de asistente en reposo / espera |
| `SignalType.TYPING` | `DataType.TYPING_RESULT` | `assistantTypeResultSchema` | Notificación de mecanografía en curso |
| `SignalType.TYPED` | `DataType.TYPED_RESULT` | `assistantTypeResultSchema` | Notificación de mecanografía concluida |
| `SignalType.NAVIGATING` | `DataType.NAVIGATING_RESULT` | `assistantNavigateResultSchema` | Notificación de navegación en curso |
| `SignalType.NAVIGATED` | `DataType.NAVIGATED_RESULT` | `assistantNavigateResultSchema` | Notificación de navegación concluida |
| `SignalType.LISTENING` | `DataType.LISTENING_RESULT` | `assistantListenResultSchema` | Notificación de asistente escuchando activamente |
| `SignalType.LISTENED` | `DataType.LISTENED_RESULT` | `assistantListenResultSchema` | Notificación de escucha finalizada |
| `SignalType.ERROR` | `DataType.ERROR_RESULT` | `assistantErrorSchema` | Notificación de error |
| `communication.set` | `CommunicationDataType.SET_PAYLOAD` | - | Sincronización de estado en Session Storage |

## Body Schema (`bodySchema`)
- `status`: `'downloaded' | 'ready' | 'speaking' | 'thinking' | 'waiting' | 'typing' | 'navigating' | 'listening'`
- `speechText`: `string`
- `thoughtPrompt`: `string`
- `thoughtResult`: `string`
- `typedText`: `string`
- `navigationUrl`: `string`
- `navigationTarget`: `string`
- `waitReason`: `string`
- `listenLanguage`: `string`
- `listenContinuous`: `boolean`
- `listenedTranscript`: `string`
- `lastError`: `{ operation: string, message: string }`

## Invariants & Causal Reactivity (1 Handler = 1 Pulso)
- Todos los verbos de entrada mutan exclusivamente la disposición vía un ÚNICO `this.updateDisposition({ ... })` sin bifurcaciones condicionales `if/else` múltiples.
- `handleLlmInferred` muta exclusivamente `thoughtResult: payload?.text`. La transición de estado se delega de forma desacoplada a dos decoradores reactivos:
  - `@onDispositionPresent('thoughtResult')`: transiciona a `status: 'speaking'` asignando `speechText`.
  - `@onDispositionAbsent('thoughtResult')`: transiciona a `status: 'waiting'`.
- Decoradores `@onDispositionEqual('status', <state>)` emiten limpiamente la señal de estado correspondiente respetando la invariante 1 Handler = 1 Pulso.
- Decorador `@onDispositionChanged('status')` persiste de inmediato el cambio en Session Storage (`signal::assistant.status`) para sincronización cruzada entre scopes.

