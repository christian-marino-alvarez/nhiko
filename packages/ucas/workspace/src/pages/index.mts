import {
  type Cooky,
  type Disposition,
  onDispositionEqual,
  onDispositionPresent,
  type Signal,
  Uca,
} from '@christian-marino-alvarez/uca-core';
import { Css } from '@nhiko/capability-css/pages';
import {
  appliedResultSchema as cssAppliedResultSchema,
  applyPayloadSchema as cssApplyPayloadSchema,
  errorSchema as cssErrorSchema,
  mountedResultSchema as cssMountedResultSchema,
  mountPayloadSchema as cssMountPayloadSchema,
} from '@nhiko/capability-css/schema';
import { Material } from '@nhiko/capability-material/pages';
import {
  errorSchema as materialErrorSchema,
  materialModelSchema,
  queryRequestSchema as materialQueryRequestSchema,
} from '@nhiko/capability-material/schema';
import { WebComponent } from '@nhiko/capability-web-component/pages';
import {
  errorSchema as componentErrorSchema,
  eventContextSchema,
  renderedResultSchema,
  renderPayloadSchema as componentRenderPayloadSchema,
  updatedResultSchema,
  updatePayloadSchema as componentUpdatePayloadSchema,
} from '@nhiko/capability-web-component/schema';
import type { UpdatePayload } from '@nhiko/capability-web-component/types';
import { Heading } from '@nhiko/uca-heading/pages';
import {
  bodySchema as headingBodySchema,
  errorSchema as headingErrorSchema,
} from '@nhiko/uca-heading/schema';
import { Paragraph } from '@nhiko/uca-paragraph/pages';
import {
  bodySchema as paragraphBodySchema,
  errorSchema as paragraphErrorSchema,
} from '@nhiko/uca-paragraph/schema';
import { Picture } from '@nhiko/uca-picture/pages';
import {
  bodySchema as pictureBodySchema,
  errorSchema as pictureErrorSchema,
} from '@nhiko/uca-picture/schema';
import {
  DataType,
  SignalType,
  WORKSPACE_BRAND_TEXT_SELECTOR,
  WORKSPACE_CHILD_DATA_TYPES,
  WORKSPACE_CHILD_SIGNALS,
  WORKSPACE_CONTENT_EVENTS,
  WORKSPACE_CONTENT_HOST_SELECTOR,
  WORKSPACE_CONTENT_SLOT_ID,
  WORKSPACE_DEFAULT_LANGUAGE,
  WORKSPACE_LOGO_DATA_URI,
  WORKSPACE_LOGO_ID,
  WORKSPACE_LOGO_SLOT_SELECTOR,
  WORKSPACE_MATERIAL_DIMENSIONS,
  WORKSPACE_NAV_EVENTS,
  WORKSPACE_NAV_HOST_SELECTOR,
  WORKSPACE_NAV_SLOT_ID,
  WORKSPACE_ROOT_ELEMENT_ID,
  WORKSPACE_SHELL_ELEMENT_ID,
  WORKSPACE_SHELL_MARKUP,
  WORKSPACE_STYLES_ELEMENT_ID,
  WORKSPACE_SUBTITLE_ID,
  WORKSPACE_TITLE_ID,
  WORKSPACE_UCA_ID,
} from '../constants.mts';
import {
  createDefaultBookmarksState,
  createDefaultEnginesStatus,
  createDefaultUiState,
  resolveWorkspaceLabels,
} from '../helpers.mts';
import {
  buildClearedPendingPatch,
  buildComponentRenderedPatch,
  buildComponentUpdatedPatch,
  buildEventDispositionPatch,
  buildHashChangedPatch,
  buildRenderDispositionPatch,
  buildToastPatch,
} from '../patch-helpers.mts';
import { renderWorkspaceContentHtml, renderWorkspaceNavHtml } from '../renderer.mts';
import {
  workspaceAppointmentActionSchema,
  workspaceBookmarksActionSchema,
  workspaceHashChangedPayloadSchema,
  workspaceHistoryActionSchema,
  workspaceProfileActionSchema,
  workspacePropertyActionSchema,
  workspaceRenderedResultSchema,
  workspaceRenderPayloadSchema,
  workspaceStorageActionSchema,
  workspaceToastShowPayloadSchema,
  workspaceUtilityActionSchema,
} from '../schema.mts';
import { WORKSPACE_SCOPED_CSS } from '../styles.mts';
import type {
  WorkspaceAppointmentAction,
  WorkspaceBody,
  WorkspaceBookmarksAction,
  WorkspaceHistoryAction,
  WorkspaceProfileAction,
  WorkspacePropertyAction,
  WorkspaceRenderedResult,
  WorkspaceStorageAction,
  WorkspaceUtilityAction,
} from '../types.mts';

export class WorkspaceUca extends Uca<WorkspaceBody> {
  public static readonly __ID__: string = WORKSPACE_UCA_ID;
  public static readonly AIM: string =
    'Orchestrate the full-tab Nhiko Workspace UI using M3 UCAs (Picture, Heading, Paragraph) and Pages capabilities (Css, Material, WebComponent) with zero direct DOM access';

  public static override disposition: Disposition<WorkspaceBody> = {
    aim: {
      description: WorkspaceUca.AIM,
      body: {} as WorkspaceBody,
    },
    reactTo: [
      SignalType.RENDER,
      SignalType.HASH_CHANGED,
      SignalType.TOAST_SHOW,
      WORKSPACE_CHILD_SIGNALS.CSS_MOUNTED,
      WORKSPACE_CHILD_SIGNALS.CSS_APPLIED,
      WORKSPACE_CHILD_SIGNALS.CSS_ERROR,
      WORKSPACE_CHILD_SIGNALS.MATERIAL_PROVIDED,
      WORKSPACE_CHILD_SIGNALS.MATERIAL_ERROR,
      WORKSPACE_CHILD_SIGNALS.COMPONENT_RENDERED,
      WORKSPACE_CHILD_SIGNALS.COMPONENT_UPDATED,
      WORKSPACE_CHILD_SIGNALS.COMPONENT_EVENT,
      WORKSPACE_CHILD_SIGNALS.COMPONENT_ERROR,
      WORKSPACE_CHILD_SIGNALS.PICTURE_CREATED,
      WORKSPACE_CHILD_SIGNALS.PICTURE_ERROR,
      WORKSPACE_CHILD_SIGNALS.HEADING_CREATED,
      WORKSPACE_CHILD_SIGNALS.HEADING_ERROR,
      WORKSPACE_CHILD_SIGNALS.PARAGRAPH_CREATED,
      WORKSPACE_CHILD_SIGNALS.PARAGRAPH_ERROR,
    ],
    inputs: [
      {
        signal: SignalType.RENDER,
        type: DataType.RENDER_PAYLOAD,
        schema: workspaceRenderPayloadSchema,
        description: 'Render or refresh the full-tab workspace with current storage, bookmarks, and engines data',
        handler: WorkspaceUca.prototype.handleRender,
      },
      {
        signal: SignalType.HASH_CHANGED,
        type: DataType.HASH_CHANGED_PAYLOAD,
        schema: workspaceHashChangedPayloadSchema,
        description: 'Apply an external URL hash route change into active tab and notes drawer state',
        handler: WorkspaceUca.prototype.handleHashChanged,
      },
      {
        signal: SignalType.TOAST_SHOW,
        type: DataType.TOAST_SHOW_PAYLOAD,
        schema: workspaceToastShowPayloadSchema,
        description: 'Display a localized status toast message inside workspace overlay',
        handler: WorkspaceUca.prototype.handleToastShow,
      },
      {
        signal: WORKSPACE_CHILD_SIGNALS.CSS_MOUNTED,
        type: WORKSPACE_CHILD_DATA_TYPES.CSS_MOUNTED_RESULT,
        schema: cssMountedResultSchema,
        description: 'Root M3 CSS tokens mounted in document',
        handler: WorkspaceUca.prototype.handleCssMounted,
      },
      {
        signal: WORKSPACE_CHILD_SIGNALS.CSS_APPLIED,
        type: WORKSPACE_CHILD_DATA_TYPES.CSS_APPLIED_RESULT,
        schema: cssAppliedResultSchema,
        description: 'Scoped workspace CSS stylesheet applied to document',
        handler: WorkspaceUca.prototype.handleCssApplied,
      },
      {
        signal: WORKSPACE_CHILD_SIGNALS.CSS_ERROR,
        type: WORKSPACE_CHILD_DATA_TYPES.CSS_ERROR,
        schema: cssErrorSchema,
        description: 'CSS capability error notification',
        handler: WorkspaceUca.prototype.handleChildError,
      },
      {
        signal: WORKSPACE_CHILD_SIGNALS.MATERIAL_PROVIDED,
        type: WORKSPACE_CHILD_DATA_TYPES.MATERIAL_MODEL,
        schema: materialModelSchema,
        description: 'Material Design 3 spatial model provided for workspace viewport',
        handler: WorkspaceUca.prototype.handleMaterialProvided,
      },
      {
        signal: WORKSPACE_CHILD_SIGNALS.MATERIAL_ERROR,
        type: WORKSPACE_CHILD_DATA_TYPES.MATERIAL_ERROR,
        schema: materialErrorSchema,
        description: 'Material capability error notification',
        handler: WorkspaceUca.prototype.handleChildError,
      },
      {
        signal: WORKSPACE_CHILD_SIGNALS.COMPONENT_RENDERED,
        type: WORKSPACE_CHILD_DATA_TYPES.COMPONENT_RENDERED_RESULT,
        schema: renderedResultSchema,
        description: 'WebComponent shell or dynamic slot rendered in Light DOM',
        handler: WorkspaceUca.prototype.handleWebComponentRendered,
      },
      {
        signal: WORKSPACE_CHILD_SIGNALS.COMPONENT_UPDATED,
        type: WORKSPACE_CHILD_DATA_TYPES.COMPONENT_UPDATED_RESULT,
        schema: updatedResultSchema,
        description: 'WebComponent dynamic nav or content slot updated in Light DOM',
        handler: WorkspaceUca.prototype.handleWebComponentUpdated,
      },
      {
        signal: WORKSPACE_CHILD_SIGNALS.COMPONENT_EVENT,
        type: WORKSPACE_CHILD_DATA_TYPES.COMPONENT_EVENT_CONTEXT,
        schema: eventContextSchema,
        description: 'Delegated DOM click, input, or change interaction from WebComponent',
        handler: WorkspaceUca.prototype.handleWebComponentEvent,
      },
      {
        signal: WORKSPACE_CHILD_SIGNALS.COMPONENT_ERROR,
        type: WORKSPACE_CHILD_DATA_TYPES.COMPONENT_ERROR,
        schema: componentErrorSchema,
        description: 'WebComponent capability error notification',
        handler: WorkspaceUca.prototype.handleChildError,
      },
      {
        signal: WORKSPACE_CHILD_SIGNALS.PICTURE_CREATED,
        type: WORKSPACE_CHILD_DATA_TYPES.PICTURE_BODY,
        schema: pictureBodySchema,
        description: 'Brand logo Picture UCA rendered inside #workspace-logo-slot',
        handler: WorkspaceUca.prototype.handlePictureCreated,
      },
      {
        signal: WORKSPACE_CHILD_SIGNALS.PICTURE_ERROR,
        type: WORKSPACE_CHILD_DATA_TYPES.PICTURE_ERROR,
        schema: pictureErrorSchema,
        description: 'Picture UCA error notification',
        handler: WorkspaceUca.prototype.handleChildError,
      },
      {
        signal: WORKSPACE_CHILD_SIGNALS.HEADING_CREATED,
        type: WORKSPACE_CHILD_DATA_TYPES.HEADING_BODY,
        schema: headingBodySchema,
        description: 'Brand title Heading UCA rendered inside #workspace-brand-text',
        handler: WorkspaceUca.prototype.handleHeadingCreated,
      },
      {
        signal: WORKSPACE_CHILD_SIGNALS.HEADING_ERROR,
        type: WORKSPACE_CHILD_DATA_TYPES.HEADING_ERROR,
        schema: headingErrorSchema,
        description: 'Heading UCA error notification',
        handler: WorkspaceUca.prototype.handleChildError,
      },
      {
        signal: WORKSPACE_CHILD_SIGNALS.PARAGRAPH_CREATED,
        type: WORKSPACE_CHILD_DATA_TYPES.PARAGRAPH_BODY,
        schema: paragraphBodySchema,
        description: 'Brand subtitle Paragraph UCA rendered inside #workspace-brand-text',
        handler: WorkspaceUca.prototype.handleParagraphCreated,
      },
      {
        signal: WORKSPACE_CHILD_SIGNALS.PARAGRAPH_ERROR,
        type: WORKSPACE_CHILD_DATA_TYPES.PARAGRAPH_ERROR,
        schema: paragraphErrorSchema,
        description: 'Paragraph UCA error notification',
        handler: WorkspaceUca.prototype.handleChildError,
      },
    ],
    outputs: [
      {
        signal: SignalType.RENDERED,
        type: DataType.RENDERED_RESULT,
        schema: workspaceRenderedResultSchema,
        description: 'Emitted when workspace slots finish rendering for a workspace.render cycle',
      },
      {
        signal: SignalType.PROPERTY_ACTION,
        type: DataType.PROPERTY_ACTION_RESULT,
        schema: workspacePropertyActionSchema,
        description: 'User rating, removal, or note action on a saved property',
      },
      {
        signal: SignalType.APPOINTMENT_ACTION,
        type: DataType.APPOINTMENT_ACTION_RESULT,
        schema: workspaceAppointmentActionSchema,
        description: 'User appointment creation, completion toggle, or deletion action',
      },
      {
        signal: SignalType.HISTORY_ACTION,
        type: DataType.HISTORY_ACTION_RESULT,
        schema: workspaceHistoryActionSchema,
        description: 'User browsing history deletion or clear action',
      },
      {
        signal: SignalType.PROFILE_ACTION,
        type: DataType.PROFILE_ACTION_RESULT,
        schema: workspaceProfileActionSchema,
        description: 'User profile name or requirement chip update action',
      },
      {
        signal: SignalType.STORAGE_ACTION,
        type: DataType.STORAGE_ACTION_RESULT,
        schema: workspaceStorageActionSchema,
        description: 'User storage key deletion or full local wipe confirmation action',
      },
      {
        signal: SignalType.BOOKMARKS_ACTION,
        type: DataType.BOOKMARKS_ACTION_RESULT,
        schema: workspaceBookmarksActionSchema,
        description: 'User bookmark permission request or sync trigger action',
      },
      {
        signal: SignalType.UTILITY_ACTION,
        type: DataType.UTILITY_ACTION_RESULT,
        schema: workspaceUtilityActionSchema,
        description: 'Browser utility request (copy-text, download-json, inspect-engines, replace-hash, download-logs, clear-logs)',
      },
      { signal: WORKSPACE_CHILD_SIGNALS.CSS_MOUNT, type: WORKSPACE_CHILD_DATA_TYPES.CSS_MOUNT_PAYLOAD, schema: cssMountPayloadSchema, description: 'Mount root M3 CSS tokens' },
      { signal: WORKSPACE_CHILD_SIGNALS.CSS_APPLY, type: WORKSPACE_CHILD_DATA_TYPES.CSS_APPLY_PAYLOAD, schema: cssApplyPayloadSchema, description: 'Apply scoped workspace CSS stylesheet' },
      { signal: WORKSPACE_CHILD_SIGNALS.MATERIAL_QUERY, type: WORKSPACE_CHILD_DATA_TYPES.MATERIAL_QUERY_REQUEST, schema: materialQueryRequestSchema, description: 'Query M3 spatial model for workspace viewport' },
      { signal: WORKSPACE_CHILD_SIGNALS.COMPONENT_RENDER, type: WORKSPACE_CHILD_DATA_TYPES.COMPONENT_RENDER_PAYLOAD, schema: componentRenderPayloadSchema, description: 'Render shell or dynamic WebComponent slot' },
      { signal: WORKSPACE_CHILD_SIGNALS.COMPONENT_UPDATE, type: WORKSPACE_CHILD_DATA_TYPES.COMPONENT_UPDATE_PAYLOAD, schema: componentUpdatePayloadSchema, description: 'Update dynamic nav or content WebComponent slot' },
      { signal: WORKSPACE_CHILD_SIGNALS.PICTURE_RENDER, type: WORKSPACE_CHILD_DATA_TYPES.PICTURE_BODY, schema: pictureBodySchema, description: 'Render workspace brand logo via Picture UCA' },
      { signal: WORKSPACE_CHILD_SIGNALS.HEADING_RENDER, type: WORKSPACE_CHILD_DATA_TYPES.HEADING_BODY, schema: headingBodySchema, description: 'Render workspace brand title via Heading UCA' },
      { signal: WORKSPACE_CHILD_SIGNALS.PARAGRAPH_RENDER, type: WORKSPACE_CHILD_DATA_TYPES.PARAGRAPH_BODY, schema: paragraphBodySchema, description: 'Render workspace brand subtitle via Paragraph UCA' },
    ],
  };

  public constructor(id: string = WorkspaceUca.__ID__) {
    super(id);
  }

  protected override catalog(): Cooky {
    return [
      this.addToCatalog(Css, { source: `${this.id}:${Css.__ID__}` }),
      this.addToCatalog(Material, { source: `${this.id}:${Material.__ID__}` }),
      this.addToCatalog(WebComponent, { source: `${this.id}:${WebComponent.__ID__}` }),
      this.addToCatalog(Picture, { source: `${this.id}:${Picture.__ID__}` }),
      this.addToCatalog(Heading, { source: `${this.id}:${Heading.__ID__}` }),
      this.addToCatalog(Paragraph, { source: `${this.id}:${Paragraph.__ID__}` }),
    ];
  }

  private handleRender(signal: Signal): void {
    const parsed = workspaceRenderPayloadSchema.safeParse(signal?.value ?? {});
    if (parsed.success) {
      const patch = buildRenderDispositionPatch(this.body, parsed.data);
      this.updateDisposition(patch);
    }
  }

  private handleHashChanged(signal: Signal): void {
    const parsed = workspaceHashChangedPayloadSchema.safeParse(signal?.value ?? {});
    if (parsed.success) {
      const patch = buildHashChangedPatch(this.body, parsed.data);
      this.updateDisposition(patch);
    }
  }

  private handleToastShow(signal: Signal): void {
    const parsed = workspaceToastShowPayloadSchema.safeParse(signal?.value ?? {});
    if (parsed.success) {
      const patch = buildToastPatch(this.body, parsed.data.message);
      this.updateDisposition(patch);
    }
  }

  private handleCssMounted(_signal: Signal): void {
    if (this.body?.bootPhase === 'css-mount') {
      const cleared = buildClearedPendingPatch();
      this.updateDisposition({ ...cleared, bootPhase: 'material-query' });
    }
  }

  private handleMaterialProvided(_signal: Signal): void {
    if (this.body?.bootPhase === 'material-query') {
      const cleared = buildClearedPendingPatch();
      this.updateDisposition({ ...cleared, bootPhase: 'css-apply' });
    }
  }

  private handleCssApplied(signal: Signal): void {
    const value = (signal?.value ?? {}) as { elementId?: string };
    const matchesTarget = !value.elementId || value.elementId === WORKSPACE_STYLES_ELEMENT_ID;
    if (this.body?.bootPhase === 'css-apply' && matchesTarget) {
      const cleared = buildClearedPendingPatch();
      this.updateDisposition({ ...cleared, bootPhase: 'shell-render' });
    }
  }

  private handlePictureCreated(_signal: Signal): void {
    if (this.body?.bootPhase === 'logo-render') {
      const cleared = buildClearedPendingPatch();
      this.updateDisposition({ ...cleared, bootPhase: 'title-render' });
    }
  }

  private handleHeadingCreated(_signal: Signal): void {
    if (this.body?.bootPhase === 'title-render') {
      const cleared = buildClearedPendingPatch();
      this.updateDisposition({ ...cleared, bootPhase: 'subtitle-render' });
    }
  }

  private handleParagraphCreated(_signal: Signal): void {
    if (this.body?.bootPhase === 'subtitle-render') {
      const cleared = buildClearedPendingPatch();
      this.updateDisposition({ ...cleared, bootPhase: 'nav-render' });
    }
  }

  private handleWebComponentRendered(signal: Signal): void {
    const parsed = renderedResultSchema.safeParse(signal?.value ?? {});
    const elementId = parsed.success ? parsed.data.elementId : '';
    const patch = elementId ? buildComponentRenderedPatch(this.body, elementId) : null;
    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private handleWebComponentUpdated(signal: Signal): void {
    const parsed = updatedResultSchema.safeParse(signal?.value ?? {});
    const elementId = parsed.success ? parsed.data.elementId : '';
    const patch = elementId ? buildComponentUpdatedPatch(this.body, elementId) : null;
    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private handleWebComponentEvent(signal: Signal): void {
    const parsed = eventContextSchema.safeParse(signal?.value ?? {});
    const patch = parsed.success ? buildEventDispositionPatch(this.body, parsed.data) : null;
    if (patch) {
      this.updateDisposition(patch);
    }
  }

  private handleChildError(_signal: Signal): void {}

  @onDispositionEqual('bootPhase', 'css-mount')
  private onBootCssMount(): void {
    this.pulse(WORKSPACE_CHILD_SIGNALS.CSS_MOUNT, {});
  }

  @onDispositionEqual('bootPhase', 'material-query')
  private onBootMaterialQuery(): void {
    this.pulse(WORKSPACE_CHILD_SIGNALS.MATERIAL_QUERY, {
      dimensions: WORKSPACE_MATERIAL_DIMENSIONS,
    });
  }

  @onDispositionEqual('bootPhase', 'css-apply')
  private onBootCssApply(): void {
    this.pulse(WORKSPACE_CHILD_SIGNALS.CSS_APPLY, {
      elementId: WORKSPACE_STYLES_ELEMENT_ID,
      cssText: WORKSPACE_SCOPED_CSS,
    });
  }

  @onDispositionEqual('bootPhase', 'shell-render')
  private onBootShellRender(): void {
    this.pulse(WORKSPACE_CHILD_SIGNALS.COMPONENT_RENDER, {
      elementId: WORKSPACE_SHELL_ELEMENT_ID,
      containerElement: `#${WORKSPACE_ROOT_ELEMENT_ID}`,
      tag: 'div',
      content: WORKSPACE_SHELL_MARKUP,
    });
  }

  @onDispositionEqual('bootPhase', 'logo-render')
  private onBootLogoRender(): void {
    this.pulse(WORKSPACE_CHILD_SIGNALS.PICTURE_RENDER, {
      id: WORKSPACE_LOGO_ID,
      elementId: WORKSPACE_LOGO_ID,
      parentTo: WORKSPACE_LOGO_SLOT_SELECTOR,
      src: WORKSPACE_LOGO_DATA_URI,
      width: 40,
      height: 40,
      alt: 'Nhiko',
    });
  }

  @onDispositionEqual('bootPhase', 'title-render')
  private onBootTitleRender(): void {
    const labels = resolveWorkspaceLabels(this.body?.latestRenderPayload?.language);
    this.pulse(WORKSPACE_CHILD_SIGNALS.HEADING_RENDER, {
      id: WORKSPACE_TITLE_ID,
      elementId: WORKSPACE_TITLE_ID,
      parentTo: WORKSPACE_BRAND_TEXT_SELECTOR,
      importance: 2,
      content: labels.brandTitle,
    });
  }

  @onDispositionEqual('bootPhase', 'subtitle-render')
  private onBootSubtitleRender(): void {
    const labels = resolveWorkspaceLabels(this.body?.latestRenderPayload?.language);
    this.pulse(WORKSPACE_CHILD_SIGNALS.PARAGRAPH_RENDER, {
      id: WORKSPACE_SUBTITLE_ID,
      elementId: WORKSPACE_SUBTITLE_ID,
      parentTo: WORKSPACE_BRAND_TEXT_SELECTOR,
      content: labels.brandSubtitle,
    });
  }

  @onDispositionEqual('bootPhase', 'nav-render')
  private onBootNavRender(): void {
    const payload = this.body?.latestRenderPayload;
    const uiState = this.body?.uiState ?? createDefaultUiState();
    const content = renderWorkspaceNavHtml({
      storageEntries: payload?.storageEntries ?? {},
      uiState,
      language: payload?.language ?? WORKSPACE_DEFAULT_LANGUAGE,
    });
    this.pulse(WORKSPACE_CHILD_SIGNALS.COMPONENT_RENDER, {
      elementId: WORKSPACE_NAV_SLOT_ID,
      containerElement: WORKSPACE_NAV_HOST_SELECTOR,
      tag: 'div',
      attributes: { class: 'nh-nav-slot' },
      content,
      events: WORKSPACE_NAV_EVENTS,
      delegate: true,
    });
  }

  @onDispositionEqual('bootPhase', 'content-render')
  private onBootContentRender(): void {
    const payload = this.body?.latestRenderPayload;
    const rawUiState = this.body?.uiState ?? createDefaultUiState();
    const toastExpiresAt = this.body?.toastExpiresAt;
    const hasActiveToast = Boolean(
      rawUiState.toastMessage &&
        typeof toastExpiresAt === 'number' &&
        Date.now() < toastExpiresAt,
    );
    const uiState = hasActiveToast ? rawUiState : { ...rawUiState, toastMessage: null };
    const bookmarksState = payload?.bookmarksState ?? createDefaultBookmarksState();
    const enginesStatus = payload?.enginesStatus ?? createDefaultEnginesStatus();
    const toastId = this.body?.toastId ?? 0;
    const rendered = renderWorkspaceContentHtml({
      storageEntries: payload?.storageEntries ?? {},
      bookmarksState,
      enginesStatus,
      uiState,
      language: payload?.language ?? WORKSPACE_DEFAULT_LANGUAGE,
      highlightedPropertyId: payload?.initialPropertyId ?? uiState.notesPropertyId,
      toastId,
    });
    this.pulse(WORKSPACE_CHILD_SIGNALS.COMPONENT_RENDER, {
      elementId: WORKSPACE_CONTENT_SLOT_ID,
      containerElement: WORKSPACE_CONTENT_HOST_SELECTOR,
      tag: 'div',
      attributes: { class: 'nh-content-slot' },
      content: rendered.html,
      events: WORKSPACE_CONTENT_EVENTS,
      delegate: true,
      preserveFocus: true,
    });
  }

  @onDispositionPresent<UpdatePayload>('pendingNavUpdate')
  private onPendingNavUpdatePresent(payload: UpdatePayload): void {
    this.pulse(WORKSPACE_CHILD_SIGNALS.COMPONENT_UPDATE, payload);
  }

  @onDispositionPresent<UpdatePayload>('pendingContentUpdate')
  private onPendingContentUpdatePresent(payload: UpdatePayload): void {
    this.pulse(WORKSPACE_CHILD_SIGNALS.COMPONENT_UPDATE, payload);
  }

  @onDispositionPresent<WorkspaceRenderedResult>('pendingRendered')
  private onPendingRenderedPresent(payload: WorkspaceRenderedResult): void {
    this.pulse(SignalType.RENDERED, payload);
  }

  @onDispositionPresent<WorkspacePropertyAction>('pendingPropertyAction')
  private onPendingPropertyActionPresent(payload: WorkspacePropertyAction): void {
    this.pulse(SignalType.PROPERTY_ACTION, payload);
  }

  @onDispositionPresent<WorkspaceAppointmentAction>('pendingAppointmentAction')
  private onPendingAppointmentActionPresent(payload: WorkspaceAppointmentAction): void {
    this.pulse(SignalType.APPOINTMENT_ACTION, payload);
  }

  @onDispositionPresent<WorkspaceHistoryAction>('pendingHistoryAction')
  private onPendingHistoryActionPresent(payload: WorkspaceHistoryAction): void {
    this.pulse(SignalType.HISTORY_ACTION, payload);
  }

  @onDispositionPresent<WorkspaceProfileAction>('pendingProfileAction')
  private onPendingProfileActionPresent(payload: WorkspaceProfileAction): void {
    this.pulse(SignalType.PROFILE_ACTION, payload);
  }

  @onDispositionPresent<WorkspaceStorageAction>('pendingStorageAction')
  private onPendingStorageActionPresent(payload: WorkspaceStorageAction): void {
    this.pulse(SignalType.STORAGE_ACTION, payload);
  }

  @onDispositionPresent<WorkspaceBookmarksAction>('pendingBookmarksAction')
  private onPendingBookmarksActionPresent(payload: WorkspaceBookmarksAction): void {
    this.pulse(SignalType.BOOKMARKS_ACTION, payload);
  }

  @onDispositionPresent<WorkspaceUtilityAction>('pendingUtilityAction')
  private onPendingUtilityActionPresent(payload: WorkspaceUtilityAction): void {
    this.pulse(SignalType.UTILITY_ACTION, payload);
  }
}

export { SignalType, DataType } from '../constants.mts';
export default WorkspaceUca;
