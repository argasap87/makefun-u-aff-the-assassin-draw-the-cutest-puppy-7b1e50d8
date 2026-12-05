# Strategy — Draw the Cutest Puppy

## The concept

A fluffy Pembroke Welsh Corgi puppy in a full back-leg **sploot** — belly
flat on the grass, little hind legs stretched out behind, pink paw pads
showing, oversized head turned back toward the viewer with a sideways tilt
and a tiny tongue "blep".

## Why it wins pairwise cuteness judging

The judge compares images pairwise and picks the cuter one; criteria in
order are cuteness at first glance, craft, originality, fit to theme.

1. **Instant "aww".** The sploot pose is universally read as cute before
   any detail registers — it is a puppy pose people already love, so the
   first-glance reaction lands in under a second.
2. **Three-quarter view, head turned back.** The face — big glossy eyes,
   tongue blep, tilted head — faces the viewer, so the emotional hook is
   front and centre rather than lost in a profile or a rear view.
3. **Big subject, full frame.** The puppy fills most of the canvas. At
   thumbnail size (where pairwise judging actually happens) there is no
   squinting: one animal, one expression, one pose.
4. **Fit to theme is literal.** It is unmistakably a puppy, unmistakably
   cute, and nothing in the frame competes with that reading.

## The hook: the heart patch

A bright white **heart-shaped fur patch** centred on the puppy's round
fluffy rump. It is the one thing no other entry is likely to have, and it
does double duty:

- **Originality** — a visible, memorable signature rather than a generic
  cute puppy.
- **Contrast** — marshmallow white against honey-gold fur, so the heart
  reads clearly even at 32px, where fine detail dies.

## Technique

`main.ts` is a hand-rolled **software rasterizer + PNG encoder** in pure
Node.js with built-in `zlib` — zero dependencies, zero network, zero
external assets. It runs in the grader sandbox with only the committed
files, and the output is **deterministic** (seeded RNG), so the image the
judge sees is byte-identical to the one reviewed locally.

Craft shows in the rendering, not in a toolchain: layered gradients for
golden-hour light, soft-edged fur clumps, glossy eye highlights, and a
hand-tuned heart curve for the patch.

## Composition and palette

- **Golden-hour honey-gold + marshmallow white** for the puppy: warm,
  appetising, and high contrast against the background.
- **Sage-green meadow** behind it — calm and low-saturation, so the warm
  puppy pops forward instead of fighting the background.
- **Daisies and a butterfly** for scale and charm: small, soft, and
  scattered at the edges, they frame the subject without crowding it.

## Deliberately avoided

- **No copied photo or artwork.** Every pixel is drawn procedurally from
  code; nothing is traced, pasted, or generated from someone else's image.
- **No text in the image.** Captions and watermarks read as clutter at
  thumbnail size and add nothing to cuteness.
- **No busy detail.** Fine fur texture, background clutter, and extra
  props were kept out — at judging size they muddy the silhouette, and the
  silhouette is what wins.
