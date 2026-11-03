# Nhiko

**Nhiko** es una extensión de navegador con asistente de voz IA y ventana flotante **Document Picture-in-Picture (PiP)** para analizar, guardar, comparar y ordenar viviendas en venta sobre cualquier portal inmobiliario, construida mediante **UCAs Verticales (`@extensio/uca`)** que inervan **Capabilities** respaldadas por las primitivas multi-contexto de **Extensio Framework (`@extensio/core` + `@extensio/driver-*`)**.

## Estructura de Verticales (`packages/ucas/*`)
Cada vertical es una `Uca` autónoma que inerva sus `Capabilities` y expone sus propios puntos de entrada MV3 (`engine`, `surface/pages`, `surface/shards`), compilados y fusionados por `@extensio/cli`:
- **`packages/application` (`@nhiko/application`)**: Orquestador raíz (`NhikoUca` + `NhikoEngine`, `MainPage`, `MainShard`).
- **`packages/ucas/voice` (`@nhiko/uca-voice`)**: Vertical de voz (`VoiceUca` + `VoiceEngineCapability` + `VoiceEngine`, `VoicePage`, `VoiceShard`).
- **`packages/ucas/inspector` (`@nhiko/uca-inspector`)**: Vertical de inspección DOM (`InspectorUca` + `InspectorEngineCapability` + `InspectorEngine`, `InspectorPage`, `InspectorShard`).
