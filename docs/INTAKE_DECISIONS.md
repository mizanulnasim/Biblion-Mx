# Book intake with the phone: the light box and the photos

Decisions about photographing a real book at intake so that its size, colour and pages are measured, not guessed.
This is a prototype outside the Mx app (tried on simulated photos only); nothing here is in the app yet. The same
rules hold: our own code, no libraries, free services, made-up samples, English and Bangla.

## What holds now (kept up to date; the sections below are the record, in the order things were decided)

Where a later decision changed an earlier one, the earlier text below is left as it was written and this list says
which holds. Last brought up to date 11 Dec 2026.

| Matter | What holds now | Replaces |
|---|---|---|
| How a book is shown | Free-hand, uninterrupted: the book is put down in several places and turns, lying and standing; the camera keeps running and keeps what is needed; only the book changes | fixed steps "front, back, spine"; "a third spine picture is sufficient" |
| Putting errors right | Nothing saved until the card is confirmed; every value changeable; one thing redone without redoing the book | |
| Colour reference | A colour chart shown at set-up and at the start of every session, with a quick recheck in a session if needed (which chart: undecided) | PTFE white patches and light traps in every photo; "no colour chart" |
| Rulers | Four transparent rulers as a frame, in every photo, angles measured | two rulers at 90° (still what the prototype and simulation use) |
| Lens distance | From the set-up photos at block heights the owner measures once with a ruler and types in, each asked twice (owner's choice, 11 Dec 2026) | learnt from books that can stand (kept only as fallback) |
| Focus | Frames at several focuses, lined up and put together; sizes from the board-sharp frame | one locked focus |
| Sizes | Hand-written finder; each side fitted through most of its outline; damage allowed for, not recognised | an outline model (tried twice, not adopted) |
| Details | Every photo recognised by Google; the book's own text and the Mx record weigh the same (they differ: the person chooses); the internet a third, weaker check; free Gemini for what stays unsure, then a paid model if the owner's setting is on | reading from the details page alone; the Mx record as the most trusted |
| Page count | Read from the book; spoken only when not found | always spoken |
| Thin books | Thickness from the lying photos over several placings, checked against the page count; nothing said | "no spine" spoken |
| Integration with Mx | Planned only; the owner will bring "all things books" together later | |

Open, found by the review of 11 Dec 2026 (not designed yet): where a confirmed card is saved (Books has no place
for sizes, pages or pictures); how a book is tied to a delivery line and its copies; when a book starts and ends
on the board; how many frames one kept photo is (exposures × focuses × placings); what the app does when Google's
recognition is out of quota or offline; which pictures go to the website and in what form; who may confirm; a known
object put through at the start of each session to catch a spoilt set-up.

## Decided by the owner

- **Light:** two tungsten bulbs (owner's choice, 10 Dec 2026).
- **Hands-free:** the app guides by voice and tones, so the book is simply shown to the camera (owner, 9–10 Dec 2026).
- **White reference:** PTFE white patches, one on each side of the card. No grey patch, and barcodes are not used as a
  white reference (owner's choice, 10 Dec 2026).
- **Light traps:** small black boxes standing on the grey card, one on each side beside the white patch, to measure the
  haze in the lens (owner's choice, 10 Dec 2026).
- **Rulers:** 12-inch transparent rulers. They may not lie at exactly 90° to each other, so the app measures their
  angles and never assumes them (owner, 10 Dec 2026).
- **Four rulers as a frame** (owner's choice, 10 Dec 2026): one along each side of the card with the book inside, so an
  open book that covers one ruler still leaves the others.
- **The grey card:** hand-cut, size not known, so its corners are not used as a check; the whole card must be in the
  picture (owner, 10 Dec 2026).
- **Set-up photos at heights** (owner's choice, 10 Dec 2026): a second, small piece of the same grey card (about
  25 × 30 cm) with a grid of thin black lines 2 cm apart, drawn with a matte marker. It is photographed flat, then on
  blocks at about 4, 10, 16 and 22 cm, while the big card's rulers stay in view. This teaches the app how the light
  changes with height.

## Planned, explained to the owner, not built

- **Lens distortion** is worked out from the rulers' marks across the set-up photos (straight lines must stay straight,
  marks evenly spaced) and from book edges: barrel or pincushion bend, the lens centre, tilt of the lens, colour
  fringing, and the small change of scale with focus.

## State of the prototype (10 Dec 2026)

- Finding the book in the picture: fixed and checked on 24 simulated photos (light traps were being taken for objects;
  books lying over a ruler were split in two; a covered ruler gave a false "the phone has moved").
- **Open problem:** measured sizes are still wrong in the simulated trial (width about 2 cm, height about 3 cm,
  thickness about 7 cm out). The cause is not yet found; the learned lens figures are off. Nothing is to be claimed as
  working until this is fixed and re-run.
- Not started: the four-ruler frame, lens distortion, the 2 cm grid piece, traps as boxes, a test on real photos.

## Books too thin to stand (owner's choice, 10 Dec 2026)

The owner: "Some books are so thin it cannot stand at all. (4 pages!). They actually have no spine."

Agreed ("Yes, this plan"), with the owner's addition:

- **The page count is spoken, hands free** (owner's choice, 10 Dec 2026): after each book's photos the intake manager
  says "page count" and the number, and the app records it. This is for every book, not only thin ones; the app says
  the number back so a mishearing is caught, and "page count" said again replaces it.

- **No standing photo for them.** At the spine step the person says "no spine" (or taps it), and the app goes on. The
  app also offers it by itself when the spoken page count is small (about 48 pages or fewer), or when nothing
  is found standing.
- **Thickness without the spine photo:** from the page count and the paper (about 0.1 mm a leaf, plus the cover), shown
  for the person to correct; a 4-page leaflet comes to under 1 mm. Width and height come from the lying photos as for
  any book.
- **Kind of binding recorded:** folded sheet, stapled (saddle-stitched) or thin glued. The site's pictures then show no
  spine: front, back and pages only, and a set picture never stands such a book on its edge.
- **The lens check skips them.** The focal length is learned from books that can stand (lying height against standing
  height); thin ones add nothing to it and are left out.
- **Lying flat:** a leaflet curls. A clear sheet over it (the same one used for open pages) keeps it flat for the photos.


## Reading a book's details: Google's text recognition first (owner's choice, 11 Dec 2026)

The owner: "The inner Pages of a book or in other places, the book name and details is usually written in a standard
font. Google OCR might be sufficient. In extreme cases, send to Gemini (like the documents do) might be enough."

- **Where the details are read from:** the book's printed details page (first edition, publisher, price, ISBN), which
  is photographed anyway for the site's inner pages. Not the cover, whose lettering is often drawn.
- **First reading:** Google Drive's text recognition (the same free reading the app already uses for papers, set to
  Bangla), then plain rules that pick out title, author, publisher, first edition and year, cover artist, printer,
  price and ISBN. An ISBN's own check digit proves it was read right.
- **Second reading, only when needed:** whatever the rules could not find or are not sure of is listed; only then is
  the page sent to Gemini, as papers are. The person confirms or corrects before anything is saved.
- **Built so far (prototype, `prototypes/intake/imprint.mjs`):** the rules, with 13 checks on made-up pages
  (`node --test imprint.test.mjs`: 13 pass). Not yet tried on real recognised text, which will be messier.

## The whole intake, reviewed: one recommended way (proposed 11 Dec 2026, for the owner to accept or change)

The owner asked for the best, fastest, feasible way, using everything, an outline model included ("Size of Model
U²-Net full / IS-Net is okay i think"), and for the reading to "retrieve all necessary metadata accurately".
Everything decided above stays (bulbs, voice and tones, white patches, light traps, four rulers, grey card, set-up
photos at heights, spoken page count, "no spine" books, text recognition first).

### The outline model was tried and is not adopted (trial, 11 Dec 2026)

IS-Net (88 MB, 1024 px, 1.7 s a photo on the test computer) outlined all 24 simulated photos of the eight test
books; its outline was used in place of the hand-written finder, with the true lens distance. Worst size errors:
**model 135 / 229 / 196 mm** (width / height / thickness) against **5.7 / 14.5 / 19.0 mm** for the hand-written
finder. Why, seen in the pictures: on a lying book it outlines the book cleanly and leaves the shadow out, but it
also takes the see-through ruler under the book for part of the book; on the standing spine it marks a sliver of
ruler and misses the spine. It knows "the main thing in a picture", not "a book among rulers". Only the 88 MB
version was run, only on simulated photos. It could still serve as a second opinion on lying books once the ruler
places are cut out of its answer; that is untried and not worth 44 to 88 MB on every phone until the hand-written
finder is shown to fall short on real photos. The trial package was not kept in the project.

### The recommended way, per book

1. **Photos, as now:** front, back, spine (or "no spine"), details page, inner pages. No extra photo for reading.
2. **Sizes: the hand-written finder,** with two changes that remove its weakest parts:
   - the lens distance comes from the owner's own set-up photos at known heights (the 2 cm grid piece on blocks),
     not learned from books (the learned value was 543.7 against a true 655.4);
   - the spoken page count checks the thickness (pages and paper give a rough thickness; a measured thickness far
     from it is asked again instead of saved). Three known errors remain to trace first (a height +14.5 mm, a
     thickness +19 mm, standing heights up to +12 mm).
3. **Details: every field from the place that prints it best, and two places must agree.**

| Field | Read from | Made sure by |
|---|---|---|
| ISBN | the barcode on the back (the phone browser's own barcode reader, where it has one) | its check digit; and the ISBN printed on the details page |
| Title, writer | details page (text recognition, rules) | the same words found in the front cover's recognised text |
| Translator, editor, pictures by, cover by | details page labels | person's glance |
| Publisher, printer | details page labels | person's glance |
| First published, year, later printing | details page | a Bangla calendar year alone is turned into the common year and marked unsure |
| Price (taka) | details page | the price on the back cover when printed there |
| Pages | spoken (decided) | the page count on the details page when printed |
| Language | the title's script | |

   Whatever is missing, or where two places disagree, is listed as unsure; **only those fields** go to Gemini with
   the page's picture, and the person confirms the whole card (by voice or a tap) before anything is saved.
4. **Speed:** recognition runs while the next book is being photographed, so nobody waits; the card for a book is
   ready to confirm a book later. Rules cost nothing; Gemini is called for a small share of books.

Built for step 3 (prototype): the labels above, a label alone on its line, taka against foreign prices, later
printings, Bangla calendar years, and `settle()` which applies the cover, barcode and back-cover checks. Not built:
the barcode reading, the recognition calls in the background, the confirm card, the set-up-photo lens distance, the
page-count thickness check. Not yet tried on real recognised text.

## Every detail checked everywhere, in three rings (owner's choice, 11 Dec 2026)

The owner: "All details should be checked everywhere in the book. For example Suppose sometimes the price is in the
inner flaps. A third check should be from internet. And the most reliable place to check is the mx apps book
requisition delivery and check." And: "I will integrate all things books later. But keep this in your plans now."

So no field has one fixed home (this replaces the "Read from" column above as a rule; the table stays as the usual
case). Every photo of the book is recognised (front, back, spine, flaps, title page, details page, inner pages), and
each field is looked for in all of that text. Then, in order of trust:

1. **The shop's own record in Mx (most trusted).** What Mx already holds about a title, found on 11 Dec 2026:
   - **Books:** title, author, ISBN, publisher, printed price, other names (aliases), Loyverse name;
   - **Requisitions:** the titles and copies ordered from each publisher;
   - **Deliveries:** per line the title, printed price, copies, cost, the name and ISBN as read from the challan, and
     the checks made when it was entered (a title or ISBN that isn't the chosen title's, a price off the usual rule);
   - **Stock:** copies kept by title and printed price (so a new printing at a new price is a real case, not an error).
   The book in hand is matched by ISBN, else by name or alias; when intake is done for a delivery being received,
   only that delivery's titles are candidates. Mx agreeing settles a field; Mx fills what the book did not give;
   where they differ both are shown and the person chooses (and Mx can be corrected from the book).
2. **The rest of the book.** A title or writer also printed elsewhere is right; a price or ISBN printed anywhere
   (a flap, the back) fills or checks the details page; the barcode's check digit proves the ISBN.
3. **The internet (least trusted).** Mx already asks Open Library, then Google Books, by title (`web-lookup.js`);
   intake would ask by ISBN first. It can agree, which settles a field, or fill an empty one, which stays unsure. It
   never overrules the book or the shop.

Gemini is asked only for what is still unsure after all three; the person confirms the card.

**Built (prototype only, nothing in the Mx app):** `settle()` in `prototypes/intake/imprint.mjs` takes the text of
every photo, the barcode, an Mx record and an internet answer, and returns the details, what is still unsure and
what differs between places; `mxBook()` finds the Mx title by ISBN, name or alias. 16 checks pass on made-up data.
**Planned, for when the owner brings all things books together:** the match against real Mx tables (narrowed to the
delivery being received), the internet question by ISBN, correcting Mx from the book, and what a confirmed card
writes into Books.

## A pointed outline model on a computer: tried, not adopted as it stands (trial, 11 Dec 2026)

The owner asked whether a more reliable model could run on a computer beside the intake (a laptop with a Ryzen
5650U, 16 GB memory, built-in graphics), also to show the details card and run background work. Segment Anything 2
(Apache-2.0) was tried on the 24 simulated photos of the eight test books, pointed at the middle of where the
hand-written finder sees the book, its outline then measured with the same code and the true lens distance.

| Way | Worst error W / H / D (mm) | Seconds a photo (4-core test computer, no graphics card) |
|---|---|---|
| Hand-written finder | 5.7 / 14.5 / 19.0 | |
| SA2 small, one point | 45.4 / 65.1 / 32.3 | 1.7 |
| SA2.1 middle, one point | 24.4 / 45.8 / 50.5 | 3.4 |
| either, pointed with a box round the book | over 100 | |
| either, with eight "not the book" points round it | empty outlines on 5 or 6 of 24 photos | |

- It is not reliable alone: on some books it takes the picture printed on the cover for the whole thing (night-train
  height −46 to −65 mm), on others it adds to the outline.
- Where it is right it is very right, and on exactly the two books the hand-written finder gets wrong: collected's
  height +14.5 → +1.5 (middle model), monsoon-ledger's thickness +19.0 → −0.7 (small model).
- As a second opinion ("save only when both agree within 5 mm") the middle model would have passed three books, all
  truly within 5.6 mm, and stopped five: two real faults of the hand-written finder and three false alarms. Too
  many false alarms to use as it stands.
- Limits of the trial: simulated photos only (the model was trained on real ones); three ways of pointing; the
  trial tools (AGPL) were used in a temporary folder only and are not in the project.

So the plan is unchanged: the hand-written finder measures; its own checks guard it (shape, front against back,
outline against rectangle, thickness against page count). The model's two good answers say the finder's two big
errors are outline errors, which is where to look next. A computer at the light box is still useful for the details
card and background work; the model question can be reopened on real photos.

Damaged books (owner's choice, 11 Dec 2026): "No need for recognize damaged books. Just to account for it for
measurements." So damage is not detected, recorded or shown. The size wanted is the book's as made: each side is to
be fitted as a straight line through most of that side, so a bent corner or a tear does not move it. The test books
are all undamaged: damaged ones are to be added to the simulated test before anything is claimed.

## Sides fitted through most of each side: the cause of the largest height error (found and fixed, 11 Dec 2026)

Cause, seen by laying the model's outline over the hand-written one for the book "collected": a few stray pixels
joined to the outline at two corners (beside a white patch and at the far corner), and the rectangle was the
tightest one round the whole outline, so those few pixels pushed two sides out. Now the rectangle starts from that
one, is turned to the way most of the long sides run, and each side is moved to the middle of its own outline
(`rectOf` in `prototypes/intake/colour.js`). This is also the allowance for damaged books asked for above.
`node dbg/P1.mjs`, true lens distance, worst error over the eight books: width 5.7 → 3.9 mm, height 14.5 → 3.8 mm,
thickness 19.0 → 11.0 mm (collected's height +14.5 → +1.5). Still wrong: monsoon-ledger's thickness +11.0,
standing heights up to −15.9, and everything with the learned lens distance (543.7 against 655.4). Not tested on
damaged books (none in the simulated set yet); the full simulated run has not been repeated.

Ideas from the owner, 11 Dec 2026, noted and not yet tried: several photos of a book in different places, to tell
shadow from book (the front and back photos already are two such photos: cat-stars reads 207 mm wide from the back
and 200, the true width, from the front); and the phone's own picture processing changing colours (the plan
undoes the tone curve and divides by the empty box, which cancels brightness, white balance and dark corners, but
not a phone's added colour strength or its local contrast tricks: to be measured on a real phone).

## The aim: free-hand, uninterrupted intake (owner's direction, 11 Dec 2026)

The owner: "In the ideal world, i will just place the book in different places on the gray board in different
orientations free hand, uninterrupted. The camera keeps taking photos and keeps that are needed for the whole
process ( example: sharpness etc.). The lights, phones, gray boards, scales all are stationary. Those do not change.
Only the book changes". Also asked the same day: whether combining several photos, frames or colour channels helps
(answer given: yes; the free ones first: front and back together, colour channels apart, frames averaged).

How this is to be built (proposed, not built, nothing tested):
- The camera runs all the time. A frame is compared with the empty box: something reaching in from the picture's
  edge is a hand, so nothing is kept; when the book lies still with no hand in view, the three-exposure photo is
  taken.
- Each such photo is scored (sharp, no glare over the cover, whole book in view, not over a patch or trap) and
  sorted by what it shows: front, back (the barcode), spine, open pages, details page. The best of each kind is
  kept; the rest still serve the measuring and are then dropped.
- Every placing is used: sizes from all of them together (a shadow only ever adds), thickness also from how the
  top shifts between places, glare removed by putting placings together.
- No stops: a short tone when a photo is kept, another when the book has all it needs; a voice only says what is
  still missing. The board seen empty again ends the book. The spoken page count stays.
- Because only the book changes, anything else changing (a ruler moved, a bulb dimmer) is noticed against the
  empty box and said at once.

**Room for putting errors right (owner, 11 Dec 2026: "But there must be room for error adjustments").** Free-hand and
uninterrupted must not mean unchangeable. Proposed, not built:
- Nothing is saved until the book's card is confirmed, and every value on the card can be changed by hand: each
  size, each detail, and which photo is kept for each side.
- A doubtful value is marked on the card with what the places disagreed on, so the eye goes there first.
- One thing can be done again without redoing the book: put the book back for another photo of one side, or say
  the size or detail aloud.
- While intake runs, "wrong" (or a set tone answer) throws away the last kept photo or the last book's card back
  to unconfirmed; cards wait in a list and can be reopened later.
- After saving, the title is corrected in Mx as any title is, and the change is logged.
- Corrections teach: if people keep correcting sizes the same way, the app says the set-up needs redoing, and the
  set-up can be redone at any time.

## A colour chart at set-up replaces the white patches and light traps (owner's choice, 11 Dec 2026)

The owner: "I have decided to replace the white patch and black dark box. I want to use a color calibration chart
instead. But which one i will use is still unsure. It will be placed in the scene only for calibration." And: "So,
local adjustments, selective color manipulation etc can be accounted for. I my use a very basic one or a very
advance one. I don't know the patch numbers or what they cover yet."

This replaces, above: "White reference: PTFE white patches" and "Light traps" (both owner's choices of 10 Dec
2026), and with them the "no colour chart" basis of the colour work. The grey board, rulers, bulbs and set-up
photos at heights stay.

Proposed handling (not built, nothing tested):
- **Any chart is found:** a chart is a regular grid of flat coloured squares; the app finds the grid, counts rows
  and columns, and reads each square's middle. No chart is assumed.
- **Its true colours must come with it.** A chart corrects colour only when each square's true colour is known. So
  the app holds the published values of common charts and picks the one whose layout and colours fit; for any
  other, the owner loads the chart's own data file, or types its values once. A chart with no known values can
  only show that a phone is steady from day to day, not that its colours are true.
- **The correction grows with the chart:** few squares give a simple overall correction; many squares also correct
  single hues (a phone's selective colour changes). The app chooses how fine to go by leaving squares out in turn
  and checking they are still predicted, so a small chart is never over-fitted.
- **Local adjustments are measured, not assumed away:** at set-up the chart is photographed in a few places and
  with something bright and something dark beside it. If the same square reads differently, the phone is changing
  parts of the picture on its own; the app says so and by how much, and that camera setting is not used.
- **What the patches and traps did in every photo must now come from the board:** the bare grey board round the
  book still follows the bulbs' changes; the board's colour is tied to the chart's white and greys once at set-up.
  Lens haze, which the traps measured in each photo and which rises when a pale book is in view, will have to be
  worked out from the picture's own brightness with a figure learnt at set-up from the chart's black square. This
  is weaker than a trap in every photo; how much weaker is to be measured.
- The prototype's colour code and simulated box still use patches and traps and are to be changed.

## Three more causes of wrong sizes removed (11 Dec 2026, simulated photos)

1. **Lens distance from the set-up, not from books.** A board raised by a known height looks larger by a known
   share, so the set-up photos give the lens distance directly: 655.5 against a true 655.4 on the test set, where
   learning it from the books gave 543.7. **This needs the height of each set-up block measured once with a ruler
   and given to the app** (a 2 mm slip moves the figure by about 1%). Without measured heights the app still falls
   back to learning from books. *The owner has not yet been asked to agree to measuring the blocks.*
2. **Front and back together** (the owner's "several photos" idea, first step): when the two lying photos differ by
   more than 3 mm the smaller is taken, since a shadow only ever adds. cat-stars' width +3.9 → +0.3 mm.
3. **Deep shadow at a standing book's foot** was taken for book ("much darker than the floor"), which made
   monsoon-ledger 11 mm too thick. A black cover ends sharply all round; a much-darker patch that meets bare floor
   along a quarter of its rim or more has a soft rim and is now left out. +11.0 → −0.2 mm.

`node dbg/P1.mjs`, true lens distance, worst error over the eight books, start of the day → now: width 5.7 → 3.9 mm,
height 14.5 → 2.3 mm, thickness 19.0 → 3.0 mm. Still open: rooftop's width +3.9; the height read from a standing
book is up to 10.7 mm out (used only as a cross-check); no damaged or black books in the test set.

## Focus (owner's question, 11 Dec 2026; proposed, not built)

- A lying book's top is at most a few centimetres above the board, so with focus locked on the board at set-up it
  stays sharp and the picture's scale never changes. Focus is locked wherever the phone's browser allows it.
- A standing book's top is 13 to 30 cm nearer the lens and may be soft with that focus; refocusing also changes
  the picture's scale a little. So for such photos the app may refocus, and takes the scale again from the rulers,
  which are in every photo. The set-up photos at heights teach how scale changes with focus.
- Where a phone will not let the browser lock focus, it focuses by itself and the rulers give the scale each time.
- Each photo's sharpness is measured; a soft one is not kept (in free-hand intake, simply the sharper frame wins).
- Text pages are always focused on the page itself.

## Focus: the owner's corrections (11 Dec 2026), replacing the proposal above

The owner, on each point of the proposal:
- one locked focus for lying books: "Will not work. If needed, photos from different focuses should be used. By
  refocusing or focus stacking."
- standing books and the change of scale on refocusing: "Check how to mitigate"
- phones that will not lock focus: "Check for best solution. Some phone cameras switches sensor while taking nearer
  photos. How to solve?"
- sharpness measured, soft frames not kept: "For focusing as well"
- text pages: "Yes. The words must be clear. Focus stacking?"

So (proposed handling; a first focus-stacking prototype is being written; nothing tested on a phone):
- **Several focuses, put together.** Every kept photo is made from frames at more than one focus: one sharp on the
  board (so the rulers give the scale) and one or more sharp on the book's top or the page. The frames are lined up
  (refocusing changes scale and shifts the picture a little) and each place is taken from the frame sharpest there.
  Sizes are measured in the board-sharp frame's own geometry, so refocusing cannot move them.
- **The app focuses by its own sharpness measure** where the phone lets the browser set focus: it steps the focus,
  measures sharpness on the board and on the book, and keeps the best for each. Where the phone only focuses by
  itself, frames are taken as it hunts and the sharpest for each part are kept.
- **Lens switching.** Some phones change to another lens (a close-up or wide one) when something is near. The app
  asks the phone for one named back lens and stays on it; the box is to be tall enough that the nearest book top
  is farther than that lens's nearest focus. A switch that happens anyway shows at once (the rulers jump in
  scale and place): that frame is dropped and the app says so. How each phone names its lenses, and whether its
  browser lets one be held, is not known from here: it must be tried on the owner's phone.
- **Text pages** are stacked too where a page curves towards the gutter, so every word is sharp for reading.

## The full simulated run after the day's fixes (11 Dec 2026, `out/run-v6-quick.txt`)

One phone, ten books, small pictures (one pixel is 0.7 mm on the board), lens distance from measured set-up heights
(found 655.4, true 655.4). **Still 0 of 10 books pass the app's own checks**, though the sizes are much nearer:
- size errors: eight books within 1.0 mm in width, 4.4 mm in height and 2.9 mm in thickness; three bad readings
  remain (delta's height +25.6 mm, rooftop's width +7.5 mm, cat-stars' height +5.8 mm);
- why books fail: "the spine and the covers measure differently" 8 times (the height read from the standing book is
  up to 33 mm out); "the back and the front measure differently" 7 times (that check allows 1 mm, about a pixel and
  a half here); "the phone has moved" raised wrongly 4 times; a glint twice; "something else on the floor" once.
Next to trace: the three bad readings, the standing height, the false "phone has moved", and whether the 1 mm
check suits pictures this small. Colours are not reported while a book fails.

## Prototypes for the chart and for focus (11 Dec 2026; made-up pictures only, no real photo or chart yet)

**Any colour chart** (`prototypes/intake/chart.js`, `node --test chart.test.mjs`: 12 pass):
- finds any grid of flat squares from 2 × 3 to 10 × 14, turned and in slight perspective, with a ruler in view, and
  reads every square; gives nothing when only a ruler is in view; works out which way round the chart lies;
- fits the correction to the chart's size: 6 squares get a simple gain (error 0.20 → 0.05), 24 and 140 squares get a
  colour mix with a tone curve (0.17 → 0.001–0.002); a look that pushes one hue is followed with 24 or more squares;
- measures whether the same square reads differently in different placings (a phone adjusting parts of the picture).
- Known limits: squares must be at least about 12 pixels apart; a chart cut by the picture's edge, a chart that is
  not a plain grid, glossy glare and two charts in view fail or are untried; anything that really is a grid of flat
  patches (a keyboard, a tiled cover) would be taken for a chart; clipped squares are not yet left out; readings
  are expected already divided by the empty-board picture.

**Focus stacking** (`prototypes/intake/stack.js`, `node --test stack.test.mjs`: 6 pass): lines up two frames that
differ in scale and place (a 1.5% change found to 0.03%), then takes each place from the sharper frame (error
against the all-sharp truth 0.019, against 0.091 and 0.118 for the single frames). Known limits: two frames only,
small pictures; about 6 pixels of board beside a book's edge stay soft; a bad line-up is not yet detected.

## An error common to all books, and the false "phone has moved" (11 Dec 2026, simulated photos)

**The common error.** Nearly every lying width and height came out too large: median +0.5 to +1.0 mm in width and
+0.9 to +1.8 mm in height (`node dbg/P5.mjs`), on the eight test books.
- Ruled out: the way blurred edges are placed (finding them in plain light, not its square root, left the error).
- Cause of the width error, shown by test: **covers that curl up.** The simulation lifts each lying cover by 0 to
  3 mm, as real covers do, so its top is nearer the lens than the measured thickness says and looks up to 0.7%
  larger. The same books photographed with flat covers (`NOCURL=1 CACHE=B-nocurl.bin node dbg/B.mjs 1 1 quick`):
  median width error +0.1 and +0.05 mm.
- Height: still about +0.7 to +1.0 mm with flat covers, and two readings 8 to 9 mm out in that set. A second cause,
  not yet found.
- Remedy for curl, not built: with the book in several places (the free-hand aim), the height of each top edge can
  be measured from how much of the book's side shows, and one box solved that explains every photo. A book lying
  half on a ruler is tilted the same way (the simulation does not yet do this).

**"The phone has moved", wrongly.** The measure (ripple along the rulers' marks) is 0.091 to 0.112 in every unmoved
test photo, and the limit was a fixed 0.1, in the middle of that. A real move (`node dbg/P7.mjs`): a quarter of a
pixel gives 0.13, half a pixel 0.21, one pixel 0.37 to 0.43. The limit is now the unmoved ripple learnt from the
first books plus 0.07, about a third of a pixel. A full run to confirm is under way.

## The standing (spine) view too: several pictures from several placings (owner's choice, 11 Dec 2026)

The owner: "The spine views should also be several pictures from several placement". This widens "A third spine
picture is sufficient" (10 Dec 2026): the standing book is photographed in several places and turns, like the
lying book.

What it is to give (not built):
- the thickness from every standing placing, agreed between them (a shadow or a stray bit only ever adds, so
  placings that differ show which is wrong);
- the standing height, today up to 33 mm out from one photo, from how the spine's top shifts between placings,
  which also shows how far the book leans;
- with the lying placings, one box (width, height, thickness, each top edge's own height) that explains every
  photo, which is also the remedy for curling covers;
- the spine's colours and lettering free of glare, by putting placings together.
The prototype and its simulated test still take one standing photo.

## The chart reader's four known limits (owner: "Solve these", 11 Dec 2026; made-up charts only)

`node --test chart.test.mjs`: 24 pass.
1. **Small squares / any picture size:** the picture is searched at several sizes. Squares down to 6 pixels apart
   are read (was 12); a 1600 × 1200 picture takes 0.04 to 0.27 s. Still open: in a full 12-megapixel photo the two
   largest sizes are skipped, so squares there must be about 48 pixels apart or more.
2. **Cut by the edge:** the part in view is returned with which side is cut, so the app can say which way to move
   the chart; cut squares are marked and left out. **Not one plain grid:** a grid with a row of other squares, and
   a chart of two panels, are read as blocks and fitted together. Free shapes (wedges, scattered discs) give
   nothing, by design.
3. **Glare:** squares that are clipped, shine, shade across or carry a mark are marked bad and left out; with a
   strong glint over 10 of 24 squares the correction is still right (error 0.002; with the spoilt squares kept in
   it would be 0.35, and is then refused as not believable). A second placing fills the bad squares.
4. **Chart or some other grid:** a keyboard and a cover tiled in two colours are refused (marks inside, squares too
   alike, too few hues and greys); and when the chart's true values are known, a grid that does not fit them is
   refused however it looks (a wrong table gives error 0.51 against 0.002 for the right one).
Still limited: a faint veil of glare over thin gaps is not seen (correction then about 6% off and still accepted);
the "believable" limit is a guess to be set on real photos; a paint sample card would pass until its values fail
to fit; a grey square close to the rim's colour at a row's end is missed. No real photo or chart has been tried.

## The Mx record and the book's own text weigh the same (owner's choice, 11 Dec 2026)

Owner: "the mx and ocr both metadata should have same weighting." This replaces the earlier order in "every detail
checked everywhere" where the Mx record was the most trusted ring.
- For each detail the text read from the book and the matched Mx record are two equal sources; neither overrides.
- Both give the same: sure. They differ: the card shows both and the person chooses. Only one gives a value: it is
  used, and is sure only when something else agrees (elsewhere in the book, the barcode, the internet).
- The internet stays a third, weaker check: it can agree, never outvote.
- Which Mx record counts is still guarded (a match by name alone is shown as such).

## Putting frames together: four faults from the review put right (11 Dec 2026; made-up frames only)

`node --test stack.test.mjs`: 12 pass.
- **Frames of different brightness** now line up: the brightness between them is found with the fit (frames 1.15 and
  1.4 times brighter give the same fit; a card's edges stay within 0.03 pixel after stacking two or three frames).
- **A fit that cannot be trusted is refused** and that frame is left out, never used unaligned: a change beyond
  what refocusing does (over 5% in size, or 3% of the picture in place), frames that share no shapes, shapes that
  run one way only.
- **Noise** is measured from the frames together, so faint fine print is no longer taken for noise (the sharp
  frame is chosen for 0.999 of a faint half; before, 0.04).
- No frames, or frames of different sizes, are refused with a plain message; values no longer overshoot at edges.
Still limited: sharpness of one frame alone cannot tell fine texture from noise (the free-hand capture must give
it the noise from several frames); real phone noise is not like the test's; one brightness factor per frame (no
colour shift); a thin band beside a book's edge stays soft; turning between frames is not allowed for; no real
photo tried; the limits are guesses until then.

## The details reader after the review (11 Dec 2026; made-up pages only)

`node --test imprint.test.mjs`: 36 pass. Faults the review reproduced and that are now put right:
- Bangla vowel signs were dropped when comparing, so different words matched; a title matched any longer title
  that began with it (volume 2 taken for volume 1). Titles must now be equal; names match by whole words.
- The Mx record was found by title alone. It is now found by ISBN (10 or 13 digits), else by title and writer
  together, and the card is told which ("matched by name").
- Equal weight (owner's choice above): agree, sure; differ, both shown and the person chooses; a value only one
  side has keeps that side's own sureness (the other's silence does not lower it); a value only Mx has is sure
  only when the record was matched by ISBN and Mx did not itself take it from the internet.
- A record matched by name does not confirm that name (it would be confirming itself).
- Price: another currency is not taken for taka; a letter O among digits makes it unsure; two prices (hard and
  paper cover) are both kept; a price from Mx or the internet alone is never sure.
- ISBN: split over lines, with spaces or dots, several on a page, "no ISBN" said outright; a barcode counts only
  when it is a valid book number.
- Labels: two on one line, labels with endings, "cover and illustration"; later printings listed; front-matter
  pages added to the count ("16+240").
- New: volume, distributor, compiler, several writers, binding, the first printing's Bangla date.
Still limited: "প্রকাশক" alone on a line takes the next line, which may be a person and not the press; title and
writer by position are guesses on pages with a series name or a dedication; writers are split at commas; nothing
has been tried on text really recognised from a photo.

## Owner's choices, 11 Dec 2026 (asked one at a time)

- **Set-up blocks:** measured once with a ruler and typed in (owner's choice, 11 Dec 2026). The app asks each
  height twice, since 2 mm wrong puts the lens distance 8 out.
- **A publisher shown only as a logo** (the text reading sees no words): the ISBN's first digits, learnt from
  books already confirmed, fill the publisher (unsure until confirmed); with neither words nor ISBN the card asks
  the person to pick from the Mx list; **and the app also learns logos**: it keeps a picture of each logo once
  named and matches later ones on the phone (owner's choice, 11 Dec 2026). Not built; small or foil-printed logos
  may not match, to be tried.
- **Mx integration waits** (owner: "a bigger job. Should wait now"): where a card saves, delivery lines and
  copies are not asked about now.- **A check each session:** the colour chart is shown at the start of every session, and again as a quick
  recheck during a session if needed (owner's choice, 11 Dec 2026: "C. If needed, in session quick recheck").
  This replaces "the chart only at set-up". It catches a change of colour; a change of size or a nudged phone is
  still caught by the rulers and the board in each photo (the chart, being of known size once read, also gives a
  size check: to be built). When a recheck is "needed" (the app asks, or the person chooses): open.

## The code reviews of measuring and colour, and the standing height (11 Dec 2026; simulated photos only)

**Run 7** (`out/run-v7-quick.txt`): the false "phone has moved" is gone (0, was 4). Still 0 of 10 books pass:
"spine and covers measure differently" 8, "back and front measure differently" 8.

**Standing height, cause found by the review and confirmed:** a standing book's outline is its foot, its top and
the upright sides between; one rectangle was fitted to all of it, so the head and tail of the top were looked for
in the wrong place, worse the further the book stood from under the lens. Changed: the top's head and tail are
now found from where the outline ends when read as floor and as top (the nearer-in of the two); the long sides
are found as before. `node dbg/P1.mjs`, eight books, standing height error:
before 0.0, −10.7, −2.5, −0.2, +8.9, +9.3, +0.1, −0.4; after +5.1, +4.4, +2.6, −0.1, −0.3, −0.4, +0.4, +6.0.
Thick books are now right; four thin books (5 to 13 mm) read 3 to 6 mm tall, two of them worse than before.
Cause of that not yet found (a thin top's head and tail are only 10 to 25 pixels long in these small photos).
A first try that used the new top for all four sides made thickness wrong on thin books (up to +10.7) and was
dropped. Widths, heights and thicknesses from the lying photos are unchanged. No full run yet with this change.

**Other findings, checked by me:**
- The simulator raises all four edges of a curled cover, not only the fore-edge (confirmed in `sim.mjs`); this
  adds to the +1 mm height reading. It is not the whole cause: flat covers still read about 1 mm tall. Open.
- The 1 mm back-against-front check is tighter than the curl allows; to be replaced when sizes come from all
  placings together.
- Limits written in pixels of the 600 × 800 test photos (search windows, smallest piece, thin-part removal) must
  become millimetres before full-size photos; thin-part removal takes off 6 mm, not the 3 the comment says.
- Colour: no colour figure exists yet (every book fails a size check first). The simulated camera is simpler than
  a phone (no colour boost, sharpening, noise smoothing, local contrast, inexact exposure steps), so its colour
  results will flatter the method. The chart is the remedy for most; glare below white and haze without traps
  need their own answers when the chart goes into the colour code.
Not acted on yet: the reviewers' smaller points (edge choice among strong lines, the dark-side shift of edges on
the square-root scale, ruler thickness, rulers assumed square).

## Commands during free-hand intake (owner's choices, 11 Dec 2026)

- Owner: "Also need do over, retake, previous entry, done, pause. Etc". The set so far: next book, do over (this
  book from the start), retake (the last side or page), previous entry (go back to the book before), done (end
  the session), pause and go on. The full list and the words in English and Bangla: to be proposed.
- **How they are given: by voice and by hand signs shown to the camera** (owner's choice, 11 Dec 2026: "C and
  d"), not by buttons. Each command is answered by its own tone. Hand signs need a hand to be recognised on the
  board: not built, to be tried (the book finder already tells "a hand" from a book only by its touching the
  picture's edge).
- **How one book ends: empty board, then confirm** (owner's choice, 11 Dec 2026). An empty board proposes the
  end with a tone; the book closes only when the next book is put down or "next" is given; the same book put
  back continues it. (Telling "the same book" from "the next" needs the covers compared: to be built.)- **When a card is checked: only the unsure ones at once** (owner's choice, 11 Dec 2026). A tone says sure or
  unsure. A sure book's card goes to a list for checking later; for an unsure one the app says what is wrong
  while the book is still in the hand. This needs the reading to come back within a few seconds, so it depends
  on the internet: what happens when it is slow or absent is open.- **Slow or no internet: keep going, mark it** (owner's choice, 11 Dec 2026). What the phone checks itself
  (sizes, sharpness, glare, barcode) is still said at once; a book whose text was not read in time gets its own
  tone and waits marked "not yet read"; it is read when the internet returns and the unsure ones are then shown.
- **Page count: read it, else speak it** (owner's choice, 11 Dec 2026). From the count printed on the details
  page, or the last numbered page when shown (then unsure); only when neither is found does a tone ask for the
  number to be said. Replaces "page count spoken".
- **Thin books that cannot stand: thickness from the lying photos** (owner's choice, 11 Dec 2026), from how the
  top's edge sits against the foot over several placings, checked against the page count. The book never needs
  to stand and nothing is said. Replaces "no spine" being spoken. Not built: it is part of "one box from all
  placings".

**Thin standing books, cause found and put right (11 Dec 2026).** `node dbg/P8.mjs` showed the first guess of a
standing book's top 4 to 13 mm too wide (a lean of 1° alone moves the top 3 mm), so on a thin book half of the
head-and-tail search ran beside the book. The head and tail are now looked for only between the long sides
already found. `node dbg/P1.mjs`, standing height error on the eight books: −0.2, −0.5, −2.4, −0.2, −0.5, −0.4,
+0.7, −0.3 (at the start of the day: up to 10.7; after the first change: up to 6.0). The 5 mm book (−2.4) is
the one left. Lying sizes unchanged (W up to +3.9, H up to +2.3, D up to +3.0). A full run with this is under way.

## Free-hand sequencing built as a prototype (11 Dec 2026; hand-written observations only)

`prototypes/intake/capture.js`, `node --test capture.test.mjs`: 34 pass. It takes what other parts will report
about each frame (board empty, book, hand; still; sharp; which view; where; likeness to the present book) and
the commands, and decides what to keep and what to sound. No camera, hand finder or likeness measure exists yet.
- A frame is kept only of a book alone, still for 0.3 s; never with a hand in view. Per placing the best frame is
  kept (no glare first, then sharper). A placing is new when the book lies 40 mm or 20° from every kept one.
- Each book needs 3 lying placings per cover, 3 standing, 1 open (proposed; all numbers in one place).
- A book ends as the owner chose: empty board 1 s proposes it; a different book or "next" closes it; the same
  book back continues; when it cannot tell, it asks once.
- Retake, do over, previous entry, pause, go on, done; a reading that comes back unsure is said field by field;
  none within 8 s marks the book "not yet read"; a late reading is recorded.
- 17 tones and the list of things said (to be worded in English and Bangla) are in the file.
Open questions it raised, to be put to the owner one at a time: whether retake drops one placing or the whole
side; whether an unsure book reopens by itself; a book closed with something missing (own tone, or refused);
whether a placing kept only with glare counts; how front is told from back; a limit on frames kept.

- **Retake drops the last placing only** (owner's choice, 11 Dec 2026); given again, the one before. "Do over"
  starts the book again. This is what the sequencing prototype does.
- **An unsure book is told right away, the book still in hand** (owner's choice, 11 Dec 2026): a tone and a
  short spoken line ("lay it again", "title not read") before the next book is taken; it does not wait for the
  end of the session.

## Barcode reading built as a prototype (11 Dec 2026; drawn barcodes only)

`prototypes/intake/barcode.js`, `node --test barcode.test.mjs`: 20 pass. It finds a book's barcode anywhere in a
picture at any turn and reads its 13 digits; several lines across the bars must agree and the check digit must
be right, else it says unsure or nothing. The helper's own measures (not re-run by me): bars down to 1.3 pixels
wide read; blur up to about two thirds of a bar's width; 400 mixed pictures all read right; 400 pictures of
random bars gave no false reading; about 50 ms a 600 × 800 picture. A price add-on beside the code is not taken
for it. Limits: dark bars on light only; needs some white each side; bars wider than 12 pixels are refused (large
photos to be made smaller first); no real photo, glare, curved cover or slanted view has been tried.
The ISBN from the barcode is what the details reader's check and the Mx match by ISBN wait for.

## A paid model, only when needed, behind a setting (owner's choice, 11 Dec 2026)

Owner: "Plan it now. But let me ensure in the settings whether to use it or not. The Claude subscription might
not be renewed once in a while or discontinued. Nothing should wait for it to work. The trial will run later.
First use free. Then use paid. Do not compromise on quality."
- **Order for anything a model is asked:** the rules and the Mx record first; then the free service (Gemini);
  the paid model only for what is still unsure, and only when the setting is on.
- **A setting turns the paid model on or off.** Off, or the credit used up, or the service not answering:
  everything still works; what stays unsure goes to the person as it does today. Nothing waits for it.
- **Uses planned:** unsure details at intake; tags (age range, level, subjects) and short descriptions once per
  book, confirmed by a person; turning an unusual website search into filters (everyday search is plain code over
  the saved tags); in the app, a bill the rules cannot read and a question in plain words.
- **Quality is not traded for cost:** the model best at the task is used, not the cheapest; which that is comes
  from the trial on about 50 real books, to be run later.
- Also to be built with it: a monthly cap, limits on the public page, the key only in Script Properties, and the
  consent rule for private papers, which holds for any model.
- Estimate given (list prices, assumed volumes, nothing measured): about 8 dollars a month at 300 new books, about
  25 at 1,000; existing stock once, about 35 to 70 for 5,000 books.
This changes "free services only" to: free first; a paid model as an option the owner can switch off. Not built.

## Run 8: the standing height holds in a full run (11 Dec 2026; simulated photos only)

`out/run-v8-quick.txt`, ten books. Standing height error: within 0.7 mm on seven books, 3.2 to 4.9 on three
(run 7: up to 33.4, six books over 3). Still 0 of 10 pass. What fails now is the lying photos: height from the
covers reads +1.5 to +5.8 on seven books (the spine-against-covers check allows 1%), width +5.4 and +8.4 on two,
and back against front differs on eight. Also: "something else on the floor" 3, a bulb's glint 2.
Next: the lying height and width, one cause at a time; the simulator's curl first (it lifts all four edges).

**Lying height, two guesses tried and set aside (11 Dec 2026).** (1) The simulator's curl: corrected so a curled
cover lifts only its fore-edge (`sim.mjs`); `node dbg/P5.mjs` on new photos: height still +1.2 (back) and +1.8
(front) at the median, so it was not the main cause. (2) The book's foot taken for the top's edge on sides
facing the lens: narrowing that search from 6 to 2 pixels changed nothing, so not that either. Next: each found
side set against where the top truly is in the picture (`dbg/P9.mjs`; the simulator now records it).

## Tags with search by need, and the ladder for asking a model: prototypes (11 Dec 2026; made-up books only)

**`prototypes/intake/tags.js`**, `node --test tags.test.mjs`: 27 pass. A fixed tag scheme per book (age from and
to, level, 1 to 3 of 24 subjects, form, language, length from pages, mood), each value with English and Bangla
names and other words for it; a check that refuses values outside it. A question in English or Bangla is turned
into filters by rules ("for 5 years old", "৫ বছরের বাচ্চার জন্য", "beginner philosophy", "দর্শনের সহজ বই",
"under 300 taka", "novels by <writer>"); the search is plain code and gives the reason for each book. What the
rules cannot place comes back marked unknown with the left-over words (for a model or a person): meanings
outside the lists ("books about loneliness"), "fiction", "cheap", page limits, negation ("no poetry"), school
classes. Put right the same day (31 pass): "ages 4+" means 4 and upward; "light" before a subject of study is the
beginner level and before stories the mood; "bangla medium" is not a length; a negated word ("no poetry",
"কবিতা ছাড়া") is never left in the filters. Where unsure it gives fewer filters and marks the question unknown.

**`prototypes/intake/ask.js`**, `node --test ask.test.mjs`: 26 pass. The order the owner chose: the free service
first; the paid one only if the free answer is missing, late or not good enough, and the setting is on, and the
month's cap is not reached, and the input is not private (or consent was given). Private input without consent
goes to nobody. It never waits past its time limit and never fails outward: what is not settled goes to a
person. Each call is written down (when, what kind, which service, estimated cost, outcome), never the text. The
cap can never be passed. The services here are stand-ins: no network, no key.

Open, to be put to the owner one at a time: the subject list for this shop; a separate length scale for
children's books; whether near misses show when nothing matches; a separate cap for the public search.

## Learning publishers' logos: prototype (11 Dec 2026; drawn marks only)

`prototypes/intake/logo.js`, `node --test logo.test.mjs`: 14 pass. A mark is described by how it fills rings
round its own middle, so turn, size, colour and light-on-dark do not matter; a later mark is named only when it
fits a kept one closely and clearly better than any other name, else "not sure". It also finds marks standing
apart in a picture and passes over lines of print. The helper's own measures on 14 made-up marks (not re-run by
me): 335 of 336 named and none wrongly; unseen marks, a mirror image among them, all refused; fully working from
24 pixels across, mostly at 20, not below. Limits: a mark within about 7 pixels of the spine's edge or with the
publisher's name close under it is missed; marks of many parts, stripes or long shapes are not found by
themselves; a slanted view beyond about 10% fails to "not sure"; foil, embossing, glare, patterned grounds and
two-colour marks untried; the limits were set on drawings and need real photos and a larger kept set.


## Hand signs for commands: prototype (11 Dec 2026; drawn hands only)

`prototypes/intake/hands.js`, `node --test hands.test.mjs`: 13 pass (run by me). An open hand or a fist brought in
over the bare board from any edge and held still for half a second; the number of fingers held out is the sign.
`handIn(picture, empty board)` gives the finger count, the edge and the palm, or nothing; `signOver(readings)`
gives one sign per visit of the hand. Signs (owner's choice, 11 Dec 2026): fist pause / go on, 1 next
book, 2 done, 3 previous entry, 4 retake, 5 do over. Anything else on the board blocks all signs, so a hand
putting a book down is not a sign. The helper's own measures on drawn hands (not re-run by me): 1,440 hands, none
read as a wrong count, about 1% not read; gloves and changed light read; 3 false "pause" in 1,000 hands carrying
a book (a fist on a book of exactly the board's grey). Limits: a thumb laid along the hand makes five read as
four; fingers pressed together are not read; things of the board's grey are invisible. Drawn hands are flat
shapes: real hands, shadows, cuffs and watches are untried, and the ring sizes and colour limits are guesses.

## Fixed things in the scene, and the book's own shadow (owner's point, 11 Dec 2026)

Owner: the empty scene, the rulers and their shadows are fixed, so the calculation should allow for them. It
does: every photo is divided by the empty board's photo, so they cancel. What moves is the shadow each book casts.
Idea, not built: learn where the lamps are from the set-up blocks' shadows and predict each book's shadow (the
safeguard for a black or grey cover, where colour cannot tell cover from shadow).

## Hand signs and "unsure, right away" built into the sequencing prototype (11 Dec 2026)

`capture.js`, `node --test capture.test.mjs`: 46 pass (run by me); `hands.test.mjs` still 13. Each frame may carry
the hand reading; a sign runs through the same command as the spoken word (fist pauses, and during a pause goes
on). A reading for the book still in hand may say it is unsure: a tone and "lay it again" or "title not read" at
once; "next" is then refused with the reason and the book stays open; laying it again replaces the doubted
placing. "Next" said a second time closes the book as it is, marked unsure (owner's choice, 11 Dec 2026). Choices
the helper made, to put to the owner: "done" closes an unsure book without refusing; a fist over a proposed end only pauses. Still open: whether
"next" should wait when no reading has come yet; readings made before a retake; whether "title not read" may be
said before the cover has been shown.

**Quick recheck of the chart during a session: only when the light changes** (owner's choice, 11 Dec 2026): the
app watches the bare board between books and asks for the chart when its brightness or colour drifts beyond a
small limit. Not built.

Which colour chart (bought 24-patch, grey card or printed): the owner will decide later (11 Dec 2026).

**"Done" on an unsure book is refused once, like "next"** (owner's choice, 11 Dec 2026): the app says why; a second
"done" ends the session with the book marked unsure.

**Voice can be turned off, both speaking and listening** (owner's choice, 11 Dec 2026): a setting; with it off the
app neither speaks nor listens, tones and the screen carry everything, and hand signs give the commands.
**Hand signs can be turned off too** (owner's choice, 11 Dec 2026), separately; with both off, commands come from
the screen. Built into the sequencing prototype (`voice: false`, `hands: false`; 50 checks pass, run by me);
every reason the app would speak is also kept for the screen.

## Confirm cards: prototype (11 Dec 2026; made-up books)

`prototypes/intake/confirm/` (open `index.html`; `node --test confirm.test.mjs`: 17 pass, run by me; `node
shots.mjs` remakes the pictures, which are not kept in git). After a session only the unsure books are shown, all
at once: the doubted details stand out with each offered value as a large choice and where it came from ("read
from the book", "the shop's record", "a model's guess"), or the person types; sure details are folded away; a card
with something missing cannot be confirmed and says what; "confirm all complete", undo, and the saved books can be
opened and sent back. English and Bangla, light and dark; I looked at the phone pictures. Nothing is stored or
wired to the app. Not tried on a real phone or with a screen reader; the Bangla wording needs a native reader.
**A model's guess is a tappable choice, clearly labelled** (owner's choice, 11 Dec 2026), as the prototype does.
**Picking the book's value over the shop's record: the card asks** (owner's choice, 11 Dec 2026) with a tick box
"also correct the shop's record", ticked by default except for price. Not built.
To ask the owner, one at a time: "measure again" on a size doubt; who may change a sure detail or send
a saved book back; whether an agreed book not checked online still comes to a person.

**A size doubt on a card offers three ways** (owner's choice, 11 Dec 2026): choose one of the measures, type the
size, or "measure again", which sends the book back to the light box. Built in the prototype, with the shop-record tick box (28 checks pass, run by me).

## Lying sides: the book's own shadow was taken for the book (found and fixed, 11 Dec 2026)

A check of every found side against its true place (`dbg/P9.mjs`) and a look across the true edge
(`dbg/P10.mjs`) gave the cause of the lying height and width error: beside a dark cover the book's own shadow is
as dark as the cover, so brightness does not change at the cover's edge at all; it changes at the shadow's far
rim, 2 to 10 pixels out, and that is where the side was put. Colour does change at the true edge, within one
pixel, on every side, because a shadow darkens the board without changing its colour. Fix in `findCorners`: where
the colour changes clearly further in than the chosen brightness line, and the strip between is darker than the
bare board and of the board's colour (a shadow or the pages' edge, not a margin of the cover), the side is where
the colour changes; the colour edge is judged along half the side, since cover art is patchy. Simulated, eight
books, per side against the truth: before, away sides up to +10.7 px (several at +1.6 to +2.6) and one facing
side +5.5; after, every side within 1.8 px (medians 0.2 and 0.06 px). Limits: a black, white or grey cover has
no colour edge, so its shadow can still be taken for it (the lamp-and-shadow idea above is the safeguard); the
limits (0.04 colour change, 0.92 of the board, 0.05 from the board's colour) were set on simulated photos.

**Anyone doing intake may change a sure detail or send a saved book back; every change is logged** with who and
when (owner's choice, 11 Dec 2026). The logging is part of the Mx app, which waits.

**A book read without internet whose text and shop record agree is saved without a card** (owner's choice, 11 Dec
2026), marked "not checked online" and checked by itself when the internet is back; a card comes only if that
check disagrees. A book with the text as its only source still gets a card.

Suggested, not decided (11 Dec 2026): one small bought 24-patch chart, which the chart reader already expects.

## Run 9, and what still fails (11 Dec 2026; simulated)

`out/run-v9-quick.txt`: 3 of 10 books pass (run 8: none) with the lying-side fix alone. Sizes are within about
2 mm on most books; "letters" is still 5.4 mm wide. Most of the other failures are the two cross-checks (back
against front within 1 mm; spine against covers within 1%), which are tighter than honest measures agree: to be
set from what the measures show.

A limit of the colour rule, found by tracing: a cover with a dark grey or black border round a coloured picture
looks like "colour edge, then a dark strip of the board's colour", the same as a shadow, so the side could be put
at the picture's edge. The same happened on a standing book's cover, which is in its own shade, so the rule is
not used there. The safeguard is the owner's idea above: learn the lamps from the set-up blocks' shadows and know
where each book's shadow rim must lie (`shadow.js`, being built as a separate module).

## Thin standing books: the fold cannot be seen, so it is not looked for (11 Dec 2026; being checked)

Every found side of the standing book against the truth (`dbg/P9.mjs` with a cache from the current `dbg/B.mjs`)
put the thickness error on one side only: the long edge facing the lens, which is the fold between spine and
cover. Where both are one colour there is no edge there (brightness 24 against 15 on one book), and the finder
took the cover's artwork 5 to 7 pixels away. Now the fold's ends are taken where the top's head and tail edges
meet the cover's upright edges (guessed from the foot as if the book stood straight, then found, so a lean is
followed). First check, eight books: thickness within 0.3 mm on seven (was up to 3.4); one book worse (+3.4),
traced to the colour rule misreading the shaded cover; rule switched off for that fit, check running.

## Lamps from the set-up blocks, and each book's shadow foretold: module built (11 Dec 2026; geometry only)

`prototypes/intake/shadow.js`, `node --test shadow.test.mjs`: 15 pass (run by me). The owner's idea as a separate
module in board millimetres: `lampFrom` and `twoLampsFrom` find each lamp from the blocks' top corners and where
their shadows fall (refusing too few points, near-parallel rays or a poor fit); `shadowOf` gives a book's shadow
outline; `rimBeside` gives, for one side, how far out each lamp's shadow rim lies and where its soft part begins
and ends for a bulb of a given size; `thicknessFromShadow` reads a thin book's thickness back from its shadow, a
second measure independent of the photos' edges. The helper's own trials (not re-run by me): with 3 or 4 blocks
and half a millimetre of noise the lamp is placed to a few millimetres and the rim to under 1 mm; each half
millimetre of error in the measured rim adds about 0.45 mm to the thickness. Assumes a flat board, upright sides
and a level top. Not yet used by the edge finder: the set-up does not yet find the blocks' shadow tips.

## Hand-bound books differ from side to side; every book is weighed (owner, 11 Dec 2026)

The owner: "As books are hand bound, even 5-8 mm can change. Take that into consideration. But always strive for the
best measurements. Also, each book's weight should be measured. Because of the courier service requirements."

- **The two cross-checks no longer throw a right book out.** Back against front, and spine against covers: up to
  2.5 mm apart they agree (that is what the measuring itself can meet); from there to 8 mm the book is kept and the
  confirm card asks the person to confirm the size (choose, type, or measure again, as already decided); beyond 8 mm
  something was measured wrong and the book is taken again. Before, 1 mm and 1% rejected books whose sizes were
  right. Built in `colour.js` (`recoverBook` gives `ask`); to be shown by run 10.
- **Not yet told apart:** a real difference of the book and an error of the measuring look the same from one lying
  photo of each cover. With several placings a real difference repeats and an error does not: that belongs to "one
  box from all placings", still to build. For a parcel the larger of the two measures is the one to use.
- **Weight:** needed for every book, for the courier. A phone cannot weigh. How it is taken is not decided; the ways
  are in `docs/ORDERS_STOCK_DECISIONS.md` with a recommendation.

## Thin standing books: what was tried on the fold, and where it stays (11 Dec 2026; simulated, true lens distance)

The fold between spine and cover is not looked for directly; its ends are placed from the cover's upright edges.
Thickness error in mm on the eight books, by version:

| Version | Worst | Notes |
| --- | --- | --- |
| Fold looked for directly (before) | +3.4 | two one-colour books wrong (+2.1, +3.4) |
| Upright edges, search 5 px, outermost line (kept) | +3.4 | seven books within 0.5; one ("monsoon-ledger") +3.4 |
| The same, kept as looked for where the upright runs along the fold | +2.1 | mended that book, undid another |
| Search widened to 9 px | +5.3 | that book worse |
| Search 9 px, sharpest line | -2.1 | that book -1.1, another -2.1 |

**Cause on the one bad book, seen in its picture:** beside the cover's upright edge runs the rim of the book's own
soft shadow, starting from the same foot; of the two lines the finder takes the outer, which is the shadow. A pale
cover has no colour to tell them apart by, and "sharpest" fails on other books. Each rule that mends this book
harms another, so no further rule is tried: the cure is to know where the shadow falls (the lamp and shadow module,
`shadow.js`), which is the next piece of measuring work. Until then the second version is kept. Thin books'
thickness comes from the lying photos in any case (owner's choice, 10 Dec 2026).

## Weight said or typed: prototype (11 Dec 2026; made-up books, no real speech yet)

`prototypes/intake/weight.js` (36 checks pass, run 11 Dec 2026): the weight foretold from size, pages and paper with
honest bounds (the paper figures are assumed, to be tuned from the first weighed books); a weight understood from
typed or spoken English and Bangla (digits, words, kilos and grams, দেড়, আড়াই, সোয়া, পৌনে, সাড়ে); the check against
the foretold weight (a lost or added digit is caught; a wrong digit that stays within the bounds is not, so the
card always shows the weight as understood); a parcel's weight with packing, naming the books that were not weighed.
Not tried with a real speech recogniser. The Bangla number words need a native speaker's check.
Refused on purpose: "one kilo two", which could be 1002 g or 1.2 kg.

## Run 10 (11 Dec 2026; simulated, `out/run-v10-quick.txt`)

With the lying-side fix, the standing fold placed from the upright edges, and the cross-checks loosened for
hand-bound books: **7 of 10 books pass** (run 9: 3; run 8: 0). Four of the seven pass with a size to confirm.

| Book | Result | Size error, mm (W / H / D / height standing) |
| --- | --- | --- |
| cat-stars | pass, confirm size | 1.2 / 2.4 / -0.2 / -1.5 |
| lighthouse | pass, confirm size | 0.8 / 0.4 / -0.8 / 4.3 |
| monsoon-ledger | pass | 0.8 / 0.9 / -0.7 / -0.7 |
| night-train | pass | 0.4 / -0.3 / -0.1 / -1.0 |
| paper-boat | pass | 0.6 / 1.7 / 0.0 / -1.0 |
| rooftop | pass, confirm size | **4.8** / 0.5 / 0.2 / -2.6 |
| tea-stall | pass | 0.5 / 0.7 / 0.1 / -0.4 |
| collected | fail: glare; not all in view | 1.8 / 1.7 / -1.5 / 4.7 |
| delta | fail: glare; not all in view; back and front differ | 0.2 / **11.9** / -0.1 / 0.0 |
| letters | fail: "something else is on the floor" (standing) | 0.8 / 1.4 / -0.3 / -0.6 |

Still wrong, in order of weight: the glare-and-slide path (two books fail in it, and one reads 11.9 mm tall there);
"letters" seen as two things when standing; rooftop 4.8 mm wide and the standing height 4 mm out on two books
(these pass only because the person is asked to confirm). Next: trace the glare path on "delta".

## Is the camera measuring reliable enough? (owner's question, 11 Dec 2026)

The owner asked whether the measuring is that unreliable and whether it should be done by hand. Answered plainly:
it is unproven, since nothing has been tried on a real phone. In simulated run 10 no badly wrong size was accepted
silently (four books accepted within 1.7 mm; three accepted with a size to confirm, up to 4.8 mm out; three
refused), but three retakes and three confirmations in ten is too many for daily use.

Held to from now: **the camera proposes a size and the person can always type it instead** (already on the confirm
card); nothing waits for the camera measuring to be perfect; a ruler (about 1 mm, 20 to 30 seconds) is the
fall-back that never fails. Sizes serve the parcel, the website and recognising spines; 2 to 3 mm is enough.

Suggested, not decided: a fixed corner on the board that the book is pushed into, so that two sides are known
exactly and only two are found. It would make the measuring much surer but goes against free-hand placing (owner's
direction, 11 Dec 2026), so it is the owner's to choose.

## Three ways to get a book's size, all kept (owner's choice, 11 Dec 2026)

Asked to choose between free-hand placing, a corner stop and measuring by hand, the owner chose all three
together: "A and B and hand type also".

1. **Free-hand** stays the ordinary way: the camera proposes the size and asks for it to be confirmed when unsure.
2. **A corner stop** is also provided: a low L-shaped stop on the board that a book can be pushed into for the
   lying photos, so that two sides are known exactly. The app must work with a book placed either way and know
   which was done (a book touching the stop on two sides is measured from it).
3. **Typing the size by hand** is always open, on the confirm card and without a photo.

Not built: the corner stop (in the simulated photos, the set-up, and the measuring); it also casts a small shadow of
its own, which is fixed and so belongs to the empty-board picture.

## Corner stop: the geometry built (11 Dec 2026; made-up numbers only, no picture yet)

`prototypes/intake/corner.js` (16 checks pass, run 11 Dec 2026): the stop's two faces and corner from points
measured at set-up; whether a book lies against both faces, one, or neither; the size measured from the stop, each
far side given at both its ends (a hand-bound book is not a true rectangle) with the larger for the parcel; and a
free check of the camera itself: how far the near sides as found stand from the stop's known faces.

Limits found in building it, to allow for in making the stop: it must be square to within about 1 degree (one
degree opens 3.5 mm over 200 mm, so a book would touch one face only); its faces must be measured along their whole
length; a book whose own pushed-in corner is not square lies against one face only and is then measured free-hand.
What it measures is the cover's size (the cover touches the stop), which is what a parcel needs.

Not done: the stop in the simulated photos and in the set-up; its use in the measuring; the finder being told that
a side against the stop borders the stop, not the bare board.

## The intake workflow: recognise first, record only what is new (owner's question, 11 Dec 2026; proposed, not built)

The owner: "Same book that was delivered by publisher don't need all the metadata re-entry. In that case, you
should be able to recognize instantly and only necessary changes be recorded if required. What's the plan for it?"

**Principle: intake begins by recognising the book, not by measuring it.** Full photographing, measuring and
reading of details is done once per edition, ever. Everything after that is counting and placing.

### Step 0: the delivery, before any book

The publisher's delivery note (challan or invoice) is photographed and read into a list: titles, numbers, prices,
bought or on consignment. Books are then ticked off against it as they pass, so short, extra, wrong and damaged
copies show at once, and the figures go to the publisher's statement and payables the app already keeps. A
delivery with no note works too: the list is simply built as the books pass.

### Step 1: each title is shown once, and falls into one of three paths

It is recognised by its barcode where it has one, else by its cover against the pictures taken at first intake,
else by its spine; within a second or two, on the phone, without waiting for the internet.

| Path | When | What the person does | What is recorded |
| --- | --- | --- | --- |
| **A. Known edition** | Same book as one in the catalogue | Shows one copy, gives the number of copies, shelves them | Copies, delivery, cost, place. Nothing re-entered, no measuring, no cover photos |
| **B. Known book, something changed** | Recognised, but the price, printing, cover, binding, thickness or weight is not as recorded | Confirms what changed on one card | A new edition record copied from the old, with only the changed things; new photos only if the look changed |
| **C. New book** | Not recognised | Full intake as designed (photos, size, weight, details) | Everything, once |

A new edition of a known title (another publisher, another translation) is path C for its body (photos, size,
weight) but starts with what is shared already filled in (writer, subject, tags, description), to be confirmed.

### How a change is noticed on a known book (path A turning into B)

- **Price and printing:** one photo of the page or cover corner where the price and printing are, once per title
  per delivery, compared with the record. Prices change most often; this takes a few seconds.
- **Weight:** one copy on the scale; a weight clearly off the recorded one means other paper or more pages.
- **Look:** the cover shown is compared with the recorded cover; a new design is seen at once.
- **The delivery note:** a price on the note that differs from the record raises the same question.
- Look-alikes (marked at first intake) are never accepted from the cover or spine alone: barcode or title page.

### Step 2: the number of copies

Said, typed, or each copy's barcode scanned. Suggested check: the pile on the scale, its weight divided by one
copy's weight, catches a miscount without counting twice.

### Step 3: where they go

Copies wanted by customers (pre-orders, "on order") are named at once and set aside as held. Damaged copies go to
the damaged place with a photo, for return to the publisher. The rest are shelved: the app proposes the shelf
where the other copies already are; the person scans the shelf label; the place is recorded.

### What can go wrong, and the answer

| Risk | Answer |
| --- | --- |
| Wrong book recognised (look-alike editions, volumes) | Look-alikes always need barcode or title page; a weak match is asked, never assumed |
| No barcode (many books here have none) | Cover and spine pictures from first intake; that is why first intake is done carefully |
| A silent reprint: same cover, new price or paper | The price-and-printing photo and the weight check, once per title per delivery |
| The same book entered twice in the catalogue | A new book is compared with all records before it is saved; near matches are shown: "is this the same as ...?" |
| Copies miscounted | Checked against the delivery note and by the pile's weight |
| No internet | Recognition and counting work on the phone; the delivery is sent when the connection returns |
| The delivery note and the books disagree | Listed per title (short, extra, wrong, damaged, price differs) for the publisher, nothing settled silently |

### Open, to ask the owner

What is checked on a known book at each delivery (recognition only; plus the price-and-printing photo; plus the
weight); how copies are counted; whether a delivery note is always there.

## A known book arriving again: recognise, the price photo, and the edition number (owner's choice, 11 Dec 2026)

Asked how much is checked before the copies of a known book are added to stock, the owner chose: **recognise it,
plus one photo of the price and printing, plus the edition number where the book has one.** So once per title per
delivery the person shows one copy and photographs where the price and the printing or edition are; the price, the
printing and the edition number read from it are compared with the record; any difference opens the "something
changed" card (path B). Where no edition number is printed, none is asked for. Weighing a copy at each delivery
was not chosen: weight is taken at first intake, and again only when something changed.

## Weight, a typed size and "how the size was got" in the capture and confirm prototypes (11 Dec 2026)

Built and checked (run 11 Dec 2026: capture 65, confirm 40, weight 36 checks pass). A weight may be said or typed at
any moment while a book is open; it is told back at once; a number somewhat off is kept only when repeated, one far
off is not kept; a missing or doubted weight never holds a book up. The card shows the weight with where it came
from, the usual range when it does not fit, a box to type or correct it, and a quiet "weight missing"; the size can
be typed in three boxes with no photo; every size says "measured free-hand", "measured from the corner stop" or
"typed". `weight.js` is now a thin wrapper over `weight.plain.js` so the card opens straight from a folder.
The Bangla wording needs a native reader.

To ask the owner: the weight said on the way in to the box (suggested, so a number always belongs to the open
book); a bare number after the app asks for the pages is the page count, otherwise a weight (suggested); a doubted
weight kept and marked instead of dropped (suggested); a small "no weight" button on the card (suggested).

## The glare-and-slide failures: three separate causes found (11 Dec 2026; simulated; found by a helper, not yet re-checked by me, nothing fixed)

Run 10's two failing thick books ("delta" 58 mm, "collected" 30 mm) were replayed exactly. The slide itself is
done rightly (right way, right amount, book in view). The causes:

1. **It is not glare at all (product).** What is flagged is the white box round the barcode on the back cover: it
   sits at the same place on the cover in two photos 51 mm apart, where a bulb's reflection would have moved about
   74 px. It reads brighter than white paper (1.08 to 1.17, limit 1.06) because the set-up's raised-board photos
   are taken at different bulb levels (the mains wavers between photos) and the app reads that as "less light
   higher up", so everything on a thick book reads too bright: ×1.03 at 5 mm, ×1.11 at 18 mm, ×1.18 at 30 mm,
   ×1.28 at 58 mm. With the set-up photos brought to one bulb level every false glint goes and the cover reads
   1.00 to 1.01 of the truth. This is probably also the general over-brightness of run 10's colours.
2. **The 11.9 mm in height (product).** A thick book lying low in the view hides both bulbs behind its tail; the
   band of deep shadow beyond the tail is kept as book, the outline sits 10 to 22 px beyond the tail, and the
   finder looks only 10 px from it and takes the outermost line. Without the cast shadow the height is +0.2 mm.
   The colour rule missed it by a hair (0.037 against 0.04).
3. **"Not all in view" is false both times.** Once from the simulator drawing a soft shadow as five knife-sharp
   steps (test fault) while the app reads the "touches the frame" flag before thin bits are removed (product);
   once from the tail's shadow, taken as book, reaching the frame (product, same as cause 2).

Fixes proposed, none applied: (A) bring each set-up photo to one bulb level before the light at height is stored
(the app has no measure of the bulb level today; the white patch's colour is a candidate), and meanwhile treat a
"glint" that stays at the same place on the cover in both slid photos as print; (B) keep the tail's shadow out of
the outline (this is again the lamp-and-shadow prediction); (C) read the frame flag from the kept outline, and
sample the simulator's diffuser at more points. Not known: whether real photos behave the same.

## Two small mends from the glare findings (12 Dec 2026; being checked by run 11)

In `colour.js`: (1) with two photos of a side, what is brighter than white paper at the same place on the cover in
both is taken as the cover's own print, not a bulb, so the book is not asked to be slid again; (2) "not all in
view" is read from the outline that is kept, not from the first piece before its thin bits are taken off.

Not mended, because the app has nothing to measure it by: the set-up photos being taken at different bulb levels,
which makes thick books read too bright. Ways open (to put to the owner): a small white reference fixed to the box
itself (not on the board) and seen in every photo, so every photo, set-up and book alike, is brought to one bulb
level; or raising only a card on the blocks so that bare board at floor level stays in view; or several photos at
each height. The first is the surest and also guards every book photo against a wavering mains.

## "Something else is on the floor", and a 5 mm width error: causes found (12 Dec 2026; simulated; found by a helper by exact replay, not re-checked by me)

- **The message is the simulator's fault.** It draws a bulb's soft shadow from five points of the diffuser, so the
  shadow of a standing book is a staircase of knife-sharp steps where a real one is a smooth ramp. A stretch of
  such a step, cut off from the book (for instance where it crosses a ruler), of 300 px or more, is counted as a
  second thing. With the diffuser drawn as a whole disc the stray bits are 20 to 60 px and every pose passes. It is
  not the book's colours: another book put at the same three places fails the same way; "letters" drew three
  unlucky places in a row. The app's own weakness beside it: other things are counted before the shadow is cleaned
  away, from the sharp-edge test alone.
- **The width error is the app's fault, and real.** A thin lying book's shadow is a hard band 5 to 8 px wide (hard
  in reality too); its rim passes the sharp-edge test, the band is joined to the book, and the outline is 8 to
  10 px too wide on that side. On the side facing the lens the search reaches only 6 px back, short of the true
  edge at about 9; on the side facing away the outermost line is taken, which is the shadow's rim where a white
  cover lies over a white ruler. This is "letters" +5.4 mm in run 9 and very probably "rooftop" +4.8 mm in run 10.

With the tail-shadow height error and the pale cover beside its own shadow, this is the fourth fault with one
root: **the book's own shadow is taken into the outline.** The cure is one piece of work, not four rules: know
from the lamps where each book's shadow falls (`shadow.js`) and keep it out of the outline and out of the search.

To do: draw the simulator's diffuser as a disc (each photo then takes about four times as long to draw); count
"other things" after the shadow is cleaned away; then the shadow prediction.

## Run 11 was cut short (12 Dec 2026)

The run with the two small mends stopped after three books when the session's usage ran out (`out/run-v11-quick.txt`
holds only those). In them: "delta" now passes, on its second try, with sizes within 0.4 mm (it was 11.9 mm tall and
failing), though its colours are 7.6 off, the over-brightness of thick books; "collected" still fails as before.
A full run waits for the shadow work now under way, so that one run checks both.

## Receiving a delivery: prototype (12 Dec 2026; hand-written observations, no pictures or speech)

`prototypes/receive/` (64 checks pass, run 12 Dec 2026): the delivery note set against the catalogue; a shown copy
recognised (barcode, then cover, then spine; weak matches and look-alikes asked); the price photo compared with
the record (price, printing, edition number where printed) and a changed record proposed with only what changed;
copies said, typed or scanned, checked against the note and by the pile's weight; held copies for waiting
customers, damaged ones, the shelf proposed and confirmed; the closing summary and the publisher's totals. A known
book is four actions (show, price photo, count, shelf label); the person is never blocked.

Settled in building, to confirm with the owner: a change of price alone makes a new edition record (so old copies
at the old price stay distinguishable); a detail the record lacked (edition number, year, barcode) is filled in,
not treated as a change; giving the count accepts the card, with one step to undo.

## A fixed white reference on the box (owner's choice, 12 Dec 2026)

The bulbs' level may waver between photos (in the simulated photos it does; whether the real bulbs do is not
known). Asked what to do, the owner first chose to test on the real box, then, asked again, chose: **a small white
patch fixed to the box itself, not on the board, always in the camera's view.** Every photo, set-up and book
alike, is brought to one bulb level from it. This holds whether or not the real bulbs waver.

To settle in building it: where it sits (in view at every board height, never under a book or a hand, not in a
shadow that changes: so on the box's wall or rim at the picture's edge); that it is matt and kept clean (the app
already refuses white patches that differ); what the app says when it is covered or missing.

Not built: the patch in the simulated photos, finding it at set-up, and bringing each photo to its level.

Also noted: the helper working on keeping a book's shadow out of its outline was stopped from the owner's side
before it changed anything; that work is still to do.

## When the camera or the scanning fails: the shop moves on (owner's question, 12 Dec 2026; proposed, partly built)

The owner: "What if the camera or the scanning system fails? What will be plan then? As a shop, everything must
move on!"

**Rule proposed: every step has a by-hand way; a sale or a delivery never waits for the camera.**

| What fails | By hand instead | State |
| --- | --- | --- |
| Barcode will not scan | Type the number, or search by title or writer | Typing built; search waits for the Mx app |
| Cover or spine not recognised | Pick the book from a search list | Receiving prototype: weak matches asked, never blocked |
| Camera cannot measure | Type the size from a ruler | Built (typed size, one of the three ways) |
| Scale or voice fails | Type the weight, or "weigh later" (weighed before a courier is booked) | Built |
| Price photo unreadable | Type the price and edition | Built (any detail on the card can be changed) |
| Whole camera or light box down | "By hand" intake: title, count, price, shelf; photos and size marked "to do later"; the book can be sold meanwhile | Not built as one mode |
| Phone or app down | A printed paper sheet (title, count, price, shelf), entered when the app is back | Not built |
| No internet | Recognising and counting work on the phone; sent when the connection returns | Designed; prototype for known books |
| Shelf label will not scan | Type the shelf code | Built |

To add: a **"do later" list** of everything skipped by hand (photos, size, weight), so the catalogue catches up
and nothing is forgotten; and on each record **how each detail was got** (camera, typed, missing), as the size
already has, so by-hand entries can be re-checked.

## The fixed white: built in the simulated photos and in the set-up (12 Dec 2026; simulated)

- **Simulated box:** a white tab about 13 mm square fastened to the box 235 mm up (above the highest the board is
  raised), at the top left corner of the view. It hides that corner of the board.
- **Set-up (`setUp` in `colour.js`):** the tab is the white whose place in the picture keeps its brightness in every
  set-up picture (a white on the board moves on when the board is raised). Each set-up picture is brought by it to
  the bulbs' level of the first, in each colour, before the light at each height is stored. The set-up screen
  refuses a box where it is not found ("the white reference on the box is not in view").
- **Checked (one simulated box, true voltages printed):** the bulbs swung by up to 24% between the five set-up
  pictures; the tab's light followed the true level within 0.4% in each.
- **Found on the way:** at one board height a white patch on the board passes behind the tab; the tab is in front,
  so it is recognised by its place, not by its outline. On the real box the tab must sit where it is lit by the
  bulbs from above and where no hand or book covers it.
- **Not yet done:** the book photos still take the bulbs' level from bare board around the book, not from the tab;
  what the app says when the tab is covered during a book photo. Run 12 (all ten books) is being drawn.

Also mended (12 Dec 2026): "something else is on the floor" is now counted after thin shadow edges are removed.
On the saved failing photos the false message is gone (three of three); a real second thing copied onto bare floor
is still counted (three of three); all 348 intake checks pass.

## Run 12 (12 Dec 2026; simulated, `out/run-v12-quick.txt`)

With the fixed white tab and the later count of other things: **9 of 10 books pass** (run 10: 7). "delta" and
"letters" now pass; "collected" still fails. Simulated photos only.

## A scanner instead of the light box: considered and dropped (owner's choice, 12 Dec 2026)

The owner's concern: "Real world is full of variables that none of your simulation can predict. I need a reliable
machine that my whole system is depending on." A flatbed scanner was weighed (exact size, fixed light; but glass
size, spine and foil limits, slower, files not straight into the phone app). The owner: **"Drop scanner."** The
owner's next idea, being discussed: the person who weighs the book also measures it by hand.

## Measuring without an extra step: ideas under discussion (owner, 12 Dec 2026; nothing built, nothing tested)

The owner does not want measuring to be one more job ("Taking measurements is one more work. Don't want it") and
wants a machine the shop can depend on. Hand measuring at the scale was weighed and not wanted as a step.

Idea put forward: **the photos already taken do the measuring.** A mat printed with a coded pattern (every square
different) lies on the scale, with a corner stop; a book's edge is where the pattern stops being visible, which a
shadow, glare or the bulbs' level cannot change; each photo gives its own scale and lens from the pattern (no
set-up); the scale's display, in the same photo, is read for the weight. Wear: the app keeps learning the mat from
the bare parts of each photo, ignores dead spots, and says when to print a new sheet. Shiny books: a mirrored
pattern is flipped and misplaced, so it does not match; a doubtful edge is asked, not guessed.

**The spine's true curve is wanted for the 3D book (owner's choice, 12 Dec 2026).** Today the 3D view guesses it:
an even arc 12% of the thickness deep for a hardback, 3% for a paperback (`prototypes/book3d/_c.js`), from no
measurement. Proposed way to get the true curve with no extra step: a small mirror as the stop's end wall, leaning
at 45 degrees, shows the book end-on in the cover photo: thickness, the spine's rounding and the covers' overhang.

All of this is reasoning only. First real test proposed: a printed sheet and five real books (one glossy, one
foil, one thick rounded hardback) with ruler sizes.

## Printed mat with the sweep chosen for a first real trial (owner's choice, 12 Dec 2026)

Asked between the mat with a mirror and the mat with several angles, the owner chose: **"printed mat with the
sweep"**. The design of the trial is in `docs/INTAKE_SWEEP_TRIAL.md` (waiting for the owner's approval). The light
box work is set aside until the trial is judged; nothing is deleted.

## Still pictures only, and the phone does not move (owner's choices, 12 Dec 2026)

The owner, on the sweep: **"It has to be still pictures. Not a video"** (the cover's sharpness) and **"Moving phone
is another complexity"**. The sweep and the turning plate are out. The trial design (`docs/INTAKE_SWEEP_TRIAL.md`)
is rewritten: phone fixed above the printed mat, full-size stills taken by the app itself, the book lying to one
side of the lens so that the same stills give the thickness and the head end's curve; inner pages held open with
the thumbs and flattened by the app. Still waiting for the owner's approval; nothing built.

## The owner's flow for the stills (owner's choice, 12 Dec 2026)

The owner: the book directly under the lens, hands may be there; front, then back; then the hand or hands show the
spine to the camera, then the top view, both holding the book by hand; only a booklet has no spine and top view;
hands are composited out from several shots of one view; subtle bumps or a slight curve of the cover are nothing
to worry about; the curve profile from the top view is for every book (corrected by the owner: "Actually, it is
for every book"), a booklet apart. The website's own
pictures set which views are needed. `docs/INTAKE_SWEEP_TRIAL.md` is rewritten to this flow (the off-centre lying
and standing poses are out). Waiting for approval; nothing built.
