// Theme (light, dark or follow the system) and accent colour. One set of
// design tokens serves both themes; only the accent is set from here.

import { device } from './state.js';
import { shades } from '../../../shared/lib/colour.js';

export function applyLook(settings) {
  const doc = document.documentElement;
  if (settings.theme === 'system') delete doc.dataset.theme;
  else doc.dataset.theme = settings.theme;
  const own = shades(settings.accent);
  doc.style.setProperty('--accent', settings.accent);
  doc.style.setProperty('--accent-on-light', own.onLight);
  doc.style.setProperty('--accent-on-dark', own.onDark);
  device.set('look', { theme: settings.theme, accent: settings.accent });
}

// The shop's colour on Biblion's printed pieces (cards, tickets, posters,
// letterheads), as the owner set it.
export function applyShop(shop) {
  document.documentElement.style.setProperty('--brand-sage', shop.colour);
}
