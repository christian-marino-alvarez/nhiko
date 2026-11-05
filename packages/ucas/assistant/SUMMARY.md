# AssistantUca (`@nhiko/uca-assistant`)

- **Kind**: UCA (`Uca<Body>`)
- **ID**: `assistant`
- **Source Files**: `src/constants.mts`, `src/index.mts`, `src/schema.mts`, `src/types.mts`
- **Purpose**: Actuar como Nhiko, un asesor inmobiliario personal sereno, cauto, minucioso y profundamente empático integrado localmente en el navegador del usuario para acompañarle en la búsqueda, análisis, comparación y elección de su próximo piso.
- **AIM**: Generar la respuesta hablada (speakText para speechSynth y Picture-in-Picture) y las acciones estructuradas (actions) de Nhiko ante el usuario, comenzando por presentarse con serenidad, cercanía, rigor inmobiliario y privacidad total en su propio idioma.
- **Cataloged Children (`catalog()`)**: Prompt (`@nhiko/capability-prompt`), SpeechRecognition (`@nhiko/capability-speech-recognition`), SpeechSynthesis (`@nhiko/capability-speech-synthesis`), Telemetry (`@nhiko/capability-telemetry`)

## Signal Contract (`SignalType`)
- `SignalType.PREPARE` = `"assistant.prepare"`
- `SignalType.READY` = `"assistant.ready"`
- `SignalType.INTRODUCE` = `"assistant.introduce"`
- `SignalType.INTERACT` = `"assistant.interact"`
- `SignalType.LISTEN` = `"assistant.listen"`
- `SignalType.STOP_LISTENING` = `"assistant.stop-listening"`
- `SignalType.LISTENING` = `"assistant.listening"`
- `SignalType.PRESENTED` = `"assistant.presented"`
- `SignalType.RESPONDED` = `"assistant.responded"`
- `SignalType.ERROR` = `"assistant.error"`

## Disposition Inputs (`inputs`)
| Signal | Handler | DataType | Schema | Description |
| :--- | :--- | :--- | :--- | :--- |
| `DispositionSignal.INNERVATED` | `handleInnervated` | `DataType.BODY` | `bodySchema` | Iniciar el precalentamiento de la sesión de LanguageModel en segundo plano al activarse AssistantUca en el ámbito Offscreen |
| `DispositionSignal.UPDATED` | `handleUpdated` | `DataType.BODY` | `bodySchema` | Despachar la señal de salida correspondiente (assistant.ready, assistant.presented o assistant.responded) una vez sincronizada la disposición |
| `SignalType.PREPARE` | `handlePrepare` | `DataType.PREPARE_PAYLOAD` | `preparePayloadSchema` | Precalentar la sesión de LanguageModel y pre-generar en segundo plano la presentación inicial de Nhiko para que esté lista instantáneamente al pulsar Start |
| `SignalType.INTRODUCE` | `handleIntroduce` | `DataType.INTRODUCE_PAYLOAD` | `introducePayloadSchema` | Solicitar a la capacidad Prompt la inferencia inicial para que el asistente se presente como Nhiko devolviendo { speakText, actions } |
| `SignalType.INTERACT` | `handleInteract` | `DataType.INTERACT_PAYLOAD` | `interactPayloadSchema` | Procesar el texto del usuario y generar la respuesta de Nhiko con { speakText, actions } |
| `SignalType.LISTEN` | `handleListen` | `DataType.LISTEN_PAYLOAD` | `listenPayloadSchema` | Iniciar la escucha de la voz del participante mediante SpeechRecognition y conectar su ReadableStream de deltas con Prompt |
| `SignalType.STOP_LISTENING` | `handleStopListening` | `DataType.STOP_LISTENING_PAYLOAD` | `stopListeningPayloadSchema` | Detener la escucha de la voz del participante en SpeechRecognition y cancelar la síntesis de voz activa |
| `SpeechRecognitionSignalType.STARTED` | `handleSpeechRecognitionStarted` | `SpeechRecognitionDataType.STATUS_PAYLOAD` | `speechRecognitionStatusPayloadSchema` | Confirmar que SpeechRecognition está escuchando y conectar su ReadableStream<TranscriptDelta> al WritableStream hacia Prompt |
| `SpeechRecognitionSignalType.TRANSCRIPT` | `handleSpeechRecognitionTranscript` | `SpeechRecognitionDataType.TRANSCRIPT_PAYLOAD` | `speechRecognitionTranscriptPayloadSchema` | Registrar el texto acumulado del participante y pausar el micrófono al cerrarse el turno (`isLast: true`) o despachar a Prompt si no hay stream directo |
| `SpeechRecognitionSignalType.STOPPED` | `handleSpeechRecognitionStopped` | `SpeechRecognitionDataType.STATUS_PAYLOAD` | `speechRecognitionStatusPayloadSchema` | Confirmar que SpeechRecognition ha detenido la escucha y notificar `assistant.listening` (con `userText` si pasa a pensar) |
| `SpeechRecognitionSignalType.ERROR` | `handleSpeechRecognitionError` | `SpeechRecognitionDataType.ERROR_PAYLOAD` | `speechRecognitionErrorPayloadSchema` | Gestionar errores emitidos por SpeechRecognition durante la escucha del participante |
| `SpeechSynthesisSignalType.STARTED` | `handleSpeechSynthesisStarted` | `SpeechSynthesisDataType.STATUS_PAYLOAD` | `speechSynthesisStatusPayloadSchema` | Confirmar que SpeechSynthesis ha iniciado la locución en streaming de speakText y pausar SpeechRecognition (anti-eco) |
| `SpeechSynthesisSignalType.SPOKEN` | `handleSpeechSynthesisSpoken` | `SpeechSynthesisDataType.STATUS_PAYLOAD` | `speechSynthesisStatusPayloadSchema` | Confirmar que SpeechSynthesis ha completado la locución de speakText y reanudar la escucha si procede |
| `SpeechSynthesisSignalType.STOPPED` | `handleSpeechSynthesisStopped` | `SpeechSynthesisDataType.STATUS_PAYLOAD` | `speechSynthesisStatusPayloadSchema` | Confirmar que SpeechSynthesis ha detenido la locución activa |
| `SpeechSynthesisSignalType.ERROR` | `handleSpeechSynthesisError` | `SpeechSynthesisDataType.ERROR_PAYLOAD` | `speechSynthesisErrorPayloadSchema` | Gestionar errores emitidos por SpeechSynthesis durante la locución |
| `PromptSignalType.AVAILABILITY` | `handlePromptAvailability` | `PromptDataType.AVAILABILITY_RESULT` | `promptAvailabilityResultSchema` | Confirmar la disponibilidad y precalentamiento de la sesión de LanguageModel durante assistant.prepare, hidratar la presentación localizada y despachar assistant.ready instantáneamente |
| `PromptSignalType.STREAMED` | `handlePromptStreamed` | `PromptDataType.STREAM_RESULT` | `promptStreamResultSchema` | Consumir en streaming el ReadableStream<string> de la capacidad Prompt transformando speakText en un ReadableStream de deltas hacia SpeechSynthesis |
| `PromptSignalType.INFERRED` | `handlePromptInferred` | `PromptDataType.INFER_RESULT` | `promptInferResultSchema` | Recibir la respuesta estructurada { speakText, actions } generada por el modelo local desde la capacidad Prompt y actualizar la disposición |
| `PromptSignalType.ERROR` | `handlePromptError` | `PromptDataType.ERROR` | `promptErrorPayloadSchema` | Aplicar la presentación de respaldo de Nhiko con { speakText, actions } si la capacidad Prompt falla o no está disponible |

## Disposition Outputs (`outputs`)
| Signal | DataType | Schema | Description |
| :--- | :--- | :--- | :--- |
| `PromptSignalType.PREPARE` | `PromptDataType.PREPARE_PAYLOAD` | `promptPreparePayloadSchema` | Solicitar a la capacidad Prompt la creación y precalentamiento de la sesión de LanguageModel |
| `PromptSignalType.STREAM` | `PromptDataType.INFER_PAYLOAD` | `promptInferPayloadSchema` | Enviar deltas de voz (`isLast: false`) o solicitar la generación en streaming de la respuesta de Nhiko (`isLast: true`) con el esquema { speakText, actions } |
| `PromptSignalType.INFER` | `PromptDataType.INFER_PAYLOAD` | `promptInferPayloadSchema` | Enviar la configuración ontológica de Nhiko y el esquema { speakText, actions } a la capacidad Prompt |
| `SpeechRecognitionSignalType.START` | `SpeechRecognitionDataType.START_PAYLOAD` | `speechRecognitionStartPayloadSchema` | Solicitar a SpeechRecognition iniciar la escucha y el ReadableStream de transcripciones |
| `SpeechRecognitionSignalType.STOP` | `SpeechRecognitionDataType.STOP_PAYLOAD` | `speechRecognitionStopPayloadSchema` | Solicitar a SpeechRecognition detener la escucha de la voz del participante |
| `SpeechSynthesisSignalType.SPEAK` | `SpeechSynthesisDataType.SPEAK_PAYLOAD` | `speechSynthesisSpeakPayloadSchema` | Solicitar a SpeechSynthesis pronunciar un texto completo de Nhiko |
| `SpeechSynthesisSignalType.STREAM` | `SpeechSynthesisDataType.STREAM_PAYLOAD` | `speechSynthesisStreamPayloadSchema` | Entregar a SpeechSynthesis un ReadableStream<string> con los deltas de speakText extraídos en vivo desde Prompt |
| `SpeechSynthesisSignalType.STOP` | `SpeechSynthesisDataType.STOP_PAYLOAD` | `speechSynthesisStopPayloadSchema` | Solicitar a SpeechSynthesis detener inmediatamente cualquier locución activa |
| `SignalType.LISTENING` | `DataType.LISTENING_PAYLOAD` | `listeningPayloadSchema` | Notificar el estado activo de escucha de voz del participante |
| `SignalType.READY` | `DataType.READY_PAYLOAD` | `readyPayloadSchema` | Confirmar que el precalentamiento de la sesión y la presentación inicial de Nhiko (`speakText`, `presentation`, `heading`, `actions`) están listos para habilitar el botón Start en OnboardingUca y abrir Document PiP directamente sin estado de preparación |
| `SignalType.PRESENTED` | `DataType.PRESENTED_PAYLOAD` | `presentedPayloadSchema` | Emitir la presentación inicial de Nhiko con speakText (para speechSynth y PiP) y el array actions |
| `SignalType.RESPONDED` | `DataType.RESPONDED_PAYLOAD` | `respondedPayloadSchema` | Emitir la respuesta de Nhiko ante una consulta del usuario con speakText y actions |
| `SignalType.ERROR` | `DataType.ERROR_PAYLOAD` | `errorPayloadSchema` | Notificar un error ocurrido en AssistantUca |

## Body Schema (`bodySchema`) & Payload Schemas
- `id`: `z.string().optional()`
- `source`: `z.string().optional()`
- `status`: `z.string().optional()`
- `context`: `z.string().optional()`
- `language`: `z.string().optional()`
- `imagination`: `z.number().optional()`
- `userText`: `z.string().optional()`
- `speakText`: `z.string().optional()`
- `actions`: `z.array(assistantActionSchema).optional()`
- `heading`: `z.string().optional()`
- `presentation`: `z.string().optional()`
- **Additional Schemas**: `assistantActionTypeSchema`, `assistantActionSchema`, `assistantResponseSchema`, `preparePayloadSchema`, `readyPayloadSchema`, `introducePayloadSchema`, `interactPayloadSchema`, `listenPayloadSchema`, `stopListeningPayloadSchema`, `listeningPayloadSchema`, `presentedPayloadSchema`, `respondedPayloadSchema`, `errorPayloadSchema`

## Mandatory Invariants
- **1 Handler = 1 Pulse**: Every `handle*` method must emit at most one `this.pulse(...)` (or `this.updateDispositionBody(...)`, chaining the next pulse in `handleUpdated`).
- **Single Return**: Every method/function must have at most one `return` statement at the end.
