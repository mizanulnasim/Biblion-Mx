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
| Wear: scuffs, dust, fingerprints | Not used | Books for sale are new; wear would make them look second-hand |
| Full path tracing of every pixel | Not feasible | Too slow for a phone. The bounce tracer and frame averaging give most of it |

## Sources

- Blender, colour management and views: https://docs.blender.org/manual/en/dev/render/color_management/displays_views.html
- Blender AgX view transform: https://projects.blender.org/blender/blender/pulls/106355 and https://github.com/EaryChow/AgX
- Khronos PBR Neutral tone mapper: https://gamedev.net/news/khronos-pbr-neutral-tone-mapper-released-for-true-to-life-color-rendering-of-3d-objects-r2733
- model-viewer tone mapping: https://modelviewer.dev/examples/tone-mapping
- KeyShot rendering tips: https://www.yankodesign.com/2024/04/19/7-rendering-tricks-to-make-your-keyshot-renders-look-completely-photorealistic/amp/
- Photoreal rendering: https://ufo3d.com/photorealistic-rendering/
- V-Ray product rendering: https://www.chaos.com/blog/product-design-rendering-techniques-you-should-master
- Solid Edge rendering tips: https://blogs.sw.siemens.com/solidedge/seven-tips-for-better-3d-rendering/
