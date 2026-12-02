# Biblion: what exists, and what it should be

2 Dec 2026. Written from the user's side, at the owner's request. Nothing here is built yet; it is the plan to agree before rebuilding the menu and screens.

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

## 2. What it should be

### The rules (so it stays simple)

1. **One place per subject.** Everything about money is in Money; everything about staff is in People.
2. **The menu names subjects; the page shows the actions.** No "New …" entries in the menu.
3. **You stay where you are.** Adding or changing something opens over the list and closes back to it. Only long work (a delivery, a stock-take, payroll) gets its own page, with a clear way back.
4. **Home is your day, by role.** Not the same page for a shareholder and a staff member.
5. **One search finds anything.** One row of tabs per page at most. One main button per page.
6. **Nothing is removed.** Every function that exists stays reachable; only its place changes.

### The top bar (the same everywhere)

```
☰   Page title        🔍 Search everything     ＋     🔔     (me)
```

- **Search everything:** pages, settings, staff, customers, books, bills and money entries, vendors, events. Replaces "Go to" and "Find on this page".
- **+ (quick add):** Money in, Money out, Sell a book, New task, Upload a bill or document. Each opens over the page you are on. (Replaces the separate Upload button.)
- **Notifications** open as a panel over the page, not as a page of their own.
- **(me):** my settings, language, my attendance, my pay, my leave, sign out.

### The menu

A shareholder sees 10 entries, a manager 9, a staff member 6.

```
Home        your day, by role (below)
Tasks       mine · to check · given by me · repeating
Money       [Money in] [Money out] [Pay someone] [Transfer]      balances on top
              Entries · Waiting for approval · Bills to pay (vendors, publishers) ·
              Staff pay · Claims · Shareholders · Month closing · Statements
Books       [Sell] [Receive] [Order]
              Stock · Sales · Deliveries · Customer orders · To order · Stock-take
Café        [Count] [Buy]
              Count · Orders · Items
Customers   Customers & cards · Promotions
Events      Events · Room bookings · Participants
              inside an event: Details · Bookings · Money · Tasks · Tickets & QR
People      Today's team · Staff · Rota · Attendance · Leave · Payroll ·
              Reviews & Stars · Hiring · Leaving
Reports     every report, in one list by subject
Setup       Settings · Lists · Users · Devices · Documents · Backup · Activity log
```

Where today's entries go:

| Today | Becomes |
|---|---|
| Dashboard, Today's team, Notices | parts of Home (Today's team also a tab in People) |
| Type sales, New delivery, New order | buttons on Books |
| Stock changes | inside Stock (a book's history) and Stock-take |
| Daily shift, Day closing, Café count | steps on Home's "Today's work"; also reachable from Money and Café |
| Pay, Payroll, Claims, Vendors & publishers, Statements, Shareholders, Month closing | tabs of Money (Payroll also a tab in People) |
| Biblion Stars | People → Reviews & Stars; a staff member sees their own star on Home |
| Upload a document | the top bar |
| Recent uploads, Document library | Setup → Documents; also found by Search |
| Former staff, Detail changes, HR records | inside People → Staff (filters and tabs) |
| My attendance, My pay, Resigning, My settings | the (me) menu |
| Shop events, Bookings | Events |
| The 14 Setup pages | tabs of Setup |

### Home, by role

**Shareholder**, top to bottom:

```
1. The business now      Today's sales · Cash on hand · This month so far · What we owe
                         (tap any figure to see what is behind it)
2. How today is running  Who is in · Last night's closing · Warnings · Notices
3. Waiting for you       Approvals, each with Approve / Send back, done right here
4. Today's work          Bills to enter → Café count → Daily shift → Close the day
                         (each line: its state and one button)
5. Tasks                 Yours, and what is overdue in the shop
```

**Manager:** the same page starting at "How today is running", then Today's work, Waiting for you, Tasks.

**Staff:**

```
1. [ Punch in ]  then  [ Take a break ] [ Punch out ]      today's shift beside it
2. My tasks today        each with its one button
3. Notices
4. My star, my leave left
```

### One job, one place: three walk-throughs

- **"I need to pay the electricity bill."** Money → Money out → a form opens over the page → Save → still on Money, the entry at the top of the list.
- **"A challan arrived with books."** Tap Upload (top bar) and photograph it → it is read → "Receive these books" opens with the lines filled in → Save → back where you were.
- **"How did the poetry evening do?"** Events → the event → Money: places sold, collected, still to check, refunded, and the entries behind them.

### An event's money

Today a paid booking becomes an ordinary "Other income" entry with only a note naming the event; month figures lump it into other income, refunds are separate expenses, and the event's page shows one line of paid totals by payment way. Each event gets a **Money** tab: collected (by bKash, bank, cash), waiting to be checked, refunded, what was spent on the event (an expense can be marked as for an event: snacks, a speaker's fee), and what the event made or lost. Room bookings show their fee the same way. Reports gets "Events: income, cost and result".

## 3. What does not change

Permissions, approvals, the figures, the offline behaviour, the customer events page, and every function. The addresses of pages stay working, so links in old notifications and emails still open.

## 4. Order of work

1. The menu, the top bar (Search, Upload, me), and tabs inside each subject.
2. Home by role; "Today's work".
3. Forms that open over the page (money entry, sale, order, pay).
4. Event money; Search everything.
5. Overlapping and uneven elements, screen by screen.
6. Bangla, rewritten to sound natural (already under way).

## 5. Compared with the second review the owner received

It reaches the same diagnosis and almost the same structure. Taken from it into this plan: the **+ quick-add** in the top bar, **notifications as a panel**, and **an event's costs and result**, not only its income.

Where it is wrong or we differ:

| It says | In fact |
|---|---|
| The menu has "32+ links" | 51 for a shareholder, 14 more on Setup |
| Staff cannot punch in on Home | They can; the punch card is there but fifth from the top. It moves to first |
| Every screen has "Find on this page" | Only pages with 8 or more rows and no search of their own; that coming and going is itself the problem |
| The Bangla menu has dead links and an extra group | The dead links are only in the clickable copies (seven Bangla screens were captured); "My work" shows for anyone with a staff record |
| Search opens with Ctrl+K | The owner chose no keyboard shortcuts (2 Dec 2026); the box is simply always in the top bar |
| Seven groups, with Tasks inside Home and no Reports | Reports is missing from its map. This plan keeps Tasks and Reports as their own entries: both are opened many times a day |
| Books and Café share one group | Kept apart: different people use them, and it costs only one menu entry |
| Payroll moves into Money | Paying salaries is in Money ("Staff pay"); working out the payroll stays with People, linked both ways |
