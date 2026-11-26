//! tuner_core: the Rust side of guitar_tuner_game.
//!
//! The real work lives in the `pitch` module. This file is the boundary with
//! the browser: functions marked `#[wasm_bindgen]` can be called from TypeScript
//! once wasm-pack has built the package.

use wasm_bindgen::prelude::*;

pub mod pitch;
pub mod smoothing;

/// Returns a greeting. Kept from step 1 as a quick check that the
/// Rust to browser pipeline still works.
#[wasm_bindgen]
pub fn hello() -> String {
    String::from("Hello from Rust")
}

/// Estimates the pitch of a buffer of microphone samples, in Hz.
///
/// From TypeScript this is `detect_pitch(samples: Float32Array, sampleRate: number)`
/// and it returns `number | undefined`. `undefined` means silence or no clear
/// pitch. Pass at least 2048 samples (see `pitch::detect_pitch`).
#[wasm_bindgen]
pub fn detect_pitch(samples: &[f32], sample_rate: f32) -> Option<f32> {
    pitch::detect_pitch(samples, sample_rate)
}

/// Steadies a stream of pitch readings (see `smoothing::PitchSmoother`).
///
/// From TypeScript: `const s = new PitchSmoother()`, then `s.push(freq)` for
/// each reading (returns the smoothed Hz) and `s.reset()` when the note stops.
/// Rust structs exposed this way live in WebAssembly memory; the page keeps
/// one for its whole life, so there is no need to call `s.free()`.
#[wasm_bindgen]
pub struct PitchSmoother(smoothing::PitchSmoother);

#[wasm_bindgen]
impl PitchSmoother {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Self {
        Self(smoothing::PitchSmoother::new())
    }

    pub fn push(&mut self, freq: f32) -> f32 {
        self.0.push(freq)
    }

    pub fn reset(&mut self) {
        self.0.reset();
    }
}

impl Default for PitchSmoother {
    fn default() -> Self {
        Self::new()
    }
}

// Tests live in a module that is only compiled when you run `cargo test`.
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hello_says_hello() {
        assert_eq!(hello(), "Hello from Rust");
    }
}
