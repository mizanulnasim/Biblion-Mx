# Prototypes

Work tried outside the Biblion Mx app. None of it is part of the app, and the app's build, checks and tests do not
read this folder. Every book, person, publisher and price in it is made up.

| Folder | What it is | How to make it again |
| --- | --- | --- |
| `website-mockup/` | The shop's website as one file, English and Bangla | `node build.mjs`, then `node examples-build.mjs` for the examples file |
| `events-design/assets/` | The fonts and logo the mock-up builds in | |
| `stills/` | Makes each book's ray-traced top views: `scan.html` draws the made-up books' flat scans into `in/`, `trace.html` is the ray tracer, `final/` holds the finished pictures, `comp.py` lays several in one picture, `pack.py` makes the small copies for the mock-up | Serve the repository's parent folder at 127.0.0.1:8765 (see `renderall.sh`), then `./renderall.sh`; about 1–2 minutes a picture |
| `intake/` | Reading a book from phone photos in the light box: `parts/` joined in order (head, core, geom, edges, square, book, glare) make `colour.js`; `sim.mjs` makes simulated photos from `stills/in/` and tests the reading; `dbg/` are the scripts used to hunt faults; `out/` the last trial results | `node sim.mjs` |
| `lightbox/` | The light-box drawing shown to the owner (before the four-ruler frame and the grid piece) | |
| `book3d/` | The 3D book view (own WebGL code). The parts `_head.html`, `_a` `_t` `_k` `_b` `_c` `_e` `_s` `_d` are joined into `index.html`; `_t.js` holds the scanned surfaces, `props/` the models (Poly Haven, CC0). The raw 360° rooms, models and textures they were made from are not kept here; they can be downloaded again from Poly Haven | `sh build.sh` |
| `examples/` | Pictures of several books in one top view, made by `stills/comp.py` | `python3 comp.py` in `stills/` |
| `share-card/` | The picture, words and page tags that go out when a book is shared: `share.js`, its tests, and a demo page of three made-up books in both languages | `node --test` in the folder; `node shots.mjs` serves the page and writes `shots/` |
| `orders/` | Orders as logic only, nothing sent or stored: `order.js` the states and moves, `parcel.js` the bag or box and the parcel's weight, `courier.js` the courier as a replaceable part with two made-up couriers, `cod.js` cash on delivery against a courier's statement, `notify.js` the customer's messages; `fakes.mjs` is for the tests | `node --test` in the folder |
| `stock/` | The logic of stock places and shelf counting, fed with hand-written sightings (no picture is read): `places.js` names places and moves copies, `shelfcount.js` merges several passes over a shelf into one entry per book and lists what to ask, `reconcile.js` sets the count against the record and proposes changes for approval, `pick.js` chooses and holds an order's copies in walking order | `node --test` in the folder |
| `receive/` | Receiving a publisher's delivery as logic only, fed with hand-written observations (no picture is read, nothing stored or sent): `note.js` sets the delivery note against the catalogue, `recognise.js` says which book a shown copy is (known, new, or a question), `changes.js` compares the price-and-printing photo with the record and proposes the new edition record, `count.js` checks the copies against the note and the pile's weight, `delivery.js` carries one delivery from the carton to the shelf and the closing summary; `fakes.mjs` is for the tests | `node --test` in the folder |
| `for-owner/` | The example pages last shown to the owner (10 Dec 2026) | |

Decisions are in `docs/WEBSITE_DECISIONS.md` and `docs/INTAKE_DECISIONS.md`; the state of everything is in
`docs/STATUS.md`.
