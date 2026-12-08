# Setup UCA (`@nhiko/uca-setup`)

- **Kind**: UCA (`Uca<SetupBody>`)
- **ID**: `setup`
- **Package**: `@nhiko/uca-setup`
- **Source Files**: `src/pages/index.mts`, `src/schema.mts`, `src/types.mts`, `src/constants.mts`
- **Scopes**: Pages (`./pages`, `./constants`, `./schema`, `./types`)
- **AIM**: Mostrar y gestionar en Page como vista pura el proceso técnico de configuración en 3 pasos (descarga/warmup local, permisos y selección de micrófono, y prueba de voz en directo), delegando la lógica de IA y multimedia en `PageAppUca`.
- **Catalogs**: `Card` (`@nhiko/uca-card`), `Picture` (`@nhiko/uca-picture`), `Heading` (`@nhiko/uca-heading`), `Stepper` (`@nhiko/capability-stepper/pages`), `Paragraph` (`@nhiko/uca-paragraph`), `DeviceSelector` (`@nhiko/capability-device-selector/pages`), `Action` (`@nhiko/uca-action`).

## Signal Contract (`SignalType`)
### Inputs:
- `setup.render`: Inicializa el montaje de `#setup-card` en el DOM (`parentTo`, estado inicial / reanudación en paso de micrófono).
- `setup.update`: Actualiza título, párrafo, Stepper, selector de dispositivos y estado del botón según el estado emitido por `PageAppUca` (`SetupStatus`).
- `setup.mic-granted`: Notifica permiso de micrófono concedido junto con la lista de dispositivos (`devices`) para avanzar del Paso 2 al Paso 3.
- `setup.mic-denied`: Notifica permiso de micrófono denegado para ofrecer reintento.
- Reacciones de ciclo de vida de hijos: `card.created`, `card.removed`, `picture.created`, `heading.created`, `heading.updated`, `stepper.rendered`, `stepper.updated`, `paragraph.created`, `paragraph.updated`, `action.created`, `action.updated`, `action.event`, `device-selector.rendered`, `device-selector.updated`, `device-selector.removed`, `device-selector.change`.

### Outputs:
- `setup.rendered`: Notifica a `PageAppUca` que la tarjeta `#setup-card` quedó montada.
- `setup.event`: Emite acciones de flujo hacia `PageAppUca` (`{ action: 'start-download' | 'continue-step2' | 'continue-step3' | 'explore' }`).
- `setup.request-mic`: Solicita a `PageAppUca` pedir permiso de micrófono al navegador.
- `setup.select-device`: Emite selección explícita del micrófono preferido (`userSelectedDeviceId`) hacia `PageAppUca`.
- Comandos UI hacia sus componentes catalogados: `card.{render,remove}`, `picture.render`, `heading.{render,update}`, `stepper.{render,update}`, `paragraph.{render,update}`, `device-selector.{render,update,remove}`, `action.{render,update}`.

## Invariants
- **Vista pura desacoplada de Assistant y DocumentPiP**: no cataloga ni se comunica con `PagesAssistantUca` ni con `DocumentPip`; `PageAppUca` es el único controlador de máquina de estados de IA, audio y PiP.
- **Owner de `#setup-card`**: al pulsar "Comenzar a explorar", desmonta su tarjeta (`card.remove`) y tras `card.removed` emite `setup.event` (`action: 'explore'`).
- **Estados en constantes y State Guards**: todas las fases `SetupStatus.*` (incluyendo el bloqueo de requisitos mínimos `INCOMPATIBLE_PARAGRAPH` / `INCOMPATIBLE_ACTION`, sin estados muertos como `COMPLETED` ni comprobaciones literales de etiquetas como `'Volver a explorar'`) y mapas de transición residen en `constants.mts`; los handlers `*.created` / `*.rendered` validan el `SetupStatus` activo para ignorar señales tardías y `handleDeviceSelectorRemoved` apunta explícitamente al paso `'voice-check'`.
- **Gating interactivo durante TTS**: botones interactivos permanecen bloqueados (`disabled: true`) mientras el Stepper está en `loading` o el asistente está locutando, habilitándose solo al concluir la transición oral indicada por `PageAppUca`.
- **Conformidad UCA estricta**: cero manipulación directa del DOM, cero variables de instancia (`UCA_NO_INSTANCE_FIELDS`), `Single Return` y `1 Handler = 1 Pulso`.
