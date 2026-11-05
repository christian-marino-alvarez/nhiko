# AssistantUca (`@nhiko/uca-assistant`)

- **Kind**: UCA (`Uca<Body>`)
- **ID**: `assistant`
- **Source Files**: `src/constants.mts`, `src/index.mts`, `src/schema.mts`, `src/types.mts`
- **Purpose**: Actuar como Nhiko, un asesor inmobiliario personal sereno, directo, analítico y honesto que acompaña al participante de tú a tú en el navegador para buscar, comparar y elegir vivienda.
- **AIM**: Dialogar con el participante de forma breve, serena y coherente en primera persona (`speakText` para síntesis de voz y Picture-in-Picture) y mantener actualizado el estado de la sesión conversacional mediante deltas en `snapshotUpdated` sincronizados reactivamente con la capacidad `Session` (`@nhiko/capability-session`).
- **Cataloged Children (`catalog()`)**: Telemetry (`@nhiko/capability-telemetry`), Session (`@nhiko/capability-session`), Prompt (`@nhiko/capability-prompt`), SpeechRecognition (`@nhiko/capability-speech-recognition`), SpeechSynthesis (`@nhiko/capability-speech-synthesis`, Piper VITS WASM)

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
| `DispositionSignal.UPDATED` | `handleUpdated` | `DataType.BODY` | `bodySchema` | Despachar la señal de salida correspondiente (`assistant.ready`, `assistant.presented` o `assistant.responded`) una vez sincronizada la disposición |
| `SignalType.PREPARE` | `handlePrepare` | `DataType.PREPARE_PAYLOAD` | `preparePayloadSchema` | Precalentar la sesión de LanguageModel y preparar la presentación contextualizada de Nhiko según el `SessionSnapshot` activo |
| `SignalType.INTRODUCE` | `handleIntroduce` | `DataType.INTRODUCE_PAYLOAD` | `introducePayloadSchema` | Solicitar a la capacidad Prompt la inferencia inicial para que el asistente se presente como Nhiko devolviendo `{ speakText, snapshotUpdated }` |
| `SignalType.INTERACT` | `handleInteract` | `DataType.INTERACT_PAYLOAD` | `interactPayloadSchema` | Procesar el texto del usuario apoyándose en el `SessionSnapshot` activo y generar la respuesta de Nhiko con `{ speakText, snapshotUpdated }` |
| `SignalType.LISTEN` | `handleListen` | `DataType.LISTEN_PAYLOAD` | `listenPayloadSchema` | Iniciar la escucha de la voz del participante mediante SpeechRecognition o pronunciar la apertura de la sesión PiP (`!hasSpokenOpeningInPipSession`) o saludo cuando `!presentacion || !saludo.value` |
| `SignalType.STOP_LISTENING` | `handleStopListening` | `DataType.STOP_LISTENING_PAYLOAD` | `stopListeningPayloadSchema` | Detener la escucha de la voz del participante en SpeechRecognition y cancelar la síntesis de voz activa |
| `SessionSignalType.STATE` | `handleSessionState` | `SessionDataType.STATE_PAYLOAD` | `sessionStatePayloadSchema` | Hidratar el `SessionSnapshot` en AssistantUca cuando la capacidad `Session` carga el estado desde `localStorage` |
| `SessionSignalType.UPDATED` | `handleSessionUpdated` | `SessionDataType.STATE_PAYLOAD` | `sessionStatePayloadSchema` | Recibir el `SessionSnapshot` persistido por la capacidad `Session` tras aplicar `snapshotUpdated` o generar el resumen y actualizar la disposición |
| `SessionSignalType.EXPIRED` | `handleSessionExpired` | `SessionDataType.STATE_PAYLOAD` | `sessionStatePayloadSchema` | Actualizar el `SessionSnapshot` cuando vence el timer de 15 minutos de inactividad y `saludo.value` pasa a `false` |
| `SessionSignalType.ERROR` | `handleSessionError` | `SessionDataType.ERROR_PAYLOAD` | `sessionErrorPayloadSchema` | Gestionar errores reportados por la capacidad `Session` |
| `SpeechRecognitionSignalType.STARTED` | `handleSpeechRecognitionStarted` | `SpeechRecognitionDataType.STATUS_PAYLOAD` | `speechRecognitionStatusPayloadSchema` | Confirmar que SpeechRecognition está escuchando y conectar su `ReadableStream<TranscriptDelta>` al `WritableStream` hacia Prompt |
| `SpeechRecognitionSignalType.TRANSCRIPT` | `handleSpeechRecognitionTranscript` | `SpeechRecognitionDataType.TRANSCRIPT_PAYLOAD` | `speechRecognitionTranscriptPayloadSchema` | Registrar el texto acumulado del participante y pausar el micrófono al cerrarse el turno (`isLast: true`) o despachar a Prompt si no hay stream directo |
| `SpeechRecognitionSignalType.STOPPED` | `handleSpeechRecognitionStopped` | `SpeechRecognitionDataType.STATUS_PAYLOAD` | `speechRecognitionStatusPayloadSchema` | Confirmar que SpeechRecognition ha detenido la escucha y notificar `assistant.listening` |
| `SpeechRecognitionSignalType.ERROR` | `handleSpeechRecognitionError` | `SpeechRecognitionDataType.ERROR_PAYLOAD` | `speechRecognitionErrorPayloadSchema` | Gestionar errores emitidos por SpeechRecognition durante la escucha del participante |
| `SpeechSynthesisSignalType.READY` | `handleSpeechSynthesisReady` | `SpeechSynthesisDataType.READY_PAYLOAD` | `speechSynthesisReadyPayloadSchema` | Confirmar que el motor de síntesis de voz (Piper VITS ONNX o fallback avanzado de Google Chrome) está cargado y listo antes de despachar `assistant.ready` |
| `SpeechSynthesisSignalType.STARTED` | `handleSpeechSynthesisStarted` | `SpeechSynthesisDataType.STATUS_PAYLOAD` | `speechSynthesisStatusPayloadSchema` | Confirmar que SpeechSynthesis ha iniciado la locución de `speakText`, pausar SpeechRecognition o registrar el saludo en `Session` |
| `SpeechSynthesisSignalType.SPOKEN` | `handleSpeechSynthesisSpoken` | `SpeechSynthesisDataType.STATUS_PAYLOAD` | `speechSynthesisStatusPayloadSchema` | Confirmar que SpeechSynthesis ha completado la locución de `speakText` y reanudar la escucha si procede |
| `SpeechSynthesisSignalType.STOPPED` | `handleSpeechSynthesisStopped` | `SpeechSynthesisDataType.STATUS_PAYLOAD` | `speechSynthesisStatusPayloadSchema` | Confirmar que SpeechSynthesis ha detenido la locución activa |
| `SpeechSynthesisSignalType.ERROR` | `handleSpeechSynthesisError` | `SpeechSynthesisDataType.ERROR_PAYLOAD` | `speechSynthesisErrorPayloadSchema` | Gestionar errores emitidos por SpeechSynthesis durante la locución |
| `PromptSignalType.AVAILABILITY` | `handlePromptAvailability` | `PromptDataType.AVAILABILITY_RESULT` | `promptAvailabilityResultSchema` | Confirmar la disponibilidad y precalentamiento de la sesión de LanguageModel durante `assistant.prepare` y despachar `assistant.ready` |
| `PromptSignalType.STREAMED` | `handlePromptStreamed` | `PromptDataType.STREAM_RESULT` | `promptStreamResultSchema` | Consumir en streaming el `ReadableStream<string>` de la capacidad Prompt transformando `speakText` en un `ReadableStream` de deltas hacia SpeechSynthesis |
| `PromptSignalType.INFERRED` | `handlePromptInferred` | `PromptDataType.INFER_RESULT` | `promptInferResultSchema` | Recibir la respuesta estructurada `{ speakText, snapshotUpdated }` generada por el modelo local desde la capacidad Prompt y enviarla a `Session` |
| `PromptSignalType.ERROR` | `handlePromptError` | `PromptDataType.ERROR` | `promptErrorPayloadSchema` | Notificar un error en `AssistantUca` (`assistant.error`) cuando la capacidad `Prompt` falla o no está disponible |

## Disposition Outputs (`outputs`)
| Signal | DataType | Schema | Description |
| :--- | :--- | :--- | :--- |
| `PromptSignalType.PREPARE` | `PromptDataType.PREPARE_PAYLOAD` | `promptPreparePayloadSchema` | Solicitar a la capacidad Prompt la creación y precalentamiento de la sesión de LanguageModel |
| `PromptSignalType.STREAM` | `PromptDataType.INFER_PAYLOAD` | `promptInferPayloadSchema` | Enviar deltas de voz (`isLast: false`) o solicitar la generación en streaming de la respuesta de Nhiko (`isLast: true`) con el esquema `{ speakText, snapshotUpdated }` |
| `PromptSignalType.INFER` | `PromptDataType.INFER_PAYLOAD` | `promptInferPayloadSchema` | Enviar la configuración ontológica de Nhiko y el esquema `{ speakText, snapshotUpdated }` a la capacidad Prompt |
| `SessionSignalType.GET` | `SessionDataType.GET_PAYLOAD` | `sessionGetPayloadSchema` | Consultar a la capacidad `Session` el `SessionSnapshot` actual persistido en `localStorage` |
| `SessionSignalType.UPDATE` | `SessionDataType.UPDATE_PAYLOAD` | `sessionUpdatePayloadSchema` | Solicitar a la capacidad `Session` fusionar `snapshotUpdated` y `lastIteration` en el `SessionSnapshot` y persistirlo en `localStorage` |
| `SpeechRecognitionSignalType.START` | `SpeechRecognitionDataType.START_PAYLOAD` | `speechRecognitionStartPayloadSchema` | Solicitar a SpeechRecognition iniciar la escucha y el `ReadableStream` de transcripciones |
| `SpeechRecognitionSignalType.STOP` | `SpeechRecognitionDataType.STOP_PAYLOAD` | `speechRecognitionStopPayloadSchema` | Solicitar a SpeechRecognition detener la escucha de la voz del participante |
| `SpeechSynthesisSignalType.PREPARE` | `SpeechSynthesisDataType.PREPARE_PAYLOAD` | `speechSynthesisPreparePayloadSchema` | Solicitar a SpeechSynthesis precalentar y verificar el modelo de voz (Piper VITS ONNX o fallback avanzado de Google Chrome) |
| `SpeechSynthesisSignalType.SPEAK` | `SpeechSynthesisDataType.SPEAK_PAYLOAD` | `speechSynthesisSpeakPayloadSchema` | Solicitar a SpeechSynthesis pronunciar un texto completo de Nhiko |
| `SpeechSynthesisSignalType.STREAM` | `SpeechSynthesisDataType.STREAM_PAYLOAD` | `speechSynthesisStreamPayloadSchema` | Entregar a SpeechSynthesis un `ReadableStream<string>` con los deltas de `speakText` extraídos en vivo desde Prompt |
| `SpeechSynthesisSignalType.STOP` | `SpeechSynthesisDataType.STOP_PAYLOAD` | `speechSynthesisStopPayloadSchema` | Solicitar a SpeechSynthesis detener inmediatamente cualquier locución activa |
| `SignalType.LISTENING` | `DataType.LISTENING_PAYLOAD` | `listeningPayloadSchema` | Notificar el estado activo de escucha de voz del participante |
| `SignalType.READY` | `DataType.READY_PAYLOAD` | `readyPayloadSchema` | Confirmar que el precalentamiento de la sesión y la presentación inicial de Nhiko están listos para habilitar el botón Start en OnboardingUca |
| `SignalType.PRESENTED` | `DataType.PRESENTED_PAYLOAD` | `presentedPayloadSchema` | Emitir la presentación inicial de Nhiko con `speakText` (para speechSynth y PiP) y el array `actions` |
| `SignalType.RESPONDED` | `DataType.RESPONDED_PAYLOAD` | `respondedPayloadSchema` | Emitir la respuesta de Nhiko ante una consulta del usuario con `speakText` y `actions` |
| `SignalType.ERROR` | `DataType.ERROR_PAYLOAD` | `errorPayloadSchema` | Notificar un error ocurrido en AssistantUca |

## Body Schema (`bodySchema`) & Payload Schemas
- `id`: `z.string().optional()`
- `source`: `z.string().optional()`
- `status`: `z.string().optional()`
- `context`: `z.string().optional()`
- `language`: `z.string().optional()`
- `imagination`: `z.number().optional()`
- `personality`: `assistantPersonalitySchema.optional()`
- `userName`: `z.string().optional()`
- `userText`: `z.string().optional()`
- `speakText`: `z.string().optional()`
- `actions`: `z.array(assistantActionSchema).optional()`
- `heading`: `z.string().optional()`
- `presentation`: `z.string().optional()`
- `snapshot`: `sessionSnapshotSchema.optional()`
- **Additional Schemas**: `assistantActionTypeSchema`, `assistantActionSchema`, `assistantPersonalitySchema` (`{ tono, actitud, contencionExpresiva, coherenciaConversacional }`), `housingOperationTypeSchema`, `housingTypeSchema`, `housingConditionSchema`, `housingExtraFeatureSchema`, `housingRequirementSchema`, `favoritePageSchema`, `saludoStateSchema`, `lastIterationSchema`, `sessionSnapshotSchema`, `snapshotUpdatedSchema`, `assistantSnapshotDeltaSchema`, `assistantResponseSchema` (`{ speakText, snapshotUpdated }` required), `preparePayloadSchema`, `readyPayloadSchema`, `introducePayloadSchema`, `interactPayloadSchema`, `listenPayloadSchema`, `stopListeningPayloadSchema`, `listeningPayloadSchema`, `presentedPayloadSchema`, `respondedPayloadSchema`, `errorPayloadSchema`

## Mandatory Invariants
- **1 Handler = 1 Pulse**: Every `handle*` method must emit at most one `this.pulse(...)` (or `this.updateDispositionBody(...)`, chaining the next pulse in `handleUpdated`).
- **Single Return**: Every method/function must have at most one `return` statement at the end.
