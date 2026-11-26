# Guitar Tuner Game

A guitar tuner in the browser that doubles as a small visual game. Pick a target note, play it, and a pixel art "ghost" guitar slides towards the target guitar as you get closer to pitch. Built for steel string and classical acoustic guitars.

Status: early development. The tuner works: it listens through the microphone and shows the nearest note, the frequency, and how many cents flat or sharp you are. The game visuals are next.

## How it works

- **Rust** (`tuner_core/`), compiled to WebAssembly:
  - **Pitch detection** uses the YIN algorithm, which avoids the octave errors simpler methods make on a guitar's strong harmonics. It covers 60 to 1400 Hz, from drop C up to the 20th fret on the high E string, to within a cent.
  - **Smoothing** averages the last few readings and throws out the extremes, so the display stays steady and ignores stray readings from the attack of a pluck.
- **TypeScript** (`web/`), built with Vite: the page, microphone capture through the Web Audio API (with the browser's speech processing turned off so it doesn't distort the guitar), and the display.

Everything runs locally in the browser. No audio leaves your device.

## Development

Needs Rust with the `wasm32-unknown-unknown` target, [`wasm-pack`](https://rustwasm.github.io/wasm-pack/), and Node.js.

```sh
cd web && npm install && npm run dev   # builds the Rust core, then starts Vite
cd tuner_core && cargo test            # pitch detection and smoothing tests
```

## Licence

MIT, see [LICENSE](LICENSE).
