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

## Every shelf is scanned twice (owner's choice, 11 Dec 2026)

What both passes agree on is sure; what only one saw is asked.

## What can go wrong in counting a shelf, and the plan for each (owner's questions, 11 Dec 2026; plan, not built)

The owner asked: will a low-resolution phone photo work on a large shelf; what if a book is found that is not in
the list; is it rechecked by its spine; what of different editions, publishers and translations of the same book;
"think deep about all the things that can go wrong"; and what the plan for reconciliation is.

**Honest state:** no real shelf photo has been tried. The figures below are worked out, not measured; the first
step of this work is a trial on the shop's own shelves.

### Seeing the shelf

| What goes wrong | Plan |
| --- | --- |
| One photo of a whole shelf is too coarse: a metre of shelf across a phone photo gives about 4 dots a millimetre, too few to read a thin spine | The shelf is never taken in one photo. The phone is moved along it at about a forearm's length, taking full-size photos that overlap, each showing 30 to 40 cm (10 or more dots a millimetre). This is why overlapping photos are merged without double counting |
| Video is coarser than photos | Photos, taken by themselves as the phone moves; not video frames |
| Blur, dim light, glare on plastic wrap or glass doors | Each photo is checked as it is taken; the app says "slower", "closer" or "tilt a little" and does not go on over a bad stretch |
| A stretch skipped | The app knows which part of the shelf it has seen (the shelf's ends and label are in the pictures) and asks for the gap |
| Wrong shelf label scanned, or a label missing | The books seen are compared with what the record says is there; if almost nothing fits, the app asks "is this really A-3-2?" before anything else |

### Telling which book it is

A book is known first by **the picture of its spine taken at intake** (with its height and thickness), not by
reading its words: matching a known picture needs far less detail than reading. Reading the words and the barcode
are the second and third means.

| What goes wrong | Plan |
| --- | --- |
| Editions, printings, publishers and translations of one title | The record is kept per edition (publisher, edition, binding, ISBN), never per title. Different publishers and translations nearly always differ on the spine (mark, design, translator, height, thickness) and are told apart like any two books |
| Two records whose spines look the same (a reprint at a new price, volumes 1 and 2, a paperback and its twin) | Known in advance: at intake each new spine is compared with all others and such pairs are marked **look-alikes**. On a shelf a look-alike is never decided from the spine: the app asks for that copy to be pulled out and its barcode or title page shown. Where even that is the same, the two are one record |
| No spine to see: thin, stapled or hand-bound books; spine turned inward; books lying flat or in a second row | Counted, not guessed: the app shows "something here it cannot name" with its place and width, and the person pulls it out and shows the cover or barcode. Shelves of thin books are better kept face-out or in boxes, each box a place of its own (A-3-2-14) |
| Sun-faded spine, missing or changed dust jacket, a price sticker over the spine | A weaker match is asked, not assumed; once confirmed, the new look of that spine is remembered beside the old |
| The same misreading in both passes | Caught only by the checks below (look-alikes, and hand-checking a sample) |
| Things that are not books (bookends, boxes, decorations) | Shown as "not named"; the person marks them "not a book" once and that place on the shelf is remembered |

### A book that is not in the list

Three different cases, treated differently:

1. **Known book, but the record says it is on another shelf:** proposed as a move. When the other shelf is counted
   and the copy is not there, the two differences cancel into one move.
2. **Known book, but the record says none are in stock:** an extra copy. Most often a return not entered, a sale
   entered on the wrong edition (see below), or a receipt never entered. Shown with those likely causes.
3. **Not in the catalogue at all:** never taken in. It is rechecked close up by its spine, then pulled out for its
   cover and barcode. If still unknown it is counted as "one unnamed copy at A-3-2" (so it is not lost) and put
   on the list for intake; it cannot be sold until it has been taken in.

### Reconciliation

- **The first count is a starting point, not a comparison.** Until every shelf has been counted once, differences
  say more about the old record than about the stock.
- **A copy is called missing only after everywhere it could be has been counted** (its shelf, the neighbouring
  shelves, display, café, held, damaged, the returns pile). Until then it is "not found yet".
- **Differences are paired before a person sees them:** missing here with extra there (a move); missing edition A
  with extra edition B of the same title (a sale probably entered on the wrong edition: proposed as a swap, with
  the sale shown); two catalogue entries for one book (proposed as a merge).
- **Time is allowed for:** sales, returns, moves and intake between the two passes and during the count; copies
  held at the counter, in a customer's hands or in the café are places of their own, not losses.
- **What is left** is shown with its value at cost and whose copy it is (the shop's or a publisher's on
  consignment, since the publisher's statement changes). Nothing in the record changes until approved, each change
  with a reason and a name; a write-off is its own approval.
- **The count checks itself:** now and then the app asks for one shelf to be counted by hand; the difference
  between hand and phone is the method's own error, shown to the owner, so its figures are trusted no more than
  they deserve.
- Two people counting at once, a phone without signal, and a count spread over days are allowed for: each shelf's
  count is complete in itself and carries its times.

### Suggested for the books that cannot be told apart any other way

A small label of the shop's own (a short code) inside the back cover or on the spine's foot, printed at intake,
**only** for look-alikes and books with no readable spine. Not on every book: it is work, and it marks the book.

### First step

A trial on the shop's own shelves: twenty photos of three kinds of shelf (ordinary, thin books, mixed), to measure
what detail a phone really gives and how often a spine picture matches. Everything above is adjusted from that.



## The counting plan's rules built (11 Dec 2026; logic only, hand-written data)

`prototypes/stock/` now 90 checks pass, `prototypes/orders/` 48 (run 11 Dec 2026). Added: look-alike editions
marked from spine descriptions (volumes of one work; reprints with the same words, size and colours; spines with
nothing to read) and always asked on the shelf unless a barcode was read; the first count as a starting point;
"not found yet" until the copy's shelf, the shelves above and below, and every display, café, held and damaged
place have been counted; a missing copy paired with an extra one into a move, or into a probable sale on the wrong
edition with the sales shown; unnamed copies listed for intake and never sellable; what is left shown with its
value at cost and whose copy it is; a write-off as its own approval; the hand-count sample giving the method's
own error. In orders: hand-over and courier booking are refused, naming the books, until an unweighed book has
been weighed, while the checkout quote uses the foretold weight and is flagged.

Limits: look-alike thresholds (3 mm) are reasoned, not measured; colours are compared as written names; pairing
is by numbers, not by knowing which copy moved; value is the catalogue's cost, not that copy's; nothing is posted
to the accounts; roles are not checked yet.

## To ask the owner, one at a time

1. (Answered 11 Dec 2026: a kitchen scale.) (Answered: the scale stands beside the box.)
2. What the shop's shelves are like and how they should be named.
3. Which order steps the customer is told about, and by what (SMS, email, a chat app).
4. Whether stock is held when the order is taken or when it is paid.
5. (Answered 11 Dec 2026: shelf names are a letter-number code, A-3-2.)
6. (Answered 11 Dec 2026: every shelf is scanned twice.)
7. Whether a display copy may be sold to fill an order (suggested: yes, marked on the pick list).
8. Who approves count differences (suggested: staff for moves, the owner for missing and extra).
9. A refused parcel: the delivery charge recorded as a loss and the customer flagged for payment in advance (suggested).
10. Courier charges with paisa: round to whole Taka and show the rounding (suggested).
11. "On the way" message says the amount to keep ready for cash on delivery (suggested).
12. A prepaid order is marked paid by itself on delivery (suggested).
13. Volumes of very different thickness count as look-alikes (suggested: yes).
14. A write-off may be approved in the same sitting as the missing approval, as two confirmations (suggested).
15. When the real weight changes the delivery charge after checkout, the shop bears the difference and it is recorded (suggested).
