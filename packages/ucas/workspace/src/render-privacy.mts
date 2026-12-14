import {
  WORKSPACE_OS_PLATFORMS,
  WORKSPACE_STORAGE_KEYS,
  type WorkspaceLocaleLabels,
} from './constants.mts';
import {
  escapeHtml,
  formatByteSize,
  maskSensitiveText,
  type WorkspaceDataset,
} from './helpers.mts';
import type {
  WorkspaceBookmarksState,
  WorkspaceEnginesStatus,
  WorkspaceStorageKeyEntry,
  WorkspaceUiState,
} from './types.mts';

function renderFiveEnginesMap(params: {
  dataset: WorkspaceDataset;
  bookmarksState: WorkspaceBookmarksState;
  enginesStatus: WorkspaceEnginesStatus;
  labels: WorkspaceLocaleLabels;
}): string {
  const { dataset, bookmarksState, enginesStatus, labels } = params;
  const ec = labels.personalData.engineCards;
  const localBytes = dataset.storageKeys.reduce((acc, item) => acc + item.bytes, 0);
  const localBytesText = formatByteSize(localBytes);
  const sessionBytesText = formatByteSize(enginesStatus.sessionBytes);
  const bookmarkAccess = bookmarksState.granted ? ec.grantedLabel : ec.notGrantedLabel;

  const cards = [
    {
      title: ec.bookmarksTitle,
      desc: ec.bookmarksDesc,
      stat: `${bookmarkAccess} · ${bookmarksState.syncedCount}`,
    },
    {
      title: ec.localTitle,
      desc: ec.localDesc,
      stat: `${dataset.storageKeys.length} ${ec.keysUnit} · ${localBytesText}`,
    },
    {
      title: ec.indexedDbTitle,
      desc: ec.indexedDbDesc,
      stat: `${enginesStatus.pagesCount} ${ec.pagesUnit} · ${enginesStatus.memoriesCount} ${ec.memoriesUnit}`,
    },
    {
      title: ec.sessionTitle,
      desc: ec.sessionDesc,
      stat: `${enginesStatus.sessionKeysCount} ${ec.keysUnit} · ${sessionBytesText}`,
    },
    {
      title: ec.cacheTitle,
      desc: ec.cacheDesc,
      stat: `${enginesStatus.cacheModelsCount} ${ec.modelsUnit}`,
    },
  ];

  const cardsHtml = cards
    .map((card) => {
      const safeTitle = escapeHtml(card.title);
      const safeStat = escapeHtml(card.stat);
      const safeDesc = escapeHtml(card.desc);
      return `<article class="nh-card">
        <div class="nh-card-top">
          <strong class="nh-engine-title">${safeTitle}</strong>
        </div>
        <div class="nh-badge nh-badge-gold nh-align-start">${safeStat}</div>
        <p class="nh-brand-subtitle nh-text-flush">${safeDesc}</p>
      </article>`;
    })
    .join('');

  const safeEnginesTitle = escapeHtml(labels.personalData.enginesTitle);
  const safeRefreshBtn = escapeHtml(labels.personalData.refreshEnginesBtn);

  const html = `<section class="nh-section-block">
    <div class="nh-card-top nh-row-gap-lg">
      <h3 class="nh-day-heading nh-heading-flush">${safeEnginesTitle}</h3>
      <button type="button" class="nh-btn-secondary" data-action="inspect-engines">↻ ${safeRefreshBtn}</button>
    </div>
    <div class="nh-grid-3">${cardsHtml}</div>
  </section>`;
  return html;
}

function renderDiagnosticLogsCard(params: {
  enginesStatus: WorkspaceEnginesStatus;
  labels: WorkspaceLocaleLabels;
}): string {
  const { enginesStatus, labels } = params;
  const safeTitle = escapeHtml(labels.personalData.logsTitle);
  const safeDesc = escapeHtml(labels.personalData.logsDesc);
  const logsCountLabel = `${enginesStatus.logsCount} ${labels.personalData.logsLinesUnit}`;
  const safeCount = escapeHtml(logsCountLabel);
  const safeDownloadBtn = escapeHtml(labels.personalData.downloadLogsBtn);
  const safeClearBtn = escapeHtml(labels.personalData.clearLogsBtn);
  const clearBtn =
    enginesStatus.logsCount > 0
      ? `<button type="button" class="nh-btn-secondary" data-action="clear-logs">${safeClearBtn}</button>`
      : '';

  const html = `<section class="nh-card nh-card-gap-sm">
    <div class="nh-card-top">
      <h3 class="nh-card-title">${safeTitle}</h3>
      <span class="nh-badge nh-badge-gold">${safeCount}</span>
    </div>
    <p class="nh-brand-subtitle nh-text-flush">${safeDesc}</p>
    <div class="nh-badge-row">
      <button type="button" class="nh-btn-primary" data-action="download-logs">${safeDownloadBtn}</button>
      ${clearBtn}
    </div>
  </section>`;
  return html;
}

function renderStorageAccordionItem(
  entry: WorkspaceStorageKeyEntry,
  expandedKey: string | null,
  labels: WorkspaceLocaleLabels,
): string {
  const expanded = expandedKey === entry.key;
  const safeKey = escapeHtml(entry.key);
  const safePreview = escapeHtml(entry.preview);
  const formattedBytes = formatByteSize(entry.bytes);
  const safeBytes = escapeHtml(formattedBytes);
  const chevron = expanded ? '▲' : '▼';
  const safeCopyBtn = escapeHtml(labels.personalData.copyJsonBtn);
  const safeDownloadBtn = escapeHtml(labels.personalData.downloadJsonBtn);
  const safeDeleteBtn = escapeHtml(labels.personalData.deleteKeyBtn);
  const safeRawJson = escapeHtml(entry.rawJson);

  const body = expanded
    ? `<div class="nh-accordion-body">
        <div class="nh-badge-row">
          <button type="button" class="nh-btn-secondary" data-action="copy-json" data-key="${safeKey}">${safeCopyBtn}</button>
          <button type="button" class="nh-btn-secondary" data-action="download-json" data-key="${safeKey}">${safeDownloadBtn}</button>
          <button type="button" class="nh-btn-danger" data-action="open-confirm" data-confirm="delete-key" data-key="${safeKey}">${safeDeleteBtn}</button>
        </div>
        <pre class="nh-code-block">${safeRawJson}</pre>
      </div>`
    : '';

  const html = `<div class="nh-accordion-item">
    <button type="button" class="nh-accordion-header" data-action="toggle-storage-key" data-key="${safeKey}">
      <div>
        <strong>${safeKey}</strong>
        <div class="nh-brand-subtitle">${safePreview}</div>
      </div>
      <span class="nh-badge nh-badge-gold">${safeBytes} ${chevron}</span>
    </button>
    ${body}
  </div>`;
  return html;
}

export function renderPersonalDataTab(params: {
  dataset: WorkspaceDataset;
  bookmarksState: WorkspaceBookmarksState;
  enginesStatus: WorkspaceEnginesStatus;
  uiState: WorkspaceUiState;
  labels: WorkspaceLocaleLabels;
}): string {
  const { dataset, bookmarksState, enginesStatus, uiState, labels } = params;

  const safeTitle = escapeHtml(labels.personalData.title);
  const safeSubtitle = escapeHtml(labels.personalData.subtitle);
  const headerHtml = `<div class="nh-section-header">
    <div>
      <h2 class="nh-section-title">${safeTitle}</h2>
      <p class="nh-section-subtitle">${safeSubtitle}</p>
    </div>
  </div>`;

  const enginesHtml = renderFiveEnginesMap({
    dataset,
    bookmarksState,
    enginesStatus,
    labels,
  });

  const logsCard = renderDiagnosticLogsCard({
    enginesStatus,
    labels,
  });

  const safeProfileTitle = escapeHtml(labels.personalData.profileTitle);
  const safeNameLabel = escapeHtml(labels.personalData.profileNameLabel);
  const safeProfileName = escapeHtml(dataset.profileName);
  const safeSaveName = escapeHtml(labels.personalData.saveNameBtn);

  const profileCard = `<section class="nh-card nh-card-gap-sm">
    <h3 class="nh-card-title">${safeProfileTitle}</h3>
    <div class="nh-filter-group" data-form-scope="profile">
      <label class="nh-field nh-field-grow">
        <span class="nh-field-label">${safeNameLabel}</span>
        <input id="nh-profile-name-input" name="profileName" class="nh-input" type="text" value="${safeProfileName}" />
      </label>
      <button type="button" class="nh-btn-primary nh-align-end" data-action="save-profile-name">${safeSaveName}</button>
    </div>
  </section>`;

  const safeNoReq = escapeHtml(labels.personalData.noRequirements);
  const chipButtons = dataset.requirementChips
    .map((chip) => {
      const safeField = escapeHtml(chip.field);
      const safeVal = escapeHtml(chip.value);
      const safeLabel = escapeHtml(chip.label);
      return `<button type="button" class="nh-pill-btn active" data-action="remove-requirement-chip" data-field="${safeField}" data-value="${safeVal}">${safeLabel} ✕</button>`;
    })
    .join('');

  const reqChipsHtml =
    dataset.requirementChips.length === 0
      ? `<p class="nh-brand-subtitle nh-text-flush">${safeNoReq}</p>`
      : `<div class="nh-badge-row">${chipButtons}</div>`;

  const safeReqTitle = escapeHtml(labels.personalData.requirementsTitle);
  const safeClearReq = escapeHtml(labels.personalData.clearRequirementsBtn);
  const clearReqBtn =
    dataset.requirementChips.length > 0
      ? `<button type="button" class="nh-btn-danger" data-action="clear-requirements">${safeClearReq}</button>`
      : '';

  const reqCard = `<section class="nh-card nh-section-block-sm">
    <div class="nh-card-top">
      <h3 class="nh-card-title">${safeReqTitle}</h3>
      ${clearReqBtn}
    </div>
    ${reqChipsHtml}
  </section>`;

  const safeRawEmpty = escapeHtml(labels.personalData.rawStorageEmpty);
  const accordionItems = dataset.storageKeys
    .map((entry) => renderStorageAccordionItem(entry, uiState.expandedStorageKey, labels))
    .join('');
  const accordionHtml =
    dataset.storageKeys.length === 0
      ? `<div class="nh-empty"><p class="nh-empty-hint">${safeRawEmpty}</p></div>`
      : accordionItems;

  const safeRawTitle = escapeHtml(labels.personalData.rawStorageTitle);
  const storageSection = `<section>
    <h3 class="nh-day-heading">${safeRawTitle} (${dataset.storageKeys.length})</h3>
    ${accordionHtml}
  </section>`;

  const html = `${headerHtml}${enginesHtml}${logsCard}${profileCard}${reqCard}${storageSection}`;
  return html;
}

function buildBudgetDisplayValue(
  dataset: WorkspaceDataset,
  revealed: boolean,
  labels: WorkspaceLocaleLabels,
): { hasValue: boolean; text: string } {
  const minP = typeof dataset.requirements?.minPrice === 'number' ? dataset.requirements.minPrice : 0;
  const maxP = typeof dataset.requirements?.maxPrice === 'number' ? dataset.requirements.maxPrice : 0;
  const minFormatted = minP > 0 ? `${minP.toLocaleString(labels.numberLocale)} €` : '0 €';
  const maxFormatted = maxP > 0 ? `${maxP.toLocaleString(labels.numberLocale)} €` : '∞';
  const rawBudgetText = minP > 0 || maxP > 0 ? `${minFormatted} – ${maxFormatted}` : '';

  let text = labels.sensitiveData.noSensitiveData;
  if (rawBudgetText && revealed) {
    text = rawBudgetText;
  }
  if (rawBudgetText && !revealed) {
    text = maskSensitiveText(rawBudgetText, 1);
  }
  return { hasValue: Boolean(rawBudgetText), text };
}

function buildContactsHtml(
  dataset: WorkspaceDataset,
  revealed: boolean,
  maskClass: string,
  labels: WorkspaceLocaleLabels,
): string {
  const contactsList = dataset.appointments
    .map((appt) => [appt.contact, appt.address].filter(Boolean).join(' · '))
    .filter((text) => text.length > 0);
  const safeEmpty = escapeHtml(labels.sensitiveData.noSensitiveData);
  const itemsHtml = contactsList
    .map((item) => {
      const display = revealed ? item : maskSensitiveText(item, 3);
      const safeDisplay = escapeHtml(display);
      return `<li>${safeDisplay}</li>`;
    })
    .join('');
  const trimmedMask = maskClass.trim();
  const contactsHtml =
    contactsList.length === 0
      ? `<p class="nh-brand-subtitle nh-text-flush">${safeEmpty}</p>`
      : `<ul class="nh-bullet-list-flush ${trimmedMask}">${itemsHtml}</ul>`;
  return contactsHtml;
}

export function renderSensitiveDataTab(params: {
  dataset: WorkspaceDataset;
  storageEntries: Record<string, unknown>;
  enginesStatus: WorkspaceEnginesStatus;
  uiState: WorkspaceUiState;
  labels: WorkspaceLocaleLabels;
}): string {
  const { dataset, storageEntries, enginesStatus, uiState, labels } = params;
  const revealed = uiState.revealSensitive;
  const maskClass = revealed ? '' : 'nh-masked';

  const safeTitle = escapeHtml(labels.sensitiveData.title);
  const safeSubtitle = escapeHtml(labels.sensitiveData.subtitle);
  const toggleText = revealed ? labels.sensitiveData.maskBtn : labels.sensitiveData.revealBtn;
  const safeToggleBtn = escapeHtml(toggleText);
  const safeExportBtn = escapeHtml(labels.sensitiveData.exportAllBtn);
  const safeWipeBtn = escapeHtml(labels.sensitiveData.wipeAllBtn);

  const headerHtml = `<div class="nh-section-header">
    <div>
      <h2 class="nh-section-title">${safeTitle}</h2>
      <p class="nh-section-subtitle">${safeSubtitle}</p>
    </div>
    <div class="nh-badge-row">
      <button type="button" class="nh-btn-secondary" data-action="toggle-reveal">${safeToggleBtn}</button>
      <button type="button" class="nh-btn-secondary" data-action="download-all-json">${safeExportBtn}</button>
      <button type="button" class="nh-btn-danger" data-action="open-confirm" data-confirm="wipe-all">${safeWipeBtn}</button>
    </div>
  </div>`;

  const safeShieldsTitle = escapeHtml(labels.sensitiveData.shieldsTitle);
  const shieldsCards = labels.sensitiveData.shields
    .map((shield) => {
      const safeShieldTitle = escapeHtml(shield.title);
      const safeShieldDetail = escapeHtml(shield.detail);
      return `<article class="nh-card">
        <strong>🛡️ ${safeShieldTitle}</strong>
        <p class="nh-brand-subtitle nh-text-flush">${safeShieldDetail}</p>
      </article>`;
    })
    .join('');

  const shieldsHtml = `<section class="nh-section-block-sm">
    <h3 class="nh-day-heading">${safeShieldsTitle}</h3>
    <div class="nh-grid-2">${shieldsCards}</div>
  </section>`;

  const budget = buildBudgetDisplayValue(dataset, revealed, labels);
  const safeBudgetTitle = escapeHtml(labels.sensitiveData.budgetCardTitle);
  const safeBudgetValue = escapeHtml(budget.text);
  const budgetMaskClass = budget.hasValue ? maskClass : '';

  const contactsHtml = buildContactsHtml(dataset, revealed, maskClass, labels);
  const safeContactsTitle = escapeHtml(labels.sensitiveData.contactsCardTitle);

  const rawSessionMem = storageEntries[WORKSPACE_STORAGE_KEYS.SESSION_MEMORY];
  const sessionMemJson = rawSessionMem ? JSON.stringify(rawSessionMem) : '';
  const encodedMem = new TextEncoder().encode(sessionMemJson);
  const sessionMemSize = formatByteSize(encodedMem.length);
  const ec = labels.personalData.engineCards;
  const memorySummary = `${sessionMemSize} · ${enginesStatus.pagesCount} ${ec.pagesUnit} · ${enginesStatus.memoriesCount} ${ec.memoriesUnit}`;
  const safeMemoryTitle = escapeHtml(labels.sensitiveData.memoryCardTitle);
  const safeMemorySummary = escapeHtml(memorySummary);

  const sensitiveCardsHtml = `<section class="nh-grid-3 nh-section-block">
    <article class="nh-card">
      <h3 class="nh-card-title">💶 ${safeBudgetTitle}</h3>
      <div class="nh-value-strong ${budgetMaskClass}">${safeBudgetValue}</div>
    </article>
    <article class="nh-card">
      <h3 class="nh-card-title">📇 ${safeContactsTitle}</h3>
      ${contactsHtml}
    </article>
    <article class="nh-card">
      <h3 class="nh-card-title">🧠 ${safeMemoryTitle}</h3>
      <div class="nh-value-strong ${maskClass}">${safeMemorySummary}</div>
    </article>
  </section>`;

  const osTabsHtml = WORKSPACE_OS_PLATFORMS.map((os) => {
    const activeClass = uiState.osTab === os ? ' active' : '';
    const upperOs = os.toUpperCase();
    const safeOs = escapeHtml(upperOs);
    return `<button type="button" class="nh-pill-btn${activeClass}" data-action="set-os-tab" data-os="${os}">${safeOs}</button>`;
  }).join('');

  const safeDevtoolsTitle = escapeHtml(labels.sensitiveData.devtoolsTitle);
  const safeDevtoolsSubtitle = escapeHtml(labels.sensitiveData.devtoolsSubtitle);
  const stepsHtml = labels.sensitiveData.devtoolsSteps
    .map((step) => {
      const safeStep = escapeHtml(step);
      return `<div>${safeStep}</div>`;
    })
    .join('');
  const safeOsPathsTitle = escapeHtml(labels.sensitiveData.osPathsTitle);
  const safeActiveOsPath = escapeHtml(labels.sensitiveData.osPaths[uiState.osTab]);
  const safeCommandsTitle = escapeHtml(labels.sensitiveData.consoleCommandsTitle);
  const safeCopyBtn = escapeHtml(labels.sensitiveData.copyCommandBtn);
  const safeInspectSnippet = escapeHtml(labels.sensitiveData.consoleInspectSnippet);
  const safeDeleteSnippet = escapeHtml(labels.sensitiveData.consoleDeleteSnippet);

  const devtoolsHtml = `<section class="nh-card">
    <h3 class="nh-card-title">${safeDevtoolsTitle}</h3>
    <p class="nh-section-subtitle nh-text-flush">${safeDevtoolsSubtitle}</p>
    <div class="nh-stack-xs">${stepsHtml}</div>
    <div class="nh-subblock-top">
      <div class="nh-field-label nh-label-gap">${safeOsPathsTitle}</div>
      <div class="nh-badge-row nh-row-gap-md">${osTabsHtml}</div>
      <pre class="nh-code-block">${safeActiveOsPath}</pre>
    </div>
    <div class="nh-subblock-top">
      <div class="nh-field-label nh-label-gap">${safeCommandsTitle}</div>
      <div class="nh-badge-row nh-row-gap-md">
        <button type="button" class="nh-btn-secondary" data-action="copy-text" data-copy="${safeInspectSnippet}">${safeCopyBtn}: get(null)</button>
        <button type="button" class="nh-btn-secondary" data-action="copy-text" data-copy="${safeDeleteSnippet}">${safeCopyBtn}: remove(properties)</button>
      </div>
      <pre class="nh-code-block">${safeInspectSnippet}
${safeDeleteSnippet}</pre>
    </div>
  </section>`;

  const html = `${headerHtml}${shieldsHtml}${sensitiveCardsHtml}${devtoolsHtml}`;
  return html;
}
