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

## 3. Book intake with the phone (prototype, outside the app)

See `docs/INTAKE_DECISIONS.md`. In short: the light-box design is decided; finding the book works on simulated photos;
**measured sizes are still wrong and the cause is not found**; the four-ruler frame, lens distortion, the 2 cm grid
piece and a test on real photos are not started.

## Waiting for the owner

1. The buy bar on a set page: chosen (always there); the owner will say later what to improve.
2. Set names, set prices and the gift-note line in the examples are made up: keep, change or drop.
3. The trial on real Google.

## Next pieces of work, in order

1. Intake: the wrong sizes come from measuring the standing spine (sizes are wrong even with the true focal length), not from learning the focal length; and `P3.mjs` shows why: the sharp edges of the standing book's shadow are taken for book ("sharply edged"), join its outline and stretch it to the whole shadow. Fixed 10 Dec 2026 (thin lines are taken off the outline): with the true focal length the thickness is now right to about 2 mm (was 50 to 130 mm off). The full simulated test (`out/run-v5-quick-tail.txt`) still fails all 10 books: next causes to trace are the shadow beside a lying book counted into its width (about +17 mm on two books), the focal length still learned too short (543.7 against 655.4), and "the phone has moved" raised wrongly. Books too thin to stand, and the page count spoken hands free after each book: decided (`docs/INTAKE_DECISIONS.md`), not yet built. 11 Dec: a second cause found and fixed the same way (drawn with `dbg/P3.mjs <book> front`): beside a lying book the shadow is shut in between the book and the shadow's own sharp edge, and was filled in as book; a filled hole that is only darker floor is now left out. With the true focal length the worst lying-flat width error fell from +17.5 mm to +5.7 mm (tea-stall +17.5 → +4.5, lighthouse +17.0 → +0.4). Still wrong: collected's height +14.5, monsoon-ledger's thickness +19, and standing heights up to +12. The full simulated run has not been repeated since. Also 11 Dec: reading a book's details goes Google text recognition first, Gemini only when unsure (owner's choice); the rules that pick the details out of recognised text are prototyped in `prototypes/intake/imprint.mjs` (7 checks pass on made-up pages). Later 11 Dec: the outline model (IS-Net, 88 MB) was tried in place of the hand-written finder on the eight simulated books and is not adopted: worst errors 135 / 229 / 196 mm against 5.7 / 14.5 / 19.0 mm (it takes the see-through ruler for book and misses the standing spine). The whole intake was reviewed and one way proposed (`docs/INTAKE_DECISIONS.md`, awaiting the owner's word): hand-written finder kept, lens distance from the set-up photos, thickness checked against the spoken page count, each detail read from where it is printed best with a second place agreeing, Gemini only for unsure fields. The details rules now cover translator, editor, pictures, later printings, pages, taka prices and the cover, barcode and back-cover checks (13 checks pass on made-up pages; not yet tried on real recognised text). Owner's choice, same day: every detail is looked for in every photo of the book and checked in three rings, most trusted first: the Mx records (Books, Requisitions, Deliveries and their checks), the rest of the book, then the internet; kept as a plan until the owner brings all things books together. The prototype's `settle()` and `mxBook()` do this on made-up data (16 checks pass); nothing is wired into the Mx app. Also 11 Dec: a pointed outline model for a computer beside the intake (Segment Anything 2) was tried on the same simulated photos and is not adopted as it stands (worst errors 24 to 65 mm against 5.7 / 14.5 / 19.0; right on the two books the hand-written finder gets wrong, badly wrong on others); damaged books are to be added to the simulated test. Later 11 Dec: the largest height error traced to a few stray pixels pushing out the tightest rectangle; each side is now fitted through most of its own outline (also the allowance for damaged books, which are not recognised: owner's choice). True lens distance, worst error: 5.7 / 14.5 / 19.0 → 3.9 / 3.8 / 11.0 mm. Still wrong: one thickness +11, standing heights up to −15.9, the learned lens distance; full simulated run not repeated. Owner's choices the same day, not built: the aim is free-hand, uninterrupted intake with the camera running, with room to put errors right; and a colour chart shown only at set-up replaces the white patches and light traps (which chart is undecided; the prototype still uses patches and traps). Later still 11 Dec, three more causes removed (lens distance from measured set-up heights: 655.5 against a true 655.4; front and back photos used together; deep shadow at a standing book's foot left out): true lens distance, worst error now 3.9 / 2.3 / 3.0 mm (was 5.7 / 14.5 / 19.0 at the start of the day). The block heights must be measured once: the owner is still to agree.
2. Build the chosen set page into the main mock-up; test; record.
3. Intake: find why sizes are wrong (one cause at a time, with a test that shows it), then the four-ruler frame, the
   grid piece, lens distortion.
4. Render the remaining inner pages; trace set pictures as one scene.

## Risks

- The prototypes are now saved in `prototypes/` (owner's choice, 10 Dec 2026: source and finished pictures). Not kept:
  old backup copies, fault-hunting pictures, screenshots, and the raw Poly Haven downloads (free to fetch again).
- The owner's reference photos and photos downloaded for testing must never be committed or published.
