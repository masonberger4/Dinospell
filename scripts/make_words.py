#!/usr/bin/env python3
"""Make the clips of the words the child spells and reads: public/words/<word>.mp3.

    python scripts/make_words.py [--part K/N] [word ...]     (default: the clips that are missing)

A voice model says a word on its own badly: Bip's voice put a stray "uh" before it when slowed
down, clipped it at normal speed, and said short i and short e so low that "pin" was heard as
"pen" and "pen" as "pan". So each word is said inside a sentence ("The word is: pin.") and cut
out at the pause before it, by the Kokoro voice af_sarah, whose short vowels are heard right.
Nothing is slowed down, stretched or filtered. like-<word>.mp3 is the picture word after a letter
sound ("Like duck."), made the same way.

A word with no entry in SAY is an error: add its pronunciation, in Kokoro's American phonemes.
src/words.test.ts fails while a word the game says has no clip.

Needs: pip install kokoro-onnx librosa praat-parselmouth soundfile; ffmpeg. The model files are fetched by make_sounds.py.
"""

import os
import subprocess
import sys

import numpy as np

import make_sounds

SR = 24000
HOP = 120  # 5 ms
VOICE = "af_sarah"
OUT = os.path.join(os.path.dirname(__file__), "..", "public", "words")
TARGET_MEAN, MAX_PEAK = -20.0, -1.5  # dB, as scripts/import_recordings.py
SILENCE_BEFORE, SILENCE_AFTER = 0.15, 0.08  # browsers can swallow the first moments of a clip

# The sentence a word is cut from: (phonemes, speed).
IS = ("ðə wˈɜɹd ɪz: {}.", 0.85)
SAY_IT = ("nˈW ju sˈA: {}.", 0.8)
# Words speech recognition heard right only this way ("chin" was heard as "chen", "tin" as "ten").
# "fur" at the usual speed leaves no pause to cut at.
SENTENCE = {"chin": SAY_IT, "tin": (IS[0], 0.7), "fur": (IS[0], 0.8)}

SAY = dict(
    line.split()
    for line in """
air ˈɛɹ
apple ˈæpᵊl
at ˈæt
ball bˈɔl
bang bˈæŋ
bank bˈæŋk
beach bˈiʧ
beard bˈɪɹd
bed bˈɛd
bee bˈi
bell bˈɛl
belt bˈɛlt
best bˈɛst
big bˈɪɡ
bike bˈIk
bird bˈɜɹd
blank blˈæŋk
blow blˈO
blue blˈu
boat bˈOt
boil bˈYl
bone bˈOn
book bˈʊk
box bˈɑks
boy bˈY
bring bɹˈɪŋ
brown bɹˈWn
burn bˈɜɹn
bus bˈʌs
buzz bˈʌz
cake kˈAk
can kˈæn
cap kˈæp
cape kˈAp
car kˈɑɹ
cat kˈæt
catch kˈæʧ
chair ʧˈɛɹ
chew ʧˈu
chick ʧˈɪk
chimp ʧˈɪmp
chin ʧˈɪn
chip ʧˈɪp
chop ʧˈɑp
clap klˈæp
claw klˈɔ
cloud klˈWd
clue klˈu
coat kˈOt
cod kˈɑd
coin kˈYn
cook kˈʊk
corn kˈɔɹn
cow kˈW
crab kɹˈæb
crash kɹˈæʃ
cried kɹˈId
cub kˈʌb
cube kjˈub
cup kˈʌp
cute kjˈut
dad dˈæd
day dˈA
dig dˈɪɡ
dip dˈɪp
dirt dˈɜɹt
dog dˈɔɡ
doll dˈɑl
dolphin dˈɑlfən
down dˈWn
draw dɹˈɔ
dream dɹˈim
dress dɹˈɛs
drink dɹˈɪŋk
drum dɹˈʌm
duck dˈʌk
ear ˈɪɹ
eat ˈit
egg ˈɛɡ
fair fˈɛɹ
fan fˈæn
fang fˈæŋ
feet fˈit
fell fˈɛl
fern fˈɜɹn
fetch fˈɛʧ
first fˈɜɹst
fish fˈɪʃ
five fˈIv
fizz fˈɪz
flag flˈæɡ
flew flˈu
food fˈud
foot fˈʊt
fork fˈɔɹk
fox fˈɑks
fresh fɹˈɛʃ
fried fɹˈId
frog fɹˈɔɡ
fun fˈʌn
fur fˈɜɹ
game ɡˈAm
gate ɡˈAt
gift ɡˈɪft
girl ɡˈɜɹl
glue ɡlˈu
goat ɡˈOt
gong ɡˈɔŋ
good ɡˈʊd
got ɡˈɑt
graph ɡɹˈæf
grew ɡɹˈu
grow ɡɹˈO
hair hˈɛɹ
hand hˈænd
hang hˈæŋ
hat hˈæt
hatch hˈæʧ
hear hˈɪɹ
help hˈɛlp
her hˈɜɹ
home hˈOm
hop hˈɑp
hope hˈOp
hug hˈʌɡ
hung hˈʌŋ
hurt hˈɜɹt
in ˈɪn
insect ˈɪnsˌɛkt
it ˈɪt
jam ʤˈæm
jar ʤˈɑɹ
jaw ʤˈɔ
jet ʤˈɛt
join ʤˈYn
joy ʤˈY
jump ʤˈʌmp
kick kˈɪk
kid kˈɪd
king kˈɪŋ
kit kˈɪt
kite kˈIt
lamp lˈæmp
leaf lˈif
leg lˈɛɡ
light lˈIt
lion lˈIən
lip lˈɪp
long lˈɔŋ
look lˈʊk
loud lˈWd
lung lˈʌŋ
made mˈAd
man mˈæn
map mˈæp
mat mˈæt
match mˈæʧ
milk mˈɪlk
miss mˈɪs
moon mˈun
morph mˈɔɹf
moth mˈɔθ
mouse mˈWs
much mˈʌʧ
mud mˈʌd
muffin mˈʌfᵊn
mule mjˈul
nap nˈæp
near nˈɪɹ
neck nˈɛk
nest nˈɛst
net nˈɛt
never nˈɛvəɹ
new nˈu
night nˈIt
nose nˈOz
not nˈɑt
note nˈOt
now nˈW
octopus ˈɑktəpəs
oil ˈYl
out ˈWt
owl ˈWl
pair pˈɛɹ
park pˈɑɹk
pat pˈæt
patch pˈæʧ
paw pˈɔ
pen pˈɛn
pet pˈɛt
phone fˈOn
pie pˈI
pig pˈɪɡ
pin pˈɪn
pine pˈIn
pink pˈɪŋk
pit pˈɪt
play plˈA
plum plˈʌm
point pˈYnt
pond pˈɑnd
pong pˈɔŋ
pot pˈɑt
puff pˈʌf
queen kwˈin
quit kwˈɪt
quiz kwˈɪz
rabbit ɹˈæbət
rain ɹˈAn
rang ɹˈæŋ
rat ɹˈæt
red ɹˈɛd
rich ɹˈɪʧ
ride ɹˈId
ring ɹˈɪŋ
river ɹˈɪvəɹ
rock ɹˈɑk
rope ɹˈOp
round ɹˈWnd
run ɹˈʌn
sand sˈænd
sap sˈæp
sat sˈæt
saw sˈɔ
say sˈA
seat sˈit
see sˈi
sheep ʃˈip
ship ʃˈɪp
shirt ʃˈɜɹt
shop ʃˈɑp
shout ʃˈWt
show ʃˈO
sing sˈɪŋ
sink sˈɪŋk
sit sˈɪt
six sˈɪks
slow slˈO
snake snˈAk
snow snˈO
sock sˈɑk
song sˈɔŋ
soy sˈY
spin spˈɪn
spoon spˈun
spot spˈɑt
start stˈɑɹt
stay stˈA
step stˈɛp
stew stˈu
stop stˈɑp
sun sˈʌn
sung sˈʌŋ
surf sˈɜɹf
sweet swˈit
swim swˈɪm
swing swˈɪŋ
swung swˈʌŋ
tag tˈæɡ
tail tˈAl
tank tˈæŋk
tap tˈæp
tape tˈAp
team tˈim
tent tˈɛnt
thank θˈæŋk
thin θˈɪn
thing θˈɪŋ
think θˈɪŋk
this ðˈɪs
thumb θˈʌm
tie tˈI
tiger tˈIɡəɹ
time tˈIm
tin tˈɪn
tongs tˈɔŋz
top tˈɑp
town tˈWn
toy tˈY
train tɹˈAn
tried tɹˈId
trip tɹˈɪp
true tɹˈu
turn tˈɜɹn
twin twˈɪn
umbrella ˌʌmbɹˈɛlə
under ˈʌndəɹ
van vˈæn
way wˈA
web wˈɛb
wet wˈɛt
whale wˈAl
wheel wˈil
when wˈɛn
whip wˈɪp
white wˈIt
wig wˈɪɡ
wing wˈɪŋ
wink wˈɪŋk
wood wˈʊd
year jˈɪɹ
yes jˈɛs
yo-yo jˈOjˌO
yum jˈʌm
zebra zˈibɹə
zip zˈɪp
""".strip().splitlines()
)
# Picture words that are not also words to read.
PICTURES = """
apple ball bee chick dress egg fizz goat insect jar lion mouse muffin octopus queen rabbit snake thumb tiger umbrella yo-yo zebra
""".split()
# Every picture word: its clip is like-<word>.
LIKE = """
snake apple tiger pig insect nest mouse dog goat octopus cat kite duck egg umbrella rabbit hat ball fish muffin lion bell dress jar van web fox yo-yo zebra fizz queen ship chick thumb ring bee rain boat night moon car fork cake bike bone cube bang song lung pink bank fern cow coin saw ear hair book day leaf snow pie out boy bird chew fur blue whale phone match
""".split()


def phonemes(clip: str) -> str:
    word = clip.removeprefix("like-")
    if word not in SAY:
        sys.exit(f"{word!r} has no pronunciation: add it to SAY in scripts/make_words.py")
    return f"lˌIk {SAY[word]}" if clip.startswith("like-") else SAY[word]


def synth(ph: str, speed: float) -> np.ndarray:
    k = make_sounds.K = make_sounds.K or make_sounds.model()
    unknown = sorted({c for c in ph if c not in k.tokenizer.vocab})
    if unknown:
        raise ValueError(f"{ph!r}: not in Kokoro's vocabulary: {' '.join(unknown)}")
    tokens = k.tokenizer.tokenize(ph)
    return np.asarray(k.sess.run(None, {
        "tokens": np.array([[0, *tokens, 0]], np.int64),
        "style": np.asarray(k.voices[VOICE][len(tokens) - 1], np.float32),
        "speed": np.array([speed], np.float32),
    })[0], np.float32).ravel()


def after_pause(x: np.ndarray, clip: str) -> np.ndarray:
    """What is said after the sentence's first pause (50 ms or more): the sentence up to it has no other."""
    n = len(x) // HOP
    db = 20 * np.log10(np.sqrt((x[: n * HOP].reshape(n, HOP) ** 2).mean(1)) + 1e-6)
    on = db > db.max() - 40
    quiet = 0
    for i in range(int(np.argmax(on)) + 60, n - 40):
        quiet = 0 if on[i] else quiet + 1
        if quiet >= 10 and on[i + 1]:
            last = n - 1 - int(np.argmax(on[::-1]))
            return x[(i - 3) * HOP: min(n, last + 9) * HOP].copy()
    sys.exit(f"{clip}: no pause found before the word")


def save(x: np.ndarray, path: str) -> None:
    fade = int(0.01 * SR)
    x[:fade] *= np.linspace(0, 1, fade)
    x[-fade:] *= np.linspace(1, 0, fade)
    n = len(x) // 240
    power = (x[: n * 240].reshape(n, 240) ** 2).mean(1)
    mean = 10 * np.log10(power[power > power.max() * 1e-4].mean())
    x = x * 10 ** (min(TARGET_MEAN - mean, MAX_PEAK - 20 * np.log10(np.abs(x).max())) / 20)
    x = np.concatenate([np.zeros(int(SILENCE_BEFORE * SR), np.float32), x, np.zeros(int(SILENCE_AFTER * SR), np.float32)])
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-",
                    "-b:a", "96k", path], input=x.astype(np.float32).tobytes(), check=True)


def main(args: list) -> None:
    part, parts = 0, 1
    if args[:1] == ["--part"]:
        part, parts = (int(v) for v in args[1].split("/"))
        args = args[2:]
    os.makedirs(OUT, exist_ok=True)
    every = [w for w in SAY if w not in PICTURES] + [f"like-{w}" for w in LIKE]
    clips = args or [c for c in every if not os.path.exists(os.path.join(OUT, f"{c}.mp3"))]
    for clip in clips[part::parts]:
        sentence, speed = SENTENCE.get(clip, IS)
        save(after_pause(synth(sentence.format(phonemes(clip)), speed), clip), os.path.join(OUT, f"{clip}.mp3"))


if __name__ == "__main__":
    main(sys.argv[1:])
