export const __ID__: string = 'stream-transformer';
export const AIM: string = 'Transformar streams de texto o JSON en objetos validados chunk por chunk aislando llamadas a herramientas';

export const SignalType = {
  TRANSFORM: 'stream-transformer.transform',
  CHUNK: 'stream-transformer.chunk',
  COMPLETE: 'stream-transformer.complete',
  ERROR: 'stream-transformer.error',
} as const;

export type SignalTypeValue = (typeof SignalType)[keyof typeof SignalType];

export const DataType = {
  TRANSFORM_PAYLOAD: 'stream-transformer.transform.payload',
  CHUNK_RESULT: 'stream-transformer.chunk.result',
  COMPLETE_RESULT: 'stream-transformer.complete.result',
  ERROR_RESULT: 'stream-transformer.error.result',
} as const;

export type DataTypeValue = (typeof DataType)[keyof typeof DataType];

