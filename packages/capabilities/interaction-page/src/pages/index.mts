import { PAGES_INTERACTION_PAGE_CAPABILITY_ID } from '../constants.mjs';
import { OffscreenInteractionPage } from '../engine/offscreen.mjs';

export class PagesInteractionPage extends OffscreenInteractionPage {
  public static override readonly __ID__: string = PAGES_INTERACTION_PAGE_CAPABILITY_ID;

  public constructor(id: string = PagesInteractionPage.__ID__) {
    super(id);
  }
}

export default PagesInteractionPage;
