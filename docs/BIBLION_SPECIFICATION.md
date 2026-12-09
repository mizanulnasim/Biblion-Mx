# Biblion Management — specification

Biblion Management is the one app that runs Biblion, a bookstore café in Mirpur, Dhaka. It covers accounts, books, the café, customers, events, documents and staff (HR).

This is the app's rulebook. It lists everything the app does and every rule it follows: features, business rules, permissions, data, settings, offline behaviour, screens, languages, security and hosting. It describes the app as it is meant to be, not how or when it was built. Where a figure is a setting, the starting value is given and the setting key is in brackets; every setting is in table S1. A rule changes only when the owners change it, and then this document changes with it.

---

## Contents

1. Standing rules
2. People, roles and permissions
3. Approvals
4. Records, corrections, audit and locks
5. Home, Dashboard, notifications and tasks
6. Money (accounts)
7. Daily shift, day closing and month closing
8. Shareholders
9. Vendors and publishers
10. Books
11. Café
12. Customers, membership and loyalty cards
13. Events: space bookings and the shop's own events
14. Upload a document
15. Document library
16. Staff (HR)
17. Reports and downloads
18. Offline use, caching and sync
19. Live updates
20. Screens and how they behave
21. Languages
22. Scheduled jobs
23. Backups, restore, reset and storage
24. Security
25. Data rules
26. Server contract
27. Hosting, configuration and deployment
28. Starting from a date (Getting started)
29. Not part of the app
30. Limits of the free setup
31. Open questions
32. Reference tables: S1 settings, S2 permissions, S3 starting lists

---

## 1. Standing rules

These rules come from the owners and apply to everything:

- **Free only.** Google Apps Script, Google Sheets, Google Drive, GitHub (code and GitHub Pages), and an optional free Gemini key. Nothing paid.
- **English and Bangla everywhere**, with a switch on a computer's top bar and, on a phone, at the foot of the menu (owner's choice, 2 Dec 2026).
- **Times are shown on a 12-hour clock** (owner's choice, 3 Dec 2026): "6:30 pm", "9:00 am – 5:00 pm"; in Bangla with the part of the day ("সন্ধ্যা ৬:৩০"). Times are typed in the browser's own time box and stored as "HH:MM" (24 hours).
- **Permissions are enforced on the server**, not only by hiding menus or buttons.
- **No dummy data** in the real database. The first setup creates only real setup data (section 28).
- **Customer data is for managers and shareholders only.**
- **Nothing is lost.** No function, requirement or piece of data is removed, changed or reinterpreted without the owners' approval.
- **Ask, don't assume.** Unclear business rules are asked about, one question at a time with an example, not guessed.
- **Tests are never reported as passed unless they were run.** Known issues and limits are never hidden.
- **Clean code.** Custom, self-contained code with no bloated libraries; no dead code, debug logging or unused message texts.
- **Desktop computers and phones** are the supported devices (layouts for about 1,280 px and 390 px wide).
- **Fast and light.** Few requests per screen, a small download, photos made smaller before upload, and storage planned to last about 6 to 10 years on 15 GB (owner's choice, 8 Dec 2026).
- **Optional extras never block.** Records such as vacancies, interview scores, reference checks, exit interviews, training and assets are filled in only when wanted. Only steps the owners mark as required (closing steps, leave attachments by type, onboarding documents marked "needed") block anything.

---

## 2. People, roles and permissions

### 2.1 Roles
Every user has one role. Each role has a level:

| Role | Level | What it is for |
|---|---|---|
| Staff | 1 | Their own attendance (punch, breaks), schedule and shift choice, swaps, tasks, leave, announcements, profile and documents; the café closing count; customer orders (owner's choice, 2 Dec 2026). **No money.** |
| Manager | 2 | HR operations, the daily shift, vendor purchases, expenses and transfers (with limits), orders to publishers, deliveries, sales and stock, café supply orders and counts, day closing. |
| Owner / shareholder | 3 | Everything: money, shareholders, settings, users and passwords, overrides, the activity log and sensitive records. |

- **Custom roles** can be made at level 1 or 2, with their own permissions (for example "Senior barista" = Staff plus café orders).
- **Shareholders are users with the Owner role, and are not staff.** An owner's sign-in is linked to their shareholder record. Owners have no staff record, no punch card and no staff pay.
- Managers and staff are linked to their staff record.

### 2.2 Permissions
- Each permission belongs to an **area** (HR, Tasks, Accounts, Books, Café, Closing, Administration) and a **kind** (view, create, edit, approve, manage). Users shows them grouped by area, in this order (owner's choice, 8 Dec 2026): Money, Closing, Books, Café, Customers & events, Staff, Tasks, Administration. A group has one name everywhere (owner's choice, 8 Dec 2026): the areas written Accounts, HR and Customers in S2 are shown as Money, Staff and Customers & events, and the type shown above mixed lists is Customers & events. The full list is in S2.
- On top of the role, each person can be **given** extra permissions or have some **taken away** (per-person grants and denies).
- The Owner role always has every permission and can never lose any. The last active owner can't be disabled.
- Users, roles, passwords and permissions are managed by owners only.
- **Setup is split into parts that can be granted separately:** business, HR policies, books, tasks, accounts setup, users, backup.

### 2.3 Money access for managers
- Managers can **pay expenses** (bills, supplies) and **move money** between accounts. Other income, loans, the bank, staff pay and owner pay need full money access.
- **Dues:** a manager's separate "Due taken" or "Due collected" is sent as a request for a shareholder. Dues recorded inside the manager's daily shift are allowed.
- **Which accounts** a person may use:
  - full money access or an owner: any account;
  - anyone else: the accounts set for them in Users, otherwise the account kinds in the setting (cash drawer and bKash to start) (`acc.limited_account_kinds`).
- An owner's own "Cash with …" account is never usable by anyone else.
- An owner can switch "pay expenses" or "move money" off for one manager, or limit their accounts (for example the cash drawer only).
- Only the accounts a person may use are offered on screen. The server refuses the others. Vendor purchases paid on the spot follow the same rule.

### 2.4 Passwords and sign-in
- Everyone has a password. Only owners set or reset passwords. A person may change their own only if an owner allows it for them (`auth.self_password`, off).
- **A new or reset password is temporary.** At the next sign-in the person must choose their own (8 or more characters) before anything else, and can set their punch PIN there too. This applies even when they may not otherwise change their own password.
- After 5 failed sign-ins the account locks for 15 minutes (`auth.max_failed`, `auth.lock_minutes`).
- A sign-in lasts 30 days on each device (`auth.session_days`). It ends at sign-out, when the user is disabled, or when the person leaves.
- **Owners confirm a new device** with a code sent to their email. The code is asked only on a new device or after signing out; the device is then remembered for the sign-in's 30 days.
- **Active sign-ins:** each person sees where they are signed in (phone, computer, when last used) and can sign out other devices. Owners can sign anyone out.
- **The password is asked again** before risky actions: restore, reset or starting fresh; downloading a backup; making an owner, changing roles or permissions, resetting someone's password, disabling an owner; reopening a closed month; confirming a change of shares; changing the start date or opening figures; turning off backups.
- The first owner is created with a one-time setup code, which is deleted after use.

### 2.5 What each level sees
- Staff see only their own entries, and only for the last 7 days.
- Staff can't look up customers. They can still type a customer's name and mobile on a customer order, and see the book list (without costs) to take one.
- Staff can't search earlier events by the organiser's name or phone.
- Money figures (Dashboard, reports, balances, what is owed) appear only for people with the Accounts reports permission.
- Sensitive HR sections are separate permissions and are removed from server replies for anyone without them: salary, NID and passport, family contacts, sensitive performance and disciplinary records, payroll and management notes.

---

## 3. Approvals

### 3.1 The ladder (applies to every kind of entry)
- **Nobody approves their own entry.**
- **A shareholder's own entries are final.** They need no approval.
- **Staff entries** go to a manager or a shareholder.
- **A manager's entries** go to a shareholder, never to another manager.
- **A manager's own requests** always go to a shareholder: leave, attendance corrections, shift choices and swaps, day-off moves, expense claims and their own detail changes.
- An approver must be strictly more senior than the person who made the entry. A shareholder can approve anything except their own.
- Approve buttons, "Waiting for you" lists, counts and notifications all follow the same ladder. Each person sees only what they may approve.
- One rule decides every case. Given who is acting and what the entry is, it answers: is the entry final, does it need a shareholder, and why. Every save, every approval screen and the upload check screen use the same rule.

### 3.2 Approval settings per kind (Setup → Approvals)
Each kind is either **final when a manager confirms it** (the manager can flag it to a shareholder) or **a shareholder confirms it**.

| Kind | Starting value |
|---|---|
| Book deliveries and direct purchases (with extra, short and damaged copies) | Final for a manager (`approve.books_delivery`) |
| Book stock changes (damaged, lost, returns, count corrections, opening stock) | Final for a manager (`approve.books_stock`) |
| Book sales lines typed by a manager | Final for a manager (`approve.books_sales`) |
| Café orders, including supplies | Final for a manager (`approve.cafe_order`) |
| Money: expenses, other income, transfers, vendor entries, publisher entries, daily shift | Same as other money entries (`approve.rule.expense`, `.income`, `.transfer`, `.vendor`, `.publisher`, `.daily`) |
| Other money entries (dues, loans, salaries and owner pay) | A shareholder confirms (`approve.rule.other`) |

The amount limit and the categories below apply on top of these switches.

### 3.3 Money approvals
- **Amount limit per entry: Tk 2,000** (`approve.money_limit`). It applies to each entry, not to daily or monthly totals.
  - A manager's money entry above the limit waits for a shareholder.
  - At or below the limit it is final if the kind's switch allows, and the manager can flag it.
- **Categories that always need a shareholder** are ticked in Accounts setup → Expense categories.
- **Daily shift:** final for a manager only if the cash drawer balances exactly against the app's own figure. Any short or over, however small, waits for a shareholder.
- **Staff money entries** (expense claims) wait for a manager or a shareholder. Over the limit, or in a ticked category, they need a shareholder.
- **Saved past a duplicate warning:** waits for a shareholder, with the reason that was given.
- **Requests:** a kind of money entry outside a person's permissions can be sent as a request.
  - It is saved and counted now, marked "waiting", and only a shareholder approves it.
  - Staff pay and owner pay can't be requested.
  - The person who sent a request may correct or cancel it while it is still waiting.
- **Waiting list:** Home shows each waiting entry under "Waiting for you" as one row of two lines: what and how much, then where, who and the day (the time too, today). Why the entries wait is said once behind an (i) beside the group's heading; an entry that waits for another reason has its own (i) at its end (owner's choice, 8 Dec 2026). Shareholders are notified at once.
- Entries waiting longer than 1 day are reminded to shareholders (`approve.waiting_days`).
- Before Confirm on an upload, the check screen shows which approval rule each new entry will fall under.

### 3.4 Flags and oversight
- An entry that is final for a manager can be **flagged for a shareholder** with a reason. It appears in the shareholders' "Waiting for you" and notifications. When a shareholder marks it looked at, the manager is told. Nothing about the entry changes.
- Every evening, shareholders get what managers made final that day, as part of the daily warnings email and notifications. The Dashboard shows today's and yesterday's.
- **Payroll adjustments, salary changes by a manager, approving a staff member's leaving, and confirming the settlement** keep their own approval steps.

### 3.5 Once decided
- When one approver decides an entry (approve, send back or reject), it leaves every other approver's list, and their notifications are closed ("Done: approved by X").
- A second decision is refused, saying who decided it and when ("Already approved by Karim at 2:05 pm").

---

## 4. Records, corrections, audit and locks

### 4.1 Nothing is erased
- **Money and stock records are append-only.**
  - A correction makes a new record that replaces the earlier one, and cancels the earlier one with a reason.
  - A cancellation needs a reason.
  - Cancelled records stay in the data for the record, but never count in any figure.
  - Someone whose entry is cancelled by another person is told why.
- Approved records are cancelled with a reason, never erased.
- HR records are never deleted: they are archived, replaced by a new version (documents, job descriptions), or voided by a correction (attendance).
- **Setup items** (accounts, categories, contacts, suppliers, items and other lists) are made inactive when no longer used, so old entries still show their names. A shareholder can delete a setup item that has no records attached; the deletion is logged.
- A correction keeps its documents.

### 4.2 Conflicts
- Every editable record has a version number. Editing something that someone else changed since it was opened is refused: "changed by someone else, reload".
- Money and stock records can't be edited, only corrected. Correcting a record that was already corrected or cancelled is refused, saying who changed it and when. It never creates a second replacement.

### 4.3 Activity log
- Every change is logged: who, when, the action, the table, the record, the fields before and after, the reason, and the request id.
- Sign-ins, failed sign-ins, overrides and every opening of a sensitive record or file (NID, payslips, sensitive documents, customer files) are logged too.
- Password hashes and secrets are masked in the log.
- Entries older than 2 years (`audit.archive_years`) are moved once a month into a compressed file in Drive. The file is read back and checked before the rows are removed. Archived activity can still be opened and searched (Activity log → Archived).
- **A closed year's activity leaves with it** (owner's choice, 8 Dec 2026; this replaces "kept for ever in the live sheet"): when a year is archived (23.4), the activity logged before that year ended moves into the year's archive spreadsheet and Excel, and into an archive file of its own listed under Activity log → Archived, where it is searched like the 2-year archive.

### 4.4 The accounting month and the month lock
- The accounting month runs **from the 11th to the 10th** (`accounting.month_start_day` = 11; any day 1–28; 1 is the calendar month).
- **A month is named by the month it starts in.** For example, 11 Nov – 10 Dec is "November 2026".
- **Changing the start day** (owner's choice, 2 Dec 2026): with no month closed and no payslip issued, every month follows the new day. Otherwise the new day counts only after the last closed month (or issued payslip): the month after it keeps its old start and runs to the day before the next month's new start, so it is shorter or longer and no day falls in two months or none (from the 11th to the 1st: 11–30 Nov, then 1–31 Dec; from the 1st to the 11th: 1 Nov–10 Dec, then 11 Dec–10 Jan). The screen names that month and its dates before the change is saved.
- **One month lock across the whole app**: money, books, café (counts, orders, batches), HR (attendance corrections, leave, payroll, rota) and tasks.
- A month is closed only through Month closing (section 7.3). Nothing can be entered, corrected or cancelled in a closed month.
- Only an owner can reopen a month, only the latest closed month, only with a reason, and after entering their password again.
- A **closed day** (section 7.2) is locked for managers and staff; a shareholder can still change it and can reopen it with a reason.

---

## 5. Home, Dashboard, notifications and tasks

### 5.1 Home
Home is the first page after sign-in. It is the person's day, by role (owner's choice, 2 Dec 2026). There is no greeting, no Stars card, no "usual places" and no wall of shortcuts: the menu and + take their place. A block shows only when the person may see what is in it and it has something to show.

**For everyone, at the very top: announcements** (owner's choice, 3 Dec 2026). Each announcement the person has not read, or still has to acknowledge, is a small card: its title, date and first two lines, with "Read more" opening the whole text in place. Opening it marks it read; when it asks for it, the opened card has the button "I have read and understood this". Read announcements leave Home and stay under Announcements; one kept on Home until a date stays as a single line. At most three cards show (two above a punch card), then a line to all of them. On a small phone, when the cards would push the punch card off the first screen, only the newest is a card and the rest are one line ("2 more announcements").

**Then, for anyone with a staff record (managers, staff): the punch card.** Its buttons are the first on the page.
- **Two buttons that switch** (owner's request, 3 Dec 2026): the first is **Punch in** until the person is in, then **Punch out**; the second is **Take a break**, and **Back from break** while on one. The next sensible one is filled: Punch in; then Take a break while the shift runs and no break was taken, else Punch out; on a break, Back from break. Take a break is greyed until the person is in. After punching out, Punch in is an ordinary button again.
- Punching out before the shift's end asks "Punch out now? Your shift ends at 6:00 pm." After the end it does not ask.
- The card says what happened and since when ("In since 10:02 am", "On a break since 1:15 pm").
- Under the buttons: today's shift and tomorrow's, "Working with you today" with the names of those on the rota today, and, for a day in the last seven with a punch in and no punch out, a line with **Fix** that opens the correction form for that day.
- For a manager who is in and not on a break the card is one thin line with small buttons.
- It works offline as before: the punch is kept on the phone with the time it was pressed, the card moves on and says "Saved on this phone, will be sent".
- Each person can take the punch card off their Home (`attendance.home_controls`).

**A shareholder** then sees, in this order:
1. **The shop now:** today's sales (against the same weekday last week) · cash on hand · the month so far with its dates written out ("11 Nov to 10 Dec") · profit (or loss) so far this month · what we owe, salaries included, with its parts under it (vendors and publishers, salaries not yet paid, staff food allowance, approved expense claims, shareholders), each part a small line that opens To pay at that kind. What we owe is To pay's own total for the same person, from the same list, so the two always match (owner's choice, 3 Dec 2026). Each figure opens what is behind it; "All figures" opens the Dashboard. The figures are the Dashboard's and the monthly report's own: profit so far is the monthly report's profit for the open month.
2. **How today is running:** who is in (with who is late, on a break, absent or not in yet) · last night: closed or not, the drawer right, short or over · today so far: shift entered, café counted, day closed · warnings (the nightly check's findings, overdue salaries, profit shares, publishers and vendors, suppliers over their credit limit, probations to decide, what to order today) · today's events and space bookings.
3. **Your work today:** "Waiting for you", grouped by kind, the kinds of one part of the app together in the order of the type buttons (owner's choice, 8 Dec 2026): money entries, expense claims, café supply orders, deliveries, attendance, leave, rota, detail changes, salary changes, hiring, reviews, event payments, emails to customers, tasks to check, stock changes; each group with its count and its first five. A money entry opens in place with its note and bill photo, and is approved, corrected or cancelled there; the other kinds open their page. Then, when there are any: salaries to pay, bills falling due in the next 7 days, and a month ready to close.
4. **Tasks.**

**A manager:** the punch card → **How today is running** (what she may see: no cash, sales or profit figure, and the drawer only as right, short or over) → **Today's work:** Papers to check → Café count → Daily shift → Close the day, each line with its state and one button, without the lines she may not do → **Waiting for you** (her kinds), and "your entries waiting for a shareholder" → **Tasks**.

**A staff member:** the punch card → **Tasks** → what is new → his star (place and points) and leave left. Staff see no money.

**Tasks are on everyone's Home, always** (owner's choice, 3 Dec 2026), for anyone who may open Tasks: the person's own open tasks for today and overdue, each with its one button (a task that needs a photo or has a checklist says so on the row), or "No open tasks today.". Only the five most urgent show (overdue first, then by priority), then a line "N more ›" that opens Tasks; the task lines keep their look (owner's choice, 8 Dec 2026); and, for those who see everyone's tasks, how many are open in the shop today, overdue and waiting for a check.

**Also on Home:**
- **New for you:** at most the three newest unread notifications, a line each, with "See all" to Notifications (owner's choice, 2 Dec 2026: reminder cards no longer pile up on Home), and job descriptions and procedures still to acknowledge.
- "Saved on this phone" when entries wait to be sent.
- "Getting started: n steps left", for shareholders until done.

Each person can hide "New for you", "Waiting for you" and the Getting started line in My settings (`home.hidden`), and choose their colour and reminders there. Tasks and announcements cannot be hidden.

### 5.2 Dashboard (owners and managers)
- **Not in the menu** (owner's choice, 2 Dec 2026): the page keeps its address (`#/dashboard`) and is found by name in Search. A shareholder's Home opens it as "All figures".
- **What needs doing now**, most urgent first, each with who it waits on:
  - approvals and flags;
  - missing daily shifts and days not closed;
  - cash shortfalls;
  - overdue payments and tasks;
  - café items to order or expiring;
  - low book stock;
  - incomplete punches.
- **Sales:** sales so far against the same day last month, today's takings against the same weekday last week, and the projected month.
- **Takings:** daily takings split into books and café, and the usual takings by weekday.
- **Money:** where the money went, money on hand, what is owed, and **cash ahead**: money on hand against what falls due in the next 14 days (salaries, profit shares, suppliers by schedule), with a warning if short.
- **People and work:** staff today and tomorrow; tasks; café stock; best-selling books.
- **The nightly check card**, with "Check now".
- **What managers made final** today and yesterday.
- Every chart has "Show as a table". Every figure opens the report or list behind it.
- The figures are the same as the reports, worked out by the same calculations. Money figures need the Accounts reports permission.

### 5.3 Today's team
Shows who is working, late, on a break, on leave or absent, today's checklists, and the tasks waiting to be checked. It is not in the menu (owner's choice, 2 Dec 2026): it opens from a link at the top of Staff → Attendance, and is found by name.

### 5.4 Notifications
- **One notification system** for the whole app. Each notification has a priority, a part of the app, read or unread, and a key that stops duplicates: the same notification raised again while still unread replaces the one there (new words and time) instead of adding another, and a daily reminder replaces yesterday's unread one (owner's choice, 2 Dec 2026). A bell on the top bar shows the unread count.
- Tapping a notification opens the exact record.
- **What people are told about**, among others:
  - an entry waiting for them, or a flag;
  - their entry cancelled by someone else (with the reason), or sent back;
  - their task moved to an earlier day (the doer and the giver), sent back, or due soon or overdue;
  - an owner's own task done (the owner who gave it);
  - their leave or rota request decided; their contact-detail change decided;
  - their payslip issued, and their salary paid;
  - a delivery's payment they may make (when the person receiving couldn't);
  - a customer order (owner's choice, 2 Dec 2026) arrived (the person who took it).
- **History**: 12 months, newest first, grouped by day. Search by any word, filter by part of the app (Tasks, Money, Books, Café, Events, Staff, System), show only unread. An event payment to verify, a refund asked and an email to customers waiting are under Events (owner's choice, 8 Dec 2026). "Load more" brings older ones. "Mark all read" clears the bell. Each can also be dismissed.
- **Personal preferences** (My settings): mute kinds of notification (`notify.muted`: Money, Books, Café, Staff, Tasks, Events, in the order of the Notifications page's types (owner's choice, 8 Dec 2026); approvals and urgent alerts always arrive); how many hours before a task's due time to remind (`tasks.remind_hours`, 24); email on or off and the address (`notify.email_enabled`, `notify.email`).
- **The owner alert address** receives urgent system alerts: a failed backup or restore test, an override (`notify.owner_email`).
- **The shareholders' daily warnings email** goes to each shareholder with email on, the set minutes after the shop closes (60, `notify.after_close_min`), only on days with something to say, in their own language. It lists: money overdue (salaries, profit shares, supplier payments); what waits for their approval; the day's shift missing or the day not closed; the drawer short or over; and what managers made final that day.
- **The weekly owner digest**, Saturday morning: last week's sales, profit so far, cash, what is owed, top books and café waste, by email and in notifications.
- Notifications are in the app and by email only. There are no phone push notifications.
- **By email:** someone with email on gets one email an hour of their new notifications that are still unread.
- **Approvals are worked out from the records** by the ladder: a notification is made when an entry starts waiting for someone, and closed as soon as anyone decides it.

### 5.5 Tasks
**One task system** across the whole app.

**Giving tasks**
- A task can go to a person, a role, a position or a team, owners included. For a role, position or team it is either one shared task anyone of them may do (it becomes theirs when done) or a copy for each person.
- Any owner or manager can give a task to anyone, including owners and themselves. Staff can't give tasks. Only an owner gives a task to an owner.
- A task can happen once or repeat:
  - daily; every N days; weekdays (the shop's working days); weekly on chosen days; every N weeks; fortnightly;
  - monthly on a day (days 29–31 move to the month's last day), every N months, the last day of the month;
  - specific dates.
- A repeating task has start and end dates, and can be paused or ended. Changing its person moves its open coming tasks.
- Each task has a category, a priority (low, normal, high, urgent), a due date and time, a status, details, a checklist, comments and links to records. Duplicates are prevented.
- **Categories** (a list in Setup; S3): checklists such as Opening, Closing and Food safety, and tasks such as General, Events and Accounts.
- **Checklists inside a task:** each item is a tick, a number (with limits), words or a photo; some are required.
- **Evidence:** a task can require a photo before, a photo after, or a note. A photo is made smaller on the phone before it is sent: about 1,600 px on the long side, JPEG at 0.8, kept the right way up (owner's choice, 8 Dec 2026).
- **Taking photos:** on a phone the photo button opens the camera (a saved picture can be chosen instead). Each photo is made smaller and sent as soon as it is taken. Before, after and each photo checklist item take up to 5 photos; any can be removed until Done. Done is refused until every required photo is there.
- **Instructions with a picture:** whoever gives a task (or a repeating task, copied to each task it makes) can attach up to 3 photos or files showing what to do, for example how the coffee bar should look at closing. The doer opens them from the task ("How it should look").
- Tasks are made 1 day ahead (`tasks.days_ahead`), only on days the person is meant to work.

**Who sees what**
- Owners see everyone's tasks.
- Managers see their own tasks, the tasks they gave, and tasks held by other managers or staff.
- Staff see only their own.
- This is enforced in lists, task pages, comments, reassigning, the Dashboard, Day closing and the tasks report.

**Reassigning:** owners and managers reassign from the task itself, choosing the person and optionally why.

**Reminders:** a reminder before the due time (each person's hours), and an alert to the doer and the giver when it becomes overdue.

**Doing and checking**
- The person can press **Start**: the task shows "In progress" with who and when, and a shared task can't then be started by someone else. Starting is optional. A task done on its own screen has no Start button: opening that screen from the task starts it (owner's request, 2 Dec 2026).
- The person presses **Done** (after the checklist and evidence the task asks for), or "Can't do it" with a reason, and can comment. Start, Done and comments work offline.
- **Whether a task needs checking** is set on each task and repeating task ("Needs checking"); new ones start with it on (`tasks.check_default`, on). A task without it is complete when marked done.
- Every completed task that needs checking waits to be checked, one at a time, by someone more senior than the person who did it, never by themselves. The checker must have the "check tasks" permission, have given the task, or supervise it. The giver (or supervisor) is asked first; Home shows it to everyone who may check it.
- **Before deciding, the checker sees everything the doer gave:** the photos (tap to enlarge), the checklist answers, the note and any linked record. The doer, and anyone who may see the task, can view them too.
- The checker approves it or sends it back with a note (the doer is told). Once checked, it leaves everyone else's list.
- An owner's own tasks need no checking: complete when marked done, and the owner who gave the task is told.
- Daily checklists are tasks too, so each completed checklist is checked.

**Forms inside tasks**
- A task can carry a form: an expense, a vendor or publisher payment, a vendor purchase or delivery, a utility bill, the daily shift, the café count, a café supply order, an order to a publisher, a stock count, Day closing, Month closing, or printing a report.
- The form opens from inside the task and saves into the main records, so nothing is typed twice. The task is tied to that exact record and shows ✓.
- The task can't be marked done until its record exists, and, for payments, deliveries and bills, its receipt or bill is attached (it is filed on the money entry too).
- A manager can let it be done without the form by giving a reason, which is logged.
- A printing task opens the report; it is done once the report is printed or saved as PDF from it.

**Dates and holidays**
- A task for one person that falls on their day off, leave or a closed public holiday moves to the nearest earlier working day. Both dates are kept, and both the person and the giver are told.
- If there is no earlier working day, the task is flagged for management.
- This is checked when leave is approved and again every hour, so rota changes and holidays added later are caught.
- A repeating task is skipped on days off, leave and closed holidays.
- When a person leaves, their tasks are handed over one by one (section 16.12).

**Routine tasks made at the first setup** are in S3.

---
## 6. Money (accounts)

### 6.1 Money accounts
- The account kinds are the cash drawer, bKash, Nagad, bank, and "Cash with …" (the shop's money a shareholder holds, naming that shareholder). There is **exactly one cash drawer**.
- The first setup creates the Cash drawer, bKash and Bank, plus one "Cash with …" account for each shareholder (S3).
- Each account has an opening balance as at the evening before the start date (section 28).
- **Balance** = the opening balance plus the effect of every entry. The daily shift books any short or over to the drawer, so after each shift the drawer holds exactly what was counted.
- The balance of a "Cash with …" account counts as owed to the business by that shareholder.

### 6.2 Money in & out: one screen
"What is this?" picks the kind, and the form changes to fit:

| Group | Kinds |
|---|---|
| Money | Expense, Other income, Transfer, Due taken, Due collected *(order, and the three shareholder-loan kinds moved to Shareholders: owner's choice, 8 Dec 2026)* |
| Vendors | Purchase on credit, Purchase paid on the spot, Payment to vendor, Credit note / goods returned |
| Publishers | Payment to publisher, Bought with cash, Refund from publisher, Advance written off |
| Staff pay | Salary paid (for a month), Food allowance paid, Bonus paid, Salary adjustment (+ bonus / − cut), Advance given (with an optional instalment), Salary deduction |
| Shareholders | Owner salary paid, Profit share paid, Owner withdrawal, Loan to shareholder, Loan from shareholder, Loan repayment, Advance given, Salary deduction |

- All kinds are kept in one money ledger; each kind's effect on accounts, dues, loans, pay accounts and what suppliers are owed is defined once (6.3) and used by every calculation and report.
- **Publisher and vendor payments are never Expenses.** Book cost is counted as copies sell (or arrive, by the publisher's setting); a vendor's cost is counted when the goods arrive. A payment only pays off what is owed. Entered as an Expense, the cost would count twice.
- To pay, Vendors & publishers and Shareholders are **views**: balances, statements and lists. Their Pay buttons open the small pay form over the page (6.9), which saves the same money entry this screen would; anything else they offer opens this screen with the kind chosen and the figures filled in.
- **After saving** (owner's choice, 2 Dec 2026): the person goes back to the page the form was opened from, with a message saying what happened (Saved, Waiting for a shareholder, or Saved on this phone). Opened from the menu or from a link outside the app, it goes to Money in & out; opened from a task, to where the task was opened. This replaces "saving always lands on the Money list".
- **"For event"** (owner's choice, 2 Dec 2026): a cost (an Expense, a vendor's Purchase on credit or Purchase paid on the spot) or an Other income may name one of the shop's own events: one optional line, the last on the form. It offers the events from 60 days back onward, the nearest day first; an entry being corrected keeps offering its event even when that is older. The server checks that the event exists; other kinds never keep one. The entry shows its event, and is found by the event's title in the money list and in Search. A correction keeps the event unless it is taken off. The entries a registration makes (its payment, its refund) name their event themselves. The small pay forms (To pay, claims) don't offer it. Entries from before this have no event.
- Everyone with money access sees every kind except staff pay and owner pay. A kind outside a person's permissions says "sent for approval" and is saved as a request (section 3.3).
- **Smart defaults:** the form remembers each person's usual account and vendor for each kind and category, from their own entries of the last 180 days (for example Rafi's milk bill opens with "Milk" and "Cash drawer"); a value filled in this way changes with the category, one the person chose stays. Under "What is this?" a small "Repeat last" button, with the last entry's category and amount beside it, fills in the person's last entry of that kind (category, amount, account, vendor and note), dated today (owner's choice, 8 Dec 2026).
- **Bulk entry:** "Several expenses" (beside New entry) opens one table with a line per expense: date, category, amount, the account it was paid from and a note, with lines added and removed. One Save sends each line as its own entry, through the same checks, warnings and approvals; saved lines leave the table and a line that is not saved stays with the reason under its field (owner's choice, 8 Dec 2026).
- **A bill photo first:** "Take photo" on the form reads the bill and fills the amount, date and vendor for the person to check.
- A bill photo or memo can be attached with Take photo or Choose file.
- **Unusual amounts** are warned: an amount far from the usual for that category, vendor or kind (for example milk Tk 9,000 when it is usually Tk 900), or a date far in the past or future.
- Field errors are shown beside each field. When saving fails, the message stays and the form stays filled.

### 6.3 Effect of each kind
| Kind | Effect |
|---|---|
| Expense, Salary paid, Food allowance paid, Bonus paid, Advance given, Owner withdrawal, Loan to shareholder, Owner salary paid, Profit share paid, Purchase paid on the spot, Payment to vendor, Payment to publisher, Bought with cash | Money out |
| Other income, Due collected, Loan from shareholder, Refund from publisher | Money in |
| Transfer | Out of one account, into the other |
| Loan repayment | In, if a shareholder repays the shop; out, if the shop repays a shareholder |
| Due taken, Salary deduction, Salary adjustment, Purchase on credit, Credit note, Advance written off | No cash movement (they change what someone owes) |
| Daily shift | Cash sales into the drawer, less cash handed over, plus any short/over; bKash and card sales into their accounts; cash handed over into the account it went to |

### 6.4 Expenses
- **Categories** are made at the first setup (S3) and edited in Accounts setup. A category can also be typed as a new one in the expense form by someone with the Accounts setup permission (others ask).
- A name close to an existing one ("Utility" while "Utilities" exists, plurals included) offers "Use it", and the server treats them as the same unless confirmed.
- **Category settings.** Each category belongs to an area (books, café or shared), used for profit by area. It can be ticked "always needs a shareholder".
- **Utility bills.** Tick "This is a utility bill" on an expense to record the utility, the bill period, the units used (kWh, m³), the bill amount, late fee, due date and meter reading. They are also read from uploaded utility bills. The Utility bills report shows units, cost, cost per unit and % change, month by month.
- **Recurring expenses** (Accounts setup): name, category, account, amount and day of the month. On the day, a reminder task opens the expense filled in; a person saves it.
- **Expense claims.** A staff member who paid for something themselves claims it with the receipt; a manager or shareholder approves it (by the ladder); an expense pays it back and marks the claim paid.

### 6.5 Dues
- **Due taken:** someone took goods or money on credit. It can be a staff member, an owner, or another person from the dues list (with their opening due).
- **Due collected:** they paid it back.
- **Recovery:**
  - a staff member's dues and advances can be deducted from salary, fully or partly;
  - an owner's dues are set against what the business owes him.
- **Dues in the daily shift** are recorded by person and linked to that shift.

### 6.6 Loans with shareholders
- Each loan has a number (L001 …), a shareholder, a direction (lent to the business, or taken from it), a yearly interest rate, an opening date and a status. Loan entries name the loan.
- **Interest** is worked out day by day: each day's balance × the yearly rate ÷ 365.
  - Loan **taken** by a shareholder: interest is charged to him and counts as business income.
  - Loan **given** by a shareholder: interest is owed to him, counts as a business cost, is due like his salary (6.10) and paid like his other dues.
- Loan lines without a loan are listed for fixing (Shareholders page and the data check).
- **Open loans at the start date** are entered as loans on that date, and the account's opening balance is adjusted by the same amount, so the cash is not counted twice.

### 6.7 Staff pay
- **Salaries come from payroll** (section 16.6). There is one calculation, and each payment is recorded once, on the money screen.
- **Part months** (joining, leaving, a change mid-month) are paid by days.
- **Advances.** One advance balance per person, repaid in instalments where set; when paying a salary, the instalment due is suggested as a deduction and can be changed. A deduction can't be more than the advance still owed.
- **Unpaid leave and absence.** The cut is chosen per person on each payslip.
- **Unpaid salary** stays owed until paid. It is overdue 7 days after its month ends (`payroll.overdue_days`), issued or not.
- **Payslip first** (owner's choice, 3 Dec 2026): a salary can be paid only when that person's payslip for that month is issued, overdue or not. The server refuses the payment wherever it comes from (the pay form, the money screen, an uploaded paper, an entry kept on a phone when it is sent): "Issue Sumi's payslip for 2026-11 first." A salary paid before this rule stays as it is, and may still be corrected. A leaver's final pay follows the final settlement, which is confirmed only once every payslip up to the last day is issued (16.11, step 2).
- **Settling payments.** A payment that names its month settles that month first. The rest settles the oldest open item.
- **Opening amounts.** What the shop owed each person, and their advance, as at the start (Salaries & payslips → openings; the name is the owner's choice, 2 Dec 2026). An opening advance is recovered like any advance.
- **Bonus paid** is handed over at once and isn't on the payslip. **Salary adjustment** (+ or −) is added to what is owed and paid with the salary.

### 6.8 Food allowance
- **Rates** are dated: a rate a day from each date (Tk 100 to start). A person's own rate, set on their salary from a date, overrides the standard rate. A new rate never changes earlier days.
- **Rule** (`food.unpaid_rule`): every calendar day employed (starting value); not on unpaid-leave days; not on unpaid-leave days or days absent without leave; or only the days the person punched in.
- **Weeks** start on Saturday (`food.week_starts`); the allowance is shown and paid by week.
- **Settling payments.** Payments settle the oldest week first, or the week a payment names. Money paid ahead covers the next days, and the app shows "paid up to" a date.

### 6.9 Pay screens
- **To pay** (owner's choice, 2 Dec 2026; it replaces "Pay staff" and "Vendor bills") is one list of what the shop owes that the person may pay, each kind for those who hold its permission: staff salaries and staff food allowance (staff pay), vendors' bills one line a bill (paying vendors), publishers one line each (paying publishers), approved expense claims (entering expenses, for the staff below them), and each shareholder's unpaid salary and profit share (shareholder pay). Entering expenses opens To pay as well (owner's choice, 3 Dec 2026): a manager, who holds it and no pay permission, sees the approved expense claims and nothing else: no other line, tab or amount in the total. Her payments wait for a shareholder where they did before. Someone with none of these permissions has no To pay.
  - **Each line:** who, what for (the month, the bill and its date, the claim), when it is due, how much is owed, and **Pay**. Overdue lines are marked and come first; then by the day due; lines with no day last.
  - **The total** at the top: "Tk X to pay, Tk Y of it overdue", for everything the person may pay.
  - **The "who" filter:** All · Vendors · Publishers · Staff salaries · Staff food allowance · Expense claims · Event refunds · Shareholders, the order of Home's "What we owe" (owner's choice, 8 Dec 2026), showing only the person's kinds. The choice is kept in the address (`#/pay?who=salary`; several are written `who=vendor,publisher`), so Home's "Salaries to pay" and "Bills due" lines open the list already filtered.
  - **Every figure is its own page's**, never worked out a second time: a salary is what Salaries & payslips has left to pay, a bill what the vendor's statement has left on it, a publisher what Vendors & publishers shows as owed, a shareholder's line the item on Shareholders.
  - **A salary without its payslip** can't be paid: its line says "Payslip not issued yet" with a link to Salaries & payslips for those who may open it, and shows no amount; it is not in the total, because the amount is settled only when the payslip is issued (the unpaid days cut are chosen then). This is so for this month's salary and for an overdue one of an earlier month alike (owner's choice, 3 Dec 2026): the overdue one is still marked overdue and still comes first.
- **The pay form** opens over the page, filled in: who and what for, what is owed now, the amount (what is owed; less pays a part and leaves the rest on the list; an expense claim is always paid whole), the account it is paid from (the one the person last paid from on this phone), the date (today), a note, and the kind's own field (the bill a vendor payment pays; the day a publisher payment settles sales up to, suggested as on the money screen). It says before saving whether the entry will be final or wait for a shareholder, exactly as the money screen does, and saves the same money entry, so approvals, duplicate warnings, the month lock and offline saving are the same.
  - **After saving** the form closes and the person is still on the list, at the same place; the line has gone or shows what is left; a message says "Paid Tk X to Y", or "Waiting for a shareholder" when the entry needs one. Paid without a connection, the line says "Saved on this phone" until the entry is sent.
  - **An account taken below zero** (owner's choice, 2 Dec 2026): when the payment would leave the paying account below zero, the form says so ("Cash drawer will go below zero: −Tk 1,250") and asks once more on saving. It does not stop the payment. Only someone who sees account balances gets the warning.
  - **The same form opens from** Salaries & payslips (a payslip's Pay, food allowance, an advance, an instalment), Vendors & publishers (Pay), Expense claims (Pay), Shareholders (Pay on an unpaid salary or profit share) and a leaving staff member's settlement, each staying on its own page.
- **Shareholders** shows the same for owner salary, profit share and interest.
- **Vendors & publishers** shows what each is owed and each vendor's bills, with Pay.

### 6.10 What is owed, and when it is overdue
- **Kinds owed to staff and owners:** staff salary and food allowance; owner salary, loan interest owed to a shareholder, profit share; an opening balance; a share buyout.
- Each item is due a set number of days after its month ends (7, `payroll.overdue_days`); profit shares and interest are due once their month is closed and those days have passed.
- **Status of each item:** Paid, Pending, Partially paid, or Overdue (with days late and the amount left).
- **Month reconciliation** (the payables report): owed at start + new amounts owed − payments − other = owed at end, for every person and supplier, each side worked out on its own so a line that doesn't add up is named.

### 6.11 Profit
Monthly profit is worked out as:

> net sales + other income + loan interest charged to shareholders
> − (expenses + vendor costs + book cost)
> − staff salaries (payslips) − food allowance − bonuses and salary adjustments
> − owner salaries − loan interest owed to shareholders
> + the daily shifts' short/over

- **Staff salaries** leave out owners (they have no staff pay).
- **Book cost** = the cost of copies sold, damaged or lost (not those returned to publishers), at each title's cost (10.1), plus publisher advances written off.
- **Vendor cost** is counted when the goods arrive: purchases on credit and paid on the spot, less credit notes.
- **A loss is carried forward.** Later profits make it up before anything is shared out.
- **Profit by area** (in the monthly report): books' and café's own sales, own costs and profit, then shared income and costs, adding up to the month's profit. Shared costs are not split.
  - An area's own: its sales (the shift's books sales; the rest is café); expenses in categories of that area; vendor bills from vendors marked with that area; for books, the book cost.
  - Shared: other income, interest and the drawer's short/over; shared expenses and unmarked vendors; salaries, food allowance, bonuses, owner salaries and interest owed.
  - **Break-even:** the sales each area needs to cover its own costs and a share of the shared costs (shared by sales, for break-even only).

### 6.12 Transfers between Biblion's own accounts
- A transfer moves money between two of Biblion's accounts. It is not income or an expense.
- A bKash cash out, cash in, and a bKash-to-bank move are transfers.
- bKash's charge can be recorded as its own expense.

### 6.13 Duplicate and wrong-total guards
These run on the server before saving. The same duplicate service is used for typed entries, uploads, Loyverse imports, statement matching, offline entries when they are sent, and the nightly check. Each guard warns or blocks:

| Guard | When it fires | What happens |
|---|---|---|
| A | Same kind, same party or category, same amount, within 7 days | Warn; saving needs a reason |
| B | An expense that matches a vendor bill within 7 days, or names a vendor | Warn, with "Make it a vendor entry" |
| C | An expense that names a publisher | Warn, with "Make it a publisher payment" |
| D | The same vendor bill number for the same vendor (case, spaces and punctuation ignored: "MV-7", "mv 7", "MV/7") | **Blocked**, with a link to the earlier entry |
| D2 | The same bKash TrxID | **Blocked**, offering to attach to the earlier entry |
| E | A Loyverse upload for a title and day that already has typed sales | The upload replaces them; after the person confirms, the typed sales are cancelled with the reason |
| E2 | Typing sales for a day already uploaded from Loyverse | Needs a reason; the lines are flagged to the shareholders |
| F | A due already in a daily shift, and a separate "Due taken" for the same due (either order) | Warn, with a reason |
| G | An amount equal to an open expense claim | Offer to link it to the claim; a claim already paid: warn |
| H | A paper for the same party and amount was uploaded but not entered | Offer to open the upload |
| I | An expense and an income of the same amount on the same day in two of Biblion's accounts, or an expense that mentions bKash, bank, cash out or deposit | Warn, with "Make it a transfer", which cancels the paired entry |

- **The prompt** shows each warning, the earlier entries (each a link), a button for each fix, and a required reason.
- **Switching kind** carries the figures over to the new kind.
- **Saved past a warning:** waits for a shareholder, with the reason shown.
- **No way round it.** Nothing sent from a browser can skip a check.

### 6.14 Matching a bank, bKash or Nagad statement
1. Choose the account, then the statement: several photos, a PDF, or the CSV or Excel download.
2. The lines are read: CSV and Excel by their columns; photos and PDFs by Google's text reading. The sign comes from the change in balance, otherwise from the words; a line whose sign is still unsure is marked "Check in or out". Gemini is used only when the reading gives fewer than 2 lines or more than a third are unsure, only with a key and the reading setting allowing it, and only when the person presses "Read with Gemini" and agrees each time; each use is in the activity log and its lines replace that file's (owner's choice, 8 Dec 2026). Reading saves nothing.
3. The person checks and edits every line (money out has a minus), and can add or remove lines.
4. **Match with the app** shows three lists: matched, on the statement but not in the app, in the app but not on the statement.
5. The person ticks the missing lines and chooses what each is (expense with its category, other income, a move to or from another account with that account, or something else, which opens the money form filled in). "Add the ticked lines" saves each as its own entry under the normal checks, approval rules and month lock, then matches again (owner's choice, 8 Dec 2026).

An uploaded account statement opens here automatically.

### 6.15 Nightly check
- Runs once a night, between 01:00 and 06:00. It looks for: possible duplicates over the last 60 days; balances below zero; typed sales on days already uploaded from Loyverse; the data check; entries waiting more than a day.
- Shareholders are notified only when something is found.
- The Dashboard card shows the last result, with "Check now".

### 6.16 Data check
Accounts → Data check finds broken links (for example a payment naming a missing loan), mismatched figures (for example stock that doesn't add up from its movements) and missing pieces (for example a delivery without its stock lines). It is also a step of Month closing.

---

## 7. Daily shift, day closing and month closing

### 7.1 Daily shift
- **One per date.** A second one for the same date is refused.
- **What is recorded:**
  - net sales;
  - books sales: filled from that day's book sale entries (Loyverse upload or typed), or typed if they aren't entered yet; café sales = net sales − books sales;
  - the cash, bKash, card and due split, which must add up to net sales (the screen shows the difference);
  - dues by person;
  - cash counted, **by notes and coins** (how many 1000, 500, 200, 100, 50, 20, 10, 5, 2, 1), added up by the app;
  - cash handed over, and to which account (a shareholder's "Cash with …" or another);
  - the accounts bKash and card sales went to.
- **The drawer's expected cash** = the drawer's balance before the shift + cash sales + other cash in − cash paid out, from the entries of the day.
- **Short / over** is measured against the app's own expected cash. Loyverse's expected cash, and the gap between the two, are shown beside it. Short/over counts in profit.
- **Filling from Loyverse:** from the printed shift slip (photo or PDF) or from Loyverse's CSV reports (shifts, sales summary, sales by payment type, sales by category). The app fills net sales, cash, bKash, card, due, expected cash and cash counted, checks the slip's own sums (payment types add up to net sales; the drawer figures add up), and says if a figure looks misread. The person adds who took on due and the cash handed over. The slip is kept with that day's entry. The CSV reports of one day go together whichever is uploaded first: the shift report gives the drawer figures, the sales summary the day's sales, and the payment types the cash, bKash and card split (its day taken from the file name, or from the day's other reports); where two give a figure, the shift report's is used, then the summary's. Payment types that are not cash, bKash, card or due are listed for the person to place. Each report is filed on the shift when it is saved (owner's choice, 8 Dec 2026).
- **Approval:** final for a manager only when the drawer balances (section 3.3).
- **Offline:** the daily shift can be saved offline. When it is sent, a shift already entered for that date is caught and shown to the person.

### 7.2 Day closing
- **The end of the day in one screen:** a guided screen for the manager at night: the daily shift, the cash count by notes, the bKash and bank balances, then the closing checklist and "Close the day".
- **Balances:** at closing the person types the balance the bKash app and the bank show; any difference from the app's figure is flagged.
- **Steps.** Which steps must be done is a setting (`closing.day_steps`): daily shift, cash count, café count, deliveries, tasks. Other steps are shown as warnings: entries from the day still waiting, items unsent on this phone. The checklist runs in the order of a manager's "Today's work" (owner's choice, 8 Dec 2026): café count, daily shift, cash counted, deliveries, tasks, entries still waiting.
- Each step shows its live status, with "Open" to fix it.
- A manager may close without a required step by giving a reason, which is kept on the closing and logged.
- Steps the app can't see for itself (deliveries entered; at month end the reviews) are ticked by hand, recording who and when. Getting started and onboarding are ticked the same way.
- A closed day is locked for managers and staff. A shareholder can reopen it with a reason.
- Day closing can be a daily task with the form inside.

### 7.3 Month closing
- Runs once the month has ended, for that month. The steps (`closing.month_steps`) are:
  - every day closed;
  - salaries paid or noted;
  - vendor balances reviewed, publisher balances reviewed;
  - café stock valued;
  - utility bills entered;
  - the month-end reports;
  - the data check clean.
- Shares must add up to 100% for the month, and months close in order.
- Only owners may close a month, and may go ahead without a step by giving a reason, which is kept.
- **Closing** keeps the month's figures as they were, locks the month everywhere (section 4.4), and saves the month-end reports as PDF and Excel in Drive (Monthly reports, by year): the monthly accounts, shareholders, salary, and salaries & payslips reports (the last named by the owner's choice, 2 Dec 2026). They are listed on the closing and emailed to shareholders who have an email address set. The files are made before the month closes, so a failure closes nothing.
- Profit shares are **provisional** until the month is closed, and final after.
- Reopening: only the latest closed month, by an owner, with a reason and their password.
- Month closing can be a task with the form inside.

---

## 8. Shareholders

### 8.1 Setup and pay
- **Shareholders** (made at the first setup, editable):
  - Mizanul Islam Nasim (Nasim) 46%;
  - Mushfiqul Karim (Mushfiq) 44%;
  - Shourov Kabir (Shourov) 10%;
  - each with an owner salary of Tk 10,000 a month.
- **Per shareholder:** full name and short name, phone, status, share (by date, 8.2), monthly owner salary and its "salary from" date, and opening figures: what the business owed him and what he owed it, as at the start. The shop's cash he held at the start is the opening balance of his "Cash with …" account.
- **Owner salary** counts from its "salary from" date; a part month (starting or leaving) is paid by days. It is owed for each closed month.
- **Profit share** = his share × the profit that can be shared out (after losses are made up).
- **What the business owes him** (oldest first): opening balance, owner salary, interest on his loans to the business, profit share, any buyout; less owner salary paid, profit share paid and withdrawals.
- **What he owes the business:** his opening amount, the shop's cash he holds ("Cash with …"), his dues and advances, loans taken from the business and their interest.
- **Net to settle** = owed to him − owed by him.
- Profit shares overdue (6.10) show against each shareholder and on Home.
- **Payments:** owner salary paid, profit share paid, owner withdrawal, advance and salary deduction are set against what is owed.
- **The Shareholders page shows each shareholder's account with the business** (owner's choice, 2 Dec 2026):
  - **The signed-in shareholder's own account comes first and is marked "You"** (the shareholder his sign-in is linked to, 2.1). It is open when the page opens.
  - **A name opens that shareholder's account** under it, and the address keeps which one is open (`#/shareholders?who=…`), so Back and a reload return to it. Anyone who may open the page (`acc.shareholders`) sees every account, as before.
  - **The total is said in words, by who owes whom**, never as a negative figure: "The business owes you Tk 12,000" or "You owe the business Tk 5,000"; for another shareholder, "The business owes Nasim Tk 12,000" or "Nasim owes the business Tk 5,000". When he also holds shop cash or owes on advances, loans or dues, that amount and the net of the two follow, in the same words.
  - **Every line of the account is listed, newest first:** its date, what it is (owed at the start, owner salary and profit share and interest by month, a buyout; each owner salary paid, profit share paid, withdrawal, deduction and due taken from pay), its amount (+ owed to him, − paid to him) and what the business owes him after it. The lines add up to the total above. Payments in closed years (23.4) are one line, "Paid in earlier years". A salary or profit share not fully paid keeps its status and its Pay button (6.9).
  - **Take money out**, on his own account: the small pay form (6.9) with Owner withdrawal and himself already chosen; saving it returns to the account with the new line on it.
  - **Put money in**, on his own account (for `acc.loans`): the money form with "Loan from shareholder" and himself chosen; it returns to the account. There is no other kind for a shareholder paying money in.

### 8.2 Dated shares
- Share history is dated. Earlier months keep the split they had.
- **Shares must add up to 100% on every date.** A change can't reach back into a closed month.
- In a month when the split changed, the month is shared by days at each split (for example 10 days at one split and 20 days at another).

### 8.3 Change of shares: joining, leaving, transfer (Shareholders → Change of shares)
- **Proposing.** One shareholder proposes: who leaves or joins, the date, the new split, who buys the share and how. The new split can go to the others in proportion, to one person, or to a new shareholder.
- **Confirming.** A **different** shareholder confirms (with their password), and never the one leaving. A proposal can be cancelled with a reason.
- **Exit month.** Salary and profit share are worked out by days up to the exit date. The exit-month profit is shown at once and becomes final at month close.
- **The leaver's settlement** nets into one figure: profit share and owner salary to the last day; loans either way; what he has already drawn.
- **Buyout.** Paid by the business at once or in parts (recorded as an obligation, tracked like other owed items and paid through owner withdrawal), or paid privately by the others (recorded).
- **Completion.** The exit completes only when his "Cash with …" account is at 0 and closed. His sign-in is then disabled.
- **Documents:** the shareholder settlement statement and the share transfer record, as PDF.

---

## 9. Vendors and publishers

### 9.1 Vendors (café and other suppliers)
- **Vendor details:** name, contact person, phone, email, address, what they supply; expense category; area (books, café or shared, for profit by area); "pay within (days)" or a payment schedule (9.3); credit limit, usual discount, terms note; opening amount owed, and since when; status.
- **A delivery service** (for example Pathao) is set up as a vendor marked "Delivery service".
- **Vendor kinds:**
  - **Purchase on credit:** adds to what we owe, and counts as cost when the goods arrive.
  - **Purchase paid on the spot:** counts as cost; the cash leaves the account at once.
  - **Payment to vendor:** reduces what we owe.
  - **Credit note / goods returned:** reduces what we owe, and the cost.
- **Item lines on a purchase:** the café item (or any other item), quantity, unit, rate, and expiry date for café items, plus the delivery charge. The amount is the total. Café items on a purchase create stock batches. A rate far from the item's last rates is warned (price memory).
- **Who takes the delivery charge:** the vendor (on its bill); a delivery service (its own linked bill, paid now from an account or owed to it; cancelling or correcting the purchase does the same to the linked bill); or no delivery charge. The form fills in each vendor's usual arrangement from its last purchase.
- **Which bill a payment pays.** Payments and credit notes are set against the bill they name, otherwise against the oldest bill first. Bills show paid, part paid or open.
- **Linked to café orders.** A purchase can be opened from an approved café order, with the items filled in.
- **Vendor documents and agreements** can have expiry dates, with reminders before them (30 days, `docs.expiry_warn_days`).
- **Vendor purchases report** (a month or any period): purchases, quantities and average rate; first and last rates and % change; delivery charges and the full cost per vendor; a delivery services table.
- **Vendor statements and the vendor tracker** show bills, payments, balance, and when payment is due or overdue.

### 9.2 Publishers
- **Publisher details:** contact person, phone, email (for sending orders), address; usual discount (commission) %; shop discount to customers %; payment schedule (9.3); terms note, credit limit; opening amount owed, and since when; status.
- **When we owe a publisher** is set per publisher:
  - **when copies sell** (the starting value): the cost of each copy sold;
  - **when copies arrive:** the cost of each delivery received, less returns.

  Whether stock is bought outright or returnable follows this setting, not a choice per purchase. Opening stock adds nothing to what is owed; that is the opening due.
- **Publisher kinds:**
  - **Payment to publisher** reduces what we owe.
  - **Bought with cash** (books bought and paid on the spot, for example at a stall) records the copies and the payment together; nothing is owed.
  - **Refund from publisher** increases what we owe back.
  - **Advance written off** increases it back, and counts as book cost.
- **Payment to a publisher:** shows what is owed now and what is settled so far, and suggests "Covers sales up to": the latest sales date this amount fully settles. The person can change it.
- **Late sales.** A newly entered sale is "late" if its date is already settled by a payment or already covered by a sent order to the publisher (owner's choice, 2 Dec 2026). Such sales are flagged, so the same sales are never paid for or ordered twice.
- **Terms** can be read from an uploaded terms letter or challan: payment schedule, credit limit, usual discount, returns. Saving terms needs the Accounts setup permission.
- **Reports:** publisher statements and the publisher tracker show schedules, what is due, and overdue flags.

### 9.3 Payment schedules (vendors and publishers)
- A supplier can be paid:
  - **every N months** (for example every 2 months);
  - **in fixed months, within a day range** (for example Dyu: March, June, September and December, between the 5th and the 10th);
  - **every N days**, or within N days of a bill (vendors);
  - or have no schedule.
- **Counted from** the last payment (any payment, even a part payment), else the first book received or opening stock (publishers) or the first bill (vendors). When nothing was owed and something becomes owed again, the count starts from that day.
- **Due by** follows from the schedule. **Overdue** = something still owed after the due date; with nothing owed it isn't overdue.
- The trackers show the schedule, counted-from and due-by dates and the status (Overdue, Not yet due, Nothing owed, No schedule). Home tells shareholders, whoever can pay that supplier, and managers which supplier is overdue, since when and how much is owed.
- **Credit limit:** Home warns when the amount owed passes a supplier's credit limit.

---
## 10. Books

### 10.1 Book list and stock
- **Each title has:** title, other names, author, ISBN, publisher, printed price; its own selling price (optional); its own low-stock level (optional); its Loyverse name, SKU and price; notes; "from the web" marks; status.
- **Stock** is counted per title **and** printed price, from the stock movements (the ledger). Balances can be rebuilt from the movements at any time.
- **Stock movements** (each with a reason, the person, the date and approval):
  - in: delivery received, opening stock, count correction (more), customer return;
  - out: sold, damaged, lost, returned to publisher, count correction (fewer).

  Recorded by hand as stock changes: damaged, lost, returned to publisher, count corrections. A movement can be cancelled with a reason.
- **Only approved deliveries add stock** (section 3.2). New titles are created from deliveries.
- **A sale with no stock** is allowed and flagged. It may be a book on the shelf that wasn't entered, so the app offers "add as opening stock".
- **Low stock** at 1 copy or fewer (`books.low_stock`), with a per-title override. **Slow sellers** are those unsold for 90 days (`books.slow_days`).
- **A copy's cost** is the average cost of the copies received (deliveries and opening stock, damaged copies kept at a lower cost included). Before any, it is the printed price less the publisher's usual discount.
- **Selling price** = the title's own price, otherwise the printed price less the publisher's shop discount to customers, otherwise less the standard discount (`books.sell_discount`, blank = no selling-price check); rounded to the taka.
- **Customer discount on a sale line** is recorded and reduces the sale amount.
- **Other names.** Titles have other names: Bangla spellings, romanised titles, names on memos. When someone corrects a match on an upload, a list or a customer bill, that name is kept, so the next one matches by itself.
- **Web look-ups.** Open Library and Google Books (free; the Google Books key is optional) only fill empty author and ISBN fields, marked "from the web", to confirm. Most Bangla titles aren't found, and the app says so. Biblion's own book list and the Loyverse item list are matched first. A setting turns look-ups off (`intake.web_lookup`).
- **Barcodes.** An ISBN barcode can be scanned with the phone's camera wherever a title is picked: sales, deliveries, stock count and customer orders. A small "Scan a barcode" button sits by the title; a title found is picked, and one not in the book list is offered to add with its ISBN filled in. The button shows only where the browser can read barcodes; elsewhere the title is typed (owner's choice, 8 Dec 2026).
- **Who sees what:** staff and managers see the book list and stock; costs and what publishers are owed are for people who see money.

### 10.2 Book sales
- **Loyverse is used for all sales**, books and café. Book sales come mainly from Loyverse's "Receipts by item" upload; typing is for corrections and days without an upload.
  - Loyverse's columns are recognised automatically and can be corrected.
  - The date order is worked out (`pos.date_order`).
  - Book categories come from `pos.book_categories` (Books, Book); payment names from `pos.payment_map`.
- **Loyverse replaces typed sales:** an upload replaces sales typed for the same title and day (after the person confirms, the typed sales are cancelled with the reason). Typing sales for a day already uploaded needs a reason and is flagged to the shareholders.
- **Customer returns** are stock movements, with the refund recorded (an expense under "Customer refunds", or set against a new sale).
- **Our own bill to a customer** (a bulk sale with a discount, for example to a school) can be entered or uploaded. It becomes book sale lines with the customer's discount, and warns about doubling with Loyverse.
- **Offline.** Book sales can be saved offline. When they are sent, a clash with a Loyverse upload made in the meantime is shown to the person.

### 10.3 Loyverse item list
- The Loyverse item list (Items → Export) is imported on Book stock → Loyverse upload.
- Titles whose Loyverse price differs from the price they should sell at by more than 2% (`books.price_check_pct`) are listed as "change in Loyverse".

### 10.4 Orders to publishers (owner's choice, 2 Dec 2026)
- **Contents.** Publisher by publisher; each line has title, author, ISBN, quantity and unit price. Each order has a unique number (RQ-…).
- **Statuses:** draft, sent, part received, received, closed, cancelled.
- **Drafts can be edited.** A sent order is cancelled and remade, not edited.
- **Making one:**
  - Choose the publisher and the sales period (a first order to a publisher looks back 30 days, `books.req_days`).
  - Each title shows the suggested quantity, with its reason, from the forecast (10.8); titles the forecast says to reorder within a week are added even if none sold in the period.
  - Customers' open orders for that publisher are added.
  - Change the copies, add titles, then send.
- **Sending.** By email, if the publisher has one. The PDF and an Excel copy are kept in Documents, and both are attached to the email.
- **The printed order** shows SL, title, author, quantity and ISBN. Prices stay in the app.
- **Automatic drafts** (Setup → Books, `books.req_auto`: off, weekly, every two weeks or monthly): a draft per publisher with sales since the last order to it and any customer orders. A manager checks the copies and sends it. Any period can still be chosen by hand.
- **Our own order list** sent to a publisher outside the app can be uploaded. It is recorded as a sent order to the publisher (lines may be title-only), and later deliveries are matched to it title by title.
- **Closing.** The rest of an order can be closed with a reason (what is left becomes "not coming", and its customer orders wait for the next order to the publisher). Lines can be cancelled with a note.
- **Reports:** outstanding orders to publishers; orders to publishers, ordered against received.

### 10.5 Deliveries (receiving)
- **A delivery has** its challan or receipt number and date; its titles and ISBNs, quantities and unit prices; the order to the publisher it answers, if any.
- **Several and partial deliveries** are allowed against one order. **Direct purchases** (no order to the publisher) are recorded the same way.
- **Duplicates.** A challan number already entered for that publisher is blocked, with a link to the earlier delivery.
- **Checking a delivery** against its order: full or partial; outstanding; excess, unexpected or missing titles; title or ISBN mismatch; price differences. Each must be decided (accept, reject or note) by an authorised person before the delivery is approved. A delivery is never approved automatically; the approval switch (3.2) decides when a manager's is final.
- **Damaged copies** are sent back, kept at full cost, or kept at a lower cost.
- **Extra copies** are kept or sent back.
- **Short copies** are still expected, or not coming (taken off the order).
- **Payment on delivery and the delivery charge** are handled (a publisher payment, and a delivery charge as an expense or a delivery service's bill). A payment the person may not enter goes to the to-do list of those who can, and they are told.
- **Opening stock** is recorded as a delivery of its own kind, dated the start date, approved like any delivery, and can be done in parts: one shelf or one publisher at a time.
- **The publisher's price** is found from the challan, in this order:
  1. a price per copy, or a line amount lower than copies × printed price (that book's own discount);
  2. a % on the book's line;
  3. a % for the whole challan ("Commission 25%");
  4. a discount written as an amount ("Less 350"), turned into a %;
  5. the total at printed prices against the net payable;
  6. otherwise, the publisher's usual discount.

  Each title shows "x% off" (marked "this book" when it has its own discount), and the check screen says where the discount came from. "Discount on all titles" applies one % to every title except those with their own. A discount more than 2% from the publisher's usual one is shown as a difference to accept.
- Customers' orders for a title are marked arrived when the delivery is approved (oldest first).

### 10.6 Customer orders (owner's choice, 2 Dec 2026)
- A customer asks for a book Biblion doesn't have: name, mobile, the book (or a typed title), publisher, quantity, and any advance. Staff can take them.
- It goes into the next order to that publisher by itself.
- When the delivery is approved, the order shows **Arrived** and the person who took it is told.
- "Tell on WhatsApp" opens a ready message and marks the order told; then **Collected**, or cancelled with a reason.
- An advance on an order is noted on it; the money counts in that day's sales through the daily shift.
- The list (names and phones) is for managers and shareholders. Customer orders can be saved offline.

### 10.7 Stock count (owner's choice, 2 Dec 2026)
- **Start:** all books, or one publisher's. One stock count is open at a time.
- **Counting.** Type (or scan) what is on the shelf for each title. Each count saves by itself, one row per title and price, and several people can count at once. Counts are **blind**: counters don't see the expected number.
- **Finish and correct stock** turns the differences into count corrections, approved as usual (3.2). Titles not counted are treated as missing (0) or left as they are, chosen when finishing.
- **Records.** A finished stock count keeps the titles that differed. A stock count can be cancelled with a reason.

### 10.8 Book forecast
- Uses the Croston weekly method, for slow sellers, over 12 weeks (`books.forecast_weeks`).
- Delivery takes 7 days (`books.lead_days`). Orders aim to cover 30 days besides that (`books.order_cover_days`).
- No suggestion without 4 weeks of sales. The reason is shown, and the usual stock level is used instead.
- A title's selling strength (speed, trend, how fast the last order sold, how recently it sold) is shown over 30, 90, 180, 365 or 730 days (`books.rating_days`, 180).
- **Shown where it is needed:** on the book list and each title (copies a week, how long the stock lasts, the day to order by), beside each line of an order to a publisher with its reason, and on the sales screen when a title is picked. It works for slow sellers too (a copy or two a month).

### 10.9 Books reports
- current stock, by publisher and by title, with its value at cost;
- outstanding orders to publishers; orders to publishers, ordered against received;
- discrepancies (deliveries and stock counts); stock movements;
- low stock and out of stock, with the forecast's suggestion;
- monthly book sales (the books monthly report);
- publisher statements, the publisher tracker.

---

## 11. Café

### 11.1 Items
- **Each item has:** name, Bangla name, other names; kind (café stock or supply); vendor or "any shop"; unit, category; shelf life, days to deliver; minimum order, order multiple; usual stock level (used until there is enough history); selling price, buying cost; Loyverse name; "buy enough for (days)"; counted daily or not; notes, sort order; status.
- **Two kinds:**
  - **Café stock** (cakes, brownies, milk …): counted at closing every day.
  - **Supplies** (sugar, tissues, cups, cleaning things): "on hand" is typed when ordering.
- **One item picker** everywhere items are chosen (café supply orders (owner's choice, 2 Dec 2026), vendor bills, uploaded bills, shopping lists): type a few letters in English, Bangla or an other name and tap the item; "+ Add … as a new item" adds one in place; a similar name ("Suger" while "Sugar" exists) is offered first.
- **Other names** are learnt when someone corrects a match. A typed bill name that is an item's other name is linked at once.
- **Bought whole, sold in pieces** (for example a cake cut into 8 slices): the pieces per whole are fixed on the item. Bills and orders are in wholes; stock, counts, waste, cost per piece and the forecast are in pieces, and an order suggests wholes with the pieces needed.
- **Common items:** a checklist of 38 common café items (19 stock, 19 supplies) with Bangla names, units, shelf life and usual cover. Nothing is added until it is ticked.
- **"Bought, but not in the item list"** lists names typed on bills. One tap makes each an item (or links it to one), linking the past bills so the forecast uses them.

### 11.2 Daily closing count
- For each item: counted now, wasted (with a reason), expired. Counts are blind: the counter doesn't see the expected amount.
- **Used** = the earlier count + received − the new count − wasted − expired. Correcting an earlier day recalculates the later days. Days the item ran out are marked.
- **Batches.** Stock is kept in batches with expiry dates (the date typed, or the received date plus the item's shelf life). The oldest expiry is used first. Expired stock is never usable. Items close to their date (2 days, `cafe.expiry_warn_days`) are shown in red and reminded.
- **Compare with Loyverse.** Loyverse's "receipts by item" can be uploaded and compared with usage. Gaps are flagged (for example "Brownie: 12 sold, 15 used").
- **Who and how.** Staff do the count; they see no orders or costs. It can be a daily task with the form inside, and works offline (counts and waste).

### 11.3 Café orders (one workflow for café stock and supplies)
1. **Suggestions.** The app suggests quantities, grouped by vendor plus "Any shop / market". It can show only what is due now, and any item can be added to any order.
2. **"Buy for".** Automatic, 1 week, 2 weeks, 1 month, 2 months or 3 months; otherwise the item's own "buy enough for (days)"; otherwise Automatic for café stock (balancing the delivery charge and shelf life) and 30 days for supplies (`cafe.supply_cover_days`). **Shelf life always caps it**, and the reason says so. Before a forecast exists, the usual stock level is used.
3. **Supplies.** Type what is on hand. These checks teach the app how fast each supply is used.
4. **Changes.** Any quantity changed from the suggestion needs a reason, kept on the order.
5. **Prepare the order.** Approved as usual (3.2); a shareholder's own order is final at once. Nobody approves their own.
6. **Send.** As PDF, Excel or WhatsApp text.
7. **Bills.** Record one or more bills against the order, from the vendor or from several shops, by uploading the cash memo or with "Record the bill" (a vendor purchase with item lines, 9.1).
8. **Status.** Draft, approved, part bought, bought, cancelled; the rest can be closed with a reason.
9. **New supplies.** Items typed by name on an order become supply items when it is approved.

A shopping list uploaded as a photo becomes a café order for any shop.

### 11.4 Café forecast (statistics, not AI)
- **Why statistics:** no free AI model can run in Apps Script, an in-browser model would slow the app down, and there is too little data to learn from.
- **Café stock:** weighted daily usage (recent days count more) and the weekday pattern; days the item ran out are ignored; safety stock from a service level of 90% (`cafe.service_level`); lead time, minimum order and order multiples; the delivery charge kept near 10% of the order (`cafe.max_delivery_share`), using each vendor's average charge over its last 10 deliveries; capped by shelf life.
- **Supplies:** usage between stock checks (the on-hand typed on each order) and the bills in between, recent periods counting more; until there are two checks 14 days apart, usage comes from the purchases alone; safety stock from the spread once 3 periods are known (15% extra before that); between checks, on hand is estimated.
- **Planned events** (for example a book fair) scale demand (`forecast.events`).
- **Minimum history:** no suggestion without 14 days of counts (`cafe.min_history_days`). The usual stock level is used instead, and the reason is shown.
- **When it runs:** worked out again at once for an item whenever its count, an on-hand check or a purchase changes it, and nightly at about 03:00 for every item. Screens read the stored results.
- **Shown where it is needed:** on the daily count sheet and the items list (use a day, busier weekdays, how long what is on hand lasts, the day to order by), on every order line with its reason, and as "To order today" on Home and the Dashboard. It works for items used a piece or two at a time.
- **Every suggestion shows its reason:** usage per day, busy weekdays, delivery time, shelf life and the delivery charge. Management can always change the quantity.

### 11.5 Café stock page
Tabs: items, counts, expiry & waste, orders. The café overview shows what to order and what is expiring. The "Waste" tab lists what is left in batches expiring within the warning days, and the month's waste by item (wasted and expired), with its quantity, why, and its cost at the item's latest price, the most costly first; a month can be chosen (owner's choice, 8 Dec 2026).

---

## 12. Customers, membership and loyalty cards

### 12.1 Customers
- **Each customer is kept once:** name, mobile (matched on its 11-digit form 01XXXXXXXXX), email, note. **Every customer has a mobile**; it is how a customer is recognised everywhere (members, loyalty, event registrations, bills), so nobody is kept twice. An email another customer already has is asked about ("a different person?") before saving.
- **Where customers are picked:** customer orders (owner's choice, 2 Dec 2026), space bookings and bills to customers.
- **The customer page** shows what each person ordered, booked and bought, and each card's history and photo.
- **Search** finds a customer by any detail: name, any part of the mobile, email, member number or note.
- **Access:** all customer and card data, card photos and exported lists are for **managers and shareholders only**, enforced on the server. Staff can type a customer on a customer order, but can't look customers up.

### 12.2 The shop's offers
- **Membership card:** given with a purchase of Tk 2,000 or more (`members.min_purchase`). Discounts: 5% off books, 7% off food, 10% off drinks (`members.discounts`), given in Loyverse. The app shows these settings, never works them out: a member's page reads, for example, "Books 5% · Food 7% · Drinks 10%". When a card is given, the purchase it is given for is typed and checked against the minimum: under it, a manager is told so at the field, and a shareholder is warned and may give the card anyway (owner's choice, 8 Dec 2026).
- **Loyalty card:** a free regular drink after 10 drink purchases (`loyalty.drinks_per_free`).

### 12.3 Membership cards
- **Valid for 2 years** (`members.valid_years`), then renewed. A renewal runs from the earlier expiry date, or from today if the card had lapsed. The period can change for future cards; cards already given keep their dates.
- **Member numbers.** Paper card numbers are kept as written (for example No. 106), and the next free number is suggested. A number already used by another customer is refused.
- **Adding a member:** "Add a member", or upload a photo of the filled card.
- **Cards ending soon** can be listed with the state filter. There are **no** expiry reminders on Home.
- **Card history:** issued, renewed, photo, free drink, free drink cancelled.

### 12.4 Loyalty cards
- **No per-drink tracking.** One confirmed upload of a full loyalty card (its info side) = one free drink. Without a photo: "Record a free drink".
- **What is kept:** the count of free drinks, the last date, and drinks bought ≈ free drinks × 10.
- **Checks.** A second free drink on the same day is asked about. A mistaken one is cancelled with a reason.

### 12.5 Reading cards and the members' ledger
- **Upload a document recognises** membership cards, full loyalty cards, and ledgers of members or loyal customers (photos or PDF).
- **Google's text reading** reads the printed labels, mobile, email, member number and dates. The photo date is taken from the file name.
- **Handwriting.** Gemini reads the handwriting only if Setup → Customer cards allows it (`members.ai`, on to start). Google's free tier may use what is sent to improve its products. When it is off, the manager types what Google's reader couldn't read.
- **The members' ledger.** Each line is checked, then confirmed. Lines that clash are left out and listed.
- **Nothing is saved** before a manager or shareholder confirms.

### 12.6 The list
- Customers & cards has tabs: Membership, Loyalty, All, with counts.
- The list downloads as a letterhead PDF or Excel (members and loyalty sheets). It is kept in Documents as sensitive, and opened only by managers and shareholders.

### 12.7 Promotional emails
- **What:** an email to customers about an event, an offer or an announcement, written in English or Bangla (Customers → Promotional emails).
- **Who it goes to:** all customers; members (card in date, ending within 30 days, or expired); loyalty customers; the people at one event or at a kind of event; customers with orders; or customers found and picked by hand. A live count shows how many it goes to.
- **Everyone with an email** gets it, each address once, except customers who unsubscribed. Every email starts with the customer's name and ends with the shop's address and the customer's own **unsubscribe link** (a random code). The link opens a page on the public events site that asks before unsubscribing (so a mail scanner opening it changes nothing). Registration confirmations still come after unsubscribing.
- **It can promote an event:** its date, place and the link to register are added.
- **Approval:** a manager writes it and sends it for approval; a shareholder sees it in notifications, may change the subject and words (not who gets it), then approves or sends it back with a reason. A shareholder's own goes out at once. It can be dropped, or stopped while sending.
- **Sending within Gmail's daily limit:** 20 emails a day are kept for the shop's own (confirmations, warnings); the rest go out by themselves each hour. The page shows how many have been sent.

---

## 13. Events: space bookings and the shop's own events

### 13.1 Space bookings

- **A booking has:** number, date, start and end time; title, kind; customer or organiser, phone, email; number of people; fee, deposit, note.
- **Flow:**
  - add;
  - **Confirm** when the deposit is paid (the deposit goes in as Other income);
  - **Done** after the event (the rest of the fee goes in as Other income);
  - or **Cancel** with any refund (the refund is an Expense under "Customer refunds").
- **Rules:** these money entries follow the normal approval rules and month lock; two bookings at the same time are flagged; there is one events space (no room field).
- **Its fee** (owner's choice, 2 Dec 2026): a booking shows the fee charged, what has been received (the deposit once confirmed, the rest once done), any refund, and what is still due (nothing once it is done or cancelled). Only those who run events or see customers see these.
- **Who:** managers and owners add bookings. Everyone sees today's bookings on Home, and how many there are this week.
- **Lists.** Earlier events are listed, newest first, with paging. Search uses only the fields each person may see.
- Planned events can raise café demand (11.4).

### 13.2 The shop's own events
- **Event types** (Movie screening, Poetry night …) each keep a price, places and the **preparation tasks** their events need: what, how many days before, for a staff member or a manager. A new event starts with its type's tasks (changeable for that event); they go onto the Tasks list (and count for Biblion Stars, 16.7).
- **An event has:** type, title, description, an optional **one line for the events list** (English and Bangla, at most 120 letters each; owner's choice, 4 Dec 2026), photo (optional), date, start and end, place, **places (always set beforehand)**, price (free if none) and the **ways to pay** it takes, **chosen when the event is made, each with its own details** (owner's choice, 7 Dec 2026; this replaces "bKash, bank transfer or both, from those set up; none ticked means all"): bKash with the event's own number, bank transfer with the event's own account (bank, account name, account number, branch, routing; the bank's name, the account name and the branch in Bangla too), and cash at the entrance; with one short payment note, in English and in Bangla, shown above the payment steps of that event only. A new event's form is filled in with Setup's bKash number and bank account, to see, confirm or change for this event; the event keeps its own copy, so a later change in Setup leaves it as it was. An event with a price has at least one way; bKash needs an 11-digit mobile number, a bank its name, account name and account number. An event made before this keeps going by Setup. The public page offers only those, and the server refuses any other. Statuses: draft, open for registration, done, cancelled (with a reason).
- **In Bangla** (owner's choice, 2 Dec 2026): an event type can have a Bangla name, and an event a Bangla title, place and description, each optional. In the event form they sit under one folded group, "In Bangla (optional)", which opens by itself when one is filled in. Customers reading Bangla see them on the events page, the ticket, the emails, the calendar file and the shared text; where one is empty the English is shown. The events list's search finds an event by its Bangla words too. Tickets and QR posters printed while the app is in Bangla use them as well.
- **Co-hosts** (owner's choice, 7 Dec 2026): an event can be held with others. **Event partners** are a saved list under Setup (name, Bangla name, logo; only those who run events may change it; a partner in use can't be deleted, only made inactive). On the event's form the co-hosts are picked from the list, in the order they are to be named, or a new partner is added there and kept in the list. There is no limit on how many. **How they are introduced is chosen per event:** "With", "In association with", "Hosted by Biblion and" (the shop's own name from Setup), or the event's own words in English and Bangla, the names following the words. The names are joined as a list in the reader's language ("A, B and C"; "A, B ও C"), each in Bangla where it has a Bangla name.
  - **Where they show:** the customer's event page (the line of words under the title on the cover, and a "Hosted by" row: the shop's logo, then each co-host's logo with its name; a co-host without a logo shows its name alone), the events list (the line of words), the registration and ticket emails and every other event email (the line in the title band, the logos in a row beside the shop's logo), the ticket on screen, the downloaded ticket and the printed ticket strip, the A4 QR poster, the square and tall share pictures, the registrations list as PDF and Excel (the line under the title), the staff's event page and the gate's header (words only).
  - **Room:** pages and emails wrap, however many there are. The ticket strip, the downloaded ticket, the poster and the share pictures name the first two when there are more than three ("… and 4 more") and draw every logo, the row made smaller where it would not fit (owner's choice, 8 Dec 2026).
  - **A logo is a real picture** (PNG, JPEG or WebP, checked by its content), made small on the phone before it is sent (at most 320 × 200) and kept on Drive like an event's photo. The public pages are sent a co-host's name, Bangla name and logo, nothing else.
  - **An event with no co-hosts looks exactly as before.**
- **Repeating events** (each week or month, up to 26 times): each occasion has its own title and details (a different film each week) and its own fresh tasks.
- **Never oversold:** registrations stop at the places set, for staff and customers alike. A registration waiting for its payment to be verified holds its places **only for a while** (owner's rule): `events.hold_hours` (24 to start), and never past the event's start. Then it lets them go and is marked "not checked in time" (shown at once, and marked by the hourly job). Checking it later still works if its places are free. Staff see until when each one is held. **The hours told to the customer are true** (owner's choice, 4 Dec 2026): "within N hours" is the hold, or "before the event starts" when the event starts sooner. The managers have the task from the first minute and are reminded when half the hold has gone. When a hold ends with no decision the customer is emailed ("We couldn't confirm your payment in time, so your seats are released. If you did pay, reply to this email or call us with your transaction ID and we'll sort it out.") and the managers are notified.
- **Tickets are not refundable** (owner's rule), **unless Biblion cancels the event**; this is said on every ticket, the ticket email, the event page by the Register button, the page after registering, and the QR poster. **Cancelling a registration keeps the payment** (owner's choice, 4 Dec 2026; this replaces "a manager may pay something back when cancelling"). The cancel form starts on "Keep the payment (our policy)". **An exceptional refund** is "Refund in this case": an amount (all of it, or part; never more than was paid) and the account it will be paid from. A manager's is a request: it goes to the shareholders' approvals; a shareholder cancelling approves in the same step. Approved, it is a refund to send in **To pay**; paying it there writes an expense under Customer refunds marked for the event, and the customer is emailed "refund sent". Refused, the registration stays cancelled with the payment kept, and whoever asked is notified. **A payment never checked** is not promised back: the form says it was never checked and offers "They did pay: record it and refund" (the payment is recorded first, into the account given) or "Nothing was received" (a plain cancellation; the email says nothing about a refund). **The reason** is picked from a short list (Asked by the customer / The event changed / Other) and is what the cancellation email says; staff's own note is optional and stays inside Biblion. Where the money goes back is said by the way it was paid: the bKash number, the bank account, or collected at the shop.
- **Biblion cancels an event:** every standing registration is cancelled with it and every customer emailed. Money paid is owed back in full: the registration shows "refund to send", is a line in To pay, and the managers get a high-priority "Send refund" task (name, amount, way, the number to send to). "Send refund" on the registration (or paying the line in To pay) records the money out of the chosen account, closes the task and emails the customer "refund sent". **A payment sent and never checked is not owed yet** (owner's choice, 4 Dec 2026): it shows "payment to check (event cancelled)" on the managers' list; once checked, the money is recorded and owed back like the others.
- **A transaction ID pays once:** the same bKash or bank transaction ID (any letter case) can't be used for a second registration that is still standing.
- **The event's page** has three tabs for those who run events (owner's choice, 2 Dec 2026): **Event** (details, photo, publishing, tasks), **Registrations** and **Money**. Everyone else sees the Event tab only. A link from Search or from a payment to check opens Registrations at that registration.
- **How many came** (owner's choice, 2 Dec 2026): the page shows places registered (holding a place now), confirmed (paid or free) and, from the event's day, how many came. From the event's day on (not for a cancelled event), whoever runs events ticks **Came** on each registration with a ticket, or **Everyone came** (which asks first); a tick counts all of that registration's places. A tick can be taken off. Each tick keeps when and by whom. The Registrations tab has its own search box and a "Not yet came" filter, and shows each ticket email as sent, waiting to send or failed (with the reason) and "Send again".
- **The gate** (owner's choice, 4 Dec 2026; this replaces "There is no ticket scanning"): a page under Events, and a line on Home on an event's day, for **everyone signed in**. It opens today's event (one today opens directly; those who run events may open earlier ones). The header shows the title and "34 / 80 came" (places that came, of places with a ticket). **Scanning does everything**: the camera reads a ticket's QR code and the registration is marked as came at once, with no button; a green panel says "Came · name · N seats". A payment still being checked shows **amber**, "Payment being checked · Send to the manager.", and nothing is marked (owner's choice, 3 Dec 2026). What can't come in shows red and nothing is marked: already came (with the time), cancelled, a payment not checked in time, another event's ticket (its title and date), an unknown code. The panel stays about 2.5 seconds, the phone vibrates, and the same code held up is read once. A phone whose browser can't read QR codes (iPhones) shows "Scan the ticket with your phone's camera": the ticket's link opens the gate, signed in, and checks it in the same way. Under the camera, a search box (name, the last four digits of the mobile, or the reference code; Bangla digits too) over the registrations, each row with a large tick; tapping a tick marks came, tapping it again asks "Undo?" (those who run events at any time; whoever ticked it, within five minutes). **Gate staff see no money**: no amounts, payment details, emails or whole mobile numbers. With no connection the page says so and nothing is shown as marked.
- **The gate's look** (owner's choice, 4 Dec 2026): an open gate **takes the whole screen** (owner's choice, 3 Dec 2026): the app's top bar, tabs, menu and bottom bar are put away, and a Close button brings them back (to the event's page for those who run events, to Home for everyone else). A compact header with the event and its day, a large count "34 / 80" with "came" under it and a thin line that fills as people come. The camera is a band about 210 px high. A result **takes the camera's place** for about 2.5 seconds: a solid green panel with a tick, "Came", the name and the seats, or a solid red panel with a cross and the reason. Each row of the list has a large round tick, filled green once came, with "came 18:39" in the row; a row that can't come in is dimmed with its reason in red ("Payment not checked"), and tapping its tick gives the red panel and marks nothing. How the gate works is unchanged. It follows the app's light and dark themes.
- **The ticket's QR code** (owner's choice, 4 Dec 2026): one ticket per registration, stating its seats, with ONE QR code and the reference code in letters. The code holds a link to the app's gate with the reference and a check worked out on the server from a secret kept with the script; a code without the right check is unknown. The check is never sent to the public page except as part of that registration's own ticket. The same link with the same check opens the customer's own ticket page (13.4).
- **An event's money** (owner's choice, 2 Dec 2026), on the Money tab:
  - **Collected**, split by cash, bKash and bank: what each registration's payment entry stands at now (a corrected entry counts at its new amount, a cancelled one as nothing). A registration cancelled after paying still counts as collected; what was paid back shows under Refunded.
  - **Waiting to be checked:** how many payments, and how much (holds that ran out are not counted).
  - **Refunded:** the expenses recorded for its registrations' refunds. **Still to send back** shows while refunds are owed after Biblion cancelled the event. **Free places** shows for a free event.
  - **Spent on it:** the money entries marked "For event" that are costs (6.2), listed with date, what, who and amount; **Add a cost** opens the money form with the event filled in and comes back here after saving. **Other money in:** the Other income entries marked for it (a sponsor, say).
  - **Result:** collected + other money in − refunded − spent, in words: "Made Tk 4,200" or "Lost Tk 1,150".
  - A registration's own payment and refund entries are counted once, as collected and refunded, never again as "For event" entries.
  - **Who sees what:** staff see none of it. Those who run events see collected, waiting and refunded (they see the registrations' payments already). The "For event" entries follow the money screen's rule (2.3): someone who doesn't see every entry sees only the costs they entered themselves, and then no result is shown, since it would leave out costs they may not see. Those who see all money see everything.

### 13.3 Registering and paying
- **At the shop** (staff) or on the **public events page** (customers): name, mobile, email (required online), places.
- **How to pay** (Setup → Event pages and payments; only what is filled in is offered):
  - **bKash:** with the bKash app's **Payment** option to Biblion's merchant number, step by step; the customer types the transaction ID.
  - **Bank transfer:** the account details shown (bank, account name, number, branch, routing; the bank's name, the account name and the branch in Bangla too where written); the customer types the "Reference / transaction number" and, optionally, the "Account you paid from" (owner's choice, 4 Dec 2026: a bank's own words, never bKash's).
  - **At the shop (cash):** only at the counter, by staff, and **a registration counts only with its money** (owner's rule): the registration is saved together with the cash taken, into the account chosen, and the ticket is emailed (or printed) at once. The public page offers bKash, bank transfer and, where the event takes it, cash at the entrance.
  - **At the entrance (cash)** (owner's choice, 7 Dec 2026): where the event takes it, the customer chooses "Pay at the entrance" on the public page. No transaction ID is asked for and it is not a payment to check (no task, no hold that runs out): the registration stands as "Pay Tk N at the entrance" and holds its places. The customer gets the ticket at once, on the screen and by email, with that status line; the gate says what is due and sends them to the manager, who takes the money with "Take payment", which records it and sends the ticket as paid. Never for a free event. The robot field, the hourly limit, one registration a mobile and the places apply as for any public registration.
- **Verified by hand:** a bKash or bank registration waits until a manager checks the statement and verifies it, which records the money as other income. **It is a task** (owner's request): each one puts "Check payment: name, amount, way · event" (with the transaction ID, mobile and reference) on the managers' Tasks list, high priority, due when its hold runs out; it closes itself when the payment is verified (done), the registration is cancelled, or the hold runs out (skipped). Once verified, the customer gets the ticket email. A free event needs no payment. The verify form offers the accounts of the matching kind (bank accounts for a bank transfer, the bKash account for bKash, the cash drawer for cash), the matching one chosen. Payments to verify appear in notifications.
- **An email at once** (owner's choice, 2 Dec 2026): a bKash or bank registration with an email address is answered straight away, in the language of the page: "Registration received … (not a ticket)": one opening line, then a card with the band "This is not a ticket", the event, the date, the seats, the payment ("bKash · Tk 600") with the transaction ID or the bank's reference, the reference code, and "We check the payment and email your ticket within N hours" (the true hours of the hold, or "before the event starts"; owner's choice, 4 Dec 2026). It has no QR code and no download, is not the ticket and never says confirmed; a button, "Open your registration", opens the registration's own page (owner's choice, 3 Dec 2026). If no emails are left today it waits in the outbox (13.6); the registration stands all the same. Nothing is sent for a free event or cash at the shop (their ticket goes at once). The first email is not sent again.
- **The payment steps can be written** (owner's request) in Setup → Event pages and payments, in English and Bangla (`events.bkash_steps`, `events.bank_steps` and their `_bn`): one step a line; [number] becomes the number to pay to (the bKash number in the bKash steps, the bank account number in the bank steps) and [amount] what to pay. Left blank, the standard steps show.
- The event page tells staff which ways customers can pay, and says when a ticked way has no details or when there is no way at all (owner's choice, 7 Dec 2026).
- **The ticket email** (owner's choice, 4 Dec 2026; this replaces the longer ticket with the mobile, the sum and how it was paid): once the payment is verified, paid at the shop, or for a free event; and at once for a registration to pay at the entrance, saying what to pay there (owner's choice, 7 Dec 2026). One line ("Nadia, your ticket is ready. Show it at the entrance."), then the ticket as a card, **each fact once**: the event's photo (or its designed cover), type and title; date, time and place; name, seats and ONE status line ("Paid · Tk 600" or "Free"); the QR code with "Show this at the entrance" and the reference in letters; for a paid ticket the no-refund line. Under the card: **Download ticket** (the customer's own ticket page) and **Add to calendar**. **There is no separate "confirmation"** (owner's choice, 4 Dec 2026): the customer sees only "Registration received" (not a ticket) or the ticket, and no customer message says "confirmed". In the language of the page the customer used.
- **Every email to a customer about an event has one look** (owner's choice, 4 Dec 2026): received, ticket, cancelled (payment kept), cancelled (with a refund), refund sent, hold ended, event cancelled, and a promotion for an event (with its "Register" button and the way to stop these emails). An opening sentence, one card, the shop's foot. HTML made of tables with inline styles, never wider than 600 px, in the reader's own fonts (mail apps don't load ours); the photo and logo travel inside the email; the QR code is a table of small cells, so it shows without pictures. Each goes with a **plain-text alternative** saying the same facts. A cancelled registration's picture is faded and it carries no QR code. When the payment is kept the English line is "Tickets aren't refundable, so the Tk 600 stays with Biblion." An email that a hold ended asks a bank payer for the "reference or transaction number" and a bKash payer for the "transaction ID".
- **The title band of an event email is a picture** (owner's choice, 7 Dec 2026): mail programs don't show the title lettering, so the band at the top of the card (the type, the title, the co-hosts' line, on the event's colour) is drawn in the browser, in English and in Bangla, when someone who runs events opens the event's page after its type, title, colour or co-hosts changed. The server keeps the two pictures with the event and puts the reader's one inline at the top of the email, with the title as its alternative text. An event with a photo shows the photo, then the band. Where no band has been drawn for the event's words as they stand now (an event from before, a change made with no connection), the email shows the band in text as before. The small text stays in the reader's own font.

### 13.4 The public events pages
- **Behind a Setup switch** (off to start): a list of upcoming events and a page for each with its photo, description, price and registration; English and Bangla; their own small page, so customers don't download the Biblion Mx app.
- **Look** (owner's choice, 4 Dec 2026; this replaces the list of tickets with date stubs and the title on the photo): the page stays Biblion's: its cream ground and its buttons, which are white with a thin grey edge and words in the colour of the writing, the main one with a slightly darker edge, flat, with no shadow (owner's choice, 8 Dec 2026; this replaces the green buttons and one filled button on a screen). An event's own colour shows on its type label, on the top edge of its date stub, and as a pale tint behind the chosen way to pay and its steps (owner's choice, 8 Dec 2026). **The list:** the soonest event large, with its picture, the type, title, one line, day and hours, place, price and "Register"; later events as cards under their month. **An event's page:** the picture, the type and title, a card of facts (date, time, place, price), the chips Add to calendar and Share, the description, then the form (seats with − and +, the ways to pay as choices, the chosen way's steps under it with the number and amount to copy). **After registering:** for a payment still to check, "Registration received" with the band "This is not a ticket", three steps (You registered · We check the payment · You get your ticket) and what was registered with its reference (it does not say to show the reference at the door); for a free event the ticket itself, with "This is your ticket. We've also sent it to your email." The browser tab of an event's page carries the event's name. Every page ends with the shop's address, phone and email (Settings → Shop).
- **Pictures** (owner's choice, 4 Dec 2026): a photo is shown 3 wide by 2 high, cropped to fill, with its size given so the page doesn't jump. **Nothing is ever written over a photo.** An event without a photo gets a **designed cover**: a block of its own colour with its type and title in pale letters.
- **The customer's own ticket page** (owner's choice, 4 Dec 2026): `events.html#/t/<code>.<check>`, the link in the ticket email. The server gives that one ticket and nothing else, and only for the right check; a wrong link says it doesn't open a ticket. It shows the ticket as everywhere, with **Download ticket** (a picture, PNG) and **Add to calendar**. A cancelled ticket says "Cancelled" and has no QR code. A registration still being checked has its page too (owner's choice, 3 Dec 2026): "Registration received", the band "This is not a ticket", "Payment being checked" and a QR code the gate reads as "send to the manager"; no download.
- **One ticket design in four places** (owner's choice, 4 Dec 2026): on screen, in the email, as the downloaded picture and on paper. The server writes the ticket's facts once (event, date, time, place, name, seats, ONE status line, the reference, the no-refund line for a paid ticket) and all four draw the same facts, each once.
- **Share** (owner's choice, 4 Dec 2026): the phone's share sheet with the event's link, its title and date, and where the phone allows it a picture of the event; otherwise a small menu: Facebook, WhatsApp, Copy link, Download picture (square 1080 × 1080, or tall 1080 × 1350). The picture is drawn on the phone only when asked for: the photo or cover, the date, the event, hours, place and price, and a QR code to its page. Staff download the same two pictures from **Print and share** on the event's page.
- **Light or dark** (owner's choice): the customer pages follow the phone's own setting, in Biblion's colours.
- **Layout** (owner's request, 2 Dec 2026): an event's page has "All events" at the top. On a phone a bar at the foot shows the price and "Register" until the form is well into view. The − and + stop at one and at the places left. On a computer the event's page is two columns (the event, and the form beside it), as is the ticket page. The foot of every page has the shop's name and address with map, call and email buttons. No leaves or other decoration behind the page, and no black outlines.
- **Mobile numbers** may be typed as 01711222333, 01711-222333, 01711 222 333, +8801711222333 or 8801711222333, in English or Bangla digits; they are kept as 11 digits starting 01.
- **About the shop:** a few lines about the shop and its opening hours, in English and Bangla, written in Setup → The shop. They show under the events only when written.
- **All in Bangla on the Bangla page** (owner's choice, 2 Dec 2026): the shop's name is its Bangla name (`shop.name_bn`, বিবলিওন to start) in the heading ("বিবলিওনের ইভেন্ট"), the foot, the About block and the browser tab; its description and address are the Bangla ones where written (`shop.tagline_bn`, `shop.address_bn`), else the English. An event shows its type's Bangla name and its own Bangla title, place and description, else the English. Every number is in Bangla digits: dates, times, prices, the places box, the bKash and bank numbers in the payment steps, and the shop's phone. The same names are used in the ticket email, the email sent at once, the cancellation and promotional emails written in Bangla, and the unsubscribe page. What stays in Latin letters: the "English" button, the logo, email addresses, the reference code, and what the customer typed.
- **Bangla letters** (owner's choice, 4 Dec 2026; this replaces the phone's own Bangla face): everything in Bangla is set in Anek Bangla, carried with the app: titles in its condensed 600, text in its regular 400, with no capitals and no letter-spacing, and room above and below so the marks are never cut. The fonts are fetched only when a page has Bangla on it. English titles look as before. *(owner's choice, 7 Dec 2026: titles and labels are now in Roboto Mono, the lettering nearest the word in the logo, in normal letters, with Anek Bangla semibold at normal width in Bangla; this replaces the square capitals and the condensed Bangla face everywhere, printed pieces included.)*
- **Mistakes in the form are shown under their field** (owner's choice, 2 Dec 2026): name, mobile, email, places and transaction ID each show their own message under the box, the box is outlined, the first one at fault gets the cursor, and everything typed stays. An empty name, email or transaction ID and a mobile that isn't one are caught before sending, by the same rule the server uses; the server's own reasons (a transaction ID too short or already used, too many places, an email that isn't one) go under their field too. One line above the button is kept for what is not about one field: the event is full or closed, no connection, and a mobile already registered (which must not say why).
- **Places:** customers see nothing about places while more than 10 are left, then "Only N places left", then **"Sold out"** with no registration form. Asking for more places than are left doesn't reveal how many are, while that is private. Staff always see places taken and left.
- **Privacy and safety:** only events and how to pay are shown, never customers, money or staff details; draft and unlisted events aren't there at all; the customer's reference is a random code (not a count); a mobile already registered gets the same answer as any other refusal, so numbers can't be checked; a hidden field robots fill; one registration per mobile per event; at most 60 public registrations an hour; everything typed is kept as plain text and shown escaped.

- **Print and share** (owner's choice, 4 Dec 2026; this replaces the QR code dialog): customers register and pay on their **own phone** (staff phones are never used for a customer's payment). Each event's page links to a page **Print and share**, and the events list to one for the list of all events. It shows the code large on screen for a customer at the counter to scan, "Copy the link", the two pictures for sharing, and **prints an A4 poster** in English or Bangla: the event's photo or its designed cover, type, title, date, time and place, the code with "Scan to register" and the link under it (not on the foot's rule), the price or "Free", for an event with a price "Pay by bKash or bank transfer on your own phone" (naming the ways that event takes, with "Or pay at the entrance." where it takes cash there; owner's choice, 7 Dec 2026) and that tickets are not refundable (never on a free event's poster), and Biblion's address and phone at the foot. The codes are made by the app itself (standard QR, error correction M). A note shows when the public pages are switched off.

### 13.5 Participants
- Everyone who registered, once each, with how many events and the last one; members and loyalty customers marked (each registration is tied to a customer by mobile, made if new).
- **Each event's registrations** download from its page as a letterhead PDF or Excel, kept in Documents as sensitive, with a "Came" column and the year in the event's date.
- **Printed tickets** (owner's choice, 4 Dec 2026; this replaces the upright tickets six to a page): from **Print and share**, everyone's tickets in one PDF, or one registration's from its row. Only a registration that is a ticket (paid or free) is printed: one whose payment is still to be checked is left out, and the page says how many were. **A4, five strips to a sheet**, each 190 × 55 mm, one under another, so a sheet is cut with five strokes; cutting marks stand outside the strips and everything keeps 3 mm from a strip's edge. A strip: the photo or designed cover, the type and title, date, time and place, name, seats and the status line, the logo and the no-refund line; then, past a dotted line, a **tear-off stub** with the QR code 28 mm wide, "Show this at the entrance" and the reference in letters. Each ticket is in the language it was registered in. To be printed at actual size. The file stays small (about 2 MB for 80 tickets).
- **Event picture** (owner's choice, 4 Dec 2026): optional. The form says the shape: 3 wide by 2 high, 1500 × 1000 pixels or larger. On choosing a photo, staff see it as it will look and drag it to choose the part to keep; it is saved cut to that shape, at most 1500 × 1000. **Remove photo** takes it off again, and the event goes back to its designed cover. The "one line for the events list" says where it shows (on the event's card in the customers' list, under its picture).
- **Cancelling a registration** (owner's choice, 4 Dec 2026): the dialog's one button says "Cancel the registration"; the only other way out is its ✕, so "Cancel" never means two things.

### 13.6 Emails in order of importance (owner's choice, 4 Dec 2026)
- **Every email the app sends goes through one outbox**, so the day's allowance (Gmail's daily limit) is shared by rule and no email is lost without a word. In order: **1** sign-in codes; **2** event emails (registration received, ticket, cancellation, refund, event cancelled, hold ended); **3** operational emails (alerts, the notifications email, orders to publishers, files); **4** the daily, weekly and month-end emails; **5** promotions.
- **What is kept back:** promotions never use the last 20 emails of the day; operational emails and digests never the last 10; sign-in codes and event emails may use all of it.
- **A sign-in code** goes at once or not at all (it lasts minutes): with the allowance spent, the sign-in says plainly that no emails are left today.
- **What can't go waits** (table `Mail_Outbox`) and the hourly job sends it, oldest first within its priority. An email that fails is tried again each hour for a day; **a ticket is tried until its event starts** (and a day at least). One given up is marked failed and the shareholders are alerted. An event email keeps no text in the sheet: it is written again from the registration when it is sent, so a cancelled registration's waiting ticket is never sent.
- **Staff see** each ticket email as sent, waiting to send, or failed with the reason; a manager can send a ticket again at any time. The same ticket still waiting is replaced, not sent twice.

---

## 14. Upload a document

### 14.1 Ways in
- **"Save a paper"** under + and in the menu (owner's choice, 8 Dec 2026; this replaces the upload arrow at the top of every screen). Home has no shortcuts of its own (owner's choice, 2 Dec 2026).
- **Drag and drop:** on the upload area, or anywhere on the app window (a "Drop to upload" layer appears, and Upload opens with the files).
- **Android Share** from the gallery, WhatsApp or another app, with the app installed: JPEG, PNG and WebP pictures, PDF, CSV and plain text files, several at a time (owner's choice, 8 Dec 2026). The files wait in the phone's store of waiting papers (18.6c) until the upload page sends them; at most 20 shared papers or 50 MB are held, and a file that is not a picture may be 10 MB at most. Shared after the person signed in on the phone, a paper is sent at once. Shared before (nobody was signed in, or someone else was), it is shown after sign-in under "Shared to Biblion" and sent only when the person presses "Send it"; never under a name without a word. iPhones cannot share into the app.
- **Papers forwarded by email** (owner's choice, 8 Dec 2026; this replaces "there is no email intake"): switched on in Setup → Reading documents (off to start). Each hour the attachments of mail under a Gmail label (to start "Biblion papers") go the same way as an upload: at most 5 threads and 10 attachments a run, only the file types and sizes an upload allows, nothing twice. Read threads move to the label "<label> filed" at the start of the next run, once their papers are known saved. Such a paper shows "By email"; who sent it is shown to shareholders only. The script needs Gmail's permission for this, asked for at the next deploy.
- All ways feed the same reading and the same checks.

**Files:**
- Accepted types are images, PDF and CSV. A file can be up to 10 MB.
- Photos are made smaller on the phone before upload: about 1,600 px on the long side at JPEG quality 0.8, kept the right way up; a task's proof photo the same (owner's choice, 8 Dec 2026).
- Several photos of one paper are joined into one PDF (unless unticked).
- **The very same file again** isn't uploaded a second time (found by its fingerprint). The app says when it was uploaded and by whom, and opens it if it is still waiting.

### 14.2 Reading
- **Google Drive's own text reading** (free, Bangla and English) is always used.
- **Gemini** (free key, optional) is used for handwriting and poor photos (Setup → Reading documents, `intake.ai`): only for hard documents (the starting value: handwriting, poor photos, mixed Bangla); every receipt and bill; or never. The model is set by `intake.gemini_model` (falling back to another current model if Google retires the name). The key is kept in the script's properties, never in a sheet or a reply.
- **Staff papers are private.** No text is kept, and they are never sent to Gemini by the app itself. Two things send one, each only with the person's yes at that moment: "Read with Gemini" on a paper the rules could not tell (owner's choice, 8 Dec 2026; the question says the picture goes to Google, and the use is written in the activity log), and a **CV**: a tick on each CV upload decides whether Gemini may read it; otherwise only Google's free reading is used. What is read fills the applicant's standard form as suggestions to check.
- Customer cards use their own setting (section 12.5).
- **Unreadable photos.** A photo that can't be read, with no kind given, makes the app ask what the document is **before** anything is sent to Gemini.
- **Privacy note shown to owners:** on Gemini's free tier Google may use what is sent to improve its products, and people at Google may read it.
- **Web look-ups** (Open Library, Google Books) are on by default (`intake.web_lookup`), with a contact email sent with them (`intake.contact_email`).

### 14.3 Steps
**One step** (owner's choice, 8 Dec 2026; this replaces Reading → Needs kind → Ready → Confirmed): take a photo or choose files, and the app decides.
- **An entry** (a bill, a receipt, a slip) is prepared and waits for Confirm on the check screen: money is never recorded without it.
- **A paper to keep** is filed at once.
- **What the rules cannot tell** is kept as **"To sort"**, with their best guess and the buttons "Choose kind" and "Read with Gemini" (14.2). The 30-day job that sets old uploads aside leaves "To sort" papers alone. A paper "to sort" is open to its uploader and to those who handle uploads until its kind is known.
- **"Choose kind" stays** on every paper, filed or not. An entry's kind chosen for a filed paper turns it into a prepared entry to check.
- **Rules first:** a keyword reader (English and Bangla) names the kind and says whether it is sure, and reads the title, date, number, the other party, the expiry day, the period and the day an answer is due. No paper is sent anywhere by the upload itself.
- An upload ends confirmed, set aside (**discarded**, with a reason), or **removed**.

**How the kind is chosen**
- The kind is worked out from the text, and from what is open in the app: orders to publishers (owner's choice, 2 Dec 2026), café supply orders, unpaid bills, leave requests, entries already saved. The app also works out **why** the document was uploaded.

**The check screen**
- The scan is shown beside the prepared entries. A yellow box lists what the app was unsure of. Everything can be corrected. Each new entry shows the approval rule it will fall under.

**Confirm**
- **One Confirm** creates every entry, under the person's own permissions and the normal approval rules, as if typed. It files the document on each record. Nothing is saved before Confirm.

**After Confirm**
- A final list shows what was done and what is still to do. For example: "Change the Loyverse price of X to Tk 340"; a payment the person may not enter, in which case those who can are told.

### 14.4 Kinds
| Kind | What Confirm does |
|---|---|
| Book delivery or purchase from a publisher (challan) | The delivery against the order to the publisher (or a direct purchase), with extra, short and damaged copies, commission, payment on delivery and delivery charge; new titles added. Each line shows its % off the printed price; a title or ISBN read differently from the chosen title, or a price off the usual commission, must be ticked as checked, and is shown to whoever approves the delivery |
| Café or vendor bill | The vendor purchase (on credit, or paid on the spot when marked "COD" or "Received") with its items going into café stock; linked to a café supply order if one matches |
| Utility bill | The expense with the bill details |
| Other expense (cash memo, rent, repairs …) | An expense |
| Money receipt for a payment we made | Attached to, or creates, the payment |
| Delivery service (courier) slip | The delivery service's bill, or an expense in a shipping or courier category; "To-Pay" means paid on arrival; the courier is found by name; the sender noted |
| Bank, bKash or Nagad slip | By the kind of transaction: cash out → a transfer from bKash to the cash drawer; bKash to bank → a transfer to the bank; cash in → a transfer from the drawer to bKash; received → income; merchant payment or send money → a vendor or publisher payment if the slip names one, otherwise an expense. The check screen says which it read. The TrxID is kept; bKash's charge can be typed as its own expense |
| Statement of account from a publisher or vendor | Kept and matched against what the app shows |
| Loyverse file or printed shift report | Fills the daily shift (figures shown; "Open the daily shift"; the report filed on the shift) or the book sales |
| Medical certificate or leave paper | Attached to the leave |
| Resignation letter | Starts the leaving steps |
| CV of a job applicant | Kept with the applicant; read only as 14.2 allows |
| NID, passport or certificate of an employee | Filed as a sensitive staff document |
| Other staff document | Filed on the staff record |
| Bank, bKash or Nagad account statement | Opens Match a statement with the file |
| Our order list sent to a publisher | A sent order to the publisher, matched title by title on delivery |
| Our bill to a customer (book sale) | Book sales with the customer's discount, only if not also in Loyverse |
| Supplier's terms or agreement | Payment schedule, credit limit, discount and returns saved on the supplier (named so to tell it from a business paper's agreement or deed; owner's choice, 8 Dec 2026) |
| Quotation | Kept as a quotation, with an optional task for the owners |
| Shopping list for supplies | A café order for any shop |
| Membership card | A member, with the paper number |
| Loyalty card, full | One free drink |
| List or ledger of members / loyal customers | Members and cards, line by line |
| Business papers, for shareholders only (owner's choice, 8 Dec 2026): licence or registration, tax or VAT paper, agreement or deed, bank or loan paper, insurance, government letter or notice, warranty or equipment paper, certificate | Filed at once, on no record, as a private paper (below) |
| Anything else | Kept in the document library |

**Business papers** (owner's choice, 8 Dec 2026):
- **Shareholders only, on the server:** the list, search, opening, downloading, emailing, changing, removing, the upload's own page and the tasks made for the paper. Each opening is logged. A person who is not a shareholder may upload such a paper: they are told "Saved" and its kind, and cannot open it again.
- **Renewal reminders are tasks for the shareholders,** made 30 days and 7 days before a paper's expiry, once each. They are due the day they are made and stay until done. None for a paper replaced by a newer copy or removed. Staff papers keep their bell notification and get no task, so nobody is told twice.
- **A letter with a day to answer by** (only notices, tax papers and bank papers are read for one) makes a task for the shareholders due that day, with the paper on it; the upload's result names the task, and the shareholders are told at once by a notification.
- **A renewed paper takes the earlier one's place:** same kind and same number; or, for a licence, a deed or an insurance paper, the same title when the paper has a name of its own (a "Trade licence", not just "Licence or registration"). The earlier one is kept under **"Earlier copies"** (section 15).
- **Titles in the shop's language:** a paper's title and its tasks are written once, in the shop's language.

### 14.5 Reading rules (from the owners' real documents)
These must keep working. Test copies of the documents are redacted or made up: no personal bank statement, private phone number, name or account is kept in the code.
- Invoice rows that wrap over two or more lines are joined. The Bangla title and the ISBN are kept, and the total discount sits on its own line.
- When there is a printed total, the discount is taken from it.
- A publisher's row "printed price, commission %, copies, net amount" is read as such, and the row's own commission becomes that line's cost (rows at different commissions on one invoice).
- When a row has only copies and one figure, the printed total decides whether that figure is a price or the row's amount.
- ISBN digits are never prices. Sizes ("1L", "750ml") are not figures; counts ("20p", "2000 pcs") are quantities. A row number at the start of a line is dropped.
- Letterhead lines (including BIN), lines with "%" (terms), "Label : value" lines and dated lines are not items. "Bill To" is never joined to the date line.
- Delivery charges are charges, not a negative discount.
- A courier slip marked "To-Pay" means paid on arrival. A bill marked "COD" or "Received" is paid now.
- "pay every 2 months" is a terms line, not an amount paid.
- A label alone on its line (সর্বমোট, Amount) takes the figure on the next line; label and figure pairs split over lines are joined.
- The TrxID is found under "ট্রানজেকশন আইডি" or "Transaction ID"; the bill number from "No. :", "SL No." and "Consignment No.".
- A receipt's "TK 2000/-" is its total, and "বিকাশ", cheque or cash says how it was paid.
- Bangla vowel marks count as letters. "tk" is matched only as a whole word. Bangla digits are read as numbers.

### 14.6 Duplicates
- **The same bKash TrxID** is refused, and the app offers to attach instead.
- **The same challan or bill number, or about the same amount within 10 days,** is offered for attaching to the existing entry instead of entering it twice. **A matching challan or bill number** can't be entered again at all.
- **If only the amount and date match** (no number), the app asks whether it is a different document.
- **Another photo of the same paper** is flagged on its check screen. If the first is already confirmed, Confirm stops with "Already entered" and offers to attach the photo to that entry.
- **Confirming past a "maybe a duplicate" warning** makes the new entries wait for a shareholder.
- **Uploads use the same duplicate service** as typed entries (section 6.13).

### 14.7 Housekeeping
- Uploads never confirmed are set aside after 30 days on a schedule, the file kept in Drive's bin for recovery, and listed. A set-aside or discarded upload can be brought back while its file is in the bin.
- After Confirm, a step left for someone else (matching an uploaded statement, recording a resignation) links there for those who may open it, and tells the others whom it is for.
- "Set aside" drops an upload that isn't needed, with a reason.

---

## 15. Document library

- **What can carry documents.** Any entry: money entries, the daily shift, vendor and publisher entries, deliveries, orders to publishers (owner's choice, 2 Dec 2026), tasks. HR documents (staff documents, claims, payslips) appear in the same library, under the same permissions.
- **Kinds of document:** receipts, bills, memos, challans, bank and bKash slips, statements, agreements, signed salary receipts, quotations, and anything else.
- **One index of every file:** type, date, number, party, amount, note, record, uploader, and the text read from the scan. Text is read hourly, 12 files a run. Sensitive HR files are never read. Reading can be switched off (`files.read_text`).
- **Search** by party, number, amount or any word on the scan, with filters.
- **Viewing:** a grid of thumbnails (loaded as needed, kept for 6 hours); a viewer that zooms, rotates and pages through; download, print, email.
- **Several files:** choose several to print together, save as one PDF, or email.
- **Attaching:**
  - An attach box in every form: take a photo, choose a file, or pick from the library. It is in the forms of money entries, deliveries and expense claims, and is loaded only when such a form opens (owner's choice, 8 Dec 2026).
  - Uploaded before saving, a file is "staged" and cleared after a day if never attached. After saving, it is attached.
  - A document can be kept "not linked yet" and attached later: its viewer in Documents offers "Attach to a record", which finds the money entry, delivery or claim. A shareholders-only paper can be attached only by those who may open it, and a sensitive staff paper or licence stays where it was filed (owner's choice, 8 Dec 2026).
- **Same file twice:** it isn't stored again. The person is told where it already is.
- **Removing a file** needs a reason. It keeps the index row, and sends the Drive copy to the bin (30-day recovery).
- **Who sees a document** = who may see its record. Staff identity and customer files are sensitive, served only to people with the permission, and every opening is logged.
- **Drive layout** (private, never shared): folders by module / record kind / year / year-month; file names `date_MODULE_TYPE_number_party_TkAmount.ext` (for example `2026-11-05_ACC_BILL_101_ShishirMilk_Tk3000.jpg`).
- **Expiry.** Files can have an expiry date, with reminders before it (30 days, `docs.expiry_warn_days`); a business paper's reminders are tasks for the shareholders 30 and 7 days before (14.4; owner's choice, 8 Dec 2026).
- **Business papers** (owner's choice, 8 Dec 2026) have their own tab, "Business papers" beside a padlock, shown to shareholders only.
- **Earlier copies** (owner's choice, 8 Dec 2026): a renewed paper keeps the one it replaced under "Earlier copies", which can still be opened; "Not the same paper" makes it its own paper again. Removing the newer paper brings the earlier one back. The same file cannot be saved twice, earlier copies included.
- **Where the original is kept, and a pin** (owner's choice, 8 Dec 2026): free words ("blue file, shelf 2"), found by search; pinned papers come first in Documents (ordered on the server).

---
## 16. Staff (HR) (owner's choice, 2 Dec 2026)

### 16.1 Staff records
- **Register an existing employee**, or hire through recruitment.
- **A registration can be saved as a draft** while details are still being gathered. Drafts count nowhere (no roster, tasks, attendance or pay). **Activate** lists what is missing: father's and mother's names, date of birth, gender, present and permanent address, phone, designation, department, employment type, joining date, an emergency contact, the NID number and a photograph. Only an owner can activate with items missing, giving a reason that is kept.
- **Staff numbers** are sequential and never reused: BIB0001 (`staff.number_prefix`, `staff.number_digits`).
- **A staff record holds:**
  - personal details: name (English and Bangla), father's and mother's names, date of birth, gender, blood group, marital status, present and permanent address, phone, another phone, email, photo;
  - skills, languages, computer skills;
  - department, designation, employment type, supervisor, joining date, probation;
  - work: usual hours, weekly days off, available shifts, required hours and flexibility (from the designation unless set);
  - identity (NID or passport: sensitive);
  - contacts (emergency; family: sensitive);
  - education, employment history, training, references;
  - salary history (sensitive);
  - documents (versioned, with expiry);
  - job descriptions (with revisions);
  - the sign-in it is linked to, and a punch PIN for the shop's punch device.
- **The form is in headed groups** (owner's choice, 8 Dec 2026): Person · Job · Hours · Sign-in and punch · Pay · Personal · Emergency and family · Skills and background. The last three are folded away until one of their fields is filled in; a group none of whose fields the person may see (Pay without the salary permission) is not shown.
- **One staff member is one page** (owner's choice, 2 Dec 2026). Opening a person shows, at the top, their photo, name, staff number, designation, department and status, with the record's actions in one row (Activate for a draft, Edit, ID card; Change photo and Print staff file under "More"). Under that, the page's own tabs:
  - **Details** (`staff.view`): the record, probation and its decisions.
  - **Attendance** (`attendance.view`): the person's month, as 16.4, with "Add a punch" for `attendance.manage`.
  - **Leave** (`leave.approve`): their balance, every application with its decision, adjustments, and the balance month by month.
  - **Pay** (`payroll.view`): their pay account (what the shop owes them, advance, food allowance by week, overdue salary) and their payslips; a payslip opens as a document and its Back returns here.
  - **Reviews** (`performance.manage`): the reviews of them this person writes, with Start a review and Write.
  - **Records** (`staff.view`): documents on file, letters, assets held, incidents and training, improvement plans, recognitions and the records the viewer may see.
  - A tab shows only to those the same view was already for, and the server sends nothing else: a manager has no Pay tab and is never shown overtime (16.4). Each tab is the same figures as its own page (Attendance, Leave, Salaries & payslips, Reviews), read when the tab is opened, never worked out a second time.
  - The tab shown is kept in the address (`#/staff/one?id=…&tab=attendance`), so Back and a reload return to it.
  - **A person's name is a link to this page at the right tab**, for those who may open staff pages: on the attendance board and the corrections list (Attendance), Today's team (Attendance), the leave balances and the list of applications (Leave), Salaries & payslips and To pay's salary and food lines (Pay), and Reviews (Reviews). The earlier address of a person's attendance (`#/attendance/person?id=…`) shows this page at Attendance; for someone with `attendance.view` but not `staff.view` it shows the month alone, as before.
- **Own details.** People can change their own phone, email and address (`profile.self_edit`, on; can be set per person). The change waits until a manager approves it (a shareholder for a manager's own); the person is told. Their second phone, skills, languages and computer skills they change themselves, saved at once and logged.
- **Probation** (3 months, `leave.probation_months`) is decided by a manager: **Confirm** (earned leave counts from confirmation), **Extend** by a number of months with a reason, or **Not confirmed** with a reason, which opens a termination under Leaving. Each decision is kept on the record with who and when. Home reminds managers of probation dates, including extended ones.
- **Print staff file:** the CV page plus the person's documents, as one PDF.
- **Photo ID card:** each staff member's card, made by the app from their record, in Biblion's own look (its membership cards and posters: square capital labels, dotted lines, sage and black on white). It is upright, at the standard card size (54 × 85.6 mm). **Front:** the title, the photo in an arch, name (English and Bangla), designation and department, staff number, **blood group**, mobile, and a valid-until date; no logo or address. **Back:** the logo; NID number, present address, permanent address, an emergency contact and the joining date; room to sign above the authorised signature line; and "If found, please return to" with the shop's address, phone and email together (Settings → Shop). It downloads print-ready as a PDF, front and back side by side with cutting marks, three people to an A4 page. The blood group is asked when recruiting and carried onto the staff record when the person is hired. *(owner's choice, 7 Dec 2026: titles and labels are now in Roboto Mono, the lettering nearest the word in the logo, in normal letters, with Anek Bangla semibold at normal width in Bangla; this replaces the square capitals and the condensed Bangla face everywhere, printed pieces included.)*
- **Lists made at the first setup** (S3): departments, designations with their responsibilities, employment types, document categories.

### 16.2 Documents, job descriptions, procedures and letters
- **Staff documents** are filed by category (S3), each sensitive or not, visible to the staff member or not, with expiry or not, and needed at onboarding or not. Documents are versioned (a new version supersedes the earlier one); expiry is reminded (30 days, `documents.expiry_reminder_days`).
- **Job descriptions:** drafted from a designation's responsibilities, issued to the person, and signed; each change is a new revision, acknowledged again.
- **Procedures (SOPs):** published for everyone or chosen people; each person acknowledges them ("I have read and understood this"); changing one makes a new version, acknowledged again. Each person reads theirs under Notices.
- **Announcements:** published by managers for everyone, staff only, managers and shareholders only, or chosen people; they can ask for acknowledgement, carry attachments, and stay on Home until a date. Unread ones are at the top of everyone's Home (5.1). Opening one marks it read; managers see who has read or acknowledged.
- **Letters** from templates in Setup → Letters: offer; appointment; experience certificate (the conduct sentence can be changed or removed each time, `letters.experience_conduct`); release letter. Templates are plain text (the first line is the title, a blank line between paragraphs) with placeholders such as `{{name}}`, `{{position}}`, `{{joined_on}}`, `{{salary}}`, `{{hours}}`, `{{left_on}}`, `{{today}}`, filled from the record; a misspelt placeholder is refused when saving. An issued letter keeps its words and prints on the letterhead. Offer and appointment letters need staff editing; experience and release letters need the leaving permission and a last day.

### 16.3 Roster and shifts
- **Shifts** are named hours (templates made at the first setup: Morning 09:00–17:00, Day 11:00–19:00, Evening 15:00–23:00). Each shift can have **places** (a full shift refuses more people) and be **limited to designations**. Each person can have their **own list of shifts**; choosing others needs a manager.
- **The roster** is set by managers: a shift, a day off, or usual hours on any person's date. The week starts on Saturday. Schedules can be approved or cancelled.
- **Filling the roster from a weekly pattern:** a manager chooses a person, dates (from today, up to 62 days) and, for each weekday, a shift, a day off, usual hours or "leave as it is" (for example Sat–Wed Day shift, Thu Morning, Fri off). The roster is filled; leave, public holidays, days the person marked unavailable and days already set by hand (unless the manager asks to replace them) are left alone, and the skipped days are listed with why. Places, designations and opening hours are checked as usual; short rest is counted and shown after (owner's choice, 8 Dec 2026).
- **Opening hours:** 11:00–23:00 (`attendance.shop_open`, `attendance.shop_close`), on the open days (`org.open_days`, every day). A shift outside these hours (opening prep, an evening event) needs approval (`hours.outside_hours_approval`: a manager to start; an owner; or none).
- **Expected work for a person on a day**, most important first:
  1. approved full-day leave (half-day leave halves the hours);
  2. a public holiday when the shop is closed;
  3. the roster for that date (including swaps and day-off moves);
  4. their usual hours and weekly days off.

  Attendance uses this, so leave and closed holidays never show as absent; someone working on a day off is never marked late.
- **Choosing shifts:**
  - Staff can choose a shift from tomorrow up to 7 days ahead (`selection.advance_days`), and are asked "Which shift tomorrow?" right after punching out. At 23:30 (`selection.reminder_time`) missing choices are flagged to managers. Staff can be stopped from choosing (`rota.self_select`).
  - **Every choice is confirmed** by a manager or a shareholder (a manager's own by a shareholder); nobody confirms their own.
  - **Short rest** (under 8 hours between shifts, `selection.min_rest_hours`) is a **warning only**, shown to the person choosing, the manager deciding, and a manager setting the roster. Rest counts from the actual punch out, else the planned end, and both sides are checked: before the chosen shift and before the next one.
  - **Unavailable days:** staff mark days or weekdays they can't work, or are available only part of ("only 15:00–23:00", or "not before 3 pm": a free-from time, a free-until time, or both), with a note (`rota.self_unavailable`, on; can be set per person). A choice on one, or a shift outside the available hours, needs a manager's OK, and managers see it; the rota warns a manager setting a shift or usual hours outside the free hours (owner's choice, 8 Dec 2026).
- **Shift swaps:** one person asks, the colleague agrees, then a manager decides; both days swap.
- **Weekly day-off moves:** to a working day in the same week, asked at least 1 day ahead (`exchange.min_notice_days`), decided by someone with the holiday-approval permission. A manager can assign, resolve or override them.
- **A day off owed:** a manager who puts someone on a shift on their weekly day off gives a reason, and a replacement day off is recorded as owed. The person is told. Managers see every day off owed, and resolve each by giving a replacement day or settling it with a note. The person sees their days off owed on their leave page and the rota, and can ask to take one on a working day, with the day-off-move notice, decided like other rota requests; putting the day back to a day off cancels it. A weekly pattern never makes a day off owed (owner's choice, 8 Dec 2026).
- **Public holidays:** a list per year (empty to start). On a holiday Biblion is open and only rostered staff work (`holidays.treatment` = open_scheduled); "closed" means nobody is expected and leave doesn't count those days; "normal" is an ordinary day.

### 16.4 Attendance
- **Overtime is for shareholders to see** (owner's rule, 3 Dec 2026): managers and staff are not shown overtime, their own included, on the punch card, attendance, Today's team, reviews or the hours report. A payslip still shows overtime pay where the shop pays it.
- **Punching:** punch in, take a break, back from break, punch out; from the person's **own phone**, on Home. Repeat taps within 120 seconds count once (`attendance.duplicate_window_sec`). The main button is the next sensible punch, and punching out before the shift's end asks first (5.1; owner's choice, 2 Dec 2026).
- **The shop's punch device** (off to start, `attendance.device_enabled`): a shareholder can turn it on, and a manager then makes a tablet or phone a punch device. With nobody signed in, it shows everyone with a PIN. Each punch is signed with the device's secret and a key from the person's PIN (PBKDF2, then HMAC-SHA256); the PIN never leaves the device and the server keeps only its hash; 5 wrong PINs lock that person's PIN for 15 minutes. The device needs no location. People set their own PIN.
  - **A punch it couldn't send** (a PIN typed wrongly while offline) is listed on the device. Removing one asks for a reason, which the activity log keeps with the person and time (owner's choice); it needs the connection.
- **GPS:**
  - The distance to Biblion's location is measured. The location is set by standing inside Biblion and tapping "Use this device's current location".
  - The punch must be within **50 m** (`gps.radius_m`), with the reported accuracy within 100 m (`gps.max_accuracy_m`); a rougher fix counts as outside.
  - **Outside the area** (`gps.exception`): the punch is allowed with a reason and waits for a manager's check (starting value); or it is blocked and the person asks for a correction.
- **Punches outside opening hours** wait for a manager's check.
- **Time:** online punches use the server's time; the device's time and the difference are stored too.
- **Offline punches:** saved on the phone and sent later; the clock difference is measured and adjusted; differences over 5 minutes are flagged (`attendance.clock_skew_flag_min`); out-of-sequence punches are flagged; punches older than 7 days are refused but kept (`attendance.offline_max_age_days`). They stay **provisional** until a manager validates them, unless clean offline punches are accepted automatically (`attendance.offline_auto_validate`, off). Repeats are removed by id and by the short time window.
- **Breaks** are recorded and shown, and **paid** (`breaks.paid`, `breaks.mode` = recorded); other choices: not deducted, a fixed break after some hours (`breaks.fixed_minutes`, `breaks.min_work_for_fixed`), or the shift's planned break. **Out from a break** is allowed: the break ends at the punch out and is paid; it is flagged for a manager only when before the shift's end. A break never followed by anything is "No punch out".
- **Required hours** come from the designation (or the person's own setting), or from the shift length (`hours.required_basis`).
- **Flexibility** (for example the barista's ±1 hour, per designation; `hours.flex_mode`): not applied, the raw difference is reported (starting value); no shortfall or overtime within ±flex; only time beyond flex counts; or a start/finish window.
- **Lateness and early leaving:** grace 0 minutes (`attendance.late_grace_min`, `attendance.early_grace_min`); never measured for designations with a flexible start.
- **Incomplete punches.** "No punch out" 120 minutes after the shift's end (`attendance.incomplete_after_min`). An unfinished punch on a past day reports no shortfall until corrected.
- **The day's result:**
  - Punches are paired into sessions; an overnight session belongs to the day it started.
  - Required minutes count only on scheduled working days: half for approved half-day leave, zero for leave and holidays.
  - **Hours short and overtime** are summed separately, never netted, and never cut pay by themselves.
  - **Statuses:** present, absent, late, early departure, half-day; approved leave, weekly holiday, public holiday, off-day; incomplete punch, correction pending.
  - A half-day threshold is optional (`attendance.half_day_pct`, blank).
  - The average break taken (a day, or per day over a period) is shown.
- **Attendance is always worked out from the punches**, never stored as a summary, so it can't drift from them.
- **Corrections:** the person asks for a correction (a missing punch, or one replacing a wrong one) with the real time and a reason. A manager decides (a manager's own, a shareholder); nobody decides their own; "Not accepted" needs a note the person sees. A manager can add a missing punch directly. Nothing punched is ever changed: corrections add or void events through approved correction records, and validation decisions are stored beside the punch.
- **The attendance board** shows the team for today.

### 16.5 Leave and holidays
- **Leave types** (made at the first setup, S3; more can be added): each is paid or not, taken from the earned balance or not, allows half days or not, and requires an attachment or not (for example a medical certificate).
- **Half-day leave** is the first or second half of one day; it counts 0.5 and halves the hours expected.
- **Earned leave:**
  - **1.5 days a month** (`leave.rate`) after probation is confirmed;
  - credited by calendar month (`leave.timing` = calendar_month; the other choice is at the end of each service month);
  - part months: by days (`leave.partial`; other choices: the full 1.5 days, or none);
  - counted in **working days** (`leave.day_counting`), so days off and closed holidays don't count;
  - no negative balance (`leave.allow_negative`, off), counting waiting requests.
  - The balance is worked out when shown (earned + adjustments − approved leave from the balance), so re-runs and rule changes never double-credit.
- **Applying and deciding:** apply (with the attachment if the type requires it), cancel (until it starts; after that by someone who may decide it), decide (by the ladder), override a decision (a shareholder, with a reason). A manager's own leave goes to a shareholder. Leave overlapping other leave is refused. A manager can record leave for someone directly.
- **Balances** are adjusted only by shareholders, with a reason, never their own (for example opening balances: "Opening balance from the earlier HR records").
- **Leave calendar**, and each person's **overall leave record** (every application, decision, adjustment and balance).
- **Effect of approved leave:** it moves one-person tasks to the working day before (section 5.5).

### 16.6 Salaries & payslips (owner's choice, 2 Dec 2026)
- **The month** is the accounting month (section 4.4).
- **Salary structure:** parts (basic, allowances by name), a food allowance rate of the person's own (optional), overtime (on or off for the person, with an hourly rate), the payment method and account (cash, bKash, Nagad, bank), each change effective from a date. A salary change made by a manager waits for a shareholder.
- **Overtime** can be paid only when the shop allows it (`payroll.overtime_paid`, off) and it is on for the person; the hours to pay are chosen when issuing.
- **A payslip** per person and month:
  - divisor: the days in the period, or 30 (`payroll.unpaid_divisor`; "no adjustment" is a third choice);
  - base: the salary for a whole period employed (by the days of each salary when it changed); otherwise each employed day's salary ÷ divisor;
  - unpaid cut: salary ÷ divisor × (unpaid leave days and absent days the issuer chooses to cut); absences are never cut automatically;
  - overtime pay: hours chosen × the hourly rate;
  - payroll adjustments (one-off additions or cuts for the month, approved by a shareholder);
  - net = base − cut (never below zero) + overtime + adjustments.
- **Drafts and issued payslips:** a draft follows attendance and leave, recalculated nightly and on request. Once a shareholder issues it, its figures stay as they were; to change it, cancel it with a reason and issue it again. Nobody issues their own.
- **Each person's pay account:** what the shop owes them (opening + issued payslips + food allowance earned + settlement − pay given − deductions) and their advance (opening + advances − deductions), worked out when shown.
- **The month's payroll at once:** someone with payroll permission prepares every active person's payslip for a month in one step, reviews the list (each line opens its payslip), and a shareholder issues them all with one approval. Issuing one person at a time stays possible. A payslip already issued for that month is left as it is; nobody's own payslip is issued by themselves. The list shows each person's net pay and what to look at (absent days not cut, unpaid leave, overtime, a part month, no way of paying set); issuing all cuts unpaid leave, cuts no absent days and pays all the overtime, so a person needing other choices is issued on their own first (owner's choice, 8 Dec 2026).
- **Payslips** as PDF and Excel, on the letterhead. **Paying:** once the payslip is issued (owner's choice, 3 Dec 2026), from To pay or the payslip, in the small pay form (6.9). **My pay** shows each person their payslips, pay account, food weeks and what has been paid, and anything overdue.
- **Salary payment receipt:** each salary payment makes a one-page receipt (who, the month, the amount, how it was paid, the date) as a PDF on the letterhead, kept in the person's staff file and shown in My pay. It is made in the person's language; a corrected payment gets a new receipt and a cancelled one loses it. Only the person and those who see payroll can open it (owner's choice, 8 Dec 2026).
- **Asking for an advance:** a staff member asks from My pay with the amount, a reason and the suggested instalments. It is decided by the ladder among those who pay staff (a manager's own by a shareholder), on Salaries & payslips; one request waits at a time (owner's choice, 8 Dec 2026). It can be declined with a note the person sees. Approving it offers the advance payment filled in on the money screen; the instalments are suggested as deductions, as for any advance.

### 16.7 Performance
- **Reviews** on a 1–5 scale for each criterion (`performance.criteria`): Punctuality, Task completion, Work quality, Responsibility, Customer interaction, Teamwork, Communication, Policy compliance.
- A manager starts a review for a person and a period. If set (`performance.self_assessment`, on), the person first scores themselves.
- The reviewer scores each point with notes and a summary, beside the period's figures from attendance and tasks: days worked, late, absent, on leave, hours short and overtime, the average break, tasks done on time, not done and missed.
- Sharing keeps the figures as they were. The person sees the scores once shared, and acknowledges with a comment.
- Nobody reviews themselves, and a manager's review is a shareholder's.
- **Improvement plans** (goals with dates) and **recognitions**.
- **Disciplinary records** (warnings, actions) are sensitive.
- **Biblion Stars** (a monthly award, managers and staff together): points from what the app already records — each task done (more when on time), each day worked on time or late (an absent day takes points away), and shared reviews; the weights are in Setup → Biblion Stars. Badges (perfect attendance, on-time ace, top review, task master) and tiers: Bronze from 50 points, Silver from 150, Gold from 300. A staff member's Home shows their own place and points (owner's choice, 2 Dec 2026: no Stars card at the top of Home); the Stars page shows the board with how each person's points came, and earlier months. A month is kept as it stood when it ends; a shareholder then decides what its winner gets: recognition, a bonus on the payslip (a salary adjustment, approved as usual) or a gift noted by hand.

### 16.8 Recruitment and onboarding
- **Vacancies** (optional): title, designation, openings, description, requirements, opening and closing dates.
- **Applicants:** name, phone, email, **blood group** (carried onto the staff record and the ID card when hired), the vacancy or job, where they heard of it, the CV (kept as uploaded), a standard form filled by management (reading the CV as 14.2 allows), notes.
- **Stages:** new, screening, interview, reference check, selected, approved, onboarding, hired; or rejected, withdrawn (with a reason). Every move is kept with who, when and a note.
- **Interviews** (date, mode, interviewers, scores of 1–5 for skills, communication and attitude, a recommendation) and **reference checks** (referee, how they know them, outcome) are optional records.
- Stages can be skipped forward up to selected, never moved back. Selected applicants wait on Home for a shareholder's approval.
- **Approved** is a shareholder's decision; the offer (salary, start date) and letters follow.
- **Onboarding:** starting it makes a draft staff record from the applicant (job, offer, phone, email, blood group, the CV filed as their CV paper) and a checklist: the steps in `onboarding.steps`, ticked with who and when, and the documents marked "needed at onboarding", done by adding them to the staff file. It shows whether the sign-in is linked and the punch PIN set. **Activating the record hires them** and ends onboarding; with needed documents missing only a shareholder can activate it, with a reason. Withdrawing during onboarding ends the draft record. Tasks held for the position are handed to the new person.
- Recruitment is for managers and shareholders (names and phones are personal).

### 16.9 Other records ("Assets & more")
All optional:
- **Assets:** name, category, serial, purchase date, value, condition, who has it.
- **Incidents and complaints:** what happened, who, severity, actions; customer complaints.
- **Training sessions:** title, date, trainer, attendees.
- **Expense claims:** paid through an expense (section 6.4).
- **Management notes** about a staff member (sensitive, owners).

### 16.10 Staff overview and reports
- **Staff overview:** headcount, who is in today, probation dates, leave, birthdays and alerts.
- **Former employees:** everyone who left, with their whole history and documents.
- **HR reports:** daily attendance; working hours, hours short and overtime; leave balances and transactions; weekly holidays and day-off moves; schedules; tasks; performance; salaries & payslips; staff list; employment (joins, leavers, headcount). They are on the Reports page (permission `reports.view`, managers and shareholders to start), each on the letterhead, printed or saved as PDF, and downloaded as Excel; payroll is the payroll report (payroll permission). Schedules show at most 31 days at a time.
- **HR report filters:** besides the person and the dates, every HR report can be narrowed by department, designation, and current or former staff. The filters chosen are named in the report's title, on screen, in Excel and in PDF.

### 16.11 When a staff member leaves
- **Starting it.** A manager or owner records a resignation, termination, end of contract, retirement or other (with a note), or the employee resigns from My settings → Resigning (notice date and last day). Notice not served is deducted for resignations only. It is approved up the ladder (a staff member's by a manager or shareholder, a manager's by a shareholder). It can be withdrawn. Accepting sets the last day; pay counts up to it.
- **Notice required:** 30 days (`separation.notice_days`; owner's choice, 1 Dec 2026).
- **Step 1: hand over tasks.** Every open and repeating task of the person is listed. Each goes to a person, a role or a team; or is **held for the next person who joins in the same position** (given to them when their onboarding completes); or is cancelled (a repeating one ended) with a reason. The person can't be archived until every task has gone somewhere. Tasks are never made after the last day.
- **Step 2: final settlement**, from payroll and the money records:
  - salary and allowances owed to the last working day (every payslip up to it issued first);
  - food allowance owed;
  - **unused leave, decided case by case** (owner's choice; `separation.leave_encash` = ask): a shareholder chooses pay out (days × daily rate) or leave out, with a reason kept on the statement;
  - **notice not served, deducted** (owner's choice; days short × daily rate) (`separation.notice_deduct`); a shareholder can waive it for one person, with a reason;
  - adjustments a shareholder adds, with a reason;
  - less advances and dues owed to the business.

  "Confirm the settlement" puts the leave, notice and adjustment lines into the pay account. The net is paid with the usual staff pay kinds (a deduction for the advance, then Salary paid), offered filled in. The card shows "settled" once paid. A settlement can be reopened with a reason.
- **Step 3: clearance.** Equipment, money, documents, keys and access, each ticked off; "Open tasks handed over" ticks itself. An exit interview can be recorded (optional).
- **Step 4: closing documents:** settlement statement (PDF and Excel, any time); clearance certificate; experience certificate (a shareholder sees the conduct sentence first and can change or remove it); release letter, once clearance is complete. All are kept in the person's staff file.
- **Complete and archive** (after the last day) marks the person "Left", disables the sign-in, cancels future shifts, and skips or ends anything still open of theirs. Nothing is deleted: the person moves to Former employees with their whole history.
- People who left in the last four months stay on the leaving list, so their certificates can still be made.

### 16.12 My work (every staff member)
- My schedule (with shift choices, swap and day-off move requests, unavailable days).
- My attendance (with correction requests).
- My leave (balance, applications, overall record, days off owed). Home shows the leave left in half days, rounded down ("2½ days of leave left"); the exact figure stays on the leave page and in reports (owner's choice, 8 Dec 2026).
- My pay (payslips, payment receipts, pay account, food weeks, overdue, asking for an advance).
- My profile (with detail changes and staff number), my documents, my PIN.
- My tasks; Notices (announcements, procedures, job description).

People always work with their own items without a permission, and never see anyone else's.

---
## 17. Reports and downloads

### 17.1 Reports
One Reports page, with tabs. Each person sees only the reports their permissions allow. Where a report is chosen they are listed under Money, Vendors & publishers, Books, Events and Staff, in that order, the daily report first (owner's choice, 8 Dec 2026).

- **Accounts:**
  - daily report; monthly accounts (with profit by area and break-even);
  - shareholders' monthly report; salary; salaries & payslips (owner's choice, 2 Dec 2026); loan register; due and advance list;
  - all money in and out (every movement, with totals by account, kind and area; entries waiting for approval included and marked);
  - payables reconciliation (section 6.10);
  - Match a statement (section 6.14).
- **Books:** section 10.9.
- **Vendors and publishers:** vendor statement, vendor tracker, vendor purchases (9.1); publisher statement, publisher tracker (9.2).
- **Utility bills:** section 6.4.
- **Events: income, cost and result** (owner's choice, 2 Dec 2026): one row for each of the shop's own events whose day is in the dates: date, title, type; places registered, confirmed and came; collected, other money in, refunded, spent, and the result (a loss is a minus); with totals. The figures are the same as on each event's Money tab (13.2). A cancelled event is listed only if money moved for it. For those who see all money.
- **HR:** section 16.10.

Reports stay whole, not paged, for printing and download. Every report can be a report-printing task.

### 17.2 One report, three ways
- Each report is built once on the server, as one model, and the screen, print, PDF and Excel all show that same model: the same columns, figures and totals.
- **One Download button everywhere**, which asks **PDF or Excel**. Excel keeps numbers as numbers (so they can be added up and filtered) and totals in bold; it is made by the app's own small writer, with no library.
- **Excel is offered for** every report and statement, orders to publishers, payslips, month-end reports and settlement statements. Letters, job descriptions and CVs stay PDF only.
- **PDFs** are made on the server from HTML, on the A4 letterhead in Biblion's own look (owner's choice): the logo on the left; the tagline, the address, phone and email on the right (Setup → Business); a thin line under it; the title; the document's details (person, reference, date) in a pale green box; table headings over a dotted line, totals on pale green; signature lines where a document needs them; a thin foot line with "Biblion" (and, on printed pages, the page number). The app's own printed documents (letters, payslips, statements, the staff file) use the same letterhead. They use Bangla-capable fonts, keep column alignment, include totals rows, mark waiting entries with "*" and a footnote, and carry a marker on sensitive exports ("Confidential: for Biblion's managers and shareholders only" under the head of the PDF and at the top of the Excel: customer lists and event registrations). Their colours come from the app's design tokens. The tagline, title and table headings are in Roboto Mono semibold in normal letters, with Anek Bangla semibold at normal width in Bangla (owner's choice, 7 Dec 2026; this replaces the square capitals). PDFs that Google makes carry the same fonts inside the page (`server/fonts`); whether Google's PDF maker honours them is to be checked on the real installation, else headings fall back to Courier New (owner's choice, 7 Dec 2026).
- **Printing** opens a new tab and prints. If pop-ups are blocked, the app says how to allow them (the icon in the address bar) and saves the file instead. Printing from a report-printing task records the print, and the task can then be done.
- **Every printable is A4** (owner's request): letters, payslips, reports, tickets, posters, ID cards and every page printed from the browser.
- **Email.** Orders to publishers, library files, documents and reports can be emailed from the app. A report's "Email" sends its PDF, and the Excel too when ticked, with an optional message, to an address typed or picked from the vendors, publishers and users that have one. Only someone who can see the report may send it; it goes through the mail queue and the daily email limit (kept in the outbox when the limit is reached), and each sending is in the activity log with the report and the address (owner's choice, 8 Dec 2026).
- **WhatsApp** sharing is text only: café orders, customer "book arrived" messages.
- **CSV safety.** CSV exports put an apostrophe before cells that start with `=`, `+`, `-` or `@`.

---

## 18. Offline use, caching and sync

### 18.1 What works offline
- **Saved offline and sent later:** money entries; the daily shift; book sales; café counts and waste; customer orders; marking a task done and task comments; attendance punches (from phones and the punch device); own-detail changes.
- **Never offline:** approvals and closings; imports and deliveries; photos (a paper on "Save a paper" is the one exception, next line); anything that changes permissions.
- **Papers wait for a signal** (owner's choice, 8 Dec 2026): a paper chosen on "Save a paper" without a connection is kept on the phone and sends itself later (18.6c). What the server does with it (reading it, preparing an entry) happens when it arrives.

### 18.2 The app on the phone
- **Installable** (Android: Install app; iPhone: Add to Home Screen). It needs HTTPS.
- **The app shell is cached:** the hashed script, stylesheet and images are served from the phone first; the page waits at most 2.5 seconds for the network, then uses the cached copy; server calls are never cached by the shell; a new release replaces the cache.
- **Version handshake.** The app sends its contract version with each call. An app too old for the server is told to update, and refreshes itself.
- **Quick start.** The app opens with the profile saved on the phone, and refreshes it in the background. A list page seen in the last 5 minutes comes back at once, then refreshes quietly. Fonts load without blocking.

### 18.3 Cached figures
- **What is cached:** the start-up data, Home, task lists, book lists and the café count sheet, kept per signed-in person and used when offline.
- **Age:** working from the cache shows "Figures from <time>". Offline forms don't rely on lists older than a set number of hours without saying so.

### 18.4 The queue
- **Each queued item** carries its own operation id, the owner, when it was made, the action, the details and a label, any record it depends on, tries so far and the next try time, its state (waiting, sending, needs input, failed or done), and the last error.
- **When an entry is saved offline** the person sees "Saved on this phone".
- **The connection light** on the top bar shows online or offline and the number waiting; orange while something waits; tapping it opens "Saved on this phone".
- **"Saved on this phone"** lists each item: send now, edit (the same form, filled in), remove (with a reason), and answer a question.
- **While an item is being changed** on its screen it is held back from sending (for up to 15 minutes, or until the list is opened again). If it went from another tab meanwhile, the change is not saved and the person is told to correct the entry instead. An item being sent can't be changed or removed. A removal's reason is kept before the item leaves.

### 18.5 Sending
- **When:** when the connection returns, when the app comes back into view, and every 60 seconds while online.
- **Whose items:** only the signed-in person's own items, oldest first, one at a time, each with its original operation id.
- **No doubles:** only one tab sends at a time (a lock across tabs); **the operation id is stored on the record and kept for ever**, so an item is never applied twice, however old it is.
- **Every reply to a change has a clear status:** **saved** (with the record id), **needs input** (with the warnings and fields), or **rejected** (with the error).
- **"Needs input" keeps the item** and puts it in front of the person, with the same duplicate and approval dialog as when online. **Entries are never dropped.**
- **The same checks run** as when online: the duplicate guards, a Loyverse upload made meanwhile, a daily shift already entered for that date.
- **Corrections:** an offline correction of a record that was changed meanwhile fails clearly ("this entry was changed by X").
- **Order:** an item can depend on another; the server accepts an id made on the phone for a new record, so a correction queued after its original works.
- **Retries:** every call is retried twice on a network error (0.6 s, then 1.2 s) with the same id; after that, network errors wait longer each time; other errors are counted, and the item is marked failed after a set number of tries.
- **Messages:** "N entries saved offline were sent", and how many need attention; "Not saved: … (see Saved on this phone)".

### 18.6 Signing out and shared phones
- At sign-out, the app warns about unsent items, then clears everything that person's sign-in cached on the phone.
- On first launch after an update, pending items are sent or exported before stores are cleared.

### 18.6b Drafts: nothing typed is lost (owner's choice, 2 Dec 2026)
- The long forms keep what is typed on the phone while the person types: the money entry, a delivery, book sales, a customer order, the draft of an order to a publisher, a café supply order's draft, the café count and the daily shift. A draft belongs to one person, one form and what that form is about (its kind and the figures it was opened with, its day, its task, its record). It is never sent to the server.
- **Opening the form again** shows what was typed, with a line at the top: "Carried on from where you left off (kept on this phone, <day and time>)" and **Start again**, which throws the draft away.
- **Leaving such a form** with something typed asks nothing: it leaves, and a message says "Kept on this phone. Open the form again to carry on." A reload, or the phone closing the page, keeps it too. Other forms (dialogs, Setup pages) still ask before leaving.
- **A draft is removed** when the form is saved (or saved on this phone to send later), when Start again is tapped, when the person signs out (with the rest of what the phone kept for them), and after 7 days.
- No form with a password or PIN, nothing from signing in and nothing from Setup keeps a draft. A photo is not part of a draft; none of these forms holds one (a bill photo goes straight to Documents).

### 18.6c Papers waiting on the phone (owner's choice, 8 Dec 2026)
- **Kept:** with no internet, or when the server cannot answer just now, a paper chosen on "Save a paper" is kept in the phone's own database (IndexedDB) as the file itself with its name, type, size and time; not in the queue of entries (18.4), not in the page cache. Photos are made smaller (and joined into one PDF when asked) before they are kept.
- **Limits:** 20 papers or 50 MB waiting for one person on one phone; no paper over 10 MB. A full phone says so.
- **Shown:** the page says "No internet. N papers are waiting on this phone and will send themselves." and lists each one with "Remove" (asked once; the file is deleted from the phone). The one being sent can't be removed.
- **Sent:** at the moments of 18.5 (connection back, app back in view, every 60 seconds while online), when the app starts and when the page opens; oldest first, one at a time, one tab only, each with its own operation id. A sent paper joins "Just uploaded"; with another page open, a message says how many were sent.
- **Answers:** saved: off the list. "This file was uploaded before": counts as sent, off the list, with a link to the earlier upload. Refused (too big, wrong type, no permission): off the list, shown with the reason. No connection: everything stays. The server busy or failing: the paper stays, is tried a little later each time (5 seconds, doubling, 30 minutes at most), and the later ones wait behind it.
- **Whose:** a waiting paper is its chooser's. Another person signed in on the phone neither sees nor sends it. It goes when its own person signs in there again; another person's paper still unsent after 30 days is deleted. Signing out sends nothing and leaves the waiting papers on the phone.
- **Shared papers** (14.1) wait in the same store as nobody's until the signed-in person's upload page takes them; one nobody takes is deleted after 30 days.

### 18.7 Shared files
Files shared or dropped into the app wait on the phone until the upload page picks them up.

---

## 19. Live updates

- **For the person acting:** summaries and decisions update at once.
- **For others:** other open screens refresh within about 30 seconds (the free setup has no push service). The server keeps a change number for each area (money, books, café, HR, core); the app checks them every 30 seconds while visible, together with the unread notification count. When one moves, only what changed is redrawn, off-screen, keeping the scroll position.
- **Forms are never interrupted.** A page is never redrawn while a dialog is open, a field has focus, or a form has been changed.

---

## 20. Screens and how they behave

### 20.1 Menu (by subject) (owner's choice, 2 Dec 2026)
The menu names subjects. A subject's pages are its tabs. The menu is the same on a phone and a computer.

| Subject | Tabs, in order (those after the bar are under "More" on a phone) |
|---|---|
| Home | |
| Tasks | Announcements · Tasks · Repeating (the subject opens on Tasks) |
| My work | Rota · Attendance · Leave \| Pay · Reviews · Expense claims · My job & procedures · Biblion Stars · Resigning |
| Money | Money in & out · To pay · Closing \| Vendors & publishers · Expense claims · Shareholders · Match a bank statement *(owner's choice, 8 Dec 2026)* |
| Books | Book list · Sales · Deliveries \| Customer orders · Orders to publishers · Stock count · Stock changes *(owner's choice, 8 Dec 2026)* |
| Café | Daily count · Supply orders · Items |
| Customers | Customers & cards · Emails to customers |
| Events | Our events · Space bookings · Gate *(owner's choice, 8 Dec 2026)* |
| Staff | Everyone · Attendance · Rota \| Leave · Salaries & payslips · Overview · Reviews · Biblion Stars · Incidents, training & assets · Hiring · Leaving *(owner's choice, 8 Dec 2026)* |
| Documents | To check · All documents |
| Reports | |
| Setup | one page of all settings, grouped and searchable (business & policies, accounts setup, users & permissions, approvals, attendance, leave, salaries & payslips (owner's choice, 2 Dec 2026), books, café, reading documents, letters, the activity log, backup). The sections run (owner's choice, 8 Dec 2026): The shop · Display · Signing in · Approvals · Day and month closing · Books · Café · Customer cards · Event pages and payments · Tasks · Attendance · Leave and rota · Salaries & payslips · Leaving · Biblion Stars · Reading documents · Backups. Getting started is listed first among its pages, then (owner's choice, 8 Dec 2026) Users · Setup: money · Recurring expenses · Café setup · Setup: event partners · Setup: task categories · Setup: HR lists · Leave types and holidays · Punch devices · Settings: letters · Settings: reviews · Settings: onboarding · Activity log · Backup. |

- **Who sees what:** a person sees a subject when one of its tabs is theirs. The subject opens the first tab they may open. Nobody is shown a link to a page they may not open.
- **One place for one person:** Rota, Leave, Reviews, Expense claims and Biblion Stars are under My work for someone who only has their own, and under Staff (Money for claims) for someone who manages them. Never both. Announcements are with Tasks for everyone; My work shows only to someone with a staff record.
- **Closing** is the day's closing. Links at its top open the Daily shift and, for those allowed, Month closing. For someone who enters the shift but may not close the day, the tab opens the Daily shift.
- **Pages off the menu** keep their addresses and open from their tab's page: Today's team from Staff → Attendance; Former employees and Contact detail changes from Staff → Everyone; Record a delivery from Deliveries; Take a customer order from the Book list, Customer orders and the + menu; Upload a document from To check and the + menu.
- **No "Go to…" box** (owner's choice, 2 Dec 2026): the menu is twelve entries, and Search finds any page by its name (20.2b).
- **The foot of the menu:** the person's name and role, then My settings, the language switch (on a phone) and Sign out.
- "Saved on this phone" opens from the connection light on the top bar.
- Every old address still opens.

Actions live in the pages that use them: the Loyverse upload in Book sales, Daily shift and Café closing count; book approvals in Home → Waiting for you; staff documents on the staff profile and in Documents; reports on one Reports page.

### 20.1b Tabs (owner's choice, 2 Dec 2026)
- **A subject's tabs** show in a strip above the page, on every page of the subject, for a person with two or more of them. A person with one tab there sees no strip.
- **Each tab is a link.** The tab of the page shown is marked, and stays marked on the pages opened from it (an entry, a form, one person's file).
- **On a computer** every tab shows, on one line; where they do not fit, the line slides sideways and its edge fades on the side that has more (owner's choice, 8 Dec 2026; this replaces a second row).
- **On a phone** the first three show, then "More", which opens the rest as a list over the page. "More" closes by choosing, by Escape and by a tap outside. When the page shown is one of the rest, "More" keeps its word and its place and is drawn as the open tab; the page's title names the page (owner's choice, 8 Dec 2026; this replaces "More" carrying its name). Where the strip is wider than the phone it slides, its edge fading on the side that has more (owner's choice, 8 Dec 2026). For a person who lacks some of the first tabs the strip is filled up to three from the tabs after the bar, in their order; and a tab that would be alone under "More" shows on the strip instead (owner's choice, 8 Dec 2026).
- **How tabs look** (owner's choice, 8 Dec 2026; this replaces the square capitals and the typewriter lettering on tabs): plain words in the app's normal lettering on one line; the open tab bold, in the shop's colour, with a thicker line under it; no boxes or pills.
- **Announcements are with Tasks** (owner's request): first on the Tasks strip, and shown at the top of Home. A person's job description and procedures are their own, under My work.
- A page's own tabs (for example a task's history) stay inside the page.
- A page's links to pages that are not tabs are a row of links at its top, never buttons.

### 20.2 Top bar and bottom bar (owner's choice, 2 Dec 2026)
- **A phone's top bar:** the page title on one line · Search (an icon) · Refresh · Notifications · the connection light.
- **A computer's top bar:** the page title · Search (a box, "Search everything") · + · Refresh · Language · Notifications · the connection light. The menu is always open at the side.
- **A phone's bottom bar:** Home · Tasks · + · the person's daily job · Menu. The daily job is the Café count for staff (the Rota without it), the Daily shift for a manager and Money for a shareholder. Someone who may not open theirs gets the first they may of Daily shift, Café count, Money, Rota, Reports. Tasks is left out for someone without tasks.
- **+** offers only what the person may do: Money out, Money in, Save a paper (owner's choice, 8 Dec 2026), Take a customer order, New task. Someone who may do none of them has no +. It closes by choosing, by Escape and by a tap outside.

### 20.2b Search everything (owner's choice, 2 Dec 2026)
One Search finds anything: a page, a setting, a bill, an event, a person. It replaces the menu's "Go to…" box.
- **Where:** an icon in a phone's top bar; on a computer a box in the top bar, "Search everything". Typing the first character there opens the Search page with it, and the typing goes on in the page's own box. There is no keyboard shortcut.
- **The page** has one box, ready to type in. What is typed is kept in the address (`#/search?q=…`), so Back from a result returns to the same results.
- **Pages and settings** come first and at once, also offline: every page, tab and Setup page the person may open, by its name or what it is for (type "leave" or "ছুটি"), and every setting they may change, by its name or its explanation ("opening days" finds "Days the shop is open"). A setting opens Setup with it found.
- **Records** come from the server after a pause of a third of a second in typing, from 2 characters. "Searching…" shows meanwhile. The same words are never asked for twice in a row, and a slow earlier answer never replaces a newer one.
- **What is looked through**, each kind by the same words as its own list's search, and each only for someone who may open that list today:

| Kind | Found by | A result opens |
|---|---|---|
| Staff | name, number, phone, position | the person's page |
| Customers & cards | name, mobile, email, member card number, note | the customer's page |
| Book list | title, author, ISBN, other names, publisher | the book, on the Book list |
| Money entries | amount, party, category, account, note, bill number, date, who entered it | the entry, on Money in & out |
| Vendors & publishers | name, contact, phone, email, what they supply | their statement, on Vendors & publishers |
| Our events | number, title, type, date, venue | the event's page |
| Space bookings | number, title, kind, date; who booked it, for those who may see that | the booking |
| Event registrations | name, mobile, email, registration number, reference code (for those who run events) | the event's page, at that registration |
| Customer orders | number, customer, phone, title, publisher | the order |
| Tasks | title, who it is for, due date, state (one's own, those one gave, or everyone's for those who see them) | the task |
| All documents | name, title, number, amount, what it is filed on, the words read from it (only files the person may open) | the document |
| Announcements and procedures | title and words (only those addressed to the person) | Announcements, or My job & procedures |
| Setup lists (owner's choice, 8 Dec 2026) | a record's name in English or Bangla: every Setup list, and money accounts, expense categories, people who take on due, shareholders, leave types, holidays, shifts in use, teams, kinds of event and the shop's own roles | the page that list is on |
| Repeating tasks (owner's choice, 8 Dec 2026) | title, details, who it is for (for those who keep them) | Repeating tasks |
| Emails to customers (owner's choice, 8 Dec 2026) | number, subject | the email |
| Deliveries (owner's choice, 8 Dec 2026) | date, publisher, challan number (in the open years) | the delivery, on Deliveries |
| Orders to publishers (owner's choice, 8 Dec 2026) | number, publisher, state, date | the order |
| Stock count (owner's choice, 8 Dec 2026) | number, date (the count under way and the last five applied) | Stock count |
| Café items (owner's choice, 8 Dec 2026) | name in English or Bangla, other names, category, Loyverse name | Café items |
| Café supply orders (owner's choice, 8 Dec 2026) | number, vendor, state | the order |
| Loans (owner's choice, 8 Dec 2026) | number, shareholder, note, the day it began; never what is owed (for those who see shareholders' accounts) | Shareholders |
| Expense claims (owner's choice, 8 Dec 2026) | person, category, date, amount, note (one's own; those one is to decide or pay) | Expense claims |
| Leave (owner's choice, 8 Dec 2026) | person, kind, dates, state, reason (one's own; everyone's for those who approve leave; in the open years) | the application on Leave, or one's own Leave page |
| Payslips (owner's choice, 8 Dec 2026) | person, staff number, month; never an amount (one's own; anyone's for those who see salaries) | the payslip |
| Reviews (owner's choice, 8 Dec 2026) | person, period; never a score or a comment (one's own once past the draft; those of the people one reviews) | Reviews |
| Records (owner's choice, 8 Dec 2026) | title, person, date (plans, recognitions, disciplinary records and notes, each only for those its own rule shows it to) | the person's page at Records, or one's own Reviews page |
| Letters (owner's choice, 8 Dec 2026) | title, person, day issued; never the letter's words (for those who see staff) | the letter |
| Hiring (owner's choice, 8 Dec 2026) | applicant's name, phone, email, position, source | the applicant, on Hiring |
| Incidents, training & assets (owner's choice, 8 Dec 2026) | an incident's title, details, customer, actions and people; a training's title, trainer and note (assets are with the Setup lists) | the incident, or the page for a training |
| Leaving (owner's choice, 8 Dec 2026) | person, last day (while on the Leaving page) | that person's leaving |
| Users (owner's choice, 8 Dec 2026) | name, username, state (for those who manage users) | the user, on Users |

- **The kinds come in this order** (owner's choice, 8 Dec 2026): people first (Staff, Customers & cards); then Book list, Café items, Stock count; Money entries, Loans, Expense claims; Vendors & publishers, Customer orders, Orders to publishers, Deliveries, Café supply orders; Our events, Event registrations, Space bookings, Emails to customers; Tasks, Repeating tasks; Leave, Payslips, Reviews, Records, Letters, Hiring, Incidents, training & assets, Leaving; All documents; Announcements and procedures; Users, Setup lists.
- **A person never sees** a result, a count or a group of a kind they may not list: staff get no money entries, staff records, customers, vendors, registrations, customer orders or documents; a manager finds only the money entries they entered and no vendors or publishers. Never looked through: sign-ins and passwords, PINs, devices, the activity log, settings' values, salaries and identity numbers.
- **Each kind** shows its name, how many were found (up to 50, then "50+"), up to 5 rows (the name, and a second line: date, amount, details), and "See all N in …", which opens that kind's list with the search already typed. Order is the list's own: A to Z, or newest first.
- **Money entries and tasks** are looked for in the open years: "Looking in the current year. For older entries use the list's own search." shows once a year has been closed. At most the 2,000 newest of a kind are looked through.
- **Offline:** pages and settings are still found; in place of records: "Records can't be searched without a connection."
- **Nothing found:** "Nothing found for "…". Try fewer or different words."
- **Recent searches** (owner's choice, 3 Dec 2026): while the box is empty, the last 8 different searches that led somewhere (a result or "See all" was opened) are listed under "Recent searches", newest first. Tapping one runs it; "Clear" removes them. They are kept on this phone only, for the signed-in person, and go at sign-out with the person's other copies. Nothing under 2 characters is kept.
- **Small spelling mistakes in names** (owner's choice, 3 Dec 2026): when a kind has no exact match, names in it that are a small mistake away are shown under the line "Nothing matched exactly. Close matches:" ("Rahmna" finds Rahman). A mistake is one letter wrong, missing or extra, or two neighbouring letters swapped. A typed word of 4 letters or more may have one; of 8 or more, two; in English or Bangla. Only names are forgiven: a staff member's, a customer's, a vendor's or publisher's, a book's title and author, an event's title. Never numbers, amounts, mobile numbers, dates, codes or ISBNs, and never a word of 3 letters or fewer. A kind with an exact match shows only its exact matches. The same people see the same kinds, and it costs no more reading. Close matches have no "See all": a list's own search is exact.
- **A list opened from Search** shows the search typed in its box with every filter off; the address then drops it, so Back and a reload keep what the person does next.

### 20.3 States every page and list has
- **Loading:** the current content stays while reloading. Only the newest request may draw, so a slow earlier reply can't overwrite a newer one.
- **Empty:** a short sentence saying why the list is empty and what to do next. A list emptied by a search or a filter offers "Show everything".
- **Error:** a toast for actions; errors from saving a dialog in the dialog's footer; field errors beside the fields; when a form fails, the message stays and the busy state ends.
- **Offline:** section 18.
- **State chip** on every entry: Checked, To check, Waiting for a shareholder (with the reason), Cancelled, Replaced.
- **Busy buttons:** a button is turned off while its action runs, shows a busy label, then comes back.
- **Dialogs** stack. Escape closes only the top one.
- **Unsaved changes:** leaving a form with unsaved changes asks first, except a long form that keeps a draft (18.6b), which leaves quietly.
- **Help behind an (i)** (owner's choice, 8 Dec 2026): a field's, a setting's or a box's explanation waits behind a small (i) after its label or heading, and opens in a pale box under it: on a computer when the mouse is over the (i) or the keyboard is on it, on a phone with a tap (a second tap, a tap elsewhere or Escape closes it). Errors and warnings are always shown. Screen readers still read a field's help with the field.
- **Loading:** a page that hasn't drawn yet says it is loading. A page that couldn't load says why and offers "Try again".
- **The way back:** a page that is not a tab (an entry, a form, one person's file) shows "Back to <its list>" at the top and lights that list's tab and its subject in the menu; a page with no list of its own shows "Back". Opened from another page than its list, it shows "Back" and leads to that page (owner's choice, 2 Dec 2026).
- **You come back to where you were** (owner's choice, 2 Dec 2026): the app remembers, for each page, the page it was opened from (with that page's tab and filter), through a reload too. A form that has saved goes back there and the message about what happened shows on that page: the money entry, a delivery (else to Deliveries), and, when they were opened from another page, the daily shift, the café count, book sales and a customer order (opened from the menu these stay, showing what was saved). A page opened from the menu, the bottom bar or a subject's tabs was opened directly and comes from nowhere; what + offers comes from the page the person was on. A requisition and a café supply order stay open after saving, since they are then sent or printed.
- **Tabs are remembered:** the tab shown is kept in the address, so Back and a reload return to it.
- **No keyboard shortcuts** (owner's choice, 2 Dec 2026).

### 20.4 Long lists
- **The page bar:** "Page X of Y · N entries", First / Previous / a box to jump to a page / Next / Last, and 25, 50 or 100 a page: 25 to start on a phone, 50 on a computer; the choice is remembered on the device. The bar appears only when a list is longer than one page.
- **The server sends one page at a time**, newest first. Members stay in number order and customers A–Z.
- **The search box** looks through **every** entry, not only the page on screen. A new search or filter goes back to page 1. Every typed word must be found; words of 3 or more characters match anywhere (for example part of a mobile number); shorter words match whole words only ("bill 3" is not bill 30); dates can be typed as shown (5 Nov 2026, or Thu 5 Nov for that day of any year; ৫ নভে ২০২৬ too) or as 2026-11-05; Bangla digits are read as numbers.
- **Back** returns to the same page, rows per page and search.
- **Paged lists:** activity log, money in & out, vendor bills, daily shifts; pay staff and owners, publishers; book sales, deliveries, orders to publishers, stock changes, book stock; café supply orders, documents; customers & cards; recent uploads, customer orders, earlier events; tasks (done, given by me, team); leave applications, attendance corrections, closed applicants, announcements.
- **Not paged:** short or fixed lists, fill-in screens and reports. Notifications keep "Load more".
- **Find on this page (removed, owner's choice of 8 Dec 2026; each long list has its own search and the top bar has Search everything):** a page with 8 or more rows and no search of its own (event types, the Stars board, the café count, waiting lists …) shows a Find box that hides the rows without what is typed. On a computer it is in the top bar beside the title. On a phone it is the first thing in the page, full width, and the title keeps its place (owner's choice, 2 Dec 2026). It stays as it is beside Search everything (20.2b): Search finds records, pages and settings; Find narrows the rows already on the page.

### 20.4a Types and sorting in lists (owner's choice, 8 Dec 2026)
- **Lists that mix different types of things** have, above the list, a button for each type present with its count ("Money 14") and "All N" first. A type's button shows only that type; "All" shows everything. The buttons are outlined pills in the type's colour; the chosen one is filled in the shop's colour. *(replaced, owner's choice, 8 Dec 2026: the pills are now a row of icon tabs; see the last point of this section)*
- **Each row keeps its plain look** and carries a thin strip of its type's colour on its left edge. The lettering stays the normal colour. There is no separate colour key. *(replaced, owner's choice, 8 Dec 2026: the strip is now the type's icon at the start of the row; see the last point of this section)*
- **The colours are few and the same everywhere**, in light and dark: Money green; Buying (vendors, publishers, deliveries, orders) blue; Staff purple; Events and customers pink; Tasks brown; Books and café stock teal. Amber stays for warnings and red for danger. A thing that belongs to none has no strip, and a grey button. *(replaced, owner's choice, 8 Dec 2026: it now has the slate colour and the sliders icon; see the last point of this section)*
- **"Sort by"** offers, list by list, only what its data can order: Most urgent first, Newest first, Waiting longest first, By type, Largest amount first, Smallest amount first, By person A–Z, Due soonest, Unread first, Name or title A–Z.
- **The type and the order last chosen are remembered** for each list, for that person on that device.
- **Where:** the Dashboard's "Waiting for you" (most urgent first to start) and "Checks"; Home's "Waiting for you" (type buttons; its lines, "New for you" and "How today is running" carry the coloured edge); Notifications (types are the parts of the app; newest first to start, also unread first, most urgent first, by type); Search everything (a button for each kind found shows only that kind's box); Money in & out (types are the money screen's groups and the day's sales; newest first to start); Tasks (types by what a task opens; most urgent first to start, also due soonest, by person, by type; earlier tasks newest first, by person, by title, by type); Documents (types are the kinds' groups; newest first to start, also by title, type, amount, person); Customers & cards (members, loyalty, the others; A–Z to start, also newest first, by type).
- **A list the server pages is filtered and ordered by the server** (Money in & out, Documents, Customers & cards, earlier tasks, Notifications): the type and the order are checked against that list's own choices, and a person is shown only what they could already see. A list the phone holds whole (the Dashboard, Home, Tasks, Search) is filtered and ordered on the phone by the same rules.
- **Icons and colours across the app (owner's choice, 8 Dec 2026; chosen from examples: the menu as 1A, the rest as 1D).** Each part of the app has one colour and one line icon, the same in the menu, the page title, a list's tabs and its rows: Money green (wallet); Buying blue (bag); Books and café stock teal (book; café a cup); Customers and events pink (two people; a star); Staff purple (staff card); Tasks brown (tick in a circle); Documents indigo (page); Reports and Setup slate (bars; sliders); also olive (shareholders), sky (the daily shift) and slate for whatever belongs to no part. All icons are drawn alike (24 by 24 grid, one line weight, round ends, no fills) and shown at one size.
  - **Menu:** a subject's icon is in its part's colour in the side menu and the phone's bottom bar; Home, My work, My settings, Add and Menu stay in the colour of the writing. The open subject is bold on a pale tint of its colour.
  - **Page title:** it starts with its subject's icon in the part's colour; a page under no subject has none unless it has an icon of its own (Dashboard, New book order, My settings).
  - **Type tabs** replace the pill buttons: one row, "All" first, then each type present with its icon in its colour, its name and its count beneath; the chosen one bold with a 3px underline in its colour; a thin line under the row; equal widths, always one line, moved sideways when there are more than fit, the chosen tab brought into view; each at least 44px high and a button that says whether it is pressed. "Sort by" stays beneath.
  - **Rows** start with their type's icon in the type's colour, level with the first line, in place of the strip on the left edge. In a paged table the icon is at the start of the first cell, and at the top left of the box where the table becomes one box per row on a phone. Task lines keep their wording and layout.

### 20.4b Buttons and actions (owner's rule)
- **Buttons are simple white** (owner's choice, 8 Dec 2026; this replaces one filled green button per screen): every button, in the Biblion Mx app and on the customer pages, is white with a thin grey edge and words in the colour of the writing. A screen's main action has a slightly darker edge; quiet text for the rest. Red words for removing or cancelling; inside a confirmation the button has a red edge too. Links, the open tab and the bottom bar keep the shop's colour.
- **Two heights:** regular (the same height and corners as fields); compact only inside a list row or card.
- **In a row or card** (owner's choice, 2 Dec 2026): its main action first; the others as quiet text in the order they are used, the negative one ("Can't do it", "Cancel") last. A row with more than three actions shows its first two and folds the rest under "More".
- **Corners and spacing** (owner's choice): every box, field and button has the same 8px corner (chips and counts are pills); a button has even space around its text.
- **Easy to tap** (owner's choice): compact buttons, links in a row, icons, tabs and filters keep their look and take a 44px tap.
- **Fields:** everything typed into or chosen from has the same height, corner and edge; the edge is dark enough to see (3 to 1).
- **No boxes inside boxes on a phone:** items inside a panel are parted by a line.
- **Long settings fold:** My settings shows its parts as headings that open; Display is open to start. A task with its own screen shows that screen as its main action, with no separate Done (it is done by saving there).
- **Where:** page actions beside the list's search; a page's form buttons left-aligned under its fields, main action first; a dialog's buttons at the right; on a phone the main action spans the width.
- **Links are links:** going to another page is a link (a row of links at the top of a page), never a button.
- **Titles:** page and section titles in Biblion's square capitals. *(owner's choice, 7 Dec 2026: titles and labels are now in Roboto Mono, the lettering nearest the word in the logo, in normal letters, with Anek Bangla semibold at normal width in Bangla; this replaces the square capitals and the condensed Bangla face everywhere, printed pieces included.)*
- **The top bar's icons** (search, +, refresh, language, notifications) are one size and weight, and answer a tap the same way.
- **Refresh** (owner's request): a button on the top bar draws the page again with the server's figures as they are now, asking first if a form has unsaved changes.
- **Rows are told apart** (owner's request): a faint line between the rows of every plain list and table, and between repeated lines of a form; boxed items (cards, waiting items, notifications) keep their own edge.

### 20.5 Tables
- Dates, times, amounts, states and buttons stay on one line. A run of 25 or more characters without a space may break anywhere; other words never split.
- **No sideways scrolling at any width.** A table too wide for its space (reports included) becomes one card per row, each value labelled by its heading. Editable tables keep labels on every field.
- Tabs and segment buttons wrap onto a new line. The recruitment pipeline wraps into rows, and the roster shrinks on phones.

### 20.6 Look
- **Themes:** light, dark, or follow the device, plus an accent colour. Both are kept per person and follow them to any device. Whatever colour is picked, text, lines and filled buttons use a shade of it that reads clearly on the theme (4.5 to 1 or better): darkened on light, lightened on dark, only as far as needed.
- **The shop's colour** (owner's request, 2 Dec 2026): set in Setup → The shop; it starts as Biblion's sage green. It colours the customer pages, tickets, ticket emails, posters and letterheads. **An event can have its own colour** (orange for an autumn event, blue for a winter one), used on its page, its card in the events list, its tickets, poster and email; an event left at the shop's colour follows the shop's colour when that changes. On screens the colour is shaded only as far as needed to read clearly. Each person's own accent colour in the app is separate and stays theirs; the app's starting accent for everyone is set in Setup → Display.
- **Type:** every text size is one of five steps; figures line up in columns everywhere.
- **Biblion's colour is dark green `#0F3D34`**, the starting accent, the top bar and the splash screen.
- **One set of colours** (design tokens) for both themes, with no hard-coded colours anywhere else.
- **Brand:** the only logo is the hand-and-book drawing with the word "Biblion", used on letterheads; app icons show the drawing only, black on white, with padding for Android's round crop.

### 20.7 Writing style
- Plain words a person who doesn't work with computers understands. Sentence case. "Café" with the accent.
- Money as "Tk 1,000" ("Tk 0"), with Bangladesh grouping (Tk 1,00,000).
- Dates as "Sat 21 Nov" in lists, and "21 Nov 2026" in documents.

### 20.8 Personal settings (`#/me`)
- Profile and own details; staff number; punch PIN.
- Password (if allowed); active sign-ins.
- Notifications and reminders: email on or off and the address, muted kinds, task reminder hours.
- Display: language, theme, colour, the Home blocks that can be hidden, punch controls on Home.
- Work preferences (for example usual shift).
- Resigning (staff).

### 20.9 Setup
- **One settings system:** every setting has a starting value for everyone, and some can be set per person (marked "personal" in S1). Setup shows the starting value and anyone's personal values; a person's own value can be set there or reset to everyone's.
- **One Setup page:** every setting in sections, each section saved on its own, with a box that finds a setting by any word of its name or explanation, and links to the other setup pages (lists, leave types and holidays, punch devices, letters, reviews, onboarding). Each person sees only the sections their permissions allow.
- **Setup parts are granted separately:** business, HR policies, books, tasks, accounts setup, users, backup.
- **Accounts setup lists:** money accounts; expense categories (area, "always needs a shareholder"); vendors and publishers; shareholders; other people who take on due; recurring expenses; food allowance rates; staff owed at the start.

---

## 21. Languages

- **English and Bangla** on every screen, message, document, email and server reply. The switch is on a computer's top bar, at the foot of the menu on a phone, and in My settings (owner's choice, 2 Dec 2026).
- **The language is personal:** kept for the person, and remembered on the device. Emails go in the person's language.
- **Fonts:** Bangla switches the page language and the fonts.
- **Digits:** Latin digits for all calculations, entries and stored values; **Bangla digits** in text shown in Bangla (১,২৫০ টাকা). String values (names, codes, ids) are never changed.
- **Message ids:** every text has a stable message id (for example `money.kind.expense`). Changing the English never breaks the Bangla. Message ids are written out in full in the code, never built from pieces.
- **Placeholders:** numbers, amounts and dates sit in placeholders (`{amount}`, `{date}`) and are formatted for each language; month and weekday names are translated; plurals are handled.
- **Server replies:** the server sends **error codes and parameters**, not sentences. The app shows them in the person's language.
- **Wording rules:** Bangla sentences carry every detail the English carries (who, what, how many, today or yesterday). Agreed words include: counted → গণনা হয়েছে; done → সম্পন্ন; open (button) → খুলুন, (status) → খোলা; café stock → ক্যাফের স্টক; receipts by item → আইটেম অনুযায়ী রসিদ.

---

## 22. Scheduled jobs

One trigger runs every hour. Each job inside it runs once per period, so a missed or repeated hour never doubles a job:

- tasks: making repeating tasks; rechecking task dates (days off, leave, holidays); reminders and overdue alerts;
- recurring expense reminders;
- holiday exchanges; shift-choice reminders (23:30);
- payroll drafts recalculated; salaries kept in step with salary changes;
- automatic drafts of orders to publishers (the name is the owner's choice, 2 Dec 2026);
- the shareholders' daily warnings email (after closing) with the managers' finals;
- the weekly owner digest (Saturday morning);
- the forecasts (café and books), at about 03:00;
- the nightly check, between 01:00 and 06:00;
- document and supplier-agreement expiry reminders; probation reminders;
- upload housekeeping; staged files cleared (hourly, those staged more than a day ago and never saved go to Drive's bin) (owner's choice, 8 Dec 2026);
- reading text from scans (12 files a run);
- the nightly clean-up of what is no longer needed, between 03:00 and 06:00, after the night's backup (23.5);
- storage check and monthly compaction of the spreadsheets;
- backups (daily, weekly, monthly with a restore test);
- archiving the activity log; the yearly archive of closed years.

---

## 23. Backups, restore, reset and storage

### 23.1 Backups
| Backup | When | Kept |
|---|---|---|
| Every 6 hours | The tables changed since the last backup (`backup.incremental_hours`) | 2 days |
| Daily | Every day after 02:00 (`backup.daily_hour`) | Last 14 |
| Weekly | Every Friday after 03:00 (`backup.weekly_day`) | Last 8 |
| Monthly | The 11th after 04:00, followed by a restore test | Last 12 |
| Before changes | Automatically before a restore or reset | Last 10 |
| Manual | Backup → Back up now | Last 10 |

- **Light backups:** one compressed file of the **data only** (every table of every spreadsheet), with a checksum. Sign-ins are not included.
- **Documents** stay in their Drive folders, where Drive keeps its own history and bin. Each backup lists every document, so nothing can go missing unnoticed.
- **The restore test** rebuilds the latest backup into temporary spreadsheets, reads every table back, compares row counts and checksums, records the result, and bins the copies.
- **Every run** is listed with its rows, checksum and result, a failed one too. A backup stays while changed-table backups are laid over it. A failed backup or restore test alerts the owners (owner alert address).
- **Keeping a copy elsewhere.** Backups live in a private folder. Owners should share it (view only) with a second Google account, or download the monthly backup once a month. Downloading a backup asks for the password. A backup holds the scrambled passwords and PINs, so a downloaded copy is kept private; **the punch devices' keys are left out** (owner's choice), so a copy can't be used to sign punches, and after a restore each punch device is set up again once. A file of changed tables is downloaded whole. Only a whole backup can be restored: a file of some tables, or a year's archive, is refused.

### 23.2 Restore (owners only)
1. Choose the backup, give the reason, type `RESTORE`, and enter the password.
2. A backup of the data as it is now is taken first.
3. The chosen backup's checksum is checked. A damaged or edited file is refused.
4. **New** spreadsheets are built, every table is written, read back and compared.
5. Only if everything matches does the app switch to them. The previous spreadsheets stay in Drive, and their ids are kept so the app can be switched back.
6. The activity log records who restored which backup and why. **Everyone signs in again.**

A restore from a downloaded file is also possible.

### 23.3 Reset and starting fresh
- Choose the parts to reset (for example only books, or everything), type `RESET`, enter the password; a backup is taken first. Owners only.
- **The part's setup lists too** (owner's choice): ticked, the chosen parts' setup lists are cleared as well; otherwise they are kept.
- Once a year has been archived, only a reset of everything is possible, so archived figures never lose what they rest on.

### 23.4 Storage and archives
- **Storage status** shows how much each spreadsheet and Drive use, against 15 GB.
- **Compaction.** The spreadsheets' grids are trimmed at setup and every month.
- **Yearly archive** (owner's choice to build now). When every accounting month of a year is closed, that year's rows of the busiest tables move to the year's own archive spreadsheet, with a checked copy the app reads them back from; both are checked before anything leaves the live tables, and a backup is taken first. Rows still waiting, open or owed stay live. Every balance, statement and report reads as before; archived rows can't be changed. A whole year can be downloaded as Excel (Backup → Closed years).
  - **What else leaves with the year** (owner's choice, 8 Dec 2026): the year's activity log (4.3); sign-ins begun before the year ended that have ended by the time of the archive (signed out, revoked or run out; never one still in use), kept without their secret parts and never read back; and the café batches used up before the year ended (a batch counted in by the item's last count of the year, its purchase settled, and wholly used by the counts of the year, oldest expiry first). The café count, the expiry list and the forecast carry the rest forward: what the year's counts used beyond those batches is taken from the batches still live, so counts and expiry lists read the same before and after.
- **Photo sizes.** Photos are reduced before upload (14.1).
- **Estimate:** about 6 to 10 years of data on 15 GB, depending mostly on how many photos are uploaded (owner's choice, 8 Dec 2026). The storage status warns as the space fills.

### 23.5 What is cleared and when (owner's choice, 3 Dec 2026)
Once a night, between 03:00 and 06:00 and after the night's backup, the app clears what it kept and no longer needs. The books are never touched: money entries, stock changes, punches, payslips, closings, bill and challan photos, cancelled and replaced entries, month-end report files, backups, the activity log and the record of every save all stay (a closed year's activity log and ended sign-ins move into its archive, 23.4; owner's choice, 8 Dec 2026).

| What | Cleared when | Switch |
|---|---|---|
| Sign-in codes for a new device | Used, or a day after they run out | `cleanup.codes` |
| Ended sign-ins and forgotten devices | 30 days after they were signed out, revoked or ran out | `cleanup.signins` |
| The entries the app prepared from an uploaded paper | The day the paper was confirmed, filed on a record or discarded is closed. A discarded paper's text goes too (it is read again if the paper is brought back). A kept paper's text stays: the document library is searched by it | `cleanup.upload_text` |
| Read notifications | Older than 90 days. Never an unread one; never one whose matter is still open (an approval not yet decided, a task still open, a paper still about to expire) | `cleanup.notifications` |
| A stock count's counting figures (the name is the owner's choice, 2 Dec 2026) | The stock count is applied, and its day and the day it was applied are closed. Its result and the stock changes stay | `cleanup.stock_counts` |
| The nightly check's results | Older than 60 days (the last one always stays) | `cleanup.night_checks` |
| Ticks on a day's closing checklist | The day is closed and its month is closed. The closing keeps the checklist as it was, and the day's page shows it from there. Month, onboarding, clearance and Getting started ticks stay | `cleanup.day_ticks` |
| The files of a downloaded customer list | 30 days after the download: the PDF and Excel go to Drive's bin. The note of who downloaded a list, and when, stays | `cleanup.exports` |
| Who read an announcement | A year after it was published, once it is withdrawn or replaced by a later version. Never for a job description or a procedure, nor for the version still shown | `cleanup.announcement_reads` |
| Applicants who were not hired | Two years after they were turned down or withdrew: the record is deleted and their CV and papers go to Drive's bin. Never someone with a staff record | `cleanup.applicants` |

- **Decided requests leave with the year.** Rota requests and requests to change one's details that are decided move out with the yearly archive (23.4), as attendance corrections do; those still waiting stay live. They are read back as before.
- **Only what a backup holds.** Nothing is cleared without a backup from the last two days, and no row changed since that backup; with no such backup the clean-up does nothing that night and tells the shareholders. A file goes to Drive's bin, where Drive keeps it 30 days more.
- **Small steps.** At most 500 rows of a table a night, removed in one write; the run stops when its time is up and carries on the next night.
- **Each rule has its own switch** in Setup → Backups, all on to start.
- **What it did** is one line in the activity log on each night it cleared something (how many of each, nothing personal), and is shown on the Backup page with the date of the last run. It can't be run by hand.

---

## 24. Security

| Concern | Rule |
|---|---|
| Passwords | PBKDF2-HMAC-SHA256 with a salt per user; the iteration count is stored with each hash, so it can be raised. Lock after 5 failures for 15 minutes. Asked again before risky actions (2.4). |
| Sign-ins | Random 96-hex tokens; only the SHA-256 of a token is stored. 30 days per device. Ended at sign-out, disable or leaving. Owners confirm a new device by an email code. Each person sees and ends their sign-ins. |
| Permissions | Every server action declares its permission and is refused without it. Record-level checks (own record or permission; sensitive sections) are inside. Sensitive fields are removed from replies. |
| Approvals | The approval ladder is enforced on the server (section 3). |
| Customer data | Managers and shareholders only, on the server. |
| Files | Private Drive folders, never shared. Served only after a permission check. Opening a sensitive file is logged. Allowed types only, 10 MB at most. |
| Input | Every field is checked on the server (the same checks as the browser). Cells are written as plain text, so text starting with `=` never becomes a formula. CSV cells are protected. |
| Audit | Every change, sign-in, failed sign-in, sensitive view and override is logged. |
| Owners | The Owner role can't lose permissions; the last active owner can't be disabled. |
| Location | GPS is evidence, not proof. It is recorded with accuracy and distance; suspicious or offline punches need a manager's validation. |
| Writes | Changes are made one at a time under a lock (a request that waits more than 30 seconds fails cleanly with BUSY). Each change runs inside a rollback journal, so an error part-way leaves no half-made records. A wrong password or PIN still counts towards the lockout. |
| Speed | Each table is read in one call and kept in Google's script cache for 10 minutes, under a version every write changes, so nobody sees a table as it was before a write. A request's writes wait until it ends, then go in one call per table. |
| Keys | The Gemini and Google Books keys are kept in the script's properties, never in the app, a sheet or a reply. |
| Two addresses | The app opened from GitHub Pages or from the Apps Script address uses the same sign-in and the same server checks; each keeps its own sign-in on the device. |

---

## 25. Data rules

- **Where the data lives:** five Google Spreadsheets, created on first use: core, accounts, books, café (with customers), HR.
- **Tables:** one sheet per table. Row 1 holds the column names, and every cell is plain text. Columns are read by name, so adding a column later is safe.
- **Base columns:** every row has id, created at, created by, updated at, updated by, and version.
- **IDs:** permanent, with a prefix (for example `TRX-…`); never taken from row numbers or names; records link to each other only by id.
- **Types:** number, true/false and JSON columns are typed.
- **One money ledger:** every money, vendor, publisher, staff pay, shareholder and daily shift entry is one row of the money table, with its kind; each kind's effect is defined once (section 6.3).
- **Fields that need care:**
  - **States:** status (active, cancelled, replaced, inactive …); approval (final or waiting) with the wait reasons; the duplicate reason; the cancel reason; "replaces" and "replaced by".
  - **Links:** a child row points to its parent (dues from a daily shift link to that shift; links for pay, receipts, records, loans and deliveries).
  - **Book stock:** the stock movements are the ledger. Balances are worked out from them and can be rebuilt at any time.
  - **Publisher settlement:** "covers up to" marks which sales a payment settles.
  - **Share history:** must cover every date, adding up to 100% on each.
  - **Setup data that is history:** money accounts (exactly one drawer), the areas of expense categories and vendors, and "always needs a shareholder".
  - **Uploads:** each keeps its prepared entries until confirmed.
  - **Logs:** sign-ins, the request record, notifications, backup runs, the activity log.
- **Whole Taka only** (owner's choice, 2 Dec 2026): every amount of money is rounded to whole Taka when it is entered and when it is worked out. A quantity and a price for one unit (a book's cost per copy, a rate per litre) keep their decimals; the line's total is rounded. A total that is split (the profit among shareholders) gives the last part the remainder, so the parts add up.
- **Nothing divides by zero:** a rate, average, share or forecast with nothing to divide by shows no figure ("–"), never an error or an endless number.
- **Big records** (a full stock count; the name is the owner's choice, 2 Dec 2026) are stored one row per title and price, so they never pass the 50,000-character cell limit.
- **Speed on Google Sheets:** each table is read once per request; tables are cached for up to 10 minutes between requests (switchable), and a change never reads from the cache. A large table is kept compressed in the cache, so a year or two of the busiest table is still read from there and not from the sheet. A closed year's archive is kept in the cache too, and is not read at all for lists of what is waiting, to check or owed (the archive always leaves those rows live). Figures for closed months are frozen, so they aren't recalculated from all records. Closed years move to archive sheets. Balances (accounts, dues, loans, salaries, what vendors and publishers are owed, book and café stock) are running totals: each closed year's sums are worked out once and kept, and only the open years' rows are added on top, so an everyday screen doesn't open a closed year. A long list's first pages come from the open years; a report or a search reaching back into a closed year opens only the years it needs. The totals are checked to be the same as adding every record.
- **Moving to another database later** (for example PostgreSQL): the data layer is the only part that touches Sheets, and backups are plain table data.

---

## 26. Server contract

- **One endpoint**, called with POST: `{action, payload, token, op_id, client_now, contract}`, sent as plain text so the browser needs no extra check before each call.
- **The reply** is `{ok:true, data}` or `{ok:false, error:{code, params, fields}}`.
- **Every change** carries an operation id and is applied once; the id is kept for ever.
- **Change replies** say `saved` (with the record id), `needs_input` (warnings and field messages) or `rejected` (the error).
- **The duplicate prompt:** warnings, each with a code, its parameters, the earlier entries and a fix; a reason is needed. The app sends again with the reason.
- **Paged lists:** `{q, offset, limit}` → `{items, total, offset, limit}`; an offset past the end gives the last page.
- **Errors** are codes with parameters, never sentences (section 21).
- **Public actions:** sign-in, first-owner setup, setup status, and a health check.
- **The action list** (every action, whether it changes data, its permission, its area and its payload rules) is one list in the code, read by the server's router, the app and the hygiene check. An action without a handler, or a handler without an action, fails the check.
- When the page is opened from the Apps Script address itself, it calls the server directly through the same router.

---

## 27. Hosting, configuration and deployment

### 27.1 Pieces
- **The engine:** a Google Apps Script web app, running as the owner's Google account. Time zone Asia/Dhaka; V8 runtime; Drive v3 advanced service. Access: anyone, because the app has its own sign-in. Scopes: spreadsheets, Drive, documents, send mail, triggers, outside requests (Gemini, Google Books, Open Library).
- **The app:** static files on GitHub Pages (HTTPS): installable, works offline, GPS punching works. The code is public; the data never is. The same app can also be opened from the Apps Script address on a computer (no offline, no install, GPS often blocked), so staff use the GitHub Pages app.
- **The data:** spreadsheets and a private Drive folder in Biblion's Google account. Browsers never touch Sheets or Drive directly.
- **Size:** about 2 requests and about 240 KB (gzipped) to load the app.

### 27.2 Configuration
- **The app's `config.js`:** the engine's `/exec` address.
- **Script properties:** the one-time setup code; the spreadsheet ids (and the previous ones after a restore); the cache switch; the Drive folder ids; the Gemini and Google Books keys; the last run of each scheduled job; the last nightly check result.
- **Settings:** table S1, edited in Setup.

### 27.3 Building and checking
- `./install.sh` builds the app and the server bundle, runs the hygiene check (unused exports, unused or untranslated messages, colours outside the tokens, actions without handlers, repeated CSS rules) and every test.
- **Automatic checks on GitHub:** every update runs the full tests and a browser walk-through, and publishing is blocked if anything fails.
- Work goes on a branch and reaches the main branch through a pull request the owners review. `clasp` may be used to deploy to Apps Script; it is never part of the app.

### 27.4 Deploying
1. Create the Apps Script project with the engine files. Turn on the Drive v3 service.
2. Deploy as a web app (execute as the owner; access: anyone). Copy the `/exec` address.
3. Run `initialize()`: it creates the spreadsheets, the Drive folders and the real setup lists (S3).
4. Use the setup code to create the first owner.
5. Optionally, add the Gemini and Google Books keys.
6. Create the hourly trigger (`jobHourly`). Google asks once for permission to send email.
7. Put the `/exec` address in `config.js` and publish the app on GitHub Pages.
8. Run `runSelfTest()` once in the Apps Script editor.
9. Try the app on staff phones: GPS punching, offline entries and sending them later.
10. Try real document photos with Google's reader and with Gemini.

---

## 28. Starting from a date (Getting started)

- **The start date.** The app starts fresh on a date (best an 11th). Past records stay where they were kept before, read-only, as history; the last month before the start is finished there.
- **Getting started** is one guided setup for shareholders, shown on Home until done. Each step opens the screen where its figures go; steps the app can see tick themselves, the rest are ticked by hand:
  1. business details (Setup → Business), the start date, Biblion's GPS location, users and access;
  2. staff and salaries, book stock and café items, as needed: staff advances, leave balances and the first café count below need these records (owner's choice, 8 Dec 2026);
  3. money account balances;
  4. each shareholder: what the business owed him and what he owed it, the shop's cash he held (his "Cash with …" opening balance), and "salary from";
  5. open shareholder loans, entered as loans on the start date, with the account balance adjusted (section 6.6);
  6. other people's dues;
  7. vendor and publisher balances, with "owed since";
  8. staff owed to the business, and what the business owed them;
  9. leave balances (adjusted with the reason "Opening balance from the earlier HR records");
  10. opening book stock (deliveries of their own kind, approved like a delivery, in parts if needed);
  11. the first café closing count, on the start date's evening;
  12. **confirm the shop's policies:** each policy (the GPS radius and outside-the-area rule; earned leave timing and part months; the meaning of the barista's flexibility; breaks; which steps closing requires; the punch device; shifts outside opening hours; public holidays; leaving rules) opens its settings in Setup and is ticked "confirmed" by a shareholder, keeping who and when. Until every policy is confirmed, owners see a reminder on Home.
- **Opening figures** are taken as at the evening before the start date.
- **Corrections.** Opening figures and the start date can be corrected until the first new month is closed (with the password), then they lock.
- **Made at the first setup** (S3): the money accounts, expense categories, shareholders and shares, business details, HR lists, leave types, shift templates, task categories and the routine tasks.

---

## 29. Not part of the app

Left out by the owners:

- **A separate "Supplies list".** Supplies are part of café orders.
- **Membership expiry reminders on Home.**
- **Demo mode and sample data** in the app (sample data exists only in the local preview on a computer).
- **Demand stars.** The forecast replaced them.
- **AI forecasting.** The forecast is statistics.
- *Email intake of documents is no longer left out: papers forwarded by email come in as in 14.1 (owner's choice, 8 Dec 2026).*
- **A browser flag that skips a duplicate check.**
- **A single "money entries" approval switch.** It is replaced by the per-kind switches, the amount limit and the categories.
- **Phone push notifications.** They would need a paid or separate service.
- **An undo button** after saving (corrections and cancellations are the way to fix an entry).
- **A bill photo required above an amount**, and **a second person recounting** a big short or over.
- **A separate test copy** of the app, a **health page**, and an **offline safety file**.
- **Per-page help guides** (tooltips are used instead).

---

## 30. Limits of the free setup

- **Google Sheets is not a database.** Changes are made one at a time (about 1–4 seconds each for a café team). Each request has a 6-minute limit, and each script property about 9 KB. An error part-way is undone by the rollback journal. If Google kills a request at its time limit, the journal cannot run, so a stray row is possible. The phone then retries the change (same op_id), and the stray row stays visible in the activity log.
- **Gmail's daily limit** (about 100 emails a day on a normal account) bounds email notifications; a refused email never stops the others or the jobs.
- **Live updates** reach other people within about 30 seconds, not instantly.
- **GPS can be faked** by a skilled person. Such punches are provisional or flagged.
- **Reading quality depends on the photo.** Handwriting and poor Bangla photos are weaker, and every result is checked by a person. Handwriting needs the free Gemini key; without it, the person types the figures.
- **Loyverse column names** come from Loyverse's documentation; a real export from Biblion should confirm them.
- **PDFs** come from Apps Script's HTML-to-PDF converter: clean and printable, but simple layouts.
- **One events space.**
- **The duplicate check** on typing looks back 7 days; the nightly check looks back 60.

---

## 31. Open questions

- None. (Leaving policies were settled by the owner on 1 Dec 2026: see 16.11.)

---
## 32. Reference tables

Names in these tables follow the names people see: Customer orders, Orders to publishers, Café supply orders, Stock count, Space bookings, Salaries & payslips (owner's choice, 2 Dec 2026).

### S1. Settings, with starting values
"Personal" settings have a starting value for everyone and can be set for one person (section 20.9). Settings marked † are made with their real values at the first setup.

**Business**

| Key | Setting | Start | Choices / notes |
|---|---|---|---|
| shop.name † | Name | Biblion | On the letterhead |
| shop.name_bn | Name (Bangla) | বিবলিওন | What customers reading Bangla see: events page, tickets, emails (owner's choice, 2 Dec 2026). Empty: the English name |
| shop.tagline † | Description | Bookstore café and cultural space | |
| shop.tagline_bn | Description (Bangla) | বইয়ের দোকান, ক্যাফে ও সাংস্কৃতিক কেন্দ্র | On the Bangla events page and on letterheads in Bangla. Empty: the English one |
| shop.address † | Address | House# 1/2, Block# A (Ja), Avenue# 5, Section# 6, Mirpur, Dhaka 1216 | |
| shop.address_bn | Address (Bangla) | (empty) | As the Bangla name. Empty: the English address |
| shop.phone † | Phone | +880 1339-697905 | |
| shop.email † | Email | biblion.bacc@gmail.com | |
| attendance.shop_open | Opens at | 11:00 | Punches outside the hours are checked |
| attendance.shop_close | Closes at | 23:00 | |
| org.open_days | Open days | every day | |
| hours.outside_hours_approval | Shifts outside opening hours | manager | manager / owner / none |
| staff.number_prefix | Staff number prefix | BIB | |
| staff.number_digits | Staff number digits | 4 | BIB0001 |
| notify.owner_email | Owner alert address (backup failures, overrides) | (blank) | |

**Accounting and approvals**

| Key | Setting | Start | Choices / notes |
|---|---|---|---|
| accounting.month_start_day | The accounting month starts on day | 11 | 1–28; named by the month it starts in |
| accounting.start_date | The app's records start on | (blank) | Set in Getting started; locked after the first close |
| approve.money_limit | Amount limit per money entry (Tk) | 2000 | A manager's entry above it waits |
| approve.rule.expense / .income / .transfer / .vendor / .publisher / .daily | A manager's entries of that kind | (same as other) | same as other / final (can be flagged) / shareholder |
| approve.rule.other | Other money entries (dues, loans, salaries, owner pay) | shareholder | final / shareholder |
| approve.books_delivery | Book deliveries and direct purchases | final | final (can be flagged) / shareholder |
| approve.books_stock | Book stock changes | final | final / shareholder |
| approve.books_sales | Book sales typed by a manager | final | final / shareholder (checks each day) |
| approve.cafe_order | Café orders by a manager | final | final / shareholder |
| approve.waiting_days | Remind about entries waiting longer than (days) | 1 | |
| acc.limited_account_kinds | Accounts people without full money access may use | drawer, bKash | Unless set for the person |
| closing.day_steps | Day closing steps that must be done | daily shift, cash count, café count, deliveries, tasks | |
| closing.month_steps | Month closing steps that must be done | days closed, salaries, vendor balances, publisher balances, café stock, utilities, reports, data check | |
| notify.after_close_min | Daily warnings email, minutes after closing | 60 | |

**Pay**

| Key | Setting | Start | Choices / notes |
|---|---|---|---|
| payroll.overdue_days | Salaries and profit shares due within (days after the month ends) | 7 | |
| payroll.unpaid_divisor | A day's pay for cuts | period_days | days in the period / 30 / no adjustment |
| payroll.overtime_paid | Overtime can be paid (then on per person) | false | |
| food.rates | Food allowance a day, from each date | Tk 100 from the start | Dated rates; a person's own rate overrides |
| food.unpaid_rule | Food allowance on unpaid leave and absence | every_day | every day / not unpaid leave / not unpaid leave or absent / only days punched in |
| food.week_starts | Food allowance weeks start on | Saturday | |

**Attendance and rota**

| Key | Setting | Start | Choices / notes |
|---|---|---|---|
| gps.lat, gps.lng | Biblion's position | (blank) | "Use this device's current location" |
| gps.radius_m | Punch within (metres) | 50 | |
| gps.max_accuracy_m | Least precise position accepted (metres) | 100 | |
| gps.exception | Outside the area | check | check (allowed with a reason, a manager checks) / block (ask for a correction) |
| attendance.late_grace_min, attendance.early_grace_min | Grace (minutes) | 0, 0 | |
| attendance.incomplete_after_min | "No punch out" after the end (minutes) | 120 | |
| attendance.duplicate_window_sec | Repeat taps within (seconds) | 120 | |
| attendance.clock_skew_flag_min | Flag a phone clock off by (minutes) | 5 | |
| attendance.offline_max_age_days | Refuse offline punches older than (days) | 7 | |
| attendance.offline_auto_validate | Accept clean offline punches automatically | false | |
| attendance.device_enabled | The shop's punch device | false | |
| attendance.half_day_pct | Half-day below this % of required hours | (blank) | Blank: only approved half-day leave |
| hours.flex_mode | Meaning of flexibility | informational | not applied / no shortfall within ±flex / only beyond flex / start-finish window |
| hours.required_basis | Required hours from | designation | designation / shift |
| breaks.mode | Breaks | recorded | not deducted / recorded / fixed / scheduled |
| breaks.paid | Breaks are paid | true | |
| breaks.fixed_minutes, breaks.min_work_for_fixed | Fixed break, after working (minutes) | 0, 360 | |
| rota.self_select | Staff may choose shifts | true | |
| selection.advance_days | Choose shifts up to (days ahead) | 7 | |
| selection.min_rest_hours | Warn when rest is under (hours) | 8 | A warning, never a block |
| selection.reminder_time | Flag missing choices at | 23:30 | |
| exchange.min_notice_days | Day-off move notice (days) | 1 | |
| holidays.treatment | Public holidays | open_scheduled | closed / open_scheduled / normal |
| rota.self_unavailable | People may mark days they can't work | true | personal |

**Leave, reviews, leaving and letters**

| Key | Setting | Start | Choices / notes |
|---|---|---|---|
| leave.probation_months | Probation (months) | 3 | Confirmed by a manager |
| leave.rate | Earned a month (days) | 1.5 | |
| leave.timing | Credited | calendar_month | calendar_month / service_month |
| leave.partial | Part months | prorate_days | by days / the full rate / none |
| leave.day_counting | Count leave in | working | working / calendar days |
| leave.allow_negative | Allow beyond the balance | false | |
| performance.criteria | Review criteria (1–5) | Punctuality, Task completion, Work quality, Responsibility, Customer interaction, Teamwork, Communication, Policy compliance | |
| performance.self_assessment | Self-assessment first | true | |
| onboarding.steps | Onboarding checklist | (seven steps) | |
| separation.notice_days | Notice (days) | 30 | Owner's choice (16.11) |
| separation.notice_deduct | Deduct notice not served | true | A shareholder can waive it per person |
| separation.leave_encash | Unused leave when leaving | ask | ask / not paid / paid |
| letters.offer, .appointment, .experience, .release | Letter templates | (written templates) | Plain text with placeholders |
| letters.experience_conduct | Conduct sentence | During this time, their conduct was satisfactory. | Changeable each time |
| documents.expiry_reminder_days | Remind before a staff document expires (days) | 30 | |

**Tasks**

| Key | Setting | Start | Choices / notes |
|---|---|---|---|
| tasks.days_ahead | Make repeating tasks ahead (days) | 1 | |
| tasks.check_default | New tasks need checking | true | Set on each task |
| tasks.remind_hours | Remind before a task is due (hours) | 24 | personal |

**Books**

| Key | Setting | Start | Choices / notes |
|---|---|---|---|
| books.req_auto | Draft orders to publishers automatically | off | off / weekly / every two weeks / monthly |
| books.req_days | First order to a publisher looks back (days) | 30 | |
| books.lead_days | Publishers take to deliver (days) | 7 | |
| books.order_cover_days | Order enough for (days) | 30 | |
| books.forecast_weeks | Weeks of sales for the forecast | 12 | |
| books.rating_days | Rate demand over | 180 | 30 / 90 / 180 / 365 / 730 |
| books.low_stock | Low stock at (copies) | 1 | Per-title override |
| books.slow_days | Slow seller after (days unsold) | 90 | |
| books.sell_discount | Standard shop discount (%) | (blank) | Blank: no selling-price check |
| books.price_check_pct | Flag a price difference over (%) | 2 | |
| pos.book_categories | Loyverse categories that are books | Books, Book | |
| pos.payment_map | Loyverse payment types | Cash → cash, bKash → bkash, Card → card, Due → due | |
| pos.date_order | Dates in Loyverse files | auto | auto / mdy / dmy |

**Café**

| Key | Setting | Start | Choices / notes |
|---|---|---|---|
| cafe.expiry_warn_days | Warn about items expiring within (days) | 2 | |
| cafe.min_history_days | Days of counts before suggestions | 14 | 7–60 |
| cafe.supply_cover_days | Supplies: buy for (days) | 30 | |
| cafe.service_level | Avoid running out (%) | 90 | 50–99 |
| cafe.max_delivery_share | Delivery charge at most (% of an order) | 10 | |
| forecast.events | Planned events (from, to, factor, note) | (none) | |

**Customers**

| Key | Setting | Start | Choices / notes |
|---|---|---|---|
| members.min_purchase | Membership card with a purchase of (Tk) | 2000 | |
| members.discounts | Membership discounts | 5% off books, 7% off food, 10% off drinks | Given in Loyverse |
| members.valid_years | Card valid for (years) | 2 | |
| loyalty.drinks_per_free | Drinks for one free drink | 10 | |
| members.ai | Gemini may read handwritten cards | yes | |
| events.public | Public events pages | false | |
| events.intro, events.intro_bn | Line under the heading of the events page (English, Bangla) | (blank) | Blank: the standard line |
| events.max_seats | Places one person may take | 5 | 1–50 |
| events.hold_hours | Hours an unchecked payment holds its places | 24 | 1–72; never past the event's start |
| events.bkash_number | bKash merchant number (Payment option) | (blank) | What a new event's form starts with (owner's choice, 7 Dec 2026); an event from before: blank, bKash not offered |
| events.bkash_steps, events.bkash_steps_bn, events.bank_steps, events.bank_steps_bn | Payment steps customers see (English, Bangla) | (blank) | One step a line; blank: the standard steps |
| events.bank_name, events.bank_account_name, events.bank_account_no, events.bank_branch, events.bank_routing | Bank account for transfers | (blank) | What a new event's form starts with (owner's choice, 7 Dec 2026); an event from before: blank account number, bank not offered |

**Biblion Stars**

| Key | Setting | Start | Choices / notes |
|---|---|---|---|
| stars.task | Points for a task done | 10 | |
| stars.on_time | Extra for a task done on time | 5 | |
| stars.day_on_time | A day worked on time | 3 | |
| stars.day_late | A day worked, late | 1 | |
| stars.absent | Taken away for an absent day | 5 | |
| stars.review | Points per point of a shared review's average (1–5) | 10 | |

**Documents and reading**

| Key | Setting | Start | Choices / notes |
|---|---|---|---|
| intake.ai | When Gemini reads | hard | hard / always / never |
| intake.gemini_model | Gemini model | gemini-flash-latest | Falls back if retired |
| intake.web_lookup | Web look-ups | true | |
| intake.contact_email | Contact email for look-ups | (blank) | |
| files.read_text | Read text from scans | true | |
| docs.expiry_warn_days | Remind about supplier documents expiring (days) | 30 | |

**Security, backup and display**

| Key | Setting | Start | Choices / notes |
|---|---|---|---|
| auth.session_days | Stay signed in (days) | 30 | |
| auth.max_failed, auth.lock_minutes | Lock after failures, for (minutes) | 5, 15 | |
| auth.self_password | May change own password | false | personal |
| profile.self_edit | May change own phone, email, address (approved) | true | personal |
| backup.incremental_hours | Back up changed tables every (hours) | 6 | Kept 2 days |
| backup.daily_hour | Daily backup hour | 2 | |
| backup.weekly_day | Weekly backup on | Friday | |
| backup.keep_daily / weekly / monthly | Backups kept | 14 / 8 / 12 | |
| audit.archive_years | Archive activity older than (years) | 2 | |
| cleanup.codes, cleanup.signins, cleanup.upload_text, cleanup.notifications, cleanup.stock_counts, cleanup.night_checks, cleanup.day_ticks, cleanup.exports, cleanup.announcement_reads, cleanup.applicants | The nightly clean-up's rules (23.5), each on or off | true | Owner's choice, 3 Dec 2026 |
| lang | Language | en | personal |
| theme | Theme | system | personal: light / dark / system |
| accent | Colour | #0F3D34 | personal |
| home.hidden | Home blocks hidden (New for you, Waiting for you, Getting started) | (none) | personal |
| attendance.home_controls | Punch controls on Home | true | personal |
| notify.email_enabled, notify.email | Email notifications, address | off, (blank) | personal |
| notify.muted | Muted notification kinds | (none) | personal |

### S2. Permissions
✓ = in the role to start. The Owner role has every permission.

| Permission | What it allows | Area | Kind | Staff | Manager |
|---|---|---|---|---|---|
| staff.view | View staff records | HR | view | | ✓ |
| staff.edit | Create and edit staff records; approve detail changes | HR | manage | | ✓ |
| staff.emergency | Emergency contacts | HR | view | | ✓ |
| staff.family | Family contacts (sensitive) | HR | view | | |
| staff.identity | NID, passport, date of birth (sensitive) | HR | view | | |
| salary.view | Salaries (sensitive) | HR | view | | |
| salary.edit | Salary changes (sensitive) | HR | manage | | |
| documents.view | Staff documents | HR | view | | ✓ |
| documents.manage | Upload and issue documents | HR | manage | | ✓ |
| documents.sensitive | Sensitive documents (identity, performance, payslips) | HR | view | | |
| responsibilities.manage | Job descriptions and procedures | HR | manage | | ✓ |
| recruitment.manage | Recruitment and onboarding | HR | manage | | ✓ |
| separation.manage | Leaving and former employees | HR | manage | | ✓ |
| extras.manage | Assets, incidents, complaints, training, expense claims | HR | manage | | ✓ |
| notes.manage | Management notes (sensitive) | HR | manage | | |
| attendance.view | All attendance | HR | view | | ✓ |
| attendance.manage | Correct and validate attendance | HR | manage | | ✓ |
| schedule.view | All schedules | HR | view | | ✓ |
| schedule.manage | Roster; decide shift choices and swaps | HR | manage | | ✓ |
| holiday.approve | Decide day-off moves | HR | approve | | ✓ |
| leave.approve | Decide leave | HR | approve | | ✓ |
| leave.adjust | Adjust leave balances | HR | edit | | |
| performance.manage | Reviews | HR | manage | | ✓ |
| performance.sensitive | Sensitive performance and disciplinary records | HR | manage | | |
| payroll.view | Salaries & payslips (sensitive) | HR | view | | |
| payroll.manage | Payslips, adjustments, openings | HR | manage | | |
| announcements.manage | Announcements | HR | manage | | ✓ |
| reports.view | HR reports | HR | view | | ✓ |
| dailyops.view | Today's team | HR | view | | ✓ |
| tasks.create | Give one-off tasks | Tasks | create | | ✓ |
| tasks.manage | Repeating tasks, teams, reassign, cancel, allow without a form | Tasks | manage | | ✓ |
| tasks.view_all | Everyone's tasks | Tasks | view | | ✓ |
| tasks.verify | Check completed tasks | Tasks | approve | | ✓ |
| acc.entry | The money screen | Accounts | create | | ✓ |
| acc.expense | Pay expenses from usable accounts | Accounts | create | | ✓ |
| acc.transfer | Move money between usable accounts | Accounts | create | | ✓ |
| acc.daily | The daily shift | Accounts | create | | ✓ |
| acc.vendor.purchase | Vendor purchases | Accounts | create | | ✓ |
| acc.income | Other income | Accounts | create | | |
| acc.dues | Dues taken and collected | Accounts | create | | |
| acc.loans | Loans with shareholders | Accounts | create | | |
| acc.vendor.pay | Vendor payments and credit notes | Accounts | manage | | |
| acc.publisher.pay | Publisher payments, refunds, write-offs, bought with cash | Accounts | manage | | |
| acc.staffpay | Staff pay kinds | Accounts | manage | | |
| acc.shareholders | Shareholders: pay, shares, loans, statements | Accounts | manage | | |
| acc.view_all | All money: balances, what is owed, every entry | Accounts | view | | |
| acc.reports | Accounts reports and the Dashboard's money figures | Accounts | view | | |
| acc.approve | Approve entries made by others | Accounts | approve | | |
| acc.setup | Accounts setup lists | Accounts | manage | | |
| closing.day | Day closing (skip a step with a reason) | Closing | manage | | ✓ |
| closing.month | Close and reopen months | Closing | manage | | |
| books.view | Book list and stock (no costs) | Books | view | ✓ | ✓ |
| books.order | Take a customer order | Books | create | ✓ | ✓ |
| books.orders | The customer orders list | Books | view | | ✓ |
| books.catalog | Add and edit titles | Books | edit | | ✓ |
| books.sell | Book sales and customer returns | Books | create | | ✓ |
| books.requisition | Orders to publishers | Books | create | | ✓ |
| books.receive | Deliveries | Books | create | | ✓ |
| books.approve | Approve deliveries, discrepancies and stock changes | Books | approve | | ✓ |
| books.adjust | Stock changes and stock counts | Books | edit | | ✓ |
| books.import | Loyverse uploads | Books | create | | ✓ |
| books.reports | Books reports | Books | view | | ✓ |
| cafe.view | Café stock, expiry, forecasts | Café | view | | ✓ |
| cafe.count | Daily closing count and waste | Café | create | ✓ | ✓ |
| cafe.order | Café orders | Café | create | | ✓ |
| cafe.approve | Approve café orders | Café | approve | | ✓ |
| cafe.receive | Receive café items | Café | create | | ✓ |
| cafe.setup | Café items | Café | manage | | |
| customers.manage | Customers, cards, bookings lists | Customers | manage | | ✓ |
| events.manage | Space bookings | Customers | manage | | ✓ |
| intake.upload | Upload a document | Administration | create | | ✓ |
| settings.manage | Setup: business | Administration | manage | | |
| me.password | Change their own password | Administration | edit | | |
| setup.hr | Setup: HR policies, attendance, shifts, HR lists | Administration | manage | | |
| setup.books | Setup: books | Administration | manage | | |
| setup.tasks | Setup: task categories and rules | Administration | manage | | |
| users.manage | Users, roles, passwords and permissions | Administration | manage | | |
| audit.view | Activity log | Administration | view | | |
| backup.manage | Backup, restore, reset, storage | Administration | manage | | |
| owner.override | Override decisions | Administration | approve | | |

Every person also works with their own items without a permission: their tasks, schedule and requests, leave, punches and corrections, payslips, profile and documents, and reading what is addressed to them.

### S3. Starting lists (made at the first setup)

**Money accounts:** Cash drawer, bKash, Bank, and "Cash with …" for each shareholder.

**Expense categories** (area to set; editable): Café supplies (milk, ingredients, groceries, packaging); Utilities (electricity, gas, water, internet, phone); Rent; Taxes & govt fees (VAT, income tax, holding tax); Repair & maintenance; Marketing & events; Transport & delivery; Bank & bKash charges; Miscellaneous; Customer refunds.

**Shareholders:** Mizanul Islam Nasim (Nasim) 46%, owner salary Tk 10,000; Mushfiqul Karim (Mushfiq) 44%, Tk 10,000; Shourov Kabir (Shourov) 10%, Tk 10,000.

**Business details:** name Biblion; description "Bookstore café and cultural space"; address House# 1/2, Block# A (Ja), Avenue# 5, Section# 6, Mirpur, Dhaka 1216; phone +880 1339-697905; email biblion.bacc@gmail.com.

**Departments:** Café (coffee bar, kitchen and service); Bookstore (books, shelves and sales); Management (operations and administration).

| Designation | Department | Required hours | Flexibility (h) | Flexible start | Late applies | Break (min) | Days a week |
|---|---|---|---|---|---|---|---|
| Barista | Café | 8 | 1 | no | yes | 0 | 6 |
| Manager | Management | 8 | 0 | yes | no | 0 | 6 |
| Service person | Café | 12 | 0 | no | yes | 0 | 6 |

**Job responsibilities:**
- Barista: beverage preparation to Biblion recipes and standards; coffee machine cleaning and daily maintenance; ingredient stock checks and reorder requests; food safety and hygiene; opening and closing duties for the coffee bar; customer service; reporting equipment problems promptly.
- Manager: daily operations and staff supervision; roster, attendance and leave approvals; cash, sales and stock oversight; customer issues and escalations; opening and closing control.
- Service person: table service and cleaning; washroom checks; bookshelf tidying; supporting opening and closing; customer service.

**Employment types:** Full-time, Part-time, Contract, Intern.

**Shift templates:** Morning 09:00–17:00, Day 11:00–19:00, Evening 15:00–23:00.

| Leave type | From the earned balance | Paid | Half days | Attachment required |
|---|---|---|---|---|
| Annual leave | yes | yes | yes | no |
| Casual leave | yes | yes | yes | no |
| Sick leave | yes | yes | yes | no |
| Emergency leave | yes | yes | yes | no |
| Unpaid leave | no | no | yes | no |
| Half-day leave | yes | yes | yes | no |

**Task categories:** checklists: Opening, Closing, Table cleaning, Washroom check, Fridge temperature, Sales & cash, Stock, Coffee machine, Bookshelves, Equipment, Food safety; tasks: General, Events, Meeting, Accounts, Books, Follow-up.

**Routine tasks:** café closing count (daily, staff); day closing (daily, managers); the electricity bill (monthly, with the utility bill form); print the monthly accounts (the 12th); month closing (the 12th, an owner).

| Document category | Sensitive | Staff can see | Has expiry | Needed at onboarding |
|---|---|---|---|---|
| CV | no | yes | no | yes |
| Photograph | no | yes | no | yes |
| NID (front) | yes | yes | no | yes |
| NID (back) | yes | yes | no | yes |
| Passport | yes | yes | yes | no |
| Educational certificate | no | yes | no | no |
| Training certificate | no | yes | yes | no |
| Offer letter | no | yes | no | no |
| Appointment letter | no | yes | no | no |
| Signed offer / appointment | no | yes | no | yes |
| Job description | no | yes | no | no |
| Signed responsibilities | no | yes | no | no |
| Agreement | no | yes | yes | no |
| Confidentiality agreement | no | yes | no | no |
| Performance record | yes | no | no | no |
| Warning letter | yes | yes | no | no |
| Resignation | no | yes | no | no |
| Clearance | no | yes | no | no |
| Experience certificate | no | yes | no | no |
| Release letter | no | yes | no | no |
| Final settlement | yes | yes | no | no |
| Payslip | yes | yes | no | no |
| Other | no | yes | yes | no |

**Common café items:** a checklist of 38 (19 stock, 19 supplies) with Bangla names, units, shelf life and usual cover, added only when ticked.

**Onboarding steps:** copy of NID received; appointment letter signed; sign-in made and linked to the staff record; punch PIN set; job description and procedures read; shown around the shop and the café; first week working beside a colleague.

**States:**
- Orders to publishers: draft, sent, part received, received, closed, cancelled.
- Café orders: draft, approved, part bought, bought, cancelled.
- Uploads: reading, needs kind, ready, confirmed, discarded, removed.
- Offline items: waiting, sending, needs input, failed, done.
- Applicants: new, screening, interview, reference check, selected, approved, onboarding, hired, rejected, withdrawn.
- Money entries: final, waiting, cancelled, replaced (shown as Checked, To check, Waiting for a shareholder, Cancelled, Replaced).

**Book stock movements:** delivery received, opening stock, count correction (more), customer return; sold, damaged, lost, returned to publisher, count correction (fewer).
