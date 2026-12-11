# Where everything stands

Updated 11 Dec 2026. One page that says what is done, what is half done, what waits for the owner, and where each
decision is written. Update this page at the end of every piece of work.

## How we work

- Decisions are written down the moment they are made, each marked "(owner's choice, date)". A newer choice replaces
  an older one and says so.
- Work is done in small pieces; each piece is committed and pushed before the next begins, so nothing has to be redone.
- Design changes are shown as example pictures first. Questions to the owner are asked one at a time.
- Nothing is called working unless it was run and checked.
- **Permanent rule (owner, 11 Dec 2026): always think from the customer's and the user's point of view.** Every
  screen, message, step and measure is judged by what the person using it, and the customer it serves, needs.

## Where decisions live

| Subject | File |
| --- | --- |
| The Mx app (money, books, café, HR, events, design) | `docs/DECISIONS.md`; the rulebook is `docs/BIBLION_SPECIFICATION.md` |
| The public website, the 3D book, stills, sets, "Look inside" | `docs/WEBSITE_DECISIONS.md` |
| How the 3D book and stills are made to look real | `docs/BOOK3D_REALISM.md` |
| Book intake with the phone and the light box | `docs/INTAKE_DECISIONS.md` |
| Orders, courier, stock places and shelf counting | `docs/ORDERS_STOCK_DECISIONS.md` |
| Audits and sign-off of the app | `docs/AUDIT_PHASE1.md`, `docs/AUDIT_USERS.md`, `docs/SIGNOFF_PHASE3.md` |
| Trying the app on real Google | `docs/TRY_ON_GOOGLE.md` |

## 1. The Biblion Mx app (in this repository)

**Done:** every milestone in the specification (money, closing, shareholders, vendors and publishers, books, café,
customers and events, uploads, HR and payroll, tasks, reports, backups, permissions, notifications), the three-phase
audit with its fixes, the design pass, and the guide for trying it on real Google.

**Open:**
- All 678 tests pass (run 10 Dec 2026). The "To pay" test that failed early in a month was wrong, not the list:
  it now holds on any day (checked on four dates).
- The trial on real Google (`TRY_ON_GOOGLE.md`) is the owner's step; real phones, a printer and the Gmail permission
  can only be checked there.

## 2. The website (prototype, outside the app)

Nothing here is part of the app until the owner decides. The prototype files are in `prototypes/` (see its README).

| Piece | State |
| --- | --- |
| Website mock-up (home, books, book page, cart, café, events, about, search; English and Bangla) | Built as one file; shown |
| 3D book view with scenes, props, light, gestures | Built as a prototype; published privately; realism list done |
| Ray-traced top-view stills (front, back, pages, spreads) | All 20 made-up books rendered; used in the mock-up's tiles and book page |
| Sets of books in one picture | Examples shown; arrangements accepted; to be redone with less empty backdrop |
| Set page: tap a book, panel over the page | Chosen; not built |
| "Look inside": turn the pages (format A) | Chosen and built into the mock-up's book page (arrows on the top pictures); the second block lower down removed at the owner's word (10 Dec 2026) |
| Buying always within reach on a set page | Chosen: the bar is always there (owner's choice, 10 Dec 2026). The owner will come back with improvements to it |
| A book's pictures: the box on the page has no controls (tap it, or the small pictures); full screen turns like a story with a slide (tap right or left, swipe, bars on top, swipe down or Back to leave) and zooms like a photo album; one page to a photo on a phone, the open book on a computer; a first-time hand teaches two moves and waits for each | Built into the mock-up's book page and the set panel on the owner's word (10 and 11 Dec 2026). 87 behaviour checks pass in `shots-sets.cjs` in under a minute (touch and pinch are simulated). On the owner's phone the hand did not show and a blue flash was seen: both causes addressed 11 Dec, not yet confirmed there. Example sets are two books each for now. Only 2 or 4 inner pages per book exist so far (up to 10 wanted); picture-book pages zoom only a little |
| Set pictures: room round the books, own backdrop colour per set, any shape, never cut | Corrected on the owner's word (10 Dec 2026); five example sets of 2 to 7 books shown |
| Up to 10 inner pages per book | Only 2 openings per book are rendered so far |
| Final set pictures traced as one scene | Not started (examples are put together from single-book stills) |
| Pages for search engines: one per book, writer, publisher, subject, age, shelf and event, in both languages, with a sitemap | Prototype in `prototypes/site-pages/` (39 checks pass; 112 pages from made-up books) |

## 3. Book intake with the phone (prototype, outside the app)

See `docs/INTAKE_DECISIONS.md`; its first section, "What holds now", is the short form. State on 11 Dec 2026:

- **Decided by the owner:** free-hand, uninterrupted intake with several placings lying and standing; room to put
  errors right; a colour chart only at set-up (which chart undecided); four rulers; focus by several focuses put
  together; details checked in three rings (Mx records, the rest of the book, the internet); damage allowed for in
  measuring only.
- **Prototypes with checks that pass, on made-up data only** (all in `prototypes/intake/`): reading details
  (`imprint.mjs`, 36), any colour chart (`chart.js`, 24), focus stacking (`stack.js`, 12), barcode (20), publisher
  logos (14), tags (31), asking a model (26), hand signs (`hands.js`, 13), free-hand capture with voice, hand and
  screen commands (`capture.js`, 50), the confirm card on a phone screen (`confirm/`, 28), lamps and shadows
  (`shadow.js`, 15; not yet used by the measuring).
- **Measuring, on simulated photos:** run 10 (11 Dec 2026) passes **7 of 10 books** on the app's own checks (run 9:
  3; run 8: 0), four of them with a size for the person to confirm. Fixed that day: a dark cover's own shadow taken
  for the cover's side; the fold of a thin standing book; cross-checks that threw out right books (now 2.5 mm
  agree, to 8 mm confirm, as hand-bound books differ). Still wrong: the glare-and-slide path (two books fail; one
  reads 11.9 mm tall), one book seen as two things when standing, one width 4.8 mm out, a pale cover beside its own
  shadow (needs the shadow prediction).
- **Not built:** several placings solved as one box, the chart in the colour code (it still uses patches and
  traps), four rulers, lens distortion, the paid-model setting, anything in the Mx app.
- **Never tried:** a real phone, a real photo, real recognised text, a real chart.

## 4. Orders, courier, stock places, shelf counting (prototypes, outside the app)

See `docs/ORDERS_STOCK_DECISIONS.md`. Asked for by the owner on 11 Dec 2026. Logic-only prototypes with checks that
pass on hand-written data: orders and courier (`prototypes/orders/`, 48), places, shelf counting, reconciliation and
picking (`prototypes/stock/`, 90), weight (`prototypes/intake/weight.js`, 36). Nothing recognises a real shelf photo
yet; nothing is wired to the app, a courier or a network.

## Where the session of 11 Dec 2026 stopped (read this first when resuming)

Everything is committed and pushed on `v2-foundation`. Four helper tasks were still running when the session
ended; whatever they had written is in the last commit as work in progress and **has not been checked**:

1. Root cause of the glare-and-slide failures ("delta" 11.9 mm tall, "collected") — investigation only; its scratch
   files are in the git-ignored `prototypes/intake/dbg/out/delta/` and are lost with the session. Redo.
2. Root cause of "letters" seen as two things when standing — same, in `dbg/out/letters/`. Redo.
3. Weight, typed size and "how the size was got" in `prototypes/intake/capture.js` and `confirm/` — files may be
   half-changed: run `node --test capture.test.mjs` (50 passed before) and the confirm tests (28 before) first.
4. The receiving workflow in `prototypes/receive/` (recognise first; delivery note; three paths) — may be
   incomplete: run `node --test` there first.

Checked and passing at the end: weight 36, corner stop 16, stock 90, orders 48, share card 20, site pages 39.
Simulated run 10: 7 of 10 books pass. Next in measuring: the two root causes above, then the corner stop in the
simulated photos and the measuring, then the lamp-and-shadow prediction in finding sides.

## Waiting for the owner

1. The buy bar on a set page: chosen (always there); the owner will say later what to improve.
2. Set names, set prices and the gift-note line in the examples are made up: keep, change or drop.
3. The trial on real Google.
4. (Answered 11 Dec 2026: the owner measures the set-up blocks once with a ruler and types the heights in.)
5. Intake, answered 11 Dec 2026 (see "Owner's choices" and "Commands" in `docs/INTAKE_DECISIONS.md`): the Mx record
   and the book's text weigh the same; logo-only publishers by ISBN start, asking, and learnt logos; the chart every
   session with a quick recheck; commands by voice and hand signs; a book ends by empty board then confirm; unsure
   cards put right at once; no internet: keep going and mark; page count read, else spoken; thin books' thickness
   from the lying photos. Mx integration waits (owner). Answered later on 11 Dec 2026: the hand signs, telling an
   unsure reading at once, a second "next" to skip, "done" refused once, settings to turn voice and hand signs off,
   the chart rechecked only when the light changes, and the confirm card's behaviour.
6. Suggested by me, not decided: the default share passage (English and Bangla), a bought 24-patch chart, "on order"
   shown without a number of days. Still to ask: the words for each voice command; whether a placing with glare
   counts; subject list and reading levels; the open points of free-hand capture.
7. Website, answered 11 Dec 2026 (see `docs/WEBSITE_DECISIONS.md`): Latin addresses for Bangla pages, English as
   the default, the four public contacts, an automatic editable search line, a page per event, the share card with
   link and a passage editable in settings.

## Next pieces of work, in order

1. Intake measuring: trace the glare-and-slide path and the book seen as two; then use the lamp and shadow module at set-up and in finding sides; then one box solved from all
   placings. The history is in `docs/INTAKE_DECISIONS.md`.
2. Build the chosen set page into the main mock-up; test; record.
3. Intake: the four-ruler frame, lens distortion, the chart in the colour code.
4. Website: the share card; the page generator (`prototypes/site-pages/`, 39 checks) waits for a host.
5. Render the remaining inner pages; trace set pictures as one scene.

## Risks

- The prototypes are now saved in `prototypes/` (owner's choice, 10 Dec 2026: source and finished pictures). Not kept:
  old backup copies, fault-hunting pictures, screenshots, and the raw Poly Haven downloads (free to fetch again).
- The owner's reference photos and photos downloaded for testing must never be committed or published.
