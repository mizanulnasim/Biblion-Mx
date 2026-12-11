# Orders, courier, stock places and shelf counting

The record of what the owner has asked for and decided about orders and stock, and what is suggested and not yet
decided. Nothing here is built. Owner's words are marked "(owner, date)"; suggestions are marked "suggested".

Permanent rule (owner, 11 Dec 2026): always think from the customer's and the user's point of view.

## Asked for by the owner (11 Dec 2026)

1. **Each book's weight is measured**, because the courier needs it.
2. **Order management is a module of its own.**
3. **The courier now is Paperfly; it may change.** So the courier is a replaceable part: the order module talks to
   "a courier" through one small set of calls (price for a parcel, book a pick-up, track, cash collected, return),
   and each courier is one file behind it. Its keys stay only in Script Properties.
4. **Where each book is kept** (inventory location management).
5. **Stock counting by recognising books on a shelf automatically**, where the same shelf may be scanned more than
   once and **no book is counted twice**, with **automatic reconciliation with the stock**.
6. **When someone orders a book, its exact place in the real stock is found.**
7. The owner will add more as it comes to mind, and asked for suggestions of what else is needed.

## Suggested, not decided

### Weight (needed first: it is taken at intake)

| Way | For the person | Accuracy | Cost |
| --- | --- | --- | --- |
| A. A kitchen scale beside the light box; its number is read from the same photo, or spoken or typed if unread (recommended) | One more place to put the book down, or none if the scale sits under the board | 1 to 5 g | A scale of a few hundred Taka |
| B. A scale that sends the weight to the phone | Nothing to read | 1 to 5 g | Dearer; one more thing to pair and to fail |
| C. Worked out from size, pages and paper | Nothing to do | Roughly 10 to 20% out | Nothing |

Recommended: A, with C as the check on it (a weight far from what the size and pages foretell is asked again), and
C alone only for books already in stock that are not at hand. A parcel's weight is the books' weights plus the
packing, whose weights are a short list in settings.

### Orders

- One order from the first message to the money received: taken (website, phone, social message, in the shop),
  confirmed, picked, packed, handed over, on the way, delivered, paid; or cancelled, refused at the door, returned.
  Each step with who and when.
- Stock is held for an order the moment it is confirmed, so the same copy is not sold twice; released if cancelled.
- The parcel: which copies, the box or bag chosen from their sizes and weights, the label and the packing slip.
- Cash on delivery: what the courier collected, what it has paid over, its charge; matched against the courier's
  statement, with differences listed.
- Returns: back into stock at a named place, or marked damaged.
- The customer is told at each step (in their language), and can see where the order is without asking.
- Part deliveries, pre-orders and "on order" books; a gift note; delivery charge by area and weight.
- The money side goes into the accounts that already exist in the app; no second set of books.

### Stock places

- Every shelf, stack, box and display has a short name and a printed label that a phone can read (room, case,
  shelf). A book's record says how many copies are at each place.
- A copy gets its place when it is shelved after intake: scan the shelf label, then the books.
- Moving books: scan the shelf they go to; the record follows. Books out of place are found at the next count.
- Picking an order: the list is in walking order, with the place and the cover picture; the picked copy is scanned,
  so the wrong book cannot leave.
- Places for copies not for sale: display, damaged, held for an order, at an event, at the café.

### Counting a shelf with the phone

- The person films or photographs a shelf after scanning its label. Books are recognised by their spines (the spine
  pictures and sizes taken at intake) and by barcode where one shows.
- **Never counted twice:** each seen book is tied to its place along the shelf (its order among its neighbours and
  its distance from the shelf's ends), so a second pass over the same shelf, or two photos that overlap, match the
  same books instead of adding them. A second pass is used as a check: what both passes agree on is sure, what
  only one saw is asked.
- Several copies of one title side by side are told apart by position, not by looks.
- What cannot be recognised (thin spines, books lying flat, books behind others) is listed for the person to scan
  or count by hand; nothing is guessed silently.
- **Reconciliation:** the count is set against the record shelf by shelf: missing, extra, in the wrong place.
  Sales and moves made while counting are allowed for by their times. Nothing in the record changes until a person
  approves the differences; each approved change is logged with its reason.
- Counting can be done a few shelves a day, so the shop need not close; the app says which shelves are longest
  uncounted.

### Also worth having (suggested)

- Low-stock and re-order list by publisher; books that have not sold for long.
- Books on consignment from publishers kept apart from books owned, since the statements differ.
- Damage and loss written off with a reason and an approval.
- A daily pick-up sheet for the courier and a hand-over signature.
- Addresses checked against the courier's areas when the order is taken, so a parcel is not refused later.
- Customers who refuse parcels often are flagged for payment in advance.
- Packing materials counted as stock.

## Weight: a kitchen scale (owner's choice, 11 Dec 2026)

The owner chose way A, and asked where the scale should go, since a scale in view is "one more thing to worry
about. Its shadows and everything. Which will make the app more prone to error."

Suggested, not decided: **the scale goes under the board, not on it.** The board with its rulers rests on the
scale's plate; only the scale's small number window shows, at the front edge of the picture, below the board and
outside where books lie. Then:

- nothing new stands on the board, so there is no new shadow and nothing new for the measuring to mistake;
- the person does nothing extra: the book is weighed while it is photographed;
- every placing of the book gives the weight again, so a wrong reading shows up by itself;
- the weight changing tells the app the moment a book is put down or lifted, which helps free-hand intake;
- the scale is switched on with the empty board on it, so it shows the book alone.

To allow for: the light box's walls must not rest on the board; the scale must not switch itself off after a
minute or two (choose one that stays on, or the app asks for a tap when the window goes blank); the scale's
limit (most take 5 kg) must cover board and heaviest book; a hand resting on the book changes the number, so the
weight is taken only when it stands still. If the window cannot be brought into the picture, the fall-back is the
scale beside the box and the number spoken or typed.

## The scale stands beside the box (owner's choice, 11 Dec 2026)

Asked where the scale should go (under the board was recommended), the owner chose **beside the box**. Nothing
changes inside the box. So:

- the book is put on the scale on its way into or out of the box, and the number is said, or typed where voice is
  off; the confirm card shows the weight and lets it be put right;
- the number said is checked against the weight foretold from size, pages and paper, and asked again when far off
  (this catches a misheard number);
- a book whose weight was not given is not held up: it is saved and listed as "weight missing", since the weight
  is needed only when the book is sent.

Not built. Still to settle: the words for saying a weight, and whether the weight is said before or after the photos.

## Packing weight is added at checkout (owner, 11 Dec 2026)

The owner: "Packaging weight should be added if necessary for the final checkout."

So the weight a delivery charge is worked out from, at the customer's checkout and again when the parcel is booked,
is the books' weights **plus the packing** the order would go in (bag or box, wrapping, filling), wherever the
courier charges by weight. The packing's weights are a short list in settings. The customer sees one delivery
charge, not the arithmetic. Where a book has no measured weight yet, its foretold weight is used and the order is
flagged, so the charge is not left blank. Being prototyped in `prototypes/orders/` (parcel) and
`prototypes/intake/weight.js`.

## A book never weighed is weighed before the courier is booked (owner's choice, 11 Dec 2026)

The customer's checkout uses the foretold weight, so the customer is never held up; the courier cannot be booked
until the book has been on the scale.

## Prototypes built (11 Dec 2026; logic only, hand-written data, nothing wired to the app or to any network)

- `prototypes/orders/` (44 checks pass): the order's twelve states and guarded moves with who and when; input
  checked; stock held at confirm and released at cancel; cancelling after hand-over becomes a return; part
  delivery; parcels chosen from a packing list by size and weight, split when nothing fits, packing weight added;
  the courier as a replaceable part (five calls, two sample couriers with different prices and status words; the
  same order code runs with either); cash-on-delivery matching (matched, short, over, missing, unknown); customer
  messages in English and Bangla that fit one text message.
- `prototypes/stock/` (61 checks pass): place codes and labels; moving copies with a log; merging several passes
  over one shelf (reversed, partial, overlapping photos, identical copies side by side) into one entry per book
  with a list of things to ask; reconciliation that allows for sales and moves during the count and changes
  nothing until approved; picking an order's copies in walking order.
- `prototypes/intake/weight.js` (36 checks pass): see `docs/INTAKE_DECISIONS.md`.

Limits stated plainly: no picture recognition has been tried (the shelf counting is fed hand-written sightings and
its tolerances are guesses until real photos exist); a book no pass saw is not counted and only shows as missing;
identical copies are told apart by position only; packing uses one flat stack; walking order is the order of the
place codes, not the shop's floor.

## Shelf names: a letter-number code (owner's choice, 11 Dec 2026)

A place is named by room or wall letter, bookcase number and shelf number counted from the top, as in **A-3-2**.
That code is printed on the shelf's label and kept in the record. As built in `prototypes/stock/places.js`.

**The numbering has no upper limit (owner, 11 Dec 2026: "Make the numbering scalable for any amount of storage").**
Rooms run A to Z, then AA, AB and on; the case and shelf numbers are any whole number; a shelf can be divided into
numbered boxes by adding a fourth part (A-3-2-14); another building or store is put in front with a dot
(W2.A-3-2), the shop itself having none. A small shop's codes stay as short as A-3-2, and nothing has to be
renumbered when storage grows. The walking order sorts by number, so A-99 comes before A-100. Built and tested
(61 checks pass in `prototypes/stock/`).

## To ask the owner, one at a time

1. (Answered 11 Dec 2026: a kitchen scale.) (Answered: the scale stands beside the box.)
2. What the shop's shelves are like and how they should be named.
3. Which order steps the customer is told about, and by what (SMS, email, a chat app).
4. Whether stock is held when the order is taken or when it is paid.
5. (Answered 11 Dec 2026: shelf names are a letter-number code, A-3-2.)
6. Two passes for every shelf (suggested), or one with a second only where unsure.
7. Whether a display copy may be sold to fill an order (suggested: yes, marked on the pick list).
8. Who approves count differences (suggested: staff for moves, the owner for missing and extra).
9. A refused parcel: the delivery charge recorded as a loss and the customer flagged for payment in advance (suggested).
10. Courier charges with paisa: round to whole Taka and show the rounding (suggested).
11. "On the way" message says the amount to keep ready for cash on delivery (suggested).
12. A prepaid order is marked paid by itself on delivery (suggested).
