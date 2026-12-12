# The app as its users meet it: audit of 2 Dec 2026

Five reviewers used the running app on a phone-sized screen as a shareholder, a manager, a staff member and a customer, doing real jobs end to end (69 jobs in all), in English and Bangla. A sixth checked every screen for overlapping and uneven elements, and a seventh attacked the redesign plan. This is what they found. The plan revised against it is in [MIND_MAP.md](MIND_MAP.md).

## 1. What each person meets

### Shareholder
- **Home shows no business figures.** Sales, cash and what is owed are on Dashboard, about three screens down under "Waiting for you (17)". Profit is on no overview.
- **"This month" is not explained.** The accounting month runs 11th to 10th, so on 2 Dec the Dashboard says "Nov 2026 so far".
- **Paying leaves the page every time.** An electricity bill: 9 taps, 2 pages. A publisher part-payment and checking the balance: 5 pages. A salary and payslip: about 13 taps, 5 pages. Every save lands on the Money list.
- **"Pay staff and vendors" pays neither.** A salary needs a payslip issued on Payroll first; nothing says so. Publishers are on another page.
- **Approvals are split.** Home lists money entries only; Dashboard has a different list of 17 that only links away; leave, attendance, claims and event payments are decided on other pages.
- **The same fact shows different numbers.** Open tasks: 6 on Dashboard, 8 on Today's team. Closing steps: "1 of 6" on one page, 2 of 7 on another.
- **One staff member is four pages**: the person's page has no attendance, leave or pay.
- **Owner withdrawal is the 26th of 28 kinds** in the money form; his own row on Shareholders is not marked as his and cannot be opened.
- **Setup is one page 21,392 px tall** on a phone, Users at the very bottom.
- **An account can go below zero with no warning.**

### Manager
- **Home is 8,500 to 12,960 px tall**; her Punch-in button is 4,800 to 5,840 px down, under 20 or more notification cards, several repeated 4 to 6 times.
- **An interruption loses the form.** Every long form answers leaving with "Leave without saving?"; there is no draft.
- **Money asks "What is this?" with 15 accounting kinds**, eight ending "(request)". A vendor's bill is "Purchase on credit"; the bill has no Pay button; the payment form doesn't show what is owed.
- **She cannot see which publishers are due**: no Vendors, Pay or Dashboard page for her.
- **Closing blockers she cannot clear**: other people's open tasks, entries waiting for a shareholder.
- **Giving a task is a dialog 2,524 px tall with 30 controls** and no repeat option; repeating is a second page with everything typed again.
- **Offline works well** for sales, expenses and the shift, but nothing says "sent" afterwards.
- **Worked in place, as it should:** approving leave, changing a rota cell, adding a punch, a walk-in event registration, correcting a money entry, the café order.

### Staff
- **The punch button is the fifth block on Home, three screens down** (2,520 px on a 390 px phone), under the Stars card, "usual places" and 15 to 18 reminder cards that grow daily.
- After punching in the big button becomes Punch out and Take a break is the small one. Punch out doesn't ask.
- **Rota shows only his own row**; he can't see who else is working.
- A photo task gives no hint until Done is tapped. "Can't do it" hides behind More.
- **A task marked done offline looks unchanged.**
- **My pay** is one accounting sentence with no salary figure.
- Leave, claims, corrections, a phone change and a can't-work day all work and show Waiting then Approved.

### Customer
- **Booking works end to end**, free and paid; Bangla digits and +880 numbers are accepted; the ticket email is a proper ticket.
- **The Bangla page is half English because of content, not wording.** The heading takes the shop's name from Setup ("Biblion"); titles, place, description, about, hours and address have one field; the event type shows in English although types have a Bangla name.
- **Bangla headings look thin**: the heading font has no Bangla letters. (Made bold in the tidy; a Bangla display font would do it properly.)
- **A paid booking gets no email until staff verify it**, and nothing says when it will come.
- An error is one red line that never marks the field.

## 2. Faults found (to fix whatever the structure)

Fixed already, each in the tests' or checks' reach: Home's waiting money entries not opening; "New event" not opening; Stars failing after a finished task; a café-count task never finishing.

| # | Fault | Seen by |
|---|---|---|
| 1 | A challan photo with no lines read cannot be completed: it asks for a title and offers no way to add one | Manager |
| 2 | Customer orders opens filtered to "Book arrived", so a new order shows "Nothing matches" | Manager |
| 3 | A customer order can't be marked arrived by hand; "Collected" takes no balance and confirms nothing | Manager |
| 4 | Daily shift says "Drawer short Tk 50" while Day closing says "over by Tk 705" after later drawer expenses | Manager |
| 5 | Book sale discount "10%" is refused with a message at the foot of the page, not at the field | Manager |
| 6 | The leave list shows a raw code ("LTY-…", "paid") for the kind of leave | All three |
| 7 | The same notification repeated up to 14 times on Home; tasks announced as "you gave" to someone who didn't | Shareholder, manager |
| 8 | Searching money for "3,250" finds nothing; "3250" works | Shareholder |
| 9 | An account goes below zero with no warning; a negative drawer blocks a true shift | Shareholder, manager |
| 10 | Dashboard "Books this month Tk 0" beside Tk 1,000 of best-sellers; daily report "paid from the drawer Tk 0" for drawer expenses | Shareholder |
| 11 | A toast from the last page stays over the next page's button | Shareholder |
| 12 | Setup's "Find a setting" misses "opening days" | Shareholder |
| 13 | "Your usual places" changes by itself | Shareholder |
| 14 | Staff: Books → Deliveries → "Record a delivery" is a dead button | Staff |
| 15 | A task title with no details opens an empty box | Staff |
| 16 | A notice can be acknowledged without opening it; a claim is accepted without its receipt photo | Staff |
| 17 | A shift swap fails with "There are no working days in this to change" | Staff |
| 18 | The punch device refuses with the wrong message when the setting is off | Staff |
| 19 | After a second punch-in the card shows "out" while he is in | Staff |
| 20 | Café order: button "Add a title"; an empty café count says "Add at least one title" | Manager, staff |
| 21 | Daily shift heading "CASH DRAWER: CASH DRAWER"; "Handed to" offers bank accounts | Manager |
| 22 | A duplicate upload is refused with no way to the first copy; a duplicate member mobile names the person but gives no link | Manager |
| 23 | A repeating task made today duplicates a one-off given today | Manager |
| 24 | After reconnecting, a failed page stays on "Can't reach the server"; Day closing can't be opened offline | Manager |
| 25 | Customer page: a one-letter transaction ID is accepted; + goes past the seat limit; "Only N left" shows on an event nobody has booked; "Only 1 places"; sold-out is struck through; cancelled, unpublished and wrong links share one sentence; a long word runs off at 360 px | Customer |
| 26 | Customer page: times in Latin digits while the email uses Bangla digits; the tab title stays English | Customer |

## 3. Bangla on the screens

No untranslated message ids, nothing cut off, no sideways scrolling on the 43 screens a manager can open (the 23 owner-only screens were not read in Bangla). What remains:

- **The app's own English**: units ("loaf", "litre"), starter categories and accounts, shift names, the "Day closing" task, server-written "Check payment…" tasks, "bkash-এ", the letterhead.
- **One thing, several words**: leaving (পদত্যাগ / চাকরি ছাড়া / সাবেক / চলে গেছেন / বিদায়), amount (পরিমাণ / টাকার অঙ্ক / পরিশোধের অঙ্ক), counting (গণনা / গোনা), owner (মালিক / শেয়ারহোল্ডার), active (চালু / সক্রিয়), day off (অফ ডে / সাপ্তাহিক ছুটি); "বাকি" and "যাচাই" each carry three or four meanings.
- **Stiff**: "(ঐচ্ছিক)" on dozens of fields; "(অনুরোধ)" on money kinds; hyphen endings ("টাকা-এ ফিরে যান", "২ ডিসে-এর"); month names cut short ("ডিসে"); a loss shown as negative "লাভ".
- **Words a floor worker stumbles on**: খরচের দাবি, সংশোধন চান, পদত্যাগ, মূল্যায়ন, নৈমিত্তিক ছুটি, অপচয়, প্রত্যাশা.
- **Digits**: money and dates are Bangla; clock times and counts are mixed.

## 4. Overlapping and uneven elements

Checked on all 144 captured screens at four widths. Three true collisions and one sideways scroll, plus touching boxes, ragged filter rows, buttons taller than fields, stranded actions and wrapping inside cells. All fixed and re-measured (no screen scrolls sideways at 360 to 1440 px), except these, which belong to the redesign of the top bar: on a 360 px phone two long titles still break or cut, and the "Find on this page" box still takes the title's place on 19 screens.
