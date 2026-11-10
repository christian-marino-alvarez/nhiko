# Voice UCA (`@nhiko/uca-voice`)

- **Kind**: UCA (`Uca<VoiceBody>`)
- **ID**: `voice` (Pages) / `offscreen-voice` (Offscreen)
- **Package**: `@nhiko/uca-voice`
- **Source Files**: `src/constants.mts`, `src/schema.mts`, `src/types.mts`, `src/engine/offscreen.mts`, `src/pages/index.mts`, `src/index.mts`
- **Scopes**: Engine Offscreen / Pages (`./engine/offscreen`, `./offscreen`, `./pages`, `./constants`, `./types`, `./schema`, `.`)
- **Catalogs**:
  - `OffscreenWebSpeech` (`@nhiko/capability-web-speech` en Offscreen)
  - `PagesWebSpeech` (`@nhiko/capability-web-speech` en Pages)
- **Core Dependency**: `@christian-marino-alvarez/uca-core@^0.1.4`, `@nhiko/capability-web-speech@*`, `zod`
- **AIM**: Orquestador cognitivo de síntesis de voz que desacopla drivers de audio, permitiendo a Assistant configurar la voz (`voice.setup`) y enviar flujos de texto en tiempo real (`voice.stream`), utilizando Web Speech como driver por defecto

## Drivers Soportados
- `VoiceDriver.WEB_SPEECH` (`'web-speech'`): Driver nativo por defecto mediante Web Speech API (`@nhiko/capability-web-speech`).
- Arquitectura extensible para futuros drivers adicionales (Kokoro, Piper, Neural TTS).

## Scopes
- **`./engine/offscreen` / `./offscreen` (`OffscreenVoiceUca`)**: Orquestador en el documento Offscreen (ID: `'offscreen-voice'`).
- **`./pages` (`PagesVoiceUca`)**: Orquestador en páginas visibles (ID: `'voice'`).

## Signals
### Inputs (Comandos desde Assistant / Sistema)
- **`voice.setup`** (`handleSetup`): Configuración de driver, idioma (`lang`), velocidad (`rate`), tono (`pitch`), volumen (`volume`) y voz preferida (`preferredVoice`). Despacha la configuración al driver activo (`web-speech.setup`).
- **`voice.stream`** (`handleStream`): Recibe un `ReadableStream<string>` y lo canaliza hacia el driver configurado (`web-speech.stream`).
- **`voice.speak`** (`handleSpeak`): Locución de texto discreto a través del driver (`web-speech.speak`).
- **`voice.stop`** (`handleStop`): Detiene la locución activa en el driver (`web-speech.stop`).
- **`voice.pause`** (`handlePause`): Pausa la reproducción en el driver (`web-speech.pause`).
- **`voice.resume`** (`handleResume`): Reanuda la reproducción en el driver (`web-speech.resume`).
- **`voice.check-suitability`** (`handleCheckSuitability`): Comprueba la compatibilidad y disponibilidad de voces en el driver (`web-speech.check-suitability`).

### Outputs (Hacia Assistant / Bus UCA)
- **`voice.setup-completed`**: Notificación de setup completado con detalles de la voz seleccionada y el driver activo.
- **`voice.spoken`**: Notificación de fin de locución emitida tras completarse la reproducción del stream o texto.
- **`voice.stopped`**: Notificación de reproducción detenida.
- **`voice.paused`**: Notificación de reproducción pausada.
- **`voice.resumed`**: Notificación de reproducción reanudada.
- **`voice.suitability`**: Reporte de compatibilidad y soporte del driver de voz.
- **`voice.error`**: Notificación de errores del driver o del pipeline de voz.

## Invariante 1 Handler = 1 Pulso
Cada handler comanda estrictamente un pulso hacia el driver catalogado o propaga un único pulso de respuesta hacia el bus reactivo, manteniendo la trazabilidad y determinismo del flujo UCA.

