# LLM UCA (`@nhiko/uca-llm`)

- **Kind**: UCA (`Uca<LlmBody>`)
- **ID**: `llm`
- **Package**: `@nhiko/uca-llm`
- **Source Files**: `src/engine/index.mts`, `src/constants.mts`, `src/schema.mts`, `src/types.mts`
- **Scopes**: Engine (`./engine`, `./constants`, `./types`, `./schema`)
- **Catalogs**:
  - `Communication` (`@nhiko/capability-communication/engine`)
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.3`, `@nhiko/capability-communication@^1.0.0`
- **AIM**: Orquestar de forma unificada modelos de lenguaje locales (Prompt API, WASM/WebLLM) y remotos (Gemini, GPT, Claude) con soporte de streaming, tooling desacoplado y mutación atómica

## Catalogs
- `Communication` (`@nhiko/capability-communication/engine`)

## Tipos de LLM Soportados (`LlmProvider` & `LlmDriver`)
- **`LlmProvider` (enum)**:
  - `LlmProvider.LOCAL` (`'local'`)
  - `LlmProvider.REMOTE` (`'remote'`)
- **`LlmDriver` (enum)**:
  - `LlmDriver.PROMPT_API` (`'prompt-api'`): Chrome Built-in AI (Gemini Nano) nativo en navegador, sin descarga de bundle.
  - `LlmDriver.WASM` (`'wasm'`): Modelos open-weights en WebAssembly/WebGPU (WebLLM / Wllama / ONNX) con descarga progresiva.
  - `LlmDriver.GEMINI` (`'gemini'`): Google Gemini API.
  - `LlmDriver.GPT` (`'gpt'`): OpenAI Chat Completions API.
  - `LlmDriver.CLAUDE` (`'claude'`): Anthropic Claude Messages API.

## Políticas de Enrutamiento (`LlmRoutingPolicy` enum)
- `LlmRoutingPolicy.AUTO` (`'auto'`): Selección dinámica equilibrada.
- `LlmRoutingPolicy.LOCAL_ONLY` (`'local-only'`): Forzado 100% on-device (cero fuga de datos a la red; solo Prompt API o WASM).
- `LlmRoutingPolicy.LOCAL_FIRST` (`'local-first'`): Prioridad local, con fallback remoto solo si local es inviable.
- `LlmRoutingPolicy.REMOTE_ONLY` (`'remote-only'`): Exclusivo proveedores remotos en la nube.

## Intenciones Cognitivas (`LlmIntent` enum)
- `LlmIntent.AUTO` (`'auto'`): Deducción contextual automática según la presencia de tools, red o longitud.
- `LlmIntent.FAST` (`'fast'`): Mínima latencia, local-first (Prompt API / Gemini Nano).
- `LlmIntent.CONVERSATIONAL` (`'conversational'`): Locución fluida para diálogo y habla del asistente.
- `LlmIntent.REASONING` (`'reasoning'`): Razonamiento profundo y análisis complejo (Claude 3.5 Sonnet / GPT-4o).
- `LlmIntent.TOOLING` (`'tooling'`): Invocación estructurada de herramientas (Function Calling).
- `LlmIntent.PRIVATE` (`'private'`): Garantía estricta de ejecución on-device para datos confidenciales.

## Idoneidad y Diagnóstico de Hardware (`LlmSuitability`)
- `score`: `'ideal' | 'adequate' | 'insufficient' | 'unsupported'`
- `isLocalFeasible`: `boolean` (indica si la máquina cumple los mínimos para inferencia local)
- `promptApiStatus`: `'readily' | 'after-download' | 'no'` (diagnóstico nativo Chrome Gemini Nano)
- `hasWebGpu`: `boolean` (soporte y adaptador WebGPU activo)
- `ramGb`: `number` (`navigator.deviceMemory`)
- `freeStorageMb`: `number` (espacio libre estimado en `navigator.storage`)
- `recommendation`: `'prompt-api' | 'wasm-compact' | 'remote-fallback'`

## Statuses (`LlmStatus` enum)
- `LlmStatus.NOT_AVAILABLE` (`'not-available'`): El modelo o entorno no está disponible o no cumple los requisitos.
- `LlmStatus.AVAILABLE` (`'available'`): El entorno o driver está disponible para descargar o configurar.
- `LlmStatus.DOWNLOADING` (`'downloading'`): Modelo en proceso de descarga o inicialización de pesos.
- `LlmStatus.READY` (`'ready'`): Modelo inicializado y listo para procesar inferencias o streams.
- `LlmStatus.INFERRING` (`'inferring'`): Inferencia puntual en ejecución.
- `LlmStatus.STREAMING` (`'streaming'`): Inferencia con emisión continua de tokens/chunks en tiempo real.
- `LlmStatus.ERROR` (`'error'`): Fallo en la operación reportado en `lastError`.

## Signal Contract (`SignalType`)
### Verbos de entrada (Inputs):
- `SignalType.CONFIGURE` = `"llm.configure"`: Configuración dinámica de proveedor, driver, modelo, credenciales y persona.
- `SignalType.AVAILABLE` = `"llm.available"`: Consulta de disponibilidad del driver/entorno.
- `SignalType.DOWNLOAD` = `"llm.download"`: Descarga o calentamiento del modelo (local = progresivo; remoto = 100% inmediato).
- `SignalType.INFER` = `"llm.infer"`: Inferencia puntual con respuesta única o tool call.
- `SignalType.STREAM` = `"llm.stream"`: Inferencia en streaming con emisión continua de deltas.
- `SignalType.APPEND` = `"llm.append"`: Inyección de contexto/mensajes a la sesión sin esperar respuesta inmediata.
- `SignalType.TOOL_RESULT` = `"llm.tool-result"`: Retorno de la ejecución de una herramienta para continuar el ciclo open-loop.
- `SignalType.CANCEL` = `"llm.cancel"`: Cancelación inmediata de la inferencia o stream en curso.
- `SignalType.CLEAR` = `"llm.clear"`: Limpieza del historial de conversación sin destruir la sesión.
- `SignalType.DESTROY` = `"llm.destroy"`: Destrucción de la sesión y liberación de recursos en memoria/GPU.

### Salidas separadas por naturaleza semántica (Outputs):
- `SignalType.STATUS` = `"llm.status"`: Notificación del estado actual de la máquina FSM.
- `SignalType.PROGRESS` = `"llm.progress"`: Progreso porcentual y bytes de descarga.
- `SignalType.RESPONSE` = `"llm.response"`: Texto completo de la respuesta de texto final (inferencia o fin de stream).
- `SignalType.STREAM_CHUNK` = `"llm.stream"`: Deltas/chunks incrementales emitidos en tiempo real.
- `SignalType.CALL` = `"llm.call"`: Solicitud estructurada de invocación de herramienta para dispatching con decoradores.
- `SignalType.TOKENS` = `"llm.tokens"`: Reporte de uso de tokens y límite de contexto.
- `SignalType.ERROR` = `"llm.error"`: Notificación estructurada de error en alguna operación.
- `communication.set`: Sincronización en Session Storage (`signal::llm.status`).

## Disposition Inputs (`inputs`)
| Signal | Handler | DataType | Schema | Description |
| :--- | :--- | :--- | :--- | :--- |
| `SignalType.CONFIGURE` | `handleConfigure` | `DataType.CONFIGURE_PAYLOAD` | `llmConfigurePayloadSchema` | Configurar proveedor, driver, modelo y credenciales |
| `SignalType.AVAILABLE` | `handleAvailable` | `DataType.AVAILABLE_PAYLOAD` | `llmAvailablePayloadSchema` | Consultar disponibilidad del modelo o backend |
| `SignalType.DOWNLOAD` | `handleDownload` | `DataType.DOWNLOAD_PAYLOAD` | `llmDownloadPayloadSchema` | Iniciar descarga o warmup del modelo |
| `SignalType.INFER` | `handleInfer` | `DataType.INFER_PAYLOAD` | `llmInferPayloadSchema` | Inferencia puntual de texto o tools |
| `SignalType.STREAM` | `handleStream` | `DataType.STREAM_PAYLOAD` | `llmStreamPayloadSchema` | Inferencia reactiva con emisión de stream |
| `SignalType.APPEND` | `handleAppend` | `DataType.APPEND_PAYLOAD` | `llmAppendPayloadSchema` | Añadir contexto a la conversación sin inferir |
| `SignalType.TOOL_RESULT` | `handleToolResult` | `DataType.TOOL_RESULT_PAYLOAD` | `llmToolResultPayloadSchema` | Devolver resultado de tool ejecutada |
| `SignalType.CANCEL` | `handleCancel` | `DataType.CANCEL_PAYLOAD` | `llmCancelPayloadSchema` | Cancelar inferencia o stream en curso |
| `SignalType.CLEAR` | `handleClear` | `DataType.CLEAR_PAYLOAD` | `llmClearPayloadSchema` | Limpiar historial conversacional |
| `SignalType.DESTROY` | `handleDestroy` | `DataType.DESTROY_PAYLOAD` | `llmDestroyPayloadSchema` | Destruir sesión y liberar recursos |

## Disposition Outputs (`outputs`)
| Signal | DataType | Schema | Description |
| :--- | :--- | :--- | :--- |
| `SignalType.STATUS` | `DataType.STATUS_RESULT` | `llmStatusResultSchema` | Estado actual de disponibilidad o ciclo de vida |
| `SignalType.PROGRESS` | `DataType.PROGRESS_RESULT` | `llmProgressResultSchema` | Progreso de descarga del modelo (0% - 100%) |
| `SignalType.RESPONSE` | `DataType.RESPONSE_RESULT` | `llmResponseResultSchema` | Texto de respuesta completada |
| `SignalType.STREAM_CHUNK` | `DataType.STREAM_RESULT` | `llmStreamResultSchema` | Chunk incremental de texto en stream |
| `SignalType.CALL` | `DataType.CALL_RESULT` | `llmToolCallResultSchema` | Solicitud de invocación de herramienta estructurada |
| `SignalType.TOKENS` | `DataType.TOKENS_RESULT` | `llmTokensResultSchema` | Uso de tokens y contexto disponible |
| `SignalType.ERROR` | `DataType.ERROR_RESULT` | `llmErrorResultSchema` | Notificación de error |
| `communication.set` | `CommunicationDataType.SET_PAYLOAD` | - | Sincronización en Session Storage |

## Body Schema (`bodySchema`)
- `status`: `'not-available' | 'available' | 'downloading' | 'ready' | 'inferring' | 'streaming' | 'error'`
- `provider`: `'local' | 'remote'`
- `driver`: `'prompt-api' | 'wasm' | 'gemini' | 'gpt' | 'claude'`
- `policy`: `'auto' | 'local-only' | 'local-first' | 'remote-only'`
- `suitability`: `{ score, isLocalFeasible, promptApiStatus, hasWebGpu, ramGb, freeStorageMb, recommendation }`
- `resolvedDriver`: `'prompt-api' | 'wasm' | 'gemini' | 'gpt' | 'claude'`
- `resolvedProvider`: `'local' | 'remote'`
- `model`: `string`
- `apiKey`: `string`
- `endpoint`: `string`
- `systemInstruction`: `string`
- `downloadProgress`: `number`
- `lastPrompt`: `string`
- `lastResponse`: `string`
- `activeStreamAccumulated`: `string`
- `activeToolCall`: `{ callId: string, tool: string, arguments: Record<string, unknown> }`
- `tokenUsage`: `{ promptTokens?: number, completionTokens?: number, totalTokens?: number, tokensLeft?: number }`
- `lastError`: `{ operation: string, message: string, code?: string }`

## Invariants & Causal Reactivity (1 Handler = 1 Pulso)
- Todos los handlers de entrada ejecutan un ÚNICO `this.updateDisposition({ ... })` sin ramificaciones condicionales `if/else`.
- Decoradores reactivos (`@onDispositionEqual`, `@onDispositionPresent`, `@onDispositionChanged`) gobiernan las salidas desacopladas (`llm.response`, `llm.stream`, `llm.call`, `llm.progress`, `llm.tokens`).
- Salidas semánticamente aisladas: el texto final va a `llm.response`, los deltas parciales a `llm.stream`, y las invocaciones de función a `llm.call`, permitiendo al consumidor enlazar herramientas directamente mediante decoradores.

