import {
  Uca,
  onDispositionEqual,
  onDispositionPresent,
  type Cooky,
  type Disposition,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import { dispatchStorageChanged } from '@nhiko/capability-communication/decorators';
import {
  Communication,
  SignalType as CommunicationSignalType,
  onStorageChanged,
} from '@nhiko/capability-communication/engine';
import {
  DataType as StorageDataType,
  SignalType as StorageSignalType,
} from '@nhiko/capability-storage/constants';
import { EngineStorage } from '@nhiko/capability-storage/engine';
import { z } from 'zod';
import {
  USER_DATA_AIM,
  USER_DATA_CONFIRMATION_TOOLS,
  USER_DATA_DEDUPE_IN_PLAN_TOOLS,
  USER_DATA_DEFAULT_QUERY_LIMIT,
  USER_DATA_INTERNAL_SCHEMA_FIELDS,
  USER_DATA_PERSISTENCE_TOOLS,
  USER_DATA_PROFILE_COLLECTION,
  USER_DATA_PROFILE_NAME_ALIAS_KEYS,
  USER_DATA_READ_ONLY_TOOLS,
  USER_DATA_REQUIREMENTS_COLLECTION,
  USER_DATA_SAVE_CONTROL_KEYS,
  USER_DATA_SELF_WRITE_ECHO_TTL_MS,
  USER_DATA_SIGNAL_TO_TOOL,
  USER_DATA_STORAGE_EVENTS,
  USER_DATA_STORAGE_PREFIX,
  USER_DATA_TOOL_ANNOTATIONS,
  USER_DATA_TOOL_DESCRIPTIONS,
  USER_DATA_TOOL_SCOPES,
  USER_DATA_UCA_ID,
} from '../constants.mts';
import {
  userDataCollectionSchema,
  userDataDeleteInputSchema,
  userDataErrorSchema,
  userDataEventSchema,
  userDataGetInputSchema,
  userDataQueryInputSchema,
  userDataResultSchema,
  userDataSaveInputSchema,
} from '../schema.mts';
import {
  DataType,
  SignalType,
  type UserDataBody,
  type UserDataError,
  type UserDataEvent,
  type UserDataPendingOperation,
  type UserDataResult,
  type UserDataSnapshot,
  type UserDataStorageRead,
  type UserDataStorageWrite,
  type UserDataToolName,
} from '../types.mts';

let userDataTokenSequence = 0;

export class EngineUserDataUca extends Uca<UserDataBody> {
  public static readonly __ID__: string = USER_DATA_UCA_ID;
  public static override purpose: string = USER_DATA_AIM;

  public static override disposition: Disposition<UserDataBody> = {
    aim: {
      description: USER_DATA_AIM,
      body: {} as UserDataBody,
    },
    reactTo: [
      SignalType.GET,
      SignalType.QUERY,
      SignalType.SAVE,
      SignalType.DELETE,
      StorageSignalType.GOT,
      StorageSignalType.SET_COMPLETED,
      StorageSignalType.CHANGED,
      StorageSignalType.ERROR,
      CommunicationSignalType.CHANGED,
    ],
    inputs: [
      {
        signal: SignalType.GET,
        type: DataType.GET_PAYLOAD,
        schema: userDataGetInputSchema,
        handler: EngineUserDataUca.prototype.handleGet as never,
        description: USER_DATA_TOOL_DESCRIPTIONS.get_user_data,
      },
      {
        signal: SignalType.QUERY,
        type: DataType.QUERY_PAYLOAD,
        schema: userDataQueryInputSchema,
        handler: EngineUserDataUca.prototype.handleQuery as never,
        description: USER_DATA_TOOL_DESCRIPTIONS.query_user_data,
      },
      {
        signal: SignalType.SAVE,
        type: DataType.SAVE_PAYLOAD,
        schema: userDataSaveInputSchema,
        handler: EngineUserDataUca.prototype.handleSave as never,
        description: USER_DATA_TOOL_DESCRIPTIONS.save_user_data,
      },
      {
        signal: SignalType.DELETE,
        type: DataType.DELETE_PAYLOAD,
        schema: userDataDeleteInputSchema,
        handler: EngineUserDataUca.prototype.handleDelete as never,
        description: USER_DATA_TOOL_DESCRIPTIONS.delete_user_data,
      },
      {
        signal: StorageSignalType.GOT,
        type: StorageDataType.GOT,
        handler: EngineUserDataUca.prototype.handleStorageGot as never,
        description: 'Receive read entries from Storage Capability',
      },
      {
        signal: StorageSignalType.SET_COMPLETED,
        type: StorageDataType.SET_COMPLETED,
        handler: EngineUserDataUca.prototype.handleStorageSetCompleted as never,
        description: 'Confirm write completion from Storage Capability',
      },
      {
        signal: StorageSignalType.CHANGED,
        type: StorageDataType.CHANGED,
        handler: EngineUserDataUca.prototype.handleStorageChanged as never,
        description: 'Observe external Storage changes for user-data collections',
      },
      {
        signal: StorageSignalType.ERROR,
        type: StorageDataType.ERROR,
        handler: EngineUserDataUca.prototype.handleStorageError as never,
        description: 'Handle read or write error from Storage Capability',
      },
      {
        signal: CommunicationSignalType.CHANGED,
        type: 'communication.changed.event',
        handler: EngineUserDataUca.prototype.handleCommunicationChanged as never,
        description: 'Receive cross-context CRUD invocations via Communication',
      },
    ],
    outputs: [
      {
        signal: SignalType.RESULT,
        type: DataType.RESULT_PAYLOAD,
        schema: userDataResultSchema,
        description: 'Structured deterministic CRUD result for a user data operation',
      },
      {
        signal: SignalType.SNAPSHOT,
        type: DataType.SNAPSHOT_PAYLOAD,
        description: 'Requirements snapshot published when requirements collection changes',
      },
      {
        signal: SignalType.EVENT,
        type: DataType.EVENT_PAYLOAD,
        schema: userDataEventSchema,
        description: 'Unified user-data mutation event emitted for assisted and external user changes',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR_PAYLOAD,
        schema: userDataErrorSchema,
        description: 'Validation or storage error from UserData UCA',
      },
      {
        signal: StorageSignalType.GET,
        type: StorageDataType.GET,
        description: 'Request collection read from Storage Capability',
      },
      {
        signal: StorageSignalType.SET,
        type: StorageDataType.SET,
        description: 'Request collection write to Storage Capability',
      },
      {
        signal: CommunicationSignalType.SET,
        type: 'communication.set.payload',
        description: 'Publish UserData results, snapshots, errors, and tool catalog',
      },
    ],
  };

  public constructor(id: string = EngineUserDataUca.__ID__) {
    super(id);
  }

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(Communication, { source: `${this.id}:${Communication.__ID__}` }),
      this.addToCatalog(EngineStorage),
    ];
  }

  protected override onReady(): void {
    const hydrateOp: UserDataPendingOperation = {
      tool: 'get_user_data',
      collection: USER_DATA_REQUIREMENTS_COLLECTION,
      storageKey: this.resolveStorageKey(USER_DATA_REQUIREMENTS_COLLECTION),
      phase: 'read',
      isInitialHydrate: true,
    };
    this.updateDisposition({
      ...this.buildEnqueuePatch(hydrateOp),
      ready: true,
    });
  }

  private handleGet(signal: Signal): void {
    const patch = this.buildGetPatch(signal?.value);
    this.updateDisposition(patch);
  }

  private handleQuery(signal: Signal): void {
    const patch = this.buildQueryPatch(signal?.value);
    this.updateDisposition(patch);
  }

  private handleSave(signal: Signal): void {
    const patch = this.buildSavePatch(signal?.value);
    this.updateDisposition(patch);
  }

  private handleDelete(signal: Signal): void {
    const patch = this.buildDeletePatch(signal?.value);
    this.updateDisposition(patch);
  }

  private handleCommunicationChanged(signal: Signal): void {
    dispatchStorageChanged(this, signal);
  }

  private handleStorageGot(signal: Signal): void {
    const queue = this.body?.pendingOperations ?? [];
    const head = queue[0];
    if (head && head.phase === 'read') {
      const payload = (this.extractPayload(signal?.value) ?? {}) as {
        entries?: Record<string, unknown>;
      };
      const entries = payload.entries ?? {};
      const stored = entries[head.storageKey];
      const patch = this.buildStorageGotPatch(queue, head, stored, entries);
      this.updateDisposition(patch);
    }
  }

  private handleStorageSetCompleted(_signal: Signal): void {
    const queue = this.body?.pendingOperations ?? [];
    const head = queue[0];
    if (head && head.phase === 'write') {
      const patch = this.buildStorageWriteCompletedPatch(queue, head);
      this.updateDisposition(patch);
    }
  }

  private handleStorageChanged(signal: Signal): void {
    const collection = this.extractChangedUserDataCollection(signal?.value);
    const now = Date.now();
    const lastSelfWrite = this.body?.lastSelfWrite;
    const isSelfWriteEcho = Boolean(
      collection &&
        lastSelfWrite &&
        lastSelfWrite.collection === collection &&
        now - lastSelfWrite.timestamp <= USER_DATA_SELF_WRITE_ECHO_TTL_MS,
    );
    let patch: Partial<UserDataBody> | null = null;
    if (isSelfWriteEcho) {
      patch = {
        lastSelfWrite: null,
        pendingEvent: null,
      };
    } else if (!this.body?.pendingStorageWrite && collection) {
      patch = this.buildExternalChangedPatch(collection, now);
    }
    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private handleStorageError(signal: Signal): void {
    const queue = this.body?.pendingOperations ?? [];
    const head = queue[0];
    if (head) {
      const err = (this.extractPayload(signal?.value) ?? {}) as { message?: string };
      const message = err.message ?? 'Storage error';
      const patch = this.buildStorageFailedPatch(queue, head, message);
      this.updateDisposition(patch);
    }
  }

  private isPlainRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  }

  private extractProfileNameFromRecord(record: Record<string, unknown>): string | undefined {
    let resolved: string | undefined;
    for (const key of USER_DATA_PROFILE_NAME_ALIAS_KEYS) {
      const raw = record[key];
      const trimmed = typeof raw === 'string' ? raw.trim() : '';
      if (!resolved && trimmed.length > 0) {
        resolved = trimmed;
      }
    }
    return resolved;
  }

  private resolveProfileName(record: Record<string, unknown>): string | undefined {
    const topLevel = this.extractProfileNameFromRecord(record);
    let resolved = topLevel;
    const nestedRecords = topLevel
      ? []
      : Object.values(record).filter((val) => this.isPlainRecord(val));
    for (const nested of nestedRecords) {
      const candidate = this.extractProfileNameFromRecord(nested);
      if (!resolved && candidate) {
        resolved = candidate;
      }
    }
    return resolved;
  }

  private normalizeProfileRecord(raw: unknown): Record<string, unknown> | null {
    let normalized: Record<string, unknown> | null = null;
    if (this.isPlainRecord(raw)) {
      const resolvedName = this.resolveProfileName(raw);
      normalized = {
        ...raw,
        ...(resolvedName ? { name: resolvedName } : {}),
      };
    }
    return normalized;
  }

  private resolveEffectiveRecordId(collection: string, id?: string): string | undefined {
    const isSingleton =
      collection === USER_DATA_REQUIREMENTS_COLLECTION ||
      collection === USER_DATA_PROFILE_COLLECTION;
    return isSingleton ? undefined : id;
  }

  private resolveStorageKey(collection: string): string {
    return `${USER_DATA_STORAGE_PREFIX}${collection.trim()}`;
  }

  private parsePayloadWithCallId(rawValue: unknown): {
    callId?: string;
    args: Record<string, unknown>;
  } {
    const extracted = this.extractPayload<Record<string, unknown>>(rawValue);
    const record: Record<string, unknown> = this.isPlainRecord(extracted) ? extracted : {};
    const callId = typeof record.callId === 'string' ? record.callId : undefined;
    const argsSource = this.isPlainRecord(record.args) ? record.args : record;
    const { callId: _ignored, ...args } = argsSource;
    return { callId, args };
  }

  private buildGetPatch(rawValue: unknown): Partial<UserDataBody> {
    const { callId, args } = this.parsePayloadWithCallId(rawValue);
    const parsed = userDataGetInputSchema.safeParse(args);
    let patch: Partial<UserDataBody>;
    if (parsed.success) {
      const storageKey = this.resolveStorageKey(parsed.data.collection);
      const effectiveId = this.resolveEffectiveRecordId(parsed.data.collection, parsed.data.id);
      patch = this.buildEnqueuePatch({
        ...(callId ? { callId } : {}),
        tool: 'get_user_data',
        collection: parsed.data.collection,
        storageKey,
        ...(effectiveId ? { id: effectiveId } : {}),
        phase: 'read',
      });
    } else {
      patch = this.buildValidationErrorPatch('get_user_data', parsed.error.message, callId);
    }
    return patch;
  }

  private buildQueryPatch(rawValue: unknown): Partial<UserDataBody> {
    const { callId, args } = this.parsePayloadWithCallId(rawValue);
    const parsed = userDataQueryInputSchema.safeParse(args);
    let patch: Partial<UserDataBody>;
    if (parsed.success) {
      patch = this.buildEnqueuePatch({
        ...(callId ? { callId } : {}),
        tool: 'query_user_data',
        collection: parsed.data.collection,
        storageKey: this.resolveStorageKey(parsed.data.collection),
        ...(parsed.data.filters ? { filters: parsed.data.filters } : {}),
        ...(parsed.data.limit ? { limit: parsed.data.limit } : {}),
        phase: 'read',
      });
    } else {
      patch = this.buildValidationErrorPatch('query_user_data', parsed.error.message, callId);
    }
    return patch;
  }

  private parseDataJsonStrict(rawJson?: string): {
    valid: boolean;
    record: Record<string, unknown>;
  } {
    let result: { valid: boolean; record: Record<string, unknown> } = {
      valid: true,
      record: {},
    };
    if (rawJson && rawJson.trim()) {
      let parsed: unknown = null;
      try {
        parsed = JSON.parse(rawJson);
      } catch {
        parsed = null;
      }
      result = this.isPlainRecord(parsed)
        ? { valid: true, record: parsed }
        : { valid: false, record: {} };
    }
    return result;
  }

  private extractTopLevelSaveFields(rawArgs: Record<string, unknown>): Record<string, unknown> {
    const controlKeys = new Set<string>(USER_DATA_SAVE_CONTROL_KEYS);
    const extracted: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(rawArgs)) {
      if (!controlKeys.has(key) && value !== undefined) {
        extracted[key] = value;
      }
    }
    return extracted;
  }

  private resolveSaveDataOutcome(
    rawArgs: Record<string, unknown>,
    data?: Record<string, unknown>,
    dataJson?: string,
  ): { ok: true; data: Record<string, unknown> } | { ok: false; error: string } {
    const jsonResult = this.parseDataJsonStrict(dataJson);
    let outcome: { ok: true; data: Record<string, unknown> } | { ok: false; error: string };
    if (!jsonResult.valid) {
      outcome = { ok: false, error: 'Invalid dataJson: expected a valid JSON object string.' };
    } else {
      const directData = this.isPlainRecord(data) ? data : {};
      const merged = { ...jsonResult.record, ...directData };
      const finalRecord =
        Object.keys(merged).length > 0 ? merged : this.extractTopLevelSaveFields(rawArgs);
      outcome =
        Object.keys(finalRecord).length > 0
          ? { ok: true, data: finalRecord }
          : {
              ok: false,
              error: 'save_user_data requires at least one field to persist in data or dataJson.',
            };
    }
    return outcome;
  }

  private buildSavePatch(rawValue: unknown): Partial<UserDataBody> {
    const { callId, args } = this.parsePayloadWithCallId(rawValue);
    const parsed = userDataSaveInputSchema.safeParse(args);
    const outcome = parsed.success
      ? this.resolveSaveDataOutcome(args, parsed.data.data, parsed.data.dataJson)
      : null;
    let errorMessage = '';
    if (!parsed.success) {
      errorMessage = parsed.error.message;
    } else if (outcome && !outcome.ok) {
      errorMessage = outcome.error;
    }
    let patch: Partial<UserDataBody>;
    if (!parsed.success || !outcome || !outcome.ok) {
      patch = this.buildValidationErrorPatch('save_user_data', errorMessage, callId);
    } else {
      const storageKey = this.resolveStorageKey(parsed.data.collection);
      const effectiveId = this.resolveEffectiveRecordId(parsed.data.collection, parsed.data.id);
      patch = this.buildEnqueuePatch({
        ...(callId ? { callId } : {}),
        tool: 'save_user_data',
        collection: parsed.data.collection,
        storageKey,
        ...(effectiveId ? { id: effectiveId } : {}),
        data: outcome.data,
        merge: parsed.data.merge,
        phase: 'read',
      });
    }
    return patch;
  }

  private buildDeletePatch(rawValue: unknown): Partial<UserDataBody> {
    const { callId, args } = this.parsePayloadWithCallId(rawValue);
    const parsed = userDataDeleteInputSchema.safeParse(args);
    const validationError = !parsed.success
      ? parsed.error.message
      : !parsed.data.confirmed
        ? 'Deleting user data requires explicit user confirmation (confirmed: true).'
        : '';
    let patch: Partial<UserDataBody>;
    if (validationError || !parsed.success) {
      patch = this.buildValidationErrorPatch('delete_user_data', validationError, callId);
    } else {
      const storageKey = this.resolveStorageKey(parsed.data.collection);
      const effectiveId = this.resolveEffectiveRecordId(parsed.data.collection, parsed.data.id);
      patch = this.buildEnqueuePatch({
        ...(callId ? { callId } : {}),
        tool: 'delete_user_data',
        collection: parsed.data.collection,
        storageKey,
        ...(effectiveId ? { id: effectiveId } : {}),
        phase: 'read',
      });
    }
    return patch;
  }

  private buildCallDispatchPatch(rawValue: Record<string, unknown>): Partial<UserDataBody> | null {
    const raw = rawValue as { callId?: unknown; tool?: unknown; args?: unknown };
    const callId = typeof raw.callId === 'string' ? raw.callId : undefined;
    const recent = this.body?.recentCallIds ?? [];
    const isDuplicate = Boolean(callId && recent.includes(callId));
    let patch: Partial<UserDataBody> | null = null;
    if (!isDuplicate) {
      const dispatchPatch = this.buildToolDispatchPatch(rawValue);
      patch = {
        ...dispatchPatch,
        ...(callId ? { recentCallIds: [...recent, callId].slice(-16) } : {}),
      };
    }
    return patch;
  }

  private buildToolDispatchPatch(rawValue: unknown): Partial<UserDataBody> {
    const raw = (rawValue ?? {}) as { callId?: unknown; tool?: unknown; args?: unknown };
    const callId = typeof raw.callId === 'string' ? raw.callId : undefined;
    const tool = typeof raw.tool === 'string' ? raw.tool : '';
    const wrapped = { ...(callId ? { callId } : {}), args: raw.args ?? {} };
    let patch: Partial<UserDataBody>;
    switch (tool as UserDataToolName) {
      case 'get_user_data':
        patch = this.buildGetPatch(wrapped);
        break;
      case 'query_user_data':
        patch = this.buildQueryPatch(wrapped);
        break;
      case 'save_user_data':
        patch = this.buildSavePatch(wrapped);
        break;
      case 'delete_user_data':
        patch = this.buildDeletePatch(wrapped);
        break;
      default:
        patch = this.buildValidationErrorPatch(tool || 'unknown', `Unknown UserData tool: ${tool}`, callId);
        break;
    }
    return patch;
  }

  private createStorageRead(op: UserDataPendingOperation): UserDataStorageRead {
    const keys = op.isInitialHydrate
      ? [
          this.resolveStorageKey(USER_DATA_REQUIREMENTS_COLLECTION),
          this.resolveStorageKey(USER_DATA_PROFILE_COLLECTION),
        ]
      : [op.storageKey];
    return {
      token: `${op.storageKey}:${Date.now()}:${++userDataTokenSequence}`,
      keys,
    };
  }

  private createStorageWrite(storageKey: string, value: unknown): UserDataStorageWrite {
    return {
      token: `${storageKey}:${Date.now()}:${++userDataTokenSequence}`,
      entries: { [storageKey]: value },
    };
  }

  private buildEnqueuePatch(op: UserDataPendingOperation): Partial<UserDataBody> {
    const queue = this.body?.pendingOperations ?? [];
    const nextQueue = [...queue, op];
    return {
      pendingEvent: null,
      pendingOperations: nextQueue,
      ...(queue.length === 0 ? { pendingStorageRead: this.createStorageRead(op) } : {}),
    };
  }

  private buildExternalChangedPatch(
    collection: UserDataEvent['collection'],
    now: number,
  ): Partial<UserDataBody> {
    const event: UserDataEvent = {
      eventId: `ud_evt_${now}_${++userDataTokenSequence}`,
      collection,
      action: 'changed',
      origin: 'user',
      summary: `User updated ${collection} data`,
      timestamp: now,
    };
    const shouldRefreshSnapshot =
      collection === USER_DATA_REQUIREMENTS_COLLECTION ||
      collection === USER_DATA_PROFILE_COLLECTION;
    let patch: Partial<UserDataBody>;
    if (shouldRefreshSnapshot) {
      const reqStorageKey = this.resolveStorageKey(USER_DATA_REQUIREMENTS_COLLECTION);
      const hydrateOp: UserDataPendingOperation = {
        tool: 'get_user_data',
        collection: USER_DATA_REQUIREMENTS_COLLECTION,
        storageKey: reqStorageKey,
        phase: 'read',
        isInitialHydrate: true,
      };
      const enqueuePatch = this.buildEnqueuePatch(hydrateOp);
      patch = {
        ...enqueuePatch,
        pendingStorageWrite: null,
        lastSelfWrite: null,
        pendingEvent: event,
      };
    } else {
      patch = {
        pendingStorageRead: null,
        pendingStorageWrite: null,
        lastSelfWrite: null,
        pendingEvent: event,
      };
    }
    return patch;
  }

  private buildValidationErrorPatch(
    operation: string,
    message: string,
    callId?: string,
  ): Partial<UserDataBody> {
    return {
      pendingEvent: null,
      lastError: {
        ...(callId ? { callId } : {}),
        operation,
        message,
        timestamp: Date.now(),
      },
    };
  }

  private extractChangedUserDataCollection(
    rawValue: unknown,
  ): UserDataEvent['collection'] | null {
    const payload = (this.extractPayload(rawValue) ?? {}) as {
      key?: unknown;
      changes?: unknown;
    };
    const directKey = typeof payload.key === 'string' ? payload.key : '';
    const changeKeys = this.isPlainRecord(payload.changes) ? Object.keys(payload.changes) : [];
    const candidateKeys = directKey ? [directKey, ...changeKeys] : changeKeys;
    const matchedKey = candidateKeys.find((k) => k.startsWith(USER_DATA_STORAGE_PREFIX));
    const rawCollection = matchedKey ? matchedKey.slice(USER_DATA_STORAGE_PREFIX.length) : '';
    const parsed = userDataCollectionSchema.safeParse(rawCollection);
    return parsed.success ? parsed.data : null;
  }

  private readRecord(stored: unknown, id?: string): unknown {
    let result: unknown = null;
    if (id && this.isPlainRecord(stored)) {
      result = stored[id] ?? null;
    } else if (!id && stored !== undefined) {
      result = stored;
    }
    return result;
  }

  private queryRecords(
    stored: unknown,
    filters?: Record<string, unknown>,
    limit: number = USER_DATA_DEFAULT_QUERY_LIMIT,
  ): Record<string, unknown>[] {
    let records: Record<string, unknown>[] = [];
    if (Array.isArray(stored)) {
      records = stored.filter((item) => this.isPlainRecord(item));
    } else if (this.isPlainRecord(stored)) {
      const values = Object.values(stored);
      const isRecordMap = values.length > 0 && values.every((item) => this.isPlainRecord(item));
      records = isRecordMap ? values : [stored];
    }
    const filterEntries = filters
      ? Object.entries(filters).filter(([, val]) => val !== undefined)
      : [];
    const matched = records.filter((record) =>
      filterEntries.every(([key, expected]) => this.matchesFilterValue(record[key], expected)),
    );
    const safeLimit = Math.max(1, limit);
    return matched.slice(0, safeLimit);
  }

  private matchesFilterValue(actual: unknown, expected: unknown): boolean {
    let matched = actual === expected;
    if (!matched && typeof actual === 'string' && typeof expected === 'string') {
      const normalizedTarget = expected.trim().toLowerCase();
      matched = actual.toLowerCase().includes(normalizedTarget);
    } else if (!matched && Array.isArray(actual) && typeof expected === 'string') {
      const target = expected.trim().toLowerCase();
      matched = actual.some((item) => String(item).toLowerCase().includes(target));
    }
    return matched;
  }

  private buildReadResult(op: UserDataPendingOperation, stored: unknown): UserDataResult {
    const now = Date.now();
    let result: UserDataResult;
    if (op.tool === 'query_user_data') {
      const items = this.queryRecords(stored, op.filters, op.limit);
      result = {
        ...(op.callId ? { callId: op.callId } : {}),
        tool: op.tool,
        collection: op.collection,
        ok: true,
        items,
        total: items.length,
        summary: `Queried ${op.collection}: ${items.length} matching item(s).`,
        timestamp: now,
      };
    } else {
      const effectiveId = this.resolveEffectiveRecordId(op.collection, op.id);
      const data = this.readRecord(stored, effectiveId);
      result = {
        ...(op.callId ? { callId: op.callId } : {}),
        tool: op.tool,
        collection: op.collection,
        ok: true,
        data,
        summary: data ? `Loaded ${op.collection} record.` : `No record found in ${op.collection}.`,
        timestamp: now,
      };
    }
    return result;
  }

  private buildWritePlan(
    op: UserDataPendingOperation,
    stored: unknown,
  ): { nextStored: unknown; pendingResult: UserDataResult } {
    const now = Date.now();
    let plan: { nextStored: unknown; pendingResult: UserDataResult };
    if (op.tool === 'delete_user_data') {
      const effectiveId = this.resolveEffectiveRecordId(op.collection, op.id);
      const { nextStored, deleted } = this.applyDelete(stored, effectiveId);
      plan = {
        nextStored,
        pendingResult: {
          ...(op.callId ? { callId: op.callId } : {}),
          tool: op.tool,
          collection: op.collection,
          ok: true,
          deleted,
          summary: deleted ? `Deleted from ${op.collection}.` : `Target not present in ${op.collection}.`,
          timestamp: now,
        },
      };
    } else {
      const effectiveId = this.resolveEffectiveRecordId(op.collection, op.id);
      const isProfileSave = op.collection === USER_DATA_PROFILE_COLLECTION;
      const rawData = op.data ?? {};
      const effectiveStored = isProfileSave ? this.normalizeProfileRecord(stored) : stored;
      const normalizedData = isProfileSave ? this.normalizeProfileRecord(rawData) : rawData;
      const effectiveData = normalizedData ?? rawData;
      const { nextStored, saved } = this.applySave(
        effectiveStored,
        effectiveData,
        effectiveId,
        op.merge ?? true,
        now,
      );
      plan = {
        nextStored,
        pendingResult: {
          ...(op.callId ? { callId: op.callId } : {}),
          tool: op.tool,
          collection: op.collection,
          ok: true,
          data: saved,
          summary: `Saved to ${op.collection}.`,
          timestamp: now,
        },
      };
    }
    return plan;
  }

  private applySave(
    stored: unknown,
    data: Record<string, unknown>,
    id: string | undefined,
    merge: boolean,
    now: number,
  ): { nextStored: Record<string, unknown>; saved: Record<string, unknown> } {
    let outcome: { nextStored: Record<string, unknown>; saved: Record<string, unknown> };
    if (id) {
      const map = this.isPlainRecord(stored) ? { ...stored } : {};
      const existing = this.isPlainRecord(map[id]) && merge ? map[id] : {};
      const saved: Record<string, unknown> = { ...existing, ...data, id, updatedAt: now };
      map[id] = saved;
      outcome = { nextStored: map, saved };
    } else {
      const existing = this.isPlainRecord(stored) && merge ? stored : {};
      const saved: Record<string, unknown> = { ...existing, ...data, updatedAt: now };
      outcome = { nextStored: saved, saved };
    }
    return outcome;
  }

  private applyDelete(
    stored: unknown,
    id?: string,
  ): { nextStored: unknown; deleted: boolean } {
    let outcome: { nextStored: unknown; deleted: boolean };
    if (id) {
      const map = this.isPlainRecord(stored) ? { ...stored } : {};
      const deleted = Object.prototype.hasOwnProperty.call(map, id);
      delete map[id];
      outcome = { nextStored: map, deleted };
    } else {
      outcome = { nextStored: null, deleted: stored !== undefined && stored !== null };
    }
    return outcome;
  }

  private buildSnapshot(
    requirementsStored: unknown,
    profileStored?: unknown,
  ): UserDataSnapshot {
    const prevProfile = this.body?.lastSnapshot?.profile ?? null;
    const nextProfile =
      profileStored === undefined ? prevProfile : this.normalizeProfileRecord(profileStored);
    return {
      requirements: this.isPlainRecord(requirementsStored) ? requirementsStored : null,
      profile: nextProfile,
      updatedAt: Date.now(),
    };
  }

  private buildStorageGotPatch(
    queue: readonly UserDataPendingOperation[],
    head: UserDataPendingOperation,
    stored: unknown,
    entries: Record<string, unknown>,
  ): Partial<UserDataBody> {
    let patch: Partial<UserDataBody>;
    if (head.isInitialHydrate) {
      const remaining = queue.slice(1);
      const profileKey = this.resolveStorageKey(USER_DATA_PROFILE_COLLECTION);
      const profileStored = Object.prototype.hasOwnProperty.call(entries, profileKey)
        ? entries[profileKey]
        : null;
      patch = {
        pendingEvent: null,
        pendingOperations: remaining,
        pendingStorageRead: remaining[0] ? this.createStorageRead(remaining[0]) : null,
        lastSnapshot: this.buildSnapshot(stored, profileStored),
      };
    } else if (head.tool === 'get_user_data' || head.tool === 'query_user_data') {
      const remaining = queue.slice(1);
      patch = {
        pendingEvent: null,
        pendingOperations: remaining,
        pendingStorageRead: remaining[0] ? this.createStorageRead(remaining[0]) : null,
        lastResult: this.buildReadResult(head, stored),
      };
    } else {
      const { nextStored, pendingResult } = this.buildWritePlan(head, stored);
      const writeHead: UserDataPendingOperation = {
        ...head,
        phase: 'write',
        pendingNextStored: nextStored,
        pendingResult,
      };
      patch = {
        pendingEvent: null,
        pendingOperations: [writeHead, ...queue.slice(1)],
        pendingStorageRead: null,
        pendingStorageWrite: this.createStorageWrite(head.storageKey, nextStored),
      };
    }
    return patch;
  }

  private buildStorageWriteCompletedPatch(
    queue: readonly UserDataPendingOperation[],
    head: UserDataPendingOperation,
  ): Partial<UserDataBody> {
    const remaining = queue.slice(1);
    const isRequirements = head.collection === USER_DATA_REQUIREMENTS_COLLECTION;
    const isProfile = head.collection === USER_DATA_PROFILE_COLLECTION;
    const prevReqs = this.body?.lastSnapshot?.requirements ?? null;
    const nextSnapshot = isRequirements
      ? this.buildSnapshot(head.pendingNextStored)
      : isProfile
        ? this.buildSnapshot(prevReqs, head.pendingNextStored)
        : undefined;
    const result = head.pendingResult ?? this.buildReadResult(head, head.pendingNextStored);
    const action = head.tool === 'delete_user_data' ? ('deleted' as const) : ('saved' as const);
    const now = Date.now();
    const collectionCheck = userDataCollectionSchema.safeParse(head.collection);
    const eventPatch = collectionCheck.success
      ? {
          lastSelfWrite: {
            collection: collectionCheck.data,
            timestamp: now,
          },
          pendingEvent: {
            eventId: `ud_evt_${now}_${++userDataTokenSequence}`,
            collection: collectionCheck.data,
            action,
            origin: 'assisted' as const,
            summary: result.summary,
            timestamp: now,
          },
        }
      : { pendingEvent: null };
    return {
      pendingOperations: remaining,
      pendingStorageWrite: null,
      pendingStorageRead: remaining[0] ? this.createStorageRead(remaining[0]) : null,
      lastResult: result,
      ...eventPatch,
      ...(nextSnapshot ? { lastSnapshot: nextSnapshot } : {}),
    };
  }

  private buildStorageFailedPatch(
    queue: readonly UserDataPendingOperation[],
    head: UserDataPendingOperation,
    message: string,
  ): Partial<UserDataBody> {
    const remaining = queue.slice(1);
    const nextRead = remaining[0] ? this.createStorageRead(remaining[0]) : null;
    let patch: Partial<UserDataBody>;
    if (head.isInitialHydrate) {
      patch = {
        pendingEvent: null,
        pendingOperations: remaining,
        pendingStorageRead: nextRead,
        pendingStorageWrite: null,
      };
    } else {
      patch = {
        pendingEvent: null,
        pendingOperations: remaining,
        pendingStorageRead: nextRead,
        pendingStorageWrite: null,
        lastError: {
          ...(head.callId ? { callId: head.callId } : {}),
          operation: head.tool,
          message,
          timestamp: Date.now(),
        },
      };
    }
    return patch;
  }

  private stripInternalSchemaFields(rawSchema: Record<string, unknown>): Record<string, unknown> {
    const { $schema: _ignored, properties: rawProps, required: rawRequired, ...rest } = rawSchema;
    const hiddenSet = new Set<string>(USER_DATA_INTERNAL_SCHEMA_FIELDS);
    const propEntries =
      rawProps && typeof rawProps === 'object' && !Array.isArray(rawProps)
        ? Object.entries(rawProps as Record<string, unknown>).filter(([key]) => !hiddenSet.has(key))
        : [];
    const filteredProps = Object.fromEntries(propEntries);
    const filteredRequired = Array.isArray(rawRequired)
      ? rawRequired.filter((field): field is string => typeof field === 'string' && !hiddenSet.has(field))
      : [];
    return {
      ...rest,
      ...(propEntries.length > 0 ? { properties: filteredProps } : {}),
      ...(filteredRequired.length > 0 ? { required: filteredRequired } : {}),
    };
  }

  private buildToolsCatalog(): Record<string, unknown> {
    const inputs = EngineUserDataUca.disposition.inputs ?? [];
    const crudPorts = inputs.filter((port) =>
      Object.prototype.hasOwnProperty.call(USER_DATA_SIGNAL_TO_TOOL, port.signal),
    );
    const tools = crudPorts.map((port) => {
      const name = USER_DATA_SIGNAL_TO_TOOL[
        port.signal as keyof typeof USER_DATA_SIGNAL_TO_TOOL
      ] as UserDataToolName;
      const rawJsonSchema = z.toJSONSchema(port.schema as z.ZodType) as Record<string, unknown>;
      const inputSchema = this.stripInternalSchemaFields(rawJsonSchema);
      const annotations = USER_DATA_TOOL_ANNOTATIONS[name];
      return {
        name,
        signal: port.signal,
        aim: port.description ?? '',
        description: port.description ?? '',
        inputSchema,
        annotations: { ...annotations },
        readOnly: (USER_DATA_READ_ONLY_TOOLS as readonly string[]).includes(name),
        persistOnCancel: (USER_DATA_PERSISTENCE_TOOLS as readonly string[]).includes(name),
        dedupeInPlan: (USER_DATA_DEDUPE_IN_PLAN_TOOLS as readonly string[]).includes(name),
        requiresConfirmation: (USER_DATA_CONFIRMATION_TOOLS as readonly string[]).includes(name),
        scopes: [...USER_DATA_TOOL_SCOPES],
        priority: 100,
      };
    });
    return {
      id: USER_DATA_UCA_ID,
      aim: USER_DATA_AIM,
      domain: 'user-data',
      executor: 'dispatcher',
      resource: 'user-data',
      tools,
    };
  }

  @onStorageChanged<Record<string, unknown>>(SignalType.CALL)
  private handleUserDataCallFromStorage(signal: Signal<Record<string, unknown>>): void {
    const patch = signal?.value ? this.buildCallDispatchPatch(signal.value) : null;
    if (patch) {
      this.updateDisposition(patch);
    }
  }

  @onDispositionPresent<UserDataStorageRead>('pendingStorageRead')
  private onStorageReadRequested(read: UserDataStorageRead): void {
    this.pulse(StorageSignalType.GET, { keys: read.keys });
  }

  @onDispositionPresent<UserDataStorageWrite>('pendingStorageWrite')
  private onStorageWriteRequested(write: UserDataStorageWrite): void {
    this.pulse(StorageSignalType.SET, { entries: write.entries });
  }

  @onDispositionPresent<UserDataResult>('lastResult')
  private onResultPresent(result: UserDataResult): void {
    this.pulse(SignalType.RESULT, result);
  }

  @onDispositionPresent<UserDataResult>('lastResult')
  private onResultSyncCommunication(result: UserDataResult): void {
    this.pulse(CommunicationSignalType.SET, {
      event: USER_DATA_STORAGE_EVENTS.USER_DATA_RESULT,
      value: result,
    });
  }

  @onDispositionPresent<UserDataSnapshot>('lastSnapshot')
  private onSnapshotPresent(snapshot: UserDataSnapshot): void {
    this.pulse(SignalType.SNAPSHOT, snapshot);
  }

  @onDispositionPresent<UserDataSnapshot>('lastSnapshot')
  private onSnapshotSyncCommunication(snapshot: UserDataSnapshot): void {
    this.pulse(CommunicationSignalType.SET, {
      event: USER_DATA_STORAGE_EVENTS.USER_DATA_SNAPSHOT,
      value: snapshot,
    });
  }

  @onDispositionPresent<UserDataEvent>('pendingEvent')
  private onEventPresent(event: UserDataEvent): void {
    this.pulse(SignalType.EVENT, event);
  }

  @onDispositionPresent<UserDataEvent>('pendingEvent')
  private onEventSyncCommunication(event: UserDataEvent): void {
    this.pulse(CommunicationSignalType.SET, {
      event: USER_DATA_STORAGE_EVENTS.EVENT,
      value: event,
    });
  }

  @onDispositionPresent<UserDataError>('lastError')
  private onErrorPresent(error: UserDataError): void {
    this.pulse(SignalType.ERROR, error);
  }

  @onDispositionPresent<UserDataError>('lastError')
  private onErrorSyncCommunication(error: UserDataError): void {
    this.pulse(CommunicationSignalType.SET, {
      event: USER_DATA_STORAGE_EVENTS.USER_DATA_ERROR,
      value: error,
    });
  }

  @onDispositionEqual<boolean>('ready', true)
  private onReadyPublishTools(): void {
    const toolsCatalog = this.buildToolsCatalog();
    this.pulse(CommunicationSignalType.SET, {
      event: USER_DATA_STORAGE_EVENTS.TOOLS,
      value: toolsCatalog,
    });
  }
}

export { EngineUserDataUca as UserDataUca };
export default EngineUserDataUca;
