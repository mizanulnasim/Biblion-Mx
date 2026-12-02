# Data the app keeps that it no longer needs

3 Dec 2026, at the owner's request: what is kept after a day or a month is closed and could be cleared. Nothing here is changed yet; each line is a proposal for the owner to accept or refuse. It comes from reading every table (`server/store/tables.js`) and everything that removes rows today; row counts on a real shop were not measured.

## What is cleared today

Almost nothing. The only things ever removed are: a closed year's rows of 11 busy tables, moved to that year's archive (not deleted); activity-log entries older than 2 years, moved to an archive; and old backup files beyond the numbers set in Setup. Every other row the app has ever written stays in the live sheets for good.

## Could be cleared once the day is closed

| What | Why it is kept now | Why it is not needed | Proposal |
|---|---|---|---|
| **Sign-in codes** (`Device_Codes`): the 6-digit codes emailed to a shareholder's new device | Never removed | Each lasts 15 minutes and 5 tries; a used or expired one does nothing | Delete those expired for more than a day |
| **Ended sign-ins** (`Sessions`): signed out, revoked or expired | Never removed | Only a live sign-in is ever checked. "Sign-ins" on My settings shows recent ones | Delete those ended more than 30 days ago |
| **Forgotten devices** (`Trusted_Devices`): revoked or expired | Never removed | Same: only a live one is ever checked | Delete with the sign-ins |
| **The text read from an uploaded paper** (`Intake_Docs.text`, up to tens of thousands of characters, and the proposal built from it) | Kept after the paper is confirmed or discarded | Once confirmed, the record made from it and the photo itself are what matter; the text is only for reading the paper | Empty the text and proposal when the day the paper was confirmed or discarded is closed. The photo and the record stay |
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
| **The activity log** (`Audit_Log`) | Who changed what. Already moved to an archive after 2 years |
| **Money entries, stock changes, punches, payslips, closings** | The books. Already moved to year archives, never deleted |
| **Uploaded bill and challan photos** | The evidence behind entries |
| **Cancelled and replaced entries** | They explain the corrections |
| **Backups** | Already limited by the numbers in Setup |

## On the phone

The phone keeps a copy of some screens for working offline, entries waiting to be sent, and (once built) drafts of unfinished forms. All of it is removed at sign-out; drafts after 7 days. Nothing there outlives its use.

## What it would take

One nightly step in the hourly job, working in small batches, each rule switchable in Setup, with a line in the activity log saying how many rows went. Nothing would be deleted that a backup taken before the change does not still hold.
