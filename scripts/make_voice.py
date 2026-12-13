"""Make Bip's voice clips with the free, open-source Kokoro voice model.

Usage: python scripts/make_voice.py lines.json public/voice

Reads the lines from scripts/list-lines.ts, makes one MP3 per line (skipping
clips that already exist), adds a light robot effect, removes clips no longer
used, and writes public/voice/manifest.json (line key -> file name).
Runs in GitHub Actions (.github/workflows/voice.yml); no API keys or accounts.
"""

import hashlib
import json
import os
import subprocess
import sys
import tempfile

import numpy as np
import soundfile as sf
from kokoro import KPipeline

VOICE = os.environ.get("BIP_VOICE", "af_heart")
SPEED = float(os.environ.get("BIP_SPEED", "0.92"))
SLOW_SPEED = float(os.environ.get("BIP_SLOW_SPEED", "0.72"))
# Pure letter sounds: extra slow, louder, and clean (no robot effect) so they are easy to hear.
PURE_SPEED = float(os.environ.get("BIP_PURE_SPEED", "0.55"))
PURE_FILTER = os.environ.get("BIP_PURE_FILTER", "volume=1.8,alimiter=limit=0.95")
# Light robot effect: a 5% pitch lift (same speed) and a very short metallic echo.
EFFECT = os.environ.get(
    "BIP_EFFECT",
    "asetrate=24000*1.05,aresample=24000,atempo=1/1.05,aecho=0.8:0.5:6:0.18",
)
RATE = 24000


def file_for(key: str) -> str:
    settings = f"{VOICE}|{SPEED}|{SLOW_SPEED}|{EFFECT}"
    if key.startswith("pure|"):
        settings = f"{VOICE}|{PURE_SPEED}|{PURE_FILTER}"
    return hashlib.sha1(f"{settings}|{key}".encode()).hexdigest()[:12] + ".mp3"


def main() -> None:
    lines_path, out_dir = sys.argv[1], sys.argv[2]
    os.makedirs(out_dir, exist_ok=True)
    lines = json.load(open(lines_path, encoding="utf-8"))
    pipe = KPipeline(lang_code="a")  # American English

    manifest = {}
    made = 0
    for line in lines:
        name = file_for(line["key"])
        manifest[line["key"]] = name
        dest = os.path.join(out_dir, name)
        if os.path.exists(dest):
            continue
        pure = line.get("pure", False)
        speed = PURE_SPEED if pure else SLOW_SPEED if line["slow"] else SPEED
        chunks = [a for _, _, a in pipe(line["text"], voice=VOICE, speed=speed) if a is not None]
        if not chunks:
            print(f"WARN no audio for {line['key']!r}", file=sys.stderr)
            continue
        audio = np.concatenate([np.asarray(c, dtype=np.float32) for c in chunks])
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
