import type { Disposition } from '@christian-marino-alvarez/uca-core';
import { Bookmarks } from '../base.mts';
import {
  BOOKMARKS_PERMISSION_NAME,
  DEFAULT_BOOKMARKS_BODY,
  PAGES_BOOKMARKS_CAPABILITY_ID,
} from '../constants.mts';
import type { BookmarksBody, PermissionPayload } from '../types.mts';

/** Pages-scoped Bookmarks capability supporting interactive chrome.permissions.request. */
export class PagesBookmarks extends Bookmarks {
  public static override readonly __ID__: string = PAGES_BOOKMARKS_CAPABILITY_ID;
  public static override readonly AIM: string =
    'Interactive browser bookmarks permission and property bookmark sync for Extension Pages';

  public static override disposition: Disposition<BookmarksBody> = {
    ...Bookmarks.disposition,
    aim: {
      description: PagesBookmarks.AIM,
      body: { ...DEFAULT_BOOKMARKS_BODY, items: [] },
    },
  };

  public constructor(id: string = PagesBookmarks.__ID__) {
    super(id);
  }

  protected override async resolveRequestPermission(
    requestId?: string,
  ): Promise<PermissionPayload> {
    let granted = false;
    if (typeof chrome !== 'undefined' && chrome.permissions?.request) {
      granted = await chrome.permissions.request({
        permissions: [BOOKMARKS_PERMISSION_NAME],
      });
    } else {
      granted = await this.hasBookmarksPermission();
    }
    const payload: PermissionPayload = { granted, requestId };
    return payload;
  }
}

export { SignalType, DataType } from '../constants.mts';
export * from '../schema.mts';
export * from '../types.mts';
export * from '../helpers.mts';
