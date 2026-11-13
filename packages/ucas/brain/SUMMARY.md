# Brain UCA (`@nhiko/uca-brain`)

- **Kind**: UCA (`Uca<BrainBody>`)
- **ID**: `brain`
- **Package**: `@nhiko/uca-brain`
- **Source Files**: `src/engine/offscreen.mts`, `src/constants.mts`, `src/schema.mts`, `src/types.mts`
- **Scopes**: Offscreen (`./engine/offscreen`, `./constants`, `./types`, `./schema`)
- **Catalogs**:
  - `OffscreenLlmUca` (`@nhiko/uca-llm/engine/offscreen`)
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.3`, `@nhiko/uca-llm@*`, `zod@*`
- **AIM**: Orquestar el razonamiento profundo, comprensión semántica, herramientas WebMCP, estado de navegación y JSON Schema estructurado (Sistema 2 deliberativo de Kahneman)

## Statuses
- `'idle'`: Sesión en reposo.
- `'preparing'`: Creación y precalentamiento JIT de la sesión deliberativa profunda con directivas y esquemas.
- `'ready'`: Sesión deliberativa preparada y lista para inferir.
- `'thinking'`: Inferencia conversacional profunda en curso.
- `'streaming'`: Streaming de tokens activos demultiplexando texto y llamadas a herramientas.

## Signal Contract (`SignalType`)
### Verbos de entrada (Inputs):
- `SignalType.PREPARE` = `"brain.prepare"` (`handlePrepare`): Muta la disposición a `status: 'preparing'` (soportando `force?: boolean` para reinicialización profunda y purga de KV cache) y delega reactivamente en `@onDispositionEqual('status', 'preparing')` el despacho de `llm.create-session` con `force`.
- `SignalType.DOWNLOAD` = `"brain.download"` (`handleDownload`): Despacha la descarga del modelo en LLM (1 Handler = 1 Pulso).
- `SignalType.INFER` = `"brain.infer"` (`handleInfer`): Valida el prompt, emite estrictamente 1 pulso hacia `LlmSignalType.STREAM` (`llm.stream`) utilizando `createSingleChunkStream` y `adaptPromptForContinuity(prompt, leadIn)` (o emite `brain.error` si el prompt es inválido). Al ser un handler directo (1 Handler = 1 Pulso sin mutación concurrente de disposition), erradica bloqueos o congelamientos reactivos en llamadas sucesivas.
- `SignalType.STREAM` = `"brain.stream"` (`handleStream`): Consume un `ReadableStream` de entrada (p. ej. audio/transcripción de Hearing UCA) y lo canaliza directamente a LLM con contrapresión nativa y guardas positivas.
- `SignalType.APPEND` = `"brain.append"` (`handleAppend`): Inyecta notas contextuales dinámicas al stream activo usando `createSingleChunkStream` sin subprocesos inline.
- `LlmSignalType.SESSION_CREATED` = `"llm.session-created"` (`handleLlmSessionCreated`): Confirmación de sesión lista.
- `LlmSignalType.PROGRESS` = `"llm.progress"` (`handleLlmProgress`): Progreso de descarga.
- `LlmSignalType.STATUS` = `"llm.status"` (`handleLlmStatus`): Estado de disponibilidad.
- `LlmSignalType.RESPONSE` = `"llm.response"` (`handleLlmResponse`): Recibe respuesta completa no-stream desde LLM.
- `LlmSignalType.STREAMED` = `"llm.streamed"` (`handleLlmStreamed`): Stream de respuesta estructurada.
- `LlmSignalType.CALL` = `"llm.call"` (`handleLlmCall`): Llamada a herramienta WebMCP.
- `LlmSignalType.ERROR` = `"llm.error"` (`handleLlmError`): Fallo en inferencia.

### Salidas de estado y ciclo de vida (Outputs):
- `SignalType.READY` = `"brain.ready"`: Notifica que Brain está listo.
- `SignalType.PROGRESS` = `"brain.progress"`: Progreso de descarga.
- `SignalType.DOWNLOADED` = `"brain.downloaded"`: Descarga completada.
- `SignalType.STREAMED` = `"brain.streamed"`: Emite streams demultiplexados de voz y chat estructurado.
- `SignalType.RESPONSE` = `"brain.response"`: Emite respuesta puntual completa de Brain UCA.
- `SignalType.CALL` = `"brain.call"`: Emite llamada a herramienta WebMCP.
- `SignalType.ERROR` = `"brain.error"`: Notifica fallo.
- `LlmSignalType.DOWNLOAD` = `"llm.download"`: Despacha descarga a LLM.
- `LlmSignalType.CREATE_SESSION` = `"llm.create-session"`: Despacha creación de sesión a LLM.
- `LlmSignalType.STREAM` = `"llm.stream"`: Despacha stream de prompt a LLM.

## Invariantes y Continuidad Conversacional
- **Regla de Modelo Único y Continuidad Oral (`adaptPromptForContinuity`)**: Recibe el `leadIn` emitido por Reflex y formatea la instrucción como un ÚNICO modelo cognitivo donde Brain es la continuación gramatical y semántica directa de la primera cláusula ya pronunciada por Reflex en voz alta. Neutraliza directivas redundantes de saludo o confirmación ya cubiertas por Reflex y exige resolver el input completando la respuesta o describiendo la acción en un mensaje fluido de MÁXIMO 8 A 12 PALABRAS cerrado obligatoriamente con el signo ortográfico punto (.) —prohibiendo explícitamente redactar la palabra 'punto'— para un corte prosódico descendente en Piper, enlazando fluidamente sin saludos, sin preguntas abiertas y sin muletillas afirmativas de inicio ("Excelente", "Genial", "Perfecto", "Por supuesto").
- **Invariante 1 Handler = 1 Pulso**: Cumplimiento estricto en todas las reacciones.
- **Cero Subprocesos en Métodos**: Factoría pura `createSingleChunkStream` desacoplada fuera de la clase; métodos atómicos sin closures anidadas de stream.

