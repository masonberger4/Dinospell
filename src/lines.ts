// Every line Bip says, in one place. The game speaks these, and
// scripts/list-lines.ts lists them all so the voice clips can be made ahead of time.
import { ALL_SOUNDS, ALL_WORDS, sameSound, showLetter, soundOf } from './content';
import { OPPONENTS } from './battle/dinoBattle';
import { TREASURES } from './battle/volcano';
import { FOSSILS, type Fossil } from './battle/dig';
import { NINJA_BOSSES, type NinjaBoss } from './battle/ninjaBosses';
import { keptBag } from './bag';
import { KINDS } from './egg/babies';
import { ROOM_PLACE_NAMES } from './components/roomTiles';
import { ROAD_LIST, TROPHY_COUNT, TROPHY_MARKS, type RoadUnlock, type TrophyMoment } from './engine/road';

export interface Line {
  text: string;
  /** A pure letter sound: played from its clean clip in public/sounds, not the voice model. */
  pure?: boolean;
  /** The pure sound's clip id (public/sounds/<clip>.mp3). */
  clip?: string;
  /** A word the child learns: played from public/words/<word>.mp3 (scripts/make_words.py), not made with Bip's sentences. */
  word?: string;
  /** Play the clip twice with a pause: "sss ... sss". */
  twice?: boolean;
}

/** Something Bip says: one clip, or several played in a row with short pauses. */
export type Speech = Line | Line[];

/** The sound once. */
const pureOnce = (letter: string, clip?: string): Line => {
  const s = soundOf(letter);
  return { text: `${s.pure}.`, pure: true, clip: clip ?? s.clip };
};
/** The sound said twice, slowly and clearly: "sss ... sss". */
const pureTwice = (letter: string): Line => ({ ...pureOnce(letter), twice: true });
const likeWord = (letter: string): Line => {
  const { keyword } = soundOf(letter);
  return { text: `Like ${keyword}.`, word: `like-${keyword}` };
};
/** How Bip introduces a sound. A letter team may be a new way to write a sound already met (ay after ai), or letters met before with a new sound (the oo of "book"). */
const meetText = (letter: string): string => {
  const team = showLetter(letter);
  if (team.length === 1) return 'Here is a new sound! This letter says:';
  const before = ALL_SOUNDS.slice(0, ALL_SOUNDS.findIndex((s) => s.letter === letter));
  if (before.some((s) => showLetter(s.letter) === team)) return 'Look! These letters can say another sound too:';
  if (before.some((s) => sameSound(s.letter, letter))) return 'You know this sound! Here is another way to spell it:';
  return 'Here is a new sound! These letters work together to say:';
};
/** A word on its own, from its own clip, so it sounds the same wherever it is said. */
const wordLine = (word: string): Line => ({ text: `${word}.`, word });

export const L = {
  /** The sound once, for blending a word sound by sound; `clip` swaps in another clip for this word. */
  pure: pureOnce,
  sound: (letter: string): Speech => [pureTwice(letter), likeWord(letter)],
  meetIntro: (letter: string): Speech => {
    const s = soundOf(letter);
    if (!s.pair) return [{ text: meetText(letter) }, pureTwice(letter), likeWord(letter)];
    // Magic e: the long vowel says its letter name. Show it against the short sound.
    const v = letter[0];
    return [
      { text: `Magic e! When an e sits at the end, it makes the ${v.toUpperCase()} say its name:` },
      pureTwice(letter),
      likeWord(letter),
    ];
  },
  /** Magic e demo: the short word, then the long word. */
  magicDemo: (letter: string): Speech => {
    const s = soundOf(letter);
    const [short, long] = s.pair!;
    return [
      { text: 'Listen.' },
      wordLine(short),
      { text: 'Now add magic e.' },
      wordLine(long),
      { text: 'Tap a word to hear it.' },
    ];
  },
  /** Short vowel against long vowel, for practising the difference. */
  shortLong: (letter: string): Speech => {
    const s = soundOf(letter);
    return [
      { text: 'Short sound:' },
      pureTwice(s.short!),
      { text: 'Long sound:' },
      pureTwice(letter),
    ];
  },
  bonus: (): Line => ({ text: 'Wow, you are so fast! You earned a bonus sound!' }),
  /** Asked before a new sound's lesson: a right first tap skips it. */
  tryFirst: (letter: string): Speech => [{ text: 'Do you know this one?' }, ...[L.huntPrompt(letter)].flat()],
  tryKnown: (): Line => ({ text: 'Wow, you know that one!' }),
  tryTeach: (): Line => ({ text: "Let's learn this one together!" }),
  // Level check
  checkIntro: (): Line => ({ text: "I'm Tumbles, the training bot! Show me what you know!" }),
  checkGo: (): Line => ({ text: "Tap the right answer. It's okay if you don't know one!" }),
  checkWin: (): Line => ({ text: 'Wow! You showed Tumbles so much!' }),
  meetTap: (): Line => ({ text: 'Tap the letter to hear it again.' }),
  huntPrompt: (letter: string): Speech => [{ text: 'Find the letter that says:' }, pureTwice(letter), likeWord(letter)],
  huntHint: (letter: string): Speech => [{ text: 'Listen.' }, pureTwice(letter), likeWord(letter)],
  blendPrompt: (word: string): Speech => [{ text: 'Which word says:' }, wordLine(word)],
  word: wordLine,
  showIt: (): Line => ({ text: 'This one! Tap it.' }),
  start: (): Line => ({ text: "Let's play!" }),
  shop: (): Line => ({ text: 'Welcome to the sticker shop! Tap a sticker to buy it with your stars.' }),
  needStars: (): Line => ({ text: 'Ooh, that one needs more stars. Play again to earn more!' }),
  bought: (): Line => ({ text: 'Great choice! It is in your sticker tray.' }),
  scene: (): Line => ({ text: 'Tap a sticker, then tap the picture to stick it on!' }),
  finish: (stars: number): Line => ({ text: `ROAR! Great job! You earned ${stars} stars!` }),
  // Dino Battle
  training: (): Line => ({ text: "Training time! Let's learn a new sound before the battle." }),
  oppIntro: (name: string): Line => ({ text: `I'm ${name}. Can you beat me?` }),
  /** From the 4th battle against an opponent: one of its two return lines, in place of oppIntro and battleGo. */
  oppBack: (id: string, beaten: number): Line => ({ text: OPP_RETURN[id][beaten % 2] }),
  /** Big Boss Boomer's own opening, after his entrance. */
  boomerIntro: (): Line => ({ text: "I'm Big Boss Boomer! BOOM! Can you beat me?" }),
  /** Said once, the first time Bip fights in a new arena. */
  newPlace: (id: string): Line => ({ text: PLACE_LINES[id] }),
  battleGo: (): Line => ({ text: 'Battle time! Tap the right answer to attack!' }),
  victory: (name: string): Line => ({ text: `You beat ${name}! ${name} waves goodbye.` }),
  prize: (): Line => ({ text: 'You won a sticker!' }),
  /** After a win, before the child opens a box. */
  pickGift: (kind: 'present' | 'chest'): Line => ({ text: kind === 'chest' ? 'Pick a treasure chest!' : 'Pick a present!' }),
  // Ninja Bip
  ninjaGo: (): Line => ({ text: 'Tap the right answer to throw a star!' }),
  tryAgain: (): Line => ({ text: "Let's try again!" }),
  // Power meter: the third pip's super move, said in place of the praise
  superMove: (): Line => ({ text: 'Super move!' }),
  superStar: (): Line => ({ text: 'Super star!' }),
  superTrain: (): Line => ({ text: 'Super train!' }),
  superDig: (): Line => ({ text: 'Super dig!' }),
  superJump: (): Line => ({ text: 'Super jump!' }),
  superHatch: (): Line => ({ text: 'Super hatch!' }),
  // Letter train
  trainGo: (): Line => ({ text: 'All aboard the Letter Train! Load the letters to spell each word.' }),
  trainSpell: (): Line => ({ text: "Let's spell..." }),
  trainNext: (): Line => ({ text: 'Next sound:' }),
  trainStation: (): Line => ({ text: 'Next stop, Sticker Station!' }),
  // Egg hatch
  eggGo: (): Line => ({ text: "Let's hatch some eggs! Drop in the letters to spell each word and crack the egg!" }),
  eggTraining: (): Line => ({ text: "Training time! Let's learn a new sound before we hatch eggs." }),
  newBaby: (kind: string): Line => ({ text: `New baby! A baby ${kind}!` }),
  baby: (kind: string): Line => ({ text: `A baby ${kind}!` }),
  goldenEgg: (): Line => ({ text: 'A golden egg! Tap it three times!' }),
  hatched: (n: number): Line => ({ text: `You hatched ${n} ${n === 1 ? 'baby' : 'babies'}!` }),
  // Reading trophies: one per 20 sounds and words met.
  /** Trophy number `n` (1 to 9) reached at its mark. The last trophy has its own line. */
  trophy: (n: number): Line => ({ text: `A reading trophy! You know ${TROPHY_MARKS[n - 1]} sounds and words!` }),
  trophyAll: (): Line => ({ text: 'Every sound and every word! You did it!' }),
  /** Several trophies at once: the total, 2 to 10. */
  trophiesHave: (n: number): Line => ({ text: `You already have ${n} reading trophies!` }),
  /** What Bip says about a road unlock in the trophy moment. */
  reveal: (u: RoadUnlock): Line => ({
    text:
      u.kind === 'character'
        ? `Someone new is coming to Dino Battle: ${u.name}!`
        : `A new place to play: ${u.name}!`,
  }),
  // Trophy room
  room: (): Line => ({ text: 'Welcome to your trophy room! Tap one to hear about it.' }),
  roomBeaten: (name: string): Line => ({ text: `${name}! You beat ${name}!` }),
  roomWaiting: (name: string): Line => ({ text: `${name} is waiting to play with you!` }),
  roomPlace: (name: string): Line => ({ text: `${name}! A place to play!` }),
  roomSecretWins: (): Line => ({ text: 'A secret friend! Win more battles to meet them!' }),
  roomSecretTrophy: (): Line => ({ text: 'A secret! Earn more reading trophies to find it!' }),
  roomCupWaiting: (): Line => ({ text: 'That trophy is waiting. Keep reading sounds and words!' }),
  roomTreasureHiding: (): Line => ({ text: 'A treasure is still hiding in the volcano!' }),
  nursery: (): Line => ({ text: 'Welcome to the nursery! Tap a baby to hear its name.' }),
  /** What Bip says over a Ninja Bip mission against `b`. Captain Grumble's lines are his originals. */
  ninjaIntro: (b: NinjaBoss): Line => ({
    text: b.id === 'grumble' ? "Gloom Bots are rolling in! Ninja Bip, let's stop them!" : `${b.minions} are coming! Ninja Bip, let's stop them!`,
  }),
  bossIn: (b: NinjaBoss): Line => ({
    text: b.id === 'grumble' ? "Grr! Who popped my Gloom Bots? I'm Captain Grumble!" : `Hi-yah! Who popped my ${b.minions}? I'm ${b.name}!`,
  }),
  /** From the 4th mission against a boss that is not Captain Grumble, in place of bossIn. */
  bossBack: (b: NinjaBoss): Line => ({ text: `Hi-yah! ${b.name} is back!` }),
  /** The boss came with `hearts` hearts: 5 in a full round, fewer in a short one. */
  bossGo: (b: NinjaBoss, hearts: number): Line => ({
    text: hearts === 5 ? `Five stars will beat ${b.name}!` : `Throw your stars to beat ${b.name}!`,
  }),
  bossBye: (b: NinjaBoss): Line => ({ text: b.id === 'grumble' ? "Grr! I'll be back!" : "Hi-yah! I'll be back!" }),
  // Bip's outfits
  outfitBought: (): Line => ({ text: 'Ooh! Do you like it?' }),
  outfitWorn: (): Line => ({ text: 'I love it! Thank you!' }),
  outfitBand: (): Line => ({ text: 'I wear headbands in Ninja Bip!' }),
  outfitSave: (): Line => ({ text: "That one needs more stars. Let's save up for it!" }),
  outfitReady: (): Line => ({ text: 'We have enough stars for it now!' }),
  // Volcano run
  volcanoGo: (): Line => ({ text: "Let's run to the volcano! Tap the right stone, and I'll jump!" }),
  volcanoTraining: (): Line => ({ text: "Training time! Let's learn a new sound before we run." }),
  volcanoWin: (): Line => ({ text: 'We made it to the volcano!' }),
  // Lava river: the new Volcano run, not in the game yet. It takes over from volcanoGo when it is.
  riverGo: (): Line => ({ text: "Let's cross the lava! Tap the letters to spell each word, and I'll jump!" }),
  /** Bip pops back out after fall number `falls` of the round, from 1. The two lines take turns. */
  riverFall: (falls: number): Line => ({ text: RIVER_FALLS[(falls - 1) % RIVER_FALLS.length] }),
  /** Out of hearts: Bip is back on the bank and spells the same word again. */
  riverAgain: (): Line => ({ text: 'Back to the start! We can do it!' }),
  riverCrossed: (): Line => ({ text: 'We made it across!' }),
  treasure: (name: string): Line => ({ text: `You found the ${name}!` }),
  ninjaWin: (b: NinjaBoss): Line => ({
    text: b.id === 'grumble' ? 'You beat Captain Grumble! You won his special sticker!' : `You beat ${b.name}! You won the ${b.name} sticker!`,
  }),
  // Fossil dig
  digIntro: (): Line => ({ text: "Let's dig for fossils! Brush away the sand, then dig up the one I say." }),
  digBrush: (): Line => ({ text: 'Brush the sand with your finger!' }),
  digBlow: (): Line => ({ text: 'Let me help. Whoosh!' }),
  digReveal: (): Line => ({ text: 'A whole skeleton! Who is it?' }),
  digFound: (f: Fossil): Line => ({ text: `You found a ${f.name}! It goes in your museum!` }),
  digGold: (f: Fossil): Line => ({ text: `A golden ${f.name}! So shiny!` }),
  museumWelcome: (): Line => ({ text: 'Welcome to your museum! Tap a skeleton to hear about it.' }),
  museumShadow: (): Line => ({ text: 'That one is still buried. Dig again to find it!' }),
  fossilFact: (f: Fossil): Line => ({ text: `${f.name}! ${f.fact}` }),
};

/** What Bip says first in a trophy moment: one trophy names its mark, a catch-up names the total, and the last has its own line. */
export function trophyLine(m: TrophyMoment): Line {
  if (m.fresh.includes(TROPHY_COUNT)) return L.trophyAll();
  return m.fresh.length === 1 ? L.trophy(m.total) : L.trophiesHave(m.total);
}

/** Right on the first tap, right after one wrong tap, and right after the glow. */
export const PRAISE = {
  clean: [
    'Yes! Great job!', "That's right!", 'Yes! You remembered!', 'Great listening!', 'Right on the first try!',
    'Woohoo! You did it!', "High five! That's it!", 'Wow, you know that one!', 'Yes! Super reading!', 'Awesome job!',
  ],
  tried: [
    'Yes! You kept trying!', 'You found it!', 'Yes! Good thinking!', 'There it is!', "Yes! You didn't give up!",
    'Way to go! You figured it out!', "That's the one! Good job!", 'Yes! You fixed it!',
  ],
  shown: [
    'You got it!', 'We did it together!', 'Yes! Good teamwork!', 'There you go!', "Yes! Let's remember that one.",
    'Now you know it!', "We'll see that one again soon!", 'Good job sticking with it!',
  ],
} as const;

/** Said in place of the first-tap praise at this many right answers in a row. */
export const STREAK_LINES: Record<number, string[]> = {
  3: ['Three in a row!', "That's three in a row! Keep going!"],
  5: ['Five in a row! High five!', 'Wow! Five in a row!'],
  7: ['Seven in a row! Amazing!', 'Seven in a row! Super!'],
  10: ['Ten in a row! Every one right!'],
};

/** What Bip says on first arriving somewhere new, by arena id. */
export const PLACE_LINES: Record<string, string> = {
  beach: 'Ooh, a sunny beach! Watch out for the waves!',
  snow: 'Brr! A snowy hill! Stay cozy!',
  crater: "Whoa, a crater! It's Boomer's place!",
  castle: 'A moonlit castle! Ninja Bip is ready!',
};

/** What Bip says when he pops back out of the lava: silly, never hurt or scared. */
export const RIVER_FALLS = ['Splash! That tickles! Hee hee!', 'Plop! Silly me! Hee hee!'];

/** What Dino Battle opponents say when they come back, by opponent id. */
const OPP_RETURN: Record<string, string[]> = {
  rusty: ["It's me, Rusty! Ready to play?", "Rusty is back! Let's battle!"],
  clank: ["Clank, clank! I'm back!", "It's me, Clank! Ready?"],
  zippy: ['Zippy is back! Zoom zoom!', 'Catch me if you can!'],
  puff: ["Puff, puff! I'm back!", "It's me, Puff! Ready?"],
  glimmer: ['Glimmer is back! Sparkle sparkle!', "It's me, Glimmer! Ready to play?"],
  boomer: ['BOOM! Big Boss Boomer is back!', "Boomer's back! Grumble, grumble!"],
};

/** What an opponent or boss says when a hit does not win, by id. */
export const REACTIONS: Record<string, string[]> = {
  rusty: ['Oof! Nice one!', 'Hey, that tickles!', 'Whoa! Wobble wobble!'],
  clank: ['Clank! Ouch!', 'Oh no, my horns!', 'Clank, clank! You got me!'],
  zippy: ['Whoa! Too fast!', 'Zip! You got me!', "Hey! I didn't see that!"],
  puff: ['Puff! Ouch!', 'Pfft! My crest!', 'Hey! You blew my steam!'],
  glimmer: ['Ooh! My crystals!', 'Glimmer, glimmer! Oof!', 'Whoa! I wobbled!'],
  boomer: ['BOOM! Ow!', 'Grr! My loudspeaker!', 'Grumble, grumble! Nice one!'],
  grumble: ['Grr! My hat!', 'Grr! Lucky shot!', 'Grumble, grumble!'],
  stego: ['Eek! You found me!', 'Hey! How did you see me?', 'So sneaky... oops!'],
  swoop: ['Whoa! My kite wings!', 'Swoop... oops!', "Hey! I'm flying wobbly!"],
  chomp: ['Hmm! Good move!', 'Ooh! A strong student!', 'Chomp! You are learning fast!'],
  bonk: ['Bonk! Ow!', 'Boom boom! Ouch!', 'Hey! My drum!'],
};

const praiseBags = { clean: keptBag(PRAISE.clean), tried: keptBag(PRAISE.tried), shown: keptBag(PRAISE.shown) };
const streakBags = new Map(Object.entries(STREAK_LINES).map(([n, lines]) => [+n, keptBag(lines)]));
const reactionBags = new Map(Object.entries(REACTIONS).map(([id, lines]) => [id, keptBag(lines)]));

/** Right answers in a row with no wrong tap this round. Meet the sound never touches it. */
let streak = 0;
let lastReacted = false;

/** A round starts: the streak and the reaction pacing begin again. The bags carry on. */
export function startRoundLines() {
  streak = 0;
  lastReacted = false;
}

/** The praise for a right answer. A wrong tap before it ends the streak. */
export function nextPraise(wrongTaps: number, shown: boolean, rand = Math.random): Line {
  streak = wrongTaps || shown ? 0 : streak + 1;
  if (shown) return { text: praiseBags.shown(rand) };
  if (wrongTaps) return { text: praiseBags.tried(rand) };
  const bag = streakBags.get(streak);
  return { text: bag ? bag(rand) : praiseBags.clean(rand) };
}

/** How often a hit that does not win gets a reaction: about 1 in 3, and never two hits in a row. */
export const REACTION_CHANCE = 1 / 3;

/** What the character `id` says about this hit, or null when the hit stays quiet. */
export function nextReaction(id: string, rand = Math.random): Line | null {
  const bag = reactionBags.get(id);
  if (!bag) return null;
  if (lastReacted || rand() >= REACTION_CHANCE) {
    lastReacted = false;
    return null;
  }
  lastReacted = true;
  return { text: bag(rand) };
}

/** From this many wins against a character on, its opening is short. */
export const SHORT_OPENING_AFTER = 3;

/** Most babies one round hatches: 10 questions and the golden egg. */
export const MAX_HATCHED_LINE = 11;

/** Max stars in one session that get a recorded finish line. */
export const MAX_STARS_LINE = 40;

/** Everything the game can say. */
function spokenLines(): Line[] {
  const out: Speech[] = [];
  for (const { letter } of ALL_SOUNDS) {
    out.push(L.pure(letter), L.sound(letter), L.meetIntro(letter), L.huntPrompt(letter), L.huntHint(letter));
  }
  for (const { letter, pair } of ALL_SOUNDS) {
    if (pair) out.push(L.magicDemo(letter), L.shortLong(letter), L.word(pair[0]), L.word(pair[1]));
  }
  for (const w of ALL_WORDS) out.push(L.blendPrompt(w), L.word(w));
  out.push({ text: 'Do you know this one?' }, L.tryKnown(), L.tryTeach(), L.checkIntro(), L.checkGo(), L.checkWin());
  out.push(L.bonus(), L.meetTap(), L.showIt(), L.start());
  for (const texts of [...Object.values(PRAISE), ...Object.values(STREAK_LINES), ...Object.values(REACTIONS), ...Object.values(OPP_RETURN)]) {
    for (const text of texts) out.push({ text });
  }
  for (const b of NINJA_BOSSES) if (b.id !== 'grumble') out.push(L.bossBack(b));
  out.push(L.shop(), L.needStars(), L.bought(), L.scene());
  out.push(L.training(), L.battleGo(), L.prize(), L.pickGift('present'), L.pickGift('chest'));
  out.push(L.ninjaGo(), L.tryAgain());
  out.push(L.superMove(), L.superStar(), L.superTrain(), L.superDig(), L.superJump(), L.superHatch());
  out.push(L.trainGo(), L.trainSpell(), L.trainNext(), L.trainStation());
  for (let n = 1; n < TROPHY_COUNT; n++) out.push(L.trophy(n));
  out.push(L.trophyAll());
  for (let n = 2; n <= TROPHY_COUNT; n++) out.push(L.trophiesHave(n));
  for (const u of ROAD_LIST) out.push(L.reveal(u));
  out.push(L.room(), L.roomSecretWins(), L.roomSecretTrophy(), L.roomCupWaiting(), L.roomTreasureHiding());
  for (const name of ROOM_PLACE_NAMES) out.push(L.roomPlace(name));
  for (const o of OPPONENTS) out.push(L.roomBeaten(o.name), L.roomWaiting(o.name));
  for (const b of NINJA_BOSSES) out.push(L.roomBeaten(b.name), L.roomWaiting(b.name));
  out.push(L.eggGo(), L.eggTraining(), L.goldenEgg(), L.nursery());
  for (const k of KINDS) out.push(L.newBaby(k.name), L.baby(k.name));
  for (let n = 1; n <= MAX_HATCHED_LINE; n++) out.push(L.hatched(n));
  for (const b of NINJA_BOSSES) out.push(L.ninjaIntro(b), L.bossIn(b), L.bossGo(b, 5), L.bossGo(b, 1), L.bossBye(b), L.ninjaWin(b));
  out.push(L.outfitBought(), L.outfitWorn(), L.outfitBand(), L.outfitSave(), L.outfitReady());
  out.push(L.volcanoGo(), L.volcanoTraining(), L.volcanoWin());
  out.push(L.riverGo(), ...RIVER_FALLS.map((_, i) => L.riverFall(i + 1)), L.riverAgain(), L.riverCrossed());
  for (const t of TREASURES) out.push(L.treasure(t.name));
  out.push(L.digIntro(), L.digBrush(), L.digBlow(), L.digReveal(), L.museumWelcome(), L.museumShadow());
  for (const f of FOSSILS) out.push(L.digFound(f), L.digGold(f), L.fossilFact(f));
  for (const o of OPPONENTS) out.push(L.oppIntro(o.name), L.victory(o.name));
  out.push(L.boomerIntro(), ...Object.keys(PLACE_LINES).map((id) => L.newPlace(id)));
  for (let n = 1; n <= MAX_STARS_LINE; n++) out.push(L.finish(n));
  return out.flat();
}

/** The lines scripts/make_voice.py makes. Pure sounds are clips in public/sounds and words are clips in public/words. */
export const allLines = (): Line[] => spokenLines().filter((l) => !l.pure && !l.word);

/** Every word clip the game can ask for, by name in public/words. */
export const wordClips = (): string[] => [...new Set(spokenLines().flatMap((l) => l.word ?? []))];

/** The key a clip is stored under. */
export const lineKey = (l: Line) => `${l.pure ? 'pure|' : ''}${l.text}`;

/** What a voice without Kokoro's markup should read: "[sss](/sss/)" becomes "sss". */
export const plainText = (text: string) => text.replace(/\[([^\]]+)\]\(\/[^)]*\/\)/g, '$1');
