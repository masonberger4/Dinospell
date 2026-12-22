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

How a line is said: the owner compared five deliveries by ear and picked this
one, slow and lively. Left alone, Kokoro runs short sentences together ("Yes!
You fixed it!") and leaves about a second of silence around every line. So each
sentence is made on its own, slowed, with its rise and fall in pitch widened,
and joined to the next after a set pause.

Needs: scripts/voice-requirements.txt; ffmpeg. The model files are fetched on first use.
"""

import hashlib
import json
import os
import re
import subprocess
import sys
import urllib.request

VOICE = "af_heart"
SPEED = 0.8
LIVELY = 1.25  # how far the pitch moves from its middle, against Kokoro's own 1
PAUSE = 0.35  # seconds between two sentences of a line
# Frames (25 ms each) the model spends on the silence before a sentence and on its last mark.
# Left at its own 20 or so, slowed speech gets a stray "uh" before it ("ROAR" was heard as "Aurora")
# and a stray "s" after it ("grumbles"). With a LEAD of 10 the first sound is lost ("Rusty" as "Astia").
LEAD, TAIL = 15, 3
EDGE = 0.1  # seconds of silence at each end of a clip
# As loud as the word clips (scripts/make_words.py), which play right after a line.
TARGET_MEAN, MAX_PEAK = -20.0, -1.5  # dB
RATE = 24000
HOP = RATE // 200  # 5 ms

# Sounds Kokoro would spell out ("Grr" came out as "gee are are"), in its own phonemes.
# They keep nearly normal speed: slowed down, "Grr" was heard as two syllables.
SOUNDS = {"Grr": "ɡɹˈɜɹ", "Brr": "bɹˈɜɹ", "Hmm": "hˈʌm"}
SOUND_SPEED = 0.92

MODEL_URL = "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/"
CACHE = os.path.expanduser(os.environ.get("KOKORO_CACHE", "~/.cache/kokoro-onnx"))
# Names inside the model file: each phoneme's length in frames, and the pitch curve.
LENGTHS, PITCH = "/encoder/Clip_output_0", "/encoder/Reshape_output_0"


def file_for(key: str) -> str:
    said = [SOUNDS[w] for w in re.findall(r"\w+", key) if w in SOUNDS]
    settings = "|".join(map(str, [VOICE, SPEED, LIVELY, PAUSE, LEAD, TAIL, *said]))
    return hashlib.sha1(f"{settings}|{key}".encode()).hexdigest()[:12] + ".mp3"


def sentences(text: str) -> list:
    """The parts of a line that get a pause between them. "T. rex" is not the end of a sentence."""
    return re.split(r"(?<=[.!?:])(?<!\bT\.)\s+", text.strip())


class Bip:
    """Kokoro with two extra controls: the length of each phoneme, and the pitch curve."""

    def __init__(self) -> None:
        from importlib.resources import files

        import numpy as np
        from misaki import en, espeak

        self.voices = np.load(self.fetch("voices-v1.0.bin"))[VOICE].astype(np.float32)
        self.lengths_model, self.voice_model = self.open_model(self.fetch("kokoro-v1.0.onnx"))
        self.vocab = json.loads(files("kokoro_onnx").joinpath("config.json").read_text(encoding="utf-8"))["vocab"]
        self.g2p = en.G2P(trf=False, british=False, fallback=espeak.EspeakFallback(british=False))

    @staticmethod
    def fetch(name: str) -> str:
        path = os.path.join(CACHE, name)
        if not os.path.exists(path):
            os.makedirs(CACHE, exist_ok=True)
            urllib.request.urlretrieve(MODEL_URL + name, path + ".part")
            os.replace(path + ".part", path)
        return path

    @staticmethod
    def open_model(path: str) -> tuple:
        """The part that only works out phoneme lengths, and the whole voice.

        `speed` becomes one value per phoneme, and `pitch_by` multiplies the pitch curve.
        """
        import onnx
        import onnxruntime as ort
        from onnx import TensorProto, helper

        model = onnx.load(path)
        graph = model.graph
        next(i for i in graph.input if i.name == "speed").CopyFrom(
            helper.make_tensor_value_info("speed", TensorProto.FLOAT, ["n"]))

        # Only the steps that lead to the lengths: they take a fraction of the time.
        short = onnx.ModelProto()
        short.CopyFrom(model)
        wanted, steps = {LENGTHS}, []
        for node in reversed(graph.node):
            if wanted & set(node.output):
                steps.append(node)
                wanted |= set(node.input)
        for field in ("node", "output", "initializer"):
            short.graph.ClearField(field)
        short.graph.node.extend(reversed(steps))
        short.graph.initializer.extend(i for i in graph.initializer if i.name in wanted)
        short.graph.output.append(helper.make_tensor_value_info(LENGTHS, TensorProto.FLOAT, None))

        for node in graph.node:
            for i, name in enumerate(node.input):
                if name == PITCH:
                    node.input[i] = "pitch_used"
        at = next(i for i, node in enumerate(graph.node) if PITCH in node.output)
        graph.node.insert(at + 1, helper.make_node("Mul", [PITCH, "pitch_by"], ["pitch_used"]))
        graph.input.append(helper.make_tensor_value_info("pitch_by", TensorProto.FLOAT, ["b", "f"]))
        graph.output.append(helper.make_tensor_value_info(PITCH, TensorProto.FLOAT, None))

        return tuple(ort.InferenceSession(m.SerializeToString(), providers=["CPUExecutionProvider"]) for m in (short, model))

    def sentence(self, text: str):
        """One sentence, slow and lively, with no silence around it."""
        import numpy as np

        alone = text.strip(" .!?:")
        speed = SOUND_SPEED if alone in SOUNDS else SPEED
        phonemes = self.g2p(re.sub(r"\w+", lambda m: f"[{m[0]}](/{SOUNDS[m[0]]}/)" if m[0] in SOUNDS else m[0], text))[0]
        unknown = sorted({c for c in phonemes if c not in self.vocab})
        if unknown:
            raise ValueError(f"{text!r}: not in Kokoro's vocabulary: {' '.join(unknown)}")
        given = {
            "tokens": np.array([[0, *(self.vocab[c] for c in phonemes), 0]], np.int64),
            "style": self.voices[len(phonemes) - 1],
        }
        fine = 0.05  # at this speed the model's rounding to whole frames no longer matters
        lengths = self.lengths_model.run([LENGTHS], {**given, "speed": np.array([fine], np.float32)})[0].ravel() * fine
        frames = np.maximum(np.round(lengths / speed), 1)
        frames[0], frames[-2] = LEAD, min(frames[-2], TAIL)
        given["speed"] = np.maximum(lengths / frames, 1e-4).astype(np.float32)

        pitch = self.voice_model.run([PITCH], {**given, "pitch_by": np.ones((1, 1), np.float32)})[0].ravel()
        voiced = pitch > 60
        by = np.ones_like(pitch)
        if voiced.any():
            middle = np.exp(np.log(pitch[voiced]).mean())
            by[voiced] = np.clip((pitch[voiced] / middle) ** (LIVELY - 1), 0.75, 1.45)
        audio = self.voice_model.run(["audio"], {**given, "pitch_by": by[None]})[0].ravel()
        return trim(audio)

    def line(self, text: str):
        """A whole line at the loudness of the word clips, or None if the model gave only silence."""
        import numpy as np

        parts = [self.sentence(s) for s in sentences(text)]
        if any(p is None for p in parts):
            return None
        joined = [parts[0]]
        for part in parts[1:]:
            joined += [np.zeros(int(PAUSE * RATE), np.float32), part]
        audio = np.concatenate(joined)
        n = len(audio) // 240
        power = (audio[: n * 240].reshape(n, 240) ** 2).mean(1)
        mean = 10 * np.log10(power[power > power.max() * 1e-4].mean())
        gain = min(TARGET_MEAN - mean, MAX_PEAK - 20 * np.log10(np.abs(audio).max()))
        edge = np.zeros(int(EDGE * RATE), np.float32)
        return np.concatenate([edge, audio * 10 ** (gain / 20), edge]).astype(np.float32)


def trim(audio):
    """Cut the silence at both ends, keeping 25 ms for soft first and last sounds. None if it is all silence."""
    import numpy as np

    if audio.size == 0 or float(np.abs(audio).max()) < 0.01:
        return None
    n = len(audio) // HOP
    power = (audio[: n * HOP].reshape(n, HOP) ** 2).mean(1)
    loud = np.flatnonzero(power > power.max() * 10**-4.2)
    audio = audio[max(0, loud[0] - 5) * HOP : (loud[-1] + 6) * HOP].astype(np.float32)
    audio[:HOP] *= np.linspace(0, 1, HOP, dtype=np.float32)
    audio[-HOP:] *= np.linspace(1, 0, HOP, dtype=np.float32)
    return audio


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

    lines_path, out_dir = sys.argv[1], sys.argv[2]
    os.makedirs(out_dir, exist_ok=True)
    lines = json.load(open(lines_path, encoding="utf-8"))
    bip = None  # the voice model loads only when a clip has to be made

    manifest = {}
    made = 0
    silent = []
    for line in lines:
        name = file_for(line["key"])
        dest = os.path.join(out_dir, name)
        if not os.path.exists(dest):
            bip = bip or Bip()
            audio = bip.line(line["text"])
            # Kokoro sometimes returns nothing for a line: never ship it as a missing clip.
            if audio is None:
                silent.append(line["key"])
                continue
            subprocess.run(
                ["ffmpeg", "-loglevel", "error", "-y", "-f", "f32le", "-ar", str(RATE), "-ac", "1", "-i", "-", "-b:a", "96k", dest],
                input=audio.tobytes(), check=True,
            )
            made += 1
        manifest[line["key"]] = name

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
