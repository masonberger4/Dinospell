# Dinospell

A phonics game that teaches a 4-year-old to read and spell, guided by Bip, a friendly robot dinosaur.

- **Method:** systematic synthetic phonics, following the Letters and Sounds order with American pronunciation.
- **Adaptive:** every skill is a card in a Leitner box (0–5). A round (one press of play) asks at most 10 questions. A card answered right is not asked again that round; a card answered with a wrong tap comes back after 2 other questions, and again until it is answered right or the round runs out, and a card never put right is due in the next round. Cards that needed help come back sooner in later rounds; strong cards drift out to every 15 sessions. See `src/engine/`.
- **Private:** progress is saved only in this browser (IndexedDB). The grown-ups page (press and hold the gear for 3 seconds) has backup and restore.

## Play

Open the GitHub Pages site for this repo in Chrome or Edge on a laptop, turn the sound on, and press the big play button. Pressing play (or the shop or picture buttons) turns on full screen, and Esc leaves it. Whenever the game is not full screen, a full screen button (four corners, next to the stars) shows at the top of every screen; press it to go back to full screen.

**Fire tablet (Silk browser):** open the site in Silk, open the menu (⋮) and choose **Add to Home screen**. The Dinospell icon then opens the game full screen with no browser bars.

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

Every session is a battle. Bip faces a robot dinosaur in a real-time 3D arena (three.js, `src/three/`); each question is an attack: a right answer fires Bip's move (Zap Beam for Sound hunt, Tail Spin for Blend it, Roar Blast for magic e), a wrong tap lets the opponent bump Bip. Normal opponents always fall on the round's last question; the battle rules are in `src/battle/battle.ts` with tests. Winning gives a random sticker and stars. Opponents so far: Rusty (rex), Clank (triceratops, after 2 wins) and Zippy (raptor, after 4 wins).

The robots are cartoons: a few big rounded parts, bright flat colors shaded in three steps (no metal, no reflections) and big faces that change with the action (Bip's screen face; the opponents' eyes and brows). Every hit winds up, strikes, holds the whole scene for a moment with a white flash, then knocks back and springs back; a wrong tap gets a lunge, Bip's oops face, dizzy stars and a heart pop, or a bounce off the shield at 1 heart. A beaten opponent goes dizzy, sits, waves and hops away. The look settings (outlines, shading, bounce, pace, hit pause, screen shake, hit flash, star bursts) are in `src/three/look.ts`; `src/three/show.ts` holds what the battle scenes share.

3D quality steps down by itself if frames come slowly (a tablet) and remembers the level on that device; the lowest step also drops the ink outlines when the look has them. Without WebGL the flat drawings are used.

## Voice and letter sounds

- **Bip's voice:** the free, open-source [Kokoro](https://github.com/hexgrad/kokoro) model (Apache 2.0, voice `af_heart`). Clips are made by `scripts/make_voice.py` in GitHub Actions (`.github/workflows/voice.yml`).
- **Pure letter sounds** (`public/sounds/`): a voice model mangles a sound said on its own (a lone "b" becomes "buh"), so `scripts/make_sounds.py` cuts each sound out of a whole word where Kokoro says it naturally ("at" → t, "as" → s, "had" → a), then holds only the hissing sounds (s, f, th, sh) longer; m, n and ng are one long hum the voice makes when asked to say "mmmmmmmm"; r, l, v and the voiced th (`dh`, used only to sound out "this") are the longest steady voiced stretch of a held string, and z is its longest voiced hiss; w, y and qu are cut before their vowel; vowels are lengthened with the model's own length marks. Nothing voiced is stretched or processed. A phoneme the model's vocabulary lacks is an error, never silently dropped. It runs Kokoro with onnxruntime using the [kokoro-onnx](https://github.com/thewh1teagle/kokoro-onnx) model files (MIT / Apache 2.0). To hear every sound, open `/sounds/` on the site.

```sh
pip install kokoro-onnx librosa soundfile numpy   # and ffmpeg
python scripts/make_sounds.py public/sounds                # or: ... public/sounds b d g
pip install praat-parselmouth
python scripts/check_sounds.py                             # held length, stop tails, voicing, r, h hiss, vowel formants
```

A question never shows two choices that make the same sound (s and ss, f and ff, c k and ck): tiles that share a clip in `src/content.ts` are kept apart by the pickers in `src/choices.ts`, and a question shows fewer tiles rather than a twin.
