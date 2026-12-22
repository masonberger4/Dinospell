"""Check the letter sounds in public/sounds against what makes them clear.

Usage: python scripts/check_sounds.py [public/sounds]
Needs: pip install librosa numpy praat-parselmouth. Exits 1 when a check fails.

  held     held sounds last at least 0.4 s
  tail     stops (b d g j p t k) carry at most 50 ms of vowel after the burst
  voice    b d g j carry at least 15 ms of voice
  voiced   z and v are at least 70% voiced
  r F3     r's third formant is at most 2,200 Hz (a real American r)
  h hiss   h is breath, not a t: 2.5-12 kHz never rises more than 12 dB over 0.2-1.5 kHz
  w start  w opens from nearly closed lips: F2 over its first 20 ms of voice is at most 800 Hz
  y glide  y opens like "ee" and slides into a vowel: F2 over its first 20 ms of voice is at least 2,200 Hz
           and at least 60 ms of voice have F1 of 500-1,100 Hz
  vowels   F1 and F2 are near Hillenbrand et al. 1995 (American English): women's values for the
           machine voice; for the recorded clips that recorded.json lists, women's or men's,
           whichever group's pitch the speaker's own pitch range is nearer
  file     a clip recorded.json lists is still the file that was imported

The row BY_EAR names for a recording reads "chosen by ear" when it fails and does not count as failing.
"""

import collections
import hashlib
import json
import os
import sys

import librosa
import numpy as np
import parselmouth

SR = 24000
HELD = ["s", "f", "th", "dh", "sh", "m", "n", "ng", "l", "z", "v", "r"]
STOPS = ["b", "d", "g", "j", "p", "t", "k"]
# With no voice at all after the burst, these four are heard as p, t, k and ch.
VOICED_STOPS = ["b", "d", "g", "j"]
VOWELS = {"a": "æ", "e": "ɛ", "i": "ɪ", "o": "ɑ", "u": "ʌ", "ee": "i", "oo": "u"}
# Hillenbrand et al. 1995, Table V: steady-state F1, F2 (Hz) of each clip's vowel.
FORMANTS = {
    "women": {"æ": (669, 2349), "ɛ": (731, 2058), "ɪ": (483, 2365), "ɑ": (936, 1551),
              "ʌ": (753, 1426), "i": (437, 2761), "u": (459, 1105)},
    "men": {"æ": (588, 1952), "ɛ": (580, 1799), "ɪ": (427, 2034), "ɑ": (768, 1333),
            "ʌ": (623, 1200), "i": (342, 2322), "u": (378, 997)},
}
# The same speakers' average pitch (Hz) over these seven vowels.
PITCH = {"women": 221, "men": 132}
# The machine voice (Kokoro's af_heart) is a woman's.
MACHINE_VOICE = "women"
# Every clip in the game is now a recording. These are for a clip scripts/make_sounds.py makes again:
# the machine voice cannot make them well; a failing row is the case for a human recording, not a bug.
# A recorded clip gets no such pass.
NEEDS_RECORDING = {"z", "u", "a"}
# Recordings the project's owner listened to beside the clips the game had and chose, each with the
# row it fails: a and u are said with the mouth wide open, which measures nearer the o of "hot", and
# the th of "thumb" and ng last 0.31 and 0.35 s, because a person does not hold them longer and
# nothing may be stretched. Any other row still fails for them.
BY_EAR = {"a": "F1/F2", "u": "F1/F2", "th": "held", "ng": "held"}
HELD_MIN, TAIL_MAX, VOICE_MIN, VOICED_MIN, R_F3_MAX = 0.4, 0.05, 0.015, 0.70, 2200
# An h is the breath of the vowel after it, so its noise keeps that vowel's low formants (6 dB high
# over low in Kokoro's h after a pause). A t release is high hiss (25 dB in t.mp3); an h said straight
# after a vowel comes out as one (28 dB) and is heard as "t".
H_HISS_MAX = 12
# A w starts with the lips nearly closed, F2 near 500-700 Hz, and slides into the vowel after it. Held
# still it is the vowel of "moon" (F2 997 Hz for Hillenbrand's men, 1,105 for the women) and is heard
# as "oo": Kitkit School's letter-sound w started at 1,070 Hz.
W_F2_MAX = 800
# A y starts in the position of "ee" (F2 near 2,800 Hz) and slides into the vowel after it ("yes").
# Held still it is "ee": Kitkit School's letter-sound y was 15 ms of vowel-height F1 and nothing more.
Y_F2_MIN, Y_VOWEL_MIN = 2200, 0.06
Y_F1_LOW, Y_F1_HIGH = 500, 1100
HOP = 120  # 5 ms analysis frames


def strip(x):
    """The sound without the near-silence around it."""
    on = np.nonzero(np.abs(x) > 0.01 * np.abs(x).max())[0]
    return x[on[0]: on[-1] + 1]


def load(path):
    return strip(librosa.load(path, sr=SR, mono=True)[0])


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


def vowel_frames(x):
    """Per 5 ms frame: is it voiced and within 30 dB of the loudest frame, as a vowel is?"""
    rms = librosa.feature.rms(y=x, frame_length=240, hop_length=HOP)[0]
    db = 20 * np.log10(rms + 1e-9)
    pt, f0 = f0_track(x)
    t = np.arange(len(db)) * HOP / SR
    return (np.interp(t, pt, f0) > 0) & (db > db.max() - 30)


def start_f2(x):
    """Median F2 (Hz) over the first 20 ms of the vowel_frames whose formants Praat can read; None if none."""
    snd = parselmouth.Sound(x.astype(np.float64), sampling_frequency=SR)
    fm = snd.to_formant_burg(time_step=0.005, max_number_of_formants=5, maximum_formant=5500)
    f2 = np.array([fm.get_value_at_time(2, i * HOP / SR) for i in np.nonzero(vowel_frames(x))[0]])
    f2 = f2[~np.isnan(f2)]
    return float(np.median(f2[:4])) if len(f2) else None


def vowel_after_glide(x):
    """Seconds of the vowel_frames whose F1 is between Y_F1_LOW and Y_F1_HIGH Hz: the vowel a y slides into.
    The band's top keeps out the noise of a fade-out, which Praat reads as an F1 of 2,000 Hz and up."""
    snd = parselmouth.Sound(x.astype(np.float64), sampling_frequency=SR)
    fm = snd.to_formant_burg(time_step=0.005, max_number_of_formants=5, maximum_formant=5500)
    f1 = np.array([fm.get_value_at_time(1, i * HOP / SR) for i in np.nonzero(vowel_frames(x))[0]])
    return float(((f1 > Y_F1_LOW) & (f1 < Y_F1_HIGH)).sum() * HOP / SR)


def stop_tail(x):
    """Seconds of vowel after the burst: from the first voiced, vowel-strong frame to where it dies away."""
    idx = np.nonzero(vowel_frames(x))[0]
    if len(idx) == 0:
        return 0.0
    return float((idx[-1] - idx[0] + 1) * HOP / SR)


def hiss_peak(x):
    """Most the 2.5-12 kHz band rises over the 0.2-1.5 kHz band (dB) in any frame (every 5 ms) within 25 dB of the loudest."""
    S = np.abs(librosa.stft(x, n_fft=600, hop_length=HOP)) ** 2
    f = librosa.fft_frequencies(sr=SR, n_fft=600)
    band = lambda lo, hi: 10 * np.log10(S[(f >= lo) & (f < hi)].sum(0) + 1e-12)
    total = 10 * np.log10(S.sum(0) + 1e-12)
    loud = total > total.max() - 25
    return float((band(2500, 12000) - band(200, 1500))[loud].max())


def speaker(clips):
    """(group, low Hz, high Hz) for the speaker of these vowel clips: the group of Hillenbrand's
    speakers whose average pitch is nearer the middle of the speaker's own pitch range, and that
    range (10th to 90th percentile of the voiced frames)."""
    f0 = np.concatenate([f0_track(x)[1] for x in clips])
    f0 = f0[f0 > 0]
    mid = np.median(f0)
    group = min(PITCH, key=lambda g: abs(np.log(mid / PITCH[g])))
    return group, float(np.percentile(f0, 10)), float(np.percentile(f0, 90))


def sha1(path):
    with open(path, "rb") as f:
        return hashlib.sha1(f.read()).hexdigest()


def recorded_clips(d):
    """The clips a person recorded, id to the SHA-1 of the file, from recorded.json next to them; none if there is no such file."""
    p = os.path.join(d, "recorded.json")
    if not os.path.exists(p):
        return {}
    with open(p, encoding="utf-8") as f:
        return json.load(f)["clips"]


def check(d):
    """(rows, notes): one row per check as (clip, what, value, limit, state). The state is "ok" or "FAIL",
    or one of two that do not count as failing: "needs recording" and "chosen by ear"."""
    recorded = recorded_clips(d)
    rows, notes = [], []

    def row(name, what, value, limit, ok):
        by_ear = name in recorded and name in BY_EAR and what.startswith(BY_EAR[name])
        state = ("ok" if ok else "needs recording" if name in NEEDS_RECORDING and name not in recorded
                 else "chosen by ear" if by_ear else "FAIL")
        rows.append((name, what, value, limit, state))

    # A listed clip that scripts/make_sounds.py has since remade is the machine voice again,
    # and the rows below would judge it as a person's.
    for name, digest in recorded.items():
        if sha1(os.path.join(d, f"{name}.mp3")) != digest:
            rows.append((name, "file", "changed", "as imported", "FAIL"))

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
        if not os.path.exists(p):
            continue
        t = stop_tail(load(p))
        row(sid, "vowel tail (ms)", f"{t * 1000:.0f}", f"<= {TAIL_MAX * 1000:.0f}", t <= TAIL_MAX)
        if sid in VOICED_STOPS:
            row(sid, "voice (ms)", f"{t * 1000:.0f}", f">= {VOICE_MIN * 1000:.0f}", t >= VOICE_MIN)
    p = os.path.join(d, "h.mp3")
    if os.path.exists(p):
        h = hiss_peak(load(p))
        row("h", "hiss (dB)", f"{h:.1f}", f"<= {H_HISS_MAX}", h <= H_HISS_MAX)
    p = os.path.join(d, "w.mp3")
    if os.path.exists(p):
        f2 = start_f2(load(p))
        row("w", "start F2 (Hz)", "none" if f2 is None else f"{f2:.0f}", f"<= {W_F2_MAX}", f2 is not None and f2 <= W_F2_MAX)

    p = os.path.join(d, "y.mp3")
    if os.path.exists(p):
        x = load(p)
        f2, v = start_f2(x), vowel_after_glide(x)
        row("y", "start F2 (Hz)", "none" if f2 is None else f"{f2:.0f}", f">= {Y_F2_MIN}", f2 is not None and f2 >= Y_F2_MIN)
        row("y", "vowel after glide (ms)", f"{v * 1000:.0f}", f">= {Y_VOWEL_MIN * 1000:.0f}", v >= Y_VOWEL_MIN)

    vowels = {sid: load(os.path.join(d, f"{sid}.mp3")) for sid in VOWELS if os.path.exists(os.path.join(d, f"{sid}.mp3"))}
    voice = {sid: MACHINE_VOICE for sid in vowels}
    theirs = [sid for sid in vowels if sid in recorded]
    if theirs:
        group, low, high = speaker([vowels[sid] for sid in theirs])
        voice.update({sid: group for sid in theirs})
        notes.append(f"recorded vowels ({' '.join(theirs)}): the speaker's pitch is {low:.0f}-{high:.0f} Hz, "
                     f"so they are judged against the {group}'s values")
    for sid, x in vowels.items():
        ipa, table = VOWELS[sid], FORMANTS[voice[sid]]
        g1, g2, _ = formants(x)
        if g1 is None:
            row(sid, f"F1/F2 vs /{ipa}/", "none", "a vowel", False)
            continue
        # Nearest of the seven target vowels (in log F1, F2) must be the intended one.
        near = min(table, key=lambda v: np.hypot(np.log(g1 / table[v][0]), np.log(g2 / table[v][1])))
        f1, f2 = table[ipa]
        row(sid, f"F1/F2 {g1:.0f}/{g2:.0f}", f"nearest /{near}/", f"/{ipa}/ ({f1}/{f2}, {voice[sid]})", near == ipa)
    return rows, notes


def main():
    # The rows hold phonetic letters, which a Windows console code page cannot write to a pipe.
    sys.stdout.reconfigure(encoding="utf-8")
    rows, notes = check(sys.argv[1] if len(sys.argv) > 1 else "public/sounds")
    count = collections.Counter(r[4] for r in rows)
    w = [max(len(str(r[i])) for r in rows) for i in range(5)]
    for r in rows:
        print("  ".join(str(c).ljust(w[i]) for i, c in enumerate(r)))
    for n in notes:
        print(n)
    passed = [f"{count[state]} {state}" for state in ("ok", "needs recording", "chosen by ear") if count[state]]
    print("\n" + ", ".join(passed + [f"{count['FAIL']} failing"]))
    sys.exit(1 if count["FAIL"] else 0)


if __name__ == "__main__":
    main()
