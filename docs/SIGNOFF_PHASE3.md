# Pre-deployment pass: verification and sign-off (Phase 3)

2 Dec 2026. This closes the three-phase pass: the read-only audit ([AUDIT_PHASE1.md](AUDIT_PHASE1.md)), the fixes, and this check. The owner's choices are in [DECISIONS.md](DECISIONS.md) ("Pre-deployment pass").

**Verdict.** Ready to put on real Google for the trial in [TRY_ON_GOOGLE.md](TRY_ON_GOOGLE.md). Everything that can be checked on this computer passes. What can only be checked on real Google, real phones and a printer is listed in section 6; none of it is known to be wrong, it is unverified.

## 1. What was run

| Check | Result |
|---|---|
| `./install.sh` (build, hygiene check, every test) | **461 of 461 tests passed**; hygiene check passed |
| Every screen opened in a browser, as owner, manager and staff, at phone size (light) and computer size (dark) | 440 openings: no script errors, no sideways scrolling, no page left on "Loading…", no untranslated message ids |
| Figures before and after a year is archived, with the server cache on and off | The same, to the Taka, on the main screens (money, vendors, dues, books, café, dashboard, home, closing, drawer) |
| Any accent colour readable in both themes | 11 colours including black, white, yellow and mid-grey: 4.5 to 1 or better |

## 2. Wrong figures found and fixed (audit section 2)

All 4 high, 9 medium and 13 low findings are fixed, each with a test that fails on the old code (`tests/server/audit-figures.test.mjs`, 18 tests). The main ones:

| # | Was | Now |
|---|---|---|
| H1 | A shareholder's salary deduction cleared the advance but not what he was owed | Owed 10,000, advance 5,000, deduction 5,000 → owed 5,000 |
| H2 | A leaving shareholder's statement counted the buyout twice | Counted once |
| H3 | Changing the month's start day after a month was closed shared the same days twice | The new day counts only after the last closed month; the app asks first |
| H4 | Punching out after midnight was refused | Counted on the day the shift began |
| M1–M9 | Salary deductions, drawer carry-over, publisher dues, café cost, leave days and others | Fixed, each tested |
| — | Paisa in totals | Whole Taka everywhere (owner's choice); quantities and unit costs keep decimals |

L14 is as the specification says and was left.

## 3. Double saves and lost work (audit section 4)

W1–W6, W10, W11 and W14 are fixed: one tap sends one save and the button is busy meanwhile; a save whose reply was lost goes again under the same id, so the server can't save it twice; an entry kept on the phone can't be sent after it was changed elsewhere; live refresh waits while a form is being filled; the menu drawer closes with Escape and is out of reach when closed.

## 4. Speed and Google's limits

| What | Before | After | Limit |
|---|---|---|---|
| Start-up script (compressed) | 88,081 B | 91,386 B | 100,000 |
| App styles (compressed) | 9,917 B | 8,678 B | 12,000 |
| Largest page chunk | 12,817 B | 12,811 B | 15,000 |
| Language file, core | en 33,121 · bn 38,877 B | en 33,530 · bn 39,345 B | 50,000 |
| Installed for offline | 194 files, 748 KB at once | 13 files (268 KB) first; the rest after, in the person's language | |
| Hourly job, nothing due | 40 spreadsheet opens, 151 reads, 199 searches | 4 opens, 4 reads, 0 searches | 90 min of script time a day |
| A list with 10,000 entries, warm | 370,037 cells read | 0 cells read (from the cache, kept compressed) | |
| A save (`money.save`), measured | — | 3 opens, 5 range reads, 1 search | |
| Idle polling | every 30 s | every 30 s, slowing to every 2 min after 10 quiet polls | |

- **Running totals.** Balances (accounts, dues, loans, salaries, vendors, publishers, book and café stock) keep each closed year's sums and add only the open years' rows. An everyday screen no longer opens a closed year; a report or a search reaching back opens only the years it needs.
- **The hourly job** takes a lock per job, stops at 4.5 minutes and carries on next hour where it stopped.
- **Email** stops before Google's daily limit and says so.
- The start-up script grew by 3.3 KB for the loading view, Try again, the More menu, the way back and readable colours.

The "before" request counts were worked out from the code; the "after" counts were measured against the local stand-in for Google Sheets. Real times on Google are not yet known.

## 5. Look and ease of use

- Dark mode: links, the current menu item and quiet buttons were unreadable (1.4 to 1); now 4.5 to 1 or better with any accent. Writing on red is readable.
- A page that hasn't drawn says it is loading; a page that couldn't load offers Try again.
- Figures line up everywhere. The rota no longer scrolls sideways.
- Everything tapped takes 44px. Titles fit the phone's top bar.
- One corner (8px), even button padding, five text sizes, one field style with a visible edge.
- One filled button a screen; a row with more than three actions folds the rest under More. My settings folds (11,043 px tall → 1,245 px).
- A task done on its own screen has no Start button: opening the screen starts it (owner's request).
- Pages the menu doesn't list have a way back and light their list up in the menu. Tabs survive Back and reload.
- The shop's colour (Setup → The shop) colours customer pages, tickets, emails, posters and letterheads; an event can have its own.
- The keyboard shortcut list left the specification (owner's choice).
- **The customer events page was rebuilt** (owner's request):
  - The soonest event is a large ticket with how far off it is and "Book a place"; later events sit under their month.
  - An event's page has Add to calendar, Share and Open in Maps, and on a phone a booking bar at the foot.
  - A few lines about the shop and its opening hours, written in Setup, show under the events.
  - The watercolour leaves are gone. The square capitals stay (owner's choice). "Find my ticket" was built and then removed (owner's choice).
  - Tried in a browser: a booking, the calendar file (right date and time), the booking bar, Bangla, light and dark, and the shop text saved through Setup as the owner.
- Mobile numbers typed in Bangla digits are accepted.

## 6. Not verified here: try these on real Google

1. **Times.** How long Home, Money and a save take on real Sheets, and that the hourly job stays well inside Google's daily script time.
2. **Real devices and browsers.** Only Chromium was used. Safari on iPhone and Firefox are untried, as is installing the app on a phone.
3. **Printing and files.** Tickets, ID cards, payslips, PDFs and Excel were not printed or opened in Excel.
4. **The punch device screen** at the shop.
5. **Email** as it arrives in Gmail, including the ticket in the event's colour.
6. **The Gemini reading of bills** (needs the real key in Script Properties).
7. **Customer page:** Share and Open in Maps on a real phone, and tickets with real event photos.
8. **Bangla** on every screen by eye; the tests only prove no message is missing and placeholders match.

## 7. Known and left for later

| What | Why it can wait |
|---|---|
| ~~The activity log (Ops) and sign-ins are never pruned~~ | Done. Ended sign-ins are cleared 30 days after they end (`cleanup.signins`, 3 Dec 2026), and a closed year's activity log and ended sign-ins move into its yearly archive (owner's choice, 8 Dec 2026). The record of every save (`Ops`) stays live: it stops an entry being saved twice when a phone sends it again |
| Backups and the restore test read every table each time (F8) | Fine for the first years; grows with the data |
| Task photos are sent whole, not as small previews (F11) | A task photo is made about 1,600 px on its long side (JPEG at 0.8, kept upright) on the phone before sending (owner's choice, 8 Dec 2026). The task's page still shows that photo, not a smaller preview |
| A few row-by-row loops in rarely used setup screens (F13) | Small tables |
| ~~Other empty lists still say only "None yet" (D16)~~ | Done: an empty box reads "No <things> yet." or "Nothing here yet.", and a list that opens narrowed and has nothing says "Nothing here yet." with a small "Show everything" (owner's choice, 8 Dec 2026) |
| ~~The pale panel behind payment steps on a customer page stays green when an event has its own colour~~ | Done: it is a pale tint of the event's own colour (owner's choice, 8 Dec 2026) |
| The nightly data check reads every year once a night | It is the check that the running totals still add up |

## 8. Putting it on Google (by hand)

Follow [TRY_ON_GOOGLE.md](TRY_ON_GOOGLE.md). In short:

1. Run `./install.sh` and see every test pass ("659 of 659 passed" on 8 Dec 2026; 461 at this sign-off).
2. Part 1 of the guide: upload `dist/gas` to Apps Script with `clasp push`, deploy it as a web app, add the one-time `SETUP_CODE` (and, if wanted, `GEMINI_KEY`) as Script Properties, and run `initialize` once.
3. Part 2: set the repository variable `BIBLION_API_URL` to the web app's `/exec` address; the Publish action builds, runs every check and publishes the app to GitHub Pages. Build once more with both addresses and push again.
4. Part 3: open the app, type the setup code, make the first shareholder account and follow Getting started.
5. Try the list in section 6 above and Part 4 of the guide before staff use it.

## After this sign-off (note of 3 Dec 2026)

The figures above are those of 2 Dec 2026. Since then the menu and screens were redone by subject, Search was added, the events were rebuilt (customers' pages, ticket, gate, refunds, email queue) and times went to a 12-hour clock. The last full run on this computer: `./install.sh` passed the hygiene check and **579 of 579 tests**. The newer work was used in a browser as shareholder, manager, staff and customer, in English and Bangla, at phone and computer widths; it has not had this document's screen-by-screen pass again. Still unverified, as in section 6, and added to it: a phone camera reading a ticket's QR code, the event emails in real mail apps, printed ticket sheets, and the phone's own share sheet.
