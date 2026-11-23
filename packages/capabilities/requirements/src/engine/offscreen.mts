import {
  Capability,
  type Disposition,
  type Signal,
  onDispositionChanged,
} from '@christian-marino-alvarez/uca-core';
import {
  __ID__,
  AIM,
  DataType,
  DEFAULT_REQUIREMENTS_BODY,
  SignalType,
} from '../constants.mjs';
import {
  buildSaveRequirementsCallPayload,
  computeRequirementsSearchSignature,
  requirementsMarkSearchedPayloadSchema,
  requirementsSyncPayloadSchema,
} from '../schema.mjs';
import type { RequirementsBody } from '../types.mjs';

/**
 * Capability OffscreenRequirements (`@nhiko/capability-requirements/engine/offscreen`).
 * Custodies normalized housing requirements state, search signatures, and WebMCP persistence payloads.
 */
export class OffscreenRequirements extends Capability<RequirementsBody> {
  static readonly __ID__ = __ID__;
  static readonly AIM = AIM;

  static override disposition: Disposition<RequirementsBody> = {
    aim: {
      description: AIM,
      body: { ...DEFAULT_REQUIREMENTS_BODY },
    },
    reactTo: [SignalType.SYNC, SignalType.MARK_SEARCHED, SignalType.RESET],
    inputs: [
      {
        signal: SignalType.SYNC,
        type: DataType.SYNC_PAYLOAD,
        schema: requirementsSyncPayloadSchema,
        description: 'Synchronize reconciled housing requirements and build save_requirements call payload',
        handler: OffscreenRequirements.prototype.handleSync,
      },
      {
        signal: SignalType.MARK_SEARCHED,
        type: DataType.MARK_SEARCHED_PAYLOAD,
        schema: requirementsMarkSearchedPayloadSchema,
        description: 'Record the last executed search signature for fresh-search detection',
        handler: OffscreenRequirements.prototype.handleMarkSearched,
      },
      {
        signal: SignalType.RESET,
        type: DataType.BODY,
        description: 'Reset housing requirements state and search signature',
        handler: OffscreenRequirements.prototype.handleReset,
      },
    ],
    outputs: [
      {
        signal: SignalType.UPDATED,
        type: DataType.UPDATED_RESULT,
        description: 'Emits synchronized requirements, searchSignature, and saveCallPayload',
      },
      {
        signal: SignalType.SEARCH_MARKED,
        type: DataType.SEARCH_MARKED_RESULT,
        description: 'Confirms updated lastExecutedSearchSignature',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR_RESULT,
        description: 'Emits validation errors for requirements payloads',
      },
    ],
  };

  public constructor(id: string = OffscreenRequirements.__ID__) {
    super(id);
  }

  private handleSync(signal: Signal): void {
    const parsed = requirementsSyncPayloadSchema.safeParse(signal.value);
    if (parsed.success) {
      const requirements = parsed.data.requirements;
      const searchSignature = computeRequirementsSearchSignature(requirements);
      const shouldEmitSave = parsed.data.emitSaveCall !== false;
      this.updateDisposition({
        latestRequirements: requirements,
        pendingUpdatedResult: {
          requirements,
          searchSignature,
          ...(shouldEmitSave
            ? { saveCallPayload: buildSaveRequirementsCallPayload(requirements) }
            : {}),
        },
        updatedEventId: (this.body?.updatedEventId ?? 0) + 1,
      });
    } else {
      this.updateDisposition({
        lastError: {
          operation: 'sync',
          message: parsed.error.message,
        },
        errorEventId: (this.body?.errorEventId ?? 0) + 1,
      });
    }
  }

  private handleMarkSearched(signal: Signal): void {
    const parsed = requirementsMarkSearchedPayloadSchema.safeParse(signal.value ?? {});
    if (parsed.success) {
      const signature =
        parsed.data.signature !== undefined
          ? parsed.data.signature
          : computeRequirementsSearchSignature(
              parsed.data.requirements ?? this.body?.latestRequirements,
            );
      this.updateDisposition({
        lastExecutedSearchSignature: signature ?? this.body?.lastExecutedSearchSignature ?? null,
        searchMarkedEventId: (this.body?.searchMarkedEventId ?? 0) + 1,
      });
    } else {
      this.updateDisposition({
        lastError: {
          operation: 'mark-searched',
          message: parsed.error.message,
        },
        errorEventId: (this.body?.errorEventId ?? 0) + 1,
      });
    }
  }

  private handleReset(_signal: Signal): void {
    this.updateDisposition({
      ...DEFAULT_REQUIREMENTS_BODY,
      latestRequirements: undefined,
      pendingUpdatedResult: undefined,
    });
  }

  @onDispositionChanged<number>('updatedEventId')
  private onUpdatedEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.pendingUpdatedResult) {
      this.pulse(SignalType.UPDATED, this.body.pendingUpdatedResult);
    }
  }

  @onDispositionChanged<number>('searchMarkedEventId')
  private onSearchMarkedEventIdChanged(eventId?: number): void {
    if (eventId) {
      this.pulse(SignalType.SEARCH_MARKED, {
        lastExecutedSearchSignature: this.body?.lastExecutedSearchSignature ?? null,
      });
    }
  }

  @onDispositionChanged<number>('errorEventId')
  private onErrorEventIdChanged(eventId?: number): void {
    if (eventId && this.body?.lastError) {
      this.pulse(SignalType.ERROR, this.body.lastError);
    }
  }
}

export default OffscreenRequirements;
