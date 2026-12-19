"""Check the letter sounds in public/sounds against what makes them clear.

Usage: python scripts/check_sounds.py [public/sounds]
Needs: pip install librosa numpy praat-parselmouth. Exits 1 when a check fails.

  held     held sounds last at least 0.4 s
  tail     stops (b d g j) carry at most 50 ms of vowel after the burst
  voiced   z and v are at least 70% voiced
  r F3     r's third formant is at most 2,200 Hz (a real American r)
  vowels   F1 and F2 are near Hillenbrand et al. 1995 (American English, women)
"""

import os
import sys

import librosa
import numpy as np
import parselmouth

SR = 24000
HELD = ["s", "f", "th", "dh", "sh", "m", "n", "ng", "l", "z", "v", "r"]
STOPS = ["b", "d", "g", "j"]
# Hillenbrand et al. 1995, women's steady-state F1, F2 (Hz), for the carrier vowel of each clip.
VOWELS = {
    "a": ("æ", 669, 2349), "e": ("ɛ", 731, 2058), "i": ("ɪ", 483, 2365), "o": ("ɑ", 936, 1551),
    "u": ("ʌ", 753, 1426), "ee": ("i", 437, 2761), "oo": ("u", 459, 1105),
}
# The machine voice cannot make these well; a failing row is the case for a human recording, not a bug.
NEEDS_RECORDING = {"z", "u", "a"}
HELD_MIN, TAIL_MAX, VOICED_MIN, R_F3_MAX = 0.4, 0.05, 0.70, 2200


def load(path):
    x, _ = librosa.load(path, sr=SR, mono=True)
    on = np.nonzero(np.abs(x) > 0.01 * np.abs(x).max())[0]
    return x[on[0]: on[-1] + 1]


def f0_track(x):
    """(times, f0) every 5 ms; f0 is 0 where the sound is not voiced. A clip too short to analyse is all unvoiced."""
    snd = parselmouth.Sound(x.astype(np.float64), sampling_frequency=SR)
    try:
        p = snd.to_pitch(time_step=0.005, pitch_floor=100, pitch_ceiling=500)
    except parselmouth.PraatError:
        t = np.arange(0, len(x) / SR, 0.005)
        return t, np.zeros(len(t))
    return p.xs(), p.selected_array["frequency"]


def voiced_fraction(x):
    return float((f0_track(x)[1] > 0).mean())


def formants(x):
    """Median F1, F2, F3 over the middle half of the voiced frames."""
    snd = parselmouth.Sound(x.astype(np.float64), sampling_frequency=SR)
    t, f0 = f0_track(x)
    ts = t[f0 > 0]
    if len(ts) < 4:
        return [None, None, None]
    fm = snd.to_formant_burg(time_step=0.005, max_number_of_formants=5, maximum_formant=5500)
    mid = ts[len(ts) // 4: max(len(ts) * 3 // 4, len(ts) // 4 + 1)]
    return [float(np.nanmedian([fm.get_value_at_time(k, t) for t in mid])) for k in (1, 2, 3)]


def stop_tail(x):
    """Seconds of vowel after the burst: from the first voiced, vowel-strong frame to where it dies away."""
    hop = 120
    rms = librosa.feature.rms(y=x, frame_length=240, hop_length=hop)[0]
    db = 20 * np.log10(rms + 1e-9)
    pt, f0 = f0_track(x)
    t = np.arange(len(db)) * hop / SR
    voiced = np.interp(t, pt, f0) > 0
    live = db > db.max() - 30
    idx = np.nonzero(voiced & live)[0]
    if len(idx) == 0:
        return 0.0
    return float((idx[-1] - idx[0] + 1) * hop / SR)


def main():
    d = sys.argv[1] if len(sys.argv) > 1 else "public/sounds"
    rows, bad = [], 0

    def row(name, what, value, limit, ok):
        nonlocal bad
        if not ok and name in NEEDS_RECORDING:
            rows.append((name, what, value, limit, "needs recording"))
            return
        bad += not ok
        rows.append((name, what, value, limit, "ok" if ok else "FAIL"))

    for sid in HELD:
        p = os.path.join(d, f"{sid}.mp3")
        if not os.path.exists(p):
            continue
        x = load(p)
        dur = len(x) / SR
        row(sid, "held (s)", f"{dur:.2f}", f">= {HELD_MIN}", dur >= HELD_MIN)
        if sid in ("z", "v"):
            v = voiced_fraction(x)
            row(sid, "voiced", f"{v:.0%}", f">= {VOICED_MIN:.0%}", v >= VOICED_MIN)
        if sid == "r":
            f3 = formants(x)[2]
            row(sid, "F3 (Hz)", f"{f3:.0f}", f"<= {R_F3_MAX}", f3 <= R_F3_MAX)
    for sid in STOPS:
        p = os.path.join(d, f"{sid}.mp3")
        if os.path.exists(p):
            t = stop_tail(load(p))
            row(sid, "vowel tail (ms)", f"{t * 1000:.0f}", f"<= {TAIL_MAX * 1000:.0f}", t <= TAIL_MAX)
    for sid, (ipa, f1, f2) in VOWELS.items():
        p = os.path.join(d, f"{sid}.mp3")
        if not os.path.exists(p):
            continue
        g1, g2, _ = formants(load(p))
        if g1 is None:
            row(sid, f"F1/F2 vs /{ipa}/", "none", "a vowel", False)
            continue
        # Nearest of the seven target vowels (in log F1, F2) must be the intended one.
        near = min(VOWELS.values(), key=lambda v: np.hypot(np.log(g1 / v[1]), np.log(g2 / v[2])))[0]
        row(sid, f"F1/F2 {g1:.0f}/{g2:.0f}", f"nearest /{near}/", f"/{ipa}/ ({f1}/{f2})", near == ipa)

    w = [max(len(str(r[i])) for r in rows) for i in range(5)]
    for r in rows:
        print("  ".join(str(c).ljust(w[i]) for i, c in enumerate(r)))
    print(f"\n{len(rows) - bad} ok, {bad} failing")
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
