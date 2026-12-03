// Where the person came from, page by page: {path: the address they were on
// when they opened it}. A form returns there after saving, and a page's
// back link leads there. Kept apart from the router so it runs without a
// browser.

export const pathOf = (address) => address.replace(/^#/, '').split('?')[0] || '/';

// The memory after moving from one address to another. A page opened from
// the menu was opened directly: it came from nowhere.
export function remember(memory, from, to, viaMenu) {
  const here = pathOf(from);
  const next = pathOf(to);
  // The same page with another date or tab is the same visit.
  if (here === next) return memory;
  const out = { ...memory };
  // Going back to where this page was opened from ends its visit.
  if (out[here] && pathOf(out[here]) === next) {
    delete out[here];
    return out;
  }
  if (viaMenu) delete out[next];
  else out[next] = from;
  return out;
}

// The address the page at `address` was opened from, or ''.
export const originOf = (memory, address) => memory[pathOf(address)] || '';
