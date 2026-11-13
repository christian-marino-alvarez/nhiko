# Reflex UCA (`@nhiko/uca-reflex`)

- **Kind**: UCA (`Uca<ReflexBody>`)
- **ID**: `reflex`
- **Package**: `@nhiko/uca-reflex`
- **Source Files**: `src/engine/offscreen.mts`, `src/constants.mts`, `src/schema.mts`, `src/types.mts`
- **Scopes**: Offscreen (`./engine/offscreen`, `./constants`, `./types`, `./schema`)
- **Catalogs**:
  - `OffscreenLlmUca` (`@nhiko/uca-llm/engine/offscreen`)
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.3`, `@nhiko/uca-llm@*`, `zod@*`
- **AIM**: Orquestar respuestas inmediatas reactivas (Sistema 1 de Kahneman), produciendo una frase rítmica (de 8 a 12 palabras) en primera persona terminada en pausa para ser hablada inmediatamente mientras Brain razona en profundidad.

## Statuses
- `'idle'`: Sesión en reposo.
- `'preparing'`: Creación y precalentamiento JIT de la sesión reflexiva ultra-rápida.
- `'ready'`: Sesión reflexiva preparada y lista para inferir.
- `'reacting'`: Generación reactiva de latencia mínima en curso.

## Signal Contract (`SignalType`)
### Verbos de entrada (Inputs):
- `SignalType.PREPARE` = `"reflex.prepare"` (`handlePrepare`): Prepara la sesión reflexiva con directiva de reactividad inmediata y baja temperatura.
- `SignalType.REQUEST` = `"reflex.request"` (`handleRequest`): Solicita un acuse conversacional inmediato sin streaming (Sistema 1), mutando a `status: 'reacting'` para que el decorador causal `@onDispositionEqual('status', 'reacting')` despache `llm.infer` de latencia mínima (1 Handler = 1 Pulso).
- `SignalType.STREAM` = `"reflex.stream"` (`handleStream`): Infiere la respuesta reactiva inmediata (delega internamente en `handleRequest`).
- `SignalType.DOWNLOAD` = `"reflex.download"` (`handleDownload`): Inicia la descarga del modelo en LLM si es necesario.
- `LlmSignalType.SESSION_CREATED` = `"llm.session-created"` (`handleLlmSessionCreated`): Confirmación de sesión lista.
- `LlmSignalType.RESPONSE` = `"llm.response"` (`handleLlmResponse`): Recibe la respuesta puntual (no-stream) de LLM, la sanitiza en primera persona y notifica `reflex.completed`.
- `LlmSignalType.PROGRESS` = `"llm.progress"` (`handleLlmProgress`): Progreso de descarga.
- `LlmSignalType.STATUS` = `"llm.status"` (`handleLlmStatus`): Estado de disponibilidad.
- `LlmSignalType.STREAMED` = `"llm.streamed"` (`handleLlmStreamed`): Stream de tokens reactivos.
- `LlmSignalType.ERROR` = `"llm.error"` (`handleLlmError`): Fallo en inferencia.

### Salidas de estado y ciclo de vida (Outputs):
- `SignalType.READY` = `"reflex.ready"`: Notifica que Reflex está listo.
- `SignalType.PROGRESS` = `"reflex.progress"`: Progreso de descarga.
- `SignalType.DOWNLOADED` = `"reflex.downloaded"`: Descarga completada.
- `SignalType.COMPLETED` = `"reflex.completed"`: Notifica que la coletilla ha finalizado, suministrando el texto completo para continuidad en Brain.
- `SignalType.STREAMED` = `"reflex.streamed"`: Emite el stream de tokens reactivos limpios y listos para TTS.
- `SignalType.ERROR` = `"reflex.error"`: Notifica fallo.
- `LlmSignalType.DOWNLOAD` = `"llm.download"`: Despacha descarga a LLM.
- `LlmSignalType.CREATE_SESSION` = `"llm.create-session"`: Despacha creación de sesión rápida a LLM.
- `LlmSignalType.INFER` = `"llm.infer"`: Despacha inferencia puntual no-stream a LLM.
- `LlmSignalType.STREAM` = `"llm.stream"`: Despacha stream de prompt a LLM.

## Invariantes y Reglas Conversacionales
- **Identidad Ontológica Masculina y Lead-In de Apertura Continua**: Siempre en 1ª persona como la primera cláusula de apertura del modelo único Nhiko, generada dinámicamente según la semántica pura del contexto recibido (sin determinismos ni listas fijas), con identidad ontológica masculina explícita ("un compañero", "listo", "preparado", prohibiendo estrictamente concordancias femeninas "lista", "preparada") inyectada en `DEFAULT_REFLEX_SYSTEM_INSTRUCTION` y `buildReflexLeadInPrompt`, despojada de clichés corporativos de soporte ("estoy aquí para ayudarte", "conversar amablemente") y de muletillas de chatbot ("¡Perfecto!", "¡Entendido!"). Es un acuse de recibo puro, nunca una instrucción de botones o interfaz (función exclusiva de Brain) ni un cierre: **terminantemente prohibido formular preguntas** (como "¿qué cuentas?", "¿en qué te ayudo?"), debiendo concluir con signo de puntuación punto o coma continuativa (prohibiendo escribir las palabras 'punto' o 'coma') para empalmar de inmediato con la locución deliberativa de Brain.
- **Límite de Longitud y Extracción Agnóstica de Intención**: Cláusula de 6 a 10 palabras rítmicas para puenteo acústico suficiente sin baches de silencio. Extracción agnóstica de intención semántica (`extractSemanticIntent`) que traduce estados y acciones a situación actual sin inyectar órdenes de botones a Reflex, garantizando veracidad fáctica para cualquier iteración.
- **Invariante 1 Handler = 1 Pulso**: Cumplimiento estricto en todas las reacciones.
- **Constantes Estáticas de Prompt y Blindaje de Directivas**: Plantilla y generador `buildReflexLeadInPrompt` centralizados en `constants.mts`, desacoplados de la lógica de los handlers. Inyección garantizada de `systemInstruction: DEFAULT_REFLEX_SYSTEM_INSTRUCTION` (reforzada con identidad masculina) y `sessionId: 'reflex'` en `LlmSignalType.INFER` para blindar la coherencia conversacional incluso ante re-creaciones de sesión.

