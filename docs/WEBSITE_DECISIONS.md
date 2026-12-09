# Website decisions

Decisions about the shop's website: what customers see online. They are kept apart from the Biblion Mx app's decisions (`DECISIONS.md`) and its rulebook (`BIBLION_SPECIFICATION.md`) on purpose (owner's choice, 9 Dec 2026): **none of this is part of the Mx app until the owner decides whether, and how much of it, joins the app.** Example screens drawn in the Mx app's style show the idea only, not where it will live.

The same rules hold as for the app: our own code, no libraries; free services only; samples use made-up books, people and publishers; nothing private leaks; English and Bangla.

## Earlier decisions that shape the website
These were first recorded in `DECISIONS.md`; they are repeated here so the website's story is in one place.
- **No public website in this version** (owner's choice, 7 Dec 2026): it is for the next one. Events stay in the Mx app, with the customers' event pages as they are.
- **The online bookshop** waits for the next version unless the owner says otherwise (8 Dec 2026).
- **Not on GitHub Pages for selling** (owner, 8 Dec 2026): GitHub's terms do not allow an online business or e-commerce on Pages. The host is decided later (owner's choice, 9 Dec 2026), once the payment gateway account is approved.
- **Domain:** decided later (owner's choice, 9 Dec 2026), bought when the gateway account is being set up.
- **Payments:** one aggregator gateway (bKash, Nagad, Rocket and cards on one page) (owner's choice, 8 Dec 2026); customers pay on the gateway's own page, so the shop's pages never take card details.

## The 3D book view and scenes (owner's requests, 9 Dec 2026)

A working 3D book view (own WebGL code, no libraries) is being shaped as a private prototype page before it joins the app. Decided so far:

- **Reading in 3D** (owner's choice, 9 Dec 2026): two fingers or Ctrl + scroll bring the camera nearer the point under them; one finger then slides the view; dragging a page's outer edge still turns it; a double tap zooms in on that spot and out again. The separate flat close-up page was removed. Pages in view are painted again at the detail the screen needs (up to 12 pixels per mm), so text stays sharp.
- **Double tap on the last page closes the book** (owner, 9 Dec 2026); elsewhere on the open book it zooms.
- **The open book is seen from 72°**, nearly from above (owner's choice, 9 Dec 2026, from pictures at 50°, 62°, 72° and 80°).
- **Less shine on covers** (owner, 9 Dec 2026): a glossy cover mirrors far less of the room; the window's glint is gone. The window's light on the table is faint and soft.
- **The cream room** may have the floral print and the flowers in a vase, as in the owner's photo (owner's choice, 9 Dec 2026); the rule against botanical art stands everywhere else. It uses only Biblion's own made-up books, never a real branded set.
- **A book's own photos** (owner's choice, 9 Dec 2026): at intake, 3–4 ray-traced stills (front, open, standing, spine) are made and saved to Drive with the book, for the book list, the website and posters.
- **Scanning a real book** with the phone camera at intake: photos are straightened to the measured size, colour-corrected on the mat, freed of shake (the sharpest of a burst, taken when the phone is still), glare (two shots combined) and page curl (text lines straightened); blurred parts are refused and retaken; read facts are cross-checked (ISBN check digit, barcode, prices on back cover and imprint page).
- **Lighting from a spherical (360°) photo** (owner, 9 Dec 2026): one can be uploaded, and also taken in the app (a guided turn-around capture, a photo of a shiny ball, or a 360° camera). It gives the room's light, the main light's direction and softness, and what shiny surfaces mirror.
- **Scene builder and scene presets** (owner, 9 Dec 2026): tables, surfaces, backdrops, lighting and props can be added and removed; any number of preset scenes can be saved. A library holds the assets.
- **Scenes suit the book's cover** (owner, 9 Dec 2026): the website mixes scenes for variety, but only scenes that suit the cover's colours; a 60:30:10 balance is a guide, not a strict rule. A dark scene never goes with a dark cover.
- **Props are extremely light** (owner, 9 Dec 2026), to store, keep and light cheaply. Props can be brought in (uploaded models, made smaller on the way in), made in the app, or captured from a real object with the phone (photogrammetry).
- **60:30:10 covers the whole picture** (owner, 9 Dec 2026): the colour balance is judged on the finished 3D picture — scene, books and props together — not on the scene alone.
- **Cloth props and toys** (owner, 9 Dec 2026): the library has cloth props (clothes and fabrics) and toys, the toys for children's books.
- **Hands-free scanning with a voice** (owner, 9 Dec 2026): the camera helper's guidance and warnings are also spoken, so taking in a book is as easy as showing it to the camera. The phone's own built-in voice speaks (owner's choice, 9 Dec 2026): free and offline, nothing to record; Bangla where the phone has a Bangla voice, otherwise English. The words are also shown on screen. Nothing needs to be said or typed (owner's choice, 9 Dec 2026): each side is photographed by itself once the book is steady; showing the same side again retakes it; showing the next book moves on; covering the camera or a tap anywhere on the screen pauses and resumes. Nothing is listened to.
- **Completely realistic and very fast** (owner, 9 Dec 2026): scenes and books must look real, using everything that realism needs (for example the lens's character, textures, the air of the room, dithering and grain), while moving smoothly and very fast. How it is done is still to be agreed.
- **Sliders on settings** (owner's choice, 9 Dec 2026): where the feel matters more than an exact figure (main light strength, turning the room, shine), a setting is a slider with its number beside it, which can still be typed. Measured sizes, such as a prop's height, stay typed numbers.

## Example screens shown (9 Dec 2026)
Four example screens were shown, not yet built: the list of saved scenes with each scene's colour bar (largest share first) and its tone; the scene builder (lighting from a 360° photo with a main-light strength and a turn, surface and backdrop, props with their weight and the scene's total, the scene's colours, Save and Save as a new scene); a book's scenes ranked by how well they suit the cover, with the reason, ticks for the website and the unsuitable ones set aside; and making a prop (bring in a model, make a simple shape, or capture a real object), with the weight limit shown.
