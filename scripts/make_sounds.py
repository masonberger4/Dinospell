"""Make Dinospell's pure letter sounds: clean, clipped phonemes with no added "uh".

Usage: python scripts/make_sounds.py public/sounds

Text-to-speech voices mangle a sound said on its own (a lone "b" comes out
as "buh", a lone "sss" comes out voiced). So each sound is cut out of a whole
word where the voice says it naturally, and only the hissing sounds (s, f, th, sh)
are held longer. Voiced sounds are kept exactly as the voice said them:
  * stops and ch/x: the release at the end of a word ("at" -> t)
  * b, d, g, j, w, y, qu: the start of a word after a pause, plus a whisker of the vowel
  * s, f, th, sh: the end of a word, held
  * m, n, ng: one long natural hum, from the voice saying "mmmmmmmm"
  * l: the end of a word, as said (not stretched)
  * z, v: the start of a word, as said (not stretched)
  * vowels and r: the vowel of "h_d" ("had" -> a), said slowly, not stretched
  * yoo (long u): the word "you", whole
Voice: the free Kokoro model (af_heart, the same voice as Bip), run with
onnxruntime from the kokoro-onnx release files on GitHub. No accounts or keys.
Needs: pip install kokoro-onnx librosa soundfile numpy; ffmpeg.
"""

import os
import subprocess
import sys
import tempfile
import urllib.request

import librosa
import numpy as np
import soundfile as sf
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
    if noise:  # hiss: stretching noise sounds natural (Mase: s sounds great)
        return librosa.effects.time_stretch(x, rate=rate)
    # Voiced sounds are never stretched or processed: Mase wants them as human
    # as possible, and stretched or re-synthesized ones sounded electronic.
    return x


def fade(x, i, o):
    x = x.copy()
    ni, no = int(i * SR), int(o * SR)
    x[:ni] *= np.linspace(0, 1, ni) ** 2
    x[-no:] *= np.linspace(1, 0, no) ** 2
    return x


def murmur(w, lo, hi, drop=12):
    """The held consonant at the end of a word: after the vowel's energy in lo-hi Hz falls away."""
    m = band_db(w, lo, hi)
    s = np.nonzero(m > np.percentile(m, 95) - drop)[0][-1] + 2
    t = band_db(w, 60, 700)
    e = np.nonzero(t > t.max() - 25)[0][-1]
    return w[s * HOP:e * HOP]



def long_hum(w):
    """The longest stretch of steady nasal hum: strong low energy, little in 900-2200 Hz."""
    lo, mid = band_db(w, 60, 700), band_db(w, 900, 2200)
    s, e = longest(runs((lo > lo.max() - 18) & (mid < lo - 12)))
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
    # lll: the end of a word, said slowly, kept exactly as said.
    # mmm, nnn, ng held long (Mase: hold them like s). Asked to say a string of
    # m's after a pause, the voice hums one long natural mmm; it is cut out as is.
    "m": ("longhum", "ˈɑ… hmmmmmmmmmmmm", {"speed": 0.75, "skip": 0.08}),
    "n": ("longhum", "ˈɑ… nnnnnnnn", {"speed": 0.6}),
    "ng": ("longhum", "ˈɑ… hŋŋŋŋŋŋŋŋ", {"speed": 0.6}),
    "l": ("hum", "ˈɑ. ˈilllll", {"speed": 0.6, "band": (1800, 3500)}),
    "z": ("initial", "ˈɑ. zˈʌ", {"speed": 0.45, "dur": 0.6}), "v": ("initial", "ˈɑ. vˈʌ", {"speed": 0.45, "dur": 0.6}),
    "r": ("vowel", "ˈɑ. hˈɝd", {"dur": 0.55, "thr": 12, "speed": 0.45}),
    # short vowels: said slowly so they need little stretching (stretched 2.5x they sounded odd)
    "a": ("vowel", "ˈɑ. hˈæd", {"dur": 0.45, "speed": 0.45}), "i": ("vowel", "ˈɑ. hˈɪd", {"dur": 0.45, "speed": 0.45}),
    "o": ("vowel", "ˈæ. hˈɑd", {"dur": 0.45, "speed": 0.45}), "e": ("vowel", "ˈɑ. hˈɛd", {"dur": 0.45, "speed": 0.45}),
    "u": ("vowel", "ˈɑ. hˈʌd", {"dur": 0.45, "speed": 0.45}),
    "ee": ("vowel", "ˈɑ. hˈid", {"dur": LONG, "speed": 0.45}), "ai": ("vowel", "ˈɑ. hˈAd", {"dur": LONG, "speed": 0.45, "thr": 14, "glide": 1}),
    "oa": ("vowel", "ˈɑ. hˈOd", {"dur": LONG, "speed": 0.45, "thr": 14, "glide": 1}),
    "igh": ("vowel", "ˈɑ. hˈId", {"dur": LONG, "speed": 0.45, "thr": 14, "glide": 1}),
    "oo": ("vowel", "ˈɑ. hˈud", {"dur": LONG, "speed": 0.45}),
    "ar": ("vowel", "ˈæ. hˈɑɹd", {"dur": LONG, "speed": 0.45, "thr": 14, "glide": 1}),
    "or": ("vowel", "ˈɑ. hˈɔɹd", {"dur": LONG, "speed": 0.45, "thr": 14, "glide": 1}),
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
        x = fade(core(murmur(after_pause(a), *o["band"]), 0.05), 0.03, 0.07)
    elif how == "longhum":
        x = core(long_hum(after_pause(a)), 0.03)[T(o.get("skip", 0)):]  # skip: a pitch swoop at the start
        x = fade(x, 0.04, 0.1)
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
