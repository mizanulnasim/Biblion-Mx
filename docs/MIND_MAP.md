# Biblion: what exists, and what it should be

2 Dec 2026. Written from the user's side, at the owner's request. It was the plan agreed before rebuilding the menu and screens; **section 2 has since been built** (owner's choices in [DECISIONS.md](DECISIONS.md), "Redesign by subject"). Section 1 describes the app as it was before. Section 2 is the second version of the plan, revised after five reviewers used the app as its users and a sixth attacked the first version ([AUDIT_USERS.md](AUDIT_USERS.md)).

## 1. What exists today (a shareholder's menu)

88 pages in all: 51 entries in the menu in 10 groups, 14 more listed on the Setup page, and 23 reached only from other pages. A manager sees 44 menu entries, a staff member 19.

```
(no heading)   Home · Tasks · Notices · Today's team · Dashboard · Reports · Biblion Stars
My work        My attendance · My pay · Resigning
Today          Upload a document · Café count · Daily shift · Day closing
Books          Type sales · New delivery · Book stock · New order · Customer orders ·
               Requisitions · Stock changes · Stock-take
Café           Café orders · Café items
Customers      Customers & cards · Shop events · Bookings · Promotions
Money          Money in & out · Claims · Pay · Vendors & publishers · Statements ·
               Shareholders · Month closing
People         Overview · Staff · Attendance · Rota · Leave · Payroll · Reviews ·
               Recruitment · Leaving · Former staff · Detail changes · HR records
Papers         Recent uploads · Document library
(no heading)   Setup · My settings
Setup page     Getting started · Café lists · Repeating bills · Money lists · HR lists ·
               Task lists · Punch devices · Leave types · Letters · Reviews · Onboarding ·
               Users · Activity log · Backup
```

**Why it feels clumsy**

- **It is a list of features, not of jobs.** "Type sales", "New delivery" and "New order" are actions sitting in the menu beside the lists they belong to.
- **One subject is spread over several places.** Money is in Money, Today (daily shift, closing), People (payroll), Reports and Statements. People is 12 entries.
- **Five pages answer "how are we doing?"**: Home, Dashboard, Today's team, Notices, Tasks.
- **Doing one job changes the page.** A new money entry, a delivery, a sale, an order, paying someone: each leaves the list you were on.
- **Three search boxes, none of which finds a bill.** "Go to" finds menu entries; "Find on this page" hides rows on the page; each list has its own search.
- **Paying always throws you out.** Sixteen buttons on six pages (Pay, Payroll, Vendors, Claims, Statements, Leaving) open the same full-page money form, which then lands on the Money list, never back where you started.
- **Opening a record behaves two ways.** A book, a booking or a money entry opens over the list; a customer, a staff member, a promotion or an event opens a new page.
- **The same thing is shown in several places.** "Tasks to check" is on Home, Dashboard, Today's team and Tasks; "who is in" is on four pages; Home and Dashboard each have a different "Waiting for you".
- **A staff member's punch button is the fifth block on Home**, under the greeting, the Stars card, "usual places" and notifications.
- **Names mislead.** "Bookings" means hiring the space, "Shop events" means our own events, and the café setup has a third kind of "planned events". "Statement" means three different things.
- **Things are in odd places.** Stars (about staff) is at the top. Upload (used all day, by everyone) is under Today. Events sit inside Customers, and an event's money is nowhere on the event.

## 2. What it should be (revised)

### What the first version got wrong

- **It traded a long menu for crowded pages.** Money with 8 tabs and People with 9 would wrap to three rows on a phone and push the list off the screen.
- **It left things without a home**: writing a notice, "Saved on this phone", a staff member's own rota, claims and reviews, Assets, Getting started.
- **It dropped the refresh button, the language switch and the connection light** without saying so.
- **It gave the shareholder the manager's day.** "Today's work" (café count, daily shift) is hers, not his.
- **It put a staff member's things behind an unlabelled circle**, and gave him a + with nothing he may do.
- **"Opens over the page" suits only short forms.** A delivery, a sale, the daily shift and the café count are too long for a panel on a phone. What cures "paying throws you out" is returning to where you started.
- **It forgot what the user reviews turned up**: profit and the month's dates on Home, one page for one staff member, a shareholder's own account, drafts for interrupted forms, collapsing repeated notifications.

### The rules

1. **One place per subject.** Nothing is in two subjects.
2. **The menu names subjects; the page shows the actions.**
3. **You come back to where you were.** After saving, you return to the page you started from, with what changed shown. Short forms open over the page; long ones are pages that return.
4. **Nothing typed is lost.** A long form interrupted keeps what was typed until it is saved or thrown away.
5. **Home is your day, by role.**
6. **On a phone a page shows at most three tabs and "More".** A person sees no tab strip where only one tab is theirs.
7. **One search for records and pages.** One main button per page.
8. **Nothing is removed**, and every old address still opens.

### The menu

| Entry | Inside (a phone shows three and "More") | Shareholder | Manager | Staff |
|---|---|---|---|---|
| Home | your day, by role | ✓ | ✓ | ✓ |
| Tasks | Today · History · Repeating | ✓ | ✓ | ✓ |
| My work | Rota · Attendance · Leave · More: Pay, Reviews, Expense claims, Notices and procedures, Resigning | if he has a staff record | ✓ | ✓ |
| Money | Money in & out · To pay · Closing · More: Vendors & publishers, Expense claims, Shareholders, Match a bank statement | ✓ | Money in & out, To pay (what she may), Closing (day) | – |
| Books | Book list · Sales · Deliveries · More: Customer orders, Orders to publishers, Stock count, Stock changes | ✓ | ✓ | Book list, with "Take a customer order" |
| Café | Daily count · Supply orders · Items | ✓ | ✓ | Daily count |
| Customers | Customers & cards · Emails to customers | ✓ | ✓ | – |
| Events | Our events · Space bookings · Gate · More: Participants, Event types | ✓ | ✓ | first two |
| Staff | Everyone · Attendance · Rota · More: Leave, Salaries & payslips, Overview, Reviews, Biblion Stars, Incidents & training, Assets, Hiring, Leaving | ✓ | ✓ (no salaries) | – |
| Documents | To check · All documents | ✓ | ✓ | – |
| Reports | every report, by subject | ✓ | ✓ | his two |
| Setup | Getting started first until done, then Settings · Lists · Users · Punch devices · Backup · Activity log | ✓ | – | – |

**Menu size: shareholder 11 (12 with a staff record), manager 11, staff 7.** Today: 51, 44 and 19.

- **To pay** is one list of what is owed to staff, vendors, publishers and claimants, with a "who" filter. Each line has Pay, which opens a small form over the page already filled in, showing what is owed. It replaces Pay, the paying half of Payroll and the pay button on Claims.
- **Closing** holds Daily shift, Close the day and, for those allowed, Close the month.
- **One staff member is one page** with tabs: Details · Attendance · Leave · Pay · Reviews.
- **Shareholders** shows each shareholder's account with the business; his own is marked "You" and opens.
- **Who is in today** is the top of Staff → Attendance and a block on Home, not a page of its own. People overview becomes the top of Staff → Everyone; former staff and detail changes are filters there.
- **The Dashboard** leaves the menu: its four main figures are on a shareholder's Home, and the rest (the chart, cash ahead, what to order, best-selling books, checks) is one tap behind them as "All figures".
- **Writing a notice** is a button on Notices and procedures for those allowed.

### The top bar and the phone's bottom bar

- **Phone top bar:** page title on one line · Search · Refresh · Notifications · the connection light. Language, My settings and Sign out are at the foot of the menu, under the person's name.
- **Computer top bar:** title · Search · + · Refresh · Language · Notifications · the connection light.
- **Phone bottom bar:** Home · Tasks · **+** · the person's daily job · Menu. The daily job is Café count for staff, Daily shift for a manager, Money for a shareholder.
- **+** offers only what the person may do: Money out, Money in, Upload a paper (straight to the camera or file chooser), Take a customer order, New task.
- **Search** finds pages, settings and records (staff, customers, books, money entries and bills, vendors, events). Amounts are found however they are typed ("3,250" or "3250"). No keyboard shortcut.
- **"Find on this page"** stays for long pages with no search of their own, but never takes the title's place. (Removed on 8 Dec 2026: see "One look for the same thing everywhere".)
- **Notifications:** the same line arriving again replaces the earlier one, so nothing appears 14 times. They open as a panel over the page.

### Home, by role

**Shareholder**

```
1. The shop now          Today's sales · Cash on hand · This month so far, with its dates
                         (11 Nov to 10 Dec) · Profit so far · What we owe, salaries included
                         Each opens what is behind it. "All figures" opens the rest.
2. How today is running  Who is in · last night: closed or not, drawer short or over ·
                         today: shift entered, café counted · warnings · notices
3. Your work today       Waiting for you, grouped by kind (money, leave, claims, event
                         payments), each with its note and bill photo; money decided
                         right there. Then salaries to pay, bills due, month closing.
4. Tasks                 To check · overdue in the shop · his own, if he has any
```

**Manager**

```
1. [ Punch in ]          then one thin line once she is in
2. How today is running  Who is in, late, on a break, absent · warnings · notices
3. Today's work          Papers to check → Café count → Daily shift → Close the day
                         each line: its state and one button
4. Waiting for you       Attendance, rota and leave requests, claims, tasks to check;
                         "your entries waiting for a shareholder"
5. Tasks                 Hers today, then overdue in the shop
```

**Staff**

```
1. [ Punch in ]  then  [ Take a break ] [ Punch out ]     the big button is always the
                         next sensible one; Punch out asks before the shift ends;
                         "Yesterday has no punch out" with a Fix button
2. My shift              today and tomorrow, and who is working with me
3. My tasks today        each with its one button; a photo task says so
4. Notices               to read and confirm
5. My star · my leave left
```

Reminder cards no longer pile up on Home; they are in Notifications.

### An event's money

Today a paid booking becomes an ordinary "Other income" entry with only a note naming the event; month figures lump it into other income, refunds are separate expenses, and the event's page shows one line of paid totals by payment way.

Each event gets a **Money** tab: collected (by bKash, bank, cash), waiting to be checked, refunded, what was spent on it, and what it made or lost. To count costs, a money entry gets one optional line, "For event". Space bookings show their fee the same way. Reports gets "Events: income, cost and result". The event's page also shows how many came.

### The customer events page

- The shop's name in Bangla (বিবলিওন) comes from Setup; the event type shows in Bangla; an event can have a Bangla title, place and description (the English is used where none is written).
- A paid booking gets an email at once saying the payment will be checked and when to expect the ticket.
- The wrong field is marked, with its message beside it.
- Cancelled says cancelled; times use the page's digits.

### Names

One name for one thing, everywhere:

| Now | Becomes |
|---|---|
| People | Staff (স্টাফ) |
| Shop events / Our events | Our events (আমাদের ইভেন্ট) |
| Bookings (hiring the space) | Space bookings |
| An event's bookings | Registrations |
| Pay · Payroll · Staff pay | To pay (in Money) · Salaries & payslips (in Staff) |
| Special orders | Customer orders |
| Requisitions | Orders to publishers |
| Café orders | Café supply orders |
| Stock-take | Stock count |
| Statements | Match a bank statement |
| "What is this?" with 15 kinds, eight "(request)" | Plain choices first (Expense, Vendor's bill, Sale, Transfer); the rest under "More kinds" |

### What changes in the specification and earlier decisions

The owner asked that no specification wording change without his approval. This plan would change about 30 lines; the ones that reverse his own earlier choice:

| Earlier | This plan |
|---|---|
| "Computer menu: stays as it is" (2 Dec) | Replaced by the eleven subjects, on phones and computers |
| "No command palette" (2 Dec) | One Search that also finds pages; no shortcut |
| The menu is ordered by how often each is opened | Ordered by subject |
| Dashboard is a page in the menu | Its main figures on Home; the rest behind "All figures" |
| The language switch is on the top bar | On a phone, at the foot of the menu |
| Home has "usual places" and the Stars card first | Home starts with the shop now (shareholder) or Punch in (manager, staff) |
| The phone's bottom bar: Home, Dashboard/Tasks, the daily job | Home · Tasks · + · the daily job · Menu |
| Tabs wrap onto a new line | Three tabs and "More" on a phone |

### What does not change

Permissions, approvals, the figures, offline working, the refresh button, the connection light, one filled button a screen, and every function. Every address keeps working, so links in old notifications and emails still open.

### Order of work

1. **The faults** in section 2 of the audit: they are wrong whatever the structure.
2. **Home by role**, with the punch first and the shop's figures first.
3. **The menu, tabs and bars.**
4. **Coming back to where you were; To pay with its small form; drafts for long forms.**
5. **One staff member as one page; a shareholder's own account.**
6. **Search.**
7. **Names**, in English and Bangla together.
8. **An event's money; the customer page's Bangla content.**

Each step is shown to the owner on screens before the next begins.
