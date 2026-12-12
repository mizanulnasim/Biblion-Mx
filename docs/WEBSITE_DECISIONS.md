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

- **Reading in 3D** (owner's choice, 9 Dec 2026): two fingers or Ctrl + scroll bring the camera nearer the point under them; one finger then slides the view; dragging a page's outer edge still turns it. The separate flat close-up page was removed. Pages in view are painted again at the detail the screen needs (up to 12 pixels per mm), so text stays sharp.
- **Double tap always closes the open book** (owner's choice, 9 Dec 2026), from any page and any zoom; on the closed book it opens it. Zooming in is by two fingers, Ctrl + scroll or the "Zoom in to read" button.
- **The open book is seen from 72°**, nearly from above (owner's choice, 9 Dec 2026, from pictures at 50°, 62°, 72° and 80°).
- **Less shine on covers** (owner, 9 Dec 2026): a glossy cover mirrors far less of the room. The drawn window and its light are gone (owner's choice, 9 Dec 2026); the room's light now comes from a 360° photo (below).
- **The cream room** may have the floral print and the flowers in a vase, as in the owner's photo (owner's choice, 9 Dec 2026); the rule against botanical art stands everywhere else. It uses only Biblion's own made-up books, never a real branded set.
- **A book's own photos** (owner's choice, 9 Dec 2026): at intake, 3–4 ray-traced stills (front, open, standing, spine) are made and saved to Drive with the book, for the book list, the website and posters.
- **Scanning a real book** with the phone camera at intake: photos are straightened to the measured size, colour-corrected on the mat, freed of shake (the sharpest of a burst, taken when the phone is still), glare (two shots combined) and page curl (text lines straightened); blurred parts are refused and retaken; read facts are cross-checked (ISBN check digit, barcode, prices on back cover and imprint page).
- **Lighting from a spherical (360°) photo** (owner, 9 Dec 2026): one can be uploaded, and also taken in the app (a guided turn-around capture, a photo of a shiny ball, or a 360° camera). It gives the room's light, what stands behind the table, and what shiny surfaces mirror. It does not set the book's main light (owner's choice, 9 Dec 2026): the book keeps its own light (below), and the room shows on the book only subtly. The photo can be turned to the best light; until one is picked, a drawn cream room is used.
- **Scene builder and scene presets** (owner, 9 Dec 2026): tables, surfaces, backdrops, lighting and props can be added and removed; any number of preset scenes can be saved. A library holds the assets.
- **Scenes suit the book's cover** (owner, 9 Dec 2026): the website mixes scenes for variety, but only scenes that suit the cover's colours; a 60:30:10 balance is a guide, not a strict rule. A dark scene never goes with a dark cover.
- **Props are extremely light** (owner, 9 Dec 2026), to store, keep and light cheaply. Props can be brought in (uploaded models, made smaller on the way in), made in the app, or captured from a real object with the phone (photogrammetry).
- **60:30:10 covers the whole picture** (owner, 9 Dec 2026): the colour balance is judged on the finished 3D picture — scene, books and props together — not on the scene alone.
- **Cloth props and toys** (owner, 9 Dec 2026): the library has cloth props (clothes and fabrics) and toys, the toys for children's books.
- **Hands-free scanning with a voice** (owner, 9 Dec 2026): the camera helper's guidance and warnings are also spoken, so taking in a book is as easy as showing it to the camera. The phone's own built-in voice speaks (owner's choice, 9 Dec 2026): free and offline, nothing to record; Bangla where the phone has a Bangla voice, otherwise English. The words are also shown on screen. Nothing needs to be said or typed (owner's choice, 9 Dec 2026): each side is photographed by itself once the book is steady; showing the same side again retakes it; showing the next book moves on; covering the camera or a tap anywhere on the screen pauses and resumes. Nothing is listened to.
- **Completely realistic and very fast** (owner, 9 Dec 2026): scenes and books must look real, using everything that realism needs (for example the lens's character, textures, the air of the room, dithering and grain), while moving smoothly and very fast. First step built in the prototype: the picture is finished as a camera would (depth blur from true distances, haze, glow, slightly darker corners, dithering); while moving one quick frame is drawn, and once still the picture refines for about half a second. No film grain and no colour split at the edges (9 Dec 2026, after the owner's "Some shadows have visible grains. Why?"): the grain was added on top of the finished picture and showed most in soft shadows, so both were taken out; a settled picture is clean. Also built: the cover's fine shape — a hinge groove near the spine (wider and further out on a hardback), cut edges that roll over and catch the light, and a faint unevenness in the laminate seen only in reflections. Also built: the room's light from a 360° photo, and the book's own high-key light (below). Still to come: real photo materials; a book's measured shape from its intake photos.
- **Scenes recommended from the cover** (owner, 9 Dec 2026): the cover's three main colours are read, and each scene is drawn with the book standing in it and read as a whole picture. Scenes are ranked by how much the book stands out from what is round it (light against dark first, weighed over all of the surroundings), then warm against cool and how near the whole picture comes to 60:30:10, with a small lift when the scene echoes one of the cover's smaller colours. A dark scene is never used with a dark cover. The best is chosen when a book is opened; each scene shows its score and reason.
- **The book always stays sharp** (owner, 9 Dec 2026): the camera finish (lens blur, haze, glow) never softens the book. Everything within the book's depth is in focus, the haze starts behind it, the glow comes only from what is brighter than lit white paper, and the centre of the picture is never resampled.
- **Photo materials** (owner's choice, 9 Dec 2026): both — free photo materials from a library anyone may use (Poly Haven) to start, replaced by photos of the shop's own table, wall and cloths when they are taken. Reaching the library needs this project's network to allow it; the owner allowed it on 10 Dec 2026, and the first scans are in: oak, linen, book cloth, plaster and velvet.
- **Sliders on settings** (owner's choice, 9 Dec 2026): where the feel matters more than an exact figure (room light, turning the room, shine), a setting is a slider with its number beside it, which can still be typed. Measured sizes, such as a prop's height, stay typed numbers.
- **The light on a book is always the same** (owner, 9 Dec 2026): whatever the scene, room photo, turn or room light, the book is lit one way, so its cover always shows as printed. Three-point lighting (owner, 9 Dec 2026): the key is a very large soft light from the left side, like a window (owner's choice, 9 Dec 2026), the fill is also a large soft side light, from the right (owner's choice, 9 Dec 2026), and a rim light from behind lifts the spine and top edges, showing as a thin bright line along glossy edges and a sheen on the table behind the book. High key as in film (owner's choice, 9 Dec 2026): the fill is a half or a third of the key, a 1:2 or 1:3 ratio. The light is scaled so the front cover receives exactly the light that shows its print at its own colours, and the film response leaves colours unchanged up to bright paper, rolling off only above it, for vibrant, faithful covers.
- **Every scene lit like the owner's cream photo** (owner, 9 Dec 2026): the owner's photo of a boxed book set on a cream shelf is the model for light and contrast in every scene — books, backdrop, platform and props alike. Measured from it and matched: a bright, pale warm wall (about L* 82–86) and shelf (about 85–89), soft shadows that darken the shelf only a little, darks that stay crisp (a cover mirrors almost nothing seen straight on, so dark print is not greyed), and no veiling glare.
- **Constant light on backgrounds** (owner, 9 Dec 2026): the platform and wall take the book's own steady light in every scene, never the 360° photo's. The wall is always as bright as the photo's cream wall: a 360° photo behind the table is brought to that brightness whatever its exposure; the studio and the mat have plain bright sweeps. The wooden table is now a light oak so it sits in the same bright look. The room slider, now called "Room tint", sets how much of the room's colour and direction shows (three fifths at 100%, owner's choice, 9 Dec 2026).
- **Resting view and lens as in the photo** (owner, 9 Dec 2026): a long lens, about a 135 mm lens on a full-frame camera (10.5° tall view), from low down, nearly level, with the cover turned about 38° to the left so the fore-edge shows on the right. The book keeps its true shape and the background stands close behind it, softly out of focus.
- **The cream shelf and its props** (owner, 9 Dec 2026): a cream shelf with a cream wall just behind (18 cm), as in the photo, and a rounded front edge. Every prop is a real modelled 3D object that holds its shape as the view moves (owner: "they should be proper 3D objects"), made as life-like as we can: a fluted cream vase of baby's breath, a small echeveria in a speckled pot, a floral print in a moulded gold frame, a floating wall shelf with a trailing pothos. Cloths are drapery (owner: "Clothes are drapery"): a chunky knitted throw with a fringe and a linen runner under the vase are worked out as real cloth falling over the shelf edge, so they lie in soft folds and hang in pleats.
- **Blacks are black** (owner, 9 Dec 2026): dark covers mirror almost nothing seen straight on, so black print stays black in the view.
- **Arrangements of several books** (owner, 9 Dec 2026): scenes like the owner's reference photos for gift packs, collections, editorial and topic-based or curated sets. Some books stand in a row, some lean, some lie flat, and any one can be taken out and read. Covers and titles are made up, never copies of real books or brands.
- **Photo-studio scenes** (owner, 9 Dec 2026): a sharp product-photography look; drapery backdrops (a pleated curtain, seen from the owner's favourite red-curtain angle); a white sheet with hard window-light shadows across it, as in the white-vase photo; tables seen at an angle. Props from the photos: bud vases (black, white, red glass), a glass bottle, a single rose, dried and fresh flowers in paper, a potted palm, a photo frame, a wooden block calendar, a tea glass on a saucer, an old desk telephone.
- **Hands as props** (owner, 9 Dec 2026): realistic hands that reach out for a book from various angles, or rest beside the books, with a sleeve at the wrist (a ruffled cuff, a white blouse, a knit jumper). A hand never covers any part of a book or gets in the way of seeing it (owner's choice, 9 Dec 2026). On hold: "No hands for now" (owner's choice, 9 Dec 2026).
- **The room's light shows clearly** (owner's choice, 9 Dec 2026, replacing "only subtly"): "There must be light and color from global lights." At 100% Room tint, three fifths of the soft light from round about takes the room's colour and direction, and the key light takes on the colour of the room's light from its side (a warm lamp, a blue window). About a third of what a glossy cover mirrors comes from the room.
- **Turning the 360° photo** (owner, 9 Dec 2026): the photo can be turned for the best light. A slider with its number turns it by hand; "Best light" turns it so the photo's brightest patch (its window or lamp) is on the key light's side, so the room's light and the book's shadow agree.
- **Every move is a gesture** (owner's choice, 9 Dec 2026): "All navigation should be gesture." Tap a book once to bring it out of a set; drag it to move it round; a quick swipe across a closed book opens it, and swipes turn its pages; a double tap closes it; spread two fingers to read up close; pinch in on a book brought out to put it back. Zooming out again from the widest view puts the book back as it rests (owner's choice, 9 Dec 2026: "Zooming out on the most zoomed out view should go back to standing position."): an open book closes; a closed one stands again (a thin one lies flat), seen from the front. A scroll that reaches the widest view stops there; only a new one goes further. Swipe beside the book, on the empty space, for the next or previous book or set ("the book and set pickers should also be very intuitive gestures"); dots under the picture show where in the line you are, and the name shows for a moment. A one-line hint teaches each gesture once. The only buttons left over the book ask where a fact is (price, ISBN…). Keyboard keys do the same for people who cannot swipe.
- **Thin books lie flat** (owner, 9 Dec 2026): "some books are too thin. They should lay flat down in different arrangements (including fanning out) from top view or top down different angles." A book thinner than 12 mm rests on its back cover, seen from above, alone or in a set. Flat-lay sets: fanned out like cards, laid out apart on a grid, and scattered at angles as if just put down, each seen from above or from a high angle.
- **Shadows shaped by cookies** (owner, 9 Dec 2026): "use cookies in front of lights for some shadow shapes. Or branchaloris", "All kind of shadows", "I like window shadows as well". A cut-out in front of the key throws its shadow across table, wall and books: a sash window, an arched window, blinds, lace, out-of-focus leaves (as in the owner's sunlit tea-and-book photos), palm fronds, a leafy branch and a dappled cucoloris. Sunlight through a cookie is warm, the shade round it a little cool; it is the one case where a scene's light changes (owner's choice, 9 Dec 2026): sunny scenes have their own low sun, set so lit white is near full and shade about two thirds down, as measured from the owner's photos, so cast shadows of every prop show.
- **Subject props** (owner, 9 Dec 2026): "I love glasses spectacles as props. Pens, bookmarks". Props chosen by a book's subject: reading glasses, pens and pencils, bookmarks for any book; for poetry, a fountain pen, an envelope and a pressed flower; travel, a folded map, a compass and a ticket; cooking, a wooden spoon, spices in small bowls and a linen cloth; botany, a magnifier, seed packets and a sprig; history, a brass letter opener, old postcards and a candle; children's books, wooden toys and crayons; essays and the home, a tea glass on a saucer and a candle. They lie close beside the closed book, a little over a centimetre from each side, and slide aside as it opens, so they stay in the picture (owner's choice, 9 Dec 2026).
- **Grey desk scene** (9 Dec 2026, from the owner's studio photos; shown to the owner for approval): a matt mid-grey desk against a pale wall, morning sun from the left through palm fronds, as in the owner's sunlit photos. It has its own props, so no subject props: a parlour palm in a terracotta pot, flowers wrapped in brown paper laid beside the book (a white anemone, a blush rose, dried lavender and baby's breath), a clear glass bottle with one white flower, and an old ivory desk telephone with a rotary dial and a coiled cord. Like the white desk, the sun's leaf shadows fall across the book too.
- **Glass looks like glass** (9 Dec 2026): a tea glass, a magnifier's lens and the glass vases are see-through: what is behind shows through, tinted by the glass and darker towards its edges, with the room and the large soft light mirrored on it and a bright line down its edges from the light behind. Glass throws only a faint shadow.
- **Flowers are pastel or white** (owner's choice, 9 Dec 2026): "No red flowers. Only pastel colors or white." Every flower in a scene, the rose included, is white or a soft pastel (blush pink, peach, lilac, butter yellow); pressed flowers too.
- **Shadows soften with distance** (9 Dec 2026, after the owner's "Why the shadows are so crisp?"): as in sunlight, a shadow's edge widens with the gap between the object and the surface it falls on, about 1 mm for every 10 cm, more through window glass; a cookie's shadow is soft-edged, never cut out sharp.
- **Constant brightness, true blacks, nothing clips** (owner's choice, 9 Dec 2026, replacing the per-view full tonal range the owner first asked for, which made the brightness change from view to view, crushed shadows and made print on lit pages unreadable): "The brightness on the view keeps changing. It should be constant." "Black writing must be black." "No color should clip anyway." "I think a subtle s curve is good." As photo renderers do it: a fixed exposure set by a light meter (a white card at the book reads as bright paper), never by what the picture shows; the Khronos PBR Neutral tone mapper, made for product photos, which keeps colours true and eases the brightest towards white without clipping; the standard sRGB encoding; a subtle S-curve that leaves black and white where they are. The rim light stands low behind the book, so open pages are not lit twice over.
- **Light as in the cream photo** (owner's choice, 9 Dec 2026: "Just follow the cream photo lighting", and "Shadows should be blurry around edges"): one very large soft light from the front right, 50° round from the camera and 30° up, so the cover faces it and shadows fall back and left, mostly hidden behind what casts them, their edges soft; the fill from the left; the light ratio stays automatic from the cover (the photo's shelf measures 1:2). Where a book stands, the table darkens as at the box's foot in the photo: a thin dark line, fading out within about 13 mm for a tall book and 2 mm for an open one. Window-shadow cookies are soft.
- **Curtain scene** (owner's choice, 9 Dec 2026, after a preview): a deep wine-red pleated curtain, pleats about 7 cm apart, hung close behind a pale grey desk, lit as the cream photo is. Like every scene it is scored against the cover: a dark scene is never used for a dark cover (both a dark red and a dark blue test cover score it lowest), so it suits pale covers. Its own props, from the owner's studio photos, stand back near the curtain beyond the book's subject props, so they rise behind them and stay in the picture on a phone: a satin white bud vase with a blush rose and a bud, and a ruby glass bud vase with a white anemone and a bud.
- **Everything automatic, changeable afterwards** (owner, 9 Dec 2026): when a book is opened, the scene is chosen from its cover, the light ratio is chosen from the cover (1:2 for a dark cover so its print is not lost in shade, otherwise 1:3; kept automatic, owner's choice, 9 Dec 2026), and a picked room is turned to the best light. Every one of these can then be changed by hand.
- **The book in your own photo** (10 Dec 2026, from the realism list the owner asked to be built): "Your photo…" under Background puts the 3D book into a photo picked on the phone. The photo stays as it is behind the book; its table takes the book's shadow and the colour the cover throws on it. The photo is also made into the room round the book, so the book takes its light and colour from it and a glossy cover mirrors it (owner: "also catches light and color from the environment", 10 Dec 2026). The photo is read on the phone and never sent anywhere.
- **Real 360° rooms for the light** (owner's choice, 10 Dec 2026): free rooms photographed in 360° (Poly Haven, CC0) are Light choices beside the cream room: White studio, Strip lights, Bright room, Sunny loft, Café, Art studio, Sunlit room and Pale room. They light the book and show softly behind the table. The rules against botanical art, red flowers and brands do not apply to these photographed rooms: the café's TV with its maker's logo and bird prints, the art studio's paintings, a red flower arch and a sign seen through a window are fine (owner: "No problem with these"). The rules still apply to everything modelled in a scene.
- **Props from Poly Haven, simple and real-size** (owner, 10 Dec 2026; replaces the hand-made props described above): every prop and texture comes from Poly Haven (CC0) and is drawn as its file intends (owner: "The objects comes with textures should be using the texture that was intended to"). Props are few and plain (owner: "The props are too large or too icomplex. I want simple props") and at their real size, as the books are (owner: "all props and everything should be the real life size. just like the books"); wall props too (owner: "What about wall props? Take them from poly heaven as well"). Cream shelf: a potted aloe on the linen runner, the rose print in a plain standing frame, a wall clock, and the knitted throw. White desk: a carved wooden elephant. Grey desk and curtain: a small brass vase. Each book's subject brings one small prop beside it: a notepad (novel), a pen (poetry), a magnifying glass (travel), a potted aloe (botany), a brass vase (history), a croissant (home).
- **Natural cloth** (owner, 10 Dec 2026): "make every bump/creases natural"; "the cloth creases looks too uniform". Folds are uneven in size and spacing, with flat cloth between, never in even rows.
- **Speed** (owner's choices, 10 Dec 2026): cloth is settled ahead of time, when the page is built; for the final web upload each scene's room, props, cloth, shadows and shading are baked once and shared by every book, so the phone draws only the book live; a few ray-traced stills per book for listings and sharing. The view is not drawn at a lower resolution while moving (owner: "causes flickering"), and frames are not rendered ahead for the live view.
- **Blur as a camera's** (owner's choice, 10 Dec 2026: "Both"): motion blur while the book or the view moves, and an exact lens blur, seen through different points of the aperture, once the view is still.
- **Turning a lying book over** (owner's choice, 10 Dec 2026: "Drag down to flip"): a thin book lying on the table shows its back cover when dragged down past the lowest tilt (F on a keyboard); the same again turns it back.
- **Top-view stills of every book** (proposal from the owner's requests, 10 Dec 2026; tried in the website mockup, not yet part of the app): each book's front, back, and each page and spread shown, ray-traced from above on a pastel backdrop chosen from the cover, for the book list and the book's page. Soft light ("Avoid harsh light. Use soft lights to reduce light reflection"); the camera only a little to the spine's side ("Can you reduce that very slightly?"); the cover always in the middle with square edges ("The book cover should always be at the center. Edges should always be square"), drawn as by a far-off long lens so no edge bends. Real colour ("Real color must be reproduced"): a chart of the covers' inks, rendered and measured, is within 1.2 on average (CIEDE2000) for every finish. Shown: foil, spot varnish, emboss, flat backs, jackets, staples (too small to see at this size), soft-touch and uncoated covers, sprayed and gilt edges, deckle edges, ribbons and headbands. Spiral binding is not drawn.

## Sets of books and "Look inside" (10 Dec 2026)

Examples were shown as pictures and a click-through file; nothing is built into the mock-up or the app yet.

- **A set in one picture:** several books photographed from straight above in one ray-traced picture, every cover whole,
  none hidden, each at its true size. Row, grid, loose and fan arrangements are all acceptable (owner, 10 Dec 2026:
  "These arrangements are fine").
- **Just enough empty backdrop** (owner, 10 Dec 2026): "the books are hero here and dead spaces can help to highlight
  them. Just not too much dead space. Just enough dead space."
- **Tap a book in the set picture** (owner's choice, 10 Dec 2026): a panel opens over the page (from the right on a
  computer, a sheet from below on a phone) with that book's pictures, price, stock and details and its own "Add"; the
  set stays behind it, and closing the panel returns to the set where the customer was.
- **Buying always within reach** (owner, 10 Dec 2026: "There must also be buying options always lurking"). How (a slim
  bar, always or only when the price box is out of view) is still to be chosen from examples.
- **Look inside** (owner's choice, 10 Dec 2026): format A, turn the pages: one big picture at a time, arrows (swipe on
  a phone) and small pictures of every page below. It holds the covers and up to 10 inner pages.
- Still made up for the examples, to be confirmed: set names, set prices and savings, and the gift-note line.

## Example screens shown (9 Dec 2026)
Four example screens were shown, not yet built: the list of saved scenes with each scene's colour bar (largest share first) and its tone; the scene builder (lighting from a 360° photo with a main-light strength and a turn, surface and backdrop, props with their weight and the scene's total, the scene's colours, Save and Save as a new scene); a book's scenes ranked by how well they suit the cover, with the reason, ticks for the website and the unsuitable ones set aside; and making a prop (bring in a model, make a simple shape, or capture a real object), with the weight limit shown.

### Set pictures and the book page: owner's corrections (10 Dec 2026)

- **Room round the books.** The first tighter pictures were cut too close ("Crops too tight!"). Each set picture now keeps
  about 4 to 5 cm of backdrop round the books: enough to set them off, not a field of empty space (owner's choice, 10 Dec 2026).
- **Every set has its own backdrop colour**, chosen so that every cover stands out from it; a cream cover never lies on
  cream (owner's choice, 10 Dec 2026). The colours in the examples are made up.
- **Set pictures may be any shape and size** (wide, square, tall), whatever suits the number of books (owner's choice,
  10 Dec 2026). A set may also have a second, taller picture for phones.
- **A set picture is never cut by the page.** The list of sets shows each picture whole, at its own shape; every book in
  the set is in the picture, whole and uncovered (owner's choice, 10 Dec 2026).
- **No second "Look inside" block on a book's page.** The pictures at the top already show the inside pages, so the
  block lower down is gone. The top pictures turn with arrows or the small pictures (format A) (owner's choice, 10 Dec 2026).
- The examples now have five made-up sets (2, 3, 4, 5 and 7 books). The "ways to lay out" and "Look inside A to D"
  example pages are removed, since both were decided.
- **Buy bar on a set's page: always there** (owner's choice, 10 Dec 2026). The owner said it "requires improvement" and will
  come back to it later; what to improve is not yet said, so the bar stays as in the example until then.
- **One page to a photo, always** (owner, 10 Dec 2026: "I always want one page photo"; first said the same day: inner
  pages "like an open book with curved pages… but cropped for only one page"). No picture on the site shows two pages
  side by side: not in a book's page, not in a set's panel. The two-page pictures are out of the mock-up.
- **A customer can read a few pages comfortably before buying** (owner, 10 Dec 2026).
- **Zoom inside the picture box; no separate reader** (owner's choice, 10 Dec 2026, replacing the full-screen reader tried
  the same day: "The most intuitive for me is to zoom inside the picture box to read… This should be standard for every
  image… No requirements of a separate reader"). Every book photo, covers as well as pages, zooms in its own box by a
  tap, a pinch or the corner button. Zoom always lands on the same comfortable place, not wherever the finger is: the
  cover, or the page's print, fills the box from side to side, from its top; the picture then scrolls up and down.
  Zoomed stays zoomed while the arrows turn to the next picture, so pages can be read in a row. A tap again zooms out.
  Order of a book's pictures: cover, inner pages, back.
- **Gestures people already know** (owner's choice, 10 Dec 2026, refining the zoom above: "People are used to 'my day'
  like navigation. Also, use Google photo's zooming and panning the photo gestures"):
  - *Turning, as in a "My Day" story:* a tap on the right of a picture goes to the next, on the left to the one before;
    short bars along the top show where you are; a sideways swipe does the same. On a touch screen there are no arrow
    buttons; with a mouse the arrows stay.
  - *Zooming, as in a photo album:* two fingers zoom and move the picture freely (never smaller than its box, never past
    its edge), a drag moves it, and a double tap or the corner button goes straight to the reading place (the cover, or
    the page's print, across the box) and back out. A single tap no longer zooms. Zoomed stays zoomed from picture to
    picture. On a computer, Ctrl with the wheel (or a trackpad pinch) zooms round the pointer.
  - *Back:* the phone's own back gesture needs nothing from us beyond honest history. With a book open from a set it
    closes the book and returns to the set, at the place the customer was (owner, 10 Dec 2026).
- **No buttons on the picture on a touch screen; a first-time hand shows the moves** (owner's choice, 10 Dec 2026: "A
  visual animated hint and walk through at the beginning is sufficient… the training should be first time for a user.
  After that it never repeats"). As in a story, a phone shows no arrow or zoom buttons over the picture (a mouse keeps
  them). The first time a customer meets a picture box, a hand shows each move and waits for the customer to do it:
  tap the right side (next), tap the left (back), double-tap (zoom in), then pinch, drag and double-tap out. "Skip" ends
  it. Done or skipped, it is remembered on that phone and never shown again. What was found about stories apps: taps
  on the right and left turn, holding pauses, and new viewers are shown the finger moves briefly once (one secondary
  source for that last point; the apps' own onboarding screens were not seen).
- **A tap on a picture opens it full screen, and there it behaves as a story does** (owner's choice, 10 Dec 2026,
  replacing where the two points above put the gestures: "the picture gallery can behave just like my day or story. The
  current layout is good. Tapping on a picture enters full screen mode. But there will be no time limit. So no question
  of pause"). The picture box on the page stays as it is (the picture, the small ones under it, arrows for a mouse); the
  gestures now live in the full screen, not in the box:
  - A tap on the right goes to the next picture, on the left to the one before; a sideways swipe does the same; short
    bars along the top show where you are. No clock, so nothing to pause.
  - **A swipe down leaves** (owner, 10 Dec 2026), and so do the Back gesture and Escape. The page is then where it was,
    with its picture box on the picture last seen. From a set's panel, Back leaves the full screen for the panel, and
    Back again closes the panel.
  - A double tap zooms to the reading place and back out; two fingers zoom in and out freely ("Pinch out can zoom
    out"); a drag moves a zoomed picture. Zoomed stays zoomed from picture to picture.
  - **No hold-to-hide** (owner, 10 Dec 2026: "No need. Because of Fullscreen hids bars anyway").
  - A mouse has arrows and a close button; the arrow keys turn too. On a touch screen the close button is the only
    button (added by me as a safety, not asked for by the owner: theirs to keep or drop).
- **The first-time hand teaches two moves only, and waits** (owner's choice, 10 Dec 2026, replacing the four steps and
  "Skip" above: "Keep looping until the user dose the same gesture. When the user dose, stop. Don't let any other
  navigation to work until the user dose it"; and to teaching only two moves: "Agree"). First "tap this side for the
  next page", then "double-tap to zoom in and read". The hand keeps showing a move until the customer makes that very
  move; until then no other tap, swipe, pinch or drag does anything in the picture (Back still leaves, and the hand is
  there again next time). No "Skip". Once both are done it is remembered on the phone and never shown again.
- **The hand must look right** (owner, 10 Dec 2026: "The hand gesture animation is real bad. The instructions look out
  of place. Make it best ever"). Redrawn: a plain white hand that comes down on the spot and presses, a soft ring
  spreading from its fingertip (twice for the double tap); the words in white straight on the dimmed picture, no box;
  the side that is not to be tapped is dimmed more; two small dots show which of the two steps this is. Shown to the
  owner; not yet approved.

### Corrections after the owner's first try on a phone (11 Dec 2026)

- **No controls on the picture box on the page** (owner's choice, 11 Dec 2026: "The control on the frame on the book
  page should not work. It seems redundant"). The arrows are gone from the box on a book's page and in a set's panel,
  for a mouse as well; the box is the picture to tap and the small pictures under it. Arrows remain only full screen,
  and only for a mouse. *My reading of "the control on the frame" is the arrows; to be confirmed.*
- **A turned picture slides in** (owner's choice, 11 Dec 2026: "There should be a slide in transition between images").
  The next picture slides in from the right while the one before slides out to the left (the other way going back).
  The blue flash the owner saw is dealt with twice over: the picture before stays in place until the new one is ready
  to draw (so the backdrop cannot show through), and the phone's own blue tap highlight is turned off on pictures.
  Not yet confirmed on the owner's phone.
- **The hand did not show on the owner's phone.** Two causes were possible and both are removed: the phone had already
  finished the earlier four-step try-out, which was remembered under the same name (the new hand is remembered under a
  new one); and the hand trusted what the phone says of itself ("touch screen, no mouse"), which some phones answer
  wrongly. It now goes by the tap itself: opened with a finger, the hand shows; opened with a mouse, the arrows show.
  Not yet confirmed on the owner's phone.
- **On a computer, the open book with both pages** (owner's choice, 11 Dec 2026: "On computers these can be both left
  right open pages. Like this book"). This narrows "one page to a photo always": full screen on a screen wider than it
  is tall shows cover, each opening with its left and right page together, back cover; a double tap brings the open
  book across the screen. A phone held upright, and the picture box on every page, keep one page to a photo.
- **A set chosen from the list opens at the top of its page** (fault found by the owner, 11 Dec 2026: it opened at the
  bottom). Cause: the rule that keeps the page still when a book's panel closes also matched the list's own address
  ("#/x/sets" begins like "#/x/set"). Shown with the old and new file side by side: 1387 px down before, 0 after.
- **Two books to a set while this is a prototype** (owner's choice, 11 Dec 2026: "Reduce the test to two books each
  set only as prototype. So that you can reiterate fast"). Five sets of two; one picture each (no separate phone
  picture needed for two books); the examples file carries photos only for those ten books and the others show their
  drawn covers. The set price is a made-up tenth off. Bigger sets come back when the page is settled.

## Idea, not decided: search by need ("a book for a 5 year old", "beginner philosophy") (11 Dec 2026)

The owner asked whether a model could pick books for such questions. Two ways were described:
1. Ask a model at search time with the catalogue (cents per search, seconds to answer, and a public page could
   spend the credit: needs limits, key on the server only).
2. Recommended: tag each book once at intake (age range, level, subjects, mood, length, language), confirmed by a
   person; the website then searches the tags with plain code, free and at once; a model at most turns an unusual
   question into filters. Curated shelves are saved tag searches.
Quality depends on what intake reads: local titles are judged from the back cover, details page and contents.
The owner has an unused API credit; a paid model after it runs out would break "free services only". Nothing is
built or decided.

## Idea, not decided: what a monthly API credit could do across intake, website and app (11 Dec 2026)

The owner asked for a realistic model of a 100 dollar monthly credit. An estimate was given in the session
(assumed volumes and token counts, list prices; nothing measured): a typical month of unsure-field fixes, tags and
descriptions for new books, search-by-need and a book adviser on the website, bill reading, plain-word questions,
summaries, translation and reply drafts in the app comes to roughly 40 dollars, leaving room to tag the existing
stock once. Conditions noted: every feature must still work (plainly) when the credit is used up; a spending cap;
limits on the public page; the key only on the server; the consent rule for private papers applies to any model;
a paid service after the credit would need the owner to change "free services only". Not decided, nothing built.

## The strongest search-engine presence for the website and each book (owner's requirement, 11 Dec 2026)

Owner: "Include the strongest seo for the website and books". Planned, not built:
- **A page of its own for every book**, served as plain HTML a search engine can read without running scripts,
  at a lasting address with the title in it; one address per book and per language (Bangla and English), each
  pointing to the other.
- **Book details in the form search engines read** (schema.org Book and Product: title, writer, publisher, ISBN,
  pages, language, price, in stock, cover picture), so results can show price and availability.
- **Title and description lines written per book** (from the intake's descriptions and tags, confirmed by a
  person), in both languages; pictures with described content; the cover as the share picture.
- **Pages that gather books**: writer, publisher, subject, age range and curated shelves ("first chapter books"),
  each linking to its books and back, so every book is reached by links; a site map file kept up to date; the
  shop itself as a local business (address, hours, map, events).
- **Fast, phone-first pages**: small pictures in modern formats, nothing blocking the first view.
- Names and spellings: Bangla titles with their usual English spellings as other names, so both are found.
Open, the owner's to decide: **where the pages are served from**. A Google Apps Script page is shown inside a
frame at a Google address and is poorly indexed; GitHub Pages must not be used for selling (standing rule). The
strongest result needs the shop's own domain on a host that serves plain pages; to be asked.
- **Where the pages are served from: decide later** (owner's choice, 11 Dec 2026). The pages are to be designed so
  they can be published anywhere (plain files); the options put to the owner were: own domain on a free host of
  plain pages (recommended), the free host's own address, or Apps Script only (weakest for search).


### Page generator: prototype (11 Dec 2026; 12 made-up books)

`prototypes/site-pages/` (`pages.mjs`, `build.mjs`, `node --test pages.test.mjs`: 29 pass, run by me).
`node build.mjs out` writes 100 plain pages with no scripts: every book, writer, publisher, subject, age range
and curated shelf in Bangla and English, each pair pointing to the other; book details in the form search
engines read; a site map and robots file. An address keeps the book's id, and a kept record (`addresses.json`)
holds the address when a title changes. Private fields are dropped; stock shows only as in the shop / on order /
not available. Not checked against any search engine's validator, share-preview tool or real host (no internet
for those here). To ask the owner, one at a time: Bangla-script or Latin addresses for Bangla pages; the default
language; which contact details are public; whether "on order: 5–7 days" is a promise to publish; share pictures;
pages for events; who writes each book's search line; numbered pages for long lists.

**Bangla pages have addresses in Latin spelling** (owner's choice, 11 Dec 2026), e.g.
`/bn/book/golir-shesher-chayer-dokan-b1004`; the page itself is in Bangla. Built in the prototype (31 checks pass, run by me): no Bangla script
or %-codes in any address; sample ISBNs deliberately invalid; a visitor with neither language is sent to English.
Addresses still end in `.html` until a host is chosen.

**A visitor with neither language gets English** (owner's choice, 11 Dec 2026); Bangla is one tap away.

**Public contact details** (owner's choice, 11 Dec 2026): address and opening hours, the shop's phone number,
the shop's email and its social media pages are all shown and given to search engines.

"On order" wording (with or without days): the owner will be asked later (11 Dec 2026).

**Each book's search line is made automatically and can be rewritten by a person** (owner's choice, 11 Dec 2026),
as the page prototype does.

**Every event gets a page of its own** (owner's choice, 11 Dec 2026), kept afterwards as a record. Built in the page
prototype (39 checks pass, run by me; 112 pages, 110 addresses in the site map): event pages in both languages
linked both ways with their books and writers, an all-events page, the shop's social pages shown and given to
search engines. A past event says so only after the pages are built again on a later day. Not checked with any
search engine's validator.

**The share picture of a book** (owner's choice, 11 Dec 2026): a made share card that uses the 3D still of the book
where one exists (else the cover) on the shop's background, with the title, writer and the shop's name; the
shared text carries the page's link and a fixed passage, the same for every book, on how to buy books and an
invitation to Biblion. The passage (how to buy, and the invitation) is edited in the app's settings, in English and Bangla (owner's
choice, 11 Dec 2026), with a short default to start from. Not built.

### Suggested, not decided (11 Dec 2026; the owner asked for suggestions)

- Default share passage, editable in settings. English: "Order this book from Biblion: tap the link, or message or
  call us. Pick it up at the shop or have it delivered. Come and read with a coffee at Biblion. Everyone is
  welcome." Bangla: "বইটি বিবলিওন থেকে অর্ডার করুন: লিংকে চাপ দিন, অথবা আমাদের মেসেজ বা ফোন করুন। দোকান থেকে নিন বা
  ডেলিভারিতে পান। এক কাপ কফি নিয়ে বিবলিওনে বসে পড়ুন। সবাইকে স্বাগত।" Two sentences, since previews are cut short.
- "On order" with no days in search results; "we will confirm the date when you order" on the page; a usual
  delivery time per publisher later, shown on the page only.

## Share card: prototype (11 Dec 2026; made-up books)

Built in `prototypes/share-card/` (20 checks pass, run 11 Dec 2026): a 1200 x 630 card drawn in the browser with the
3D still where there is one, else the flat cover, else title only; title, writer and shop name; the share words
(title, writer, the passage from settings, the link); the preview tags for the page; settings made safe (lengths
capped, https only, no markup). Example cards shown to the owner. Not built: making the card pictures when the site
is built (now only drawn in a browser); a fixed Latin font.

Open, to ask the owner one at a time: the Bangla spelling of the shop's name (answered: বিবলিওন); whether the still should sit on the shop's ground colour; whether a translator is named on the card.

## Share cards: social media sizes; the design is not accepted (owner, 11 Dec 2026)

The owner, on seeing the example cards: "Share cards should be social media sizes. The design is extremely bland. I
will get back to the design."

- **Sizes (owner's choice):** a card is made in the sizes social media use, not only the one link-preview size.
  Planned from that: square 1080 x 1080 (feeds), portrait 1080 x 1350 (feeds), story 1080 x 1920, and the wide
  1200 x 630 kept for link previews in chat apps. Not built yet: the prototype draws only the wide one.
- **Design: not accepted.** The present look stays a placeholder only; nothing is designed further until the owner
  comes back with direction. The parts that do not depend on the look stay: the share words, the link, the preview
  tags, the safe settings.

## The shop's name in Bangla (owner's choice, 11 Dec 2026)

**বিবলিওন**, everywhere. The other spelling that had crept into the suggested share passage is corrected.

## Posting to social media stories from the shop's side (owner, 11 Dec 2026)

The owner: "We should also be able to upload to the social media story just like the website does." Read as: what
goes onto the website (a new book, a set, an event) can also be put on the shop's own social media stories from the
same place, without making the picture by hand. Not built.

Suggested, not decided, two steps:

1. **First, no accounts to connect:** in the staff's view of a book, set or event, a "Share to story" button opens
   the phone's own share sheet with the story-size card (1080 x 1920) and the words, and the person picks the app.
   Works with any network, costs nothing, needs no approval from the networks, no keys.
2. **Later, if wanted, posting by itself:** the shop's business pages are connected once and a story is posted
   when a book is published or at a set time. This needs each network's approval of an app and keys (kept only in
   Script Properties), and each network has its own rules and may change them; so it is a replaceable part per
   network, like the courier.

To ask the owner: which networks; whether step 1 is enough to begin with; whether a story goes out for every new
book or only for chosen ones.
