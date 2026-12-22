#!/usr/bin/env python3
"""Bring Kitkit School's recorded letter sounds into the game.

Kitkit School (Copyright 2018 Enuma, Inc; Apache License 2.0 and CC BY 4.0) teaches phonics
with people's recordings of each letter sound, and has more than one take of most of them.
The recordings sit inside its 1.49 GB Android app on GitHub. This script reads only the 51
clips the game uses out of that file, with HTTP range requests, and never saves the app file.

    python scripts/import_kitkit.py [--cache DIR] [--left-out DIR]

Each clip is cut to the sound, leveled like scripts/import_recordings.py and given short
fades. A vowel said after a stop ("buh") is cut to the 50 ms scripts/check_sounds.py allows.
w is the take from Kitkit School's egg quiz game, said "wuh", cut 40 ms into its vowel: its
letter-sound w is held with no vowel after it, which is the vowel oo, and is heard as "oo".
y is the take from Kitkit School's bird game: its letter-sound y is held at the vowel of "ee"
(F1 240 Hz, F2 2,900 Hz) and is heard as "ee"; the bird game's slides from there into a vowel.
The short vowels, the held sounds (s, f, sh, m, n, l, r, v, z and the th of "this"), j and p
are the takes from Kitkit School's reading bird game, which the project's owner chose by ear
over its letter-sound takes: the held ones last longer and its j has a voice in it.
Kitkit School has no clip of four sounds said alone, so each is cut out of a word it does have,
where the cut falls on silence or breath: igh is "hi" from where the voice starts, ng is the
hum that ends "ung", or is the word "or" and the u-e of "cube" is the word "you". The th of
"thumb" is the second th of its word matrix game. Of the letter teams, aw, air, ear and the short
oo of "book" are cut the same way from "paw", "hair", "dear" and "foot"; the rest it says alone.
Nothing is stretched, pitch-shifted or filtered.

A clip replaces the machine-made public/sounds/<clip>.mp3 only when every check in
scripts/check_sounds.py passes for it, or when it is one the project's owner chose by ear
(check_sounds.BY_EAR). public/sounds/recorded.json lists the clips used, each with the SHA-1
of its file.
A clip that fails a check and was not chosen by ear is left as it is in public/sounds.
--left-out saves the failing clips in DIR, to listen to them.

Needs: pip install librosa numpy praat-parselmouth; ffmpeg.
"""

import argparse
import io
import json
import os
import shutil
import subprocess
import sys
import tempfile
import urllib.request
import zipfile
import zlib

import librosa
import numpy as np
import parselmouth

import check_sounds as C
from import_recordings import MAX_PEAK, OUT, TARGET_MEAN

SR = 44100
FRAME = C.HOP / C.SR  # seconds per analysis frame
SOURCE = "https://github.com/XPRIZE/GLEXP-Team-KitkitSchool"
APK = SOURCE + "/releases/download/v1.0/KitkitSchool-english-debug.apk"
# Kitkit School states its licence at the foot of its README. The import stops if these words are gone.
NOTICE_URL = "https://raw.githubusercontent.com/XPRIZE/GLEXP-Team-KitkitSchool/newmaster/README.md"
NOTICE = "Licensed under the Apache License 2.0 and the Creative Commons Attribution International 4.0 License"
CREDIT = {
    "source": "Kitkit School",
    "by": "Enuma, Inc.",
    "copyright": "Copyright 2018 Enuma, Inc",
    "licence": "Apache License 2.0 and Creative Commons Attribution 4.0 International",
    "url": SOURCE,
    "changes": "Cut to the sound, vowel tails shortened, leveled and saved as MP3.",
}
LETTER = "assets/localized/en-us/phonicvoice/{}_sound.m4a"
WORD = "assets/localized/en-us/games/soundtrain/sounds/{}.m4a"
EGG = "assets/localized/en-us/games/eggquiz/sounds/{}_sound.m4a"
BIRD = "assets/localized/en-us/games/birdphonics/sounds/{}.m4a"
READ = "assets/localized/en-us/games/readingbird/sound/{}.m4a"
MATRIX = "assets/localized/en-us/games/wordmatrix/sound/{}.m4a"
VOICE = "assets/localized/en-us/wordvoice/{}.m4a"
# game clip: (file inside the app, its CRC-32 there, how it is cut).
#   stop    said with a vowel after it (b, d, g, j and q): the vowel is cut to the tail check_sounds allows
#   glide   w said with a vowel after it: cut a little way into the vowel
#   whole   only the silence around it is cut. Its k and t end without a vowel.
#   held    a held sound with a quiet breath before or after it: cut to the sound itself
#   steady  a sound the speaker trails off from in a creak: cut where her steady voice ends
#   voice   a word that starts with breath ("hi"): cut to start where the voice does
#   after   a word that starts with d ("dear"): cut to start just after the voice does, past the d
#   voiced  a vowel between two breathy consonants ("foot"): the voiced stretch alone
#   hum     a word that ends in a held hum ("ung"): the hum alone
# LETTER is Kitkit School's letter-sound take and READ its reading bird game's take of the same sound.
# Its c and k are both k.
CLIPS = {
    "a": (READ.format("a"), 0x279086FF, "steady"), "b": (LETTER.format("b"), 0x63A69811, "stop"),
    "d": (LETTER.format("d"), 0x1DF461DD, "stop"), "e": (READ.format("e"), 0xCDA7B3E5, "whole"),
    "f": (READ.format("f"), 0xEDEB203F, "held"), "g": (LETTER.format("g"), 0x89CAF8D9, "stop"),
    "h": (LETTER.format("h"), 0xE3B277FF, "whole"), "i": (READ.format("i"), 0xA3553666, "whole"),
    "j": (READ.format("j"), 0x935CDB56, "stop"), "k": (LETTER.format("k"), 0xF96D1B84, "whole"),
    "l": (READ.format("l"), 0x1BD85C6D, "held"), "m": (READ.format("m"), 0xB1314F7F, "held"),
    "n": (READ.format("n"), 0x7DFC4F97, "held"), "o": (READ.format("o"), 0x200798AE, "whole"),
    "p": (READ.format("p"), 0xFF3EC7CC, "held"), "kw": (LETTER.format("q"), 0xF9D139EF, "stop"),
    "r": (READ.format("r"), 0x3A456D0B, "steady"), "s": (READ.format("s"), 0x360BCB29, "held"),
    "t": (LETTER.format("t"), 0x2791E28E, "whole"), "u": (READ.format("u"), 0xC013E376, "whole"),
    "v": (READ.format("v"), 0xE891BC52, "held"), "w": (EGG.format("w"), 0x98D6108F, "glide"),
    "ks": (LETTER.format("x"), 0xC91B356D, "whole"), "y": (BIRD.format("y"), 0xD30AED7B, "whole"),
    "z": (READ.format("z"), 0x3284F1D0, "held"), "ch": (LETTER.format("ch"), 0x2A2BB916, "whole"),
    "sh": (READ.format("sh"), 0x7414F8F5, "held"), "dh": (READ.format("th"), 0xB2044F2C, "held"),
    "th": (MATRIX.format("th2"), 0x1303B6EF, "whole"), "ng": (WORD.format("ung"), 0xB323E02E, "hum"),
    "ai": (WORD.format("ai"), 0x84A5BC95, "whole"), "oa": (WORD.format("oa"), 0xDEA8A279, "whole"),
    "oo": (WORD.format("oo"), 0x781CF197, "whole"), "ar": (WORD.format("ar"), 0x62807097, "whole"),
    "ee": (WORD.format("ee"), 0xA4BE5C4D, "whole"), "igh": (WORD.format("hi"), 0x06042B24, "voice"),
    "or": (VOICE.format("or"), 0x7C0B5F2E, "whole"), "yoo": (READ.format("you"), 0x655A57AE, "whole"),
    # Letter teams. The sound train's "ou" is the ow of "cow"; its "ow" is the long o, the same as oa.
    # uu is the short oo of "book", from "foot".
    "er": (WORD.format("er"), 0x49DA076D, "whole"), "ow": (WORD.format("ou"), 0x0662E6C6, "whole"),
    "oy": (WORD.format("oi"), 0xADD0AED0, "whole"), "aw": (VOICE.format("paw"), 0xF2242A35, "voice"),
    "air": (VOICE.format("hair"), 0x7B9E0D78, "voice"), "ear": (VOICE.format("dear"), 0xE23177D0, "after"),
    "uu": (READ.format("foot"), 0xF282FAA6, "voiced"), "ing": (WORD.format("ing"), 0x1C2E02B0, "whole"),
    "ang": (WORD.format("ang"), 0xACECC992, "whole"), "ong": (WORD.format("ong"), 0xAFA93084, "whole"),
    "ung": (WORD.format("ung"), 0xB323E02E, "whole"), "ink": (MATRIX.format("ink"), 0xA3223082, "whole"),
    "ank": (MATRIX.format("ank"), 0xB2562555, "whole"),
}
# How far under its loudest moment a held sound may fall and still be the sound: the hissing ones
# (and p) are quiet beside the breath around them, the voiced ones are not.
HELD_DROP = {"s": 25, "f": 25, "sh": 25, "p": 25}
HELD_DROP_VOICED = 30
HELD_GAP = 0.08      # s; a dip shorter than this inside a held sound is part of it
STEADY_TAIL = 0.03   # s kept after the steady voice ends, room for the fade out
VOICE_LEAD = 0.008   # s kept before the voice starts
AFTER_VOICE = 0.03   # s of voice skipped to drop the d of "dear"
VOICED_LEAD, VOICED_TAIL = 0.006, 0.012  # s kept each side of a voiced stretch
HUM_DROP = 10        # dB; the hum's 1.2-4 kHz band sits this far under the vowel's, against 100-600 Hz
MAX_BYTES = 200_000  # the largest of these clips is 24 kB
LEAD = 0.012         # kept before the sound, room for the fade in
GLIDE_F1 = 500       # Hz; F1 under it is the glide, over it the vowel
GLIDE_VOWEL = 0.04   # s of vowel kept after a glide: a w with none is cut mid-slide; stops keep up to 50 ms
FADE_IN, FADE_OUT = 0.01, 0.04  # as scripts/import_recordings.py
# As scripts/make_sounds.py: browsers can swallow the first moments of a clip as it starts.
SILENCE_BEFORE, SILENCE_AFTER = 0.15, 0.05


class RangeFile(io.RawIOBase):
    """A file on a web server, read a range at a time, so zipfile can open a zip without downloading it."""

    def __init__(self, url, ahead=1 << 15):
        self.url, self.pos, self.ahead = url, 0, ahead
        self.start, self.buf = 0, b""
        with urllib.request.urlopen(urllib.request.Request(url, method="HEAD"), timeout=60) as r:
            self.size = int(r.headers["Content-Length"])

    def seekable(self):
        return True

    def readable(self):
        return True

    def tell(self):
        return self.pos

    def seek(self, offset, whence=os.SEEK_SET):
        self.pos = offset + {os.SEEK_SET: 0, os.SEEK_CUR: self.pos, os.SEEK_END: self.size}[whence]
        return self.pos

    def read(self, n=-1):
        n = self.size - self.pos if n < 0 else min(n, self.size - self.pos)
        if n <= 0:
            return b""
        if not (self.start <= self.pos and self.pos + n <= self.start + len(self.buf)):
            last = min(self.pos + max(n, self.ahead), self.size) - 1
            req = urllib.request.Request(self.url, headers={"Range": f"bytes={self.pos}-{last}"})
            with urllib.request.urlopen(req, timeout=120) as r:
                if r.status != 206:
                    raise OSError(f"the server sent the whole file instead of a range (status {r.status})")
                self.start, self.buf = self.pos, r.read()
            if len(self.buf) != last - self.pos + 1:
                raise OSError("the server sent a short range")
        at = self.pos - self.start
        self.pos += n
        return self.buf[at: at + n]


def read_notice():
    """Stop unless Kitkit School still states the licence the game's credit names."""
    with urllib.request.urlopen(NOTICE_URL, timeout=60) as r:
        text = " ".join(r.read(200_000).decode("utf-8", "replace").split())
    if NOTICE not in text:
        sys.exit(f"Kitkit School's README no longer says: {NOTICE}\nRead {NOTICE_URL} before using its recordings.")
    print("licence notice read:", NOTICE)


def fetch(cache):
    """Path of each source clip by game clip id, downloading the ones the cache lacks.

    The downloads are someone else's data: each is saved under a name from CLIPS, never one
    from the zip, and only if it is the size and CRC-32 this script was written against."""
    os.makedirs(cache, exist_ok=True)
    paths = {clip: os.path.join(cache, f"{clip}.m4a") for clip in CLIPS}

    def cached(clip):
        if not os.path.exists(paths[clip]):
            return False
        with open(paths[clip], "rb") as f:
            return zlib.crc32(f.read(MAX_BYTES + 1)) == CLIPS[clip][1]

    missing = [clip for clip in CLIPS if not cached(clip)]
    if missing:
        z = zipfile.ZipFile(RangeFile(APK))
        for clip in missing:
            entry, crc, _ = CLIPS[clip]
            info = z.getinfo(entry)
            if info.CRC != crc or info.file_size > MAX_BYTES:
                sys.exit(f"{entry} is not the file this script was written against; nothing was imported.")
            with open(paths[clip], "wb") as f:
                f.write(z.read(info))  # zipfile checks the CRC as it reads
        print(f"read {len(missing)} clips from {APK}")
    return paths


def decode(path):
    """The clip as mono samples. Only ffmpeg's MP4 reader and AAC decoder are let near the file."""
    r = subprocess.run(["ffmpeg", "-v", "error", "-f", "mov", "-codec_whitelist", "aac", "-i", path, "-map", "0:a:0",
                        "-t", "10", "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True)
    return np.frombuffer(r.stdout, np.float32).copy()


def encode(x, path):
    """Save as the game's MP3, in the format of scripts/import_recordings.py, with the silence a clip needs around it."""
    x = np.concatenate([np.zeros(int(SILENCE_BEFORE * SR), np.float32), x, np.zeros(int(SILENCE_AFTER * SR), np.float32)])
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-",
                    "-ac", "1", "-ar", str(SR), "-b:a", "128k", path], input=x.astype(np.float32).tobytes(), check=True)


# ---- the cuts. Each measures a copy at check_sounds' sample rate and cuts the clip itself. ----

def analysis(x):
    return librosa.resample(x, orig_sr=SR, target_sr=C.SR)


def level_db(a):
    return 20 * np.log10(librosa.feature.rms(y=a, frame_length=240, hop_length=C.HOP)[0] + 1e-9)


def band_db(a, lo, hi):
    S = np.abs(librosa.stft(a, n_fft=600, hop_length=C.HOP)) ** 2
    f = librosa.fft_frequencies(sr=C.SR, n_fft=600)
    return 10 * np.log10(S[(f >= lo) & (f < hi)].sum(0) + 1e-10)


def runs(mask):
    """(start, end) of each stretch of True frames."""
    edges = np.flatnonzero(np.diff(np.concatenate([[0], mask.astype(np.int8), [0]])))
    return list(zip(edges[::2], edges[1::2]))


def trim(x):
    """Cut the silence around the sound, leaving room for the fades."""
    db = level_db(analysis(x))
    on = np.nonzero(db > db.max() - 40)[0]
    return x[max(int((on[0] * FRAME - LEAD) * SR), 0): int(((on[-1] + 1) * FRAME + FADE_OUT) * SR)]


def cut_stop(x):
    """A stop said with a vowel after it ("buh"): keep from its burst to a little way into the vowel.

    Starting at the burst also drops any voice before it (d has 20 ms), which check_sounds.stop_tail
    would count as vowel. The vowel is cut 5 ms shorter until the finished clip measures one frame
    under the limit, because the MP3 encoder can move the measure by a frame."""
    def tail(y):
        return C.stop_tail(C.strip(analysis(finish(y)[0])))

    if tail(x) <= C.TAIL_MAX:
        return x
    a = analysis(x)
    vowel = max(runs(C.vowel_frames(a)), key=lambda r: r[1] - r[0])[0]
    burst = int(np.argmax(np.diff(band_db(a, 2000, 12000)[: vowel + 1]))) + 1 if vowel else 0
    start = max(int((burst * FRAME - LEAD) * SR), 0)
    for keep in np.arange(C.TAIL_MAX, 0, -FRAME):
        y = x[start: int((vowel * FRAME + keep) * SR)]
        if tail(y) <= C.TAIL_MAX - FRAME:
            break
    return y


def cut_glide(x):
    """A glide said with a vowel after it ("wuh"): keep the glide and GLIDE_VOWEL of the vowel.

    The vowel starts where F1 first rises past GLIDE_F1 after being below it, as in
    scripts/make_sounds.py, which cuts its w there."""
    a = analysis(x)
    fm = parselmouth.Sound(a.astype(np.float64), sampling_frequency=C.SR).to_formant_burg(
        time_step=FRAME, max_number_of_formants=5, maximum_formant=5500)
    db = level_db(a)
    low = False
    for i in range(len(db)):
        f1 = fm.get_value_at_time(1, i * FRAME)
        if db[i] < db.max() - 25 or f1 != f1:
            continue
        low = low or f1 < GLIDE_F1
        if low and f1 > GLIDE_F1:
            return x[: int((i * FRAME + GLIDE_VOWEL) * SR)]
    sys.exit("the glide never reaches a vowel; nothing was imported")


def cut_held(x, drop):
    """A held sound with breath or room noise around it: the longest stretch within drop dB of its loudest moment."""
    db = level_db(analysis(x))
    spans = []
    for s, e in runs(db > db.max() - drop):
        if spans and (s - spans[-1][1]) * FRAME < HELD_GAP:
            spans[-1][1] = e
        else:
            spans.append([s, e])
    s, e = max(spans, key=lambda r: r[1] - r[0])
    return x[max(int((s * FRAME - LEAD) * SR), 0): int((e * FRAME + FADE_OUT) * SR)]


def voiced_span(x):
    """(start, end) in seconds of the longest stretch where the voice sounds."""
    t, f0 = C.f0_track(analysis(x))
    s, e = max(runs(f0 > 0), key=lambda r: r[1] - r[0])
    return t[s], t[e - 1]


def cut_steady(x):
    """Drop the creak a speaker trails off in: end where her steady voice does."""
    return x[: int((voiced_span(x)[1] + STEADY_TAIL) * SR)]


def cut_voice(x):
    """A word that starts with breath ("hi"): start where the voice does."""
    return trim(x[max(int((voiced_span(x)[0] - VOICE_LEAD) * SR), 0):])


def cut_after(x):
    """A word that starts with a voiced stop ("dear"): start AFTER_VOICE into the voice, past the stop."""
    return trim(x[int((voiced_span(x)[0] + AFTER_VOICE) * SR):])


def cut_voiced(x):
    """The vowel of a word between two consonants with no voice ("foot"): the voiced stretch and a little room."""
    s, e = voiced_span(x)
    return x[max(int((s - VOICED_LEAD) * SR), 0): int((e + VOICED_TAIL) * SR)]


def cut_hum(x):
    """The held hum that ends a word ("ung"): the voiced frames after the vowel's 1.2-4 kHz band has fallen away."""
    a = analysis(x)
    t, f0 = C.f0_track(a)
    tilt = band_db(a, 1200, 4000) - band_db(a, 100, 600)
    voiced = np.interp(np.arange(len(tilt)) * FRAME, t, f0) > 0
    said = tilt[voiced]
    vowel = np.median(said[: max(len(said) // 3, 1)])
    s, e = max(runs(voiced & (tilt < vowel - HUM_DROP)), key=lambda r: r[1] - r[0])
    return x[int((s * FRAME + FADE_IN) * SR): int(e * FRAME * SR)]


CUTS = {"whole": lambda x: x, "stop": cut_stop, "glide": cut_glide, "steady": cut_steady, "voice": cut_voice,
        "after": cut_after, "voiced": cut_voiced, "hum": cut_hum}


def cut(clip, kind, x):
    if kind == "held":
        return cut_held(x, HELD_DROP.get(clip, HELD_DROP_VOICED))
    return CUTS[kind](x)


def finish(x):
    """Fade the ends, then level like scripts/import_recordings.py, which is handed clips already
    cut to the sound: the sound's own mean, not that of the silence kept around it.

    The level is measured after the fades because they take a third of a stop cut to 60 ms."""
    x = x.copy()
    n_in, n_out = int(FADE_IN * SR), int(min(FADE_OUT, len(x) / SR / 4) * SR)
    x[:n_in] *= np.linspace(0, 1, n_in)
    x[-n_out:] *= np.linspace(1, 0, n_out)
    power = (librosa.util.frame(x, frame_length=441, hop_length=441) ** 2).mean(0)
    mean = 10 * np.log10(power[power > power.max() * 1e-4].mean())
    peak = 20 * np.log10(np.abs(x).max())
    gain = min(TARGET_MEAN - mean, MAX_PEAK - peak)
    return x * 10 ** (gain / 20), gain


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--cache", default=os.path.join(tempfile.gettempdir(), "dinospell-kitkit"),
                    help="folder that keeps the downloaded source clips between runs")
    ap.add_argument("--left-out", help="folder to save the clips that fail a check in")
    args = ap.parse_args()
    # A failing check's row can hold phonetic letters, which a Windows console code page cannot write to a pipe.
    sys.stdout.reconfigure(encoding="utf-8")

    game = sorted(f[:-4] for f in os.listdir(OUT) if f.endswith(".mp3"))
    was_recorded = set(C.recorded_clips(OUT))
    read_notice()
    src = fetch(args.cache)

    with tempfile.TemporaryDirectory() as tmp:
        stage, made = os.path.join(tmp, "stage"), os.path.join(tmp, "made")
        os.makedirs(stage)
        os.makedirs(made)
        for clip in game:
            shutil.copy(os.path.join(OUT, f"{clip}.mp3"), stage)
        facts = {}
        for clip, (_, _, kind) in CLIPS.items():
            x, gain = finish(cut(clip, kind, trim(decode(src[clip]))))
            encode(x, os.path.join(made, f"{clip}.mp3"))
            facts[clip] = f"{len(x) / SR:.2f} s, gain {gain:+.1f} dB"

        # Lay every Kitkit clip over the game's clips, then take back each one a check fails, until all pass.
        chosen, why = set(CLIPS) & set(game), {}
        for clip in chosen:
            shutil.copy(os.path.join(made, f"{clip}.mp3"), stage)
        while True:
            with open(os.path.join(stage, "recorded.json"), "w", encoding="utf-8") as f:
                json.dump({**CREDIT, "clips": {c: C.sha1(os.path.join(stage, f"{c}.mp3")) for c in sorted(chosen)}}, f, indent=2)
                f.write("\n")
            failed, by_ear = {}, {}
            for name, what, value, limit, state in C.check(stage)[0]:
                if state == "FAIL" and name in chosen:
                    failed.setdefault(name, f"{what} {value}, needs {limit}")
                if state == "chosen by ear":
                    by_ear[name] = f"{what} {value}, needs {limit}"
            if not failed:
                break
            stale = sorted(set(failed) & was_recorded)
            if stale:
                sys.exit(f"{' '.join(stale)}: recorded clips already in {OUT} that now fail. "
                         "Remake them first: python scripts/make_sounds.py public/sounds " + " ".join(stale))
            for clip, reason in failed.items():
                chosen.discard(clip)
                why[clip] = reason
                shutil.copy(os.path.join(OUT, f"{clip}.mp3"), stage)

        for clip in sorted(chosen):
            shutil.copy(os.path.join(made, f"{clip}.mp3"), OUT)
        shutil.copy(os.path.join(stage, "recorded.json"), OUT)
        if args.left_out:
            os.makedirs(args.left_out, exist_ok=True)
            for clip in why:
                shutil.copy(os.path.join(made, f"{clip}.mp3"), args.left_out)

    for clip in game:
        if clip in chosen:
            print(f"{clip:4} recorded  {facts[clip]}" + (f"; chosen by ear: {by_ear[clip]}" if clip in by_ear else ""))
        elif clip in why:
            print(f"{clip:4} machine   Kitkit School's clip fails: {why[clip]}")
        else:
            print(f"{clip:4} machine   Kitkit School has no clip")
    print(f"\n{len(chosen)} of {len(game)} letter sounds are recordings; recorded.json lists them.")


if __name__ == "__main__":
    main()
