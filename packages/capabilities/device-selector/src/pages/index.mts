import {
  Capability,
  onDispositionPresent,
  type Disposition,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import {
  __ID__,
  AIM,
  CHEVRON_DOWN_SVG,
  DataType,
  DEVICE_SELECTOR_CONTAINER_ID,
  DEVICE_SELECTOR_SELECT_ID,
  DEVICE_SELECTOR_STYLE_ID,
  MIC_ICON_SVG,
  SignalType,
} from '../constants.mts';
import {
  changePayloadSchema,
  deviceSelectorBodySchema,
  removePayloadSchema,
  removedResultSchema,
  renderPayloadSchema,
  renderedResultSchema,
  updatePayloadSchema,
  updatedResultSchema,
} from '../schema.mts';
import type {
  ChangePayload,
  DeviceOption,
  DeviceSelectorBody,
  RemovedResult,
  RenderPayload,
  RenderedResult,
  UpdatePayload,
  UpdatedResult,
} from '../types.mts';

const ABORT_CONTROLLERS = new WeakMap<DeviceSelector, AbortController>();
const DEVICE_SELECTOR_TIMESTAMPS = new WeakMap<DeviceSelector, number>();

export class DeviceSelector extends Capability<DeviceSelectorBody> {
  public static readonly __ID__ = __ID__;

  public static override disposition: Disposition<DeviceSelectorBody> = {
    reactTo: [
      SignalType.RENDER,
      SignalType.UPDATE,
      SignalType.REMOVE,
    ],
    aim: {
      description: AIM,
      body: {
        containerId: undefined,
        devices: [],
        selectedDeviceId: undefined,
        isMounted: false,
        pendingRendered: null,
        pendingUpdated: null,
        pendingRemoved: null,
        pendingChange: null,
      },
    },
    inputs: [
      {
        signal: SignalType.RENDER,
        type: DataType.RENDER_PAYLOAD,
        schema: renderPayloadSchema,
        description: 'Renderizar el selector de dispositivos conforme a Material Design 3',
        handler: DeviceSelector.prototype.handleRender,
      },
      {
        signal: SignalType.UPDATE,
        type: DataType.UPDATE_PAYLOAD,
        schema: updatePayloadSchema,
        description: 'Actualizar la lista de dispositivos o dispositivo seleccionado',
        handler: DeviceSelector.prototype.handleUpdate,
      },
      {
        signal: SignalType.REMOVE,
        type: DataType.REMOVE_PAYLOAD,
        schema: removePayloadSchema,
        description: 'Eliminar el selector de dispositivos del DOM',
        handler: DeviceSelector.prototype.handleRemove,
      },
    ],
    outputs: [
      {
        signal: SignalType.RENDERED,
        type: DataType.RENDERED_RESULT,
        schema: renderedResultSchema,
        description: 'Confirmación de selector renderizado en el DOM',
      },
      {
        signal: SignalType.UPDATED,
        type: DataType.UPDATED_RESULT,
        schema: updatedResultSchema,
        description: 'Confirmación de selector actualizado en el DOM',
      },
      {
        signal: SignalType.REMOVED,
        type: DataType.REMOVED_RESULT,
        schema: removedResultSchema,
        description: 'Confirmación de selector eliminado del DOM',
      },
      {
        signal: SignalType.CHANGE,
        type: DataType.CHANGE_PAYLOAD,
        schema: changePayloadSchema,
        description: 'Evento de selección de nuevo dispositivo por el usuario',
      },
    ],
  };

  public constructor(id: string = __ID__) {
    super(id);
  }

  protected override onDenervated(): void {
    ABORT_CONTROLLERS.get(this)?.abort();
    ABORT_CONTROLLERS.delete(this);
    DEVICE_SELECTOR_TIMESTAMPS.delete(this);
  }

  public handleRender(signal: Signal): void {
    const payload = signal.value as RenderPayload;
    const containerId = payload?.containerId ?? 'app';
    const devices = payload?.devices ?? [];
    const afterElementId = payload?.afterElementId;
    const selectedDeviceId = payload?.selectedDeviceId ?? devices.find((d) => d.isDefault)?.deviceId ?? devices[0]?.deviceId;

    this.ensureStylesMounted();
    this.mountDom(containerId, afterElementId, devices, selectedDeviceId);

    const cleared = this.buildClearedOutputSlotsPatch();
    const timestamp = this.nextUniqueTimestamp();
    this.updateDisposition({
      ...cleared,
      containerId,
      devices,
      selectedDeviceId,
      isMounted: true,
      pendingRendered: {
        containerId,
        deviceCount: devices.length,
        selectedDeviceId,
        timestamp,
      },
    });
  }

  public handleUpdate(signal: Signal): void {
    const payload = signal.value as UpdatePayload;
    const currentDevices = this.body?.devices ?? [];
    const nextDevices = payload?.devices ?? currentDevices;
    const nextSelected = payload?.selectedDeviceId ?? this.body?.selectedDeviceId;

    this.updateOptionsInDom(nextDevices, nextSelected);

    const cleared = this.buildClearedOutputSlotsPatch();
    const timestamp = this.nextUniqueTimestamp();
    this.updateDisposition({
      ...cleared,
      devices: nextDevices,
      selectedDeviceId: nextSelected,
      pendingUpdated: {
        deviceCount: nextDevices.length,
        selectedDeviceId: nextSelected,
        timestamp,
      },
    });
  }

  public handleRemove(_signal: Signal): void {
    ABORT_CONTROLLERS.get(this)?.abort();
    ABORT_CONTROLLERS.delete(this);

    if (typeof document !== 'undefined') {
      const el = document.getElementById(DEVICE_SELECTOR_CONTAINER_ID);
      el?.remove();
    }

    const cleared = this.buildClearedOutputSlotsPatch();
    const timestamp = this.nextUniqueTimestamp();
    const containerId = this.body?.containerId ?? '';
    this.updateDisposition({
      ...cleared,
      isMounted: false,
      pendingRemoved: { containerId, timestamp },
    });
  }

  private nextUniqueTimestamp(): number {
    const now = Date.now();
    const prev = DEVICE_SELECTOR_TIMESTAMPS.get(this) ?? 0;
    const next = now > prev ? now : prev + 1;
    DEVICE_SELECTOR_TIMESTAMPS.set(this, next);
    return next;
  }

  private buildClearedOutputSlotsPatch(): Partial<DeviceSelectorBody> {
    return {
      pendingRendered: null,
      pendingUpdated: null,
      pendingRemoved: null,
      pendingChange: null,
    };
  }

  private ensureStylesMounted(): void {
    if (typeof document !== 'undefined' && !document.getElementById(DEVICE_SELECTOR_STYLE_ID)) {
      const style = document.createElement('style');
      style.id = DEVICE_SELECTOR_STYLE_ID;
      style.textContent = `
      .nhiko-device-selector-wrap {
        width: 100%;
        display: flex;
        flex-direction: column;
        align-items: stretch;
        gap: 6px;
        margin: 12px 0 16px 0;
        box-sizing: border-box;
      }
      .nhiko-device-selector-label {
        font-size: 12px;
        font-weight: 600;
        color: rgba(20, 33, 61, 0.7);
        display: flex;
        align-items: center;
        gap: 6px;
        letter-spacing: 0.02em;
        text-transform: uppercase;
      }
      .nhiko-device-selector-box {
        position: relative;
        width: 100%;
        display: flex;
        align-items: center;
      }
      .nhiko-device-selector-select {
        width: 100%;
        appearance: none;
        -webkit-appearance: none;
        background: #FAF8F5;
        border: 1.5px solid rgba(20, 33, 61, 0.15);
        border-radius: 12px;
        padding: 10px 38px 10px 14px;
        font-size: 13px;
        font-weight: 500;
        color: #14213D;
        font-family: inherit;
        cursor: pointer;
        outline: none;
        box-shadow: 0 1px 2px rgba(20, 33, 61, 0.04);
        transition: border-color 0.2s cubic-bezier(0.2, 0, 0, 1), box-shadow 0.2s cubic-bezier(0.2, 0, 0, 1), background-color 0.2s;
        box-sizing: border-box;
      }
      .nhiko-device-selector-select:hover {
        border-color: rgba(20, 33, 61, 0.35);
        background: #FFFFFF;
      }
      .nhiko-device-selector-select:focus {
        border-color: #C89B5E;
        background: #FFFFFF;
        box-shadow: 0 0 0 3px rgba(200, 155, 94, 0.2);
      }
      .nhiko-device-selector-arrow {
        position: absolute;
        right: 12px;
        top: 50%;
        transform: translateY(-50%);
        pointer-events: none;
        color: #14213D;
        opacity: 0.6;
        display: flex;
        align-items: center;
        justify-content: center;
      }
    `;
      document.head.appendChild(style);
    }
  }

  private insertDeviceSelectorIntoTarget(
    targetContainer: HTMLElement,
    container: HTMLDivElement,
    afterElementId?: string,
  ): void {
    const afterEl = afterElementId ? document.getElementById(afterElementId) : null;
    if (afterEl && afterEl.nextSibling) {
      targetContainer.insertBefore(container, afterEl.nextSibling);
    } else {
      targetContainer.appendChild(container);
    }
  }

  private mountDom(
    containerId: string,
    afterElementId?: string,
    devices: DeviceOption[] = [],
    selectedDeviceId?: string,
  ): void {
    if (typeof document !== 'undefined') {
      this.renderDeviceSelectorInDom(containerId, afterElementId, devices, selectedDeviceId);
    }
  }

  private renderDeviceSelectorInDom(
    containerId: string,
    afterElementId?: string,
    devices: DeviceOption[] = [],
    selectedDeviceId?: string,
  ): void {
    const existing = document.getElementById(DEVICE_SELECTOR_CONTAINER_ID);
    if (existing) {
      existing.remove();
    }

    const container = document.createElement('div');
    container.id = DEVICE_SELECTOR_CONTAINER_ID;
    container.className = 'nhiko-device-selector-wrap';

    const label = document.createElement('label');
    label.htmlFor = DEVICE_SELECTOR_SELECT_ID;
    label.className = 'nhiko-device-selector-label';
    label.innerHTML = `${MIC_ICON_SVG}<span>Micrófono de entrada</span>`;
    container.appendChild(label);

    const box = document.createElement('div');
    box.className = 'nhiko-device-selector-box';

    const select = document.createElement('select');
    select.id = DEVICE_SELECTOR_SELECT_ID;
    select.className = 'nhiko-device-selector-select';

    this.populateSelectOptions(select, devices, selectedDeviceId);

    ABORT_CONTROLLERS.get(this)?.abort();
    const controller = new AbortController();
    ABORT_CONTROLLERS.set(this, controller);

    select.addEventListener(
      'change',
      () => {
        const value = select.value;
        const text = select.options[select.selectedIndex]?.text;
        const cleared = this.buildClearedOutputSlotsPatch();
        const timestamp = this.nextUniqueTimestamp();
        this.updateDisposition({
          ...cleared,
          selectedDeviceId: value,
          pendingChange: { deviceId: value, label: text, timestamp },
        });
      },
      { signal: controller.signal },
    );

    const arrow = document.createElement('div');
    arrow.className = 'nhiko-device-selector-arrow';
    arrow.innerHTML = CHEVRON_DOWN_SVG;

    box.appendChild(select);
    box.appendChild(arrow);
    container.appendChild(box);

    const targetContainer = document.getElementById(containerId);
    if (targetContainer) {
      this.insertDeviceSelectorIntoTarget(targetContainer, container, afterElementId);
    }
  }

  private updateOptionsInDom(devices: DeviceOption[], selectedDeviceId?: string): void {
    const select =
      typeof document !== 'undefined'
        ? (document.getElementById(DEVICE_SELECTOR_SELECT_ID) as HTMLSelectElement | null)
        : null;
    if (select) {
      this.populateSelectOptions(select, devices, selectedDeviceId);
    }
  }

  private populateSelectOptions(
    select: HTMLSelectElement,
    devices: DeviceOption[],
    selectedDeviceId?: string,
  ): void {
    select.innerHTML = '';

    if (devices.length === 0) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = 'Ningún micrófono detectado';
      select.appendChild(opt);
    } else {
      devices.forEach((device, index) => {
        const opt = document.createElement('option');
        opt.value = device.deviceId;
        opt.textContent = device.label || `Micrófono ${index + 1}`;
        if (
          (selectedDeviceId && device.deviceId === selectedDeviceId) ||
          (!selectedDeviceId && (device.isDefault || index === 0))
        ) {
          opt.selected = true;
        }
        select.appendChild(opt);
      });
    }
  }

  @onDispositionPresent<RenderedResult>('pendingRendered')
  private onDeviceSelectorMounted(result: RenderedResult): void {
    this.pulse(SignalType.RENDERED, result);
  }

  @onDispositionPresent<UpdatedResult>('pendingUpdated')
  private onDeviceSelectorUpdated(result: UpdatedResult): void {
    this.pulse(SignalType.UPDATED, result);
  }

  @onDispositionPresent<RemovedResult>('pendingRemoved')
  private onDeviceSelectorRemoved(result: RemovedResult): void {
    this.pulse(SignalType.REMOVED, result);
  }

  @onDispositionPresent<ChangePayload>('pendingChange')
  private onDeviceSelectionChanged(payload: ChangePayload): void {
    this.pulse(SignalType.CHANGE, payload);
  }
}

