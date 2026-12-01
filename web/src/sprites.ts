// Pixel art guitars, drawn in code one pixel at a time.

export type GuitarKind = "steel" | "classical";

export const GUITAR_W = 49;
export const GUITAR_H = 122;
export const CENTRE = 24;
/** The guitar leans this far clockwise. */
const SLANT = (28 * Math.PI) / 180;
const COS = Math.cos(SLANT);
const SIN = Math.sin(SLANT);
/** Size of the square the slanted guitar is drawn in. */
export const SLANTED = 136;

/** Where a point on the upright guitar ends up once slanted. */
export function slant(x: number, y: number): [number, number] {
  const dx = x - CENTRE;
  const dy = y - GUITAR_H / 2;
  return [SLANTED / 2 + dx * COS - dy * SIN, SLANTED / 2 + dx * SIN + dy * COS];
}
/** Where the strings start (nut) and end (bridge) within the sprite. */
export const NUT_Y = 20;
export const BRIDGE_Y = 103;

/** Sprite column of each string, thickest first. */
export function stringX(index: number): number {
  return CENTRE - 5 + index * 2;
}

export interface GuitarSprite {
  full: HTMLCanvasElement;
  /** Outline plus a checkerboard fill, so whatever is behind shows through. */
  ghost(colour: string): HTMLCanvasElement;
  /** The whole shape in one flat colour, including the dark rim. */
  silhouette(colour: string): HTMLCanvasElement;
}

interface Style {
  body: string;
  light: string;
  edge: string;
  neck: string;
  fret: string;
  head: string;
  peg: string;
  // Body outline as [row, half width] points, joined by smooth curves.
  outline: [number, number][];
}

const STYLES: Record<GuitarKind, Style> = {
  steel: {
    body: "#c9853b", light: "#e3a857", edge: "#6b3518",
    neck: "#4a2a1a", fret: "#a39a8c", head: "#5b3320", peg: "#d8d8e0",
    outline: [[57, 7], [61, 15], [67, 18], [80, 14], [99, 23], [110, 22], [117, 16], [120, 8]],
  },
  classical: {
    body: "#dba45c", light: "#f0c684", edge: "#7a3b22",
    neck: "#2c1c18", fret: "#b8a878", head: "#7a3b22", peg: "#efe6cf",
    outline: [[57, 6], [60, 12], [68, 17], [81, 12], [98, 22], [109, 21], [116, 15], [120, 7]],
  },
};

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D is not available");
  return [c, ctx];
}

function halfWidth(outline: [number, number][], y: number): number {
  for (let i = 1; i < outline.length; i++) {
    const [y0, w0] = outline[i - 1];
    const [y1, w1] = outline[i];
    if (y >= y0 && y <= y1) {
      const t = (1 - Math.cos((Math.PI * (y - y0)) / (y1 - y0))) / 2;
      return Math.round(w0 + (w1 - w0) * t);
    }
  }
  return -1;
}

function paint(ctx: CanvasRenderingContext2D, kind: GuitarKind): void {
  const s = STYLES[kind];
  const rect = (colour: string, x: number, y: number, w: number, h: number): void => {
    ctx.fillStyle = colour;
    ctx.fillRect(x, y, w, h);
  };

  // Body: dark edge, then the top, lit from the upper left.
  for (let y = 57; y <= 120; y++) {
    const w = halfWidth(s.outline, y);
    rect(s.edge, CENTRE - w, y, w * 2 + 1, 1);
    if (y >= 59 && y <= 118 && w > 2) {
      rect(s.body, CENTRE - w + 2, y, w * 2 - 3, 1);
      if (w > 8) rect(s.light, CENTRE - w + 2, y, 2, 1);
      // A few broken lines of wood grain.
      for (const gx of [-15, -10, 11, 16]) {
        if (Math.abs(gx) < w - 4 && (y * 7 + gx * 3) % 11 > 2) rect(s.light, CENTRE + gx, y, 1, 1);
      }
    }
  }

  // Soundhole, with a rosette that is busier on the classical.
  for (let y = -10; y <= 10; y++) {
    for (let x = -10; x <= 10; x++) {
      const d = Math.hypot(x, y);
      const checker = (x + y) & 1;
      if (d <= 7) rect("#1a0f0a", CENTRE + x, 83 + y, 1, 1);
      else if (d <= 9) rect(kind === "classical" && checker ? "#2f7a5a" : s.edge, CENTRE + x, 83 + y, 1, 1);
    }
  }
  if (kind === "steel") {
    for (let i = 0; i < 13; i++) rect("#33160f", CENTRE + 7, 85 + i, Math.max(1, Math.round(9 * Math.sin((i + 2) / 5))), 1);
  }

  // Neck, frets and nut.
  rect(s.neck, CENTRE - 6, NUT_Y, 13, 56);
  for (let n = 1; n <= 17; n++) {
    const y = NUT_Y + Math.round(82 * (1 - 2 ** (-n / 12)));
    if (y < 76) rect(s.fret, CENTRE - 6, y, 13, 1);
  }
  if (kind === "steel") {
    for (const y of [31, 39, 45]) rect("#f0e8d8", CENTRE, y, 1, 2);
  }
  rect("#f3ead2", CENTRE - 6, NUT_Y - 1, 13, 1);

  // Headstock and three pegs a side.
  rect(s.head, CENTRE - 7, 2, 15, 17);
  rect(s.head, CENTRE - 4, 1, 9, 1);
  if (kind === "classical") {
    rect("#1a0f0a", CENTRE - 5, 4, 3, 12);
    rect("#1a0f0a", CENTRE + 3, 4, 3, 12);
  }
  for (const y of [4, 9, 14]) {
    rect(s.peg, CENTRE - 10, y, 3, 2);
    rect(s.peg, CENTRE + 8, y, 3, 2);
    if (kind === "steel") {
      rect(s.peg, CENTRE - 5, y, 2, 2);
      rect(s.peg, CENTRE + 4, y, 2, 2);
    }
  }

  // Bridge and saddle, then the strings over everything.
  rect("#33160f", CENTRE - 11, BRIDGE_Y, 23, 5);
  rect("#f3ead2", CENTRE - 6, BRIDGE_Y + 1, 13, 1);
  for (let i = 0; i < 6; i++) {
    // Wound strings are duller than the plain (or nylon) trebles.
    rect(i < 3 ? "#a8997c" : "#d9d4c6", stringX(i), NUT_Y, 1, BRIDGE_Y - NUT_Y + 1);
  }
}

export function makeGuitar(kind: GuitarKind): GuitarSprite {
  const [upright, uprightCtx] = canvas(GUITAR_W, GUITAR_H);
  paint(uprightCtx, kind);
  const [full, ctx] = canvas(SLANTED, SLANTED);
  // Nearest-pixel rotation, so it stays crisp pixel art.
  const from = uprightCtx.getImageData(0, 0, upright.width, upright.height);
  const to = ctx.createImageData(SLANTED, SLANTED);
  for (let y = 0; y < SLANTED; y++) {
    for (let x = 0; x < SLANTED; x++) {
      const dx = x - SLANTED / 2;
      const dy = y - SLANTED / 2;
      const sx = Math.round(CENTRE + dx * COS + dy * SIN);
      const sy = Math.round(GUITAR_H / 2 - dx * SIN + dy * COS);
      if (sx < 0 || sy < 0 || sx >= GUITAR_W || sy >= GUITAR_H) continue;
      const i = (sy * GUITAR_W + sx) * 4;
      to.data.set(from.data.subarray(i, i + 4), (y * SLANTED + x) * 4);
    }
  }
  ctx.putImageData(to, 0, 0);
  const pixels = to.data;
  const solid = (x: number, y: number): boolean =>
    x >= 0 && y >= 0 && x < SLANTED && y < SLANTED && pixels[(y * SLANTED + x) * 4 + 3] > 0;

  // A dark rim, so the guitars stand out from the busy room behind them.
  const rim = (g: CanvasRenderingContext2D): void => {
    g.globalAlpha = 1;
    g.fillStyle = "#140b12";
    for (let y = 0; y < SLANTED; y++) {
      for (let x = 0; x < SLANTED; x++) {
        if (!solid(x, y) && (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1))) {
          g.fillRect(x, y, 1, 1);
        }
      }
    }
  };
  rim(ctx);

  const cache = new Map<string, HTMLCanvasElement>();
  const ghost = (colour: string): HTMLCanvasElement => {
    const cached = cache.get(colour);
    if (cached) return cached;
    const [c, g] = canvas(SLANTED, SLANTED);
    g.fillStyle = colour;
    for (let y = 0; y < SLANTED; y++) {
      for (let x = 0; x < SLANTED; x++) {
        if (!solid(x, y)) continue;
        const border = !solid(x - 1, y) || !solid(x + 1, y) || !solid(x, y - 1) || !solid(x, y + 1);
        // Alternate bright and dark pixels, both see-through.
        const bright = border || (x + y) % 2 === 0;
        g.fillStyle = bright ? colour : "#140b12";
        g.globalAlpha = border ? 1 : bright ? 0.75 : 0.45;
        g.fillRect(x, y, 1, 1);
      }
    }
    rim(g);
    cache.set(colour, c);
    return c;
  };
  const silhouettes = new Map<string, HTMLCanvasElement>();
  const silhouette = (colour: string): HTMLCanvasElement => {
    const cached = silhouettes.get(colour);
    if (cached) return cached;
    const [c, g] = canvas(SLANTED, SLANTED);
    g.drawImage(full, 0, 0);
    g.globalCompositeOperation = "source-in";
    g.fillStyle = colour;
    g.fillRect(0, 0, SLANTED, SLANTED);
    silhouettes.set(colour, c);
    return c;
  };
  return { full, ghost, silhouette };
}
