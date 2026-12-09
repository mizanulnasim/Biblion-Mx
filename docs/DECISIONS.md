# Owner decisions

**The app's rulebook is `BIBLION_SPECIFICATION.md`**: it states every rule as it stands now. This file is the history of how the decisions were reached, oldest first; where an entry here differs from the rulebook, the rulebook wins.

These decisions were first made by the owner on 24 Nov 2026. `BLUEPRINT.md` describes v1 and was used as a **feature checklist only**.

## A completely new app
- Nothing is carried over from v1: no data, ids, spreadsheets, browser storage or code.
- v2 runs at its own web address. It has no v1 migration code.
- The database starts empty. The first owner creates their account with the one-time setup code, then sets up everything else.
- Tables, settings and actions are designed fresh. Only what a feature needs is added, when that feature is built.
- v1's Bangla is used only as a wording reference while writing new translations.

## Numbers and language
- Latin digits for all calculations, entries and stored values.
- Bangla digits only in text shown in Bangla.
- Where v1 spelled a word two ways, v2 uses:
  - "counted" → গণনা হয়েছে
  - "done" → সম্পন্ন
  - "open" as a button → খুলুন; "open" as a status → খোলা
  - "café stock" → ক্যাফের স্টক
- "Say why the quantity differs from the suggestion" → পরামর্শ থেকে পরিমাণ কেন আলাদা লিখুন
- Bangla sentences always carry every detail the English carries: who did it, what was done, how many days, today or yesterday.
- New words:
  - Receipts by item → আইটেম অনুযায়ী রসিদ
  - Saturday → শনিবার; Tuesday → মঙ্গলবার; Wednesday → বুধবার; Thursday → বৃহস্পতিবার
  - Thu (short) → বৃহস্পতি

## Brand
- The only logo is the hand-and-book drawing with the word "Biblion" (`assets/biblion-logo.png`), used on letterheads.
- App icons show the drawing only, black on white. The maskable icon has padding for Android's round crop.
- The accent colour is indigo `#4f46e5`. The top bar and splash screen use the same indigo.

## People and permissions
- Staff never enter money: no money entries, no expense claims, no daily shift, no typed book sales.
- Staff may count café stock, record waste, and take a customer's special book order (name and phone).
- Every staff member can always work with **their own** items without a permission: their tasks, shifts and swap requests, leave and leave balance, punches, and payslips. They never see anyone else's.

## Money kinds
- "Bonus paid" is a money kind for one-off extra pay to staff. "Salary adjustment" is not used.
- "Sold" and "Damaged or lost" are book stock changes on the Books page, not money kinds.
- Every money kind has help text, including "Food allowance paid" and the shareholder "Advance given" and "Salary deduction".

## Settings with starting text
- Performance criteria, the four letter templates, and the day and month closing checklists are written fresh. The owner edits them in Settings.

## HR
- All HR features in the blueprint are in scope. Their tables are designed fresh.

## Uploads
- Documents can be uploaded with the upload button, from Android Share, **and by drag and drop**:
  - dropping files on the upload area;
  - dropping files anywhere on the app window, which opens Upload with the files attached.
  - All three ways feed the same reading pipeline and the same checks: file types, the 10 MB PDF limit, and duplicate files.

## Deployment and workflow
- `clasp` may be used to deploy to Apps Script. It is never part of the app.
- Work goes on a branch and reaches `main` through a pull request the owner reviews.

## Milestone 2: money (assumptions to confirm)
These are working choices made while building. Each is easy to change.
- **Scope.** The money screen has the Money kinds and the shareholder pay kinds:
  - Vendors and Publishers come with the Books milestone, with their separate ledger.
  - Staff pay comes with HR.
  - The shareholder "Advance given" and "Salary deduction" come with payroll.
- **Due taken** means a person took goods and will pay later. No money moves; their due goes up. **Due collected** brings the money into an account and lowers their due.
- **Loan repayment** asks who pays back: the shareholder pays the shop, or the shop pays the shareholder.
- **Approval switches start as "final for a manager".** The amount limit starts at Tk 2,000. A shareholder can change both in Settings → Approvals.
- **Manager permissions.** Managers may enter expenses, transfers and dues directly. Other income and loans can be sent as requests. Shareholder pay is for shareholders only.
- **Who sees what.**
  - Managers see only the money entries they made, and no account balances.
  - Shareholders see everything.
- **Corrections and cancellations.**
  - The person who made an entry may correct or cancel it while it waits.
  - After that, only a shareholder can correct or cancel it.
- **Amounts** are shown with Bangladesh digit grouping: Tk 1,00,000.
- **Closed months** are locked in the month-closing milestone. Until then, no month is locked.

## Milestone 3: daily shift and day closing (assumptions to confirm)
- **The daily shift is stored as a money entry** of its own kind. It is approved, corrected, cancelled and logged like other money, and appears in the money list.
- **Sales are typed in.** Uploading the Loyverse report and the photo of the shift slip come with the upload milestone.
- **What the shift does to each account:**
  - Cash sales go into the cash drawer, and cash handed to a shareholder comes out of it.
  - Any short or over is booked to the drawer, so after the shift the drawer holds exactly what was counted.
  - bKash and card sales go to the accounts chosen on the shift. Cash handed over goes to the account it was handed to, for example "Held by a shareholder".
- **What the drawer should hold** is worked out as: the drawer's opening balance plus every entry dated up to and including that day, other than the shift itself.
- **Any short or over makes the shift wait for a shareholder,** whatever the size. A balanced shift follows the "Daily shift" switch in Settings → Approvals.
- **The day-closing checklist** has these steps:
  - shift entered (needed before closing);
  - drawer balanced;
  - nothing from the day waiting for a shareholder;
  - nothing unsent on this phone.

  Café count, deliveries and tasks join when those are built.
- **A closed day is locked for managers:** no new, corrected or cancelled money dated that day. A shareholder can still change it, and can reopen the day with a reason.

## Milestone 4: books, part 1 (assumptions to confirm)
- **Vendor and publisher entries** are stored with the other money entries but keep their own payables. They are never expenses, and they don't change profit.
- **What a publisher is owed:**
  - "Paid for copies as they sell": the cost of copies sold.
  - "Paid for everything delivered": the cost of copies delivered, less copies returned.
  - Both add the opening due, refunds and advances written off, and subtract payments.
- **A copy's cost** is the average cost of its deliveries. Before any delivery, it is the printed price less the publisher's commission.
- **Selling price** is the title's own price if it has one. Otherwise it is the printed price less the publisher's shop discount to customers, rounded to the taka.
- **"Covers sales up to"** is suggested as the latest sales day the payments so far, with this one, fully settle. You can change it.
- **"Bought with cash" from a publisher** isn't a separate kind. Record a delivery with "Paid on delivery" instead.
- **Damaged copies in a delivery** are sent back and never stocked. Keeping damaged copies at full or lower cost, extra and short copies, and delivery charges come with requisitions in part 2.
- **Same vendor bill number twice is blocked.** Case, spaces and punctuation are ignored ("MV-7", "mv 7" and "MV/7" are one bill). This is a little wider than the blueprint's "case and spaces".
- **What the shop owes vendors and publishers,** and supplier statements, are for shareholders only, like account balances.
- **Typed book sales** may take stock below zero, so typing a sale at the till never fails; the stock then shows in warning colour. Matching typed sales against the Loyverse upload comes with uploads.
- **Book approval settings** ("final for a manager, can be flagged") come with review flags. Until then, deliveries, stock changes and typed sales by managers are final.
- **Still to come in part 2:** requisitions, special orders, full stock-take, the Loyverse item import, and learning other names.

## Milestone 5: books, part 2 (assumptions to confirm)
- **A requisition draft asks again for what sold** since the publisher's last requisition, plus customers' open special orders. A publisher's first requisition looks back 30 days (a setting).
- **Drafts can be made automatically** each week (from Saturday) or each month, by the hourly job, for publishers with something to ask for. A manager checks a draft and sends it.
- **Matching a delivery to a requisition, title by title:**
  - **Short copies** stay "still expected", or are marked "not coming".
  - **Extra copies** are kept or sent back.
  - **Damaged copies** are sent back, kept at full cost, or kept at a lower cost. Kept damaged copies count as received.
- **Closing a requisition** marks what is left "not coming". Its special orders wait for the next requisition.
- **Special orders:**
  - Staff can take them, and can see the book catalogue to do so (without costs).
  - Only managers and shareholders can see the list, because it holds customers' names and phones.
  - An order is marked arrived when a delivery brings its title, oldest order first.
  - "Tell the customer" opens WhatsApp with the message ready, and marks the order as told.
- **An advance taken on a special order** is noted on the order. The money itself counts in that day's sales, through the daily shift.
- **Stock-take:**
  - Only one is open at a time.
  - Counts are kept between sittings.
  - Applying it changes only the titles counted.
- **Still to come:** the Loyverse item import, and learning other names for titles, come with uploads.

## Milestone 6: uploads, part 1 (assumptions to confirm)
- **Ways in:**
  - the upload button in the top bar, and Home;
  - **drag and drop**, on the upload area or anywhere on the app (a "Drop to upload" layer appears);
  - **Android Share** from another app, up to 10 files at a time.
- **Before upload:**
  - Photos are shrunk to at most 1600 px and saved as JPEG.
  - Two or more photos are joined into one PDF unless you untick it.
  - PDFs are limited to 10 MB.
- **The same file twice is refused** (found by its fingerprint), unless the earlier upload was discarded.
- **Text reading:** Drive's free text reading reads in Bangla and English. The app asks what the document is before anything else, and before Gemini is used.
- **Gemini is off by default.** When a shareholder turns it on and saves a key, it is used only for receipts and bills, and only to fill in what the text reading missed (and, owner's choice, 8 Dec 2026, on one paper when a person asks and says yes: see "Save a paper"). The key is kept in Script Properties, never in a sheet or a reply.
- **Document kinds handled for now:**
  - expense receipt and utility bill, which become an expense;
  - vendor bill, which becomes a purchase on credit or paid on the spot ("COD" or "Received" means paid);
  - payment slip, which becomes a vendor or publisher payment (or an expense, income or transfer, as you choose);
  - publisher's challan, which becomes a delivery with its title lines, adding titles that are new;
  - "something else", where the file is just kept.
- **One document makes one entry.** A challan's payment on delivery is part of the same delivery.
- **Duplicates:**
  - A possible duplicate offers to file the document on the earlier entry instead.
  - The same challan for the same publisher is refused, and offers the earlier delivery.
  - The same bKash TrxID (10 letters and digits) is refused.
- **Still to come:**
  - staff papers (private, no text kept), statements and matching, the Loyverse import, customer and loyalty cards, shopping lists and quotations;
  - document expiry, search and email;
  - checking the reading rules against the owner's real documents.

## Milestone 7: café (assumptions to confirm)
- **Item kinds:** café **stock** is counted at every daily closing; **supplies** are checked when ordering (the on-hand box on an order).
- **The checklist of 38 common items** (19 stock, 19 supplies) was written for v2, with Bangla names, units, shelf life and usual cover. Edit or extend it freely.
- **Staff do the daily count:** count, waste with a reason, and expired. It can be saved offline. Staff see no orders or costs.
- **Use is worked out between counts:**
  - the earlier count + what came in − waste − expired − the new count;
  - correcting an earlier day recalculates the later days;
  - before an item's first count it had nothing on hand except what came in.
- **Suggested amounts:**
  - daily use over the last 4 weeks (at least 14 days of counts; a setting) × (days to buy for + days until it arrives) − what's on hand;
  - rounded up to the order multiple, and at least the smallest order;
  - "Buy for" is never longer than an item keeps.
  - "Automatic" means the item's shelf life, up to a month.
- **A changed amount needs a reason,** kept on the order.
- **A manager's order is final by default,** or a shareholder confirms it (Settings → Café). Nobody approves their own.
- **Each bill is a vendor purchase** (paid now or on credit), with the usual duplicate checks and money approvals. Its items come in as batches. Expiry is the date typed, or the received date plus the item's shelf life.
- **Expiry:** each batch is used up oldest first, and what's left in a batch expiring within 2 days (a setting) is listed on the count page.
- **Day closing** shows the café count as a step to check; it doesn't block closing.
- **Still to come:**
  - PDF and Excel copies of an order come with the downloads milestone.
  - Linking names typed on bills to items, and comparing with Loyverse café sales, come with uploads part 2.

## Milestone 8: HR, part 1 — staff records and attendance (assumptions to confirm)
- **Staff records** are separate from sign-ins. A record can be linked to one sign-in, so that person can punch from their own phone and see their own attendance. Someone without a sign-in punches on the shop's punch device.
- **Private parts** are sent and saved only with their permission:
  - NID, date of birth and address (`staff.identity`, shareholders);
  - emergency contacts (`staff.emergency`, managers and shareholders);
  - family (`staff.family`, shareholders);
  - salary (`salary.view` / `salary.edit`, shareholders).
- **Work hours** are one start and end time per person, plus their weekly days off. Roster, shift swaps, leave and holidays come in HR part 2. Until then, a leave day shows as absent.
- **Punching from a phone:**
  - The punch is checked against the shop's position (set in Settings → Attendance, 50 m by default).
  - From further away, the person gives a reason and a manager checks the punch, or it is refused. This is a setting.
  - A phone that only knows its position roughly (beyond 100 m) counts as further away.
- **The phone's clock is corrected:** each request carries the phone's time, so a wrong clock doesn't move the punch. A clock more than 5 minutes wrong is marked on the punch.
- **Punches made offline** keep the time the button was pressed. They are checked by a manager (a setting can accept them), and refused after 7 days.
- **Punch order:** in, out, in, out. The same punch twice within 2 minutes is one punch.
- **The shop's punch device:**
  - A manager makes a tablet or phone a punch device in Settings → Attendance. With nobody signed in, it shows everyone with a PIN.
  - Each punch is signed with the device's secret and a key made from the person's PIN (PBKDF2, then HMAC-SHA256). The PIN never leaves the device, and the server keeps only its hash.
  - 5 wrong PINs lock that person's PIN for 15 minutes.
  - Punches go one at a time through the usual offline queue (each with its own id), not a batch route.
  - The device needs no location.
- **Checks and corrections:**
  - Staff ask for a correction (a missing punch, or one replacing a wrong one) with a reason.
  - A manager decides staff corrections; a shareholder decides managers'. Nobody decides their own, and a shareholder's own is final.
  - A manager can add a missing punch for someone directly.
  - "Not accepted" needs a note the person sees.
- **A day's summary:**
  - Late counts after the grace minutes (0 by default), and then from the start time.
  - A missing punch-out shows as "No punch out" 2 hours after work ends.
  - Days before someone joined are not counted.
- **Not yet:** night shifts across midnight, half days, and attendance in payroll (HR part 3).

## Milestone 9: HR, part 2 — rota, leave and holidays (assumptions to confirm)
- **What a day is meant to be,** most important first:
  1. approved leave;
  2. a public holiday when the shop closes;
  3. the rota for that date;
  4. the person's usual hours and weekly days off.

  Attendance uses this, so leave and closed holidays no longer show as absent. Someone who works on a day off is never marked late.
- **Shifts** are named hours, such as "Morning 08:00–14:00". A manager puts a shift, a day off, or usual hours on any person's date. The week starts on Saturday.
- **Rota requests from staff,** each decided by a manager (or a shareholder when a manager is involved). Nobody decides their own.
  - **Choose a shift** for a day from tomorrow up to 7 days ahead, with at least 8 hours' rest between days. A shift can be marked "no manager needed". This replaces v1's next-day selection reminder and automatic confirmation, and staff can be stopped from choosing in Settings.
  - **Swap a day** with a colleague: the colleague agrees first, then a manager. Both people's days are swapped.
  - **Move the weekly day off** to a working day in the same week, asked at least 1 day ahead.
- **Public holidays** are a list per year in Settings → Leave and rota. By default the shop stays open on them and the people on the rota work. With "closed", nobody is expected and leave doesn't count those days.
- **Leave:**
  - Two kinds: paid (from the balance) and unpaid.
  - Earning starts when probation ends (3 months), at 1.5 days a month: per full month of service, or per full calendar month with the first part month prorated (settings). The month running now never counts.
  - The balance is worked out when shown (earned + adjustments − approved paid leave), so there is no monthly earning job.
  - Leave is counted in working days by default, so days off and closed holidays don't count.
  - Paid leave can't go below what is left after waiting requests (a setting can allow it).
  - Leave for the same dates as other leave is refused.
  - People can cancel their own leave until it starts. After that only someone who may decide it can cancel it.
  - A manager can record leave for someone directly.
  - Only shareholders adjust a balance, always with a reason, and never their own.
- **Not yet:** moving tasks when leave is approved (comes with tasks), cashing in unused leave when someone leaves (comes with staff leaving), reminders, and making an inactive shift active again (add it again instead).

## Milestone 10: HR, part 3 — payroll (assumptions to confirm)
- **A payslip per person and month,** worked out from:
  - the salary on the staff record;
  - the days employed (from joining to the new "Left on" date);
  - approved unpaid leave;
  - the absent days a shareholder chooses to cut when issuing it. Absences are decided case by case, never cut automatically.

  A day's pay is the salary ÷ the days in that month, or ÷ 30 (a setting).
- **Drafts and issued payslips:** until a shareholder issues it, a payslip is a draft that follows attendance and leave. Once issued its figures stay as they were. To change it, cancel it with a reason and issue it again. Nobody issues their own.
- **Each person's pay account:**
  - What the shop owes them: starting balance + issued payslips + food allowance earned − salary paid − food allowance paid − deductions.
  - Their advance: starting advance + advances − deductions.
  - Worked out when shown, like the leave balance.
- **Staff pay on the money screen:** Salary paid (for a month), Food allowance paid, Bonus paid, Advance given and Salary deduction.
  - For shareholders only by default (`acc.staffpay`), and never sent as a request.
  - A deduction recovers an advance, so it can't be more than the advance still owed.
  - Bonus is paid as it is given and isn't on the payslip.
- **Shareholders' "Advance given" and "Salary deduction"** work the same way against a shareholder's advance.
- **Food allowance:**
  - A rate a day, from each date on. A new rate never changes earlier days.
  - Earned every day employed (default), every day except unpaid leave, or only the days the person punched in.
  - v1's "week starts" setting isn't used; the allowance is shown as one running amount.
- **Payroll page** (shareholders): the month's payslips, what was paid for the month and what is left, everyone's pay account, and buttons that open the money screen with the person, kind, amount and month filled in.
- **Payslips:** staff see their own under My pay. A payslip prints (or saves as PDF) on the letterhead.
- **Not yet:** overtime pay (`payroll.overtime_paid` stays off), settling pay when someone leaves (comes with staff leaving), and payslips by email.

## Milestone 11: tasks (assumptions to confirm)
- **Tasks are given to a person,** not a role. Managers give one-off tasks (`tasks.create`) and set repeating tasks (`tasks.manage`).
- **Repeating tasks:**
  - Daily, on chosen weekdays, or on one day of the month (the last day in a shorter month).
  - The hourly job makes them for today and tomorrow (a setting), and only on days the person is meant to work by the rota. So no tasks appear on days off, on leave, or on closed holidays.
  - Pausing or ending a repeating task skips its coming tasks. Changing its person moves the open coming ones.
- **Doing a task:**
  - People do their own tasks without a permission: done, or "can't do it" with a reason, and comments.
  - All three work offline and are sent later.
- **Checks:**
  - A task can need a manager's check. The manager accepts it or sends it back with a note, and it opens again.
  - Nobody checks their own task, and a manager's is checked by a shareholder.
- **Links:** a task can open a screen, such as the money screen with "Expense" chosen, the daily shift or the café count. The button shows only to someone who may use that screen. The task is still marked done by hand.
- **Leave:** when leave is approved, repeating tasks on those days are skipped, and one-off tasks move to the person's next working day (and show where they moved from).
- **Where tasks show:**
  - Home shows the person's tasks due today or overdue, and managers see "N tasks wait for your check".
  - Day closing gains a tasks step: open tasks are a warning, not a block.
- **Not yet:** reminders by notification or email (Home shows what is due and overdue), and printed task reports.

## Milestone 12: staff leaving and letters (assumptions to confirm)
- **Who records leaving:** a staff member resigns themselves (My settings → Resigning), giving their notice date and last day. A manager accepts it (a shareholder for a manager's). A manager can also record a resignation or a termination for someone, which is accepted at once.
- **Accepting sets the last day:** their pay then counts days up to it. Withdrawing clears it.
- **Handover:** moves every open task and repeating task of the person to one colleague in one step. Tasks are never made after someone's last day.
- **Final settlement:**
  - What the shop owes them now (their pay account)
  - \+ unused leave paid at a day's pay (all, none, or the days a shareholder chooses; "ask" is the default)
  - − notice short of 30 days, for a resignation (a setting)
  - − the advance still owed.
- **Confirming the settlement:**
  - It can only be confirmed once every payslip up to the last day is issued.
  - Once confirmed, the leave pay and notice cut join the pay account.
  - It is paid with the usual staff pay kinds: a deduction for the advance, then "Salary paid". The page offers both buttons filled in.
  - A shareholder can reopen it with a reason.
- **Completing:** after the last day, the person is marked "Left", their sign-in is turned off, and anything still open of theirs is skipped or ended.
- **The four letters** (offer, appointment, experience, release) are plain-text templates in Settings → Letters:
  - The first line is the title, with a blank line between paragraphs.
  - Placeholders such as `{{name}}` are filled from the record, and a misspelt placeholder is refused when saving.
  - Letters are in English. A letter keeps its words as issued and prints on the letterhead with the shop's address.
  - Offer and appointment letters need `staff.edit`; experience and release letters need `separation.manage` and a last day.
- **Not yet:** uploading the signed resignation letter (comes with staff papers in uploads part 2), and Bangla letter templates (one template per letter for now; the owner can write it in Bangla).

## Milestone 13: announcements, procedures and reviews (assumptions to confirm)
- **Announcements** (`announcements.manage`, managers):
  - For everyone, staff only, managers and shareholders only, or chosen people.
  - They can ask people to acknowledge them, and can stay pinned on Home until a date.
  - Opening one marks it read. Managers see read or acknowledged counts, and who hasn't yet.
- **Job descriptions and procedures (SOPs)** (`responsibilities.manage`):
  - Written the same way, for everyone or chosen people.
  - Always acknowledged ("I have read and understood this").
  - Changing the title or text makes a new version, which everyone acknowledges again.
  - Each person reads theirs under Notices.
- **Performance reviews** (`performance.manage`):
  - A manager starts one for a person and a period. If set (on by default), the person first scores themselves.
  - The manager scores each point 1–5 with notes and a summary, beside facts for the period: days worked, late, absent, on leave, and tasks done, not done and missed.
  - Sharing keeps the facts as they were, and then it can't be changed. The person sees the manager's scores only once shared, and acknowledges with a comment.
  - Nobody reviews themselves, and a manager's review is a shareholder's.
  - The points (Punctuality, Task completion, Work quality, Teamwork, Customer care) were written fresh and are edited in Settings → Reviews.
- **Home** shows reviews waiting, pinned announcements, unread announcements, and anything waiting for an acknowledgement. All of these "waiting for you" counts now come from one place (`people.waiting`).
- **Not yet:** recruitment (stages and applicants) and onboarding, and email notifications.

## Milestone 14: recruitment and onboarding (assumptions to confirm)
- **Applicants** (`recruitment.manage`, managers and shareholders, since names and phones are personal):
  - Each applicant has a name, phone, the job, where they heard of it, and notes.
  - Stages: New → Interview (with a time) → Offered (salary and start date) → Hired. They can also end as "Not taken" or "Withdrew", both with a reason.
  - Every move is kept with who made it, when, and a note.
- **Hiring** (also needs `staff.edit`):
  - Makes their staff record with the job, the offered salary and the start date.
  - Hours, days off, sign-in and PIN are added afterwards in Staff.
  - An offer or appointment letter is then written from Staff → Letters.
- **Onboarding:**
  - A checklist for each new person, with steps from Settings → Onboarding (seven written fresh).
  - Ticking a step records who and when. All steps ticked closes it.
  - It shows whether their sign-in is linked and their punch PIN is set.
- **Not yet:** uploading applicants' CVs (comes with staff papers in uploads part 2).

## Uploads: reading rules checked against the owner's documents (Nov 2026)
The owner sent 20 real documents: invoices, cash memos, a publisher's invoice, bKash slips, a courier slip, a money receipt, a Loyverse shift report, a bank statement, a membership card and lists. They were used only to check the reading rules. No copy, name, number or account is kept in the repository; the tests use made-up text in the same layouts.
- **What changed in reading:**
  - Sizes ("1L", "750ml") are not figures, and counts ("20p", "2000 pcs") are quantities.
  - A row number at the start of a line is dropped.
  - Lines with "%" (terms), "Label : value" lines, dated lines and letterhead lines (including BIN) are never items.
  - "Bill To" is no longer joined to the date line.
  - A publisher's row "printed price, commission %, copies, net amount" is read as such, and the row's own commission becomes that line's cost (35% vs 40% rows on one invoice).
  - Delivery charges are charges, not a negative discount.
  - When a row has only copies and one figure, the printed total decides whether that figure is a price or the row's amount.
  - A label alone on its line (সর্বমোট, Amount) takes the figure on the next line.
  - The TrxID is found under "ট্রানজেকশন আইডি" or "Transaction ID".
  - The bill number is found from "No. :", "SL No." and "Consignment No.".
  - A receipt's "TK 2000/-" is its total, and "বিকাশ", cheque or cash says how it was paid.
- **bKash slips:** the kind of transaction decides the entry, and the check screen says which it read:
  - cash out → a transfer from bKash to the cash drawer;
  - bKash to Bank → a transfer to the bank;
  - cash in → a transfer from the drawer to bKash;
  - received → income;
  - a merchant payment or send money → paid from bKash: a vendor or publisher payment if the slip names one, otherwise an expense.
- **Courier slips** are a new upload kind: an expense, paid on arrival ("To-Pay"), in a shipping or courier category if there is one, with the sender noted.
- **Loyverse shift reports** are a new upload kind:
  - The check screen shows the figures read.
  - "Open the daily shift" fills in the form: net sales, cash, bKash, card, counted cash, and the shift number as a note.
  - Saving the shift files the report on it.
  - Money paid out of the drawer is still entered as expenses, and each due is entered per person.
- **Still to come from these documents:** matching a bank or bKash statement (the bank statement), customer and membership cards, requisition lists (title and copies), and shopping lists.

## Owner decisions after comparing with v1 (27 Nov 2026)
The v1 package (requirements audit, build notes, guides) was compared with v2; where they differed, the owner decided:
1. **Month:** the month's first day is a setting, the 11th by default (11th–10th). Month closing, payroll, payslips, profit shares and month reports all follow it.
2. **Start date:** one guided "Getting started" setup for shareholders. It covers the start date, then each kind of opening figure in order, with a checklist:
   - account balances; shareholders' cash held and amounts owed; other dues;
   - vendor and publisher balances; staff advances; leave balances;
   - opening book stock (approved by someone else, like a delivery);
   - the first café count.
3. **Shop punch device:** kept, but off by default; a shareholder turns it on in Settings → Attendance.
4. **Punching away from the shop:** allowed with a reason, then checked by a manager (as built).
5. **New punch rules:**
   - breaks ("Take break" / "Back") are recorded and shown, and paid;
   - punches outside shop hours (11:00–23:00, a setting) wait for a manager's check.
6. **Task checks:** every finished task is checked by someone more senior. A shareholder's own tasks are final. The per-task tick is removed.
7. **Task rules:**
   - tasks can be given to a role;
   - a task falling on a day off, leave or holiday moves to the nearest **earlier** working day (both dates kept, giver and doer told, flagged if there is none);
   - forms inside tasks: a task can't be done until its record exists, unless a manager overrides with a reason;
   - scheduled report printing as a repeating task.
8. **Payroll:**
   - the unpaid-leave cut is chosen on each payslip, like absent days;
   - salary in parts (basic, allowances, food rate, overtime rule), each change effective from a date;
   - advances repaid in instalments, the instalment suggested as a deduction;
   - salary overdue 7 days after the payslip;
   - food allowance grouped by week (from Saturday) for paying.
9. **Shareholders:**
   - dated share history (46/44/10 as starting shares, always 100%);
   - an owner salary per shareholder;
   - profit worked out at month closing and split by share;
   - loans with a yearly interest rate per loan;
   - amounts owed set against their balance.
10. **Shift choices:** every choice is confirmed by a manager or shareholder; the "no manager needed" option is removed.
11. **Leave and passwords:**
    - leave in the first part month counts by days (the new default);
    - passwords are set and reset by shareholders, and a person changes their own only if a shareholder allows it.
12. **Short or over:** the daily shift shows Loyverse's expected cash beside the app's drawer figure and any gap between them; the short/over booked is from the app's figure.

## Owner decisions after comparing with the v1 code (27 Nov 2026)
The v1 server and screen code was compared with v2 for what v2 has built; where they differed, the owner decided:
1. **Short rest between shifts:** a warning only, never a block (as v1).
2. **Out from a break:** someone on a break can punch out; that ends the break.
3. **Salary overdue:** 7 days after the accounting month ends (as v1; the same date will apply to profit shares). This replaces "7 days after the payslip" in decision 8 above.
4. **Leave types:** Paid and Unpaid exist from the start; shareholders can add types (for example sick or casual) and choose for each: paid or unpaid, taken from the earned balance or not, half days allowed or not. Half-day leave is the first or second half of one day, counts 0.5 and halves the hours expected.
5. **Hours short and overtime:** each day's worked time is compared with the hours expected; hours short and overtime are shown separately, never set against each other, and never cut pay. Overtime is paid only for people a shareholder switches it on for, at a rate in their salary.
6. **Who may work a shift:** places per shift (a full shift refuses more); staff mark days or weekdays they can't work (then a choice needs a manager's OK); shifts can be limited to positions; each person can have their own list of shifts (others need a manager).
7. **Task extras:** checklists inside a task (tick, number, text or photo; some required); before/after photos or a note required; priority; more repeat patterns (every N days, fortnightly, last day of the month, specific dates, custom); teams and positions, with one shared task or a copy for each person.
8. **Linked tasks:** the form is filled in from inside the task and the task is tied to that exact record; payments, deliveries and bills also need the receipt or bill attached (as v1). This replaces "a task can't be done until its record exists" in decision 7 above.
9. **Letterhead:** as v1, on letters, payslips and reports: logo, the shop's name and description, address, phone and email; signature lines on reports; every report downloadable as PDF or Excel, and can be emailed.
10. **Self-service and staff numbers:** people can change their own phone, email and address (a setting, on by default); the change waits until a manager approves it (a shareholder, for a manager's own). Each staff member gets a number such as BIB0001, given automatically (prefix and digits in Settings).

### Details of decisions 1–3 above (27 Nov 2026)
- **Short rest:** shown to the person choosing the shift and to the manager deciding (and to a manager setting the rota, before saving). Rest counts from the actual punch out, else the shift's planned end. Both sides are checked: before the chosen shift and before the next one. Nothing extra is needed; the manager decides as usual.
- **Out from a break:** the break ends at the punch out and is paid time. It is flagged for a manager only when it is before the shift's end. A break never followed by anything is "No punch out", like any missed out; the open break isn't counted. On a break, "Back from break" is the main button and "Punch out" the smaller one.
- **Salary overdue:** counted from the day after the accounting month ends (11 Nov – 10 Dec is due by 17 Dec, overdue from 18 Dec), issued or not (a draft's net pay counts). Anything left unpaid is overdue, with the amount. Shown to payroll people on Home, to the person on My pay, and in the shareholders' daily warnings email once that is built. The 7 days stay a setting.

### Month closing profit (27 Nov 2026)
Built exactly as v1: net sales + other income + interest on loans shareholders took from the business; minus expenses, vendor costs and the cost of books sold or written off; minus staff salaries, food allowance, bonuses and cuts, owner salaries, and interest owed to shareholders who lent to the business; plus the month's drawer over/short. A loss is made up from later months' profit before anything is shared. Profit is split by the dated share history (46/44/10 to start).

### Publisher payment schedule (28 Nov 2026)
- **Pay every N months:** each publisher can have a schedule (empty: none), as v1. Vendors don't have one.
- **Counted from:** the last payment (any payment, even a part payment), else the first book received or the opening stock. When nothing was owed and something becomes owed again, the count starts from that day.
- **Overdue:** when something is owed after the due date (due by = counted from + N months). With nothing owed, it isn't overdue.
- **Who is told:** the payment tracker shows the due date and status; Home tells shareholders, whoever can pay publishers, and managers.

### Notifications (28 Nov 2026)
- **Shareholders' daily warnings email:** sent only on days with something to say, one hour after the shop closes (the hour is a setting). It lists money overdue (salaries, profit shares, publisher payments), what waits for a shareholder's approval, the day's shift missing or the day not closed, and the drawer short or over. Each shareholder adds their own address in My settings and can turn the email off there. Sent through the Google account the app runs on (free).
- **Messages on Home:** a message stays on the person's Home until they dismiss it, for: a task moved to an earlier day (giver and doer); their leave or shift request decided; their money entry or task sent back; their payslip issued and salary paid; their contact-detail change decided. No email or phone notifications for these.

### Profit by area (28 Nov 2026)
- In the monthly report, after the profit: books' and café's own profit, then what is shared, then the month's profit. Shared costs are not split between the areas.
- An area's own: its sales (the shift's books sales; the rest is café), expenses in categories of that area, vendor bills from vendors marked with that area (a new setting on each vendor; unmarked is shared), and for books the cost of books sold or written off. Shared: other income and interest, the drawer's over/short, salaries, food allowance, bonuses, owner salaries and interest owed.

### Month-end report files (28 Nov 2026)
Closing a month keeps its monthly, shareholders' and salary reports as PDF and Excel files in Drive (Monthly reports, by year), listed on the month closing page, and emails them to the shareholders who set an address in My settings.

### The full specification compared with v2 (28 Nov 2026)
`BIBLION_SPECIFICATION.md` was compared with v2 item by item: 67 things done differently (D1–D67) and 131 not in v2 (M1–M131). The owner chose for every one, one by one; the list and every choice are in `docs/SPEC_COMPARISON.md`. Where a choice there differs from an earlier decision in this file, the later choice stands (for example the vendor tracker, M48, replaces "publishers only"; reading CVs, M103, is allowed with a tick on each upload; notifications, D11, replace Home-only messages).

### Improvements approved by the owner (28 Nov 2026)
Beyond the specification:
- **Ease of use and workflow:** smart defaults (forms remember each person's usual choices; "Repeat last entry"); scan ISBN barcodes with the phone camera (sales, deliveries, stock-take, customer orders); tooltips everywhere they help; the end of the day in one guided screen (daily shift, cash by notes, bKash/bank balance, day closing); quick add on Home (the entries this person makes most, learnt from use); desktop keyboard shortcuts; bulk entry of several expenses in one table, each checked as usual.
- **Accuracy:** count the drawer by notes and coins; type the bKash and bank balances at day closing, differences flagged; warn on unusual amounts (far from usual for the category or vendor) and on dates far in the past or future; blind counts (counters don't see the expected number in stock-takes and café counts); a bill photo read before typing on the money form; price memory for café buys (a rate far from its last rates is warned); a weekly owner digest on Saturday morning (email and notifications).
- **Control and security:** a list of active sign-ins, with signing out other devices (owners can sign anyone out); owners confirm a new device with a code sent by email, asked only on a new device (then remembered for the 30-day sign-in).
- **Robustness:** GitHub kept (Pages for the screens; the code's history); automatic checks (all tests and a browser walk-through) on every update, blocking publishing if anything fails; each closed year moved to archive sheets, and a year downloadable as Excel.
- Not chosen: undo for 10 seconds; per-page help guides (tooltips instead); receipt photo required above an amount; a second person for a big short/over; a separate test copy; a health page; an offline safety copy.

## Compared with the Biblion HR preview (28 Nov 2026)
The owner went through the features of the earlier Biblion HR preview that the rulebook didn't have.

Added:
- The month's payroll prepared for everyone at once and issued with one shareholder approval (one at a time stays possible).
- Staff ask for a salary advance from My pay; decided by the ladder; it can be declined with a note.
- A salary payment receipt (PDF on the letterhead) for each salary payment.
- Confirming the shop's policies as the last step of Getting started, with a reminder on Home until done.
- A new or reset password is temporary: the person chooses their own at the next sign-in (and can set the punch PIN).
- "Start" on a task (In progress).
- Whether a task needs checking is set per task; new tasks need checking to start (`tasks.check_default`).
- Filling the roster from a weekly pattern for up to 62 days.
- Probation: confirm, extend by months, or not confirmed (opens a termination).
- Leaving kinds: also end of contract, retirement and other.
- A backup of changed tables every 6 hours, kept 2 days.
- Department, designation and current/former filters on every HR report.
- Nagad as a money account kind and a staff pay method.

Not added (kept as they are):
- Signing in with the staff number: username only.
- Shift choices confirming themselves: every choice is still confirmed by a manager or shareholder.
- A manager signing in on the shop's punch device: the device only punches.

Second look (same day), also added:
- Staff registration can be a draft; activating needs the listed details, or an owner with a reason.
- A day off owed when a manager rosters someone on their weekly day off; resolved by a replacement day or a note.
- Part-day availability ("only 15:00–23:00") beside unavailable days.
- People change their own second phone, skills, languages and computer skills at once (logged).

Task photos (same day):
- The checker sees the photos, checklist answers and note before deciding.
- Up to 5 photos per photo slot (before, after, each photo checklist item).
- Up to 3 instruction photos or files on a task, shown as "How it should look".


## Owner requests, December 2026

Biblion Stars and the shop's own events (asked together):
- A monthly award for managers and staff together, named Biblion Stars; what each month's winner gets (recognition, a bonus or a gift) is decided each month by a shareholder.
- The shop's own events with a public events list customers can open; payments online are counted only after staff verify them.
- bKash through the bKash app's Payment option to the merchant number, verified by hand.
- An email is required to register online, and a short confirmation email goes out once Biblion confirms the registration.
- The public pages must be secured and leak nothing about customers, money or staff.
- Every customer has a mobile, and nobody is kept twice across members, loyalty and events; each event's own list downloads from its page.
- Things bought whole and sold in pieces (a cake cut in slices): the pieces per whole are fixed on the item.
- The forecasts are shown wherever they help: the daily count, the items list, orders and requisitions; they work for items sold one or two at a time.

Events, emails and search:
- An event's places are always set beforehand, and never oversold.
- Customers see nothing about places until only 10 are left, then "Only N places left", then "Sold out".
- Promotional emails (events, offers, announcements) to customers from any list: everyone, members, loyalty customers, an event's or a kind of event's participants, customers with special orders, or picked by hand. Everyone with an email gets them, with an unsubscribe link in each. A manager writes; a shareholder approves and may change the words.
- A search on every list ("Find on this page" where a page has no search of its own). (Removed on 8 Dec 2026: see "One look for the same thing everywhere".)

HR (December 2026):
- A photo ID card generator: each staff member's card with the photo and the blood group, print-ready for download. The blood group is entered while recruiting.

### Pre-deployment pass: the owner's choices (2 Dec 2026)
After the Phase 1 audit (`docs/AUDIT_PHASE1.md`), asked one by one. Where a choice differs from an earlier one, this one stands.
1. **Fonts:** Barlow and Squada One both stay. Square-capital titles must fit their space (page titles on phones wrap or get crushed today).
2. **Corners:** 8px on every button and field (was 12px). The space around button text is to be made even. An example screen is shown first.
3. **Filled buttons:** one per screen, the page's main action. A row's or card's main action is outlined, still first.
4. **Row actions:** a row shows its main action and the next most used; the others open from "More", with the removing one last and red. Rows with three actions or fewer stay as they are.
5. **Touch size:** compact buttons keep their 36px look with a 44px tap area; top-bar icons and the "to send" light become 44px.
6. **Keyboard shortcuts:** none. No command palette, and the shortcut list (N, /, G H, ?) leaves the spec.
7. **Computer menu:** stays as it is; only its keyboard and screen-reader gaps are fixed.
8. **Dark mode:** text and outlines use a lighter shade worked out from the accent; fills keep the true colour.
9. **Colour everywhere:** a **shop colour** owners set in Setup: the customer pages, tickets, emails, posters and letterheads use it, and it is the app's starting colour. Each person may still pick their own app colour. **An event may have its own colour** (an autumn event orange, a winter one blue) for its page, ticket, email and poster; without one it uses the shop colour.
10. **Whole Taka only:** every amount is rounded to whole Taka when entered and when worked out; a total that is split gives the remainder to the last part.
11. **Month start day:** a change takes effect from the day after the last closed month; the one in-between month is shorter or longer, and the screen says which before confirming.
12. **Speed as records grow:** running balances and reading older entries only when asked for, built and tested before going live, with a check that every figure matches the old way on the same data.

## Redesign by subject: the owner's choices (2 Dec 2026, evening)

After using the app the owner found it clumsy: a menu too long to find anything in, jumps from page to page, the same thing in several places. Five reviewers then used the app as its users and the plan was revised against what they found (`docs/AUDIT_USERS.md`, `docs/MIND_MAP.md`). The owner approved the revised plan with these eight choices, each of which replaces an earlier one where they differ.

1. **The menu** is replaced, on phones and computers, by eleven subjects with tabs inside (Home, Tasks, My work, Money, Books, Café, Customers, Events, Staff, Documents, Reports, Setup). This replaces "Computer menu: stays as it is" of the same morning and the rule that the menu is ordered by how often each entry is opened.
2. **Search:** one Search in the top bar finds pages and settings as well as records, with no keyboard shortcut. This replaces "no command palette". "Find on this page" stays for long pages and never hides the title. (Removed on 8 Dec 2026: see "One look for the same thing everywhere".)
3. **The Dashboard** leaves the menu. Its main figures open a shareholder's Home; the rest is one tap behind them as "All figures".
4. **The language switch** moves, on a phone, to the foot of the menu beside My settings and Sign out. It stays in a computer's top bar. Refresh and the connection light stay.
5. **A staff member's own things** (rota, attendance, leave, pay, reviews, expense claims, notices, resigning) are one menu entry, "My work".
6. **Uploaded papers** have their own entry, "Documents" (To check · All documents). Uploading is the + button, from any page.
7. **Names:** Staff (স্টাফ) for People; Space bookings for hiring the room and Registrations for seats at an event; To pay for what is owed to staff, vendors and publishers, and Salaries & payslips for working salaries out; Customer orders, Orders to publishers and Café supply orders for the three kinds of order; Stock count; Match a bank statement.
8. **An event's costs:** a money entry gets one optional line, "For event", so an event shows what it collected, what was spent on it and what it made or lost.
9. **To pay for a manager** (3 Dec 2026): entering expenses opens To pay too. A manager sees there only what she may pay, the approved expense claims, with a total of those alone. Her payments wait for a shareholder where they did before.
10. **Home's "What we owe"** (3 Dec 2026) is To pay's total for the same person, from the same list: vendors and publishers, salaries, food allowance, expense claims and shareholders, each its own small line that opens To pay at that kind. This replaces the smaller figure that left out food allowance and shareholders.
11. **Payslip required** (3 Dec 2026): a salary is paid only when that person's payslip for that month is issued, overdue or not; the server refuses it otherwise. This replaces "an overdue salary can be paid without a payslip". Salaries already paid stay as they are. A leaver's final pay keeps the final settlement's own rule (every payslip up to the last day issued before it is confirmed).

Also the owner's, the same day: in Bangla the shop is বিবলিওন and an event is ইভেন্ট; Bangla text has no English mixed in (names and technical words are written in Bangla script); a task done on its own screen has no Start button; the customer page keeps the square capitals, has no leaves behind it and no "Find my ticket".

## Events: gate, tickets, refunds and email (owner's choices, 3–4 Dec 2026)

After an audit of the events as a customer, a manager and gate staff would use them, the owner chose the following. Each replaces an earlier rule where they differ; the specification (13.2–13.6) marks the changed rules "(owner's choice, 4 Dec 2026)".

1. **One ticket per registration**, stating its seats, with ONE QR code and the reference code in letters.
2. **The gate:** anyone signed in may check people in. Scanning does everything by itself, with no button; under the camera a search by name, phone or code with a tick on each row. "Came" is always a tick. Gate staff see no money. This replaces "There is no ticket scanning" and "whoever runs events ticks Came".
3. **A payment not yet checked** (owner's choice, 3 Dec 2026; this replaces "refused at the gate"): the customer has a page of their own from the first minute, opened by a link in the "Registration received" email and on the screen after registering. It says "Payment being checked" and "This is not a ticket", and holds a QR code. Scanned at the gate it shows an amber panel, "Payment being checked · Send to the manager.", and marks nothing. A payment not checked in time is still refused in red.
   An open gate takes the whole screen (owner's choice, 3 Dec 2026): the app's bars and menus are put away until Close.
4. **Cancelling keeps the payment** by default. An exceptional refund: a manager asks (reason, amount in full or in part), a shareholder approves; a shareholder can do it in one step. This replaces "a manager may still pay something back when cancelling".
5. **The cancellation email** gives a reason from a pick-list (Asked by the customer / The event changed / Other); staff's free text stays internal.
6. **Event emails come before all other emails**; sign-in codes must still always go.
7. **"Within N hours" must be true** in the email that acknowledges a registration.
8. **A manager's view of an event's money is unchanged.** Only the old `totals` leave the event itself (the Money tab has them).
9. **bKash is a merchant number:** the steps say "Payment".
10. **The photo is optional**; an event may have a short line (English and Bangla) for its card.
11. **No separate "confirmation":** the customer sees only "Registration received" (not a ticket) or the ticket.

How these were built, where a choice had to be made:

- **The gate and money:** the gate's list and replies carry the name, seats, reference code, the last four digits of the mobile and the state, nothing else. The one exception is a registration to be paid at the entrance (none can be made any more; old ones may exist): the amount due is told, since the gate must send it to the manager.
- **Undoing a tick:** those who run events at any time; whoever ticked it, within five minutes. Anyone else is told only a manager can.
- **The count** "34 / 80 came" is places that came of places with a ticket (paid or free).
- **Which events:** staff may work the gate of an event happening today only; those who run events also earlier ones (30 days).
- **The mobile search** at the gate matches the last four digits, since that is all the gate is given.
- **The ticket's link** leads to the app where it is published (the build's `--pages` address; else the address the registering page was opened at).
- **Emails kept back:** promotions never use the day's last 20, operational emails and digests never the last 10.
- **Refunds in To pay** are for those who run events and may enter expenses; a manager's payment waits for a shareholder where her expenses do.
- **Biblion cancels an event:** a payment never checked becomes "payment to check (event cancelled)" on the managers' list rather than a refund to send.

## Events: the look (owner's choices, 4 Dec 2026)

The owner approved eight mock-ups (the list, an event with its form, after registering, the ticket page, the printed sheet, the emails, sharing, the gate). The specification (13.2–13.5) marks what changed "(owner's choice, 4 Dec 2026)". Where a choice had to be made in building them:

- **One set of facts:** the server writes a ticket's facts once; the screen, the email, the downloaded picture and the paper strip draw them. A ticket says how much was paid, not how.
- **The ticket page** is opened by the same code and check as the gate's link, so there is nothing new to guess; the server gives that one ticket only. A registration still being checked has no link and no page.
- **The QR code on paper** is on the tear-off stub, 28 mm wide with its white margin.
- **Drawn pieces are always light:** the downloaded ticket, the pictures for sharing, the poster and the printed sheets use the light colours whatever the phone's theme.
- **The printed sheets** are drawn at 254 dots to the inch (ten to the millimetre), so each square of a QR code is a whole number of dots, and packed in at most 256 colours; the photo is kept once in the file.
- **The public page's script is in two parts:** the list, an event and its form load first; the ticket page, sharing, the calendar file and unsubscribing load when first needed.
- **The email's "Add to calendar"** is a link to Google Calendar (an email can't carry a button that makes a file); the pages give a calendar file.
- **Share:** the "event picture" is inside Share (square or tall) rather than a chip of its own.
- **Staff:** the QR dialog became the page Print and share (poster, pictures, tickets), so the pieces are drawn in one place.

## The logo's lettering for titles (owner's choice, 7 Dec 2026)

The owner asked for the font of the word in the logo instead of Squada One, and a like face in Bangla. The logo's own font could not be told from the picture, so free fonts were shown beside it and the owner chose:

- **English:** Roboto Mono (semibold), the nearest to the logo's "i" and "l", **in normal letters** like the logo, not capitals.
- **Bangla:** Anek Bangla semibold at normal width (the condensed face is gone; bold Bangla text uses the same file).
- **Everywhere, one look:** screens, the customers' pages, tickets, posters, share pictures, staff ID cards, the letterhead and report files, and the emails' small headings. Squada One is no longer in the app. This replaces "Barlow and Squada One both stay" below.
- **Sizes:** both title faces are drawn at 80% of the size asked for (`size-adjust` in fonts.css), because they run wider than the faces they replace; so the layouts made for the old faces still fit. On a 360 px phone four long page titles end in "…", as long titles already could.
- **Wording:** the ID card's labels and the poster's "Scan to see our events and register" were stored in capitals and are now in normal letters.

## Tidy screens (owner's request, 7 Dec 2026)

The owner marked two screens (a box with some parts centred and some left; one grey line that listed two shifts and broke inside a time) and asked for the whole app to be checked and organised. Every page was pictured on a phone and a computer and read for the same kinds of mess. What was changed, as rules for new screens too:

- **A time, a date or an amount never breaks across two lines** (their spaces do not break; `client/src/core/format.js`).
- **A line that lists several facts keeps each fact whole** and breaks between facts (`facts()` in `client/src/ui/feedback.js`, `.pairs`): attendance totals, the pay account, leave balances, review figures, a task's payment details, the gate's guest rows, an event's header line.
- **A box's own controls sit in its head**: its date picker, its "add" or "record" button and its "see all" link are beside the heading, not floating above or below the box.
- **One shape for siblings**: small buttons all have an outline; the links under a heading are small chips; read and unread notifications have the same shape; rows of a list are title first, then one line of date and state.
- **No box inside a box**: a list inside a box is rows with a rule between them (tasks, Home).
- **What a box says when empty sits left**, with the rest of the box.
- **On a computer** a form stops at a readable width, amounts are half-width pairs, a row's button sits near what it acts on, search boxes stop at about 480px, and the tabs stay on one line.
- **Moved, to know where to look:** on Customers, "Print as PDF" and "Download Excel" are under the list; on an event's Registrations, "Register someone" is the main button and the prints are small buttons under the count; "Change my punch PIN" is on the punch card; on the customers' list of events the tagline sits under the heading on a computer; `/staff/letters` opened without a person goes to Staff.

Left as they are (each would need new wording, a shared part redrawn, or more stylesheet than its limit allows): the link the menu draws under the tab bar on a few pages ("Daily shift", "Today's team", "Assets"); number columns are not right-aligned; on a phone the Tasks page is a little longer because each date has its own line; payslip and payroll lines still use "·".

- Task lists keep their look: one row per task with the name, the date and state under it, and the buttons beside or below. They are not turned into a table (owner's choice, 7 Dec 2026).

## The same lettering on the files Google makes (owner's choice, 7 Dec 2026)

The owner asked for the same look on everything. What a browser draws already has it (screens, tickets, posters, share pictures, ID cards, payslips, letters, and reports printed from the Reports page); this was checked in the preview on the tickets' PDF, the poster's PDF and a report printed in English and in Bangla. Two things are not drawn by a browser, and the owner chose:

- **Report PDFs made by Google** (month-end files, the customer and booking lists, requisitions): the page handed to Google carries the app's fonts inside it (`server/fonts`, the same fonts as WOFF, the format an older PDF maker is likeliest to read); the Bangla pair only where Bangla is written. In a browser the page shows the right lettering. Whether Google's PDF maker honours fonts sent this way **cannot be tried off Google**: one month-end PDF is to be looked at on the real installation (docs/TRY_ON_GOOGLE.md). If Google ignores them, headings fall back to Courier New and nothing else changes.
- **Emails:** Gmail and Outlook refuse fonts sent with an email, so the ticket email's title band is to be a picture drawn by the app in the logo's lettering when an event is saved; the small text stays in the reader's own font.

## Design review with the ui-ux-pro-max checklist (owner's request, 7 Dec 2026)

The owner asked for the whole app to be reviewed and improved with the ui-ux-pro-max plugin. Its checklist was used as the yardstick (readable contrast, finger-sized targets, names and labels, heading order, small text, keyboard, pressed feedback); its fonts, palettes and design systems were not taken, so the look the owner chose stays. About 79 pages and the customers' pages were measured on a phone (light, dark, Bangla) and on a computer, before and after.

- **Readable colours:** a picked colour (a person's accent, the shop's, an event's) is now made readable against the shaded surfaces too, not only plain white or the darkest dark (`shared/lib/colour.js`). The green of the customers' buttons is a little deeper (`--brand-sage-fill` #4f7a68, 4.9 to 1 under white; it was 3.9). Kinds of unreadable text: 8 to 1 in light, 12 to 1 in dark.
- **Left as it is:** the line under the shop's name on the letterhead (3.9 to 1), which is the owner's printed look.
- **Finger-sized on touch screens:** small buttons, links that stand on their own line, tick boxes and the page search are 44 px high on a phone or tablet (`@media (pointer: coarse)`); with a mouse nothing changes. Kinds of control under 44 px on a phone: 115 to 0.
- **Keyboard:** "Skip to the page" is the first stop of the Tab key and goes past the menu. **Pressed:** a button or menu link dims the moment it is pressed.
- **Small things:** headings no longer jump a level (Daily shift, Notifications); the code under a name at the gate is no longer under 12 px; full-height screens use the height that is really visible on a phone (`dvh`).

## No public website in this version (owner's choice, 7 Dec 2026)

The owner decided there is no public website in this version; it is for the next one. Events stay in the management app, with the customers' event pages as they are.

## Events: payment details per event (owner's choice, 7 Dec 2026)

The owner asked that every way of paying be chosen when an event is made: its own bKash number, its own bank account, its own payment note, and cash at the entrance. The specification (13) marks what changed. Where a choice had to be made in building it:

- **What an event keeps:** the ways ticked (`pay_methods`: bkash, bank, shop for cash at the entrance), its bKash number, its bank account (the same eight fields as Setup, by the same names), and the note in English and Bangla. Only the details of a ticked way are kept.
- **One function** gives an event's payment details, `paymentOf` (server/modules/event-rules.js): the event's own number and account, Setup's where it has none of its own, and the ways customers can pay now. The event's page, the public page, the registration, the poster and publishing all go by it.
- **Events from before** have nothing of their own, so they keep going by Setup (every online way set up, or those ticked). Saving one in the form gives it its own copy of what the form showed.
- **A way from the start:** an event with a price can't be saved with no way ticked, as a draft either, so nothing ticked always means an event from before.
- **The public page is told only what it offers:** the number or the account of a way the event doesn't take is not sent.
- **Paying at the entrance is a ticket at once.** Until now "Pay Tk N at the entrance" was only a moment at the counter (the cash was taken in the same step), so nothing was sent for it. A customer who chooses it online now gets the ticket on the screen and by email with that status line, and its QR code; the gate answers "not paid yet" with the amount, and the paid ticket follows when a manager takes the money.
- **Its places are held without money** until a manager cancels the registration: there is no hold to run out, since there is no payment to look for. This is the one exception to "a registration counts only with its money", and only for events that tick it.
- **The poster's line** names the ways the event takes: bKash, bank transfer or both "on your own phone", then "Or pay at the entrance." (alone: "Pay at the entrance.").

## Events: co-hosts, and the email's title band as a picture (owner's choice, 7 Dec 2026)

The owner chose: a saved list of partners under Setup and adding one from the event form; the introduction chosen per event ("With", "In association with", "Hosted by Biblion and", or own words); no limit; where they show; one line of words under the title and the logos in a row beside the shop's logo; and the email's title band drawn as a picture in the title lettering. The specification (13.2, 13.3) marks what changed. Where a choice had to be made in building it:

- **The partners list** is one more list of the list engine (`event_partners`, table `Event_Partners`, Setup → Event partners), asked for with the events permission. Setup's page now lists it for those who run events. The engine gained one field kind, `picture`.
- **A logo** is kept on Drive like an event's photo (folder `partners`) and its bytes are checked to be PNG, JPEG or WebP. The browser makes it small first (fitted in 320 × 200, PNG, or JPEG on the paper colour when the PNG would be over the limit); the server takes at most 60 KB. Small logos are also kept in the script cache for six hours, so emails and pages don't ask Drive each time.
- **Order:** co-hosts are named in the order they were picked on the form.
- **"Hosted by Biblion and"** joins the shop into the list: "Hosted by Biblion, A and B".
- **Own words** must be written in both languages, since the line shows on both pages.
- **The short line** (ticket strip, downloaded ticket, poster, share pictures): with more than three co-hosts the first two are named, "and N more". Every logo is drawn on them, the row made smaller together where it would not fit (owner's choice, 8 Dec 2026).
- **A technical ceiling of 100 co-hosts** an event, only so that a request can't be endless.
- **An inactive partner** stays on the events that have it; it can't be picked for another.
- **The public pages** get the logos of an event in one request (`public.logos`), separate from the page's words, so the page shows at once.
- **The band** is the designed cover, 1120 × 600, as a JPEG; one for English, one for Bangla. It is drawn by the page that draws the tickets and posters (`client/src/ui/event-art.js`), so there is one drawing of a cover.
- **When it is drawn:** the server keeps, with the pictures, a fingerprint of the words they were drawn from (colour, type, title, co-hosts' line, both languages). The event's page is told when the fingerprint no longer matches, draws the two pictures and sends them. So a renamed type or partner makes the band old by itself, and an old band is never sent: the email falls back to the text band. A photo isn't part of the band, so changing the photo doesn't redraw it.
- **Repeating events:** each occasion gets its band when its own page is first opened; until then its emails show the text band.
- **Saving the band** answers with the event's new version, so a form already open on the page still saves.
- **A band that is replaced** goes to Drive's bin, and its row is marked removed.
- **Every event email** uses the band, the promotion for an event included.
- **Search, backup, reset:** partners are not searched. The table is backed up like every table and is cleared with "customers" by the reset, beside the event types. It holds no personal data, so `DATA_TO_CLEAR.md` has no rule for it.
- **Bangla wording:** "সঙ্গে …", "সহযোগিতায় …", "আয়োজনে …", "… ও আরও Nটি"; the row on the page is headed "আয়োজনে".

## Times on a 12-hour clock (owner's choice, 3 Dec 2026)

The owner asked for 12-hour times across the app. Where a choice had to be made in building it:

- **One rule, one place:** `shared/lib/clock.js` writes a time ("6:30 pm", "সন্ধ্যা ৬:৩০") and hours ("9:00 am – 5:00 pm", "6:30 – 9:00 pm"); the pages, emails, reports, letters and tickets all use it. The Bangla words for the part of the day are the ones the customers' pages already had.
- **Noon is "12:00 pm"**, on tickets and the customers' pages too (they said "12:00 noon"); midnight is "12:00 am".
- **Nothing stored changes:** times stay "HH:MM" (24 hours) in the tables, in backups and exports, in the calendar file and in what a form sends; lists are still sorted by the stored value. A time is typed in the browser's own time box.
- **Notifications** keep the stored time in their text and it is written out when shown, so reminders made earlier read the new way too.
- **The punch that is refused** ("already punched in since 9:02 am") says the time in the language of the person punching, also at the shop's device.


## Co-hosts: the owner's answers (8 Dec 2026)

- **A logo stands alone** (owner's choice, 8 Dec 2026): where a partner has a logo, no name is written under it; the name shows only where there is no logo. An uploaded picture is shown bare, like the shop's own logo, so a PNG with a see-through background sits straight on the page.
- **On dark customer pages** (owner's choice, 8 Dec 2026): a partner can keep a second "logo for dark pages". Without one, the partner's own choice applies: the logo on a light plate (the start), or turned white. Emails and printed papers are always light and use the first logo.
- **Every logo is drawn** on tickets, posters and share pictures; the row is made smaller where it would not fit (owner's choice, 8 Dec 2026). The short line of names still says "and N more". On the printed ticket more than three logos go on two rows, so they stay readable (owner's choice, 8 Dec 2026).
- **Setup → Event partners** is for those who manage events; an event's own words for its co-hosts are asked in English and Bangla; every event email carries its title as a picture (all confirmed by the owner, 8 Dec 2026).
- **Search looks in the Setup lists too** (owner's choice, 8 Dec 2026): departments, designations, event partners, task categories and the rest, each only for those who may open that list.
- **Smaller titles for customers** (owner's choice, 8 Dec 2026): headings on the customer pages and the titles drawn on covers, tickets, posters and share pictures are about a fifth smaller. The Biblion Mx app's titles were already small and stay.
- **The event page's three buttons** (Share, Add to calendar, Open in Maps) are three equal buttons on a phone, icon above the words.

## Search looks everywhere (owner's choice, 8 Dec 2026)

The owner said: "search should include all and everything". Search everything now finds every kind of record a page lists. The rules stay as they were: a kind is offered only to someone who may open its list today, found by the words that list's own search uses (or, where the list has no search, by what its rows show), and shown by that list's own rule of who sees which rows. Each rule is the list's own code, used by both.

| Kind | Who finds it | A result opens |
|---|---|---|
| Repeating tasks | those who keep them (`tasks.manage`) | Repeating tasks |
| Emails to customers | `customers.view` | the email |
| Deliveries | `books.view` (open years) | the delivery, on Deliveries |
| Orders to publishers | `books.view` | the order |
| Stock count (the one under way, the last five applied) | `books.adjust` | Stock count |
| Café items | `cafe.view` | Café items |
| Café supply orders | `cafe.view` | the order |
| Loans | `acc.shareholders` | Shareholders |
| Expense claims | one's own; those one is to decide or pay (`acc.expense`) | Expense claims |
| Leave | one's own; everyone's with `leave.approve` (open years) | the application on Leave; one's own Leave page |
| Payslips (issued) | one's own; anyone's with `payroll.view` | the payslip |
| Reviews | one's own once past the draft; those of the people one reviews (`performance.manage`) | Reviews |
| Records (plans, recognitions, disciplinary records, notes) | each by its own rule: the person sees their plans and recognitions; a disciplinary record needs `performance.sensitive`, a note a shareholder; another person's also needs `staff.view` | the person's page at Records; one's own Reviews page |
| Letters | `staff.view` | the letter |
| Hiring (applicants) | `recruitment.manage` | the applicant, on Hiring |
| Incidents and training | `staff.edit` | the incident; the page for a training |
| Leaving | `separation.manage`, while the person is on the Leaving page | that person's leaving |
| Users | `users.manage` | the user, on Users |
| With the Setup lists: money accounts, expense categories, people who take on due, shareholders (`acc.setup`); leave types, holidays (`setup.hr`); shifts in use (`schedule.manage`); teams (`tasks.manage`); kinds of event (`events.manage`); the shop's own roles (`users.manage`) | as marked | the page the list is on |

- **Never an amount of pay.** A payslip, a review, a loan and a letter are found by whose they are and when: no salary, net pay, score, comment, balance owed or word of a letter is searched or shown. An applicant's expected and offered salary, and why someone is leaving, are not searched either. The Setup money lists are found by name only (no opening figure, no phone).
- **Never looked in, for anyone:** passwords and PINs, sessions, device codes and trusted or punch devices, the activity log and its archives, settings' values, emails waiting to go, notifications, backup runs.
- **Opening is still the page's business:** finding a payslip logs nothing; opening someone else's is logged as before.
- **Left out, with the reason:**
  - *Member cards*: already found with their customer (by the card's number).
  - *One's own leaving* and *one's own letters*: no list of them; My leaving is one page, found by its name, and a letter opens from where it was issued.
  - *Stock counts older than the last five*: on no page.
  - *A shift no longer used*: the rota lists only shifts in use.
  - *Rows of a ledger or a day's figures* (stock movements, punches and corrections, rota days and swaps, café counts and batches, free drinks, day and month closings, salary changes, changes of shares, changes of details, leave adjustments, onboarding steps): these are lines of a page reached through its person, book, item or day, not records with a name; their pages are found by name.
- **A training** opens the page as it is: the page's second list can't be handed a search by a link (only the first can). Café items, repeating tasks, loans, claims, reviews, the stock count and the Setup pages have no search of their own, so their results open the page, without "See all".
- **Headings** reuse the pages' own names; no new wording was needed.
- **Cost:** a search still reads each table once at most, from the cache; a cold search reads about twenty more small tables than before (the test's ceiling went from 35 to 60 reads).

- **Confirmed by the owner (8 Dec 2026):** staff find deliveries and orders to publishers; approvers see the leave reason; claim amounts show to the claimant and to those who decide or pay; a user result shows a custom role's name only; a training result opens the HR records page; the first search after a quiet spell may read every table once.

## Settled by the owner (8 Dec 2026)

- **Pay at the entrance:** unpaid seats are not limited and not released after a time.
- **Letterhead tagline:** stays as light as it is.
- **Storage estimate:** the specification now says about 6 to 10 years on 15 GB, not 20.
- **Customers' list:** the tagline stays under the heading.
- **A staff member's tabs** stay on one line and scroll sideways on a narrow screen.

## Tabs (owner's choice, 8 Dec 2026)

- Tabs across the app use the normal lettering, not the typewriter one; the open tab is bold, in the shop's colour, with a thicker line under it. Chosen from four examples (today's, pills, boxed track, clearer underline).

## Say what each line is (owner's choice, 8 Dec 2026)

- No bare value on a page: every date, name, number and code says what it is, either with a label in front ("Ticket code", "Net pay", "Winner:") or as a short sentence ("Marked done by …", "Spent by … on …"). Boxes of facts are labelled lists; history lines are sentences. This holds across the staff pages and the shop pages, in English and Bangla.
- **Tasks are left out** (owner's choice, 8 Dec 2026): task lines on the Tasks page and the Repeating list keep their earlier wording ("name · title", then the date) with no "For" or "Due" labels.

## Box headings (owner's choice, 8 Dec 2026)

- A box's heading sits on a lightly tinted band across the top of the box, bold and in the shop's colour, so it is not taken for an item. Chosen from four examples (today's, a line under, a band, a bar on the left).
- The band applies to every heading of a box: the first heading, a heading further down the same box, the name of a fold-open box (open or shut) and the name of a group of fields in a form. A smaller part inside a box (for example "Not in yet (2)" or "Probation") is named in small bold label lettering in the shop's colour with a line under it. Printed documents and reports keep their own plain headings.
- Item names on the café count ("Bread", "Eggs") are sub-headings too. Heading colour is the shop's colour pulled toward the text colour, so headings stay strong in dark mode (owner's choice, 8 Dec 2026).

## Lists of links (owner's choice, 8 Dec 2026)

- A list of links is shown as plain rows with a thin line between them, no underlines, and a small arrow on the right; a row that opens one thing opens it wherever it is tapped. Warnings keep their amber lettering. This replaces both the underlined links on Home and the outlined cards on the Dashboard. Chosen from twelve examples. Rows that carry buttons, or more than one link, have no arrow.
- The same holds wherever a link appears in the app: the steps of day closing, month closing and Getting started are rows too; a name in a table and a link beside a box's heading ("See all", "All figures") are bold in the shop's colour with no underline, the heading link ending in an arrow; notifications keep their boxes but lose the underline. Only "Read more" under an announcement stays underlined.

## Types and sorting in lists (owner's choice, 8 Dec 2026)

- A list that mixes different types of things gets three things: type buttons, a coloured edge on each row, and a "Sort by" choice. Chosen from examples (cards or rows with a coloured edge; rows were chosen).
- **Type buttons** sit above the list: "All N" and one button for each type present, each with its count ("Money 14"). Tapping a type shows only that type; "All" shows everything. They are pill-shaped outlined buttons; a type's border and lettering are in its colour; the chosen one is filled in the shop's colour with white lettering. There is no separate colour key. *(replaced, owner's choice, 8 Dec 2026: the pills became a row of icon tabs; see "Icons and colours across the app")*
- **Rows** keep the plain link-row look (a line between, an arrow, the whole row tappable) with normal lettering, and get a thin strip of the type's colour on the left edge with a little room beside it. No coloured lettering, no cards. *(replaced, owner's choice, 8 Dec 2026: the strip became the type's icon at the start of the row; see "Icons and colours across the app")*
- **"Sort by"** has, in all: Most urgent first (overdue and high priority on top), Newest first, Waiting longest first, By type, Largest amount first, Smallest amount first, By person A–Z, Due soonest (Tasks), Unread first (Notifications), Name or title A–Z (Customers, Documents). Each list offers only those its data can order.
- **Remembered:** the type and the order last chosen, for each list, for that person on that device.
- **Colours** are few and the same across the app, readable in light and dark: Money green; Buying (vendors, publishers, deliveries, orders) blue; Staff (attendance, leave, rota, details, salaries, hiring, reviews) purple; Events and customers pink; Tasks brown; Books and café stock teal. Amber stays for warnings and red for danger, so neither is a type's colour.
- **Where:** the Dashboard ("Waiting for you", "Checks"), Home ("Waiting for you", "New for you", "How today is running"), Notifications, Search results, Money in & out (by the money screen's groups, not single kinds), Tasks (the task lines' wording and look unchanged), Documents, Customers & cards (members, loyalty, others).
- **Who sorts:** where the server sends a list a page at a time, the server filters by type and sorts, checking both against the list's own choices and showing a person nothing more than before; where the whole list is already on the phone, the phone does it by the same rules.
- **Built that way, to be confirmed:** the big lists keep their usual order to start with (Money, Documents and Notifications newest first, Customers A–Z); "Most urgent first" starts the Dashboard's waiting list and Tasks. On Money in & out and Documents the type buttons took the place of the "All kinds" choice; on Customers & cards they took the place of the three tabs; on Notifications of "Every part". Search does not remember the kind chosen from one search to the next.
- **More colours where needed (owner's choice, 8 Dec 2026: "Use as many colors as needed").** Four more join the six: indigo (publishers on Money in & out; business papers and documents), olive (shareholders), sky (the daily shift) and slate (whatever belongs to no other type: System notifications, other documents, other customers, pages and settings in Search). On Money in & out, Documents, Notifications and Customers every type button now has a colour of its own. Search keeps one colour per family, since it can show a dozen kinds at once.
- **Events have their own part in Notifications** (a payment to check, a refund decided), in the Events colour; they were under System. The weekly digest is under Accounts.
- **Home counts as the Dashboard does (owner's choice, 8 Dec 2026).** A waiting purchase or payment to a vendor or publisher counts under Buying on both, and a salary payment under Staff; the money entries on Home carry their own type's colour and are filtered by the type button.

## Icons and colours across the app (owner's choice, 8 Dec 2026)

Chosen from examples drawn on the real Dashboard: the menu as example 1A, everything else as example 1D, with the icons redrawn so that they all look the same size.

- **One colour and one icon for each part of the app**, the same in the menu, the page title, a list's tabs and its rows: Money green (wallet); Buying blue (bag); Books and café stock teal (book; café things a cup); Customers and events pink (customers two people; events a star); Staff purple (staff card); Tasks orange-red (tick in a circle; brown at first, changed in the second pass below); Documents indigo (page); Reports and Setup slate (bars; sliders). The further colours stay: olive (shareholders, two people), sky (the daily shift, a calendar), slate for whatever belongs to no part. Amber and red stay for warnings and danger. The list is kept in one place (`shared/lists/order.js`); the shades are in the design tokens.
- **Icons redrawn** (owner: "the icons are different sizes. Why? Use modern simple icons"): every icon is drawn on the same 24 by 24 grid, fills the same box, has one line weight (1.75) with round ends and no fills, and is shown at one size (22px) everywhere: menu, bottom bar, top bar, tabs, rows. A bag was added for buying.
- **Menu (1A):** each subject's icon is in its part's colour, in the side menu and on the phone's bottom bar. Home, My work, My settings, Add and Menu stay in the colour of the writing. The open subject stands in bold on a pale tint of its own colour; this replaces the grey background with accent lettering (side menu) and the accent lettering (bottom bar).
- **Page title:** the title in the top bar starts with its subject's icon in the part's colour. A page under no subject has no icon, except the three that stand alone with an icon of their own (Dashboard, New book order, My settings). *Built that way, to be confirmed:* Home and My work show their icon in the colour of the writing.
- **Type tabs (1D)** take the place of the pill buttons above a mixed list: one row of tabs, "All" first (the three-lines icon, in the colour of the writing), then one for each type present: its icon in its colour, its name, its count beneath in muted lettering. The chosen tab is bold with a 3px underline in its colour; a thin line runs under the whole row. The tabs share the width equally and are always on one line; when there are more than fit (Search, Money in & out or Documents on a phone) the row is moved sideways and the chosen tab is brought into view. They are still buttons that say whether they are pressed, at least 44px high, with the keyboard's focus ring drawn inside. "Sort by" stays beneath.
- **Rows:** the coloured strip on the left edge is gone everywhere; each row starts with its type's icon in the type's colour, level with its first line. In the paged tables (Money in & out, Documents, Customers & cards, earlier tasks) the icon is at the start of the first cell; where such a table becomes one box per row on a phone it stands at the box's top left, before the first heading. Task lines keep their wording and layout and gain only the icon. Notifications keep their boxes; Home's waiting money entries keep theirs, with the icon inside.
- **Each list's icons.** Money in & out: money wallet, vendors bag, publishers book, staff pay staff card, shareholders two people, daily shift calendar. Documents: money wallet; books, café and shift book; customers two people; staff staff card; business papers padlock; other page. Notifications: accounts wallet, books book, café cup, staff staff card, tasks tick, events star, system sliders. Customers & cards: members staff card (they hold a card), loyalty cup, others two people. Search: each kind its family's icon; customers two people, café items and café orders a cup.
- **Built that way, to be confirmed:** three icons nothing showed were dropped rather than redrawn (envelope, a second wallet, lorry). In Search on a touch phone a result's name now has a line to itself with its facts beneath (they were squeezed side by side).

### Second pass (owner's choice, 8 Dec 2026)

The owner said "Do all" to this plan. The one rule behind it: a part's colour shows only on line icons (and the underline of a type tab); a status colour only on filled chips; the shop's green only on actions (buttons, links). Public pages and printed papers are not touched.

- **Page tabs** (the words at the top of a page) stay words only, with the shop-green underline. **Section bands** stay neutral.
- **Type tabs that do not fit** (Money in & out and Search on a phone): the edge where more tabs lie fades out, only on the side that has more, and follows as the row is moved or the window changes size. A long name goes onto two lines and is never cut; Documents' "Business papers (shareholders only)" tab reads "Business papers" beside its padlock, with the whole wording as the button's title and spoken name.
- **Figure and account boxes** start with a small icon of their kind in their part's colour. Money's accounts: cash drawer a banknote, mobile money a handset, bank a bank, held by a shareholder two people. Home and Dashboard: sales a banknote, cash on hand the wallet, the month a calendar, profit or loss bars, what is owed a clock, books a book, café a cup, staff the staff card, tasks the tick, last night's closing a padlock. Three icons were added in the same manner: bank, banknote, handset.
- **Buttons that open a new entry's form** ("New entry", "Add a book", "Give a task" …) start with the plus. (They were in the shop's green; now white, see "Simple white buttons" below.)
- **Chips** are unchanged, but "Shareholders only" starts with a small padlock.
- **Documents:** a file with no picture shows a page icon in the colour of its type of document with PDF, IMG or TXT beneath, in place of the grey square. A real picture stays.
- **Setup:** each section's heading and each row of "More settings" starts with the icon of the part it sets up (the app's own: sliders; security a padlock). **Reports:** the reports are chosen from a drop-down, which cannot hold icons, so the icon of the chosen report's part stands before it.
- **Notifications** already started with their part's icon; nothing changed.
- **Leftover character icons:** every "×" button (remove a line, close a message or a box) is now the set's cross. Chevrons stay characters. The language button stays the other language's name, not an icon.
- **Tasks** are orange-red (light #b3401a, dark #ffab8a) in place of brown, which was too close to the amber of a warning chip. Contrast: 5.7 to 1 on white and 5.0 on the grey surface; 7.3 and 6.0 on the two dark surfaces.
- **On Documents a row with no picture shows one icon,** its type's, with the file's kind (PDF, IMG, TXT) in small letters beneath; where a paper is shown without a type's icon (Save a paper), the page icon stands in. The ticks of the gate and of "came" on an event's list stay characters, as they are marks a person sets, not icons.
- **Every tab is the same size on every list** (owner: "Why the tabs are different sizes? Harmonize everything everywhere"): one width on a phone and a wider one on a computer, room for a two-line name on all of them so the counts line up, from the left. When a list has more tabs than fit, the row moves sideways and its edge fades.

### Dark mode is lighter (owner's choice, 8 Dec 2026)

- Owner: "Dark mode should have lighter color" and "I want the colors to be visible in the dark mode. Choose the best option".
- The dark page, boxes and lines are a softer charcoal; words, grey helper words and the type colours are brighter.
- The shop's colour on dark first grows brighter in its own hue and only then paler, so links and the filled button stay a colour (the dark green shop colour shows as a clear green, not grey).

## Save a paper (owner's choice, 8 Dec 2026)

The upload page is one step, named "Save a paper" in the menu and on the plus button. The owner's choices, and what was decided while building them:

- **One step.** Take a photo or choose files; the app decides. An entry (a bill, a receipt, a slip) is prepared and waits for Confirm: money is never recorded without it. A paper to keep is filed at once. What the rules cannot tell is kept as "To sort", with their best guess and the buttons "Choose kind" and "Read with Gemini". The 30-day job that sets old uploads aside leaves "To sort" papers alone.
- **"Choose kind" stays** on every paper, filed or not. An entry's kind chosen for a filed paper turns it into a prepared entry to check.
- **New private kinds, for shareholders only:** licence or registration (LEGAL_LICENCE), tax or VAT paper (LEGAL_TAX), deed or agreement (LEGAL_DEED), bank or loan paper (LEGAL_BANK), insurance (LEGAL_INSURE), notice or government letter (LEGAL_LETTER), warranty (LEGAL_WARRANTY), certificate (LEGAL_CERT). The existing kind "agreement" is the supplier's terms, and is now named so.
- **Signing out with papers waiting gives a warning (owner's choice, 8 Dec 2026)**, like the one for entries: how many are waiting, and that they stay on the phone and are sent at the next sign-in there.
- **Rules first.** A keyword reader (English and Bangla) names the kind and says whether it is sure, and reads the title, date, number, the other party, the expiry day, the period and the day an answer is due. No paper is sent anywhere by the upload.
- **Gemini only when asked (this changes the rule for staff papers and private papers).** Before, a staff paper was never sent to Gemini. Now a person may press "Read with Gemini" on one paper the rules could not tell, whatever it turns out to be. The app asks first, every time, saying the picture goes to Google; the server refuses a call without that yes; the use is written in the activity log; the button is not offered when no key is saved. Receipts and bills keep their own setting (`intake.ai`). The key stays in the script's properties, never in a reply or the log.
- **Renewal reminders are tasks for the shareholders**, made 30 days and 7 days before a paper's expiry, once each. They are due the day they are made (a task shows on the list only near its day) and stay until done. None for a paper replaced by a newer copy or removed. Staff papers keep their bell notification and get no task, so nobody is told twice.
- **A letter with a day to answer by** makes a task for the shareholders due that day, with the paper on it; the upload's result names the task, and the shareholders are told at once by a notification. Only notices, tax papers and bank papers are read for such a day.
- **A renewed paper takes the earlier one's place.** Same kind and same number; or, for a licence, a deed or an insurance paper, the same title when the paper has a name of its own (a "Trade licence", not just "Licence or registration"). The earlier one is kept under "Earlier copies" and can still be opened; "Not the same paper" makes it its own paper again. Removing the newer paper brings the earlier one back. The same file cannot be saved twice, earlier copies included.
- **Shareholders only, on the server:** the list, search, opening, downloading, emailing, changing, removing, the upload's own page and the tasks made for the paper. Each opening is logged. A person who is not a shareholder may upload such a paper: they are told "Saved" and its kind, and cannot open it again. A paper "to sort" is open to its uploader and to those who handle uploads until its kind is known.
- **Where the original is kept, and a pin.** Free words ("blue file, shelf 2"), found by search; pinned papers come first in Documents (ordered on the server).
- **Papers forwarded by email** (Setup → Reading documents, off to start): attachments of mail under a Gmail label (to start "Biblion papers") go the same way as an upload, each hour: at most 5 threads and 10 attachments a run, only the file types and sizes an upload allows, nothing twice. Read threads move to the label "<label> filed", at the start of the next run, once their papers are known saved. Such a paper shows "By email"; who sent it is shown to shareholders only. The script needs Gmail's permission for this (a new line in the manifest): the owner is asked to allow it at the next deploy.
- **Titles in the shop's language.** A paper's title and its tasks are written once, in the shop's language, like other things the app writes by itself.
- **Uploads wait for a signal.** With no internet, or when the server cannot answer just now, a chosen paper is kept on the phone and sends itself: when the connection is back, when the app starts, when it comes back into view, every minute while online, and when "Save a paper" opens. The page says "No internet. 1 paper is waiting on this phone and will send itself." and lists each waiting paper with "Remove", which deletes it from the phone. Once sent it is an ordinary "Just uploaded" result; sent while another page is open, a message says so. The rules chosen while building:
  - **Where they are kept:** in the phone's own database (IndexedDB, a store of its own named `papers`), as the file itself with its name, type, size and time. Never in the browser's page cache, never in the small settings storage. A photo is made smaller, and photos joined into one PDF, before it is kept, so what waits is exactly what will be sent.
  - **How many:** one person can have 20 papers or 50 MB waiting on a phone, and no paper over 10 MB. When it is full the page says so and asks the person to connect first.
  - **Order and no doubles:** oldest first, one at a time, by one tab only. Each paper carries its own id to the server, and the server refuses the very same file twice; "This file was uploaded before" counts as sent: the paper comes off the list and the page offers the earlier upload.
  - **Refused papers:** a paper the server refuses (too big, wrong type, no permission) comes off the list and is shown with the reason. A lost connection keeps everything; the server's own trouble (busy, an error) keeps the paper and tries a little later each time (5 seconds, doubling, at most 30 minutes), and later papers wait behind it so the order holds.
  - **Whose they are:** a waiting paper belongs to the person who chose it. Someone else signing in on the phone neither sees nor sends it; it goes when its own person signs in there again, and is deleted unsent after 30 days otherwise. Signing out sends nothing and removes nothing waiting. One's own waiting papers are never deleted by time. (The sign-out question and the connection light's count still speak of entries only: waiting papers are shown on "Save a paper".)
- **Share from the phone (Android).** With the app installed, "Share" in the gallery, WhatsApp or a file manager offers Biblion for JPEG, PNG and WebP pictures, PDF, CSV and plain text files, several at once. iPhones have no such thing; the page says the line about sharing on Android phones only. The rules chosen while building:
  - **How it arrives:** the phone posts the files to `share-target` under the app's own address (written relative in the manifest, so it holds under GitHub Pages' sub-path whatever the built files are called). The service worker takes the files, puts them in the same store of waiting papers marked "shared" and belonging to nobody yet, and opens "Save a paper". It keeps nothing in a cache and sends nothing itself: only the signed-in app sends, through the normal upload. Text shared without a file is not offered to Biblion.
  - **What is taken:** only the types above; a file that is not a picture at most 10 MB (a picture is made smaller before it is sent); at most 20 shared papers or 50 MB held at a time. What is left out is counted and the page says so.
  - **Signed in:** a paper shared after the person signed in on this phone is sent at once (or kept waiting like any other when there is no internet); several pictures ask "pages of one paper?" as chosen pictures do.
  - **Nobody signed in, or someone else was (the safe rule):** the paper is held. After the next sign-in "Save a paper" shows it under "Shared to Biblion" with when it was shared and "Send it" or "Remove"; it is never uploaded under a name without that person saying so. The test is the time: shared before this sign-in means ask first. Held papers nobody takes are deleted after 30 days.

## Groups and orders across the app (owner's choice, 8 Dec 2026)

The owner's words: "Check across the app if all groups and orders are logical. Regroup if needed." Each change below only moves things: nobody sees, or may do, anything more or less than before.

- **A phone's tab strip is always full.** Three tabs show; for a person who lacks some of the first tabs the strip is filled from the tabs otherwise under "More", in their order. A tab that would be alone under "More" shows on the strip instead of a menu of one (a manager's Money: Money in & out, To pay, Closing, Expense claims).
- **Setup's pages are listed by part of the app:** Getting started · Users · Setup: money · Recurring expenses · Café setup · Setup: event partners · Setup: task categories · Setup: HR lists · Leave types and holidays · Punch devices · Settings: letters · Settings: reviews · Settings: onboarding · Activity log · Backup.
- **Search results: people first, then family by family.** Staff, Customers · Book list, Café items, Stock count · Money entries, Loans, Expense claims · Vendors & publishers, Customer orders, Orders to publishers, Deliveries, Café supply orders · Our events, Registrations, Space bookings, Emails to customers · Tasks, Repeating tasks · Leave, Payslips, Reviews, Records, Letters, Hiring, Incidents, Leaving · All documents · Announcements · Users, Setup lists. The type buttons above the results follow the same order.
- **Home's "Waiting for you": a part's groups sit together,** in the order of the type buttons above them (now tasks, money, buying, books and café, customers and events, staff), each part's groups in the order they had. The order is taken from the one list of parts (`shared/lists/order.js`), so changing it there changes both. The Dashboard's waiting list has no groups (one list, sorted by the person's choice) and is unchanged.
- **Reports are chosen under headings:** Money (daily, monthly, shareholders' monthly, all money in and out, loan register, due and advance list, payables reconciliation, utility bills) · Vendors & publishers (publisher statement, publisher payment tracker, vendor statement, vendor tracker, vendor purchases, vendors report) · Books (books monthly, book stock, selling strength, low and out of stock, stock movements, stock discrepancies, orders to publishers) · Events · Staff (monthly salary, salaries & payslips, then the staff reports). The page still opens on the first report the person may see: the daily report for a shareholder.
- **What waits comes before one's own.** On Expense claims, "To decide" and "To pay" come before the person's own claim form and "My claims" for someone who handles claims; on Reviews, the staff's reviews come before "My reviews" for someone who manages reviews.
- **Permission groups on Users** run Accounts · Closing · Books · Café · Customers and events · Staff · Tasks · Administration.
- **Documents: the kinds are in the same groups everywhere.** "Kind" in a document's Details has the same group headings as "Choose kind" on upload. The group "Books, café and shift" runs: Publisher's challan, Our order list to a publisher, Our bill to a customer, Shopping list for the café, Loyverse shift report, Loyverse receipts by item, Loyverse item list. Which kind a paper is taken for does not depend on this order (the keyword reader has its own list); the list of kinds named to Gemini is in the new order.
- **Notifications that can be muted now include Events,** in the order of the Notifications page's types: Tasks, Accounts, Books, Café, Events, Staff.
- **Money accounts are in one order everywhere:** the cash drawer, then mobile money (bKash and the like), then bank accounts, then accounts held by a person, each by name (`shared/money/accounts.js`). This is the order on the money screen, in Setup: money, on Users, on the daily shift, when closing the day, on a paper being checked, and of the balances on the Dashboard and the daily report.
- **The new member form** asks for the card number and the day it was issued before the note; the note is last.

### What the owner chose, asked one by one (8 Dec 2026)

- **The groups above lists follow the menu exactly** (owner: "Exactly like the menu"): Tasks · Money · Buying · Books & café · Customers & events · Staff, on Home, Dashboard, Tasks and wherever a list shows these types. Notifications' parts run Tasks · Accounts · Books · Café · Events · Staff · System.
- **Setup: the links to the setup pages are at the top,** right under the search box, before the settings (owner: "Links at the top").
- **Books on a phone** shows Book list · Sales · Deliveries; Customer orders is under "More" and stays on the + button. **Staff's "More"** runs Leave · Salaries & payslips · Overview · Reviews · Biblion Stars · Incidents, training & assets · Hiring · Leaving (owner: "Change both").
- **Money form, "What is this?":** Money runs Expense, Other income, Transfer, Due taken, Due collected, Due taken back from pay. Loan to shareholder, Loan from shareholder and Loan repayment are in the Shareholders group, and show under the Shareholders type on Money in & out (owner: "Move both").
- **One name for each group, in both languages** (owner: "One name each"): "Accounts" is "Money" (Notifications' part, the permission group on Users), the type above mixed lists is "Customers & events" (as in permissions and backup), and "Staff (HR)" is "Staff". The menu's own subjects, Customers and Events, keep their names; Notifications' parts now run Tasks · Money · Books · Café · Events · Staff · System. Nothing inside changes (the ids stay `accounts`, `hr`, `events`).
- **Getting started: staff and salaries, café items come right after users** (owner: "Getting started order"), because staff advances, leave balances and the first café count need those records. Ticks are kept by the step's name, so none is lost.
- **The staff form is in headed groups** (owner: "Staff form in headed groups"): Person · Job · Hours · Sign-in and punch · Pay · Personal · Emergency and family · Skills and background. Same fields, checks and permissions; Pay shows only to those who may set salaries. The last three are folded and open by themselves when one of their fields is filled in.
- **Setup's sections run** (owner: "Setup sections order") The shop · Display · Signing in · Approvals · Day and month closing · Books · Café · Customer cards · Event pages and payments · Tasks · Attendance · Leave and rota · Salaries & payslips · Leaving · Biblion Stars · Reading documents · Backups.
- **Event items are under Events in Notifications** (owner: "Event items under Events"): an event payment to verify and a refund asked (were Accounts), and an email to customers waiting (was System). They are approvals, which always arrive, so muting is unaffected.
- **To pay's tabs follow Home's "What we owe"** (owner: "To pay tabs like Home"): All · Vendors · Publishers · Staff salaries · Staff food allowance · Expense claims · Event refunds · Shareholders. The lines inside keep their order (overdue first, then by day due).
- **Money's "More"** (owner: "Expense claims higher in Money") runs Vendors & publishers · Expense claims · Shareholders · Match a bank statement.
- **Events' tabs** (owner: "Gate after Space bookings") run Our events · Space bookings · Gate.
- **The day-closing checklist starts with the café count** (owner: "Café count before shift"), then daily shift, cash counted, deliveries, tasks, entries waiting: the sequence of a manager's "Today's work" on Home. Which steps are required is unchanged.

## One look for the same thing everywhere (owner's choice, 8 Dec 2026)

The owner's words: "Why the tabs are different sizes? Harmonize everything everywhere". One rule for each kind of thing; where a page differed, the page changed, not the rule. Task lines on the Tasks page and its "New task" band keep their look ("No need to change the task"). Public pages and printed documents are not part of this.

- **Tabs:** every row of text tabs (a subject's pages and the tabs inside a page) is one size on phone and computer: the normal lettering at the normal size, 44 px high, 20 px apart, the open one bold in the shop's colour with the thicker line.
- **"More":** keeps its place at the right and its word. When the open page is one under "More", "More" itself is drawn as the open tab.
- **Buttons that add, in a box:** small, outlined, with a plus sign, on the box's band at the right. None stands large in the body of a box or at its foot ("New review", "New leaving record", "New applicant", "New holiday", the Setup lists, shares and loans).
- **Bands are one height** (54 px) with or without a button; a band whose words do not fit a phone's width wraps.
- **Plus sign:** every button that opens a form for a new entry has it; no other button does.
- **Search boxes** are 44 px high everywhere, the top bar's included. Setup's "Find a setting" names itself inside the box only (the name is still read out).
- **Things that fold open** all show the same small arrow, down when shut and up when open (My settings, announcements, the staff form's groups, a shareholder's account). Task lines keep theirs.
- **No button takes two lines on a phone:** "ID cards", "Print / PDF".
- **Order of buttons:** outlined ones first, the filled main one last (Documents, a book's row); prints and downloads sit in the list's toolbar (Reports); "Check now" is a small button on the band on the Dashboard and on Backup; "Pay" on To pay and the buttons on a staff member's Home are the same small size; cancelling a stock count is a small red-lettered button on the band.
- **No double arrows:** a link that ends in an arrow has no arrow in its words.
- **Underlines:** only "Read more" under an announcement is underlined.
- **Nothing to show:** inside a box or a dialog the words stand at the left; they read "No <things> yet." or "Nothing here yet.". A list that opens narrowed (for example "Not collected yet") and has nothing says "Nothing here yet." with a small outlined "Show everything".
- **A box that starts with a date or a button** has a band naming it, the date or button on the band (Sales, Café count, Daily shift, Attendance, Leaving, Biblion Stars).
- **Forms in a page** are one width (760 px at most) with fields 480 px at most.
- **Tiles of figures** are one grid everywhere (Home, Dashboard, Money's accounts); inside a box a tile is tinted and has no line round it, so no box sits in a box.
- **Headings:** a smaller part of a page is the small bold label with a line under it (a day on Notifications, the letterhead in Setup, the Dashboard's parts).
- **Dates and ranges:** no year for a day of this year; a range is written with one sign, "–". The Activity log names what was done in words ("Staff: changed"); the code shows on hover.
- **Back** always reads "‹ Back".
- **Titles on a phone** are never cut: a long one gets smaller, then takes a second line.
- **A strip of types too wide for the screen** fades at the side that has more, on a computer as on a phone (Staff's tabs use the same cue).
- **Numbers on their own** (counts of days, copies, people) are in Bangla digits in Bangla, like money and dates.
- **States** start with a capital ("Draft").
- **Tables:** a column of a row's buttons has no heading (Vendors & publishers lost "Actions").

### What the owner chose, asked one by one (8 Dec 2026)

- **"New … everywhere":** every button that opens a form for a new entry reads "New <thing>" ("New title", "New delivery", "New staff member", "New task", "নতুন …" in Bangla), and the dialog it opens has the same words as its title. Buttons that do something other than make a record keep their verb (Take a customer order, Save a paper, Record leave for someone, Pay, Check now). The middle button of the phone's bottom bar and its menu stay "Add".
- **"Save everywhere":** every form and dialog ends with "Save". The exceptions do something else: Pay, Publish, Send, and the steps that make something from what is on the page (Make order, Make draft).
- **"Outline words in black":** the words of every outlined button are in the colour of the writing, small buttons included; only links carry the shop's colour. This replaces the green words the main small button had.
- **"Remove Find on this page":** the box that narrowed the rows of a page is gone, on phone and computer. Every long list has its own search, the top bar has Search everything, and Setup keeps "Find a setting". The Setup lists (Setup: money, recurring expenses, HR lists and the like), which had only Find, show a search of their own once a page has 8 rows.
- **A page's main "New …" button is full width on a phone, above its list** (owner, seeing the small button on Hiring's band: "Is it intuitive? Does this ui makes sense?"): Hiring, Leaving and Reviews have it under the box's heading (after the search and filter where there are any), as Staff, Money and Books do. The small button on a band is only for a second list on a page that already has a main one (the Setup pages, roles on Users).

## Simple white buttons (owner's choice, 8 Dec 2026)

The owner: "for only button designs, i like this kind of simple white buttons better. The green color shop accent buttons are not something I like." Shown the Biblion Mx app with every button white, they chose both the app and the customer pages.

- **Every button is white** with a thin grey edge and words in the colour of the writing: "New …", "Save", "Give a task", dialog buttons, the buttons in rows, and on the customer pages "Book a place", "Submit", "Download ticket", "Copy". This replaces "one filled green button a screen".
- **The main one** keeps its place (first on a phone, full width) and has a slightly darker edge; nothing else marks it.
- **Removing:** red words; inside a confirmation the button has a red edge too, never a red fill.
- **Flat, no shadow:** shown four depths (flat, a soft shadow, a thicker bottom edge, light shading with a shadow), the owner chose "A Keep flat".
- **The customer page's Register button** has its words in the middle; a price, when there is one, follows after a dot.
- **Not buttons, unchanged:** links, the open tab's underline, the bottom bar's open page, counts on the bell and the round initials keep the shop's colour; chips keep their status colours.

## Tooltips and slim rows (owner's choice, 8 Dec 2026)

The owner's words: "Repeated lines everywhere. Only keep necessary identifiers. Are tooltips everywhere necessary? Tooltips can be a regular tooltip icon." Shown examples, they circled one and said "This style": "Hovering over the tooltips icon (or tapping it in Mobile) will show the suggestion". For lists they chose "A One line each"; for link descriptions "All behind (i)".

- **One (i) for all help:** a small grey (i) button right after a label (after "(optional)"), a box's heading or at a row's end. Its words open in a pale rounded box under what they explain, pushing what is below down. A mouse over it or the keyboard on it opens it, leaving closes it; on a phone a tap opens and a second tap closes it; a tap elsewhere and Escape close it. A tap on an (i) in a row never opens the row or follows its link. One watch serves the whole app.
- **Forms:** every field's grey help line is behind its (i). Errors and warnings stay in view. The words stay in the page while closed, so a screen reader still reads them with the field.
- **Settings:** each setting's explanation, and each Setup section's introduction, is behind an (i) (Setup, My settings, the Setup lists, leave types, devices, roles).
- **Boxes:** a line under a heading that explains the box is behind an (i) on the heading (rota shifts and days off, loans, shares, items on a bill, event tasks and co-hosts, a delivery's lines and others).
- **Link rows:** the grey description under a link row (Setup's "More setup", pages found by Search) is behind an (i) at the row's end, before the arrow.
- **Home's money entries waiting:** one row each without a box of its own: "<kind> · <amount>" in bold, then "<account or detail> · <person> · <day>" small and grey (the time only for today); thin lines between rows. Why they wait is said once behind an (i) beside "Money entries (n)"; a row whose reason is another has its own (i).
- **Notifications:** "Mark read" and "Dismiss" are a tick and a cross at the row's end (named for screen readers and on hover); a notification is two lines, and under a day's heading only its time is said.
- **Only necessary identifiers:** a list's column that its chosen filter already says is left out (a staff member's state while the list shows Active staff; the publisher while Book list shows one publisher). On a phone's card a label with nothing beside it is left out (it shows "—" in a computer's table). Documents say a paper's kind only when it is not the plain "Anything else". Amounts, dates, names, numbers and states that differ between rows are never dropped.
- **Nothing said twice:** under a heading that names a state, the rows do not repeat it as a chip (Today's team: "On leave (2)"); on a phone's card the "Active" of Setup's lists and café items is left out, so only "Inactive" shows (a computer's table keeps the column); a staff member's punch card says "On leave" once (its chip), and "Today: …" only once the day has started; "New for you" lines wrap onto a second line instead of running under the arrow; a group Home has only a count of (reviews) is one row that opens it.
- **Wording:** a money kind is never after "a" ("Other income of Tk 500 has waited 1 day for a shareholder"; "flagged an entry for you (Expense, Tk 500)").


## What is left, asked one by one (owner's choice, 8 Dec 2026)

The owner asked "Is there anything left to build?" then "Ask me questions one by one for decision". The answers:

- **Activity log and sign-ins: "Yearly archive"** — when a year is archived, that year's activity log and sign-in records move into its archive file with the rest of the year. This replaces "kept for ever in the live sheet".
- **Used-up café batches: "Move with yearly archive"** — a batch used up before the archived year ends moves into that year's archive; the café count carries the rest forward.
- **Task photos: "Shrink before sending"** — the phone makes a task photo about 1,600 px on its long side before sending.
- **Payment steps on a customer page: "Follow event colour"** — the pale panel is a tint of the event's own colour.
- **A staff member's Home: "5, then N more"** — the Tasks box shows the five most urgent tasks, then "N more ›" opening Tasks. Task lines keep their look.
- **Leave on Home: "Half days, rounded down"** — "2½ days of leave left"; the exact figure stays on the leave page and in reports.
- **Staff extras, all ticked:** the rota filled from a weekly pattern (up to 62 days); the whole month's payroll prepared at once and issued with one approval; staff asking for an advance from My pay; part-day availability ("only 3–11 pm"), a day off owed when someone is rostered on their weekly day off, and a salary payment receipt PDF kept in the staff file.
- **Other extras, all ticked:** scanning a book's ISBN barcode with the phone camera (Sales, Deliveries, Stock count, Customer orders); "Repeat last entry" and remembered usual account and vendor on the money form; several expenses entered at once in one table; attaching a file inside any form (photo, from the library, or a saved paper attached to a record later).
- **Match a statement: "Build it fully"** — CSV, Excel, PDF and photos (Gemini only with the per-call consent), fixing and adding lines, adding all ticked missing lines at once, and marking moves between accounts.
- **Loyverse CSV reports: "Yes, read the CSVs"** — the shift report, sales summary and payment types fill the daily shift.
- **Reports: "Yes, email button"** — a report can be emailed as PDF (and Excel) to an address typed or picked.
- **Café: "Add the tab"** — Café › Expiry & waste: what expires in the next days, and this month's waste by item with its cost.
- **Member settings: "Show them, don't calculate"** — sales happen in Loyverse, so the discounts are shown on the member's card and customer page and the minimum purchase is checked when making a member; nothing is calculated.
- **Buttons stay flat** (see "Simple white buttons").

### Built: staff

- **Weekly pattern:** one person at a time, from today, up to 62 days; each weekday a shift, a day off, usual hours or "leave as it is". Leave, public holidays, unavailable days, full shifts and days set by hand are skipped and listed; "Also change days set by hand" changes those too. Days the pattern filled can be refilled. Short rest is counted, not refused. A pattern never makes a day off owed.
- **Part-day availability:** "Free from" and "Free until" on a day the person can't work (either or both); a shift or usual hours outside them is a note on the rota, not a refusal.
- **Day off owed:** a reason is asked only when the day is the weekly day off; putting the day back cancels it. Shown on the person's leave page (mine and the record) and on the rota (not on attendance). The person asks to take it as a rota request on a working day, with the day-off-move notice; one waiting request for each day owed. Managers give it on a date or settle it with a note, by the ladder.
- **Payroll at once:** "Prepare all payslips" lists drafts with their warnings; only a shareholder issues all, with the usual choices (unpaid leave cut, no absent days cut, all overtime paid). One's own and already-issued payslips are left out; nothing is stored for the run.
- **Advances:** decided by those who pay staff (`acc.staffpay`) by the ladder, on Salaries & payslips; an approved one is a To pay line opening the Advance given form filled in. One waiting request at a time; no withdrawing. Cancelling the payment puts it back to approved.
- **Receipts:** made when Salary paid is saved, in the person's language, kept in HR/Salary receipts/<year>; a correction makes a new one and a cancelled payment's is removed. Opened by the person and those with `payroll.view`.
- **Home leave chip:** half days rounded down; below half a day it says "No leave left".

### Built: money

- "Repeat last" sits under "What is this?" with the last entry's category and amount beside it; usual account and vendor come from the person's own entries of the last 180 days (per kind, and per kind and category), sent with money.boot.
- "Several expenses" (plus, beside New entry) opens /money/many; each line is sent through sendMoney with its own id, so warnings and approvals are the money form's; a line's error sits under its field.
- Statements: Excel is read by our own zip and sheet reader (DecompressionStream); PDFs and photos (photos made into a small JPEG first) go to statements.read. Gemini needs the setting, a key, an unsure reading and the per-call consent; each use is an activity-log row, and its lines replace that file's lines. "Something else" opens the money form filled in.
- Report email (reports.email): who may send is who may see the report; the addresses to pick come with reports.get; the files are kept in Drive under Reports/<year> on no record, so only the sender opens them; mail goes through queueMail (outbox when the daily limit is reached).
- pay.staff and pay.vendors removed with their handlers and tests; the staff lines of the list to pay are built from the payroll month view.
- Start-up script stands at 99,992 of 100,000 bytes (compressed) after the contract additions: the next action added to the contract needs a saving first.

### Built: data-small
- **Yearly archive takes the activity log and sign-ins.** The year's activity log goes into the year's spreadsheet and Excel and into an archive file of its own, listed under Activity log → Archived, so reading the year's figures back never opens it. Sign-ins that have ended go without their secret parts and are never read back. The record of every save (`Ops`) stays live because it stops a phone's repeated send from saving twice.
- **Used-up café batches move with the year.** A batch moves when the year's counts used it up (oldest expiry first) and its purchase is settled. Its quantity is then taken off what the counts used, so counts, the expiry list and the forecast read the same. A test checks that.
- **Task photos:** they were already made smaller before sending. Now every photo upload uses JPEG 0.8 and is kept upright. Left as they were: Setup's list pictures (320 × 200) and the event photo crop (1500 × 1000), which have their own sizes.
- **Payment steps tint:** the chosen way to pay is tinted along with its steps, both from the event's colour.
- **Home tasks:** "most urgent" is the Tasks page's own order: overdue first, then priority.
- **Section bands one height:** the second button left the band. On Leave, "Record leave for someone" sits above the list. Daily shift's "Day closing" is a link in the box. On Stars the month and the search sit above the board. Stock count's progress moved next to its search.
- **Searches:** the café count and the Stars board show one once they have 8 rows.
- **Book sales:** the label reads "Discount" with an (i) that says "In Tk, or as a share of the price, such as 10%."
- **"New title" on one line at 1280 px:** a list bar's filter box is 10rem wide everywhere, not 12rem.

## Online payments and a domain (owner's request, 8 Dec 2026)

The owner asked for a payment gateway and the shop's own domain, planned for the easiest use by customers and staff. Plan shown as a picture: customers tap one "Pay" button and pay on the gateway's page (bKash, Nagad, Rocket or card) and come back to the shop's own address with their ticket; the gateway's word is double-checked with the gateway by the app before anything counts; the money and the gateway's fee are recorded by themselves and the payout to the bank is matched; staff can send a payment link; refunds follow the present approval rule, then go back through the gateway. Sending by bKash yourself and paying at the entrance stay. The online bookshop stays for the next version (the 7 Dec decision stands) unless the owner says otherwise. Asked one by one; not built yet.

- **Gateway:** one aggregator (owner's choice, 8 Dec 2026): bKash, Nagad, Rocket and cards on one page, one contract and one payout to the bank.
### Built: books-cafe

- **Barcode scan:** "Scan a barcode" by the title on Sales, Deliveries, Stock count and Customer orders, and on the Book list; one lazily loaded camera piece (the gate's QR camera now uses it too). Hidden where the browser has no BarcodeDetector. An unknown ISBN offers "Add a title" with the ISBN filled in.
- **Loyverse CSVs:** the shift report, sales summary and payment types of one day merge into one shift proposal, whichever is opened; the shift report's figures win, then the summary's; other payment types are listed to place by hand. All are filed on the shift when saved.
- **Café › Waste** tab (phone strip keeps four tabs, so its label is the short "Waste"): batches expiring within the warning days, and a month's waste by item with its cost at the latest price.
- **Members:** the discounts are shown on the customer page; the card asks for the purchase it is given for; under the minimum a manager is stopped at the field, a shareholder is asked and may give it anyway.
- **Papers in forms:** a box in the money entry (new entries), delivery and expense claim forms; a photo or file is staged at once and filed on save; Documents offers "Attach to a record" for a paper on no record. Staged papers never saved are cleared by the hourly job after a day. Sensitive papers can't be moved; private ones only by those who may open them.
- **The app's name** (owner, 8 Dec 2026): it is the **Biblion Mx app** (Mx = Management), not "the staff app"; the docs say so.
- **Not on GitHub Pages for selling** (owner, 8 Dec 2026): GitHub's rules do not allow GitHub Pages to be used for an online business or e-commerce. Checked (9 Dec 2026, owner asked to check first): GitHub's own terms say Pages may not be used for an online business, e-commerce or a site mainly for commercial transactions. Netlify's own pages say its free plan has no restriction on commercial use, within its monthly credit limit, and the free tier may be changed or paused. Vercel's free (Hobby) plan is for non-commercial use only. Cloudflare's own agreement could not be read from here; forum readings of it find no ban on business use on the free plan, only a rule against collecting card details on a free site (customers pay on the gateway's own page, so the shop's pages never take card details). The host is decided later (owner's choice, 9 Dec 2026): nothing moves until the gateway account is approved; the code stays on GitHub either way.
- **Domain:** decided later (owner's choice, 9 Dec 2026), bought when the gateway account is being set up.

### Built: final design pass (9 Dec 2026)
- Facts lines start with a capital; "New day I can't work" needs its date; a letter's reply-by day shows in each reader's language.
- Bangla digits everywhere they were missing (bell, steps, counts, percentages, lists, the public page's payment steps); shift and holiday names in Bangla where given.
- The starting Bangla shift names are "সকালের শিফট", "দিনের শিফট", "সন্ধ্যার শিফট", so a time does not read "সকাল সকাল ৮:০০".
- The event payment check names bKash or bank transfer properly; Documents names salary receipts and money records by their kind; the activity log hides table names.
- "New …" buttons carry the plus; Bangla labels that wrapped shortened; Day closing, Reports on phones, rota, leave types and My pay rows put right.

## Left from the final design pass (owner's choice, 9 Dec 2026)
- **Date, month and file pickers** stay as the phone or browser shows them; the dates written on screens and papers are always in the app's language.
- **Links are plain green words** with no outline, so only buttons look like buttons (this replaces "the links under a heading are small chips").
- **Customers:** "New customer" and "New member" are two equal buttons side by side.
- **Several expenses on a phone:** each line's remove ✕ sits in the line's top-right corner, beside its first field.

## The 3D book view and scenes (owner's requests, 9 Dec 2026)

A working 3D book view (own WebGL code, no libraries) is being shaped as a private prototype page before it joins the app. Decided so far:

- **Reading in 3D** (owner's choice, 9 Dec 2026): two fingers or Ctrl + scroll bring the camera nearer the point under them; one finger then slides the view; dragging a page's outer edge still turns it; a double tap zooms in on that spot and out again. The separate flat close-up page was removed. Pages in view are painted again at the detail the screen needs (up to 12 pixels per mm), so text stays sharp.
- **Double tap on the last page closes the book** (owner, 9 Dec 2026); elsewhere on the open book it zooms.
- **The open book is seen from 72°**, nearly from above (owner's choice, 9 Dec 2026, from pictures at 50°, 62°, 72° and 80°).
- **Less shine on covers** (owner, 9 Dec 2026): a glossy cover mirrors far less of the room; the window's glint is gone. The window's light on the table is faint and soft.
- **The cream room** may have the floral print and the flowers in a vase, as in the owner's photo (owner's choice, 9 Dec 2026); the rule against botanical art stands everywhere else. It uses only Biblion's own made-up books, never a real branded set.
- **A book's own photos** (owner's choice, 9 Dec 2026): at intake, 3–4 ray-traced stills (front, open, standing, spine) are made and saved to Drive with the book, for the book list, the website and posters.
- **Scanning a real book** with the phone camera at intake: photos are straightened to the measured size, colour-corrected on the mat, freed of shake (the sharpest of a burst, taken when the phone is still), glare (two shots combined) and page curl (text lines straightened); blurred parts are refused and retaken; read facts are cross-checked (ISBN check digit, barcode, prices on back cover and imprint page).
- **Lighting from a spherical (360°) photo** (owner, 9 Dec 2026): one can be uploaded, and also taken in the app (a guided turn-around capture, a photo of a shiny ball, or a 360° camera). It gives the room's light, the main light's direction and softness, and what shiny surfaces mirror.
- **Scene builder and scene presets** (owner, 9 Dec 2026): tables, surfaces, backdrops, lighting and props can be added and removed; any number of preset scenes can be saved. A library holds the assets.
- **Scenes suit the book's cover** (owner, 9 Dec 2026): the website mixes scenes for variety, but only scenes that suit the cover's colours; a 60:30:10 balance is a guide, not a strict rule. A dark scene never goes with a dark cover.
- **Props are extremely light** (owner, 9 Dec 2026), to store, keep and light cheaply. Props can be brought in (uploaded models, made smaller on the way in), made in the app, or captured from a real object with the phone (photogrammetry).
