import { Capability, Signal } from '@christian-marino-alvarez/uca-core';
import {
  DEFAULT_AUDIO_DEVICE_ID,
  DEFAULT_DEVICE_KIND,
  DEFAULT_MEDIA_CONSTRAINTS,
} from './constants.mts';
import {
  MediaBody,
  MediaDevice,
  MediaPermissionState,
  MediaQueryPayload,
  MediaRequestPayload,
  MediaSelectPayload,
  MediaStatus,
  mediaQueryPayloadSchema,
  mediaRequestPayloadSchema,
  mediaSelectPayloadSchema,
  mediaStatusSchema,
} from './schema.mts';
import { DataType, SignalType } from './types.mts';

const DEVICE_CHANGE_LISTENERS = new WeakMap<Media, () => void>();

export abstract class Media extends Capability<MediaBody> {
  static readonly __ID__: string = 'media';
  static readonly AIM: string =
    'Gestionar el hardware multimedia del navegador (permisos de audio/video, enumeración de dispositivos y selección)';

  static override disposition = {
    aim: {
      description: Media.AIM,
      body: {},
    },
    reactTo: [
      SignalType.QUERY,
      SignalType.REQUEST,
      SignalType.LIST_DEVICES,
      SignalType.SELECT_DEVICE,
    ],
    inputs: [
      {
        signal: SignalType.QUERY,
        type: DataType.QUERY_PAYLOAD,
        schema: mediaQueryPayloadSchema,
        description:
          'Consultar estado de permisos de audio/video y enumerar dispositivos si ya fueron concedidos',
        handler: Media.prototype.handleQuery,
      },
      {
        signal: SignalType.REQUEST,
        type: DataType.REQUEST_PAYLOAD,
        schema: mediaRequestPayloadSchema,
        description:
          'Solicitar al navegador autorización de captura de micrófono/cámara y enumerar dispositivos concedidos',
        handler: Media.prototype.handleRequest,
      },
      {
        signal: SignalType.LIST_DEVICES,
        type: DataType.BODY,
        description: 'Enumerar dispositivos multimedia del sistema',
        handler: Media.prototype.handleListDevices,
      },
      {
        signal: SignalType.SELECT_DEVICE,
        type: DataType.SELECT_PAYLOAD,
        schema: mediaSelectPayloadSchema,
        description: 'Seleccionar un dispositivo de audio o video preferido',
        handler: Media.prototype.handleSelectDevice,
      },
    ],
    outputs: [
      {
        signal: SignalType.STATUS,
        type: DataType.STATUS,
        schema: mediaStatusSchema,
        description: 'Estado de permisos de medios (granted, prompt, denied) y dispositivos',
      },
      {
        signal: SignalType.DEVICES,
        type: DataType.DEVICES,
        description: 'Lista de dispositivos de audio o video disponibles',
      },
      {
        signal: SignalType.SELECTED,
        type: DataType.SELECTED,
        schema: mediaSelectPayloadSchema,
        description: 'Dispositivo preferido seleccionado',
      },
      {
        signal: SignalType.DEVICE_CHANGED,
        type: DataType.BODY,
        description: 'Notificación de cambio en los dispositivos conectados al sistema',
      },
      {
        signal: SignalType.ERROR,
        type: DataType.ERROR,
        description: 'Error ocurrido al interactuar con el hardware multimedia',
      },
    ],
  };

  constructor(id: string = Media.__ID__) {
    super(id);
  }

  private attachDeviceChangeListener(): void {
    let listener = DEVICE_CHANGE_LISTENERS.get(this);
    if (!listener) {
      listener = () => {
        this.pulse(SignalType.DEVICE_CHANGED, {});
      };
      DEVICE_CHANGE_LISTENERS.set(this, listener);
    }
    navigator.mediaDevices.addEventListener('devicechange', listener);
  }

  private enumerateInitialDevicesIfSupported(): void {
    if (typeof navigator.mediaDevices.enumerateDevices === 'function') {
      this.queryEnumerateDevices('audio')
        .then((devices) => {
          this.pulse(SignalType.DEVICES, devices);
        })
        .catch(() => {
          // Ignore enumeration errors on initial load
        });
    }
  }

  protected override onInnervated(): void {
    if (typeof navigator !== 'undefined' && navigator.mediaDevices) {
      this.attachDeviceChangeListener();
      this.enumerateInitialDevicesIfSupported();
    }
  }

  protected override onDenervated(): void {
    const listener = DEVICE_CHANGE_LISTENERS.get(this);
    if (listener && typeof navigator !== 'undefined' && navigator.mediaDevices) {
      navigator.mediaDevices.removeEventListener('devicechange', listener);
    }
  }

  protected async handleQuery(signal: Signal): Promise<void> {
    const payload = this.extractPayload<MediaQueryPayload>(signal.value);
    const kind = payload?.kind ?? 'audio';
    const queryAudio = kind === 'audio' || kind === 'all';
    const queryVideo = kind === 'video' || kind === 'all';

    let audio: MediaPermissionState | undefined;
    let video: MediaPermissionState | undefined;

    if (queryAudio) {
      audio = await this.queryPermission('microphone');
    }
    if (queryVideo) {
      video = await this.queryPermission('camera');
    }

    let devices: MediaDevice[] = [];
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.mediaDevices?.enumerateDevices === 'function'
    ) {
      devices = await this.queryEnumerateDevices(payload?.kind);
    }

    this.pulse(SignalType.STATUS, { audio, video, devices });
  }

  protected async queryPermission(
    name: 'microphone' | 'camera',
  ): Promise<MediaPermissionState> {
    let state: MediaPermissionState = 'prompt';
    try {
      if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
        const queryResult = await navigator.permissions.query({
          name: name as PermissionName,
        });
        state = (queryResult.state as MediaPermissionState) ?? 'prompt';
      }
    } catch {
      state = 'prompt';
    }
    return state;
  }

  protected async handleRequest(signal: Signal): Promise<void> {
    const payload = this.extractPayload<MediaRequestPayload>(signal.value);
    const status = await this.executeMediaRequest(payload);
    this.pulse(SignalType.STATUS, status);
  }

  protected async executeMediaRequest(payload?: MediaRequestPayload): Promise<MediaStatus> {
    const { constraints, hasAudio, hasVideo } = this.resolveRequestConstraints(payload);
    let status: MediaStatus;

    if (!this.isUserMediaSupported()) {
      status = {
        audio: hasAudio ? 'denied' : undefined,
        video: hasVideo ? 'denied' : undefined,
        error: 'navigator.mediaDevices.getUserMedia no está disponible',
      };
    } else {
      const kindFilter = this.resolveKindFilter(hasAudio, hasVideo);
      try {
        const devices = await this.requestDeviceAccess(constraints, kindFilter);
        status = {
          audio: hasAudio ? 'granted' : undefined,
          video: hasVideo ? 'granted' : undefined,
          devices,
        };
      } catch (err) {
        status = {
          audio: hasAudio ? 'denied' : undefined,
          video: hasVideo ? 'denied' : undefined,
          error: String(err),
        };
      }
    }

    return status;
  }

  protected isUserMediaSupported(): boolean {
    return (
      typeof navigator !== 'undefined' &&
      typeof navigator.mediaDevices?.getUserMedia === 'function'
    );
  }

  protected resolveRequestConstraints(payload?: MediaRequestPayload): {
    constraints: MediaStreamConstraints;
    hasAudio: boolean;
    hasVideo: boolean;
  } {
    const hasExplicit = payload?.audio !== undefined || payload?.video !== undefined;
    const hasAudio = hasExplicit ? Boolean(payload?.audio) : true;
    const hasVideo = hasExplicit ? Boolean(payload?.video) : false;

    const constraints: MediaStreamConstraints = {
      audio: hasAudio ? (payload?.audio ?? DEFAULT_MEDIA_CONSTRAINTS.audio) : false,
      video: hasVideo ? (payload?.video ?? true) : false,
    };

    return { constraints, hasAudio, hasVideo };
  }

  protected resolveKindFilter(
    hasAudio: boolean,
    hasVideo: boolean,
  ): 'audio' | 'video' | 'all' {
    let filter: 'audio' | 'video' | 'all' = 'audio';
    if (hasAudio && hasVideo) {
      filter = 'all';
    } else if (hasVideo) {
      filter = 'video';
    }
    return filter;
  }

  protected async requestDeviceAccess(
    constraints: MediaStreamConstraints,
    kindFilter: 'audio' | 'video' | 'all',
  ): Promise<MediaDevice[]> {
    const stream = await navigator.mediaDevices.getUserMedia(constraints);
    this.releaseMediaStream(stream);

    let devices: MediaDevice[] = [];
    if (typeof navigator.mediaDevices.enumerateDevices === 'function') {
      devices = await this.queryEnumerateDevices(kindFilter);
    }

    return devices;
  }

  protected releaseMediaStream(stream: MediaStream): void {
    stream.getTracks().forEach((track) => track.stop());
  }

  protected async handleListDevices(): Promise<void> {
    let devices: MediaDevice[] = [];
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.mediaDevices?.enumerateDevices === 'function'
    ) {
      devices = await this.queryEnumerateDevices('all');
    }

    this.pulse(SignalType.DEVICES, devices);
  }

  protected handleSelectDevice(signal: Signal): void {
    const payload = this.extractPayload<MediaSelectPayload>(signal.value);
    const deviceId = payload?.deviceId ?? DEFAULT_AUDIO_DEVICE_ID;
    const kind = payload?.kind ?? DEFAULT_DEVICE_KIND;

    this.pulse(SignalType.SELECTED, { deviceId, kind });
  }

  protected async queryEnumerateDevices(kindFilter?: 'audio' | 'video' | 'all'): Promise<MediaDevice[]> {
    let devices: MediaDevice[] = [];
    try {
      const rawDevices = await navigator.mediaDevices.enumerateDevices();
      devices = rawDevices
        .filter((device) =>
          !kindFilter || kindFilter === 'audio'
            ? device.kind === 'audioinput'
            : kindFilter === 'video'
              ? device.kind === 'videoinput'
              : true,
        )
        .map((device) => ({
          deviceId: device.deviceId,
          kind: device.kind as MediaDevice['kind'],
          label: device.label || (device.kind === 'audioinput' ? 'Micrófono del sistema' : 'Cámara del sistema'),
          groupId: device.groupId,
          isDefault: device.deviceId === 'default',
        }));
    } catch {
      devices = [];
    }
    return devices;
  }
}

export default Media;
