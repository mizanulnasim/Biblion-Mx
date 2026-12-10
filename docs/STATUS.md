# Where everything stands

Updated 10 Dec 2026. One page that says what is done, what is half done, what waits for the owner, and where each
decision is written. Update this page at the end of every piece of work.

## How we work

- Decisions are written down the moment they are made, each marked "(owner's choice, date)". A newer choice replaces
  an older one and says so.
- Work is done in small pieces; each piece is committed and pushed before the next begins, so nothing has to be redone.
- Design changes are shown as example pictures first. Questions to the owner are asked one at a time.
- Nothing is called working unless it was run and checked.

## Where decisions live

| Subject | File |
| --- | --- |
| The Mx app (money, books, café, HR, events, design) | `docs/DECISIONS.md`; the rulebook is `docs/BIBLION_SPECIFICATION.md` |
| The public website, the 3D book, stills, sets, "Look inside" | `docs/WEBSITE_DECISIONS.md` |
| How the 3D book and stills are made to look real | `docs/BOOK3D_REALISM.md` |
| Book intake with the phone and the light box | `docs/INTAKE_DECISIONS.md` |
| Audits and sign-off of the app | `docs/AUDIT_PHASE1.md`, `docs/AUDIT_USERS.md`, `docs/SIGNOFF_PHASE3.md` |
| Trying the app on real Google | `docs/TRY_ON_GOOGLE.md` |

## 1. The Biblion Mx app (in this repository)

**Done:** every milestone in the specification (money, closing, shareholders, vendors and publishers, books, café,
customers and events, uploads, HR and payroll, tasks, reports, backups, permissions, notifications), the three-phase
audit with its fixes, the design pass, and the guide for trying it on real Google.

**Open:**
- One test of 678 fails today (run 10 Dec 2026): `tests/server/pay-list.test.mjs`, "one list, overdue first". An
  unissued salary of last month, amount 0, is listed ahead of the overdue vendor bill. It depends on the day of the
  month the tests are run. To be looked into: whether the list or the test is wrong.
- The trial on real Google (`TRY_ON_GOOGLE.md`) is the owner's step; real phones, a printer and the Gmail permission
  can only be checked there.

## 2. The website (prototype, outside the app)

Nothing here is part of the app until the owner decides. The prototype files are **not in this repository**: they are
in the session's temporary work folder and would be lost if that folder is cleared (see "Risks").

| Piece | State |
| --- | --- |
| Website mock-up (home, books, book page, cart, café, events, about, search; English and Bangla) | Built as one file; shown |
| 3D book view with scenes, props, light, gestures | Built as a prototype; published privately; realism list done |
| Ray-traced top-view stills (front, back, pages, spreads) | All 20 made-up books rendered; used in the mock-up's tiles and book page |
| Sets of books in one picture | Examples shown; arrangements accepted; to be redone with less empty backdrop |
| Set page: tap a book, panel over the page | Chosen; not built |
| "Look inside": turn the pages (format A) | Chosen; shown as an example; not in the main mock-up |
| Buying always within reach on a set page | Asked for; the owner wants examples before choosing |
| Up to 10 inner pages per book | Only 2 openings per book are rendered so far |
| Final set pictures traced as one scene | Not started (examples are put together from single-book stills) |

## 3. Book intake with the phone (prototype, outside the app)

See `docs/INTAKE_DECISIONS.md`. In short: the light-box design is decided; finding the book works on simulated photos;
**measured sizes are still wrong and the cause is not found**; the four-ruler frame, lens distortion, the 2 cm grid
piece and a test on real photos are not started.

## Waiting for the owner

1. Buying within reach on a set page: examples to be shown, then the choice.
2. Set names, set prices and the gift-note line in the examples are made up: keep, change or drop.
3. Whether the prototype files should be saved into this repository (see "Risks").
4. The trial on real Google.

## Next pieces of work, in order

1. Examples of the buy bar and of the tap-a-book panel, with tighter set pictures; ask; record.
2. Build the chosen set page and "Look inside" A into the mock-up; test; record.
3. Intake: find why sizes are wrong (one cause at a time, with a test that shows it), then the four-ruler frame, the
   grid piece, lens distortion.
4. The failing pay-list test.
5. Render the remaining inner pages; trace set pictures as one scene.

## Risks

- **The prototypes exist only in a temporary folder** (website mock-up, 3D book, stills maker, intake code: about
  22 MB of source, plus rendered pictures). Only notes are in the repository. If the folder is lost, the code has to be
  written again.
- The owner's reference photos and photos downloaded for testing must never be committed or published.
