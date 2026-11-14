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
  type NavigationGetSessionPayload,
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
  navigationGetSessionSchema,
  navigationGetHistorySchema,
  navigationClearHistorySchema,
  navigationNavigatedSchema,
  navigationLoadedSchema,
  navigationRecordedSchema,
  navigationSessionSchema,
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
    'Gestionar y custodiar el dominio de navegación del usuario, registrando por dónde navega y permitiendo a Assistant navegar';

  public static override disposition: Disposition<NavigationBody> = {
    aim: {
      description:
        'Dominio de navegación del usuario, registro de actividad y comandos de control web para Assistant',
      body: DEFAULT_NAVIGATION_BODY,
    },
    inputs: [
      {
        signal: SignalType.NAVIGATE,
        type: DataType.NAVIGATE_PAYLOAD,
        schema: navigationNavigateSchema,
        handler: BaseNavigationUca.prototype.handleNavigate as any,
        description: 'Cargar una URL o portal en el navegador (pestaña web activa o nueva)',
      },
      {
        signal: SignalType.SEARCH,
        type: DataType.SEARCH_PAYLOAD,
        schema: navigationSearchSchema,
        handler: BaseNavigationUca.prototype.handleSearch as any,
        description: 'Buscar en la web mediante el navegador y abrir resultados',
      },
      {
        signal: SignalType.BACK,
        type: DataType.BACK_PAYLOAD,
        schema: navigationBackSchema,
        handler: BaseNavigationUca.prototype.handleBack as any,
        description: 'Retroceder en el historial de navegación',
      },
      {
        signal: SignalType.FORWARD,
        type: DataType.FORWARD_PAYLOAD,
        schema: navigationForwardSchema,
        handler: BaseNavigationUca.prototype.handleForward as any,
        description: 'Avanzar en el historial de navegación',
      },
      {
        signal: SignalType.RELOAD,
        type: DataType.RELOAD_PAYLOAD,
        schema: navigationReloadSchema,
        handler: BaseNavigationUca.prototype.handleReload as any,
        description: 'Recargar la página web activa',
      },
      {
        signal: SignalType.OPEN,
        type: DataType.OPEN_PAYLOAD,
        schema: navigationOpenSchema,
        handler: BaseNavigationUca.prototype.handleOpen as any,
        description: 'Abrir una pestaña con la URL indicada o enfocarla si ya está abierta',
      },
      {
        signal: SignalType.CLOSE,
        type: DataType.CLOSE_PAYLOAD,
        schema: navigationCloseSchema,
        handler: BaseNavigationUca.prototype.handleClose as any,
        description: 'Cerrar la pestaña indicada o la pestaña activa',
      },
      {
        signal: SignalType.FOCUS,
        type: DataType.FOCUS_PAYLOAD,
        schema: navigationFocusSchema,
        handler: BaseNavigationUca.prototype.handleFocus as any,
        description: 'Enfocar y traer al primer plano una pestaña o ventana específica',
      },
      {
        signal: SignalType.GET_SESSION,
        type: DataType.GET_SESSION_PAYLOAD,
        schema: navigationGetSessionSchema,
        handler: BaseNavigationUca.prototype.handleGetSession as any,
        description: 'Consultar el snapshot de sesión de navegación actual',
      },
      {
        signal: SignalType.GET_HISTORY,
        type: DataType.GET_HISTORY_PAYLOAD,
        schema: navigationGetHistorySchema,
        handler: BaseNavigationUca.prototype.handleGetHistory as any,
        description: 'Consultar el historial reciente de navegación',
      },
      {
        signal: SignalType.CLEAR_HISTORY,
        type: DataType.CLEAR_HISTORY_PAYLOAD,
        schema: navigationClearHistorySchema,
        handler: BaseNavigationUca.prototype.handleClearHistory as any,
        description: 'Limpiar el historial persistido de navegación',
      },
    ],
    outputs: [
      {
        signal: SignalType.NAVIGATED,
        type: DataType.NAVIGATED_RESULT,
        schema: navigationNavigatedSchema,
        description: 'Confirmación de navegación iniciada hacia una URL',
      },
      {
        signal: SignalType.LOADED,
        type: DataType.LOADED_RESULT,
        schema: navigationLoadedSchema,
        description: 'Notificación de página web cargada por completo',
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
        description: 'Snapshot reactivo del estado actual de la sesión de navegación',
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
  public abstract handleGetSession(signal: Signal<NavigationGetSessionPayload>): Promise<void>;
  public abstract handleGetHistory(signal: Signal<NavigationGetHistoryPayload>): Promise<void>;
  public abstract handleClearHistory(signal: Signal<NavigationClearHistoryPayload>): Promise<void>;
}
