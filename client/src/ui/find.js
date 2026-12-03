// "Find on this page": a box for pages with 8 or more rows outside any paged
// list (those have a search of their own); the frame puts it beside the
// title on a computer and first in the page on a phone. What is typed hides
// the rows that don't have every word of it; rows drawn later (a page
// redrawn) are filtered too.

const ROWS = 'table tbody tr, ul.moves > li, .waiting-list > li, ul.punches > li, ul.balances > li, ol.star-board > li, .count-row';
// Shown from this many rows.
const MIN_ROWS = 8;

export function pageFind(outlet, box) {
  const input = box.querySelector('input');
  let queued = false;
  // Rows of a paged list are left to that list's own search.
  const rows = () => [...outlet.querySelectorAll(ROWS)].filter((r) => !r.closest('[data-paged]'));
  const apply = () => {
    queued = false;
    const list = rows();
    box.hidden = list.length < MIN_ROWS;
    const words = box.hidden ? [] : input.value.toLowerCase().split(/\s+/).filter(Boolean);
    for (const row of list) row.classList.toggle('find-hidden', !words.every((w) => row.textContent.toLowerCase().includes(w)));
  };
  const later = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(apply);
  };
  const watch = new MutationObserver(later);
  watch.observe(outlet, { childList: true, subtree: true });
  input.addEventListener('input', later);
  return {
    // A new page: nothing typed yet.
    reset() {
      input.value = '';
      later();
    },
    destroy: () => watch.disconnect(),
  };
}
