export interface DeviceOption {
  deviceId: string;
  label: string;
  isDefault?: boolean;
}

export interface DeviceSelectorBody {
  containerId?: string;
  devices?: DeviceOption[];
  selectedDeviceId?: string;
  isMounted?: boolean;
  lastError?: string;
}

export interface RenderPayload {
  containerId: string;
  afterElementId?: string;
  devices: DeviceOption[];
  selectedDeviceId?: string;
}

export interface UpdatePayload {
  devices?: DeviceOption[];
  selectedDeviceId?: string;
}

export interface RemovePayload {
  containerId?: string;
}

export interface RenderedResult {
  containerId: string;
  deviceCount: number;
  selectedDeviceId?: string;
}

export interface UpdatedResult {
  deviceCount: number;
  selectedDeviceId?: string;
}

export interface RemovedResult {
  containerId: string;
}

export interface ChangePayload {
  deviceId: string;
  label?: string;
}

export interface ErrorPayload {
  error: string;
}

