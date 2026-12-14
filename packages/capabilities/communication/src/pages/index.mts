export { Communication, Communication as default, writeSignal, readSignal } from '../base.mts';
export { SignalType, DataType } from '../types.mts';
export { onStorageChanged } from '../decorators.mts';
export { setPayloadSchema, getPayloadSchema, changedPayloadSchema, bodySchema } from '../schema.mts';
export type { Body, SetPayload, GetPayload, ChangedPayload, StoredSignalEnvelope } from '../types.mts';
