"""Make Dinospell's pure letter sounds: clean, clipped phonemes with no added "uh".

Usage: python scripts/make_sounds.py public/sounds

Text-to-speech voices mangle a sound said on its own (a lone "b" comes out
as "buh", a lone "sss" comes out voiced). So each sound is cut out of a whole
word where the voice says it naturally, then held longer when it is a sound
you can stretch (sss, mmm, aaa):
  * stops and ch/x: the release at the end of a word ("at" -> t)
  * b, d, g, j, w, y, qu: the start of a word after a pause, plus a whisker of the vowel
  * s, f, th, sh: the end of a word, held
  * m, n, ng, l: the end of a word, held by repeating its pitch periods
  * z, v: the start of a word, held
  * vowels and r: the vowel of "h_d" ("had" -> a), held
  * yoo (long u): the word "you", whole
Voice: the free Kokoro model (af_heart, the same voice as Bip), run with
onnxruntime from the kokoro-onnx release files on GitHub. No accounts or keys.
Needs: pip install kokoro-onnx librosa audiotsm soundfile numpy; ffmpeg.
"""

import os
import subprocess
import sys
import tempfile
import urllib.request

import librosa
import numpy as np
import soundfile as sf
from audiotsm import wsola
from audiotsm.io.array import ArrayReader, ArrayWriter
from kokoro_onnx import Kokoro

SR = 24000
HOP = 120  # 5 ms analysis frames
VOICE = "af_heart"
MODEL_URL = "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/"
CACHE = os.environ.get("KOKORO_DIR", os.path.expanduser("~/.cache/kokoro-onnx"))


def model() -> Kokoro:
    os.makedirs(CACHE, exist_ok=True)
    for f in ("kokoro-v1.0.onnx", "voices-v1.0.bin"):
        p = os.path.join(CACHE, f)
        if not os.path.exists(p):
            print("downloading", f)
            urllib.request.urlretrieve(MODEL_URL + f, p)
    return Kokoro(os.path.join(CACHE, "kokoro-v1.0.onnx"), os.path.join(CACHE, "voices-v1.0.bin"))


K: Kokoro | None = None


def synth(ph: str, speed: float = 0.75) -> np.ndarray:
    global K
    K = K or model()
    tokens = K.tokenizer.tokenize(ph)
    style = K.voices[VOICE][len(tokens) - 1]
    audio = K.sess.run(None, {
        "tokens": np.array([[0, *tokens, 0]], np.int64),
        "style": np.asarray(style, np.float32),
        "speed": np.array([speed], np.float32),
    })[0]
    return trim(np.asarray(audio, np.float32).ravel())


# ---- signal helpers ----

def rms_db(a):
    r = librosa.feature.rms(y=a, frame_length=240, hop_length=HOP)[0]
    return 20 * np.log10(r + 1e-9)


def trim(a):
    db = rms_db(a)
    on = np.nonzero(db > db.max() - 45)[0]
    return a[max(on[0] * HOP - 240, 0): min((on[-1] + 4) * HOP, len(a))]


def band_db(a, lo, hi):
    S = np.abs(librosa.stft(a, n_fft=600, hop_length=HOP)) ** 2
    f = librosa.fft_frequencies(sr=SR, n_fft=600)
    return 10 * np.log10(S[(f >= lo) & (f < hi)].sum(0) + 1e-10)


def runs(mask):
    out, i, n = [], 0, len(mask)
    while i < n:
        if mask[i]:
            j = i
            while j < n and mask[j]:
                j += 1
            out.append((i, j))
            i = j
        else:
            i += 1
    return out


def longest(rs):
    return max(rs, key=lambda r: r[1] - r[0])


def split2(a):
    """Frame where a vowel+consonant word best splits in two (by spectral shape)."""
    F = np.log(librosa.feature.melspectrogram(y=a, sr=SR, n_fft=600, hop_length=HOP, n_mels=40, fmin=60, fmax=10000) + 1e-6).T
    n = len(F)
    cs = np.vstack([np.zeros(F.shape[1]), np.cumsum(F, 0)])
    cs2 = np.concatenate([[0], np.cumsum((F ** 2).sum(1))])

    def cost(i, j):
        s = cs[j] - cs[i]
        return cs2[j] - cs2[i] - (s @ s) / (j - i)

    return min(range(4, n - 4), key=lambda t: cost(0, t) + cost(t, n))


def release(a):
    """The release burst of a word-final stop: everything after the closure."""
    db = rms_db(a)
    pk = int(np.argmax(db))
    seg = db[pk:]
    cl = pk + int(np.argmin(seg[: max(5, int(len(seg) * 0.9))]))
    on = cl + int(np.argmax(db[cl:] > db[cl] + 12))
    return a[max(on - 2, 0) * HOP:]


def after_pause(a):
    db = band_db(a, 0, 12000)
    quiet = [r for r in runs(db < db.max() - 40) if r[0] > 5 and r[1] < len(db) - 5]
    return a[max(longest(quiet)[1] - 1, 0) * HOP:]


def vowel_run(a, thr):
    m = band_db(a, 300, 3000)
    return longest(runs(m > np.percentile(m, 95) - thr))


def burst_onset(a):
    return int(np.argmax(np.diff(band_db(a, 2000, 12000)))) + 1


def core(x, t):
    n = len(x)
    return x[int(n * t): int(n * (1 - t))]


def hold(x, dur, noise, t=0.12):
    """Stretch a steady sound to dur seconds."""
    x = core(x, t)
    if len(x) >= dur * SR:
        return x
    rate = len(x) / (dur * SR)
    if noise:  # hiss: phase vocoder sounds natural on noise
        return librosa.effects.time_stretch(x, rate=rate)
    r, w = ArrayReader(x[None, :].astype(np.float32)), ArrayWriter(1)
    wsola(1, speed=rate, frame_length=480, synthesis_hop=120).run(r, w)
    return w.data[0]


def fade(x, i, o):
    x = x.copy()
    ni, no = int(i * SR), int(o * SR)
    x[:ni] *= np.linspace(0, 1, ni) ** 2
    x[-no:] *= np.linspace(1, 0, no) ** 2
    return x


def f0_of(x):
    f0, _, _ = librosa.pyin(x, fmin=100, fmax=400, sr=SR, frame_length=1024, hop_length=HOP)
    return float(np.nanmedian(f0))


def steadiest(x, win=0.06):
    """The steadiest, loudest win-second stretch of x."""
    F = np.log(librosa.feature.melspectrogram(y=x, sr=SR, n_fft=600, hop_length=HOP, n_mels=30) + 1e-6).T
    rms = librosa.feature.rms(y=x, frame_length=600, hop_length=HOP)[0]
    w = int(win * SR / HOP)
    i = min(range(len(F) - w), key=lambda i: F[i:i + w].var(0).sum() - 2 * np.log(rms[i:i + w].mean() + 1e-6))
    return x[i * HOP:(i + w) * HOP]


def hum(x, dur, f0):
    """Hold a steady voiced sound (mmm, nnn) by repeating its pitch periods (TD-PSOLA).
    Unlike time-stretching, this stays smooth however long it is held; pitch falls gently."""
    T = int(SR / f0)
    marks, i = [], int(np.argmax(np.abs(x[:T])))
    while i < len(x):
        lo, hi = max(i - T // 4, 0), min(i + T // 4, len(x))
        j = lo + int(np.argmax(np.abs(x[lo:hi])))
        marks.append(j)
        i = j + T
    marks = np.array(sorted(set(marks)))
    marks = marks[(marks > T) & (marks < len(x) - T)]
    # Each period scaled to the same loudness, so walking through them adds no wobble.
    level = np.median([np.sqrt(np.mean(x[max(c - T, 0):c + T] ** 2)) for c in marks])
    n = int(dur * SR)
    out = np.zeros(n + 4 * T)
    t, k, step = 0.0, 0, 1
    while t < n:
        p = SR / (f0 * (1 - 0.08 * t / n))
        c = marks[k]
        P = int(p)
        lo, hi = max(c - P, 0), min(c + P, len(x))
        g = x[lo:hi] * np.hanning(hi - lo)
        g *= level / (np.sqrt(np.mean(x[lo:hi] ** 2)) + 1e-9)
        s = int(t) - (c - lo)
        if s >= 0:
            out[s:s + len(g)] += g
        t += p
        k += step
        if k >= len(marks) - 1 or k <= 0:  # walk back and forth through the periods
            step = -step
            k = min(max(k, 0), len(marks) - 1)
    return out[:n].astype(np.float32)


def murmur(w, lo, hi, drop=12):
    """The held consonant at the end of a word: after the vowel's energy in lo-hi Hz falls away."""
    m = band_db(w, lo, hi)
    s = np.nonzero(m > np.percentile(m, 95) - drop)[0][-1] + 2
    t = band_db(w, 60, 700)
    e = np.nonzero(t > t.max() - 25)[0][-1]
    return w[s * HOP:e * HOP]


T = lambda s: int(s * SR)
SHORT, LONG, HELD = 0.55, 0.75, 0.7

# id: (how, carrier phonemes, options)
RECIPES = {
    "p": ("release", "ˈæp", {}), "t": ("release", "ˈæt", {}), "k": ("release", "ˈæk", {}),
    "ch": ("release", "ˈæʧ", {}), "ks": ("release", "ˈæks", {}),
    "b": ("onset", "ˈɑ. bˈʌ", {"burst": 1, "len": 0.14}), "d": ("onset", "ˈɑ. dˈʌ", {"burst": 1, "len": 0.14}),
    "g": ("onset", "ˈɑ. ɡˈʌ", {"burst": 1, "len": 0.14}), "j": ("onset", "ˈɑ. ʤˈʌ", {"burst": 1, "len": 0.18}),
    "kw": ("onset", "ˈɑ. kwˈɪ", {"burst": 1, "len": 0.2}),
    "w": ("onset", "ˈɑ. wˈʌ", {"len": 0.2}), "y": ("onset", "ˈɑ. jˈʌ", {"len": 0.2}),
    "h": ("breath", "ˈɑ, hˈʌ", {"tail": 0.05}),
    "s": ("final", "ˈæs", {"noise": 1}), "f": ("final", "ˈæf", {"noise": 1}),
    "th": ("final", "ˈæθ", {"noise": 1}), "sh": ("final", "ˈæʃ", {"noise": 1}),
    # mmm, nnn, ng, lll: the end of a word, held by repeating pitch periods
    # (stretching them several times over sounded bad).
    "m": ("hum", "ˈɑ. ˈɑmmmmm", {"speed": 0.6, "band": (700, 3000)}),
    "n": ("hum", "ˈɑ. ˈɑnnnnn", {"band": (700, 3000)}),
    "ng": ("hum", "ˈɑ. ˈɑŋŋŋŋŋ", {"speed": 0.6, "band": (700, 3000)}),
    "l": ("hum", "ˈɑ. ˈilllll", {"speed": 0.6, "band": (1800, 3500)}),
    "z": ("initial", "ˈɑ. zˈʌ", {"speed": 0.45, "dur": 0.6}), "v": ("initial", "ˈɑ. vˈʌ", {"speed": 0.45, "dur": 0.6}),
    "r": ("vowel", "ˈɑ. hˈɝd", {"dur": 0.55, "thr": 12, "speed": 0.45}),
    # short vowels: said slowly so they need little stretching (stretched 2.5x they sounded odd)
    "a": ("vowel", "ˈɑ. hˈæd", {"dur": 0.45, "speed": 0.45}), "i": ("vowel", "ˈɑ. hˈɪd", {"dur": 0.45, "speed": 0.45}),
    "o": ("vowel", "ˈæ. hˈɑd", {"dur": 0.45, "speed": 0.45}), "e": ("vowel", "ˈɑ. hˈɛd", {"dur": 0.45, "speed": 0.45}),
    "u": ("vowel", "ˈɑ. hˈʌd", {"dur": 0.45, "speed": 0.45}),
    "ee": ("vowel", "ˈɑ. hˈid", {"dur": LONG}), "ai": ("vowel", "ˈɑ. hˈAd", {"dur": LONG, "thr": 14, "glide": 1}),
    "oa": ("vowel", "ˈɑ. hˈOd", {"dur": LONG, "thr": 14, "glide": 1}),
    "igh": ("vowel", "ˈɑ. hˈId", {"dur": LONG, "thr": 14, "glide": 1}),
    "oo": ("vowel", "ˈɑ. hˈud", {"dur": LONG}),
    "ar": ("vowel", "ˈæ. hˈɑɹd", {"dur": LONG, "thr": 14, "glide": 1}),
    "or": ("vowel", "ˈɑ. hˈɔɹd", {"dur": LONG, "thr": 14, "glide": 1}),
    # Long u (magic e in cube) is the letter's name, "yoo": the word "you" said on its own.
    "yoo": ("whole", "jˈu", {}),
}


def build(sound_id: str) -> np.ndarray:
    how, ph, o = RECIPES[sound_id]
    a = synth(ph, o.get("speed", 0.75))
    if how == "release":
        x = fade(release(a), 0.004, 0.03)
    elif how == "final":
        x = a[split2(a) * HOP:]
        if "cut" in o:
            x = x[: int(len(x) * o["cut"])]
        x = fade(hold(x, HELD, o.get("noise")), 0.04, 0.09)
    elif how == "initial":
        w = after_pause(a)
        s, _ = vowel_run(w, 8)
        x = w[: max(s - 2, 1) * HOP]
        x = fade(hold(x, o.get("dur", HELD), False), 0.04, 0.09)
    elif how == "hum":
        m = core(murmur(after_pause(a), *o["band"]), 0.1)
        x = fade(hum(steadiest(m), 0.6, f0_of(m)), 0.05, 0.12)
    elif how == "onset":
        w = after_pause(a)
        if o.get("burst"):
            w = w[max(burst_onset(w) - 1, 0) * HOP:]
        # Fade the vowel out over most of its length, so it is heard as part of the
        # consonant ("g") rather than as a separate "uh".
        x = fade(w[: T(o["len"])], 0.006, o["len"] * 0.55)
    elif how == "breath":
        h = band_db(a, 2500, 12000) - band_db(a, 200, 1500)
        s, e = longest([r for r in runs(h > -5) if r[0] > 10])
        x = fade(a[s * HOP: e * HOP + T(o["tail"])], 0.01, 0.05)
    elif how == "whole":
        x = fade(a, 0.02, 0.09)
    elif how == "vowel":
        w = after_pause(a)
        s, e = vowel_run(w, o.get("thr", 8))
        x = hold(w[s * HOP: e * HOP], o["dur"], False, 0.05 if o.get("glide") else 0.12)
        x = fade(x, 0.03, 0.09)
    x = x.astype(np.float32)
    rms = np.sqrt(np.mean(x ** 2)) + 1e-9
    return x * min(0.12 / rms, 0.89 / np.max(np.abs(x)))


def main() -> None:
    out = sys.argv[1]
    os.makedirs(out, exist_ok=True)
    # Leading silence: browsers can swallow the first moments of a clip as it starts.
    lead, tail = np.zeros(T(0.15), np.float32), np.zeros(T(0.05), np.float32)
    for sid in sys.argv[2:] or RECIPES:
        x = np.concatenate([lead, build(sid), tail])
        with tempfile.NamedTemporaryFile(suffix=".wav") as tmp:
            sf.write(tmp.name, x, SR)
            subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", tmp.name, "-ac", "1", "-b:a", "96k",
                            os.path.join(out, f"{sid}.mp3")], check=True)
        print(sid, round(len(x) / SR, 2))


if __name__ == "__main__":
    main()
