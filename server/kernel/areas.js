// A change number per area (core, money, books, café, hr…). Clients poll
// these and redraw only the pages of an area that moved.

import { allProps, getProp, setProp } from '../platform.js';

const AREAS = Object.freeze(['core', 'money', 'books', 'intake', 'cafe', 'hr']);

export function bumpArea(area) {
  const key = `AREA_${area}`;
  setProp(key, Number(getProp(key) || 0) + 1);
}

export function areaVersions() {
  // One read for them all: every open screen asks this twice a minute.
  const props = allProps();
  const out = {};
  for (const area of AREAS) out[area] = Number(props[`AREA_${area}`] || 0);
  return out;
}
