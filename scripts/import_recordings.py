#!/usr/bin/env python3
"""Turn the owner's recorded letter sounds into the game's clips.

The recorder page (public/record/, live at /record/) saves a zip of <clip>.wav
files, already cut to the sound. This script only levels the volume and adds
tiny fades so nothing clicks; no other effects (the owner wants the sounds natural).

    python3 scripts/import_recordings.py path/to/dinospell-sounds-*.zip

Each <clip>.wav becomes public/sounds/<clip>.mp3, replacing the generated one.
Needs ffmpeg.
"""
import os
import re
import subprocess
import sys
import tempfile
import zipfile

TARGET_MEAN = -20.0  # dB, about the level of the existing clips
MAX_PEAK = -1.5      # dB, never louder than this
OUT = os.path.join(os.path.dirname(__file__), "..", "public", "sounds")


def levels(path):
    r = subprocess.run(["ffmpeg", "-hide_banner", "-i", path, "-af", "volumedetect", "-f", "null", "-"],
                       capture_output=True, text=True)
    mean = float(re.search(r"mean_volume: (-?[\d.]+)", r.stderr).group(1))
    peak = float(re.search(r"max_volume: (-?[\d.]+)", r.stderr).group(1))
    dur = float(re.search(r"Duration: (\d+):(\d+):([\d.]+)", r.stderr).group(3))
    return mean, peak, dur


def convert(src, clip):
    mean, peak, dur = levels(src)
    gain = min(TARGET_MEAN - mean, MAX_PEAK - peak)
    fade_out = min(0.04, dur / 4)
    af = f"volume={gain:.2f}dB,afade=t=in:d=0.01,afade=t=out:st={max(0, dur - fade_out):.3f}:d={fade_out:.3f}"
    dst = os.path.join(OUT, f"{clip}.mp3")
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", src, "-af", af, "-ac", "1", "-ar", "44100",
                    "-b:a", "128k", dst], check=True)
    print(f"{clip:4} {dur:4.2f}s  gain {gain:+5.1f} dB")


def main(paths):
    known = {f[:-4] for f in os.listdir(OUT) if f.endswith(".mp3")}
    with tempfile.TemporaryDirectory() as tmp:
        wavs = []
        for p in paths:
            if p.endswith(".zip"):
                with zipfile.ZipFile(p) as z:
                    for n in z.namelist():
                        if n.endswith(".wav") and "/" not in n and ".." not in n:
                            z.extract(n, tmp)
                            wavs.append(os.path.join(tmp, n))
            else:
                wavs.append(p)
        for w in sorted(wavs):
            clip = os.path.basename(w)[:-4]
            if clip not in known:
                print(f"skip {clip}: not a clip the game uses")
                continue
            convert(w, clip)


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    main(sys.argv[1:])
