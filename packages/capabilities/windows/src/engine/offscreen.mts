import type { Signal } from '@christian-marino-alvarez/uca-core';
import { WindowsCapability } from '../base.mts';
import { OFFSCREEN_CAPABILITY_ID, SignalType } from '../constants.mts';
import type {
  CreateWindowPayload,
  GetAllWindowsPayload,
  GetCurrentWindowPayload,
  GetWindowPayload,
  RemoveWindowPayload,
  UpdateWindowPayload,
} from '../types.mts';

export class OffscreenWindows extends WindowsCapability {
  public override readonly id: string = OFFSCREEN_CAPABILITY_ID;

  protected override handleGet(_signal: Signal<GetWindowPayload>): void {
    this.pulse(SignalType.ERROR, { operation: 'get', message: 'chrome.windows no disponible en Offscreen' });
  }

  protected override handleGetCurrent(_signal: Signal<GetCurrentWindowPayload>): void {
    this.pulse(SignalType.ERROR, { operation: 'get-current', message: 'chrome.windows no disponible en Offscreen' });
  }

  protected override handleGetAll(_signal: Signal<GetAllWindowsPayload>): void {
    this.pulse(SignalType.ERROR, { operation: 'get-all', message: 'chrome.windows no disponible en Offscreen' });
  }

  protected override handleCreate(_signal: Signal<CreateWindowPayload>): void {
    this.pulse(SignalType.ERROR, { operation: 'create', message: 'chrome.windows no disponible en Offscreen' });
  }

  protected override handleUpdate(_signal: Signal<UpdateWindowPayload>): void {
    this.pulse(SignalType.ERROR, { operation: 'update', message: 'chrome.windows no disponible en Offscreen' });
  }

  protected override handleRemove(_signal: Signal<RemoveWindowPayload>): void {
    this.pulse(SignalType.ERROR, { operation: 'remove', message: 'chrome.windows no disponible en Offscreen' });
  }
}

export default OffscreenWindows;
