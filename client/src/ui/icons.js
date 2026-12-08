// Line icons drawn for this app, all in one manner so that they look the
// same size wherever they stand: a 24×24 grid, the drawing filling the box
// from 3 to 21, one line weight, round ends, no fills.

import { html } from './html.js';

// A phone's outline: the handset, before what shows on it.
const HANDSET = 'M7.5 3h9A1.5 1.5 0 0 1 18 4.5v15a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 19.5v-15A1.5 1.5 0 0 1 7.5 3Z';
const PATHS = {
  home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z',
  check: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM8 12.5l2.8 2.8L16 9.5',
  money: 'M3 7a2 2 0 0 1 2-2h13v4M3 7v11a2 2 0 0 0 2 2h16V9H5a2 2 0 0 1-2-2ZM16.5 14.5h.5',
  book: 'M12 6C10 4.5 7 4 3 4.5V19c4-.5 7 0 9 1.5 2-1.5 5-2 9-1.5V4.5C17 4 14 4.5 12 6ZM12 6v14.5',
  cup: 'M3.5 9h13v6a5 5 0 0 1-5 5h-3a5 5 0 0 1-5-5zM16.5 11h1.75a2.75 2.75 0 0 1 0 5.5H16.3M7.5 3v3M12.5 3v3',
  users: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM2.5 21v-1a6 6 0 0 1 6-6h1a6 6 0 0 1 6 6v1M15.5 3.2a4 4 0 0 1 0 7.6M21.5 21v-1a6 6 0 0 0-4-5.6',
  star: 'M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.2 6.4 20.2l1.1-6.2L3 9.6l6.2-.9z',
  badge: 'M3 4.5h18v15H3zM8.5 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM5.5 16c.5-1.5 1.6-2.2 3-2.2s2.5.7 3 2.2M14.5 9.5h4M14.5 13.5h4',
  log: 'M4.5 3h10l5 5v13h-15zM14.5 3v5h5M8.5 13h7M8.5 17h7',
  chart: 'M3 21h18M6 21v-8M12 21V3.5M18 21v-12',
  settings: 'M3 7h11M18 7h3M16 9.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM3 17h3M10 17h11M8 19.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z',
  bag: 'M4 8h16l-1.2 13H5.2zM8.5 8V6.5a3.5 3.5 0 0 1 7 0V8',
  menu: 'M3.5 6h17M3.5 12h17M3.5 18h17',
  plus: 'M12 3.5v17M3.5 12h17',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM21 21l-4.3-4.3',
  bell: 'M5.5 17v-6a6.5 6.5 0 0 1 13 0v6l2 2.5h-17zM10 21h4',
  refresh: 'M20.5 12a8.5 8.5 0 1 1-2.8-6.3M20.5 3.5V9H15',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7v5l3.5 2',
  daily: 'M3.5 5h17v16h-17zM3.5 10h17M8 3v4M16 3v4',
  upload: 'M12 16V3.5M6.5 9 12 3.5 17.5 9M3.5 20.5h17',
  lock: 'M4.5 10.5h15V21h-15zM8 10.5V7.5a4 4 0 0 1 8 0v3M12 14.5v2.5',
  phone: `${HANDSET}M12 8v6.5M9.5 12 12 14.5 14.5 12`,
  mobile: `${HANDSET}M10.5 17.5h3`,
  bank: 'M3 9.5 12 3l9 6.5zM5.5 9.5V17.5M10 9.5V17.5M14 9.5V17.5M18.5 9.5V17.5M3 21h18',
  cash: 'M3 6h18v12H3zM12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM6.5 9.5v.5M17.5 14v.5',
  signout: 'M13.5 3H19a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-5.5M8 16.5 3.5 12 8 7.5M3.5 12H15',
  close: 'M5 5l14 14M19 5 5 19',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 11v6M12 7.5v.5',
  globe: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3Z',
};

// style: its own colour and place, where it has one; without, it takes the
// colour of the writing around it.
export function icon(name, style = '') {
  return html`<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false" ${style ? html`style="${style}"` : ''}><path d="${PATHS[name]}"/></svg>`;
}

// A small icon among a chip's words, or on a small button.
export const tiny = (name) => icon(name, 'width:14px;height:14px;vertical-align:-2px');
// What a button that opens a new entry's form says: a plus (small: on a
// small button, as in a box's band), then its words.
export const adds = (label, small) => html`${small ? tiny('plus') : icon('plus')}${label}`;
