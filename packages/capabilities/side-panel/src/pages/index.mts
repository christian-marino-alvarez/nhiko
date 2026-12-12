import {
  Capability,
  type Disposition,
  type Signal,
} from '@christian-marino-alvarez/uca-core';
import {
  DEFAULT_SIDE_PANEL_VIEW_BODY,
  DataType,
  PAGES_SIDE_PANEL_VIEW_CAPABILITY_ID,
  SignalType,
} from '../constants.mjs';
import { renderNativeSidePanelHtml } from '../renderer.mjs';
import {
  sidePanelViewActionSchema,
  sidePanelViewRenderPayloadSchema,
} from '../schema.mjs';
import type { RawStoredRequirements } from '../scoring.mjs';
import type { SidePanelViewAction, SidePanelViewBody } from '../types.mjs';

interface SidePanelViewRuntime {
  root: HTMLElement | null;
  onClick: (event: Event) => void;
}

const SIDE_PANEL_VIEW_RUNTIME = new WeakMap<PagesSidePanelView, SidePanelViewRuntime>();

export class PagesSidePanelView extends Capability<SidePanelViewBody> {
  public static readonly __ID__: string = PAGES_SIDE_PANEL_VIEW_CAPABILITY_ID;
  public static readonly AIM: string =
    'Render native Chrome Side Panel saved-properties HTML and emit DOM click actions';

  public static override disposition: Disposition<SidePanelViewBody> = {
    aim: {
      description: PagesSidePanelView.AIM,
      body: { ...DEFAULT_SIDE_PANEL_VIEW_BODY },
    },
    reactTo: [SignalType.VIEW_RENDER],
    inputs: [
      {
        signal: SignalType.VIEW_RENDER,
        type: DataType.VIEW_RENDER_PAYLOAD,
        schema: sidePanelViewRenderPayloadSchema,
        description: 'Render saved-properties HTML inside #sidepanel-root',
        handler: PagesSidePanelView.prototype.handleViewRender,
      },
    ],
    outputs: [
      {
        signal: SignalType.VIEW_ACTION,
        type: DataType.VIEW_ACTION_RESULT,
        schema: sidePanelViewActionSchema,
        description: 'Emit user star-rating, reset-rating, or remove action from #sidepanel-root',
      },
    ],
  };

  public constructor(id: string = PagesSidePanelView.__ID__) {
    super(id);
  }

  protected override onInnervated(): void {
    this.attachDelegateIfNeeded();
    queueMicrotask(() => {
      this.updateDisposition({ ready: true });
    });
  }

  protected override onDenervated(): void {
    this.detachDelegate();
  }

  private handleViewRender(signal: Signal): void {
    const parsed = sidePanelViewRenderPayloadSchema.safeParse(signal?.value ?? {});
    const root = this.attachDelegateIfNeeded();
    if (parsed.success && root) {
      const html = renderNativeSidePanelHtml({
        items: parsed.data.items,
        requirements: (parsed.data.requirements ?? null) as RawStoredRequirements | null,
        highlightedPropertyId: parsed.data.highlightedPropertyId ?? null,
        language: parsed.data.language,
      });
      root.innerHTML = html;
    }
  }

  private attachDelegateIfNeeded(): HTMLElement | null {
    const root =
      typeof document !== 'undefined' ? document.getElementById('sidepanel-root') : null;
    const existing = SIDE_PANEL_VIEW_RUNTIME.get(this);
    if (root && existing?.root !== root) {
      this.detachDelegate();
      const onClick = (event: Event): void => {
        const actionPayload = this.resolveViewActionFromTarget(event.target);
        if (actionPayload) {
          this.pulse(SignalType.VIEW_ACTION, actionPayload);
        }
      };
      root.addEventListener('click', onClick);
      SIDE_PANEL_VIEW_RUNTIME.set(this, { root, onClick });
    }
    return root;
  }

  private detachDelegate(): void {
    const existing = SIDE_PANEL_VIEW_RUNTIME.get(this);
    if (existing?.root) {
      existing.root.removeEventListener('click', existing.onClick);
    }
    SIDE_PANEL_VIEW_RUNTIME.delete(this);
  }

  private buildRateAction(el: Element | null, propertyId: string): SidePanelViewAction | null {
    const ratingNum = Number(el?.getAttribute('data-rating'));
    const isValid = Number.isInteger(ratingNum) && ratingNum >= 1 && ratingNum <= 5;
    return isValid ? { action: 'rate', propertyId, rating: ratingNum } : null;
  }

  private resolveViewActionFromTarget(target: EventTarget | null): SidePanelViewAction | null {
    const el = target instanceof Element ? target.closest('[data-action]') : null;
    const rawAction = el?.getAttribute('data-action') ?? '';
    const propertyId = el?.getAttribute('data-id')?.trim() ?? '';
    let resolved: SidePanelViewAction | null = null;

    switch (rawAction) {
      case 'open-workspace':
        resolved = {
          action: 'open-workspace',
          ...(propertyId ? { propertyId } : {}),
          tab: 'properties',
        };
        break;
      case 'rate':
        resolved = propertyId ? this.buildRateAction(el, propertyId) : null;
        break;
      case 'reset-rate':
        resolved = propertyId ? { action: 'rate', propertyId, rating: null } : null;
        break;
      case 'remove':
        resolved = propertyId ? { action: 'remove', propertyId } : null;
        break;
      default:
        break;
    }
    return resolved;
  }
}

export { SignalType, DataType } from '../constants.mjs';
export default PagesSidePanelView;
