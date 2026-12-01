// The letterhead on letters, payslips, statements and reports, in Biblion's
// own look (owner's choice): the logo on the left; the tagline, address,
// phone and email on the right (Settings → Shop); a dotted line under it.
// At a document's foot, the signature lines and a dotted foot with
// Biblion's name (on paper, the page number too).

import { html } from './html.js';
import { getState } from '../core/state.js';

export function letterhead() {
  const shop = getState().meta.shop;
  const contact = [shop.phone, shop.email].filter(Boolean).join(' · ');
  return html`<header class="letterhead">
    <img class="doc-logo" src="assets/biblion-logo.png" alt="${shop.name}">
    <div class="letterhead-text">
      ${shop.tagline ? html`<strong class="letterhead-name">${shop.tagline}</strong>` : html`<strong class="letterhead-name">${shop.name}</strong>`}
      ${shop.address ? html`<span class="doc-address">${shop.address}</span>` : ''}
      ${contact ? html`<span>${contact}</span>` : ''}
    </div>
  </header>`;
}

// Lines to sign on, each with what it is for, and the document's foot.
export function signatures(labels) {
  return html`<div class="signatures">${labels.map((label) => html`<span class="signature">${label}</span>`)}</div>`;
}
