export const __ID__: string = 'stream-transformer';
export const AIM: string = 'Transformar streams de texto o JSON en objetos validados chunk por chunk aislando llamadas a herramientas';

export const SignalType = {
  TRANSFORM: 'stream-transformer.transform',
  TRANSFORMED: 'stream-transformer.transformed',
  INTENT: 'stream-transformer.intent',
  ACTIONS: 'stream-transformer.actions',
  ERROR: 'stream-transformer.error',
} as const;

export type SignalTypeValue = (typeof SignalType)[keyof typeof SignalType];

export const DataType = {
  TRANSFORM_PAYLOAD: 'stream-transformer.transform.payload',
  TRANSFORMED_RESULT: 'stream-transformer.transformed.result',
  INTENT_RESULT: 'stream-transformer.intent.result',
  ACTIONS_RESULT: 'stream-transformer.actions.result',
  ERROR_RESULT: 'stream-transformer.error.result',
} as const;

export type DataTypeValue = (typeof DataType)[keyof typeof DataType];

