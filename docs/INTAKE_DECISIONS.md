# Book intake with the phone: the light box and the photos

Decisions about photographing a real book at intake so that its size, colour and pages are measured, not guessed.
This is a prototype outside the Mx app (tried on simulated photos only); nothing here is in the app yet. The same
rules hold: our own code, no libraries, free services, made-up samples, English and Bangla.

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

