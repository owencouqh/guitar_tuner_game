// Notes, pitch and the maths between them. No DOM or audio in here.

/** Within this many cents of the target counts as in tune. */
export const IN_TUNE_CENTS = 5;

export const NOTE_NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];

/** Lowest and highest notes offered as targets: C2 to E6. */
export const MIN_MIDI = 36;
export const MAX_MIDI = 88;

/** Open strings in standard tuning as MIDI numbers, thickest first. */
const OPEN_STRINGS = [40, 45, 50, 55, 59, 64];

/** The string to light up for a note: the thinnest one that can reach it. */
export function stringFor(midi: number): number {
  return Math.max(0, OPEN_STRINGS.findLastIndex((open) => open <= midi));
}

export function noteName(midi: number): string {
  return `${NOTE_NAMES[midi % 12]}${Math.floor(midi / 12) - 1}`;
}

/** Pitch as a fractional MIDI number, using A4 = 440 Hz (MIDI note 69). */
export function freqToMidi(freq: number): number {
  return 69 + 12 * Math.log2(freq / 440);
}

/** How far `freq` is from the target: negative is flat, positive is sharp. */
export function centsFrom(freq: number, targetMidi: number): number {
  return (freqToMidi(freq) - targetMidi) * 100;
}

/**
 * Ghost position from -1 (an octave or more flat) to +1 (an octave or more
 * sharp). The square root spreads out the last few cents, where the fine
 * tuning happens, so small peg turns are still visible.
 */
export function slidePosition(cents: number): number {
  return Math.sign(cents) * Math.sqrt(Math.min(Math.abs(cents), 1200) / 1200);
}
