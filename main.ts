// Draw the Cutest Puppy — make.fun entry
// A fluffy Pembroke Welsh Corgi puppy doing a full back-leg "sploot" in a
// sun-dappled meadow, with a bright white heart-shaped patch on its rump.
// Pure Node.js, zero dependencies: a tiny software rasterizer writes a PNG
// (built-in zlib deflate + hand-rolled CRC32) to /output/entry.png.
//
// Run: node main.ts
import * as fs from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";

const W = 1024;
const H = 1024;

// ---------------------------------------------------------------------------
// Deterministic RNG (mulberry32) so the picture is identical on every run.
// ---------------------------------------------------------------------------
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20261206);

// ---------------------------------------------------------------------------
// Canvas: RGBA buffer + alpha-blend helpers.
// ---------------------------------------------------------------------------
const buf = new Uint8ClampedArray(W * H * 4);

type RGBA = [number, number, number, number]; // r,g,b, alpha 0..1

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}
function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
function smoothstep(a: number, b: number, x: number): number {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

function blendPixel(x: number, y: number, c: RGBA): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 4;
  const a = c[3];
  if (a <= 0) return;
  if (a >= 1) {
    buf[i] = c[0];
    buf[i + 1] = c[1];
    buf[i + 2] = c[2];
    buf[i + 3] = 255;
    return;
  }
  const inv = 1 - a;
  buf[i] = c[0] * a + buf[i] * inv;
  buf[i + 1] = c[1] * a + buf[i + 1] * inv;
  buf[i + 2] = c[2] * a + buf[i + 2] * inv;
  buf[i + 3] = 255;
}

// Soft-edged filled ellipse. `feather` is the edge width in pixels.
function ellipse(cx: number, cy: number, rx: number, ry: number, c: RGBA, feather = 2): void {
  const x0 = Math.max(0, Math.floor(cx - rx - feather));
  const x1 = Math.min(W - 1, Math.ceil(cx + rx + feather));
  const y0 = Math.max(0, Math.floor(cy - ry - feather));
  const y1 = Math.min(H - 1, Math.ceil(cy + ry + feather));
  for (let y = y0; y <= y1; y++) {
    const dy = (y - cy) / ry;
    for (let x = x0; x <= x1; x++) {
      const dx = (x - cx) / rx;
      const d = dx * dx + dy * dy;
      if (d > 1.3) continue;
      // Coverage falls off smoothly just outside the rim.
      const cov = clamp((1.15 - d) / 0.15, 0, 1);
      if (cov <= 0) continue;
      blendPixel(x, y, [c[0], c[1], c[2], c[3] * cov]);
    }
  }
}

function circle(cx: number, cy: number, r: number, c: RGBA, feather = 2): void {
  ellipse(cx, cy, r, r, c, feather);
}

// Point-in-polygon test.
function pointInPoly(x: number, y: number, pts: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

// Filled polygon with 2x2 supersampling for a soft edge.
function polygon(pts: [number, number][], c: RGBA): void {
  let minX = Infinity,
    maxX = -Infinity,
    minY = Infinity,
    maxY = -Infinity;
  for (const [x, y] of pts) {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  const x0 = Math.max(0, Math.floor(minX));
  const x1 = Math.min(W - 1, Math.ceil(maxX));
  const y0 = Math.max(0, Math.floor(minY));
  const y1 = Math.min(H - 1, Math.ceil(maxY));
  const offs = [0.25, 0.75];
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      let hits = 0;
      for (const oy of offs) {
        for (const ox of offs) {
          if (pointInPoly(x + ox, y + oy, pts)) hits++;
        }
      }
      if (hits > 0) blendPixel(x, y, [c[0], c[1], c[2], c[3] * (hits / 4)]);
    }
  }
}

// Thick line drawn as a chain of soft circles.
function thickLine(x0: number, y0: number, x1: number, y1: number, w: number, c: RGBA): void {
  const dist = Math.hypot(x1 - x0, y1 - y0);
  const steps = Math.max(1, Math.ceil(dist / (w * 0.4)));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    circle(lerp(x0, x1, t), lerp(y0, y1, t), w / 2, c, 1.5);
  }
}

// Heart shape: two circles + a triangle, the hero patch on the rump.
function heart(cx: number, cy: number, s: number, c: RGBA): void {
  circle(cx - 0.36 * s, cy - 0.28 * s, 0.42 * s, c);
  circle(cx + 0.36 * s, cy - 0.28 * s, 0.42 * s, c);
  polygon(
    [
      [cx - 0.76 * s, cy - 0.12 * s],
      [cx + 0.76 * s, cy - 0.12 * s],
      [cx, cy + 0.82 * s],
    ],
    c
  );
}

// A single daisy: white petals around a sunny yellow centre.
function daisy(cx: number, cy: number, r: number, alpha = 1): void {
  const petals = 8;
  for (let i = 0; i < petals; i++) {
    const a = (i / petals) * Math.PI * 2;
    const px = cx + Math.cos(a) * r * 0.62;
    const py = cy + Math.sin(a) * r * 0.62;
    ellipse(px, py, r * 0.52, r * 0.30, [255, 255, 255, 0.95 * alpha], 2);
  }
  circle(cx, cy, r * 0.42, [255, 196, 66, alpha], 2);
  circle(cx - r * 0.1, cy - r * 0.1, r * 0.16, [255, 224, 140, alpha], 1.5);
}

// Tiny four-point sparkle.
function sparkle(cx: number, cy: number, s: number, c: RGBA): void {
  polygon(
    [
      [cx, cy - s],
      [cx + s * 0.22, cy - s * 0.22],
      [cx + s, cy],
      [cx + s * 0.22, cy + s * 0.22],
      [cx, cy + s],
      [cx - s * 0.22, cy + s * 0.22],
      [cx - s, cy],
      [cx - s * 0.22, cy - s * 0.22],
    ],
    c
  );
}

// ---------------------------------------------------------------------------
// Palette
// ---------------------------------------------------------------------------
const SKY_TOP: RGBA = [255, 214, 140, 1];
const SKY_BOT: RGBA = [255, 240, 200, 1];
const GRASS_FAR: RGBA = [168, 205, 130, 1];
const GRASS_NEAR: RGBA = [110, 168, 92, 1];
const GRASS_DARK: RGBA = [84, 140, 72, 1];
const GOLD: RGBA = [232, 169, 79, 1]; // corgi honey-gold fur
const GOLD_DARK: RGBA = [206, 138, 52, 1];
const GOLD_LIGHT: RGBA = [246, 198, 120, 1];
const CREAM: RGBA = [255, 246, 230, 1];
const WHITE: RGBA = [255, 255, 255, 1];
const NOSE: RGBA = [74, 46, 30, 1];
const EYE: RGBA = [43, 26, 18, 1];
const TONGUE: RGBA = [255, 159, 176, 1];
const TONGUE_DARK: RGBA = [240, 120, 145, 1];
const PAD: RGBA = [247, 143, 168, 1];
const BLUSH: RGBA = [255, 179, 193, 0.55];
const LAV_SHADOW: RGBA = [186, 168, 214, 1];

// ---------------------------------------------------------------------------
// 1. Golden-hour sky + sun glow
// ---------------------------------------------------------------------------
for (let y = 0; y < H; y++) {
  const t = y / H;
  const r = lerp(SKY_TOP[0], SKY_BOT[0], t);
  const g = lerp(SKY_TOP[1], SKY_BOT[1], t);
  const b = lerp(SKY_TOP[2], SKY_BOT[2], t);
  for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4;
    buf[i] = r;
    buf[i + 1] = g;
    buf[i + 2] = b;
    buf[i + 3] = 255;
  }
}
// Sun glow, top right.
for (let y = 0; y < 560; y++) {
  for (let x = 420; x < W; x++) {
    const d = Math.hypot(x - 830, y - 130) / 420;
    if (d >= 1) continue;
    const glow = (1 - d) * (1 - d) * 0.5;
    blendPixel(x, y, [255, 250, 220, glow]);
  }
}
// Sun disc.
circle(830, 130, 62, [255, 246, 205, 1]);
circle(830, 130, 46, [255, 252, 230, 1]);
// Soft clouds.
ellipse(210, 150, 130, 34, [255, 252, 244, 0.9]);
ellipse(300, 132, 90, 28, [255, 252, 244, 0.9]);
ellipse(640, 90, 100, 26, [255, 250, 240, 0.75]);
ellipse(120, 300, 90, 24, [255, 250, 238, 0.6]);

// ---------------------------------------------------------------------------
// 2. Meadow: rolling hills + grass gradient
// ---------------------------------------------------------------------------
// Far hill.
ellipse(512, 620, 720, 210, GRASS_FAR);
// Grass field.
for (let y = 470; y < H; y++) {
  const t = (y - 470) / (H - 470);
  const r = lerp(GRASS_FAR[0], GRASS_NEAR[0], t);
  const g = lerp(GRASS_FAR[1], GRASS_NEAR[1], t);
  const b = lerp(GRASS_FAR[2], GRASS_NEAR[2], t);
  for (let x = 0; x < W; x++) {
    // Gentle rolling top edge of the field.
    const edge = 470 + Math.sin(x * 0.006) * 14 + Math.sin(x * 0.017) * 6;
    if (y < edge) continue;
    const i = (y * W + x) * 4;
    buf[i] = r;
    buf[i + 1] = g;
    buf[i + 2] = b;
    buf[i + 3] = 255;
  }
}
// Lavender-tinted soft shadows in the grass.
ellipse(180, 880, 260, 60, [LAV_SHADOW[0], LAV_SHADOW[1], LAV_SHADOW[2], 0.16]);
ellipse(880, 930, 240, 55, [LAV_SHADOW[0], LAV_SHADOW[1], LAV_SHADOW[2], 0.14]);

// Grass blades, denser toward the bottom.
for (let i = 0; i < 900; i++) {
  const x = rand() * W;
  const y = 520 + rand() * rand() * 500;
  const h = 8 + rand() * 16;
  const lean = (rand() - 0.5) * 10;
  const shade = rand();
  const col: RGBA =
    shade < 0.5 ? [96, 152, 80, 0.8] : shade < 0.85 ? [126, 180, 102, 0.8] : [150, 200, 120, 0.8];
  thickLine(x, y, x + lean, y - h, 2.2, col);
}

// Scattered small daisies across the meadow.
const daisySpots: [number, number, number][] = [];
for (let i = 0; i < 26; i++) {
  const x = 40 + rand() * (W - 80);
  const y = 560 + rand() * 420;
  const r = 7 + rand() * 9;
  daisySpots.push([x, y, r]);
}
for (const [x, y, r] of daisySpots) daisy(x, y, r, 0.95);

// ---------------------------------------------------------------------------
// 3. Soft ground shadow under the puppy
// ---------------------------------------------------------------------------
ellipse(560, 800, 360, 52, [60, 60, 40, 0.28]);
ellipse(560, 800, 300, 38, [60, 60, 40, 0.22]);

// ---------------------------------------------------------------------------
// 4. The corgi — sploot pose, three-quarter view.
//    Head left, turned back to camera; rump right; hind legs stretched out.
// ---------------------------------------------------------------------------

// --- Hind legs stretched out behind (the sploot) ---
// Upper leg, right side.
polygon(
  [
    [700, 640],
    [880, 660],
    [930, 700],
    [860, 730],
    [690, 720],
  ],
  GOLD
);
polygon(
  [
    [720, 690],
    [880, 700],
    [905, 722],
    [840, 742],
    [710, 725],
  ],
  CREAM
);
// Lower leg, left side (slightly behind).
polygon(
  [
    [690, 700],
    [850, 740],
    [895, 772],
    [830, 800],
    [680, 770],
  ],
  GOLD_DARK
);
// Pink paw pads at the ends of the stretched legs.
ellipse(918, 700, 26, 18, CREAM);
ellipse(912, 692, 7, 9, PAD);
ellipse(926, 690, 7, 9, PAD);
ellipse(919, 704, 7, 9, PAD);
ellipse(886, 782, 24, 16, CREAM);
ellipse(880, 776, 6, 8, PAD);
ellipse(892, 774, 6, 8, PAD);
ellipse(886, 786, 6, 8, PAD);

// --- Body: long fluffy loaf, belly flat on the grass ---
ellipse(560, 660, 260, 128, GOLD);
ellipse(560, 700, 240, 92, CREAM); // cream belly
ellipse(560, 620, 250, 88, GOLD_LIGHT); // sunlit back
// Fluff tufts along the back.
for (let i = 0; i < 26; i++) {
  const t = i / 25;
  const x = 330 + t * 460;
  const y = 560 - Math.sin(t * Math.PI) * 55 + (rand() - 0.5) * 10;
  ellipse(x, y, 12 + rand() * 10, 8 + rand() * 6, GOLD_LIGHT, 3);
}

// --- Rump: big round fluffy mound on the right ---
circle(742, 600, 148, GOLD);
circle(742, 588, 132, GOLD_LIGHT);
// A few soft fluff tufts around the rump, irregular so they read as fur.
for (let i = 0; i < 16; i++) {
  const a = (i / 16) * Math.PI * 2 + rand() * 0.3;
  const x = 742 + Math.cos(a) * 144;
  const y = 600 + Math.sin(a) * 144;
  ellipse(x, y, 16 + rand() * 14, 11 + rand() * 8, i % 2 ? GOLD : GOLD_LIGHT, 4);
}
// Tiny tail nub.
circle(880, 520, 26, GOLD_LIGHT);
circle(884, 514, 18, CREAM);

// --- THE HEART PATCH: bright white heart centred on the rump ---
// Soft pink halo so it pops even at thumbnail size.
heart(742, 596, 66, [255, 214, 224, 0.9]);
heart(742, 596, 58, WHITE);
sparkle(700, 540, 10, [255, 255, 255, 0.95]);
sparkle(792, 648, 8, [255, 255, 255, 0.9]);

// --- Front paws tucked under the chest ---
ellipse(330, 742, 52, 30, CREAM);
ellipse(330, 734, 12, 14, PAD);
ellipse(346, 730, 10, 12, PAD);
ellipse(318, 748, 10, 12, PAD);
ellipse(448, 752, 52, 30, CREAM);
ellipse(448, 744, 12, 14, PAD);
ellipse(464, 740, 10, 12, PAD);
ellipse(436, 758, 10, 12, PAD);

// ---------------------------------------------------------------------------
// 5. Head — oversized, round, turned back toward the camera, tilted.
// ---------------------------------------------------------------------------
// Floppy ears behind the head (one up, one flopped sideways = the tilt).
polygon(
  [
    [300, 330],
    [262, 210],
    [330, 236],
    [368, 320],
  ],
  GOLD
);
polygon(
  [
    [302, 308],
    [282, 238],
    [322, 254],
    [346, 306],
  ],
  [255, 214, 190, 1]
);
polygon(
  [
    [520, 300],
    [600, 240],
    [620, 330],
    [556, 360],
  ],
  GOLD
);
polygon(
  [
    [536, 312],
    [592, 268],
    [600, 322],
    [552, 342],
  ],
  [255, 214, 190, 1]
);

// Head base: big round fluffy face.
ellipse(420, 430, 196, 178, GOLD);
ellipse(420, 452, 178, 152, CREAM); // cream face mask
// Forehead blaze: a cream stripe down the middle.
ellipse(420, 330, 52, 72, CREAM);

// --- Eyes: huge, glossy, slightly different heights (head tilt) ---
function eye(cx: number, cy: number, rx: number, ry: number): void {
  ellipse(cx, cy, rx + 6, ry + 6, [255, 255, 255, 0.9]); // eye rim light
  ellipse(cx, cy, rx, ry, EYE);
  circle(cx - rx * 0.32, cy - ry * 0.34, rx * 0.38, WHITE); // big highlight
  circle(cx + rx * 0.3, cy + ry * 0.3, rx * 0.16, [255, 255, 255, 0.85]); // small highlight
  // Tiny amber ring under the highlight for life.
  ellipse(cx, cy + ry * 0.45, rx * 0.55, ry * 0.28, [120, 82, 40, 0.5]);
}
eye(348, 408, 36, 42);
eye(492, 396, 36, 42);
// Happy eyebrow arcs.
thickLine(312, 352, 348, 340, 7, GOLD_DARK);
thickLine(456, 340, 494, 330, 7, GOLD_DARK);
// Blush cheeks.
ellipse(296, 496, 34, 20, BLUSH);
ellipse(548, 484, 34, 20, BLUSH);

// --- Muzzle, nose, mouth, tongue blep ---
ellipse(420, 520, 92, 62, [255, 250, 238, 1]); // muzzle
// Nose: big soft rounded triangle, clearly a puppy nose.
polygon(
  [
    [384, 478],
    [456, 478],
    [420, 522],
  ],
  NOSE
);
circle(386, 480, 18, NOSE);
circle(454, 480, 18, NOSE);
circle(420, 518, 18, NOSE);
ellipse(406, 488, 12, 6, [255, 255, 255, 0.55]); // nose shine
// Mouth: gentle smile curving to the blep side.
thickLine(420, 520, 392, 542, 5, NOSE);
thickLine(420, 520, 452, 544, 5, NOSE);
// Tongue "blep": a little round pink tongue sticking out to the side.
ellipse(468, 562, 24, 30, TONGUE);
circle(452, 542, 16, TONGUE);
ellipse(468, 568, 12, 8, TONGUE_DARK); // tongue centre line shadow

// ---------------------------------------------------------------------------
// 6. Foreground: big soft-focus daisies + sparkles + a butterfly
// ---------------------------------------------------------------------------
// Bottom-left foreground daisy (soft, large).
daisy(120, 940, 52, 0.95);
daisy(88, 980, 34, 0.9);
// Bottom-right foreground daisy.
daisy(920, 950, 46, 0.95);
daisy(962, 990, 30, 0.9);
// Golden sparkles drifting in the light.
sparkle(180, 420, 12, [255, 244, 190, 0.9]);
sparkle(880, 380, 10, [255, 244, 190, 0.9]);
sparkle(640, 240, 9, [255, 255, 255, 0.9]);
sparkle(120, 620, 8, [255, 244, 190, 0.8]);
sparkle(940, 560, 9, [255, 255, 255, 0.85]);

// Butterfly, top-left — a small friend for the puppy.
function butterfly(cx: number, cy: number, s: number): void {
  ellipse(cx - 14 * s, cy - 8 * s, 16 * s, 12 * s, [186, 140, 220, 0.95]);
  ellipse(cx + 14 * s, cy - 8 * s, 16 * s, 12 * s, [186, 140, 220, 0.95]);
  ellipse(cx - 12 * s, cy + 10 * s, 12 * s, 9 * s, [214, 168, 240, 0.95]);
  ellipse(cx + 12 * s, cy + 10 * s, 12 * s, 9 * s, [214, 168, 240, 0.95]);
  ellipse(cx, cy, 4 * s, 12 * s, [74, 46, 30, 1]);
  circle(cx - 8 * s, cy - 6 * s, 3 * s, WHITE);
  circle(cx + 8 * s, cy - 6 * s, 3 * s, WHITE);
}
butterfly(150, 250, 1.1);

// ---------------------------------------------------------------------------
// 7. Warm golden-hour vignette
// ---------------------------------------------------------------------------
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const dx = (x - W / 2) / (W / 2);
    const dy = (y - H / 2) / (H / 2);
    const d = Math.sqrt(dx * dx + dy * dy);
    const vig = smoothstep(0.85, 1.45, d) * 0.16;
    if (vig > 0) blendPixel(x, y, [120, 70, 20, vig]);
  }
}

// ---------------------------------------------------------------------------
// PNG encoder: signature + IHDR + IDAT (zlib deflate, filter 0) + IEND.
// ---------------------------------------------------------------------------
const CRC_TABLE = new Int32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c;
}
function crc32(data: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(8 + data.length + 4);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, "ascii"), data])), 8 + data.length);
  return out;
}

function writePng(): void {
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0; // filter: none
    for (let x = 0; x < W; x++) {
      const si = (y * W + x) * 4;
      const di = y * (1 + W * 3) + 1 + x * 3;
      raw[di] = buf[si];
      raw[di + 1] = buf[si + 1];
      raw[di + 2] = buf[si + 2];
    }
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type: RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
  fs.mkdirSync("/output", { recursive: true });
  fs.writeFileSync("/output/entry.png", png);
  console.log(`Wrote /output/entry.png (${png.length} bytes, ${W}x${H})`);
}

writePng();
