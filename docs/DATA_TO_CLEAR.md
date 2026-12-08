# Data the app keeps that it no longer needs

3 Dec 2026, at the owner's request: what is kept after a day or a month is closed and could be cleared. It comes from reading every table (`server/store/tables.js`) and everything that removed rows at the time; row counts on a real shop were not measured. The owner accepted every proposal ("I agree with your proposals"), and they are built as a nightly clean-up: the last section says what was built from each line, where it differs from the proposal and why, and the one line that was not built. The tables below are the proposals as they were made.

## What was cleared before

Almost nothing. The only things ever removed were: a closed year's rows of 11 busy tables, moved to that year's archive (not deleted); activity-log entries older than 2 years, moved to an archive; and old backup files beyond the numbers set in Setup. *(Since 8 Dec 2026, owner's choice: a closed year's activity log, its ended sign-ins and its used-up café batches move into the year's archive too; see the last section.)* Every other row the app has ever written stays in the live sheets for good.

## Could be cleared once the day is closed

| What | Why it is kept now | Why it is not needed | Proposal |
|---|---|---|---|
| **Sign-in codes** (`Device_Codes`): the 6-digit codes emailed to a shareholder's new device | Never removed | Each lasts 15 minutes and 5 tries; a used or expired one does nothing | Delete those expired for more than a day |
| **Ended sign-ins** (`Sessions`): signed out, revoked or expired | Never removed | Only a live sign-in is ever checked. "Sign-ins" on My settings shows recent ones | Delete those ended more than 30 days ago |
| **Forgotten devices** (`Trusted_Devices`): revoked or expired | Never removed | Same: only a live one is ever checked | Delete with the sign-ins |
| **The text read from an uploaded paper** (`Intake_Docs.text`, up to tens of thousands of characters, and the proposal built from it) | Kept after the paper is confirmed or discarded | Once confirmed, the record made from it and the photo itself are what matter; the text is only for reading the paper | Empty the text and proposal when the day the paper was confirmed or discarded is closed. The photo and the record stay |
| **Emails that waited** (`Mail_Outbox`): emails that could not go at once (the day's allowance, a failure), with their state | Kept for good; an event email keeps no text, only which registration it is for | Once sent (or dropped because it was no longer wanted) the row only says that it went | Delete sent and dropped ones older than 90 days; keep failed ones a year |
| **Read, closed notifications** (`Notifications`) | Kept for good; the screen shows the last 365 days | A notice that was read and whose matter is settled tells nobody anything | Delete read ones older than 90 days; keep unread ones |
| **Stock-count working figures** (`Stock_Take_Counts`): one row per title per count | Kept after the count is finished | The table's own note says "working figures, not logged: the stock changes they lead to are" | Delete a count's rows once it is approved and its day is closed. The count's result and stock changes stay |

## Could be cleared once the month is closed

| What | Why it is kept now | Why it is not needed | Proposal |
|---|---|---|---|
| **Nightly check results** (`Night_Checks`): what each night's check found | One row a night, for good | A finding matters until it is put right; after the month closes it is history nobody opens | Keep the last 60 days |
| **Ticks on day checklists** (`Checklist_Ticks` for a day's closing) | Kept for good | The closing itself records that the day was closed, by whom, and what was skipped | Delete a day's ticks when its month is closed. Month, onboarding and clearance ticks stay |
| **Decided rota requests, attendance corrections and detail changes** (`Rota_Requests`, `Attendance_Fixes`, `Detail_Changes`) | Kept for good (corrections go to the year archive) | The decision is already in the rota, the punch or the staff record, and in the activity log | Move decided ones out with the year archive, as corrections already are |
| **Downloaded customer lists** (`Customer_Exports` and their PDF and Excel files on Drive) | Every download kept as a sensitive file | A copy of every customer's name and number, per download, is a privacy risk more than a record | Keep the note that a list was downloaded and by whom; delete the files after 30 days |
| **Month-end report files** (PDF and Excel on Drive) | Kept for good | These ARE the record of a closed month | **Keep.** Listed here only because they grow; they are small |
| **Who read which announcement** (`Doc_Reads`) for announcements withdrawn or replaced | Kept for good | Only matters while the announcement stands | Keep for procedures and job descriptions (they are acknowledgements); delete for announcements a year after they were published |
| **Used-up café batches** (`Cafe_Batches`) | Kept for good | A batch fully used and past its date no longer affects any count or forecast | Move out with the year archive |
| **Closed applicants' details** (`Applicants`: CV text, interview notes of people not hired) | Kept for good | Personal details of people who never joined | Delete two years after the vacancy closed, or sooner if the owner prefers |

## Looks removable, but is needed

| What | Why it must stay |
|---|---|
| **The record of every save** (`Ops`) | It stops the same entry being saved twice when a phone sends it again, even long after. The specification keeps it for good. Its stored reply could be emptied after a year without losing that protection; that is the one saving to consider here |
| **The activity log** (`Audit_Log`) | Who changed what. Already moved to an archive after 2 years; a closed year's entries now move into that year's archive (owner's choice, 8 Dec 2026) |
| **Money entries, stock changes, punches, payslips, closings** | The books. Already moved to year archives, never deleted |
| **Uploaded bill and challan photos** | The evidence behind entries |
| **Cancelled and replaced entries** | They explain the corrections |
| **Backups** | Already limited by the numbers in Setup |

## On the phone

The phone keeps a copy of some screens for working offline, entries waiting to be sent, and drafts of unfinished forms (built, specification 18.6b; owner's choice, 2 Dec 2026). All of it is removed at sign-out; drafts after 7 days. Nothing there outlives its use.

## What was built (3 Dec 2026)

One nightly step in the hourly job (`server/modules/cleanup.js`; specification 23.5), between 03:00 and 06:00 after the night's backup. Each rule has its own switch in Setup → Backups, all on to start. It clears only what a backup from the last two days already holds (no row changed since that backup; with no such backup it does nothing and tells the shareholders), at most 500 rows of a table a night, and writes one line in the activity log with how many of each it cleared. The Backup page shows the last run.

| Proposal | Built | Where it differs, and why |
|---|---|---|
| Sign-in codes | Yes (`cleanup.codes`) | Used ones go too, without waiting a day |
| Ended sign-ins, forgotten devices | Yes (`cleanup.signins`) | |
| Text read from an uploaded paper | Partly (`cleanup.upload_text`) | The prepared entries (the proposal) are emptied for a paper confirmed, filed on a record or discarded, once that day is closed. **The text of a paper that is kept stays**: the document library's search reads it (it is how a paper is found by any word on it), and the upload's own page shows it. A discarded paper's text is emptied; if the paper is brought back from the bin its text is read again and the person says once more what it is. Papers set aside by the app after 30 days unconfirmed are left as they are (the proposal named confirmed and discarded ones). To clear the kept papers' text as well, the library's search would first need its own, shorter copy: a decision for the owner |
| Read, closed notifications | Yes (`cleanup.notifications`) | "Matter still open" means: an approval nobody has decided, a task still open, a paper still about to expire. Those stay even when read |
| Stock-count working figures | Yes (`cleanup.stock_counts`) | Both the count's day and the day it was applied must be closed. A cancelled count's figures are left (the proposal named approved ones) |
| Nightly check results | Yes (`cleanup.night_checks`) | The last result always stays, whatever its age, so the dashboard has one to show |
| Ticks on day checklists | Yes (`cleanup.day_ticks`) | Only for a day that was itself closed (its closing keeps the checklist; a day never closed has no such record, so its ticks stay). The day's page now shows a closed day's ticked steps from the closing. If such a month and day are reopened, the step is ticked again before closing |
| Decided rota requests, detail changes | Yes, no switch | They move out with the yearly archive, as attendance corrections do; waiting ones (and a swap the colleague has not answered) stay live. A detail change has no date of its own, so the day it was asked places it in a year |
| Downloaded customer lists | Yes (`cleanup.exports`) | The files go to Drive's bin and leave the document library; the row (date, by) stays. No page lists past downloads, so there was none to change |
| Month-end report files | Kept, as proposed | |
| Who read which announcement | Yes (`cleanup.announcement_reads`) | Only once the announcement is withdrawn, or for reads of a version since replaced. For an announcement still shown, clearing would bring it back to everyone as unread and to be acknowledged again |
| Used-up café batches | Yes, no switch (owner's choice, 8 Dec 2026: "Move with yearly archive") | Not built on 3 Dec; built on 8 Dec. A batch moves with the yearly archive when it came in by the item's last count of that year, its purchase is settled, and the year's counts used it up, oldest expiry first (`server/modules/cafe-forecast.js` `usedUpBatches`). The café carries the rest forward the way the money accounts do: the archived batches' quantity is taken off what the counts used, so the remaining batches are used from where they were. A count or a day inside a closed year still reads the year's batches. A test checks that count sheets, the expiry list and the item list read the same before and after archiving (`tests/server/year-archive.test.mjs`) |
| Closed applicants' details | Yes (`cleanup.applicants`) | Two years after the applicant was turned down or withdrew (not after the vacancy closed: a vacancy has no closing date). Someone who reached a staff record is never deleted, even if they withdrew during onboarding |

Nothing in "Looks removable, but is needed" is touched; the stored replies in the record of every save are left as they are.

**Also with the yearly archive (owner's choice, 8 Dec 2026: "Yearly archive").** A closed year's activity log goes into its archive spreadsheet and Excel and into an archive file of its own, opened from Activity log → Archived; sign-ins begun before the year ended that have since ended (signed out, revoked or run out) go into the archive spreadsheet without their secret parts and are never read back. The record of every save (`Ops`) stays live: it is what stops a phone's repeated send from saving an entry twice.
