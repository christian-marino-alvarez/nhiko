import { Capability, Signal } from '@christian-marino-alvarez/uca-core';
import {
  DEFAULT_AUDIO_DEVICE_ID,
  DEFAULT_DEVICE_KIND,
  DEFAULT_MEDIA_CONSTRAINTS,
} from '../constants.mts';
import {
  MediaBody,
  MediaDevice,
  MediaPermissionState,
  MediaQueryPayload,
  MediaRequestPayload,
  MediaSelectPayload,
  mediaQueryPayloadSchema,
  mediaRequestPayloadSchema,
  mediaSelectPayloadSchema,
  mediaStatusSchema,
} from '../schema.mts';
import { DataType, SignalType } from '../types.mts';

export class PageMedia extends Capability<MediaBody> {
  static readonly __ID__ = 'media';
  static readonly AIM =
    'Gestionar el hardware multimedia del navegador (permisos de audio/video, enumeración de dispositivos y selección)';

  static override disposition = {
    aim: {
      description: PageMedia.AIM,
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
        handler: PageMedia.prototype.handleQuery,
      },
      {
        signal: SignalType.REQUEST,
        type: DataType.REQUEST_PAYLOAD,
        schema: mediaRequestPayloadSchema,
        description:
          'Solicitar al navegador autorización de captura de micrófono/cámara y enumerar dispositivos concedidos',
        handler: PageMedia.prototype.handleRequest,
      },
      {
        signal: SignalType.LIST_DEVICES,
        type: DataType.BODY,
        description: 'Enumerar dispositivos multimedia del sistema',
        handler: PageMedia.prototype.handleListDevices,
      },
      {
        signal: SignalType.SELECT_DEVICE,
        type: DataType.SELECT_PAYLOAD,
        schema: mediaSelectPayloadSchema,
        description: 'Seleccionar un dispositivo de audio o video preferido',
        handler: PageMedia.prototype.handleSelectDevice,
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

  constructor(id: string = PageMedia.__ID__) {
    super(id);
  }

  protected override onInnervated(): void {
    if (typeof navigator !== 'undefined' && navigator.mediaDevices) {
      navigator.mediaDevices.addEventListener('devicechange', () => {
        this.pulse(SignalType.DEVICE_CHANGED, {});
      });
    }
  }

  private async handleQuery(signal: Signal): Promise<void> {
    const payload = this.extractPayload<MediaQueryPayload>(signal.value);
    let audio: MediaPermissionState = 'prompt';

    try {
      if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
        const queryResult = await navigator.permissions.query({
          name: 'microphone' as PermissionName,
        });
        audio = (queryResult.state as MediaPermissionState) ?? 'prompt';
      }
    } catch {
      audio = 'prompt';
    }

    let devices: MediaDevice[] = [];
    if (
      audio === 'granted' &&
      typeof navigator !== 'undefined' &&
      typeof navigator.mediaDevices?.enumerateDevices === 'function'
    ) {
      devices = await this.queryEnumerateDevices(payload?.kind);
    }

    this.updateDisposition({
      status: { audio, devices },
      devices,
    });
    this.pulse(SignalType.STATUS, { audio, devices });
  }

  private async handleRequest(signal: Signal): Promise<void> {
    const payload = this.extractPayload<MediaRequestPayload>(signal.value);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      this.pulse(SignalType.ERROR, { message: 'navigator.mediaDevices.getUserMedia no está disponible' });
      return;
    }

    const constraints: MediaStreamConstraints = {
      audio: payload?.audio ?? DEFAULT_MEDIA_CONSTRAINTS.audio,
      video: payload?.video ?? false,
    };

    try {
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      stream.getTracks().forEach((track) => track.stop());

      let devices: MediaDevice[] = [];
      if (typeof navigator.mediaDevices.enumerateDevices === 'function') {
        devices = await this.queryEnumerateDevices('audio');
      }

      this.updateDisposition({
        status: { audio: 'granted', devices },
        devices,
      });
      this.pulse(SignalType.STATUS, { audio: 'granted', devices });
    } catch (err) {
      const errorMsg = String(err);
      this.updateDisposition({
        status: { audio: 'denied' },
        lastError: errorMsg,
      });
      this.pulse(SignalType.STATUS, { audio: 'denied', error: errorMsg });
    }
  }

  private async handleListDevices(): Promise<void> {
    if (
      typeof navigator === 'undefined' ||
      typeof navigator.mediaDevices?.enumerateDevices !== 'function'
    ) {
      this.pulse(SignalType.DEVICES, []);
      return;
    }

    const devices = await this.queryEnumerateDevices('all');
    this.updateDisposition({ devices });
    this.pulse(SignalType.DEVICES, devices);
  }

  private handleSelectDevice(signal: Signal): void {
    const payload = this.extractPayload<MediaSelectPayload>(signal.value);
    const deviceId = payload?.deviceId ?? DEFAULT_AUDIO_DEVICE_ID;
    const kind = payload?.kind ?? DEFAULT_DEVICE_KIND;

    if (kind === 'videoinput') {
      this.updateDisposition({ selectedVideoDeviceId: deviceId });
    } else {
      this.updateDisposition({ selectedAudioDeviceId: deviceId });
    }

    this.pulse(SignalType.SELECTED, { deviceId, kind });
  }

  private async queryEnumerateDevices(kindFilter?: 'audio' | 'video' | 'all'): Promise<MediaDevice[]> {
    try {
      const rawDevices = await navigator.mediaDevices.enumerateDevices();
      return rawDevices
        .filter((device) => {
          if (!kindFilter || kindFilter === 'audio') {
            return device.kind === 'audioinput';
          }
          if (kindFilter === 'video') {
            return device.kind === 'videoinput';
          }
          return true;
        })
        .map((device) => ({
          deviceId: device.deviceId,
          kind: device.kind as MediaDevice['kind'],
          label: device.label || (device.kind === 'audioinput' ? 'Micrófono del sistema' : 'Cámara del sistema'),
          groupId: device.groupId,
          isDefault: device.deviceId === 'default',
        }));
    } catch {
      return [];
    }
  }
}

export { PageMedia as Media };
export { SignalType, DataType } from '../types.mts';
export {
  mediaBodySchema,
  mediaDeviceSchema,
  mediaKindSchema,
  mediaPermissionStateSchema,
  mediaQueryPayloadSchema,
  mediaRequestPayloadSchema,
  mediaSelectPayloadSchema,
  mediaStatusSchema,
} from '../schema.mts';
export type {
  MediaBody,
  MediaDevice,
  MediaKind,
  MediaPermissionState,
  MediaQueryPayload,
  MediaRequestPayload,
  MediaSelectPayload,
  MediaStatus,
} from '../schema.mts';
export default PageMedia;
