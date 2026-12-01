// Tunings, and working out which string is being played. No DOM or audio here.

/** Strings as MIDI note numbers, from the thickest to the thinnest. */
export const TUNINGS = {
  standard: { label: "Standard", strings: [40, 45, 50, 55, 59, 64] },
  halfDown: { label: "Half step down", strings: [39, 44, 49, 54, 58, 63] },
  dropD: { label: "Drop D", strings: [38, 45, 50, 55, 59, 64] },
  dropC: { label: "Drop C", strings: [36, 43, 48, 53, 57, 62] },
  dadgad: { label: "DADGAD", strings: [38, 45, 50, 55, 57, 62] },
  openG: { label: "Open G", strings: [38, 43, 50, 55, 59, 62] },
  openD: { label: "Open D", strings: [38, 45, 50, 54, 57, 62] },
} as const;

export type TuningId = keyof typeof TUNINGS;

// All in semitones. A string this much further away can still win if...
const EXPECTED_BONUS = 1; // ...it is the one the player was asked for
const DONE_PENALTY = 1.5; // ...the nearer one has already been tuned
const CURRENT_BONUS = 1; // ...it is the one already ringing

const CLOSE = 0.5;

// A string must be the best match for this long before we switch to it, so the
// slide between two notes does not flash up the strings in between.
const CONFIRM_MS = 120;

/**
 * Follows a player around the strings of one tuning. The nearest string is the
 * starting point, but a slack D string can be nearer to A, so it also leans
 * towards the string that was asked for and away from ones already tuned.
 */
export class StringTracker {
  readonly done = new Set<number>();
  /** The string to ask for next. */
  expected = 0;
  /** A string the player tapped, which overrides the guessing. */
  locked: number | null = null;
  private current: number | null = null;
  private candidate: number | null = null;
  private since = 0;

  readonly strings: readonly number[];

  constructor(strings: readonly number[]) {
    this.strings = strings;
  }

  /** The string being played, or null until it is clear. */
  hear(midi: number, now: number): number | null {
    if (this.locked !== null) return this.locked;
    const best = this.bestMatch(midi);
    if (best === this.current) {
      this.candidate = null;
    } else if (best !== this.candidate) {
      this.candidate = best;
      this.since = now;
    } else if (now - this.since >= CONFIRM_MS) {
      this.current = best;
      this.candidate = null;
    }
    return this.current;
  }

  /** The note has stopped. */
  silence(): void {
    this.current = null;
    this.candidate = null;
  }

  lock(index: number | null): void {
    this.locked = index;
    this.silence();
    if (index !== null) this.expected = index;
  }

  /** Ticks off a string, and moves on to the next one that still needs tuning. */
  complete(index: number): void {
    this.done.add(index);
    // Keep showing this string while it rings out.
    if (this.locked !== null) this.current = this.locked;
    this.locked = null;
    for (let step = 1; step <= this.strings.length; step++) {
      const next = (index + step) % this.strings.length;
      if (!this.done.has(next)) {
        this.expected = next;
        return;
      }
    }
  }

  get finished(): boolean {
    return this.done.size === this.strings.length;
  }

  private bestMatch(midi: number): number {
    // This close, there is nothing to guess: it is that string.
    const close = this.strings.findIndex((open) => Math.abs(midi - open) <= CLOSE);
    if (close !== -1) return close;
    const cost = (i: number): number =>
      Math.abs(midi - this.strings[i]) -
      (i === this.expected && !this.finished ? EXPECTED_BONUS : 0) -
      (i === this.current ? CURRENT_BONUS : 0) +
      (this.done.has(i) ? DONE_PENALTY : 0);
    return this.strings.reduce((best, _, i) => (cost(i) < cost(best) ? i : best), 0);
  }
}
