// Colours people pick (a person's accent, the shop's colour, an event's)
// kept readable on light and dark surfaces.

// How bright a colour is to the eye (0 black, 1 white), from '#rrggbb'.
function brightness([r, g, b]) {
  const part = (v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
  return 0.2126 * part(r) + 0.7152 * part(g) + 0.0722 * part(b);
}

const contrast = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
const READABLE = 4.5;
// The brightness of the dimmest light surface and the brightest dark one
// a picked colour is read against (--surface-2 in each theme, tokens.css).
const LIGHT_SURFACE = 0.86;
const DARK_SURFACE = 0.05;
const STEPS = 20;

// Any colour a person picks stays readable: as text, and as a filled
// button with light (or, on dark, dark) writing on it, it is darkened on
// light surfaces and lightened on dark ones, only as far as needed.
export function shades(accent) {
  const rgb = [1, 3, 5].map((i) => parseInt(accent.slice(i, i + 2), 16));
  const mix = (from, to, step) => from.map((v, i) => Math.round(v + ((to[i] - v) * step) / STEPS));
  const hex = (c) => `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
  const toward = (ends, surface) => {
    let from = rgb;
    for (const end of ends) {
      for (let step = 0; step < STEPS; step++) {
        const mixed = mix(from, end, step);
        if (contrast(brightness(mixed), surface) >= READABLE) return hex(mixed);
      }
      from = end;
    }
    return ends[0][0] ? 'var(--ink-light)' : 'var(--ink-dark)';
  };
  // On dark the colour first grows brighter in its own hue, so it stays
  // a colour, and only then paler.
  const top = Math.max(...rgb, 1);
  const vivid = rgb.map((v) => Math.round((v * 255) / top));
  return { onLight: toward([[0, 0, 0]], LIGHT_SURFACE), onDark: toward([vivid, [255, 255, 255]], DARK_SURFACE) };
}
