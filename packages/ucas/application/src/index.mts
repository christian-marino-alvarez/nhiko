import { DocumentPip } from '@nhiko/capability-document-pip';
import {
  openPayloadSchema as pipOpenPayloadSchema,
  updatePayloadSchema as pipUpdatePayloadSchema,
} from '@nhiko/capability-document-pip/schema';
import {
  DataType as DocumentPipDataType,
  SignalType as DocumentPipSignalType,
} from '@nhiko/capability-document-pip/types';
import { Engine } from '@nhiko/capability-engine';
import {
  installedPayloadSchema,
  navigationCommandSchema,
  pageSnapshotPayloadSchema,
  streamReadyPayloadSchema,
  updatePayloadSchema,
} from '@nhiko/capability-engine/schema';
import {
  DataType as EngineDataType,
  SignalType as EngineSignalType,
  type InstalledPayload,
  type NavigationCommand,
  type PageSnapshotPayload,
  type StreamReadyPayload,
} from '@nhiko/capability-engine/types';
import { Page } from '@nhiko/capability-page';
import {
  assistantStateSchema,
  enqueueTranscriptPayloadSchema,
  renderPayloadSchema,
  requestDownloadPayloadSchema as pageRequestDownloadPayloadSchema,
  startAssistantPayloadSchema,
} from '@nhiko/capability-page/schema';
import {
  DataType as PageDataType,
  SignalType as PageSignalType,
  type AssistantState,
} from '@nhiko/capability-page/types';
import { Shard } from '@nhiko/capability-shard';
import { SignalType as ShardSignalType } from '@nhiko/capability-shard/types';
import { transcriptPayloadSchema } from '@nhiko/capability-speech-recognition/schema';
import {
  DataType as SpeechRecognitionDataType,
  type TranscriptPayload,
} from '@nhiko/capability-speech-recognition/types';
import { AssistantUca } from '@nhiko/uca-assistant';
import {
  assistantStatePayloadSchema,
  downloadProgressPayloadSchema,
  errorPayloadSchema as assistantErrorPayloadSchema,
  requestDownloadPayloadSchema as assistantRequestDownloadPayloadSchema,
  resolvedPayloadSchema as assistantResolvedPayloadSchema,
  startListeningPayloadSchema,
  streamPayloadSchema,
} from '@nhiko/uca-assistant/schema';
import {
  DataType as AssistantDataType,
  SignalType as AssistantSignalType,
  type AssistantStatePayload,
  type DownloadProgressPayload,
  type ErrorPayload as AssistantErrorPayload,
  type ResolvedPayload as AssistantResolvedPayload,
} from '@nhiko/uca-assistant/types';
import { NavigationUca } from '@nhiko/uca-navigation';
import {
  closeTabPayloadSchema,
  errorPayloadSchema as navigationErrorPayloadSchema,
  executeCommandPayloadSchema as navigationExecutePayloadSchema,
  historyNavigationPayloadSchema,
  openUrlPayloadSchema,
  reloadTabPayloadSchema,
  searchGooglePayloadSchema,
} from '@nhiko/uca-navigation/schema';
import {
  DataType as NavigationDataType,
  SignalType as NavigationSignalType,
  type ErrorPayload as NavigationErrorPayload,
} from '@nhiko/uca-navigation/types';
import { GuardianUca } from '@nhiko/uca-guardian';
import {
  auditDispositionPayloadSchema,
  errorReportPayloadSchema,
} from '@nhiko/uca-guardian/schema';
import {
  DataType as GuardianDataType,
  SignalType as GuardianSignalType,
} from '@nhiko/uca-guardian/types';
import {
  DispositionSignal,
  Uca,
  type CapabilityConstructor,
  type Cooky,
  type Disposition,
  type Signal,
} from '@extensio/uca/core';
import {
  __ID__,
  ASSISTANT_UCA_ID,
  DEFAULT_AIM_BODY,
  DEFAULT_AIM_DESCRIPTION,
  DEFAULT_LANGUAGE,
  DEFAULT_PURPOSE,
  DOCUMENT_PIP_CAPABILITY_ID,
  ENGINE_CAPABILITY_ID,
  GUARDIAN_UCA_ID,
  NAVIGATION_UCA_ID,
  PAGE_CAPABILITY_ID,
  SHARD_CAPABILITY_ID,
} from './constants.mts';
import { bodySchema } from './schema.mts';
import { DataType, type Body } from './types.mts';

export class NhikoUca extends Uca<Body> {
  public static readonly __ID__: string = __ID__;
  public static override purpose: string = DEFAULT_PURPOSE;

  public static override disposition: Disposition<Body> = {
    aim: {
      description: DEFAULT_AIM_DESCRIPTION,
      body: {
        ...DEFAULT_AIM_BODY,
      },
    },
    reactTo: [
      DispositionSignal.INNERVATED,
      DispositionSignal.UPDATED,
      ...NhikoUca.reactToEngine(),
      ...NhikoUca.reactToPage(),
      ...NhikoUca.reactToDocumentPip(),
      ...NhikoUca.reactToShard(),
      ...NhikoUca.reactToAssistant(),
      ...NhikoUca.reactToNavigation(),
      ...NhikoUca.reactToGuardian(),
    ],
    inputs: [
      {
        signal: DispositionSignal.UPDATED,
        type: DataType.BODY,
        schema: bodySchema,
        description: 'Actualizar la disposición de la aplicación y persistirla en Session Storage a través de Engine',
        handler: NhikoUca.prototype.handleUpdated,
      },
      {
        signal: EngineSignalType.INSTALLED,
        type: EngineDataType.INSTALLED_PAYLOAD,
        schema: installedPayloadSchema,
        description: 'Reaccionar al evento de instalación o actualización de la extensión comunicado por Engine',
        handler: NhikoUca.prototype.handleEngineInstalled,
      },
      {
        signal: EngineSignalType.STREAM_READY,
        type: EngineDataType.STREAM_READY_PAYLOAD,
        schema: streamReadyPayloadSchema,
        description: 'Recibir en Offscreen el ReadableStream de transcripciones enviado desde la Page y conectarlo con AssistantUca',
        handler: NhikoUca.prototype.handleEngineStreamReady,
      },
      {
        signal: EngineSignalType.NAVIGATION_COMMAND,
        type: EngineDataType.NAVIGATION_COMMAND_PAYLOAD,
        schema: navigationCommandSchema,
        description: 'Recibir en el Service Worker el comando de navegación del Asistente y ejecutarlo en NavigationUca',
        handler: NhikoUca.prototype.handleEngineNavigationCommand,
      },
      {
        signal: EngineSignalType.PAGE_SNAPSHOT,
        type: EngineDataType.PAGE_SNAPSHOT_PAYLOAD,
        schema: pageSnapshotPayloadSchema,
        description: 'Recibir en Offscreen el resumen ultraligero del DOM indexado por el Shard y entregarlo a AssistantUca',
        handler: NhikoUca.prototype.handleEnginePageSnapshot,
      },
      {
        signal: PageSignalType.REQUEST_DOWNLOAD,
        type: PageDataType.REQUEST_DOWNLOAD_PAYLOAD,
        schema: pageRequestDownloadPayloadSchema,
        description: 'Iniciar la descarga del modelo local Gemini Nano desde la Page',
        handler: NhikoUca.prototype.handlePageRequestDownload,
      },
      {
        signal: PageSignalType.START_ASSISTANT,
        type: PageDataType.START_ASSISTANT_PAYLOAD,
        schema: startAssistantPayloadSchema,
        description: 'Abrir el Document PiP (oscilador Nhiko) e iniciar la escucha de SpeechRecognition al pulsar Start en la Page',
        handler: NhikoUca.prototype.handlePageStartAssistant,
      },
      {
        signal: PageSignalType.ASSISTANT_STATE_CHANGED,
        type: PageDataType.ASSISTANT_STATE_PAYLOAD,
        schema: assistantStateSchema,
        description: 'Sincronizar el estado del asistente proveniente de Offscreen con el oscilador del Document PiP',
        handler: NhikoUca.prototype.handlePageAssistantStateChanged,
      },
      {
        signal: AssistantSignalType.DOWNLOAD_PROGRESS,
        type: AssistantDataType.DOWNLOAD_PROGRESS_PAYLOAD,
        schema: downloadProgressPayloadSchema,
        description: 'Actualizar la barra de progreso centrada de la Page durante la descarga del modelo',
        handler: NhikoUca.prototype.handleAssistantDownloadProgress,
      },
      {
        signal: AssistantSignalType.TRANSCRIPT,
        type: SpeechRecognitionDataType.TRANSCRIPT_PAYLOAD,
        schema: transcriptPayloadSchema,
        description: 'Enviar la transcripción capturada en la Page hacia el ReadableStream conectado con Offscreen',
        handler: NhikoUca.prototype.handleAssistantTranscript,
      },
      {
        signal: AssistantSignalType.STATE,
        type: AssistantDataType.STATE_PAYLOAD,
        schema: assistantStatePayloadSchema,
        description: 'Actualizar el estado del oscilador Nhiko y persistirlo en Session Storage',
        handler: NhikoUca.prototype.handleAssistantState,
      },
      {
        signal: AssistantSignalType.RESOLVED,
        type: AssistantDataType.RESOLVED_PAYLOAD,
        schema: assistantResolvedPayloadSchema,
        description: 'Recibir la resolución del Asistente y despachar acciones de navegación hacia NavigationUca',
        handler: NhikoUca.prototype.handleAssistantResolved,
      },
      {
        signal: AssistantSignalType.ERROR,
        type: AssistantDataType.ERROR_PAYLOAD,
        schema: assistantErrorPayloadSchema,
        description: 'Canalizar errores de validación de schema o de capacidades del Asistente hacia el Guardián',
        handler: NhikoUca.prototype.handleAssistantError,
      },
      {
        signal: NavigationSignalType.ERROR,
        type: NavigationDataType.ERROR_PAYLOAD,
        schema: navigationErrorPayloadSchema,
        description: 'Canalizar errores de navegación o de pestañas hacia el Guardián',
        handler: NhikoUca.prototype.handleNavigationError,
      },
    ],
    outputs: [
      {
        signal: EngineSignalType.UPDATE,
        type: EngineDataType.UPDATE_PAYLOAD,
        schema: updatePayloadSchema,
        description: 'Persistir la disposición activa, estado del asistente y comandos de navegación en Session Storage del Engine',
      },
      {
        signal: PageSignalType.RENDER,
        type: PageDataType.RENDER_PAYLOAD,
        schema: renderPayloadSchema,
        description: 'Actualizar el paso y el progreso de descarga en la Page',
      },
      {
        signal: PageSignalType.ENQUEUE_TRANSCRIPT,
        type: PageDataType.ENQUEUE_TRANSCRIPT_PAYLOAD,
        schema: enqueueTranscriptPayloadSchema,
        description: 'Empujar la transcripción capturada al ReadableStream de la Page hacia Offscreen',
      },
      {
        signal: DocumentPipSignalType.OPEN,
        type: DocumentPipDataType.OPEN_PAYLOAD,
        schema: pipOpenPayloadSchema,
        description: 'Abrir la ventana flotante Document PiP con el oscilador armónico de voz de Nhiko',
      },
      {
        signal: DocumentPipSignalType.UPDATE,
        type: DocumentPipDataType.UPDATE_PAYLOAD,
        schema: pipUpdatePayloadSchema,
        description: 'Actualizar el modo y subtítulo del oscilador de voz de Nhiko en el Document PiP',
      },
      {
        signal: AssistantSignalType.REQUEST_DOWNLOAD,
        type: AssistantDataType.REQUEST_DOWNLOAD_PAYLOAD,
        schema: assistantRequestDownloadPayloadSchema,
        description: 'Solicitar al Asistente la descarga o verificación del modelo local',
      },
      {
        signal: AssistantSignalType.START_LISTENING,
        type: AssistantDataType.START_LISTENING_PAYLOAD,
        schema: startListeningPayloadSchema,
        description: 'Ordenar al Asistente que inicie la escucha de SpeechRecognition en la Page',
      },
      {
        signal: AssistantSignalType.STOP_LISTENING,
        type: AssistantDataType.START_LISTENING_PAYLOAD,
        schema: startListeningPayloadSchema,
        description: 'Ordenar al Asistente que pause SpeechRecognition en la Page mientras el asistente habla (anti-eco)',
      },
      {
        signal: AssistantSignalType.STREAM,
        type: AssistantDataType.STREAM_PAYLOAD,
        schema: streamPayloadSchema,
        description: 'Entregar el ReadableStream de transcripciones al Asistente en Offscreen',
      },
      {
        signal: AssistantSignalType.PAGE_SNAPSHOT,
        type: AssistantDataType.PAGE_SNAPSHOT_PAYLOAD,
        schema: pageSnapshotPayloadSchema,
        description: 'Actualizar en AssistantUca el contexto ultraligero (<100 tokens) del DOM de la página activa',
      },
      {
        signal: NavigationSignalType.OPEN_URL,
        type: NavigationDataType.OPEN_URL_PAYLOAD,
        schema: openUrlPayloadSchema,
        description: 'Ordenar a NavigationUca abrir una URL o portal inmobiliario',
      },
      {
        signal: NavigationSignalType.SEARCH_GOOGLE,
        type: NavigationDataType.SEARCH_GOOGLE_PAYLOAD,
        schema: searchGooglePayloadSchema,
        description: 'Ordenar a NavigationUca realizar una búsqueda en Google',
      },
      {
        signal: NavigationSignalType.RELOAD,
        type: NavigationDataType.RELOAD_PAYLOAD,
        schema: reloadTabPayloadSchema,
        description: 'Ordenar a NavigationUca recargar la pestaña web activa',
      },
      {
        signal: NavigationSignalType.GO_BACK,
        type: NavigationDataType.HISTORY_NAVIGATION_PAYLOAD,
        schema: historyNavigationPayloadSchema,
        description: 'Ordenar a NavigationUca retroceder en el historial de la pestaña activa',
      },
      {
        signal: NavigationSignalType.GO_FORWARD,
        type: NavigationDataType.HISTORY_NAVIGATION_PAYLOAD,
        schema: historyNavigationPayloadSchema,
        description: 'Ordenar a NavigationUca avanzar en el historial de la pestaña activa',
      },
      {
        signal: NavigationSignalType.CLOSE_TAB,
        type: NavigationDataType.CLOSE_TAB_PAYLOAD,
        schema: closeTabPayloadSchema,
        description: 'Ordenar a NavigationUca cerrar la pestaña web activa',
      },
      {
        signal: NavigationSignalType.EXECUTE,
        type: NavigationDataType.EXECUTE_PAYLOAD,
        schema: navigationExecutePayloadSchema,
        description: 'Ordenar a NavigationUca interpretar un transcript de navegación en lenguaje natural',
      },
      {
        signal: GuardianSignalType.AUDIT_DISPOSITION,
        type: GuardianDataType.AUDIT_DISPOSITION_PAYLOAD,
        schema: auditDispositionPayloadSchema,
        description: 'Enviar la disposición actualizada al Guardián para su medición y optimización',
      },
      {
        signal: GuardianSignalType.HANDLE_ERROR,
        type: GuardianDataType.ERROR_REPORT_PAYLOAD,
        schema: errorReportPayloadSchema,
        description: 'Solicitar diagnóstico y recuperación al Guardián ante un error del sistema o de validación',
      },
    ],
  };

  private static reactToEngine(): string[] {
    const {
      reactTo = [],
    } = Engine.disposition;
    if (reactTo.length === 0) {
      return [];
    }
    return [
      ...reactTo,
      EngineSignalType.INSTALLED,
      EngineSignalType.ACTION_CLICKED,
      EngineSignalType.STREAM_READY,
      EngineSignalType.NAVIGATION_COMMAND,
      EngineSignalType.PAGE_SNAPSHOT,
      EngineSignalType.UPDATED,
    ];
  }

  private static reactToPage(): string[] {
    const {
      reactTo = [],
    } = Page.disposition;
    if (reactTo.length === 0) {
      return [];
    }
    return [
      ...reactTo,
      PageSignalType.RENDERED,
      PageSignalType.SYNCED,
      PageSignalType.REQUEST_DOWNLOAD,
      PageSignalType.START_ASSISTANT,
      PageSignalType.ASSISTANT_STATE_CHANGED,
    ];
  }

  private static reactToDocumentPip(): string[] {
    const {
      reactTo = [],
    } = DocumentPip.disposition;
    if (reactTo.length === 0) {
      return [];
    }
    return [
      ...reactTo,
      DocumentPipSignalType.OPENED,
      DocumentPipSignalType.CLOSED,
    ];
  }

  private static reactToShard(): string[] {
    const {
      reactTo = [],
    } = Shard.disposition;
    if (reactTo.length === 0) {
      return [];
    }
    return [
      ...reactTo,
      ShardSignalType.MOUNTED,
      ShardSignalType.SYNCED,
      ShardSignalType.EXECUTED,
      ShardSignalType.SNAPSHOT,
      ShardSignalType.ERROR,
    ];
  }

  private static reactToAssistant(): string[] {
    const {
      reactTo = [],
    } = AssistantUca.disposition;
    if (reactTo.length === 0) {
      return [];
    }
    return [
      ...reactTo,
      AssistantSignalType.DOWNLOAD_PROGRESS,
      AssistantSignalType.TRANSCRIPT,
      AssistantSignalType.STATE,
      AssistantSignalType.RESOLVED,
      AssistantSignalType.ERROR,
    ];
  }

  private static reactToNavigation(): string[] {
    const {
      reactTo = [],
    } = NavigationUca.disposition;
    if (reactTo.length === 0) {
      return [];
    }
    return [
      ...reactTo,
      NavigationSignalType.NAVIGATED,
      NavigationSignalType.ERROR,
    ];
  }

  private static reactToGuardian(): string[] {
    const {
      reactTo = [],
    } = GuardianUca.disposition;
    if (reactTo.length === 0) {
      return [];
    }
    return [
      ...reactTo,
      GuardianSignalType.OPTIMIZED,
      GuardianSignalType.RECOVERED,
    ];
  }

  public constructor(id: string = __ID__) {
    super(id);
  }

  protected override catalog(): Cooky {
    const engine = this.catalogEngine();
    const page = this.catalogPage();
    const documentPip = this.catalogDocumentPip();
    const shard = this.catalogShard();
    const assistant = this.catalogAssistant();
    const navigation = this.catalogNavigation();
    const guardian = this.catalogGuardian();
    return [
      engine,
      page,
      documentPip,
      shard,
      assistant,
      navigation,
      guardian,
    ];
  }

  private catalogEngine(): Cooky[number] {
    const disposition = this.createDisposition(
      Engine.disposition,
      Engine.AIM,
      ENGINE_CAPABILITY_ID,
      {
        namespace: __ID__,
      },
    );
    return [
      Engine as unknown as CapabilityConstructor,
      disposition,
    ];
  }

  private catalogPage(): Cooky[number] {
    const disposition = this.createDisposition(
      Page.disposition,
      Page.AIM,
      PAGE_CAPABILITY_ID,
      {
        namespace: __ID__,
      },
    );
    return [
      Page as unknown as CapabilityConstructor,
      disposition,
    ];
  }

  private catalogDocumentPip(): Cooky[number] {
    const disposition = this.createDisposition(
      DocumentPip.disposition,
      DocumentPip.AIM,
      DOCUMENT_PIP_CAPABILITY_ID,
    );
    return [
      DocumentPip as unknown as CapabilityConstructor,
      disposition,
    ];
  }

  private catalogShard(): Cooky[number] {
    const disposition = this.createDisposition(
      Shard.disposition,
      Shard.AIM,
      SHARD_CAPABILITY_ID,
      {
        namespace: __ID__,
      },
    );
    return [
      Shard as unknown as CapabilityConstructor,
      disposition,
    ];
  }

  private catalogAssistant(): Cooky[number] {
    const disposition = this.createDisposition(
      AssistantUca.disposition,
      AssistantUca.purpose,
      ASSISTANT_UCA_ID,
    );
    return [
      AssistantUca as unknown as CapabilityConstructor,
      disposition,
    ];
  }

  private catalogNavigation(): Cooky[number] {
    const disposition = this.createDisposition(
      NavigationUca.disposition,
      NavigationUca.purpose,
      NAVIGATION_UCA_ID,
    );
    return [
      NavigationUca as unknown as CapabilityConstructor,
      disposition,
    ];
  }

  private catalogGuardian(): Cooky[number] {
    const disposition = this.createDisposition(
      GuardianUca.disposition,
      GuardianUca.purpose,
      GUARDIAN_UCA_ID,
    );
    return [
      GuardianUca as unknown as CapabilityConstructor,
      disposition,
    ];
  }

  private handleUpdated(): void {
    const dispositionSnapshot = {
      aim: this.disposition.aim,
      reactTo: this.disposition.reactTo,
    };
    this.pulse(EngineSignalType.UPDATE, {
      disposition: dispositionSnapshot,
      status: this.body?.status,
    });
  }

  private handleEngineInstalled(signal: Signal): void {
    const {
      value,
    } = signal;
    const {
      reason = '',
    } = this.extractPayload<InstalledPayload>(value) ?? {};
    console.info(`[Nhiko:NhikoUca] Evento de instalación recibido: "${reason}"`);
    this.updateDispositionBody({
      status: reason,
    });
  }

  private handleEngineStreamReady(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<StreamReadyPayload>(value);
    if (!payload?.stream) {
      return;
    }
    console.info(
      '[Nhiko:NhikoUca] ReadableStream recibido en Offscreen desde Engine -> enviando a AssistantUca (assistant.stream)',
    );
    this.pulse(AssistantSignalType.STREAM, {
      stream: payload.stream,
    });
  }

  private handleEnginePageSnapshot(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<PageSnapshotPayload>(value);
    if (!payload) {
      return;
    }
    this.pulse(AssistantSignalType.PAGE_SNAPSHOT, payload);
  }

  private handleEngineNavigationCommand(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<NavigationCommand>(value);
    if (!payload) {
      return;
    }
    console.info(
      '[Nhiko:NhikoUca] Comando de navegación recibido en Service Worker -> despachando a NavigationUca:',
      payload,
    );

    switch (payload.navigationType) {
      case 'open_url':
        if (payload.targetUrl) {
          this.pulse(NavigationSignalType.OPEN_URL, {
            targetUrl: payload.targetUrl,
          });
          return;
        }
        break;

      case 'search_google':
        if (payload.searchQuery) {
          this.pulse(NavigationSignalType.SEARCH_GOOGLE, {
            searchQuery: payload.searchQuery,
          });
          return;
        }
        break;

      case 'reload':
        this.pulse(NavigationSignalType.RELOAD, {});
        return;

      case 'go_back':
        this.pulse(NavigationSignalType.GO_BACK, {});
        return;

      case 'go_forward':
        this.pulse(NavigationSignalType.GO_FORWARD, {});
        return;

      case 'close_tab':
        this.pulse(NavigationSignalType.CLOSE_TAB, {});
        return;

      default:
        break;
    }

    if (payload.targetUrl) {
      this.pulse(NavigationSignalType.OPEN_URL, {
        targetUrl: payload.targetUrl,
      });
      return;
    }
    if (payload.searchQuery) {
      this.pulse(NavigationSignalType.SEARCH_GOOGLE, {
        searchQuery: payload.searchQuery,
      });
      return;
    }

    this.pulse(NavigationSignalType.EXECUTE, {
      transcript: payload.transcript,
    });
  }

  private handlePageRequestDownload(): void {
    this.pulse(AssistantSignalType.REQUEST_DOWNLOAD, {
      requestedAt: Date.now(),
    });
  }

  private handlePageStartAssistant(): void {
    this.pulse(DocumentPipSignalType.OPEN, {
      mode: 'speaking',
      caption:
        'Hola, soy Nhiko, tu asesor inmobiliario. Estoy a tu lado para analizar cada piso con calma y detalle; dime qué zona o qué vivienda quieres que revisemos.',
    });
  }

  private handlePageAssistantStateChanged(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<AssistantState>(value);
    if (!payload) {
      return;
    }
    this.pulse(DocumentPipSignalType.UPDATE, {
      mode: payload.mode,
      caption: payload.caption,
    });
    if (payload.mode === 'speaking') {
      this.pulse(AssistantSignalType.STOP_LISTENING, {
        lang: DEFAULT_LANGUAGE,
      });
    } else if (payload.mode === 'listening') {
      this.pulse(AssistantSignalType.START_LISTENING, {
        lang: DEFAULT_LANGUAGE,
      });
    }
  }

  private handleAssistantDownloadProgress(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<DownloadProgressPayload>(value);
    if (!payload) {
      return;
    }
    this.pulse(PageSignalType.RENDER, {
      downloadPercent: payload.percent,
      step: payload.percent >= 100 ? 'permissions' : 'downloading',
    });
  }

  private handleAssistantTranscript(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<TranscriptPayload>(value);
    if (!payload) {
      return;
    }
    this.pulse(PageSignalType.ENQUEUE_TRANSCRIPT, payload);
  }

  private handleAssistantState(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<AssistantStatePayload>(value);
    if (!payload) {
      return;
    }
    console.info(
      `[Nhiko:NhikoUca] Actualizando estado del asistente: mode="${payload.mode}", caption="${payload.caption ?? ''}"`,
    );
    this.pulse(DocumentPipSignalType.UPDATE, {
      mode: payload.mode,
      caption: payload.caption,
    });
    this.pulse(EngineSignalType.UPDATE, {
      assistantState: {
        mode: payload.mode,
        caption: payload.caption,
      },
    });
  }

  private handleAssistantResolved(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<AssistantResolvedPayload>(value);
    if (!payload) {
      return;
    }

    if (payload.domAction) {
      console.info(
        '[Nhiko:NhikoUca] Interacción DOM resuelta por AssistantUca -> despachando shardCommand hacia Shard a través de Engine:',
        payload.domAction,
      );
      this.pulse(EngineSignalType.UPDATE, {
        shardCommand: {
          ...payload.domAction,
          transcript: payload.transcript,
          requestedAt: Date.now(),
        },
      });
      if (!payload.targetUrl && !payload.searchQuery) {
        return;
      }
    }

    const announcesSearchOrNavigation =
      /\b(buscar[eé]|buscando|abriendo|vamos\s+a\s+(?:ver|revisar|buscar)|revisemos\s+(?:los\s+pisos|las\s+viviendas)|veamos\s+(?:los\s+pisos|las\s+viviendas))\b/i.test(
        payload.spokenResponse,
      );

    const hasExplicitTarget = Boolean(
      payload.targetUrl?.trim() || payload.searchQuery?.trim(),
    );

    if (
      payload.action === 'chat' &&
      !hasExplicitTarget &&
      !announcesSearchOrNavigation
    ) {
      return;
    }

    const explicitNavRequest =
      /\b(abre|abrir|mu[eé]strame(?:los)?|ense[ñn]a(?:me)?|ver(?:los)?|ir\s+a|ve\s+a|busca(?:r)?|recarga|atr[aá]s|adelante|cierra)\b/i.test(
        payload.transcript,
      );
    const isOnlyClarifyingQuestion =
      payload.spokenResponse.trim().endsWith('?') &&
      !explicitNavRequest &&
      !announcesSearchOrNavigation &&
      !hasExplicitTarget;

    if (isOnlyClarifyingQuestion) {
      console.info(
        `[Nhiko:NhikoUca] Nhiko está haciendo una pregunta de aclaración ("${payload.spokenResponse}"), omitiendo navegación prematura.`,
      );
      return;
    }

    let resolvedAction =
      payload.action === 'chat' ? 'navigate' : payload.action;
    let resolvedTargetUrl = payload.targetUrl?.trim() || undefined;
    let resolvedSearchQuery = payload.searchQuery?.trim() || undefined;
    let resolvedNavigationType =
      payload.navigationType === 'none' ? undefined : payload.navigationType;

    if (!resolvedNavigationType) {
      if (resolvedTargetUrl) {
        resolvedNavigationType = 'open_url';
      } else if (resolvedSearchQuery) {
        resolvedNavigationType = 'search_google';
      } else if (resolvedAction === 'navigate' || announcesSearchOrNavigation) {
        resolvedAction = 'navigate';
        resolvedNavigationType = 'search_google';
        const contextHint = [payload.memorySummary, payload.transcript]
          .filter(Boolean)
          .join(' ')
          .trim();
        resolvedSearchQuery = `pisos ${contextHint} Idealista Fotocasa`.trim();
      }
    }

    const shouldNavigate =
      resolvedAction === 'navigate' ||
      Boolean(resolvedNavigationType) ||
      Boolean(resolvedTargetUrl) ||
      Boolean(resolvedSearchQuery);

    if (!shouldNavigate) {
      return;
    }

    // Si Gemini Nano arrastra "/madrid" en targetUrl pero el usuario o Nhiko hablan de otra localidad (ej. Portugalete),
    // corregimos dinámicamente la URL o búsqueda a la localidad real.
    const combinedContext = `${payload.transcript} ${payload.spokenResponse} ${payload.memorySummary ?? ''}`;
    if (
      resolvedTargetUrl &&
      /\/madrid\/?$/i.test(resolvedTargetUrl) &&
      !/\bmadrid\b/i.test(`${payload.transcript} ${payload.spokenResponse}`)
    ) {
      const placeMatch = /(?:en\s+alquiler\s+en|en\s+venta\s+en|pisos\s+en|buscar[eé]\s+en)\s+([A-ZÁÉÍÓÚÑa-záéíóúñ]+(?:\s+[A-ZÁÉÍÓÚÑa-záéíóúñ]+)?)/i.exec(
        combinedContext,
      );
      const rawPlace = placeMatch?.[1]?.trim();
      if (rawPlace) {
        const slug = rawPlace
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '');
        if (/pisos\.com/i.test(resolvedTargetUrl) && slug) {
          resolvedTargetUrl = resolvedTargetUrl.replace(/\/madrid\/?$/i, `/${slug}/`);
        } else {
          resolvedNavigationType = 'search_google';
          resolvedTargetUrl = undefined;
          resolvedSearchQuery = `pisos en ${rawPlace} Idealista Pisos.com`;
        }
      }
    }

    console.info(
      '[Nhiko:NhikoUca] Acción de navegación resuelta por AssistantUca -> enviando a NavigationUca a través de Engine:',
      {
        ...payload,
        action: resolvedAction,
        navigationType: resolvedNavigationType,
        targetUrl: resolvedTargetUrl,
        searchQuery: resolvedSearchQuery,
      },
    );
    this.pulse(EngineSignalType.UPDATE, {
      navigationCommand: {
        transcript: payload.transcript,
        action: resolvedAction,
        navigationType: resolvedNavigationType,
        targetUrl: resolvedTargetUrl,
        searchQuery: resolvedSearchQuery,
        requestedAt: Date.now(),
      },
    });
  }

  private handleAssistantError(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<AssistantErrorPayload>(value);
    if (!payload) {
      return;
    }
    this.pulse(GuardianSignalType.HANDLE_ERROR, {
      source: payload.source,
      error: payload.error,
      context: payload.context,
    });
  }

  private handleNavigationError(signal: Signal): void {
    const {
      value,
    } = signal;
    const payload = this.extractPayload<NavigationErrorPayload>(value);
    if (!payload) {
      return;
    }
    this.pulse(GuardianSignalType.HANDLE_ERROR, {
      source: payload.source,
      error: payload.error,
      context: payload.context,
    });
  }

  private updateDispositionBody(partial: Partial<Body>): void {
    const {
      aim,
    } = this.disposition;
    this.pulse(this.updateEvent, {
      ...this.disposition,
      aim: {
        ...aim,
        body: {
          ...aim.body,
          ...partial,
        },
      },
    });
  }
}
