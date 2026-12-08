// Any accent a person picks stays readable in both themes.

import test from 'node:test';
import assert from 'node:assert/strict';
import { shades as accentShades } from '../../shared/lib/colour.js';

const part = (v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
const bright = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).reduce((sum, v, i) => sum + [0.2126, 0.7152, 0.0722][i] * part(v), 0);
const contrast = (a, b) => (Math.max(bright(a), bright(b)) + 0.05) / (Math.min(bright(a), bright(b)) + 0.05);
const LIGHT = '#ffffff';
const DARK = '#363c48';

test('The accent as text reads at 4.5 to 1 or better on light and on dark, whatever the colour', () => {
  for (const accent of ['#0f3d34', '#000000', '#ffffff', '#ffe600', '#ff7a00', '#1e6fff', '#b42318', '#7c3aed', '#8fdcaf', '#777777', '#808080']) {
    const shades = accentShades(accent);
    assert.ok(contrast(shades.onLight, LIGHT) >= 4.5, `${accent} on light: ${shades.onLight}`);
    assert.ok(contrast(shades.onDark, DARK) >= 4.5, `${accent} on dark: ${shades.onDark}`);
  }
});

test('An accent already readable is left as picked', () => {
  assert.equal(accentShades('#0f3d34').onLight, '#0f3d34');
  assert.equal(accentShades('#8fdcaf').onDark, '#8fdcaf');
});
