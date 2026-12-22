"""Make Bip's voice clips with the free, open-source Kokoro voice model.

Usage: python scripts/make_voice.py lines.json public/voice
       python scripts/make_voice.py --check lines.json public/voice
       python scripts/make_voice.py --tidy public/voice

Reads the lines from scripts/list-lines.ts, makes one MP3 per line (skipping
clips that already exist), removes clips no longer
used, and writes public/voice/manifest.json (line key -> file name).
Runs in GitHub Actions (.github/workflows/voice.yml); no API keys or accounts.

--check makes nothing and needs no voice model: it prints needed=true when a
line has no clip, a clip was made with other settings, or a clip is no longer
used, and needed=false otherwise.

--tidy re-trims the clips already in the folder (needs only numpy and ffmpeg).
"""

import hashlib
import json
import os
import subprocess
import sys

VOICE = os.environ.get("BIP_VOICE", "af_heart")
SPEED = float(os.environ.get("BIP_SPEED", "0.92"))
# Pure letter sounds: extra slow, louder, and clean (no robot effect) so they are easy to hear.
PURE_SPEED = float(os.environ.get("BIP_PURE_SPEED", "0.55"))
PURE_FILTER = os.environ.get("BIP_PURE_FILTER", "volume=1.8,alimiter=limit=0.95")
# No voice effect: Mase prefers Bip's natural voice (the robot is the picture).
# Set BIP_EFFECT to an ffmpeg audio filter to add one back.
EFFECT = os.environ.get("BIP_EFFECT", "anull")
RATE = 24000
# Kokoro leaves about 0.4 s of silence before a line and 0.55 s after it, which made Bip slow to
# answer and put a second of dead air between lines. Every clip is cut to this much instead.
EDGE = 0.1  # seconds
# As loud as the word clips (scripts/make_words.py), which play right after a line.
TARGET_MEAN, MAX_PEAK = -20.0, -1.5  # dB


def file_for(key: str) -> str:
    settings = f"{VOICE}|{SPEED}|0.72|{EFFECT}"  # 0.72: a slow speed no longer used, kept so clip names stay the same
    if key.startswith("pure|"):
        settings = f"{VOICE}|{PURE_SPEED}|{PURE_FILTER}"
    return hashlib.sha1(f"{settings}|{key}".encode()).hexdigest()[:12] + ".mp3"


def check(lines: list, out_dir: str) -> None:
    try:
        manifest = json.load(open(os.path.join(out_dir, "manifest.json"), encoding="utf-8"))
    except FileNotFoundError:
        manifest = {}
    keys = {line["key"] for line in lines}
    to_make = [k for k in keys if manifest.get(k) != file_for(k) or not os.path.exists(os.path.join(out_dir, file_for(k)))]
    unused = [k for k in manifest if k not in keys]
    print(f"{len(to_make)} clips to make, {len(unused)} no longer used", file=sys.stderr)
    print(f"needed={'true' if to_make or unused else 'false'}")


def tidy(audio):
    """The line with EDGE seconds of silence at each end, at the loudness of the word clips."""
    import numpy as np

    hop = RATE // 200  # 5 ms
    n = len(audio) // hop
    power = (audio[: n * hop].reshape(n, hop) ** 2).mean(1)
    # 45 dB under the loudest moment, so a soft first "h" or last "s" is not cut off.
    loud = np.flatnonzero(power > power.max() * 10 ** -4.5)
    audio = audio[loud[0] * hop : (loud[-1] + 1) * hop].copy()
    fade = hop
    audio[:fade] *= np.linspace(0, 1, fade, dtype=np.float32)
    audio[-fade:] *= np.linspace(1, 0, fade, dtype=np.float32)
    mean = 10 * np.log10(power[power > power.max() * 1e-4].mean())
    gain = min(TARGET_MEAN - mean, MAX_PEAK - 20 * np.log10(np.abs(audio).max()))
    pad = np.zeros(int(RATE * EDGE), dtype=np.float32)
    return np.concatenate([pad, audio * 10 ** (gain / 20), pad]).astype(np.float32)


def encode(audio, dest: str, effect: str) -> None:
    subprocess.run(
        ["ffmpeg", "-loglevel", "error", "-y", "-f", "f32le", "-ar", str(RATE), "-ac", "1", "-i", "-",
         "-af", effect, "-ac", "1", "-b:a", "96k", dest],
        input=audio.tobytes(), check=True,
    )


def tidy_folder(out_dir: str) -> None:
    import numpy as np

    for f in sorted(os.listdir(out_dir)):
        if not f.endswith(".mp3"):
            continue
        path = os.path.join(out_dir, f)
        raw = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", path, "-f", "f32le", "-ar", str(RATE), "-ac", "1", "-"],
                             capture_output=True, check=True).stdout
        encode(tidy(np.frombuffer(raw, np.float32)), path, "anull")


def main() -> None:
    if sys.argv[1] == "--tidy":
        tidy_folder(sys.argv[2])
        return
    if sys.argv[1] == "--check":
        lines_path, out_dir = sys.argv[2], sys.argv[3]
        check(json.load(open(lines_path, encoding="utf-8")), out_dir)
        return
    # The voice model and its audio libraries load only when clips are made, so --check runs without them.
    import numpy as np
    from kokoro import KPipeline

    lines_path, out_dir = sys.argv[1], sys.argv[2]
    os.makedirs(out_dir, exist_ok=True)
    lines = json.load(open(lines_path, encoding="utf-8"))
    pipe = KPipeline(lang_code="a")  # American English

    manifest = {}
    made = 0
    silent = []
    for line in lines:
        name = file_for(line["key"])
        manifest[line["key"]] = name
        dest = os.path.join(out_dir, name)
        if os.path.exists(dest):
            continue
        pure = line.get("pure", False)
        speed = PURE_SPEED if pure else SPEED
        chunks = [a for _, _, a in pipe(line["text"], voice=VOICE, speed=speed) if a is not None]
        audio = np.concatenate([np.asarray(c, dtype=np.float32) for c in chunks]) if chunks else np.zeros(0, dtype=np.float32)
        # Kokoro sometimes returns nothing for a line (a short one such as "Teamwork! That's it!"): never ship it as a missing clip.
        if audio.size == 0 or float(np.max(np.abs(audio))) < 0.01:
            silent.append(line["key"])
            del manifest[line["key"]]
            continue
        encode(audio if pure else tidy(audio), dest, PURE_FILTER if pure else EFFECT)
        made += 1

    if silent:
        names = "\n".join(f"  {k!r}" for k in silent)
        sys.exit(f"ERROR {len(silent)} clip(s) came out silent; reword these lines in src/lines.ts:\n{names}")

    keep = set(manifest.values())
    removed = 0
    for f in os.listdir(out_dir):
        if f.endswith(".mp3") and f not in keep:
            os.remove(os.path.join(out_dir, f))
            removed += 1
    with open(os.path.join(out_dir, "manifest.json"), "w", encoding="utf-8") as fh:
        json.dump(manifest, fh, ensure_ascii=False, indent=1, sort_keys=True)
    print(f"{len(lines)} lines, {made} new clips, {removed} removed")


if __name__ == "__main__":
    main()
