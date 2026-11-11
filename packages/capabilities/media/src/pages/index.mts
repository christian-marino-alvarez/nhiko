import { Media } from '../base.mts';

export const PAGE_MEDIA_ID = 'media';

export class PageMedia extends Media {
  public static override readonly __ID__: string = PAGE_MEDIA_ID;

  public constructor(id: string = PAGE_MEDIA_ID) {
    super(id);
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
