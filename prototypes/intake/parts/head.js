// A book's true colours and sizes from a phone in the shop's light box, with no colour chart and no hands on the phone.
//
// The box (owner's choices, 10 Dec 2026: "I will make a light box with two tungsten light bulbs"; "A third spine picture
// is sufficient"; "I will just place two plastic scales 90 degree from each other. You should be able to figure out
// the dimensions of the book"; "not always the books will be in the corner of the scales"; "Make the intake as simple as
// possible. but the results should be extremely accurate"): a bulb on each side shining in at about 45° through a
// diffuser; the inside black but for a plain grey board on the floor with two rulers taped to it at 90°; the phone lying
// on the top, looking straight down through a hole. Each book is put down anywhere in view, roughly upright: back cover
// up, then front cover up, then stood on its fore-edge with the spine up.
//
// The board is the reference. It is in every picture, never changes and is lit by the same bulbs, so each picture is
// divided by a picture of the empty box: that cancels at once the bulbs' colour and unevenness, the lens's darker
// corners and the camera's own colour settings, and leaves the book's colour in units of the board's. The bare board
// round the book says how much brighter or redder the bulbs are just then than at set-up (tungsten follows the mains
// voltage). A cover lies higher than the board by the book's thickness, and a standing spine by the book's width, where
// the light is stronger: set-up pictures of the board raised to a few heights give the light at any height.
// The rulers are for set-up only: their millimetre marks give the board's plane in the picture, and how much larger the
// raised board looks, how high each set-up height is. Something higher is nearer the lens and looks larger; a book,
// whose height is seen once lying (near the board) and once standing (its spine as high as the book is wide), says how
// far the lens is. From these the book's width, height and thickness follow, wherever it lies.
// For each picture the phone takes three frames at exposures 1/4, 1/2 and 1 of t, with exposure and white balance
// locked. t is set from a first look: the brightest 3% of the picture at 0.8 of full, but never so long that the
// brightest 0.1% passes 0.8 in the darkest frame. The frames give the phone's tone curve, so every frame can be turned
// back into true amounts of light.
// Learnt once, from the set-up and the first books: the tone curve (from all their frames together), the lens's
// distance, and the board's colour against the white patch. Every picture has its haze taken off first, as the light
// trap shows it. Colours come out against the white patch (1 is the patch's white).
// Glare (a bulb shining back from the book) is taken away by computation (owner, 10 Dec 2026: "If some glares are
// present, you should be able to remove that through your computation"): a small glint from the one photo; a larger
// one by asking for the book to be slid along, saying which way and how far (owner's choice, 10 Dec 2026: "If glare is
// detected, the camera should ask to reposition"), and putting the two photos together.
//
// Pictures are { w, h, d: Float32Array(w * h * 3) }, values 0..1. A capture is { on: [frame t/4, frame t/2, frame t],
// t }.

