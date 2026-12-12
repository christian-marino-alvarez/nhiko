import type { SidePanelPropertyItem } from '@nhiko/capability-side-panel/types';
import type { WorkspaceLocaleLabels } from './constants.mts';
import { escapeHtml } from './helpers.mts';
import type { WorkspaceAppointmentItem, WorkspaceUiState } from './types.mts';

function collectLinkedQuestions(
  propertyId: string | undefined,
  properties: SidePanelPropertyItem[],
): string[] {
  const prop = propertyId ? properties.find((item) => item.id === propertyId) : undefined;
  const questions = prop
    ? prop.noteItems
        .filter((note) => note.tag === 'question' && note.text.trim().length > 0)
        .map((note) => note.text.trim())
    : [];
  return questions;
}

function buildPropertyOptionHtml(prop: SidePanelPropertyItem, selectedId: string): string {
  const safeId = escapeHtml(prop.id);
  const safeTitle = escapeHtml(prop.title);
  const selectedAttr = selectedId === prop.id ? ' selected' : '';
  const html = `<option value="${safeId}"${selectedAttr}>${safeTitle}</option>`;
  return html;
}

function renderAppointmentForm(
  properties: SidePanelPropertyItem[],
  uiState: WorkspaceUiState,
  labels: WorkspaceLocaleLabels,
): string {
  let formHtml = '';
  if (uiState.showNewAppointmentForm) {
    const propertyOptions = properties
      .map((prop) => buildPropertyOptionHtml(prop, uiState.newAppointmentPropertyId))
      .join('');
    const safePropLabel = escapeHtml(labels.appointments.propertyLabel);
    const safeNoProp = escapeHtml(labels.appointments.noPropertyOption);
    const safeDateLabel = escapeHtml(labels.appointments.dateLabel);
    const safeTimeLabel = escapeHtml(labels.appointments.timeLabel);
    const safeContactLabel = escapeHtml(labels.appointments.contactLabel);
    const safeAddressLabel = escapeHtml(labels.appointments.addressLabel);
    const safeNotesLabel = escapeHtml(labels.appointments.notesLabel);
    const safeCancelBtn = escapeHtml(labels.appointments.cancelFormBtn);
    const safeSaveBtn = escapeHtml(labels.appointments.saveAppointmentBtn);

    formHtml = `<section class="nh-card nh-card-gap" data-form-scope="appointment">
      <div class="nh-form-grid">
        <label class="nh-field">
          <span class="nh-field-label">${safePropLabel}</span>
          <select id="nh-appt-property" name="propertyId" class="nh-select">
            <option value="">${safeNoProp}</option>
            ${propertyOptions}
          </select>
        </label>
        <label class="nh-field">
          <span class="nh-field-label">${safeDateLabel}</span>
          <input id="nh-appt-date" name="date" class="nh-input" type="date" />
        </label>
        <label class="nh-field">
          <span class="nh-field-label">${safeTimeLabel}</span>
          <input id="nh-appt-time" name="time" class="nh-input" type="time" />
        </label>
        <label class="nh-field">
          <span class="nh-field-label">${safeContactLabel}</span>
          <input id="nh-appt-contact" name="contact" class="nh-input" type="text" />
        </label>
        <label class="nh-field">
          <span class="nh-field-label">${safeAddressLabel}</span>
          <input id="nh-appt-address" name="address" class="nh-input" type="text" />
        </label>
      </div>
      <label class="nh-field">
        <span class="nh-field-label">${safeNotesLabel}</span>
        <textarea id="nh-appt-notes" name="notes" class="nh-textarea" rows="2"></textarea>
      </label>
      <div class="nh-row-end">
        <button type="button" class="nh-btn-secondary" data-action="toggle-new-appointment">${safeCancelBtn}</button>
        <button type="button" class="nh-btn-primary" data-action="create-appointment">${safeSaveBtn}</button>
      </div>
    </section>`;
  }
  return formHtml;
}

function buildLinkedQuestionsHtml(
  questions: string[],
  labels: WorkspaceLocaleLabels,
): string {
  let html = '';
  if (questions.length > 0) {
    const safeHeading = escapeHtml(labels.appointments.linkedQuestionsTitle);
    const itemsHtml = questions
      .map((q) => {
        const safeQuestion = escapeHtml(q);
        return `<li>${safeQuestion}</li>`;
      })
      .join('');
    html = `<div class="nh-note-preview">
      <strong>${safeHeading}:</strong>
      <ul class="nh-bullet-list">${itemsHtml}</ul>
    </div>`;
  }
  return html;
}

function renderAppointmentCard(
  appt: WorkspaceAppointmentItem,
  properties: SidePanelPropertyItem[],
  labels: WorkspaceLocaleLabels,
): string {
  const linkedProp = appt.propertyId
    ? properties.find((p) => p.id === appt.propertyId)
    : undefined;
  const title = appt.propertyTitle || linkedProp?.title || labels.appointments.noPropertyOption;
  const questions = collectLinkedQuestions(appt.propertyId, properties);
  const questionsHtml = buildLinkedQuestionsHtml(questions, labels);

  const safeCompletedLabel = escapeHtml(labels.appointments.completedBadge);
  const safePendingLabel = escapeHtml(labels.appointments.pendingBadge);
  const statusBadge = appt.completed
    ? `<span class="nh-badge nh-badge-match-high">${safeCompletedLabel}</span>`
    : `<span class="nh-badge nh-badge-gold">${safePendingLabel}</span>`;
  const toggleLabel = appt.completed
    ? labels.appointments.markPending
    : labels.appointments.markCompleted;
  const safeToggleLabel = escapeHtml(toggleLabel);
  const safeDeleteLabel = escapeHtml(labels.appointments.deleteBtn);
  const safeApptId = escapeHtml(appt.id);
  const nextCompletedAttr = appt.completed ? 'false' : 'true';
  const safeDate = escapeHtml(appt.date);
  const safeTime = escapeHtml(appt.time);
  const timeSuffix = appt.time ? ` · ${safeTime}` : '';
  const safeTitle = escapeHtml(title);
  const safeContact = escapeHtml(appt.contact);
  const safeAddress = escapeHtml(appt.address);
  const safeNotes = escapeHtml(appt.notes);

  const contactHtml = appt.contact ? `<div class="nh-brand-subtitle">👤 ${safeContact}</div>` : '';
  const addressHtml = appt.address ? `<div class="nh-brand-subtitle">📍 ${safeAddress}</div>` : '';
  const notesHtml = appt.notes ? `<p class="nh-note-preview">${safeNotes}</p>` : '';

  const html = `<article class="nh-card">
    <div class="nh-card-top">
      <div class="nh-badge-row">
        ${statusBadge}
        <span class="nh-badge">📅 ${safeDate}${timeSuffix}</span>
      </div>
      <div class="nh-badge-row">
        <button type="button" class="nh-btn-secondary" data-action="toggle-appointment" data-id="${safeApptId}" data-completed="${nextCompletedAttr}">${safeToggleLabel}</button>
        <button type="button" class="nh-btn-danger" data-action="delete-appointment" data-id="${safeApptId}">${safeDeleteLabel}</button>
      </div>
    </div>
    <h3 class="nh-card-title">${safeTitle}</h3>
    ${contactHtml}
    ${addressHtml}
    ${notesHtml}
    ${questionsHtml}
  </article>`;
  return html;
}

function renderAppointmentsSection(
  items: WorkspaceAppointmentItem[],
  heading: string,
  sectionClass: string,
  properties: SidePanelPropertyItem[],
  labels: WorkspaceLocaleLabels,
): string {
  let html = '';
  if (items.length > 0) {
    const safeHeading = escapeHtml(heading);
    const cardsHtml = items.map((a) => renderAppointmentCard(a, properties, labels)).join('');
    html = `<section class="${sectionClass}">
      <h3 class="nh-day-heading">${safeHeading} (${items.length})</h3>
      <div class="nh-grid-2">${cardsHtml}</div>
    </section>`;
  }
  return html;
}

export function renderAppointmentsTab(params: {
  appointments: WorkspaceAppointmentItem[];
  properties: SidePanelPropertyItem[];
  uiState: WorkspaceUiState;
  labels: WorkspaceLocaleLabels;
}): string {
  const { appointments, properties, uiState, labels } = params;
  const safeTitle = escapeHtml(labels.appointments.title);
  const safeSubtitle = escapeHtml(labels.appointments.subtitle);
  const ctaLabel = uiState.showNewAppointmentForm
    ? labels.appointments.cancelFormBtn
    : labels.appointments.newAppointmentBtn;
  const safeCta = escapeHtml(ctaLabel);

  const headerHtml = `<div class="nh-section-header">
    <div>
      <h2 class="nh-section-title">${safeTitle}</h2>
      <p class="nh-section-subtitle">${safeSubtitle}</p>
    </div>
    <button type="button" class="nh-btn-primary" data-action="toggle-new-appointment">${safeCta}</button>
  </div>`;

  const formHtml = renderAppointmentForm(properties, uiState, labels);
  const upcoming = appointments.filter((item) => !item.completed);
  const past = appointments.filter((item) => item.completed);
  const upcomingHtml = renderAppointmentsSection(
    upcoming,
    labels.appointments.upcomingTitle,
    'nh-section-block',
    properties,
    labels,
  );
  const pastHtml = renderAppointmentsSection(
    past,
    labels.appointments.pastTitle,
    'nh-section-block',
    properties,
    labels,
  );

  const safeEmptyTitle = escapeHtml(labels.appointments.emptyTitle);
  const safeEmptyHint = escapeHtml(labels.appointments.emptyHint);
  const bodyHtml =
    appointments.length === 0
      ? `<div class="nh-empty">
          <h3 class="nh-empty-title">${safeEmptyTitle}</h3>
          <p class="nh-empty-hint">${safeEmptyHint}</p>
        </div>`
      : `${upcomingHtml}${pastHtml}`;

  const html = `${headerHtml}${formHtml}${bodyHtml}`;
  return html;
}
