import { Media } from '../base.mts';

export const OFFSCREEN_MEDIA_ID = 'offscreen-media';
export const __OFFSCREEN_REASONS__ = ['USER_MEDIA'] as const;

export class OffscreenMedia extends Media {
  public static override readonly __ID__: string = OFFSCREEN_MEDIA_ID;
  public static readonly __OFFSCREEN_REASONS__ = __OFFSCREEN_REASONS__;

  public constructor(id: string = OFFSCREEN_MEDIA_ID) {
    super(id);
  }
}

export { OffscreenMedia as Media };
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
export default OffscreenMedia;

