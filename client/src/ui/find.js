// "Find on this page": a box in the top bar for pages with a long list and
// no search of their own. What is typed hides the rows that don't have
// every word of it; rows drawn later (a page redrawn) are filtered too.

const ROWS = 'table tbody tr, ul.moves > li, ul.waiting-list > li, ol.star-board > li, .count-row';
// Shown from this many rows.
const MIN_ROWS = 8;

export function pageFind(outlet, box) {
  const input = box.querySelector('input');
  let queued = false;
  const rows = () => [...outlet.querySelectorAll(ROWS)];
  const apply = () => {
    queued = false;
    const list = rows();
    box.hidden = Boolean(outlet.querySelector('input[type="search"]')) || list.length < MIN_ROWS;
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
