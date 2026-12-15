// shell/first-run.js — Variant D before the first map: empty soil, one bud, the create-map flow.
// ─────────────────────────────────────────────
// Shown by the shell over My Maps while the account has no map. Pure markup; the buttons
// start the existing create-map route and the existing My Maps import.

import { t } from '../i18n.js';
import { escapeHtml } from '../views/view-utils.js';

const BUD = '<svg class="d-bud" viewBox="0 0 120 160" aria-hidden="true" focusable="false">'
  + '<path class="d-bud-soil" d="M6 148C30 138 90 138 114 148"/>'
  + '<path class="d-bud-stem" d="M60 146C58 120 62 100 60 78"/>'
  + '<path class="d-bud-leaf" d="M60 118C44 112 36 100 34 90C48 92 58 102 60 118Z"/>'
  + '<path class="d-bud-head" d="M60 80C44 70 42 44 60 22C78 44 76 70 60 80Z"/>'
  + '<path class="d-bud-wash" d="M60 74C50 64 50 46 60 32C66 44 66 62 60 74Z"/></svg>';

/** The garden before the first map: empty soil, one bud, the existing create-map flow. */
export function firstRunMarkup() {
  return `<section class="d-first-run-body" aria-labelledby="dFirstRunTitle">
    ${BUD}
    <p class="d-first-run-text">${escapeHtml(t('Your garden starts with one map.'))}</p>
    <button type="button" class="d-brush-button" data-action="create-map" id="dFirstRunTitle"><span>${escapeHtml(t('Create your first map'))}</span></button>
    <button type="button" class="d-text-button d-underlay" data-action="import-map">${escapeHtml(t('Import map'))}</button>
  </section>`;
}
