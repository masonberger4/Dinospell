# Battle games

## The owner's rules (2026-12-15)
- The learning engine picks every question. A game only changes how an answer looks.
- No timers for the child to beat, and nothing scary or harsh.
- Every turn ends on a right answer.
- New sounds are taught before the fight starts.
- Only original characters.
- A battle is about 10 questions, one battle per round.
- A wrong answer is a soft bump: Bip wobbles and loses a heart.
- Any win gives stars for the shop. A normal win gives a random sticker, and a boss gives one that only that boss gives.
- Beaten opponents just leave. There is no team page.

## Lava river (chosen by the owner 2026-12-22, being built)
The rules, spoken lines, sounds and a flat screen are merged, but the app does not use them yet. The 3D scene and Bip's 3D moves are built too ([battle-build.md](battle-build.md)). Only putting it in the game is left.

Volcano run will be changed into this game. The old Volcano run stays live until the 3D version is ready, with no flat release first.
- Three rivers a round, then the volcano and the treasure. Each river spells one word, one letter per rock. An ending such as ing is one rock.
- A wrong rock is a silly plop into the lava, never scary. Bip pops back out onto the rock he was standing on.
- Three hearts for each river. A fall takes one, and with none left the river starts over.
- Same home button and name. Treasures already found are kept.
- This replaces three Volcano run rules: Bip never falls, there are no hearts, and a run never goes back.
- A round of three spelling words, about 10 rocks, is the builder's reading, not the owner's words.

## Where the game has moved on
The first decision was that a boss could win, and that the battle would then restart. The code no longer does this:
- In Dino Battle, bosses fall on the round's last question like everyone else.
- In Ninja Bip, if Bip runs out of hearts against the boss he gets them back ("Let's try again!"), and the boss keeps the hearts it has.

No recorded reason was found for the change, so ask before reversing it.

## Look
- Bip and his opponents are real-time 3D robot dinosaurs.
- The look first approved was realistic armor. A later change made them rounded 3D cartoons (`src/three/look.ts`). On 2026-12-22 the owner chose cartoon shapes with richer scenery for the 3D makeover ([plan.md](plan.md)), so cartoon is the look to keep.
