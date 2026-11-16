import { Uca, type Disposition, type Signal } from '@christian-marino-alvarez/uca-core';
import {
  NAVIGATION_UCA_ID,
  DEFAULT_NAVIGATION_BODY,
} from './constants.mts';
import {
  SignalType,
  DataType,
  type NavigationBody,
  type NavigationNavigatePayload,
  type NavigationSearchPayload,
  type NavigationBackPayload,
  type NavigationForwardPayload,
  type NavigationReloadPayload,
  type NavigationOpenPayload,
  type NavigationClosePayload,
  type NavigationFocusPayload,
  type NavigationDuplicatePayload,
  type NavigationMovePayload,
  type NavigationGroupPayload,
  type NavigationUngroupPayload,
  type NavigationDiscardPayload,
  type NavigationGetSessionPayload,
  type NavigationGetDomPayload,
  type NavigationGetTabsPayload,
  type NavigationGetWindowsPayload,
  type NavigationGetHistoryPayload,
  type NavigationClearHistoryPayload,
} from './types.mts';
import {
  navigationNavigateSchema,
  navigationSearchSchema,
  navigationBackSchema,
  navigationForwardSchema,
  navigationReloadSchema,
  navigationOpenSchema,
  navigationCloseSchema,
  navigationFocusSchema,
  navigationDuplicateSchema,
  navigationMoveSchema,
  navigationGroupSchema,
  navigationUngroupSchema,
  navigationDiscardSchema,
  navigationGetSessionSchema,
  navigationGetDomSchema,
  navigationGetTabsSchema,
  navigationGetWindowsSchema,
  navigationGetHistorySchema,
  navigationClearHistorySchema,
  navigationChangedSchema,
  navigationNavigatedSchema,
  navigationLoadedSchema,
  navigationRecordedSchema,
  navigationSessionSchema,
  navigationTabsResultSchema,
  navigationHistorySchema,
  navigationHistoryClearedSchema,
  navigationOpenedSchema,
  navigationClosedSchema,
  navigationFocusedSchema,
  navigationReloadedSchema,
  navigationErrorSchema,
} from './schema.mts';

export abstract class BaseNavigationUca extends Uca<NavigationBody> {
  public static readonly __ID__: string = NAVIGATION_UCA_ID;
  public static override purpose: string =
    'Ejecutor determinista del dominio de navegación del navegador y custodio del objeto de sesión de navegación';

  public static override disposition: Disposition<NavigationBody> = {
    aim: {
      description: BaseNavigationUca.purpose,
      body: DEFAULT_NAVIGATION_BODY,
    },
    reactTo: [
      SignalType.NAVIGATE,
      SignalType.SEARCH,
      SignalType.BACK,
      SignalType.FORWARD,
      SignalType.RELOAD,
      SignalType.OPEN,
      SignalType.CLOSE,
      SignalType.FOCUS,
      SignalType.DUPLICATE,
      SignalType.MOVE,
      SignalType.GROUP,
      SignalType.UNGROUP,
      SignalType.DISCARD,
      SignalType.GET_SESSION,
      SignalType.GET_DOM,
      SignalType.GET_TABS,
      SignalType.GET_WINDOWS,
      SignalType.GET_HISTORY,
      SignalType.CLEAR_HISTORY,
      SignalType.CALL,
    ],
    inputs: [
      {
        signal: SignalType.NAVIGATE,
        type: DataType.NAVIGATE_PAYLOAD,
        schema: navigationNavigateSchema,
        handler: BaseNavigationUca.prototype.handleNavigate as any,
        description: 'Cargar una URL o portal en la pestaña web de trabajo o en nueva pestaña',
      },
      {
        signal: SignalType.SEARCH,
        type: DataType.SEARCH_PAYLOAD,
        schema: navigationSearchSchema,
        handler: BaseNavigationUca.prototype.handleSearch as any,
        description: 'Buscar en la web combinando consulta, localidad y portal',
      },
      {
        signal: SignalType.BACK,
        type: DataType.BACK_PAYLOAD,
        schema: navigationBackSchema,
        handler: BaseNavigationUca.prototype.handleBack as any,
        description: 'Retroceder en el historial de la pestaña',
      },
      {
        signal: SignalType.FORWARD,
        type: DataType.FORWARD_PAYLOAD,
        schema: navigationForwardSchema,
        handler: BaseNavigationUca.prototype.handleForward as any,
        description: 'Avanzar en el historial de la pestaña',
      },
      {
        signal: SignalType.RELOAD,
        type: DataType.RELOAD_PAYLOAD,
        schema: navigationReloadSchema,
        handler: BaseNavigationUca.prototype.handleReload as any,
        description: 'Recargar la pestaña web activa',
      },
      {
        signal: SignalType.OPEN,
        type: DataType.OPEN_PAYLOAD,
        schema: navigationOpenSchema,
        handler: BaseNavigationUca.prototype.handleOpen as any,
        description: 'Abrir nueva pestaña o enfocar existente',
      },
      {
        signal: SignalType.CLOSE,
        type: DataType.CLOSE_PAYLOAD,
        schema: navigationCloseSchema,
        handler: BaseNavigationUca.prototype.handleClose as any,
        description: 'Cerrar pestaña por ID, coincidencia o activa',
      },
      {
        signal: SignalType.FOCUS,
        type: DataType.FOCUS_PAYLOAD,
        schema: navigationFocusSchema,
        handler: BaseNavigationUca.prototype.handleFocus as any,
        description: 'Enfocar pestaña o ventana abierta',
      },
      {
        signal: SignalType.DUPLICATE,
        type: DataType.DUPLICATE_PAYLOAD,
        schema: navigationDuplicateSchema,
        handler: BaseNavigationUca.prototype.handleDuplicate as any,
        description: 'Duplicar pestaña activa o indicada',
      },
      {
        signal: SignalType.MOVE,
        type: DataType.MOVE_PAYLOAD,
        schema: navigationMoveSchema,
        handler: BaseNavigationUca.prototype.handleMove as any,
        description: 'Mover o reordenar pestaña',
      },
      {
        signal: SignalType.GROUP,
        type: DataType.GROUP_PAYLOAD,
        schema: navigationGroupSchema,
        handler: BaseNavigationUca.prototype.handleGroup as any,
        description: 'Agrupar pestañas relacionadas',
      },
      {
        signal: SignalType.UNGROUP,
        type: DataType.UNGROUP_PAYLOAD,
        schema: navigationUngroupSchema,
        handler: BaseNavigationUca.prototype.handleUngroup as any,
        description: 'Desagrupar pestañas',
      },
      {
        signal: SignalType.DISCARD,
        type: DataType.DISCARD_PAYLOAD,
        schema: navigationDiscardSchema,
        handler: BaseNavigationUca.prototype.handleDiscard as any,
        description: 'Hibernar pestaña inactiva',
      },
      {
        signal: SignalType.GET_SESSION,
        type: DataType.GET_SESSION_PAYLOAD,
        schema: navigationGetSessionSchema,
        handler: BaseNavigationUca.prototype.handleGetSession as any,
        description: 'Consultar el objeto actual de sesión de navegación',
      },
      {
        signal: SignalType.GET_DOM,
        type: DataType.GET_DOM_PAYLOAD,
        schema: navigationGetDomSchema,
        handler: BaseNavigationUca.prototype.handleGetDom as any,
        description: 'Compatibilidad para petición de lectura DOM delegada a Actions',
      },
      {
        signal: SignalType.GET_TABS,
        type: DataType.GET_TABS_PAYLOAD,
        schema: navigationGetTabsSchema,
        handler: BaseNavigationUca.prototype.handleGetTabs as any,
        description: 'Consultar listado filtrado de pestañas web abiertas',
      },
      {
        signal: SignalType.GET_WINDOWS,
        type: DataType.GET_WINDOWS_PAYLOAD,
        schema: navigationGetWindowsSchema,
        handler: BaseNavigationUca.prototype.handleGetWindows as any,
        description: 'Consultar ventanas abiertas del navegador',
      },
      {
        signal: SignalType.GET_HISTORY,
        type: DataType.GET_HISTORY_PAYLOAD,
        schema: navigationGetHistorySchema,
        handler: BaseNavigationUca.prototype.handleGetHistory as any,
        description: 'Consultar historial reciente de navegación',
      },
      {
        signal: SignalType.CLEAR_HISTORY,
        type: DataType.CLEAR_HISTORY_PAYLOAD,
        schema: navigationClearHistorySchema,
        handler: BaseNavigationUca.prototype.handleClearHistory as any,
        description: 'Limpiar historial persistido de navegación',
      },
      {
        signal: SignalType.CALL,
        type: DataType.CALL_PAYLOAD,
        handler: BaseNavigationUca.prototype.handleToolCall as any,
        description: 'Ejecutar herramienta canónica del dominio navigation',
      },
    ],
    outputs: [
      {
        signal: SignalType.CHANGED,
        type: DataType.CHANGED_EVENT,
        schema: navigationChangedSchema,
        description: 'Evento ligero invariante de navegación completada (status complete)',
      },
      {
        signal: SignalType.NAVIGATED,
        type: DataType.NAVIGATED_RESULT,
        schema: navigationNavigatedSchema,
        description: 'Confirmación de inicio de navegación',
      },
      {
        signal: SignalType.LOADED,
        type: DataType.LOADED_RESULT,
        schema: navigationLoadedSchema,
        description: 'Notificación de carga completa de página',
      },
      {
        signal: SignalType.RECORDED,
        type: DataType.RECORDED_EVENT,
        schema: navigationRecordedSchema,
        description: 'Nueva entrada registrada en el historial de navegación',
      },
      {
        signal: SignalType.SESSION,
        type: DataType.SESSION_RESULT,
        schema: navigationSessionSchema,
        description: 'Snapshot reactivo del objeto de sesión de navegación',
      },
      {
        signal: SignalType.TABS,
        type: DataType.TABS_RESULT,
        schema: navigationTabsResultSchema,
        description: 'Listado filtrado de pestañas abiertas',
      },
      {
        signal: SignalType.HISTORY,
        type: DataType.HISTORY_RESULT,
        schema: navigationHistorySchema,
        description: 'Listado de entradas del historial de navegación',
      },
      {
        signal: SignalType.HISTORY_CLEARED,
        type: DataType.HISTORY_CLEARED_RESULT,
        schema: navigationHistoryClearedSchema,
        description: 'Confirmación de limpieza del historial',
      },
      {
        signal: SignalType.OPENED,
        type: DataType.OPENED_RESULT,
        schema: navigationOpenedSchema,
        description: 'Confirmación de apertura de pestaña',
      },
      {
        signal: SignalType.CLOSED,
        type: DataType.CLOSED_RESULT,
        schema: navigationClosedSchema,
        description: 'Confirmación de cierre de pestaña',
      },
      {
        signal: SignalType.FOCUSED,
        type: DataType.FOCUSED_RESULT,
        schema: navigationFocusedSchema,
        description: 'Confirmación de foco sobre pestaña o ventana',
      },
      {
        signal: SignalType.RELOADED,
        type: DataType.RELOADED_RESULT,
        schema: navigationReloadedSchema,
        description: 'Confirmación de recarga de pestaña',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR_EVENT,
        schema: navigationErrorSchema,
        description: 'Error ocurrido durante una operación de navegación',
      },
    ],
  };

  public constructor(id: string = NAVIGATION_UCA_ID) {
    super(id);
  }

  public abstract handleNavigate(signal: Signal<NavigationNavigatePayload>): Promise<void>;
  public abstract handleSearch(signal: Signal<NavigationSearchPayload>): Promise<void>;
  public abstract handleBack(signal: Signal<NavigationBackPayload>): Promise<void>;
  public abstract handleForward(signal: Signal<NavigationForwardPayload>): Promise<void>;
  public abstract handleReload(signal: Signal<NavigationReloadPayload>): Promise<void>;
  public abstract handleOpen(signal: Signal<NavigationOpenPayload>): Promise<void>;
  public abstract handleClose(signal: Signal<NavigationClosePayload>): Promise<void>;
  public abstract handleFocus(signal: Signal<NavigationFocusPayload>): Promise<void>;
  public async handleDuplicate(_signal: Signal<NavigationDuplicatePayload>): Promise<void> {}
  public async handleMove(_signal: Signal<NavigationMovePayload>): Promise<void> {}
  public async handleGroup(_signal: Signal<NavigationGroupPayload>): Promise<void> {}
  public async handleUngroup(_signal: Signal<NavigationUngroupPayload>): Promise<void> {}
  public async handleDiscard(_signal: Signal<NavigationDiscardPayload>): Promise<void> {}
  public abstract handleGetSession(signal: Signal<NavigationGetSessionPayload>): Promise<void>;
  public async handleGetDom(_signal: Signal<NavigationGetDomPayload>): Promise<void> {}
  public async handleGetTabs(_signal: Signal<NavigationGetTabsPayload>): Promise<void> {}
  public async handleGetWindows(_signal: Signal<NavigationGetWindowsPayload>): Promise<void> {}
  public abstract handleGetHistory(signal: Signal<NavigationGetHistoryPayload>): Promise<void>;
  public abstract handleClearHistory(signal: Signal<NavigationClearHistoryPayload>): Promise<void>;
  public async handleToolCall(_signal: Signal): Promise<void> {}
}
