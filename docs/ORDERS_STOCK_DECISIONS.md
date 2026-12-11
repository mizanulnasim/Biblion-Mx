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

## To ask the owner, one at a time

1. How the weight is taken (A, B or C above).
2. What the shop's shelves are like and how they should be named.
3. Which order steps the customer is told about, and by what (SMS, email, a chat app).
4. Whether stock is held when the order is taken or when it is paid.
