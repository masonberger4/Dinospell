# Dinospell

A phonics game that teaches a 4-year-old to read and spell, guided by Bip, a friendly robot dinosaur.

- **Method:** systematic synthetic phonics, following the Letters and Sounds order with American pronunciation.
- **Adaptive:** every skill is a card in a Leitner box (0–5). A round (one press of play) asks at most 10 questions. A card answered right is not asked again that round; a card answered with a wrong tap comes back after 2 other questions, and again until it is answered right or the round runs out, and a card never put right is due in the next round. A sound shown on the Meet the sound screen is always asked before its round ends, so the next round does not meet it again as new. Cards that needed help come back sooner in later rounds; strong cards drift out to every 15 sessions. See `src/engine/`.
- **Words follow the newest sounds:** each round adds up to 2 new words, chosen from the words whose sounds are all met, newest stage first (the stage a word is listed in in `src/content.ts`) and in list order within a stage. Older words not yet met still come later. Stage 9 has no sounds of its own: 32 words with two consonants together (stop, frog, jump, train). Its words open only once every sound of stages 1-8 is met. In Blend it a right first tap counts as clean however long it took; in Sound hunt a right answer slower than 8 seconds still counts as a hint. The rules for new sounds (`newSoundsAllowed`, the pause while 3 sounds are weak, bonus sounds) are unchanged, but slow right Blend it answers now count toward them.
- **Private:** progress is saved only in this browser (IndexedDB). The grown-ups page (press and hold the gear for 3 seconds) shows each sound and each word by stage, colored by box (grey until met) with "Reading stage N words now", and has backup and restore.

## Play

Open the GitHub Pages site for this repo in Chrome or Edge on a laptop, turn the sound on, and press the big play button. Pressing play (or the shop or picture buttons) turns on full screen, and Esc leaves it. Whenever the game is not full screen, a full screen button (four corners, next to the stars) shows at the top of every screen; press it to go back to full screen.

**Fire tablet (Silk browser):** open the site in Silk, open the menu (⋮) and choose **Add to Home screen**. The Dinospell icon then opens the game full screen with no browser bars.

**iPhone (any browser):** iPhone browsers cannot make a page full screen, so open the grown-ups page (press and hold the gear on the home screen), read the Full screen steps, and add Dinospell to the Home Screen: tap Share (in Safari 26 or later, tap ••• then Share; in Chrome, Share is in the address bar), then Add to Home Screen. Add the icon after the latest update so the status bar setting applies. The Home Screen app keeps its own progress: use Download backup in the browser and Restore backup in the app. iPhone still shows the clock strip at the top.

**iPad:** Safari goes full screen with the full screen button. To open it with no bars every time, tap Share, then Add to Home Screen.

**Android (Chrome, Samsung Internet, Firefox):** the full screen button works. To open it with no bars every time, open the browser menu and choose Add to Home screen (or Install app).

## Develop

```sh
npm install
npm run dev     # local dev server
npm test        # adaptive model tests
npm run build   # production build in dist/
```

Pushing to `main` deploys to GitHub Pages (Settings → Pages → Source: GitHub Actions).

## Status

Milestone 1 (playable first slice): stages 1–2 sounds (s a t p i n m d), Meet the sound, Sound hunt, Blend it, saved progress, simple grown-ups page. Voice is a placeholder browser voice; milestone 2 adds the free Kokoro robot voice and clean recordings of the pure sounds.

## Dino Battle

Every session is a battle. Bip faces a robot dinosaur in a real-time 3D arena (three.js, `src/three/`); each question is an attack: a right answer fires Bip's move (Zap Beam for Sound hunt, Tail Spin for Blend it, Roar Blast for magic e), a wrong tap lets the opponent bump Bip. Normal opponents always fall on the round's last question; the battle rules are in `src/battle/battle.ts` with tests. Winning gives a random sticker and stars. Opponents so far: Rusty (rex), Clank (triceratops, after 2 wins) and Zippy (raptor, after 4 wins). Winning a Dino Battle or Ninja Bip mission, or reaching Sticker Station in Letter train, ends in a pick-a-present screen: three boxes (coral, teal and purple, in a new order each win) drop in where the sticker used to show. Bip says "Pick a present!", a tap cuts him short, the other two shrink away and the tapped one slides to the middle, shakes, opens and the prize sticker pops out with a star burst, then the stars and the usual prize lines. With no tap the boxes wiggle 5 s after his line and he asks once more at 12 s; nothing opens by itself. The prize is still picked and saved at the win, so Done or My picture before opening keeps the sticker. It is `src/components/PresentPick.tsx`; `WRAPPING` there swaps the presents for treasure chests ("Pick a treasure chest!").

The robots are cartoons: a few big rounded parts, bright flat colors shaded in three steps (no metal, no reflections) and big faces that change with the action (Bip's screen face; the opponents' eyes and brows). Every hit winds up, strikes, holds the whole scene for a moment with a white flash, then knocks back and springs back; a wrong tap gets a lunge, Bip's oops face, dizzy stars and a heart pop, or a bounce off the shield at 1 heart. A beaten opponent goes dizzy, sits, waves and hops away. The look settings (outlines, shading, bounce, pace, hit pause, screen shake, hit flash, star bursts) are in `src/three/look.ts`; `src/three/show.ts` holds what the battle scenes share.

3D quality steps down by itself if frames come slowly (a tablet) and remembers the level on that device; the lowest step also drops the ink outlines when the look has them. Without WebGL the flat drawings are used.

## Volcano run

Volcano run is one round of the same engine, played as a run to a volcano. Bip runs on his own; each question is one lava stream with three stepping stones, which are the answer tiles drawn as rocks (letters for a sound card, words for a word card). Bip stops at the edge while he asks. A right tap hops him onto that stone and over to the far bank during his praise, and one star flies to the count; a wrong tap sinks the stone and he wobbles, and a second one lights the right stone. Bip never falls, there are no hearts and a run never goes back. After three right first taps in a row the next jump is a super jump, for show only. The volcano ahead grows with the streams crossed. The last question ends the run at the volcano with confetti, then the prize: the next of five drawn volcano treasures (smiley volcano, fire gem, lava rock buddy, flame boots, golden footprint) not found yet, then a random one. Treasures are drawn in `src/components/VolcanoStickers.tsx`, never sold in the shop, and saved in the optional `Progress.volcano` (`{ runs, found }`). The rules are in `src/battle/volcano.ts`, the picture in `src/battle/VolcanoShell.tsx` and `src/battle/VolcanoScene.tsx`. It is flat SVG and CSS, with no WebGL.

## Ninja Bip

A Ninja Bip mission throws a star for each right answer: five minions pop one by one, then the boss takes the last five questions as five hearts. Captain Grumble (Gloom Bots) is there from the start. Four ninja robot dinosaurs join him as Bip wins missions: Sneaky Stego (Spinner Bots, after 2 wins), Swoop (Lantern Bots, after 4), Master Chomp (Poof Bots, after 6) and Bonk (Bamboo Bots, after 8). Each arrives and leaves in a puff of smoke (Swoop glides down) and has a home arena. Bosses are picked by Dino Battle's rule, so a newly unlocked one comes first. Beating a boss gives its own sticker, drawn in `src/components/BossStickers.tsx` and never sold in the shop. The bosses and their record are in `src/battle/ninjaBosses.ts`, the models in `src/three/ninjaCast.ts`. Its win ends in the pick-a-present screen (see Dino Battle).

## Letter train

Bip says a word and the child taps its letters, in spelling order, onto flatcars behind his engine: one car per letter, so sh is an s car then an h car, and the two are marked together; each sound plays when its last letter couples. The yard holds one spare letter car from met sounds, never one that sounds like a car of the word. When two letters of a word make one sound (the c and k of cake, the ck of kick), the later car waits in a shed and joins the yard only when its slot is next. A wrong car brings the word said slowly and the next sound; a second wrong car at a slot makes the right car glow. A sound card is a one-car train. A round is planned by `planSession` in train mode: sound and spelling cards under the same 10-question rules, never reading cards, and a Letter train round's accuracy counts only its sound trains. Spelling cards are `spell:<word>` (kept apart from `read:<word>`) and show as a Spelling grid on the grown-ups page. The rules are in `src/train/train.ts`, the screen in `src/train/TrainShell.tsx`. Its win ends in the pick-a-present screen (see Dino Battle).

## Voice and letter sounds

- **Bip's voice:** the free, open-source [Kokoro](https://github.com/hexgrad/kokoro) model (Apache 2.0, voice `af_heart`). Clips are made by `scripts/make_voice.py` in GitHub Actions (`.github/workflows/voice.yml`).
- **Pure letter sounds** (`public/sounds/`, 38 clips): 33 are a person's recordings and 5 are made with a voice model. To hear every sound and see which is which, open `/sounds/` on the site.
  - **Recordings** (every sound but the th of "thumb", ng, igh, or, and the u‑e of "cube"): from [Kitkit School](https://github.com/XPRIZE/GLEXP-Team-KitkitSchool), Copyright 2018 Enuma, Inc, licensed under the [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0) and the [Creative Commons Attribution 4.0 International License](https://creativecommons.org/licenses/by/4.0/). Changes made here: each clip is cut to the sound, the vowel said after b, d, g and qu is cut to under 50 ms, w is cut 40 ms into the vowel it slides into, y is Kitkit School's bird game take, and each is leveled, given short fades and saved as MP3. Nothing is stretched, pitch-shifted or filtered. Enuma does not endorse this game; Kitkit School and Enuma are Enuma's trademarks. `scripts/import_kitkit.py` first reads the licence notice in Kitkit School's README again and stops if it has changed, then reads only these clips out of Kitkit School's 1.49 GB Android app on GitHub with range requests; the app file is never saved. `public/sounds/recorded.json` lists the recorded clips, and the grown-ups page carries the credit.
  - **A recording is used if it passes every check in `scripts/check_sounds.py`, or if the project's owner chose it by ear** (`BY_EAR` in that script). Eight were chosen by ear over the voice model's clips, though each fails a row, which the checker shows as "chosen by ear": s, sh and f last 0.37, 0.29 and 0.23 s, under the 0.4 s a held sound needs, and nothing may be stretched; a and u both measure nearer to the o of "hot", and i nearer to ee; j has no voice in it and measures like ch; p opens with a thump of breath on the microphone that the check counts as 60 ms of vowel. Kitkit School has no clip for the other five sounds, which keep their voice-model clips. Kitkit School's letter-sound w is held with no vowel after it, which is the vowel oo and is heard as "oo", so w is the take from its egg quiz game, said "wuh". `check_sounds.py` fails a w whose F2 starts above 800 Hz, toward the 1,000 Hz of oo. Its letter-sound y is held at the vowel of ee (F1 240 Hz, F2 2,900 Hz) and is heard as "ee", so y is the take from its bird game, which starts like ee and slides into a vowel; `check_sounds.py` fails a y with under 60 ms of voice at F1 500-1,100 Hz.
  - **Voice-model clips:** a voice model mangles a sound said on its own (a lone "b" becomes "buh"), so `scripts/make_sounds.py` cuts each sound out of a whole word where Kokoro says it naturally ("at" → t, "as" → s, "had" → a), then holds only the hissing sounds (s, f, th, sh) longer; m, n and ng are one long hum the voice makes when asked to say "mmmmmmmm"; r, l, v and the voiced th (`dh`, used only to sound out "this") are the longest steady voiced stretch of a held string, and z is its longest voiced hiss; w, y and qu are cut before their vowel; vowels are lengthened with the model's own length marks. Nothing voiced is stretched or processed. A phoneme the model's vocabulary lacks is an error, never silently dropped. It runs Kokoro with onnxruntime using the [kokoro-onnx](https://github.com/thewh1teagle/kokoro-onnx) model files (MIT / Apache 2.0). It can make all 38 clips; one made over a recording makes `check_sounds.py` fail until `import_kitkit.py` puts the recording back.

```sh
pip install librosa numpy praat-parselmouth                # and ffmpeg
python scripts/import_kitkit.py                            # the recordings; --left-out DIR keeps the ones that fail a check
pip install kokoro-onnx soundfile
python scripts/make_sounds.py public/sounds ng or          # voice-model clips, by name
python scripts/check_sounds.py                             # held length, stop tails and voice, voicing, r, h hiss, w start, y glide, vowel formants
```

A question never shows two choices that make the same sound (s and ss, f and ff, c k and ck): tiles that share a clip in `src/content.ts` are kept apart by the pickers in `src/choices.ts`, and a question shows fewer tiles rather than a twin.
