import { z } from 'zod';
import { DataType, SignalType } from './constants.mts';
import {
  userDataBodySchema,
  userDataCallPayloadSchema,
  userDataDeleteInputSchema,
  userDataErrorSchema,
  userDataEventSchema,
  userDataGetInputSchema,
  userDataPendingOperationSchema,
  userDataQueryInputSchema,
  userDataResultSchema,
  userDataSaveInputSchema,
  userDataSnapshotSchema,
  userDataStorageReadSchema,
  userDataStorageWriteSchema,
  userDataToolNameSchema,
} from './schema.mts';

export { SignalType, DataType };

export type UserDataSignalType = (typeof SignalType)[keyof typeof SignalType];
export type UserDataDataType = (typeof DataType)[keyof typeof DataType];

export type UserDataToolName = z.infer<typeof userDataToolNameSchema>;
export type UserDataGetInput = z.infer<typeof userDataGetInputSchema>;
export type UserDataQueryInput = z.infer<typeof userDataQueryInputSchema>;
export type UserDataSaveInput = z.infer<typeof userDataSaveInputSchema>;
export type UserDataDeleteInput = z.infer<typeof userDataDeleteInputSchema>;
export type UserDataCallPayload = z.infer<typeof userDataCallPayloadSchema>;
export type UserDataResult = z.infer<typeof userDataResultSchema>;
export type UserDataSnapshot = z.infer<typeof userDataSnapshotSchema>;
export type UserDataEvent = z.infer<typeof userDataEventSchema>;
export type UserDataError = z.infer<typeof userDataErrorSchema>;
export type UserDataPendingOperation = z.infer<typeof userDataPendingOperationSchema>;
export type UserDataStorageRead = z.infer<typeof userDataStorageReadSchema>;
export type UserDataStorageWrite = z.infer<typeof userDataStorageWriteSchema>;
export type UserDataBody = z.infer<typeof userDataBodySchema>;
