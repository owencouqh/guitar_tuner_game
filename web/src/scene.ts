// Draws the game: a target guitar in the middle and a ghost that slides in
// from the left when flat and from the right when sharp.

import { paintStudio } from "./backdrop";
import { IN_TUNE_CENTS, slidePosition } from "./music";
import { BRIDGE_Y, CENTRE, GuitarKind, GuitarSprite, makeGuitar, NUT_Y, slant, SLANTED, stringX } from "./sprites";

export const COLOURS = { flat: "#5cc8ff", sharp: "#ff6fb5", tuned: "#39ff14" };

const W = 420;
const H = 225;
const MID = W / 2;
const FLOOR = 202;
const GUITAR_X = MID - SLANTED / 2;
const GUITAR_Y = FLOOR - SLANTED + 11;
const MAX_SLIDE = MID - 56;

export interface SceneState {
  kind: GuitarKind;
  stringIndex: number;
  /** Cents from the target, or null when nothing is playing. */
  cents: number | null;
  /** Progress from 0 to 1 towards holding the note long enough. */
  hold: number;
}

interface Spark { x: number; y: number; vx: number; vy: number; life: number; colour: string }

export class Scene {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly guitars: Record<GuitarKind, GuitarSprite> = {
    steel: makeGuitar("steel"),
    classical: makeGuitar("classical"),
  };
  private readonly backdrop: HTMLCanvasElement;
  private readonly reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  private sparks: Spark[] = [];
  private x = 0;
  private alpha = 0;
  private colour = COLOURS.flat;
  private last = 0;

  constructor(canvas: HTMLCanvasElement) {
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D is not available");
    this.ctx = ctx;
    this.backdrop = this.paintBackdrop();
  }

  /** Burst of sparks for a string that has just been tuned. */
  celebrate(): void {
    if (this.reducedMotion.matches) return;
    const colours = [COLOURS.tuned, "#f3ead2", "#ffe14d"];
    for (let i = 0; i < 60; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 25 + Math.random() * 70;
      this.sparks.push({
        x: GUITAR_X + slant(CENTRE, 83)[0], y: GUITAR_Y + slant(CENTRE, 83)[1],
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 25,
        life: 0.6 + Math.random() * 0.7, colour: colours[i % colours.length],
      });
    }
  }

  draw(now: number, state: SceneState): void {
    const dt = Math.min((now - this.last) / 1000, 0.1);
    this.last = now;
    const { ctx } = this;
    const { cents } = state;
    const guitar = this.guitars[state.kind];
    const tuned = cents !== null && Math.abs(cents) <= IN_TUNE_CENTS;

    if (cents !== null) {
      const goal = tuned ? 0 : slidePosition(cents) * MAX_SLIDE;
      // Appear in place for a new note; after that, glide.
      if (this.alpha < 0.05) this.x = goal;
      this.x += (goal - this.x) * (1 - Math.exp(-dt * 12));
      this.colour = tuned ? COLOURS.tuned : cents < 0 ? COLOURS.flat : COLOURS.sharp;
    }
    const fade = dt * (cents === null ? -2.5 : 6);
    this.alpha = Math.max(0, Math.min(1, this.alpha + fade));

    ctx.drawImage(this.backdrop, 0, 0);
    if (tuned) this.drawGlow(guitar);
    ctx.drawImage(guitar.full, GUITAR_X, GUITAR_Y);
    this.drawString(now, state, tuned);
    // Once the ghost has merged with the target, the halo takes over.
    const merged = tuned && Math.abs(this.x) < 1;
    if (this.alpha > 0 && !merged) {
      ctx.globalAlpha = this.alpha;
      ctx.drawImage(guitar.ghost(this.colour), Math.round(GUITAR_X + this.x), GUITAR_Y);
      ctx.globalAlpha = 1;
    }
    this.drawHoldBar(state.hold);
    this.drawSparks(dt);
  }

  /** A halo hugging the guitar's outline: soft outside, solid close in. */
  private drawGlow(guitar: GuitarSprite): void {
    const { ctx } = this;
    const shape = guitar.silhouette(COLOURS.tuned);
    for (const [radius, alpha] of [[5, 0.12], [3, 0.3], [1, 1]]) {
      ctx.globalAlpha = alpha;
      for (let i = 0; i < 8; i++) {
        const angle = (i * Math.PI) / 4;
        ctx.drawImage(
          shape,
          GUITAR_X + Math.round(Math.cos(angle) * radius),
          GUITAR_Y + Math.round(Math.sin(angle) * radius),
        );
      }
    }
    ctx.globalAlpha = 1;
  }

  /** The string being tuned, lit up, and wobbling while it sounds. */
  private drawString(now: number, state: SceneState, tuned: boolean): void {
    const { ctx } = this;
    const ringing = state.cents !== null && !this.reducedMotion.matches;
    ctx.fillStyle = tuned ? COLOURS.tuned : "#ffffff";
    for (let y = NUT_Y; y <= BRIDGE_Y; y += 0.5) {
      const bow = Math.sin((Math.PI * (y - NUT_Y)) / (BRIDGE_Y - NUT_Y));
      const wobble = ringing ? Math.round(Math.sin(now / 18) * bow) : 0;
      const [x, sy] = slant(stringX(state.stringIndex) + wobble, y);
      ctx.fillRect(GUITAR_X + Math.round(x), GUITAR_Y + Math.round(sy), 1, 1);
    }
  }

  private drawHoldBar(hold: number): void {
    if (hold <= 0) return;
    const { ctx } = this;
    ctx.fillStyle = "#2a1a14";
    ctx.fillRect(MID - 30, 213, 60, 3);
    ctx.fillStyle = COLOURS.tuned;
    ctx.fillRect(MID - 30, 213, Math.round(60 * Math.min(hold, 1)), 3);
  }

  private drawSparks(dt: number): void {
    for (const s of this.sparks) {
      s.life -= dt;
      s.vy += 90 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      this.ctx.fillStyle = s.colour;
      this.ctx.fillRect(Math.round(s.x), Math.round(s.y), s.life > 0.4 ? 2 : 1, s.life > 0.4 ? 2 : 1);
    }
    this.sparks = this.sparks.filter((s) => s.life > 0);
  }

  /** The studio, plus position marks on the same scale the ghost moves on. */
  private paintBackdrop(): HTMLCanvasElement {
    const c = paintStudio(W, H);
    const g = c.getContext("2d");
    if (!g) throw new Error("Canvas 2D is not available");
    for (const cents of [-1200, -600, -200, -50, 50, 200, 600, 1200]) {
      const x = Math.round(MID + slidePosition(cents) * MAX_SLIDE);
      g.fillStyle = "#2a1a14";
      g.fillRect(x - 1, FLOOR + 2, 3, 6);
      g.fillStyle = "#f3ead2";
      g.fillRect(x, FLOOR + 3, 1, 4);
    }
    return c;
  }
}
