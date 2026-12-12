# Pre-deployment audit, Phase 1 (read-only)

2 Dec 2026. Five independent reviews of the whole app: design, navigation and workflows, calculations, performance, and a browser walk-through. Nothing was changed. Each finding names its file; "confirmed" means it was reproduced by running the real code, "read" means it comes from reading it.

**In one paragraph.** The app is light (inside every size limit, no dependencies) and the browser walk-through of 132 real pages at desktop and phone size found no console errors, no broken links, no missing translations and no double saves on the main forms. The serious problems are elsewhere: four money and attendance calculations give wrong figures, the server will slow sharply after about 3,000 money entries and its hourly job blocks everyone's saves, most one-tap actions can save twice on a weak connection, and dark mode has unreadable text.

## 1. Baseline (for the before/after comparison in Phase 3)

| What | Now | Limit |
|---|---|---|
| Start-up script (compressed) | 88,081 B | 100,000 |
| App styles (compressed) | 9,917 B | 12,000 |
| Page chunks (58) | 205,908 B in all; largest 12,817 | 15,000 each |
| Language files, core | en 33,121 B · bn 38,877 B | 50,000 |
| Fonts | 3 × Barlow (≈19 KB each) + Squada One 6 KB | |
| First visit to the sign-in screen | ≈12 requests, ≈233 KB | |
| Installed for offline (background) | up to 194 requests, 748 KB | |
| Opening Home | 7 server calls | |
| Opening Money | 2 server calls | |
| Idle, screen on | 1 server call every 30 s per person | |
| A warm read (e.g. `money.list`) | 0 sheet reads, 22 cache calls | |
| A save (`money.save`) | 2 spreadsheets opened, 3 reads, 3 writes | |
| Hourly job with nothing due | 40 spreadsheet opens, 151 reads, 199 finder searches | |

Request counts are derived from the code and build, not browser-measured. Times on real Google are estimates until tried there.

## 2. Calculations (27 defects; 17 confirmed)

### High
| # | What goes wrong | Example | Where |
|---|---|---|---|
| H1 | A shareholder's **salary deduction clears the advance but doesn't reduce what he is owed** (confirmed) | Owed 10,000; advance 5,000; deduction 5,000 → still owed 10,000 (should be 5,000) | `shared/money/kinds.js:146`, `server/modules/month.js:420` |
| H2 | A leaving shareholder's **statement counts the buyout twice** (confirmed) | Buyout 100,000 → statement total 200,000 | `server/modules/share-changes.js:92`, `client/src/pages/share-changes.js:87` |
| H3 | **Changing the month's start day after a month is closed** shares the same days out twice (confirmed) | One 10,000 income → 20,000 profit owed | `server/modules/settings.js:60`, `month.js:40` |
| H4 | **Punching out after midnight is refused**; the day shows no punch-out and zero hours (confirmed) | In 15:00, out 00:20 → error | `server/modules/attendance.js:75` |

### Medium
| # | What goes wrong | Where |
|---|---|---|
| M1 | A staff salary deduction isn't set against the month's salary: the month stays "part paid", turns overdue, and blocks the month-closing step (confirmed) | `payroll.js:189`, `month.js:248` |
| M2 | A customer's returned book still counts as sold: its cost and the publisher's due stay, and double when it sells again (confirmed) | `books.js:662`, `suppliers.js:64`, `month.js:158` |
| M3 | Days after a person's last day count as absent (26 absent days for someone who left on the 10th) (confirmed) | `attendance.js:202` |
| M4 | Unused leave keeps growing after the last day, about 1.5 days a month the settlement is late (confirmed) | `leave.js:51`, `separation.js:76` |
| M5 | Dues a person owes the shop are left out of the staff final settlement and the shareholder statement (confirmed) | `separation.js:94`, `month.js:445` |
| M6 | A cancelled vendor purchase keeps its café stock: "used" and the forecast are inflated (confirmed) | `money.js:551`, `cafe.js:129` |
| M7 | A drawer entry dated on a day that already has its shift leaves short/over stale; closing still says the cash balances (confirmed) | `shift.js:30`, `closing.js` |
| M8 | Payables and shareholders reports say a person "doesn't add up" when a salary adjustment exists (confirmed) | `payroll.js:260`, `reports.js:555` |
| M9 | Stock-take corrections hit profit one way only (2 fewer of A, 2 more of B at the same cost = a 600 loss), and two reports disagree (confirmed) | `month.js:158`, `reports.js:328` |

### Low
L1 shares don't add to the profit by a paisa (confirmed) · L2 challan "Less" rounding leaves totals off by paisa (confirmed) · L3 "on time" for tasks uses the UTC date in Stars and HR reports (read) · L4 monthly repeating events drift from the 31st (31 Jan → 3 Mar) (confirmed) · L5 an event's printed list counts lapsed places (read) · L6 cancelling an event skips lapsed but unchecked payments (read) · L7 a booking's deposit can be edited after its income is recorded (read) · L8 employment report double counts first/last-day joiners and leavers (read) · L9 dashboard projection divides by days without a shift; "in" count includes rejected punches (read) · L10 on-screen previews don't read Bangla digits or commas the way the server does (read) · L11 a number cell hand-typed as text in Sheets silently becomes "not a number" in totals (read) · L12 Loyverse date order can be guessed wrong for days 1–12 (read) · L13 café expiry uses received date, not expiry date (read) · L14 average cost revalues open months when a new delivery arrives (as specified; noted).

Checked and sound: month keys for any start day, payslip arithmetic, loan interest by day, loss carried forward, profit by area, cash balances across screens, vendor bill allocation, delivery totals, café use and forecasts, seat holds, earned leave, paging totals, sorts. Not reached: uploads, café orders, requisition quantities, review scoring, claims, PDF/Excel builders, opening figures.

## 3. Server speed and Google's free limits

| # | Risk | Where | Size |
|---|---|---|---|
| F1 | **The hourly job holds the lock for its whole run** (every save waits, then fails "busy"), has no check against the 6-minute limit, and reopens everything per job. Idle run ≈70–185 s (estimate), 28–74 of the 90 free trigger-minutes a day | `server/kernel/jobs.js:59` | Medium |
| F2 | **Tables past ≈900,000 characters are read in full on every request.** Reached at ≈3,060 money entries (6–11 weeks of trading), ≈2,800 saves, ≈1,850 activity entries. At 10,000 entries each page reads 370,000 cells | `server/store/db.js:77,132,228` | Large |
| F3 | **Every save reads the whole table of past save ids**, which is never pruned | `server/kernel/router.js:26` | Small |
| F4 | **Once a year is archived, every request downloads and unpacks that year's file** (1–3 s each, estimate) | `server/store/db.js:204` | Large |
| F5 | Two cache calls per table, one table at a time: 89 calls for one Home request | `db.js:121` | Small–medium |
| F6 | Some reads write without the lock (two can pick the same row); uploads hold the lock during Drive, OCR and Gemini (5–30 s) | `router.js:89`, `intake.js:42` | Medium |
| F7 | When the 100-emails-a-day limit is hit, the hourly job aborts before backups run | `jobs.js:78`, `notify.js:31` | Small |
| F8 | The monthly restore test checks every stored document one by one (minutes at 2,000 documents); incremental backups read every sheet first | `backup.js:298,323` | Medium |
| F9 | Offline install downloads both languages, the customer page and large icons: ≈230 KB a person never uses; one failed file fails the install | `client/sw.js:15` | Small |
| F10 | Each open screen polls every 30 s; any change makes every phone run the most expensive small read; task reminders trigger it hourly for nothing | `client/src/core/live.js:14`, `tasks.js:219` | Small |
| F11 | Book lists send 23 fields per title (≈2 MB at 5,000 titles); money rows send 23 empty fields; task photos load full size as thumbnails | `books.js:137`, `task-view.js:27` | Small |
| F12 | No size guards: file rows with thumbnails and OCR text, a promotion to 2,600+ customers (cell limit), cache chunks with Bangla text may exceed 100 KB, sign-ins never pruned | `library.js:20`, `promotions.js:162`, `db.js:76` | Small each |
| F13 | Sheet calls inside loops, mostly in jobs (list in the performance review) | `db.js`, `platform.js` | Small |
| F14 | Promotion recipient search sends a request per keystroke; stock-take draws every title; the build doesn't minify (88.1 → ≈85.5 KB by stripping indentation alone; styles 9.9 → ≈8.1 KB) | `promotions.js:106`, `stocktake.js:60`, `tools/build.mjs` | Small |

Already efficient: all Sheets access in two files, one read per table per request, batched writes, paged lists with debounced search, polling stops when the screen is hidden, photos shrunk before upload.

## 4. Workflows and navigation

| # | Problem | Where |
|---|---|---|
| W1 | **Most saves get a new id on every tap** (only 8 of ≈200 keep one), so tapping again after a lost reply can save twice. Confirmed unguarded: expense claims, issued letters, membership renewals (each repeat adds a year) | `client/src/core/api.js:117` |
| W2 | ≈20 one-tap actions have no busy state and no error message (Accept on leave, claims, rota, payroll; task Start/Done; issue letter; renew). Offline, nothing happens at all | `decide-common.js:36`, `tasks.js:221`, `letters.js:44` … |
| W3 | The expense-claim form is wiped when anyone else saves a money entry (spec 19: "forms are never interrupted") | `claims.js:112`, `core/live.js` |
| W4 | Daily shift / Book sales: change the date, choose "Stay" → the field shows the new date but Save records the old one | `daily.js:174`, `book-sales.js:150` |
| W5 | Daily shift saved offline shows a blank form again; a task marked done offline still shows open | `daily.js:266`, `tasks.js:237` |
| W6 | A hanging connection shows "Saving…" for up to 137 s (3 × 45 s) | `api.js:22` |
| W7 | The keyboard shortcuts in spec 20.3 (N, /, G H, ?) don't exist | `shell.js` |
| W8 | ≈20 detail pages have no way back to their list and highlight nothing in the menu (in the installed app there is no browser Back) | `shell.js:45` |
| W9 | The chosen tab is lost on Back and reload | `customers.js:108`, `tasks.js:391` … |
| W10 | Book sales forgets it has unsaved changes after a line is removed | `book-sales.js:196` |
| W11 | "Leave without saving?" and delete confirmations focus the dangerous button, so Enter confirms; form dialogs open focused on Close | `ui/dialog.js:40,76` |
| W12 | Phone menu: 45 hidden links stay in keyboard order, Esc doesn't close it, bottom bar lacks `aria-current`; no skip link | `shell.js:55,169` |
| W13 | Outside links (WhatsApp, the public page) lack `noreferrer` and any "opens elsewhere" mark | `cafe-orders.js:228` … |
| W14 | Enter in the book-sales Title field saves the sale at once (browser walk-through) | `book-sales.js` |

Working well: the three main offline forms keep one id through retries and edits; forms block Enter-plus-click; list page and search survive reload; failed saves go to "Saved on this phone" and are sent once (walk-through confirmed).

## 5. Design and screens

| # | Problem | Evidence | Where |
|---|---|---|---|
| D1 | **Dark mode: green text on dark is unreadable** (links, quiet buttons, current menu item) | Contrast 1.4:1; needs 4.5 | `tokens.css:70–119` |
| D2 | Dark mode: white on the red (delete button, error toast, bell count) | 2.3:1 | `app.css:39,197,586` |
| D3 | **Loading shows a blank area** in 62 places; no loading component exists | `/closing`, `/reports` 0 px tall for the whole wait | `pages/*.js`, `ui/feedback.js` |
| D4 | Errors have no "Try again"; `/claims` shows the error twice | | `feedback.js:18` |
| D5 | Aligned figures (`tabular-nums`) set in 7 places only; missing in tables, pager, chips, inputs, dates | 27 of several hundred numbers | `app.css` |
| D6 | Rota scrolls sideways on a computer (spec 20.5 forbids it) | 17 px at 1280, 197 px at 1100 | `rota.js`, `app.css:279` |
| D7 | Eight hand-made input styles (heights 34–44, corners 6 and 12); 20 font sizes with no type scale; ≈240 literal sizes | Money: search (12) beside filters (6) | `app.css` |
| D8 | A colour name that doesn't exist (`--muted`) in two rules; the dark colours are kept twice by hand | | `app.css:453,631`, `tokens.css` |
| D9 | Touch targets under 44 px: top-bar icons 40, the "to send" light 10×10, menu links 40, tabs 42, filters 42, task titles and link rows 24 | measured at 390 px | `app.css` |
| D10 | Phone top bar: the title is crushed when something is waiting to send; long titles wrap to three lines | walk-through screenshots | `app.css` (topbar) |
| D11 | The page bar shows on one-page lists ("Page 1 of 1"), against spec 20.4 | | `ui/list.js:109` |
| D12 | Boxes inside boxes: 68 bordered cards inside bordered panels on a phone, leaving ≈290 px of content | | `app.css` |
| D13 | `/me` is 8,480 px tall with 5 filled buttons and nothing folded away; Tasks shows 68 quiet buttons | | `me.js`, `tasks.js` |
| D14 | Screen readers hear every page draw in full (`aria-live` on the whole app); tabs lack tab roles; list rows aren't real links | | `index.html:18`, `list.js:22` |
| D15 | Input borders are fainter than the 3:1 asked for controls; sage green text on the customer page (light) is 3.5–3.9:1 | | `tokens.css`, `public.css` |
| D16 | Empty states are one sentence with no action | "None yet." | `feedback.js:14` |

Good: colours only in the token files; spacing on one scale; no sideways scroll on any phone page; light-mode contrast strong; native dialogs; focus rings everywhere but one field; no layout animations.

## 6. Where the brief conflicts with decisions already approved

Each needs the owner's choice before Phase 2 touches it.

1. **Fonts:** brief says one font at most; approved: Barlow + Squada One.
2. **Button corners:** brief 8 px; approved 12 px, the same as fields.
3. **One filled button per view** against the approved row rule (each row's main action filled): Home shows 5, Tasks 6.
4. **Row actions behind "•••"** against the approved quiet text buttons in order of use (a task row can show seven).
5. **44 px touch targets** against the approved 36 px compact button (162 on a phone).
6. **Command palette** against the approved "Go to…" box in the menu (a Ctrl+K shortcut to that box conflicts with nothing).
7. **Collapsible icon rail** against the approved menu with group names (several items share an icon).
8. **Dark green as text in dark mode:** the colour is approved, but it can't be read there; a lighter text shade for dark needs a nod.
9. **Whole Taka or paisa:** amounts are kept to two decimals though money is "whole Taka" (L1, L2).
10. **Month start day** (H3): refuse the change once a month is closed, or apply it from the next open period.
11. **The large server change** (F2, F4): running balances and "recent rows" windows instead of whole-table reads. It should land before ≈3,000 money entries.

## 7. Proposed order for Phase 2

1. Wrong figures: H1–H4, M1–M9, then the low ones.
2. Double saves and lost work: W1–W6, W10, W11.
3. Server limits, small first: F3, F7, F5, F10, F9, F12, F14; then F1, F6, F8; then the large F2/F4.
4. Readability and states: D1–D6, D9–D11, W12–W14, D14.
5. Harmonising: D7, D8, D12, D13, D15, D16, W7–W9, and whatever the owner chooses from section 6.

Not covered in Phase 1: owner-only pages in a browser, real Google latency, real devices, Safari and Firefox, the punch device screen, printing and downloads.
