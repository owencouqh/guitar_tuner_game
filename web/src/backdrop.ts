// The room behind the game: a small wooden guitar studio with a large window
// onto a garden. Drawn in code, once, then reused every frame.

type Rect = (colour: string, x: number, y: number, w: number, h: number) => void;
type Random = () => number;

const SKIRTING = 168; // where the wall meets the floor
const WIN = { x: 82, y: 16, w: 256, h: 122 };

const LEAF = ["#1f4a33", "#2f6b3f", "#4a8a48", "#78ad55"];
const INDOOR = ["#163a2c", "#235a3a", "#3a8050", "#62a862"];
const TERRACOTTA = ["#7d3a26", "#b25c38", "#cf7d50"];

export function paintStudio(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d");
  if (!g) throw new Error("Canvas 2D is not available");
  const rect: Rect = (colour, x, y, rw, rh) => {
    g.fillStyle = colour;
    g.fillRect(Math.round(x), Math.round(y), Math.round(rw), Math.round(rh));
  };
  // Fixed seed, so the room looks the same on every visit.
  let seed = 7;
  const random: Random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };

  walls(rect, random, w);
  g.save();
  g.beginPath();
  g.rect(WIN.x, WIN.y, WIN.w, WIN.h);
  g.clip();
  garden(rect, random);
  g.restore();
  windowFrame(rect);
  floor(rect, random, w, h);
  wallGuitar(rect, 24, 40, "#8a3f22", "#b9602f");
  wallGuitar(rect, 56, 40, "#a8722c", "#d8a650");
  shelf(rect, random, 350, 62);
  shelf(rect, random, 350, 104);
  workbench(rect, random);
  amp(rect, 358, 140);

  // Indoor plants: hanging, on the sill, and in big floor pots.
  hanging(rect, random, 112, 30);
  hanging(rect, random, 308, 38);
  for (const x of [96, 122, 298, 324]) potted(rect, random, x, WIN.y + WIN.h + 1, 11, 9);
  potted(rect, random, 12, 194, 24, 34);
  potted(rect, random, 406, 200, 26, 40);
  potted(rect, random, 372, 139, 12, 10);
  return c;
}

/** A round clump of leaves, darker below and lighter towards the upper left. */
function clump(rect: Rect, random: Random, cx: number, cy: number, r: number, shades = LEAF): void {
  for (let i = 0; i < r * r * 1.3; i++) {
    const a = random() * Math.PI * 2;
    const d = Math.sqrt(random()) * r;
    const x = Math.cos(a) * d;
    const y = Math.sin(a) * d * 0.8;
    const light = (-x - y * 1.5) / r + random() * 1.1;
    rect(shades[light > 1.1 ? 3 : light > 0.45 ? 2 : light > -0.3 ? 1 : 0], cx + x, cy + y, 2, 2);
  }
}

function walls(rect: Rect, random: Random, w: number): void {
  // Vertical boards with grain and the odd knot.
  const boards = ["#6f4428", "#77492b", "#694026", "#7c4e2e"];
  for (let x = 0, n = 0; x < w; x += 14, n++) {
    rect(boards[n % 4], x, 0, 14, SKIRTING);
    rect("#4b2c1b", x, 0, 1, SKIRTING);
    rect("#8d5b37", x + 1, 0, 1, SKIRTING);
    for (let i = 0; i < 9; i++) rect("#5f3922", x + 3 + random() * 9, random() * 160, 1, 5 + random() * 16);
    if (n % 3 === 1) rect("#4b2c1b", x + 6, 20 + random() * 130, 3, 2);
  }
  // Ceiling beam.
  rect("#4a2b1a", 0, 0, w, 8);
  rect("#6b4027", 0, 1, w, 2);
  // Panelling below the window, then the skirting board.
  rect("#4f2f1d", 0, 146, w, SKIRTING - 146);
  for (let x = 4; x < w; x += 42) {
    rect("#3c2215", x, 150, 34, 12);
    rect("#5a3722", x + 1, 151, 32, 10);
  }
  rect("#8d5b37", 0, 146, w, 2);
  rect("#6b4027", 0, SKIRTING - 4, w, 4);
}

function garden(rect: Rect, random: Random): void {
  const { x: wx, y: wy, w: ww, h: wh } = WIN;
  // Late afternoon sky, dithered from blue down to peach.
  const sky = ["#7fb0c4", "#94bfc6", "#b3ccbf", "#d3d4b2", "#ead7a6"];
  sky.forEach((colour, i) => {
    rect(colour, wx, wy + i * 13, ww, 13);
    if (i > 0) for (let x = wx; x < wx + ww; x += 2) rect(colour, x + (i % 2), wy + i * 13 - 2, 1, 1);
  });
  for (const [x, y, w] of [[150, 30, 28], [158, 27, 14], [236, 40, 36], [244, 37, 16]]) rect("#e8ead6", x, y, w, 3);
  // Far hills, then trees.
  for (let x = wx; x < wx + ww; x++) {
    const y = 66 + Math.sin(x / 26) * 5 + Math.sin(x / 11) * 2;
    rect("#7fa08a", x, y, 1, 60);
  }
  for (let x = wx - 5; x < wx + ww + 10; x += 12) clump(rect, random, x, 80 + random() * 6, 10, ["#37604a", "#477558", "#5a8862", "#71996a"]);
  for (const [x, y, r] of [[96, 58, 24], [324, 56, 26]]) {
    rect("#4d3322", x - 2, y + 8, 5, 56);
    clump(rect, random, x - 8, y + 4, r * 0.7);
    clump(rect, random, x + 9, y + 6, r * 0.7);
    clump(rect, random, x, y - 6, r * 0.75);
  }
  // Lawn with a path winding up to it.
  rect("#5b8d4a", wx, 92, ww, wh);
  for (let i = 0; i < 420; i++) rect(i % 2 ? "#4c7c42" : "#70a256", wx + random() * ww, 93 + random() * 45, 2, 1);
  for (let y = 92; y < wy + wh; y++) {
    const d = y - 92;
    rect("#c5ad82", 210 + Math.sin(d / 12) * 14 - d * 0.22, y, 4 + d * 0.5, 1);
  }
  // Flower beds either side.
  for (const x of [92, 108, 126, 144, 160, 258, 276, 294, 312, 330]) clump(rect, random, x, 124 + random() * 8, 11);
  const petals = ["#e8738c", "#f4c95d", "#f2ead8", "#b58bd6", "#e2553f"];
  for (let i = 0; i < 90; i++) {
    const x = random() < 0.5 ? 84 + random() * 84 : 252 + random() * 84;
    const y = 113 + random() * 22;
    rect(petals[i % petals.length], x, y, 2, 2);
  }
}

function windowFrame(rect: Rect): void {
  const { x, y, w, h } = WIN;
  const bar = (bx: number, by: number, bw: number, bh: number): void => {
    rect("#3c2215", bx, by, bw, bh);
    rect("#8d5b37", bx + 1, by + 1, Math.max(1, bw - 2), Math.max(1, bh - 2));
  };
  bar(x - 6, y - 6, w + 12, 7);
  bar(x - 6, y, 7, h);
  bar(x + w - 1, y, 7, h);
  for (const t of [0.25, 0.5, 0.75]) bar(x + w * t - 2, y, 4, h);
  bar(x, y + 34, w, 4);
  // Sill.
  bar(x - 12, y + h, w + 24, 7);
  rect("#b37a4a", x - 11, y + h + 1, w + 22, 1);
}

function floor(rect: Rect, random: Random, w: number, h: number): void {
  const boards = ["#80502f", "#885633", "#784a2b"];
  let n = 0;
  // Boards get deeper towards the viewer.
  for (let y = SKIRTING, depth = 5; y < h; y += depth, depth += 2, n++) {
    rect(boards[n % 3], 0, y, w, depth);
    rect("#55331f", 0, y, w, 1);
    for (let x = (n * 53) % 70; x < w; x += 78) rect("#55331f", x, y, 1, depth);
    for (let i = 0; i < 22; i++) rect("#6d4226", random() * w, y + 2 + random() * (depth - 3), 6 + random() * 14, 1);
  }
  // Light from the window, dithered across the boards.
  for (let y = SKIRTING + 2; y < h; y++) {
    for (let x = 100 - (y - SKIRTING); x < 320 + (y - SKIRTING); x++) {
      if ((x + y) % 2 === 0 && (x + (y - SKIRTING)) % 60 > 8) rect("#a56c3f", x, y, 1, 1);
    }
  }
  // Woven rug.
  for (let y = 186; y < 222; y++) {
    const half = Math.round(150 * Math.sqrt(1 - ((y - 204) / 19) ** 2));
    const edge = y < 189 || y > 218;
    rect("#4a1f25", 210 - half, y, half * 2, 1);
    if (!edge) rect("#74303a", 210 - half + 5, y, half * 2 - 10, 1);
    if (!edge && half > 30) rect("#c79a5b", 210 - half + 9, y, 2, 1);
    if (!edge && half > 30) rect("#c79a5b", 210 + half - 11, y, 2, 1);
  }
}

function wallGuitar(rect: Rect, x: number, y: number, dark: string, light: string): void {
  rect("#2b1810", x - 1, y - 5, 3, 3); // hook
  rect("#3a2015", x - 3, y - 2, 7, 10);
  rect("#d8d2c0", x - 5, y, 2, 1);
  rect("#d8d2c0", x + 4, y, 2, 1);
  rect("#d8d2c0", x - 5, y + 4, 2, 1);
  rect("#d8d2c0", x + 4, y + 4, 2, 1);
  rect("#2c1a12", x - 1, y + 8, 3, 34);
  const disc = (cy: number, r: number, colour: string): void => {
    for (let d = -r; d <= r; d++) {
      const half = Math.round(Math.sqrt(r * r - d * d));
      rect(colour, x - half, cy + d, half * 2 + 1, 1);
    }
  };
  for (const [grow, colour] of [[1, "#2b1810"], [0, dark], [-2, light]] as const) {
    disc(y + 44, 8 + grow, colour);
    disc(y + 60, 11 + grow, colour);
  }
  disc(y + 51, 4, "#1c100b");
  rect("#33160f", x - 5, y + 63, 11, 2);
  rect("#d9d4c6", x, y + 8, 1, 55);
}

function shelf(rect: Rect, random: Random, x: number, y: number): void {
  rect("#3c2215", x, y, 60, 4);
  rect("#a06c40", x, y, 60, 1);
  rect("#3c2215", x + 5, y + 4, 2, 5);
  rect("#3c2215", x + 53, y + 4, 2, 5);
  const spines = ["#8c3b36", "#3f6470", "#c2954f", "#556b3f", "#6b4a6e"];
  for (let i = 0, bx = x + 4; i < 7; i++) {
    const tall = 11 + Math.floor(random() * 6);
    const wide = 3 + Math.floor(random() * 2);
    rect(spines[i % spines.length], bx, y - tall, wide, tall);
    rect("#e0c48c", bx, y - tall + 3, wide, 1);
    bx += wide + 1;
  }
  potted(rect, random, x + 48, y, 10, 10);
  // A vine trailing off the end.
  for (let i = 0; i < 20; i++) rect(INDOOR[1 + (i % 3)], x + 54 + Math.sin(i / 3) * 2, y - 4 + i, 2, 2);
}

function workbench(rect: Rect, random: Random): void {
  rect("#3c2215", 20, 141, 54, 5);
  rect("#b37a4a", 20, 141, 54, 2);
  rect("#4a2b1a", 24, 146, 5, 38);
  rect("#4a2b1a", 65, 146, 5, 38);
  rect("#5f3922", 29, 148, 36, 10);
  rect("#d0a85c", 45, 152, 4, 2);
  // A lamp, a pot of brushes and a small plant.
  rect("#2f3a3a", 27, 140, 10, 1);
  rect("#2f3a3a", 31, 124, 2, 16);
  rect("#d9a441", 27, 118, 10, 6);
  rect("#ffe9a8", 28, 124, 8, 1);
  rect("#5c7480", 44, 134, 6, 7);
  for (const [x, y] of [[44, 128], [46, 126], [48, 129]]) rect("#e0c48c", x, y, 1, 7);
  potted(rect, random, 63, 141, 10, 9);
}

function amp(rect: Rect, x: number, y: number): void {
  rect("#2a1a14", x, y, 34, 44);
  rect("#6b4027", x + 1, y + 1, 32, 42);
  rect("#d9c79a", x + 3, y + 3, 28, 6);
  for (let i = 0; i < 5; i++) rect("#2a1a14", x + 6 + i * 5, y + 5, 2, 2);
  rect("#8c7350", x + 3, y + 11, 28, 29);
  for (let cy = 0; cy < 29; cy++) for (let cx = cy % 2; cx < 28; cx += 2) rect("#6f5a3e", x + 3 + cx, y + 11 + cy, 1, 1);
}

/** A terracotta pot standing on `base`, with a plant `tall` pixels high. */
function potted(rect: Rect, random: Random, x: number, base: number, wide: number, tall: number): void {
  const potH = Math.round(wide * 0.8);
  const top = base - potH;
  // Arching leaves first, so the pot covers the stems.
  const leaves = Math.round(wide * 0.9) + 4;
  for (let i = 0; i < leaves; i++) {
    const lean = (i / (leaves - 1) - 0.5) * 2;
    const height = tall * (0.65 + random() * 0.35) * (1 - Math.abs(lean) * 0.35);
    const shade = INDOOR[1 + Math.floor(random() * 3)];
    const thick = wide > 18 ? 3 : 1;
    for (let t = 0; t <= 1; t += 0.5 / tall) {
      const lx = x + lean * wide * 0.9 * t * t + lean * 2;
      const ly = top - height * Math.sin(t * Math.PI * 0.62);
      rect(t < 0.25 ? INDOOR[0] : shade, lx, ly, Math.max(1, thick * Math.sin(t * Math.PI) + 0.5), 2);
    }
  }
  for (let y = 0; y < potH; y++) {
    const half = Math.round((wide / 2) * (1 - (y / potH) * 0.3));
    rect(TERRACOTTA[1], x - half, top + y, half * 2, 1);
    rect(TERRACOTTA[2], x - half + 1, top + y, 2, 1);
    rect(TERRACOTTA[0], x + half - 2, top + y, 2, 1);
  }
  rect(TERRACOTTA[2], x - wide / 2 - 1, top, wide + 2, 2);
}

function hanging(rect: Rect, random: Random, x: number, y: number): void {
  rect("#d8c49a", x, 8, 1, y - 8);
  clump(rect, random, x, y + 1, 10, INDOOR);
  rect(TERRACOTTA[1], x - 6, y + 3, 13, 5);
  rect(TERRACOTTA[2], x - 7, y + 2, 15, 2);
  for (const dx of [-8, -4, 5, 8]) {
    const length = 10 + random() * 14;
    for (let i = 0; i < length; i += 2) rect(INDOOR[1 + ((i / 2) % 3)], x + dx + Math.sin(i / 3), y + 3 + i, 2, 2);
  }
}
