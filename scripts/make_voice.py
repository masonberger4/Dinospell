"""Make Bip's voice clips with the free, open-source Kokoro voice model.

Usage: python scripts/make_voice.py lines.json public/voice
       python scripts/make_voice.py --check lines.json public/voice

Reads the lines from scripts/list-lines.ts, makes one MP3 per line (skipping
clips that already exist), removes clips no longer
used, and writes public/voice/manifest.json (line key -> file name).
Runs in GitHub Actions (.github/workflows/voice.yml); no API keys or accounts.

--check makes nothing and needs no voice model: it prints needed=true when a
line has no clip, a clip was made with other settings, or a clip is no longer
used, and needed=false otherwise.
"""

import hashlib
import json
import os
import subprocess
import sys
import tempfile

VOICE = os.environ.get("BIP_VOICE", "af_heart")
SPEED = float(os.environ.get("BIP_SPEED", "0.92"))
SLOW_SPEED = float(os.environ.get("BIP_SLOW_SPEED", "0.72"))
# Pure letter sounds: extra slow, louder, and clean (no robot effect) so they are easy to hear.
PURE_SPEED = float(os.environ.get("BIP_PURE_SPEED", "0.55"))
PURE_FILTER = os.environ.get("BIP_PURE_FILTER", "volume=1.8,alimiter=limit=0.95")
# No voice effect: Mase prefers Bip's natural voice (the robot is the picture).
# Set BIP_EFFECT to an ffmpeg audio filter to add one back.
EFFECT = os.environ.get("BIP_EFFECT", "anull")
RATE = 24000


def file_for(key: str) -> str:
    settings = f"{VOICE}|{SPEED}|{SLOW_SPEED}|{EFFECT}"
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


def main() -> None:
    if sys.argv[1] == "--check":
        lines_path, out_dir = sys.argv[2], sys.argv[3]
        check(json.load(open(lines_path, encoding="utf-8")), out_dir)
        return
    # The voice model and its audio libraries load only when clips are made, so --check runs without them.
    import numpy as np
    import soundfile as sf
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
        speed = PURE_SPEED if pure else SLOW_SPEED if line["slow"] else SPEED
        chunks = [a for _, _, a in pipe(line["text"], voice=VOICE, speed=speed) if a is not None]
        audio = np.concatenate([np.asarray(c, dtype=np.float32) for c in chunks]) if chunks else np.zeros(0, dtype=np.float32)
        # Kokoro sometimes returns nothing for a line (a short one such as "Teamwork! That's it!"): never ship it as a missing clip.
        if audio.size == 0 or float(np.max(np.abs(audio))) < 0.01:
            silent.append(line["key"])
            del manifest[line["key"]]
            continue
        pad = np.zeros(int(RATE * 0.08), dtype=np.float32)
        audio = np.concatenate([pad, audio, pad])
        with tempfile.NamedTemporaryFile(suffix=".wav") as tmp:
            sf.write(tmp.name, audio, RATE)
            subprocess.run(
                ["ffmpeg", "-loglevel", "error", "-y", "-i", tmp.name, "-af", PURE_FILTER if pure else EFFECT,
                 "-ac", "1", "-b:a", "64k", dest],
                check=True,
            )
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
