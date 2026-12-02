// Theme (light, dark or follow the system) and accent colour. One set of
// design tokens serves both themes; only the accent is set from here.

import { device } from './state.js';

// How bright a colour is to the eye (0 black, 1 white), from '#rrggbb'.
function brightness([r, g, b]) {
  const part = (v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
  return 0.2126 * part(r) + 0.7152 * part(g) + 0.0722 * part(b);
}

const contrast = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
const READABLE = 4.5;
// The brightness of the page surface in each theme (tokens.css).
const LIGHT_SURFACE = 1;
const DARK_SURFACE = 0.012;
const STEPS = 20;

// Any accent the person picks stays readable: as text, and as a filled
// button with light (or, on dark, dark) writing on it, it is darkened on
// light surfaces and lightened on dark ones, only as far as needed.
export function accentShades(accent) {
  const rgb = [1, 3, 5].map((i) => parseInt(accent.slice(i, i + 2), 16));
  const toward = (end, surface) => {
    for (let step = 0; step < STEPS; step++) {
      const mixed = rgb.map((v) => Math.round(v + ((end - v) * step) / STEPS));
      if (contrast(brightness(mixed), surface) >= READABLE) return `#${mixed.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
    }
    return end ? 'var(--ink-light)' : 'var(--ink-dark)';
  };
  return { onLight: toward(0, LIGHT_SURFACE), onDark: toward(255, DARK_SURFACE) };
}

export function applyLook(settings) {
  const doc = document.documentElement;
  if (settings.theme === 'system') delete doc.dataset.theme;
  else doc.dataset.theme = settings.theme;
  const shades = accentShades(settings.accent);
  doc.style.setProperty('--accent', settings.accent);
  doc.style.setProperty('--accent-on-light', shades.onLight);
  doc.style.setProperty('--accent-on-dark', shades.onDark);
  device.set('look', { theme: settings.theme, accent: settings.accent });
}
