//! Pitch detection using the YIN algorithm.
//!
//! YIN (de Cheveigné & Kawahara, 2002) finds the period of a sound by asking:
//! "if I shift the signal by `tau` samples, how different is it from itself?"
//! A periodic signal matches itself best when shifted by exactly one period.
//! Compared with plain autocorrelation, YIN's normalisation step makes it much
//! less likely to lock onto the wrong octave, which matters for guitar because
//! its strings have strong harmonics.
//!
//! The steps below are numbered to match the paper.

/// Lowest pitch we look for, in Hz. Low E is 82.4 Hz; this leaves room for
/// drop tunings (drop D is 73.4 Hz, drop C 65.4 Hz).
pub const MIN_FREQUENCY: f32 = 60.0;

/// Highest pitch we look for, in Hz. The 20th fret on the high E string is
/// about 1319 Hz.
pub const MAX_FREQUENCY: f32 = 1400.0;

/// Step 4 threshold. Lower means stricter: fewer false readings, but more
/// frames with no reading at all. 0.10 to 0.15 is the usual range.
const YIN_THRESHOLD: f32 = 0.15;

/// Below this root mean square level we treat the input as silence and skip
/// the work. Samples from the Web Audio API are in the range -1.0 to 1.0.
///
/// 0.002 is about -54 dB below full scale: quiet enough to keep tracking a
/// gently picked or fading string on a laptop mic. It only needs to shut out
/// near-silence, because quiet noise is already rejected by YIN_THRESHOLD
/// (noise has no clear period, so it never passes step 4).
const SILENCE_RMS: f32 = 0.002;

/// Estimates the fundamental frequency of `samples`, in Hz.
///
/// Returns `None` for silence, or when no clear pitch is found (noise, or a
/// buffer too short to hold two periods of the lowest note).
///
/// For a 60 Hz floor the buffer must be at least `2 * sample_rate / 60`
/// samples long: about 1470 at 44.1 kHz or 1600 at 48 kHz. 2048 is a good size.
pub fn detect_pitch(samples: &[f32], sample_rate: f32) -> Option<f32> {
    if sample_rate <= 0.0 || rms(samples) < SILENCE_RMS {
        return None;
    }

    // `tau` is the shift (lag) in samples. A frequency f has period sample_rate / f.
    let min_tau = (sample_rate / MAX_FREQUENCY).floor() as usize;
    let max_tau = (sample_rate / MIN_FREQUENCY).ceil() as usize;

    // We compare a window of `window` samples with a copy shifted by up to
    // `max_tau`, so we need both to fit in the buffer.
    if samples.len() < 2 * max_tau {
        return None;
    }
    let window = samples.len() - max_tau;

    let diff = difference(samples, window, max_tau);
    let cmnd = cumulative_mean_normalised(&diff);
    let tau = absolute_threshold(&cmnd, min_tau.max(2))?;
    let tau = correct_octave(&cmnd, tau, sample_rate);
    let refined_tau = parabolic_interpolation(&cmnd, tau);

    Some(sample_rate / refined_tau)
}

/// Root mean square: a simple measure of how loud the buffer is.
fn rms(samples: &[f32]) -> f32 {
    if samples.is_empty() {
        return 0.0;
    }
    let sum_sq: f32 = samples.iter().map(|s| s * s).sum();
    (sum_sq / samples.len() as f32).sqrt()
}

/// Step 2, the difference function:
/// d(tau) = sum over j of (x[j] - x[j + tau])^2.
/// It is near zero when shifting by `tau` lines the signal up with itself.
fn difference(samples: &[f32], window: usize, max_tau: usize) -> Vec<f32> {
    let mut diff = vec![0.0; max_tau + 1];
    for (tau, d) in diff.iter_mut().enumerate().skip(1) {
        *d = samples[..window]
            .iter()
            .zip(&samples[tau..tau + window])
            .map(|(a, b)| (a - b) * (a - b))
            .sum();
    }
    diff
}

/// Step 3, the cumulative mean normalised difference:
/// d'(tau) = d(tau) / (average of d(1..=tau)), with d'(0) = 1.
/// Without this, d(tau) tends to shrink as tau grows and small lags get
/// unfairly favoured. Afterwards a value well below 1 means a good match.
fn cumulative_mean_normalised(diff: &[f32]) -> Vec<f32> {
    let mut cmnd = vec![1.0; diff.len()];
    let mut running_sum = 0.0;
    for tau in 1..diff.len() {
        running_sum += diff[tau];
        cmnd[tau] = if running_sum > 0.0 {
            diff[tau] * tau as f32 / running_sum
        } else {
            1.0
        };
    }
    cmnd
}

/// Step 4, the absolute threshold: take the *first* lag whose value drops
/// below the threshold, then follow it down to the bottom of that dip.
/// Taking the first dip, not the deepest, is what stops YIN picking a
/// multiple of the period (an octave too low).
fn absolute_threshold(cmnd: &[f32], min_tau: usize) -> Option<usize> {
    let mut tau = min_tau;
    while tau < cmnd.len() {
        if cmnd[tau] < YIN_THRESHOLD {
            while tau + 1 < cmnd.len() && cmnd[tau + 1] < cmnd[tau] {
                tau += 1;
            }
            return Some(tau);
        }
        tau += 1;
    }
    None
}

/// Above this, readings are left alone by `correct_octave`. Only low notes lose
/// their fundamental to a small mic, and at short lags the dips are too coarsely
/// sampled to compare fairly.
const OCTAVE_CHECK_MAX_FREQUENCY: f32 = 400.0;

/// Moves down an octave when the longer period is clearly the better match.
///
/// A small mic can lose nearly all of a low string's fundamental. What is left
/// is mostly even harmonics, which also repeat every half period, so step 4
/// can stop there and report E3 for E2. The weak odd harmonics still spoil the
/// match at the half period but not at the full one, so the second dip is much
/// deeper. For a note that really is the higher one, both are about equal.
fn correct_octave(cmnd: &[f32], tau: usize, sample_rate: f32) -> usize {
    let mut best = tau;
    while sample_rate / (best as f32) < OCTAVE_CHECK_MAX_FREQUENCY {
        // Rounding means the dip may be a few samples either side of double.
        let slack = 2 + best / 50;
        let from = 2 * best - slack;
        let to = (2 * best + slack).min(cmnd.len() - 1);
        let Some(double) = (from..=to).min_by(|&a, &b| cmnd[a].total_cmp(&cmnd[b])) else {
            break;
        };
        let (here, there) = (dip_depth(cmnd, best), dip_depth(cmnd, double));
        if here - there > 0.01 && there < here * 0.4 {
            best = double;
        } else {
            break;
        }
    }
    best
}

/// Height of the bottom of the dip at `tau`, estimated between samples.
fn dip_depth(cmnd: &[f32], tau: usize) -> f32 {
    if tau == 0 || tau + 1 >= cmnd.len() {
        return cmnd[tau];
    }
    let (left, right) = (cmnd[tau - 1], cmnd[tau + 1]);
    let shift = parabolic_interpolation(cmnd, tau) - tau as f32;
    (cmnd[tau] - 0.25 * (left - right) * shift).max(0.0)
}

/// Step 5, parabolic interpolation: the true period usually falls between two
/// whole samples. Fit a parabola through the minimum and its two neighbours
/// and return where that parabola bottoms out. This turns an error of several
/// cents into a fraction of a cent.
fn parabolic_interpolation(cmnd: &[f32], tau: usize) -> f32 {
    if tau == 0 || tau + 1 >= cmnd.len() {
        return tau as f32;
    }
    let (left, mid, right) = (cmnd[tau - 1], cmnd[tau], cmnd[tau + 1]);
    let denominator = left - 2.0 * mid + right;
    if denominator.abs() < f32::EPSILON {
        return tau as f32;
    }
    tau as f32 + 0.5 * (left - right) / denominator
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::f32::consts::TAU;

    const BUFFER: usize = 2048;

    /// How far apart two frequencies are, in cents (1/100 of a semitone).
    fn cents_between(a: f32, b: f32) -> f32 {
        1200.0 * (a / b).log2()
    }

    fn sine(freq: f32, sample_rate: f32, len: usize) -> Vec<f32> {
        (0..len)
            .map(|i| 0.5 * (TAU * freq * i as f32 / sample_rate).sin())
            .collect()
    }

    /// A rough stand-in for a plucked string: a fundamental plus harmonics,
    /// where the 2nd harmonic is *louder* than the fundamental. That is the
    /// case that fools naive detectors into reading an octave high.
    fn guitar_like(freq: f32, sample_rate: f32, len: usize) -> Vec<f32> {
        let partials = [(1.0, 0.4), (2.0, 0.8), (3.0, 0.3), (4.0, 0.2), (5.0, 0.1)];
        (0..len)
            .map(|i| {
                let t = i as f32 / sample_rate;
                partials
                    .iter()
                    .map(|(h, amp)| amp * (TAU * freq * h * t).sin())
                    .sum::<f32>()
                    * 0.4
            })
            .collect()
    }

    /// Standard tuning, low E to high E.
    const OPEN_STRINGS: [f32; 6] = [82.41, 110.00, 146.83, 196.00, 246.94, 329.63];

    #[test]
    fn detects_open_strings_as_sine_waves() {
        for &sample_rate in &[44_100.0, 48_000.0] {
            for &freq in &OPEN_STRINGS {
                let detected = detect_pitch(&sine(freq, sample_rate, BUFFER), sample_rate)
                    .unwrap_or_else(|| panic!("no pitch for {freq} Hz at {sample_rate}"));
                let error = cents_between(detected, freq).abs();
                assert!(error < 1.0, "{freq} Hz at {sample_rate}: got {detected} ({error} cents off)");
            }
        }
    }

    #[test]
    fn does_not_jump_an_octave_with_strong_harmonics() {
        let sample_rate = 48_000.0;
        for &freq in &OPEN_STRINGS {
            let detected = detect_pitch(&guitar_like(freq, sample_rate, BUFFER), sample_rate)
                .unwrap_or_else(|| panic!("no pitch for {freq} Hz"));
            let error = cents_between(detected, freq).abs();
            assert!(error < 1.0, "{freq} Hz: got {detected} ({error} cents off)");
        }
    }

    #[test]
    fn detects_slightly_out_of_tune_notes() {
        // A tuner's whole job: tell 110 Hz apart from 109 Hz (about 16 cents flat).
        let sample_rate = 44_100.0;
        let detected = detect_pitch(&sine(109.0, sample_rate, BUFFER), sample_rate).unwrap();
        assert!((detected - 109.0).abs() < 0.1, "got {detected}");
    }

    #[test]
    fn detects_drop_d_and_high_frets() {
        let sample_rate = 48_000.0;
        for &freq in &[73.42, 659.26, 1318.51] {
            let detected = detect_pitch(&sine(freq, sample_rate, BUFFER), sample_rate).unwrap();
            assert!(cents_between(detected, freq).abs() < 1.0, "{freq} Hz: got {detected}");
        }
    }

    #[test]
    fn detects_quiet_notes() {
        // Peak 0.01 (RMS about 0.007): below the old 0.01 cutoff, like a
        // softly picked string heard from across the room.
        let sample_rate = 48_000.0;
        let quiet: Vec<f32> = sine(110.0, sample_rate, BUFFER).iter().map(|s| s * 0.02).collect();
        let detected = detect_pitch(&quiet, sample_rate).expect("quiet note was treated as silence");
        assert!(cents_between(detected, 110.0).abs() < 1.0, "got {detected}");
    }

    #[test]
    fn quiet_noise_has_no_pitch() {
        // Just above the silence cutoff, so this exercises YIN itself
        // rejecting noise rather than the volume gate.
        let mut state: u32 = 987;
        let noise: Vec<f32> = (0..BUFFER)
            .map(|_| {
                state = state.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
                ((state >> 8) as f32 / (1u32 << 24) as f32 - 0.5) * 0.02
            })
            .collect();
        assert!(rms(&noise) > SILENCE_RMS);
        assert_eq!(detect_pitch(&noise, 48_000.0), None);
    }

    #[test]
    fn silence_has_no_pitch() {
        assert_eq!(detect_pitch(&vec![0.0; BUFFER], 48_000.0), None);
    }

    #[test]
    fn noise_has_no_pitch() {
        // A small deterministic pseudo random generator, so the test never flakes.
        let mut state: u32 = 12345;
        let noise: Vec<f32> = (0..BUFFER)
            .map(|_| {
                state = state.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
                (state >> 8) as f32 / (1u32 << 24) as f32 - 0.5
            })
            .collect();
        assert_eq!(detect_pitch(&noise, 48_000.0), None);
    }

    #[test]
    fn buffer_too_short_has_no_pitch() {
        assert_eq!(detect_pitch(&sine(110.0, 48_000.0, 512), 48_000.0), None);
    }

    /// Harmonics with the given amplitudes, plus a little deterministic noise.
    fn with_partials(freq: f32, sample_rate: f32, amps: &[f32], noise: f32) -> Vec<f32> {
        let mut state: u32 = 4321;
        (0..BUFFER)
            .map(|i| {
                let t = i as f32 / sample_rate;
                let tone: f32 = amps
                    .iter()
                    .enumerate()
                    // Different phases, as on a real string.
                    .map(|(k, a)| a * (TAU * freq * (k + 1) as f32 * t + k as f32 * 1.3).sin())
                    .sum();
                state = state.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
                0.2 * (tone + noise * ((state >> 8) as f32 / (1u32 << 24) as f32 - 0.5))
            })
            .collect()
    }

    #[test]
    fn low_notes_survive_a_mic_that_cuts_the_bass() {
        // Small mics barely hear 82 Hz, so the 2nd harmonic dominates and the
        // note looks almost like the octave above.
        for &sample_rate in &[44_100.0, 48_000.0] {
            for &freq in &[65.41, 73.42, 82.41, 87.0, 110.0, 146.83] {
                for &odd in &[0.12, 0.18, 0.25] {
                    for &noise in &[0.0, 0.1] {
                        let amps = [odd, 1.0, odd, 0.5, odd * 0.5, 0.2];
                        let got = detect_pitch(&with_partials(freq, sample_rate, &amps, noise), sample_rate)
                            .unwrap_or_else(|| panic!("no pitch for {freq}"));
                        let error = cents_between(got, freq).abs();
                        assert!(error < 5.0, "{freq} Hz, odd {odd}, noise {noise}: got {got}");
                    }
                }
            }
        }
    }

    #[test]
    fn every_note_stays_in_its_own_octave() {
        // Guards the other way: a true E3 must not be pulled down to E2.
        for &sample_rate in &[44_100.0, 48_000.0] {
            for midi in 36..=88 {
                let freq = 440.0 * 2f32.powf((midi as f32 - 69.0) / 12.0);
                for amps in [&[1.0, 0.5, 0.3, 0.2][..], &[0.4, 0.8, 0.3, 0.2, 0.1], &[1.0]] {
                    for &noise in &[0.0, 0.1, 0.3] {
                        let got = detect_pitch(&with_partials(freq, sample_rate, amps, noise), sample_rate)
                            .unwrap_or_else(|| panic!("no pitch for {freq}, {amps:?}, noise {noise}"));
                        let error = cents_between(got, freq).abs();
                        // Heavy noise costs precision; this test is about octaves.
                        assert!(error < if noise > 0.2 { 100.0 } else { 20.0 }, "{freq} Hz, {amps:?}, noise {noise}: got {got}");
                    }
                }
            }
        }
    }
}
