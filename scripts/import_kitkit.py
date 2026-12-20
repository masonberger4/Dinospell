#!/usr/bin/env python3
"""Bring Kitkit School's recorded letter sounds into the game.

Kitkit School (Copyright 2018 Enuma, Inc; Apache License 2.0 and CC BY 4.0) teaches phonics
with a person's recording of each letter sound. The recordings sit inside its 1.49 GB Android
app on GitHub. This script reads only the 33 clips the game can use out of that file, with
HTTP range requests, and never saves the app file.

    python scripts/import_kitkit.py [--cache DIR] [--left-out DIR]

Each clip is cut to the sound, leveled like scripts/import_recordings.py and given short
fades. A vowel said after a stop ("buh") is cut to the 50 ms scripts/check_sounds.py allows.
w is the take from Kitkit School's egg quiz game, said "wuh", cut 40 ms into its vowel: its
letter-sound w is held with no vowel after it, which is the vowel oo, and is heard as "oo".
y is the take from Kitkit School's bird game: its letter-sound y is held at the vowel of "ee"
(F1 240 Hz, F2 2,900 Hz) and is heard as "ee"; the bird game's slides from there into a vowel.
Kitkit School's l and v are held and end without a vowel, so they need no such cut.
Nothing is stretched, pitch-shifted or filtered.

A clip replaces the machine-made public/sounds/<clip>.mp3 only when every check in
scripts/check_sounds.py passes for it, or when it is one the project's owner chose by ear
(check_sounds.BY_EAR). public/sounds/recorded.json lists the clips used, each with the SHA-1
of its file.
Every other sound keeps the clip it has: the five Kitkit School has no clip for (th as in
thumb, ng, igh, or, yoo) and any clip that fails a check. --left-out saves the failing clips
in DIR, to listen to them.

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
# game clip: (file inside the app, its CRC-32 there, how it is cut).
#   stop   said with a vowel after it (b, d, g and q): the vowel is cut to the tail check_sounds allows
#   glide  w said with a vowel after it: cut a little way into the vowel
#   whole  only the silence around it is cut. Its j, k, p and t end without a vowel.
# Kitkit School's th is the voiced th of "this", the game's dh. Its c and k are both k.
CLIPS = {
    "a": (LETTER.format("a"), 0xE41E5134, "whole"), "b": (LETTER.format("b"), 0x63A69811, "stop"),
    "d": (LETTER.format("d"), 0x1DF461DD, "stop"), "e": (LETTER.format("e"), 0xAAE24C91, "whole"),
    "f": (LETTER.format("f"), 0xABB38AF6, "whole"), "g": (LETTER.format("g"), 0x89CAF8D9, "stop"),
    "h": (LETTER.format("h"), 0xE3B277FF, "whole"), "i": (LETTER.format("i"), 0x4D876E14, "whole"),
    "j": (LETTER.format("j"), 0x9ACB3AAD, "whole"), "k": (LETTER.format("k"), 0xF96D1B84, "whole"),
    "l": (LETTER.format("l"), 0xCD762DE0, "whole"), "m": (LETTER.format("m"), 0x77E8BD36, "whole"),
    "n": (LETTER.format("n"), 0x88940D8E, "whole"), "o": (LETTER.format("o"), 0xD0CF93EC, "whole"),
    "p": (LETTER.format("p"), 0x1733B0D6, "whole"), "kw": (LETTER.format("q"), 0xF9D139EF, "stop"),
    "r": (LETTER.format("r"), 0x6621C00E, "whole"), "s": (LETTER.format("s"), 0x33A1048D, "whole"),
    "t": (LETTER.format("t"), 0x2791E28E, "whole"), "u": (LETTER.format("u"), 0xD8A88B8D, "whole"),
    "v": (LETTER.format("v"), 0xB8D8F4B0, "whole"), "w": (EGG.format("w"), 0x98D6108F, "glide"),
    "ks": (LETTER.format("x"), 0xC91B356D, "whole"), "y": (BIRD.format("y"), 0xD30AED7B, "whole"),
    "z": (LETTER.format("z"), 0xD662F16F, "whole"), "ch": (LETTER.format("ch"), 0x2A2BB916, "whole"),
    "sh": (LETTER.format("sh"), 0x96A4CF64, "whole"), "dh": (LETTER.format("th"), 0xD40F1B61, "whole"),
    "ai": (WORD.format("ai"), 0x84A5BC95, "whole"), "oa": (WORD.format("oa"), 0xDEA8A279, "whole"),
    "oo": (WORD.format("oo"), 0x781CF197, "whole"), "ar": (WORD.format("ar"), 0x62807097, "whole"),
    "ee": (WORD.format("ee"), 0xA4BE5C4D, "whole"),
}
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


CUTS = {"whole": lambda x: x, "stop": cut_stop, "glide": cut_glide}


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
            x, gain = finish(CUTS[kind](trim(decode(src[clip]))))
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
