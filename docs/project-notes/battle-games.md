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

## Where the game has moved on
The first decision was that a boss could win, and that the battle would then restart. The code no longer does this:
- In Dino Battle, bosses fall on the round's last question like everyone else.
- In Ninja Bip, if Bip runs out of hearts against the boss he gets them back ("Let's try again!"), and the boss keeps the hearts it has.

No recorded reason was found for the change, so ask before reversing it.

## Look
- Bip and his opponents are real-time 3D robot dinosaurs.
- The look first approved was realistic armor. A later change made them rounded 3D cartoons, which is the look in the game now (`src/three/look.ts`).
