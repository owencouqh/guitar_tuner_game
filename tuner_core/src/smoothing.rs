//! Smoothing for a stream of pitch readings.
//!
//! Raw readings wobble by a cent or two from frame to frame, and now and then
//! one is badly wrong: an octave jump during the noisy attack of a pluck, say.
//! A plain average would let one bad reading drag the result off for a while,
//! so we use a *trimmed mean*: keep the last few readings, throw away the
//! highest and lowest, and average what is left. That discards the outliers
//! and averages out the wobble.

use std::collections::VecDeque;

/// How many recent readings to keep. The page reads about 60 times a second,
/// so 7 readings is roughly 120 ms: steady, but quick to follow a new note.
const HISTORY: usize = 7;

/// How many readings to drop from *each* end before averaging. With 7 kept and
/// 2 dropped from each end, up to 2 wild readings in the window are ignored
/// and the middle 3 are averaged.
const TRIM: usize = 2;

#[derive(Debug, Default)]
pub struct PitchSmoother {
    history: VecDeque<f32>,
}

impl PitchSmoother {
    pub fn new() -> Self {
        Self { history: VecDeque::with_capacity(HISTORY) }
    }

    /// Adds a new reading in Hz and returns the smoothed pitch in Hz.
    pub fn push(&mut self, freq: f32) -> f32 {
        if self.history.len() == HISTORY {
            self.history.pop_front();
        }
        self.history.push_back(freq);

        let mut sorted: Vec<f32> = self.history.iter().copied().collect();
        sorted.sort_by(f32::total_cmp);

        // Only trim once there are enough readings that something is left over.
        // Until then (just after a note starts) use the median.
        if sorted.len() > 2 * TRIM {
            let middle = &sorted[TRIM..sorted.len() - TRIM];
            middle.iter().sum::<f32>() / middle.len() as f32
        } else {
            sorted[sorted.len() / 2]
        }
    }

    /// Forgets all readings. Call this when the note stops, so the next note
    /// does not start out blended with the last one.
    pub fn reset(&mut self) {
        self.history.clear();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn first_reading_passes_straight_through() {
        let mut smoother = PitchSmoother::new();
        assert_eq!(smoother.push(110.0), 110.0);
    }

    #[test]
    fn averages_out_small_wobble() {
        let mut smoother = PitchSmoother::new();
        let mut last = 0.0;
        for freq in [110.2, 109.8, 110.1, 109.9, 110.3, 109.7, 110.0] {
            last = smoother.push(freq);
        }
        assert!((last - 110.0).abs() < 0.1, "got {last}");
    }

    #[test]
    fn ignores_occasional_octave_jumps() {
        let mut smoother = PitchSmoother::new();
        let mut last = 0.0;
        for freq in [110.0, 220.0, 110.0, 110.0, 55.0, 110.0, 110.0] {
            last = smoother.push(freq);
        }
        assert_eq!(last, 110.0);
    }

    #[test]
    fn follows_a_new_note_within_a_few_readings() {
        let mut smoother = PitchSmoother::new();
        for _ in 0..HISTORY {
            smoother.push(110.0);
        }
        let mut last = 0.0;
        for _ in 0..HISTORY {
            last = smoother.push(146.83);
        }
        assert_eq!(last, 146.83);
    }

    #[test]
    fn reset_forgets_the_old_note() {
        let mut smoother = PitchSmoother::new();
        for _ in 0..HISTORY {
            smoother.push(110.0);
        }
        smoother.reset();
        assert_eq!(smoother.push(196.0), 196.0);
    }
}
