export const WORKSPACE_SCOPED_CSS = `
  #workspace-root {
    flex: 1;
    min-height: 0;
    width: 100%;
    height: 100%;
    display: flex;
    flex-direction: column;
  }

  #workspace-shell {
    --nh-bg: var(--uca-surface-default, #FAF8F5);
    --nh-navy: var(--uca-surface-primary, #14213D);
    --nh-navy-soft: rgba(20, 33, 61, 0.72);
    --nh-navy-muted: rgba(20, 33, 61, 0.56);
    --nh-border: rgba(20, 33, 61, 0.11);
    --nh-gold: var(--uca-surface-secondary, #C89B5E);
    --nh-gold-deep: #8A6126;
    --nh-gold-pill: #FBF3E4;
    --nh-card: linear-gradient(180deg, #FFFFFF 0%, #FDFBF7 100%);
    --nh-danger: #991B1B;
    --nh-danger-bg: #FEF2F2;
    --nh-success: #166534;
    --nh-success-bg: #ECFDF3;
    --nh-warn: #92400E;
    --nh-warn-bg: #FFFBEB;

    flex: 1;
    min-height: 0;
    width: 100%;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    font-family: var(--uca-typeface-sans, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", sans-serif);
    font-size: 14px;
    line-height: 1.5;
    color: var(--nh-navy);
    background-color: var(--nh-bg);
    background-image:
      radial-gradient(circle at 12% 8%, rgba(200, 155, 94, 0.14) 0%, transparent 42%),
      radial-gradient(circle at 88% 14%, rgba(20, 33, 61, 0.06) 0%, transparent 46%),
      linear-gradient(180deg, #FAF8F5 0%, #F5EFE6 100%);
  }

  #workspace-shell *,
  #workspace-shell *::before,
  #workspace-shell *::after {
    box-sizing: border-box;
  }

  #workspace-shell button,
  #workspace-shell input,
  #workspace-shell select,
  #workspace-shell textarea {
    font-family: inherit;
    font-size: 13px;
  }

  #workspace-shell button:disabled,
  #workspace-shell .nh-disabled {
    background: rgba(20, 33, 61, 0.12);
    color: rgba(20, 33, 61, 0.38);
    border-color: transparent;
    box-shadow: none;
    cursor: not-allowed;
    pointer-events: none;
  }

  .nh-topbar {
    position: sticky;
    top: 0;
    z-index: 40;
    background: rgba(250, 248, 245, 0.88);
    backdrop-filter: blur(14px);
    -webkit-backdrop-filter: blur(14px);
    border-bottom: 1px solid var(--nh-border);
  }

  .nh-topbar-inner {
    max-width: 1280px;
    margin: 0 auto;
    padding: 12px 24px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    flex-wrap: wrap;
  }

  .nh-brand {
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 0;
  }

  .nh-brand-text {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  #workspace-title {
    margin: 0;
    font-size: 16px;
    font-weight: 800;
    letter-spacing: -0.02em;
    line-height: 1.2;
    color: var(--nh-navy);
  }

  #workspace-subtitle {
    margin: 0;
    font-size: 12px;
    line-height: 1.3;
    color: var(--nh-navy-muted);
  }

  .nh-orb-wrap {
    position: relative;
    width: 44px;
    height: 44px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }

  .nh-silk-orb {
    position: absolute;
    inset: 0;
    border-radius: 50%;
    background:
      radial-gradient(circle at 30% 30%, rgba(200, 155, 94, 0.48), transparent 62%),
      radial-gradient(circle at 72% 72%, rgba(20, 33, 61, 0.28), transparent 65%);
    filter: blur(1px);
    animation: nhSilkPulse 4.6s ease-in-out infinite;
  }

  @keyframes nhSilkPulse {
    0%, 100% {
      transform: scale(0.95) rotate(0deg);
      opacity: 0.82;
    }
    50% {
      transform: scale(1.08) rotate(180deg);
      opacity: 1;
    }
  }

  .nh-logo-squircle {
    position: relative;
    z-index: 1;
    width: 40px;
    height: 40px;
    border-radius: 12px;
    background: #FFFFFF;
    border: 1px solid rgba(20, 33, 61, 0.14);
    box-shadow: 0 4px 12px rgba(20, 33, 61, 0.12);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
  }

  #workspace-logo,
  #workspace-logo img {
    width: 34px;
    height: 34px;
    display: block;
    object-fit: contain;
  }

  .nh-nav-host {
    display: flex;
    align-items: center;
    flex: 1;
    justify-content: flex-end;
    min-width: 0;
  }

  .nh-nav-slot {
    display: flex;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
    justify-content: flex-end;
  }

  .nh-nav-tabs {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }

  .nh-tab-btn {
    appearance: none;
    border: 1px solid transparent;
    background: transparent;
    color: var(--nh-navy-soft);
    font-size: 13px;
    font-weight: 600;
    padding: 8px 14px;
    border-radius: 999px;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    transition: background 0.16s ease, color 0.16s ease, border-color 0.16s ease;
  }

  .nh-tab-btn:hover {
    background: rgba(20, 33, 61, 0.06);
    color: var(--nh-navy);
  }

  .nh-tab-btn.active {
    background: var(--nh-navy);
    color: #FAF8F5;
    box-shadow: 0 4px 14px rgba(20, 33, 61, 0.18);
  }

  .nh-tab-count {
    font-size: 12px;
    font-weight: 700;
    padding: 1px 7px;
    border-radius: 999px;
    background: rgba(200, 155, 94, 0.24);
    color: var(--nh-navy);
  }

  .nh-tab-btn.active .nh-tab-count {
    background: var(--nh-gold);
    color: var(--nh-navy);
  }

  .nh-local-badge {
    font-size: 12px;
    font-weight: 700;
    padding: 6px 12px;
    border-radius: 999px;
    background: var(--nh-gold-pill);
    color: var(--nh-navy);
    border: 1px solid rgba(200, 155, 94, 0.48);
    white-space: nowrap;
  }

  .nh-content-host,
  .nh-content-slot {
    flex: 1;
    display: flex;
    flex-direction: column;
    width: 100%;
  }

  .nh-main {
    flex: 1;
    max-width: 1280px;
    width: 100%;
    margin: 0 auto;
    padding: 20px 24px 56px;
  }

  .nh-filterbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
    padding: 14px 16px;
    margin-bottom: 20px;
    border-radius: 16px;
    background: var(--nh-card);
    border: 1px solid var(--nh-border);
    box-shadow: 0 4px 16px rgba(20, 33, 61, 0.04);
  }

  .nh-filter-group {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  .nh-input,
  .nh-select,
  .nh-textarea {
    border: 1px solid rgba(20, 33, 61, 0.18);
    border-radius: 10px;
    padding: 8px 12px;
    background: #FFFFFF;
    color: var(--nh-navy);
    font-size: 13px;
    outline: none;
  }

  .nh-input:focus,
  .nh-select:focus,
  .nh-textarea:focus {
    border-color: var(--nh-gold);
    box-shadow: 0 0 0 3px rgba(200, 155, 94, 0.2);
  }

  .nh-search-input {
    min-width: 230px;
  }

  .nh-pill-btn {
    border: 1px solid var(--nh-border);
    background: #FFFFFF;
    color: var(--nh-navy);
    font-size: 12px;
    font-weight: 600;
    padding: 7px 12px;
    border-radius: 999px;
    cursor: pointer;
  }

  .nh-pill-btn:hover {
    border-color: var(--nh-gold);
    background: var(--nh-gold-pill);
  }

  .nh-pill-btn.active {
    background: var(--nh-gold-pill);
    border-color: var(--nh-gold);
    color: var(--nh-gold-deep);
    font-weight: 700;
  }

  .nh-bookmark-pill {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 6px 12px;
    border-radius: 999px;
    background: var(--nh-gold-pill);
    border: 1px solid rgba(200, 155, 94, 0.52);
    font-size: 12px;
    font-weight: 600;
    color: var(--nh-navy);
  }

  .nh-btn-primary {
    border: none;
    background: var(--nh-navy);
    color: #FAF8F5;
    font-size: 13px;
    font-weight: 700;
    padding: 8px 14px;
    border-radius: 10px;
    cursor: pointer;
    text-decoration: none;
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .nh-btn-primary:hover {
    background: #1D2E54;
  }

  .nh-btn-secondary {
    border: 1px solid var(--nh-border);
    background: #FFFFFF;
    color: var(--nh-navy);
    font-size: 12px;
    font-weight: 600;
    padding: 7px 12px;
    border-radius: 10px;
    cursor: pointer;
    text-decoration: none;
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .nh-btn-secondary:hover {
    background: var(--nh-gold-pill);
    border-color: var(--nh-gold);
  }

  .nh-btn-danger {
    border: 1px solid rgba(153, 27, 27, 0.22);
    background: var(--nh-danger-bg);
    color: var(--nh-danger);
    font-size: 12px;
    font-weight: 700;
    padding: 7px 12px;
    border-radius: 10px;
    cursor: pointer;
  }

  .nh-btn-danger:hover {
    background: #FEE2E2;
  }

  .nh-grid-2 {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(360px, 1fr));
    gap: 16px;
  }

  .nh-grid-3 {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
    gap: 14px;
  }

  .nh-card {
    background: var(--nh-card);
    border: 1px solid var(--nh-border);
    border-radius: 16px;
    padding: 16px 18px;
    box-shadow: 0 4px 18px rgba(20, 33, 61, 0.05);
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .nh-card.highlighted {
    border: 2px solid var(--nh-gold);
    box-shadow: 0 8px 24px rgba(200, 155, 94, 0.24);
  }

  .nh-card-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
  }

  .nh-badge-row {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }

  .nh-badge {
    font-size: 12px;
    font-weight: 600;
    padding: 2px 9px;
    border-radius: 999px;
    background: rgba(20, 33, 61, 0.07);
    color: var(--nh-navy);
  }

  .nh-badge-gold {
    background: var(--nh-gold-pill);
    color: var(--nh-gold-deep);
    border: 1px solid rgba(200, 155, 94, 0.45);
    text-decoration: none;
  }

  .nh-badge-match-high {
    background: var(--nh-success-bg);
    color: var(--nh-success);
  }

  .nh-badge-match-mid {
    background: var(--nh-warn-bg);
    color: var(--nh-warn);
  }

  .nh-badge-match-low {
    background: var(--nh-danger-bg);
    color: var(--nh-danger);
  }

  .nh-price {
    font-size: 16px;
    font-weight: 800;
    color: var(--nh-navy);
    white-space: nowrap;
  }

  .nh-card-title {
    margin: 0;
    font-size: 15px;
    font-weight: 700;
    line-height: 1.35;
  }

  .nh-card-title a {
    color: var(--nh-navy);
    text-decoration: none;
  }

  .nh-card-title a:hover {
    text-decoration: underline;
  }

  .nh-brand-subtitle {
    font-size: 12px;
    color: var(--nh-navy-muted);
  }

  .nh-stars-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 8px 10px;
    border-radius: 12px;
    background: #FAF8F5;
    border: 1px solid rgba(20, 33, 61, 0.06);
  }

  .nh-stars {
    display: inline-flex;
    align-items: center;
    gap: 2px;
  }

  .nh-star-btn {
    border: none;
    background: none;
    padding: 0 2px;
    font-size: 20px;
    line-height: 1;
    cursor: pointer;
    color: rgba(20, 33, 61, 0.2);
  }

  .nh-star-btn.filled {
    color: #D49B35;
  }

  .nh-criteria {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .nh-crit {
    font-size: 12px;
    font-weight: 600;
    padding: 2px 8px;
    border-radius: 8px;
  }

  .nh-crit-match {
    background: var(--nh-success-bg);
    color: var(--nh-success);
  }

  .nh-crit-partial {
    background: var(--nh-warn-bg);
    color: var(--nh-warn);
  }

  .nh-crit-miss {
    background: var(--nh-danger-bg);
    color: var(--nh-danger);
  }

  .nh-note-preview {
    margin: 0;
    padding: 8px 10px;
    border-radius: 10px;
    background: #FBF8F2;
    border-left: 3px solid var(--nh-gold);
    font-size: 12px;
    color: var(--nh-navy-soft);
  }

  .nh-card-actions {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
    padding-top: 8px;
    border-top: 1px solid rgba(20, 33, 61, 0.08);
    margin-top: auto;
  }

  .nh-section-header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 16px;
    flex-wrap: wrap;
    margin-bottom: 18px;
  }

  .nh-section-title {
    margin: 0;
    font-size: 20px;
    font-weight: 800;
    letter-spacing: -0.02em;
  }

  .nh-section-subtitle {
    margin: 4px 0 0;
    font-size: 13px;
    color: var(--nh-navy-muted);
  }

  .nh-empty {
    text-align: center;
    padding: 40px 24px;
    border-radius: 18px;
    background: var(--nh-card);
    border: 1px dashed rgba(20, 33, 61, 0.22);
  }

  .nh-empty-title {
    margin: 0 0 6px;
    font-size: 16px;
    font-weight: 700;
  }

  .nh-empty-hint {
    margin: 0;
    font-size: 13px;
    color: var(--nh-navy-muted);
  }

  .nh-drawer-backdrop {
    position: fixed;
    inset: 0;
    z-index: 60;
    background: rgba(20, 33, 61, 0.36);
    display: flex;
    justify-content: flex-end;
  }

  .nh-drawer-panel {
    width: min(480px, 100vw);
    height: 100vh;
    background: #FAF8F5;
    border-left: 1px solid var(--nh-border);
    box-shadow: -12px 0 36px rgba(20, 33, 61, 0.22);
    display: flex;
    flex-direction: column;
    padding: 20px;
    gap: 14px;
    overflow-y: auto;
  }

  .nh-note-item {
    padding: 10px 12px;
    border-radius: 12px;
    background: #FFFFFF;
    border: 1px solid var(--nh-border);
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .nh-form-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
    gap: 12px;
  }

  .nh-field {
    display: flex;
    flex-direction: column;
    gap: 5px;
  }

  .nh-field-label {
    font-size: 12px;
    font-weight: 700;
    color: var(--nh-navy-soft);
  }

  .nh-day-group {
    margin-bottom: 22px;
  }

  .nh-day-heading {
    margin: 0 0 10px;
    font-size: 14px;
    font-weight: 800;
    color: var(--nh-navy-soft);
  }

  .nh-history-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 12px 14px;
    border-radius: 14px;
    background: var(--nh-card);
    border: 1px solid var(--nh-border);
    margin-bottom: 8px;
    flex-wrap: wrap;
  }

  .nh-accordion-item {
    border: 1px solid var(--nh-border);
    border-radius: 14px;
    background: #FFFFFF;
    overflow: hidden;
    margin-bottom: 10px;
  }

  .nh-accordion-header {
    width: 100%;
    border: none;
    background: #FDFBF7;
    padding: 12px 16px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    cursor: pointer;
    text-align: left;
    color: var(--nh-navy);
  }

  .nh-accordion-body {
    padding: 14px 16px;
    border-top: 1px solid var(--nh-border);
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .nh-code-block {
    margin: 0;
    padding: 12px;
    border-radius: 10px;
    background: #14213D;
    color: #FAF8F5;
    font-family: var(--uca-typeface-mono, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace);
    font-size: 12px;
    overflow-x: auto;
    max-height: 260px;
  }

  .nh-masked {
    filter: blur(6px);
    user-select: none;
    transition: filter 0.16s ease;
  }

  .nh-modal-backdrop {
    position: fixed;
    inset: 0;
    z-index: 80;
    background: rgba(20, 33, 61, 0.44);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 20px;
  }

  .nh-modal-card {
    width: min(460px, 100%);
    background: #FFFFFF;
    border-radius: 18px;
    padding: 22px;
    border: 1px solid var(--nh-border);
    box-shadow: 0 20px 44px rgba(20, 33, 61, 0.25);
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .nh-toast {
    position: fixed;
    bottom: 24px;
    right: 24px;
    z-index: 90;
    background: var(--nh-navy);
    color: #FAF8F5;
    font-size: 13px;
    font-weight: 600;
    padding: 10px 14px 10px 16px;
    border-radius: 999px;
    box-shadow: 0 10px 26px rgba(20, 33, 61, 0.28);
    display: inline-flex;
    align-items: center;
    gap: 10px;
    max-width: min(420px, calc(100vw - 32px));
  }

  .nh-toast-anim-a {
    animation: nh-toast-fade-a 2.6s ease-out forwards;
  }

  .nh-toast-anim-b {
    animation: nh-toast-fade-b 2.6s ease-out forwards;
  }

  #workspace-shell .nh-toast-close {
    appearance: none;
    border: none;
    background: rgba(250, 248, 245, 0.16);
    color: #FAF8F5;
    width: 22px;
    height: 22px;
    border-radius: 999px;
    padding: 0;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 15px;
    line-height: 1;
    cursor: pointer;
    flex-shrink: 0;
    transition: background 0.16s ease;
  }

  #workspace-shell .nh-toast-close:hover {
    background: rgba(250, 248, 245, 0.28);
  }

  @keyframes nh-toast-fade-a {
    0% { opacity: 0; transform: translateY(8px); }
    10% { opacity: 1; transform: translateY(0); }
    78% { opacity: 1; transform: translateY(0); }
    100% { opacity: 0; transform: translateY(4px); pointer-events: none; }
  }

  @keyframes nh-toast-fade-b {
    0% { opacity: 0; transform: translateY(8px); }
    10% { opacity: 1; transform: translateY(0); }
    78% { opacity: 1; transform: translateY(0); }
    100% { opacity: 0; transform: translateY(4px); pointer-events: none; }
  }

  .nh-stack-xs {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .nh-stack-sm {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .nh-notes-list {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .nh-row-between {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }

  .nh-row-end {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
  }

  .nh-field-grow {
    flex: 1;
    min-width: 220px;
  }

  .nh-align-end {
    align-self: flex-end;
  }

  .nh-align-start {
    align-self: flex-start;
  }

  .nh-bullet-list {
    margin: 6px 0 0;
    padding-left: 18px;
  }

  .nh-bullet-list-flush {
    margin: 0;
    padding-left: 18px;
  }

  .nh-section-block {
    margin-bottom: 24px;
  }

  .nh-section-block-sm {
    margin-bottom: 22px;
  }

  .nh-card-gap {
    margin-bottom: 20px;
  }

  .nh-card-gap-sm {
    margin-bottom: 18px;
  }

  .nh-subblock-top {
    margin-top: 10px;
  }

  .nh-heading-sm {
    font-size: 18px;
    margin: 0;
  }

  .nh-heading-flush {
    margin: 0;
  }

  .nh-text-flush {
    margin: 0;
  }

  .nh-label-gap {
    margin-bottom: 6px;
  }

  .nh-row-gap-sm {
    margin-bottom: 4px;
  }

  .nh-row-gap-md {
    margin-bottom: 8px;
  }

  .nh-row-gap-lg {
    margin-bottom: 12px;
  }

  .nh-engine-title {
    font-size: 13px;
  }

  .nh-history-main {
    min-width: 0;
    flex: 1;
  }

  .nh-history-title {
    font-weight: 700;
    word-break: break-word;
  }

  .nh-history-url {
    word-break: break-all;
  }

  .nh-check-row {
    display: flex;
    align-items: center;
    gap: 8px;
    cursor: pointer;
  }

  .nh-value-strong {
    font-weight: 700;
  }

  .nh-modal-actions {
    margin-top: 6px;
  }

  @media (max-width: 720px) {
    .nh-topbar-inner,
    .nh-main {
      padding-left: 14px;
      padding-right: 14px;
    }

    .nh-grid-2 {
      grid-template-columns: 1fr;
    }

    .nh-search-input {
      min-width: 100%;
    }
  }
`;
