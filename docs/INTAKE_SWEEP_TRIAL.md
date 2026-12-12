# Printed mat, fixed phone, still pictures: design of the first real trial

Owner's choices, 12 Dec 2026: the printed mat; then **"It has to be still pictures. Not a video"** and **"Moving phone is another complexity"**. So the sweep and the turning plate are out: the phone is fixed above the mat and takes stills. Waiting for the owner's approval of this page.

## Why

The owner: "Real world is full of variables that none of your simulation can predict. I need a reliable machine
that my whole system is depending on." And: "Taking measurements is one more work. Don't want it." Everything
measured so far was on simulated photos. This trial is on real books, real light and a real phone from the start.

## What the owner wants

- A book's width, height, thickness and its spine's true curve, with no separate measuring job.
- A machine that can be depended on: a wrong number is never accepted silently.
- Not wanted: a scanner (dropped); a ruler step; a contraption that needs careful setting up.

## The approach chosen, and the others

| Way | What it is | Why chosen or not |
| --- | --- | --- |
| **Printed mat, fixed phone, stills (chosen)** | A mat printed with a coded pattern; the phone, fixed above, takes full-size still pictures; the book lies off to one side of the lens, so each still also shows its thickness and its head end | Sharpest cover pictures; nothing moves; shadows, glare and bulb level do not change where the pattern is hidden |
| Mat with a sweep or a turning plate | Film or many frames from a moving phone or a turned book | Out (owner): video is not sharp enough for covers, and moving the phone is one more complexity |
| Mat with a mirror end wall | One still photo; a 45 degree mirror shows the book end-on | One more fragile part; one cross-section only. Kept as the fallback |
| Light box with rulers | The work so far | Many real-world unknowns; set aside until this trial is judged, nothing deleted |
| Scanner; measuring by hand | | Dropped by the owner |

## How it works

- **The station.** The phone lies fixed above the mat, looking straight down. The mat lies on the scale, taped to a
  stiff board, with a corner stop set to one side of the lens (about 10 cm from the point under the lens to the
  book's head end).
- **Each still is taken by the app itself** when the book is still and the hands are gone. No button, no sweep.
- **Width and height:** where the mat's pattern stops being visible. Read in the front still and again in the back
  still; the two must agree.
- **Thickness:** because the book lies to one side, the lens sees its top a little further out than its foot. That
  shift, with the lens height the pattern gives, is the thickness. At a still's full size this is about 3 pixels
  per millimetre of thickness. Read in both lying stills.
- **The spine's true curve:** from the same side view the lens sees the book's head end, slanted. Across the book
  it is at full size, so a 5 mm rounding is about 45 pixels wide. Fallback if this is not clear enough on real
  books: a small mirror at the stop.
- **Spine picture:** the book stood spine up, where it is thick enough to stand and to have a readable spine. Its
  width there checks the thickness a third time.
- **Weight:** the scale's display, if it is in view, is read from the still; else said or typed, as built.
- **Every still calibrates itself** from the pattern: scale, slant, lens bend. A bumped stand changes nothing.

## Inner pages

Wanted for: the title and imprint pages (price, edition, publisher, year, ISBN, page count), a few sample spreads
for the website and the 3D book. Not the whole book.

- The book is held open on the mat with the thumbs on the outer margins. The pages curve towards the middle.
- The app works out each page's curve from its top and bottom edges (pages bend only one way, like a rolled
  sheet), and flattens the page so lines of text come out straight and the picture is the page's true size.
- Thumbs and fingers are found and cut out of the picture; the app asks again if they cover text.
- The fold between the pages is found as the darkest straight line between them; each page is saved by itself.
- A page number read from the last numbered page gives the page count; else it is typed.
- Not known: how well flattening works on a thick book that will not open wide. Fallback: only the title and
  imprint pages, read for their text, with no picture for the website.

## What can go wrong, and the answer

| What | Answer |
| --- | --- |
| A reflection on a glossy cover in the still | Sizes are not affected. The app sees the washed-out patch and asks for the book to be laid at the stop's other side: the patch moves, and the two stills are joined. The lamp is placed once so that this is rare |
| A black or white cover on a black-and-white pattern | Half the squares at any edge are of the other colour; the edge is a straight line through all of them |
| A cover printed with squares or dots | The mat's pattern is coded; a look-alike does not match it |
| Foil | Sizes not affected. Its shine in the picture is kept, not removed |
| A thin book that will not stand | No spine still; thickness comes from the lying stills |
| A warped cover or swollen pages | The stills give the greatest thickness, which is what packing needs; front and back disagreeing by more than 2.5 mm is asked, as now |
| A book bigger than the mat | A larger print, or the size typed |
| The mat worn or stained | Learned from the bare parts of every still; dead spots ignored; "print a new sheet" when too many |
| The mat not flat | Taped to a stiff board; a bulge shows as the pattern not fitting, and the app says so |
| A hand in the picture | The app waits until it is gone |
| The phone's focus on the mat, not the cover | Checked from the sharpness of the cover; retaken |
| The stand knocked | Nothing: each still finds the lens afresh from the pattern |
| The scale's display hidden | Weight said or typed |
| The camera fails altogether | The by-hand way, as recorded |

## The trial

1. **The mat.** I make a printable sheet (A3, or two A4 sheets to join) covered in a coded pattern: every small
   patch of it is different, so any visible part tells where on the sheet it is. It carries a 100 mm check line:
   printers often shrink a page, so the line is measured with a ruler once and the number given to me.
2. **Still pictures, by the owner.** The phone laid on anything steady about 50 to 60 cm above the mat, looking
   straight down, at its highest picture size. Five real books: one glossy, one with foil, one thick rounded
   hardback, one thin paperback, one ordinary. For each: front up, back up, spine up if it stands, and one
   opening held with the thumbs; each lying with its head end about a hand's width to the side of the point under
   the lens. With each book, its width, height and thickness by ruler, written down.
3. **What I do with the pictures.** Read the pattern, find the lens, find the book's outline, its thickness and
   its head end's curve, flatten the open pages, and report: sizes against the ruler, the curve, the flattened
   pages, with pictures of what the app saw. I report failures as they are.
4. **Judging it.** Good enough to build on if all five books come within 2 mm of the ruler in every size and the
   rounded spine's curve looks right beside the book. Otherwise I say what failed and whether the mirror or
   another way fits better.

## Rules kept

- The owner's photos are never committed or published; they stay in the working scratch space.
- Custom code only, no libraries. Made-up names in any sample.
- Nothing is wired into the Mx app. The light box code stays as it is.
- The weight, receiving, stock and orders prototypes are not affected.

## Left to the builder

The pattern's exact coding and square size; how outlines become the solid shape; reading the scale's display from
the still (tried only after sizes work).

## Not yet known

How sharp the cover is at its far end, which the lens sees at a slant of up to about 30 degrees; whether the head
end shows the spine's curve clearly enough without a mirror; how well open pages flatten; how a foil cover
behaves. The trial is for finding these out.
