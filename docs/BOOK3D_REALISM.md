# 3D book: what makes it look real

What photo-quality 3D software (Blender, KeyShot, V-Ray, Unreal, model-viewer) does to make a shot look real, and what
this 3D book does about each, checked against the owner's cream photo. 9 Dec 2026.

## Why the views looked wrong, and what was done

| What the owner saw | Cause found | Measured | Fix |
| --- | --- | --- | --- |
| Brightness kept changing | Every picture was measured and stretched to full black and white (the auto levels added the same day) | The darkest point moved from 0 to 0.44 with an open book in view | Removed. One fixed exposure, set by a light meter, as a camera on manual |
| Print on open pages unreadable; "black writing must be black" | The rim light stood high and lit every page facing up; pages got about twice the cover's light | Paper clipped at 255; ink 66–122 instead of near black | Rim moved low behind the book; neutral tone mapper. Now ink 18–27, paper 231–246 |
| Colours clipping | The old tone curve cut bright colours off | Paper and pale covers at 255 | Khronos PBR Neutral tone mapper: eases towards white, never cuts |
| S-curve too strong | Medium S-curve on top of the levels | | Subtle S-curve (a quarter tone of 64 goes to about 60) |
| Shadows grainy, view never settling | Soft shadows are averaged over 32 frames once the view is still | On a phone this takes about a second; in the test browser (software drawing, 2 frames a second) half a minute. It works; it was never stuck | None needed |
| Grain in shadows | Film grain was added on top of the finished picture, strongest in mid tones, so averaging could never remove it | Noise on flat wall 0.8–1.3 levels; 0.4–0.7 without it | Film grain and colour fringes removed |
| Dark band round a thin book lying flat | The flat book's footprint was taken as its open width, so the contact shadow covered a band beside it | | Footprint is the shut width shut, the open width open |
| Dotted streaks on the shelf beside the book (owner's screenshot, 10 Dec 2026) | How soft the book's shadow on the table should be came from 25 looks round each point, 6 cm apart, for the book above it; a book seen nearly edge-on from the light is narrow, so from one point to the next the looks fell on it or missed it, and the softness (or the whole shadow) switched on and off in dotted lines | Seen only with the book's table shadow on; gone when it was switched off | The book's cover of the shadow picture and its depth are averaged once into a set of ever-smaller pictures; softness and wide shadows are read from them, smoothly |
| Cookie shadows too strong | Window and leaf shadows were deep and fairly sharp | | Blurred more; the shade keeps 55% of the light |
| Light not like the photo | Our key came from the left; the photo's from the front right | Photo: the vase is darker on its left; the shelf left of the box is about 165, right of it about 223 | Key from the front right, fill from the left, rim behind left |
| Book did not sit on the shelf | The foot of the book hardly darkened the shelf | Photo, at the box's foot: 10% of the light at the line, 39% 3 mm out, 71% at 9 mm, full by 13 mm | The same profile, narrowing for a lower book (2 mm for an open book) |

## The light's size and distance

The owner's photo was lit by something like a large window: about 1.5 m wide, 1 to 2 m from the box. Our key is
2.2 m across at 1.1 m, about the same angle (45° each way). Large and close is what makes shadows soft: sharp where an
object touches the surface, blurring as they fall further away. Because the light now comes from the front right,
most of the book's shadow falls behind it, out of sight, as in the photo.

## Every technique, and where it stands

| Technique (what photo renderers do) | Here | Notes |
| --- | --- | --- |
| Fixed exposure, never from the picture | Built | Light meter on a white card at the book |
| Neutral tone mapper, no clipping | Built | Khronos PBR Neutral, then sRGB, then a subtle S-curve |
| Large soft area lights | Built | Key 2.2 m wide; fill and light from all round |
| Soft shadows that widen with distance | Built | Averaged over 32 still frames |
| Contact shadow where things touch | Built | Measured from the photo |
| Light bouncing between surfaces | Built | Traced between pages and onto the table, refined while still |
| Room light from a 360° photo | Built | The drawn cream room, or a photo picked on the phone, never uploaded |
| Real sizes in millimetres | Built | Every book and prop at its true size |
| Long lens, little perspective | Built | About 135 mm, as in the photo |
| Depth of field | Built | About f/2.8 at this distance |
| Rounded cut edges, hinge groove | Built | Drawn as light, not extra triangles |
| Fresnel: shine growing at a slant | Built | Covers seen face on mirror almost nothing, so black stays black |
| Light through thin paper | Built | Pages glow a little from the other side |
| Paper grain, page-edge lines | Built | Fade out before they could shimmer |
| Paper that never lies flat | Built | Pages bow from the spine |
| Laminate and paint unevenness | Built | Seen only in reflections |
| Glow round bright spots | Built | Faint |
| Film grain | Removed | It showed as grain in the shadows' mid tones (owner: "Some shadows have visible grains"); the photo has none. A dither finer than one step of colour stays, so smooth shades do not band |
| Haze in the air | Built | Faint, towards the wall |
| Lens falloff at the corners (vignette) | Built | The natural falloff of this long lens, 1–2% at the corners, as the photo's 2–3% |
| Colour fringes at edges | Removed | It was built in; a clean product photo shows none |
| Colour bleeding | Built 10 Dec 2026 | A cover throws its own colour onto the table at its foot, each side its own (front, back, spine, page edges), fading as a lit wall's light does with distance; a red curtain warms the grey desk pink towards the back. Only the colour changes, so the shade at the book's foot stays as measured. The book itself stays lit the same in every scene (owner's choice, 9 Dec 2026) |
| Reflections in glossy surfaces | Built 10 Dec 2026 | The book and props mirrored in the table, drawn a second time from below it: clear in varnished wood, soft on satin paint, faint on matt desks; sharp where they stand, blurring further out; more at a slant, almost none seen from straight above |
| Shade in tight places between props (ambient occlusion) | Built 10 Dec 2026 | Worked out once per scene: where flowers crowd, a vase meets the shelf, a bouquet's stems cross, less light from round about gets in; a bunch of baby's breath now looks round, darker inside |
| Cloth sheen | Built 10 Dec 2026 | Cloth-bound covers, the knitted throw, linen and the curtain brighten softly towards their outline, as threads catch the light at a slant; face on it hardly shows, as in a photo |
| Light inside wax | Built 10 Dec 2026 | A candle's shaded side glows a little, warmer, and shadows on it are softer |
| Clear coat on covers | Already so | A laminated cover is drawn as a sharp mirror (more at a slant) over matt print, which is what a clear coat layer does; a second layer changed nothing that could be seen |
| Brushed (anisotropic) shine | Not used | No prop is brushed metal; the pen clips, the magnifier's rim and the letter opener are polished |
| Glass bending what is behind it (refraction) | Built 10 Dec 2026 | Through a glass's far wall what stands behind is seen moved, little where the glass faces the eye, most towards its edges. Only where the lens's full-light picture is available (nearly every phone); elsewhere the glass tints without bending |
| Coloured shadows and caustics | Built 10 Dec 2026 | Glass casts its own colour instead of a grey shadow (the ruby bud vase a deep red one), deeper through more glass; where a bottle faces the light it gathers it into a brighter core, its shadow's edges darker, as a real bottle's shadow has |
| Bokeh shape | Built 10 Dec 2026 | The blur takes a seven-bladed aperture's shape, a little rounded, cut to a cat's eye towards the picture's corners; bright points count for more, so out-of-focus highlights open into clear discs |
| Denoiser | Built 10 Dec 2026 | In the first frames after a move, before averaging has smoothed soft shadows, their speckle is evened out with neighbouring pixels at the same distance and nearly the same brightness, so print and edges stay sharp |
| Sunbeams in the air | Tried, not used | Built and seen 10 Dec 2026: in these bright scenes the shafts did not show; the light in the air only veiled the whole picture and washed a red cover pink. Weak enough not to veil, it showed nothing |
| Book placed into a real photo (shadow catcher) | Built 10 Dec 2026 | "Your photo…" under Background: the photo stays as it is behind the book, and the table part of it takes the book's shadow, its contact shadow and the colour the cover throws on it. The photo is also made into a whole room round the book (the photo in front, a mirror copy behind, its top and bottom drawn out to ceiling and floor), so the book takes its tint, its light from round about and what a glossy cover mirrors from the photo: in a blue room the pages turn bluish. The key keeps the cream photo's direction. The photo stays on the phone, never uploaded |
| Scanned surfaces instead of drawn ones | Built 10 Dec 2026 | All from Poly Haven (CC0, no brands; owner: "Replace all your textures with polyheaven textures as well"), each with its own colour, normal (surface relief) and roughness maps: white oak for the table, exactly as scanned; rough linen for the runner, book cloth for cloth-bound covers, a painted wall for the cream and desk walls, the desks and the shelf's edge, velvet for the curtain, knitted fleece for the throw. Those whose colour the owner chose keep it and take the scan's own light and dark, relief and roughness. Poly Haven has no paper, so pages, page edges, the studio paper sweep and the cutting mat stay drawn |
| Props from Poly Haven, drawn as their files intend | Built 10 Dec 2026 | Every prop is a Poly Haven model (CC0) at its own real size, as the books are (owner: "all props and everything should be the real life size"), kept few and plain (owner: "I want simple props"): a potted aloe, a plain standing frame, a wall clock, a carved wooden elephant, a brass vase, a notepad, a pen, a magnifying glass, a croissant; about 1.6 MB in all, each fetched the first time its scene shows. Drawn as the file says (owner: "should be using the texture … how they intended"): its colour with its colour factor, normal map, roughness and metal, how much it mirrors (from its index of refraction), two-sided parts, leaves cut out. A maker's name printed on the clock face is painted out; models with red flowers or hundreds of thousands of triangles were left out |
| Natural cloth folds | Built 10 Dec 2026 | Owner: "the runner creases doesn't look natural", "too uniform". The cloth is laid unevenly before it falls: bunched more in some places than others, a few deep folds with flat cloth between, hanging a little askew; it hardly shrinks when squeezed, so extra width buckles out into folds; thick knit is too stiff to crumple into small ones |
| Cloth settled ahead of time | Built 10 Dec 2026 | Owner's choice: the fall is worked out once when the page is built (cloth.mjs) and stored with it (about 22 KB), so the page only draws the cloth instead of letting it fall on every load |
| Scenes baked once, shared by every book | Planned for the final web upload | Owner's choice, 10 Dec 2026: the room, props, cloth, their shadows and shading worked out once per scene and stored (a few MB per scene, shared by all books), so the phone draws only the book and its shadow live |
| Ray-traced stills of each book | Planned | Owner's choice, 10 Dec 2026: about three fully ray-traced pictures per book, for listings and sharing (about 4.5 GB and about 5 days on one home graphics card for 10,000 books). The live view stays as it is |
| Lower resolution while moving | Not used | Owner: "causes flickering" |
| Pre-rendered frames for the live view | Not used | Every angle of every book in every scene would take hundreds of GB to TB for 10,000 books, each frame still has to be downloaded, and zooming, reading any page and the owner's photos would be lost |
| Motion blur | Built 10 Dec 2026 | Owner's choice ("Both"). While the book or the view moves, each point smears along the way it went since the last frame, over half that way, as with a shutter open for half of each frame. The book's own points follow its turn; a moving edge smears over what stands still behind it and lets it show through. One cheap extra step, only while moving; a frame after a pause has no smear. Pages turning do not smear yet |
| Exact lens blur | Built 10 Dec 2026 | Owner's choice ("Both"). Each of the 32 frames that settle a still picture is seen from another point of the seven-bladed aperture, aimed the same way and slid back so the focused distance stays put; nearer and further things part across the frames, each partly hiding what stands behind it, as through a real lens. The aperture's share is kept small enough that the book stays sharp; the old gather adds the rest of the background blur and fills between the steps, so the look is unchanged. While moving, the gather alone. The photo backdrop is flat, so only the gather blurs it |
| Turning a lying book over | Built 10 Dec 2026 | Owner's choice ("Drag down to flip"). A shut book lying on the table rolls over about its length to show its back cover when dragged down past the lowest tilt (F on a keyboard); the same again turns it back. "Where is the price?" on a lying book turns it over too |
| Wear: scuffs, dust, fingerprints | Not used | Books for sale are new; wear would make them look second-hand |
| Full path tracing of every pixel | Not feasible | Too slow for a phone. The bounce tracer and frame averaging give most of it |

## The ray-traced stills: light and true colour (10 Dec 2026)

The stills are top views made by a path tracer from the intake's flat scans. Only the cover's colour comes from the
scan; the light, exposure, backdrop and shadows are made the same way for every book, so every still has the same light.

- **Soft light** (owner's choice, 10 Dec 2026: "Avoid harsh light. Use soft lights to reduce light reflection"): a very
  large window beyond the book's head, a broad dim scrim overhead, large white cards on both sides and a bright room.
- **Camera a little less to the side** (owner's choice, 10 Dec 2026): set off towards the spine by 0.9 of the book's
  width (was 1.15), still enough for the spine to show the book's thickness.
- **The cover in the centre, square corners** (owner's choice, 10 Dec 2026: "The book cover should always be at the
  center. Edges should always be square"): every still is framed on the cover itself (on a page view, on that page;
  on a spread, on the fold), whatever the ribbon or the book's thickness, and corners are cut square, as a trimmed book
  is. A ribbon's tail is cut to stay inside the picture. The camera is now as if far off with a long lens: near and
  far parts of the book are drawn at one scale, so the spine-side corners, which a nearby camera drew bent round the
  rounded spine, stay square, and every edge is straight. It still looks down a little from the spine's side, so the
  spine shows the book's thickness.
- **Faster, same picture**: before tracing, the tracer maps the book's highest point in every 2 mm square, then walks
  each ray square by square and looks closely only where the ray dips below that square's top; a shadow ray stops at
  the first thing it meets without refining where. A page view now takes 1–2 minutes instead of about 10; the picture
  differs from the slow one by 0.05 of a step (of 255) on average, in a handful of pixels along page edges by more.
- **Cross-polarised, as artwork is photographed**: the camera does not see the room reflected in print, laminate,
  paper or cloth, so dark inks keep their depth; foil, gilt edges, spot varnish, the ribbon and headbands keep their
  shine (as when a polarised and a plain exposure are laid together).
- **True colour, measured**: a made-up chart of the 48 cover inks used by the mockup's books, laid where a cover lies and
  rendered, then compared with the file (CIEDE2000; under 2 is not seen by most people):

| Finish | Before | After | Worst patch |
| --- | --- | --- | --- |
| Matte | 7.4 | 1.1 | 2.2 |
| Gloss | 6.6 | 1.2 | 3.2 (near-black navy) |
| Soft-touch | 9.1 | 0.8 | 1.8 |
| Uncoated | 9.8 | 0.6 | 1.8 |

  What was wrong: the light meter counted the room's glow behind the lamps too, so every still was about 30% dark (worse
  once the lamps were made larger); the room reflected in gloss lifted dark inks by up to 16 L*; the film curve bent
  mid-tones and whites; soft-touch and uncoated covers were darkened or greyed on top of a scan that already shows them;
  the laminate's own 4% loss was counted twice. Now: the meter sees the sky as the tracer does, the film leaves every
  printable colour as it is and only eases highlights brighter than white, and a fixed camera profile measured once on
  the chart (1.004, 1.022, 1.027) takes out the last 2%.

## Sources

- Blender, colour management and views: https://docs.blender.org/manual/en/dev/render/color_management/displays_views.html
- Blender AgX view transform: https://projects.blender.org/blender/blender/pulls/106355 and https://github.com/EaryChow/AgX
- Khronos PBR Neutral tone mapper: https://gamedev.net/news/khronos-pbr-neutral-tone-mapper-released-for-true-to-life-color-rendering-of-3d-objects-r2733
- model-viewer tone mapping: https://modelviewer.dev/examples/tone-mapping
- KeyShot rendering tips: https://www.yankodesign.com/2024/04/19/7-rendering-tricks-to-make-your-keyshot-renders-look-completely-photorealistic/amp/
- Photoreal rendering: https://ufo3d.com/photorealistic-rendering/
- V-Ray product rendering: https://www.chaos.com/blog/product-design-rendering-techniques-you-should-master
- Solid Edge rendering tips: https://blogs.sw.siemens.com/solidedge/seven-tips-for-better-3d-rendering/
