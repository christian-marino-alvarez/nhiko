import { Capability, type Disposition, type Signal } from '@christian-marino-alvarez/uca-core';
import { z } from 'zod';
import { CAPABILITY_ID, DataType, SignalType } from './constants.mts';
import {
  browserWindowSchema,
  createWindowSchema,
  DEFAULT_WINDOWS_BODY,
  getAllWindowsSchema,
  getCurrentWindowSchema,
  getWindowSchema,
  removeWindowSchema,
  updateWindowSchema,
  windowRemovedResultSchema,
  windowsErrorSchema,
} from './schema.mts';
import type {
  CreateWindowPayload,
  GetAllWindowsPayload,
  GetCurrentWindowPayload,
  GetWindowPayload,
  RemoveWindowPayload,
  UpdateWindowPayload,
  WindowsBody,
} from './types.mts';

export abstract class WindowsCapability extends Capability<WindowsBody> {
  public constructor(id: string = CAPABILITY_ID) {
    super(id);
  }

  public static override disposition: Disposition<WindowsBody> = {
    aim: {
      description: 'Facade reactivo de la API chrome.windows para consulta, gestión y observación de ventanas del navegador',
      body: DEFAULT_WINDOWS_BODY,
    },
    reactTo: [
      SignalType.GET,
      SignalType.GET_CURRENT,
      SignalType.GET_ALL,
      SignalType.CREATE,
      SignalType.UPDATE,
      SignalType.REMOVE,
    ],
    inputs: [
      {
        signal: SignalType.GET,
        type: DataType.GET_PAYLOAD,
        schema: getWindowSchema,
        description: 'Obtener una ventana por windowId mediante chrome.windows.get',
        handler: WindowsCapability.prototype.dispatchGet as any,
      },
      {
        signal: SignalType.GET_CURRENT,
        type: DataType.GET_CURRENT_PAYLOAD,
        schema: getCurrentWindowSchema,
        description: 'Obtener la ventana actual mediante chrome.windows.getCurrent',
        handler: WindowsCapability.prototype.dispatchGetCurrent as any,
      },
      {
        signal: SignalType.GET_ALL,
        type: DataType.GET_ALL_PAYLOAD,
        schema: getAllWindowsSchema,
        description: 'Listar todas las ventanas abiertas mediante chrome.windows.getAll',
        handler: WindowsCapability.prototype.dispatchGetAll as any,
      },
      {
        signal: SignalType.CREATE,
        type: DataType.CREATE_PAYLOAD,
        schema: createWindowSchema,
        description: 'Crear una nueva ventana mediante chrome.windows.create',
        handler: WindowsCapability.prototype.dispatchCreate as any,
      },
      {
        signal: SignalType.UPDATE,
        type: DataType.UPDATE_PAYLOAD,
        schema: updateWindowSchema,
        description: 'Actualizar estado o foco de una ventana mediante chrome.windows.update',
        handler: WindowsCapability.prototype.dispatchUpdate as any,
      },
      {
        signal: SignalType.REMOVE,
        type: DataType.REMOVE_PAYLOAD,
        schema: removeWindowSchema,
        description: 'Cerrar una ventana mediante chrome.windows.remove',
        handler: WindowsCapability.prototype.dispatchRemove as any,
      },
    ],
    outputs: [
      { signal: SignalType.GOT, type: DataType.WINDOW_RESULT, schema: browserWindowSchema, description: 'Ventana obtenida' },
      { signal: SignalType.CURRENT, type: DataType.WINDOW_RESULT, schema: browserWindowSchema, description: 'Ventana actual' },
      { signal: SignalType.ALL, type: DataType.WINDOWS_LIST_RESULT, schema: z.array(browserWindowSchema), description: 'Listado de ventanas abiertas' },
      { signal: SignalType.CREATED, type: DataType.WINDOW_RESULT, schema: browserWindowSchema.nullable(), description: 'Ventana creada' },
      { signal: SignalType.UPDATED, type: DataType.WINDOW_RESULT, schema: browserWindowSchema, description: 'Ventana actualizada' },
      { signal: SignalType.REMOVED, type: DataType.REMOVED_RESULT, schema: windowRemovedResultSchema, description: 'Ventana cerrada' },
      { signal: SignalType.ERROR, type: DataType.ERROR_RESULT, schema: windowsErrorSchema, description: 'Error en operación de ventanas' },
      { signal: SignalType.ON_CREATED, type: DataType.WINDOW_RESULT, schema: browserWindowSchema, description: 'Evento chrome.windows.onCreated' },
      { signal: SignalType.ON_REMOVED, type: DataType.WINDOW_ID_RESULT, schema: windowRemovedResultSchema, description: 'Evento chrome.windows.onRemoved' },
      { signal: SignalType.ON_FOCUS_CHANGED, type: DataType.WINDOW_ID_RESULT, schema: windowRemovedResultSchema, description: 'Evento chrome.windows.onFocusChanged' },
    ],
  };

  private dispatchGet(signal: Signal<GetWindowPayload>): Promise<void> | void {
    return this.handleGet(signal);
  }

  private dispatchGetCurrent(signal: Signal<GetCurrentWindowPayload>): Promise<void> | void {
    return this.handleGetCurrent(signal);
  }

  private dispatchGetAll(signal: Signal<GetAllWindowsPayload>): Promise<void> | void {
    return this.handleGetAll(signal);
  }

  private dispatchCreate(signal: Signal<CreateWindowPayload>): Promise<void> | void {
    return this.handleCreate(signal);
  }

  private dispatchUpdate(signal: Signal<UpdateWindowPayload>): Promise<void> | void {
    return this.handleUpdate(signal);
  }

  private dispatchRemove(signal: Signal<RemoveWindowPayload>): Promise<void> | void {
    return this.handleRemove(signal);
  }

  protected abstract handleGet(signal: Signal<GetWindowPayload>): Promise<void> | void;
  protected abstract handleGetCurrent(signal: Signal<GetCurrentWindowPayload>): Promise<void> | void;
  protected abstract handleGetAll(signal: Signal<GetAllWindowsPayload>): Promise<void> | void;
  protected abstract handleCreate(signal: Signal<CreateWindowPayload>): Promise<void> | void;
  protected abstract handleUpdate(signal: Signal<UpdateWindowPayload>): Promise<void> | void;
  protected abstract handleRemove(signal: Signal<RemoveWindowPayload>): Promise<void> | void;
}
