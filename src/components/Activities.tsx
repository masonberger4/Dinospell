import { useEffect, useRef, useState } from 'react';
import { soundOf, ALL_SOUNDS, ALL_WORDS, graphemes, blendClip, letterParts, showLetter, spell, vowelPartner, wordReady } from '../content';
import { classify, type Card, type Outcome } from '../engine/scheduler';
import { beep, say } from '../audio';
import { L } from '../lines';
import { Bip, type Mood } from './Bip';

function shuffle<T>(xs: T[]): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** "Meet the sound": introduce a new letter-sound with its picture cue. */
export function MeetSound({
  letter,
  bonus,
  training,
  onNext,
}: {
  letter: string;
  bonus?: boolean;
  /** The first new sound before a battle: "Training time!" */
  training?: boolean;
  onNext: () => void;
}) {
  const s = soundOf(letter);
  const [mood, setMood] = useState<Mood>('talk');
  const [ready, setReady] = useState(false);
  /** Magic e demo: 0 hidden, 1 short word shown, 2 both shown. */
  const [demo, setDemo] = useState(0);
  useEffect(() => {
    let live = true;
    (async () => {
      if (bonus) await say(L.bonus());
      else if (training) await say(L.training());
      if (!live) return;
      await say(L.meetIntro(letter));
      if (!live) return;
      const pair = soundOf(letter).pair;
      if (pair) {
        // Magic e: show the short word, then the long one, so the change is heard.
        setDemo(1);
        await say(L.word(pair[0]));
        if (!live) return;
        setDemo(2);
        await say(L.magicDemo(letter));
      } else {
        await say(L.meetTap());
      }
      if (live) {
        setMood('happy');
        setReady(true);
      }
    })();
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [letter, bonus]);
  return (
    <div className="activity">
      <Bip mood={mood} size={180} />
      <div className="meet">
        <button
          className={`tile tile-big ${letter.includes('_') ? 'split' : ''}`}
          onClick={() => {
            beep.tap();
            setMood('talk');
            say(L.sound(letter)).then(() => setMood('happy'));
          }}
        >
          {showLetter(letter)}
        </button>
        <div className="cue" aria-label={s.keyword}>
          {s.emoji}
        </div>
      </div>
      {s.pair && demo > 0 && (
        <div className="magic">
          {s.pair.slice(0, demo).map((w, i) => (
            <button
              key={w}
              className="tile word"
              onClick={() => {
                beep.tap();
                say(L.word(w));
              }}
            >
              {[...w].map((ch, k) => (
                <span key={k} className={i === 1 && k === w.length - 1 ? 'magic-e' : i === 1 && k === w.length - 3 ? 'long' : ''}>
                  {ch}
                </span>
              ))}
            </button>
          ))}
        </div>
      )}
      {ready && (
        <button className="go" onClick={onNext} aria-label="Next">
          ➜
        </button>
      )}
    </div>
  );
}

interface QuestionProps {
  card: Card;
  introduced: string[];
  /** The answer's outcome, and how many wrong taps came before the right one. */
  onDone: (outcome: Outcome, wrongTaps: number) => void;
  /** In a battle: no Bip of its own (Bip is in the arena), and each wrong tap is reported. */
  battle?: { onMood: (m: Mood) => void; onMiss: () => void; onRight: (shown: boolean) => void };
}

/**
 * Shared tap-the-answer logic with the help ladder:
 * 1st wrong tap: choice fades and Bip repeats slowly. 2nd wrong tap: answer glows.
 */
function useLadder(
  prompt: () => Promise<void>,
  hint: () => Promise<void>,
  onDone: QuestionProps['onDone'],
  battle?: QuestionProps['battle'],
) {
  const [wrong, setWrong] = useState<string[]>([]);
  const [shown, setShown] = useState(false);
  const [mood, setMood] = useState<Mood>('talk');
  const [locked, setLocked] = useState(true);
  const start = useRef(0);
  const onMood = battle?.onMood;
  useEffect(() => {
    onMood?.(mood);
  }, [mood, onMood]);

  useEffect(() => {
    let live = true;
    setLocked(true);
    prompt().then(() => {
      if (!live) return;
      setMood('think');
      setLocked(false);
      start.current = performance.now();
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pick = async (choice: string, correct: string) => {
    if (locked || wrong.includes(choice)) return;
    if (choice === correct) {
      setLocked(true);
      beep.yes();
      setMood('cheer');
      battle?.onRight(shown);
      const outcome = shown ? 'shown' : classify(wrong.length, performance.now() - start.current);
      const praise = L.praise(shown ? 'shown' : wrong.length ? 'tried' : 'clean');
      await say(praise);
      // A slow right answer is a hint for the boxes, but only a wrong tap brings the card back.
      onDone(outcome, wrong.length);
      return;
    }
    beep.oops();
    battle?.onMiss();
    const next = [...wrong, choice];
    setWrong(next);
    setLocked(true);
    setMood('talk');
    if (next.length >= 2) {
      setShown(true);
      await hint();
      await say(L.showIt());
    } else {
      await hint();
    }
    setMood('think');
    setLocked(false);
  };

  return { wrong, shown, mood, locked, pick };
}

/** Sound hunt: hear a sound, tap the matching letter. */
/** The long vowel paired with a short one, or the long vowel itself: "a" -> "a_e", "a_e" -> "a_e". */
function longOf(letter: string): string | undefined {
  return ALL_SOUNDS.find((s) => s.short && (s.letter === letter || s.short === letter))?.letter;
}

export function SoundHunt({ card, introduced, onDone, battle }: QuestionProps) {
  const target = card.target;
  // Short and long vowels are practised side by side: when both are known, the
  // other one is always a choice, so the child has to listen for the difference.
  const long = longOf(target);
  const partner = long && [long, soundOf(long).short!].find((l) => l !== target && introduced.includes(l));
  const [choices] = useState(() => {
    const others = shuffle(introduced.filter((l) => l !== target && l !== partner));
    return shuffle([target, ...(partner ? [partner, others[0]] : others.slice(0, 2))].filter(Boolean));
  });
  const ladder = useLadder(
    () => say(L.huntPrompt(target)),
    // With a short/long partner on screen, the hint plays the two sounds side by side.
    () => say(partner && long ? [L.huntHint(target), L.shortLong(long)].flat() : L.huntHint(target)),
    onDone,
    battle,
  );
  return (
    <div className="activity">
      {!battle && <Bip mood={ladder.mood} size={170} />}
      <button className="replay" onClick={() => say(L.sound(target))} aria-label="Hear the sound again">
        🔊
      </button>
      <div className="choices">
        {choices.map((c) => (
          <button
            key={c}
            className={`tile ${ladder.wrong.includes(c) ? 'faded' : ''} ${ladder.shown && c === target ? 'glow' : ''}`}
            data-right={import.meta.env.DEV && c === target ? '' : undefined}
            onClick={() => ladder.pick(c, target)}
          >
            {showLetter(c)}
          </button>
        ))}
      </div>
    </div>
  );
}

function distractorWords(target: string, introduced: string[]): string[] {
  const known = new Set(introduced);
  const parts = graphemes(target);
  // Its short or long partner first (cap / cape), so the vowel sound has to be read.
  const partner = vowelPartner(target, known);
  const real = ALL_WORDS.filter(
    (w) => w !== target && w !== partner && graphemes(w).length === parts.length && wordReady(w, known),
  );
  const picks = [...(partner ? [partner] : []), ...shuffle(real)].slice(0, 2);
  // Not enough real words yet: swap one sound for another known sound.
  let guard = 0;
  while (picks.length < 2 && guard++ < 50) {
    const i = Math.floor(Math.random() * parts.length);
    const l = introduced[Math.floor(Math.random() * introduced.length)];
    // Keep a magic e word's vowel as it is: only swap consonants in and out.
    if (parts[i].includes('_') || l.includes('_')) continue;
    const w = spell([...parts.slice(0, i), l, ...parts.slice(i + 1)]);
    if (w !== target && !picks.includes(w)) picks.push(w);
  }
  return picks;
}

/** Blend it: hear a word, tap the written word that says it. Help sounds it out. */
export function BlendIt({ card, introduced, onDone, battle }: QuestionProps) {
  const word = card.target;
  const [choices] = useState(() => shuffle([word, ...distractorWords(word, introduced)]));
  const [lit, setLit] = useState(-1);
  const soundOut = async () => {
    const parts = graphemes(word);
    for (let i = 0; i < parts.length; i++) {
      setLit(i);
      await say(L.pure(parts[i], blendClip(word, parts[i])));
    }
    setLit(-1);
    await say(L.wordSlow(word));
  };
  const ladder = useLadder(() => say(L.blendPrompt(word)), soundOut, onDone, battle);
  return (
    <div className="activity">
      {!battle && <Bip mood={ladder.mood} size={170} />}
      <button className="replay" onClick={() => say(L.word(word))} aria-label="Hear the word again">
        🔊
      </button>
      <div className="choices words">
        {choices.map((c) => (
          <button
            key={c}
            className={`tile word ${ladder.wrong.includes(c) ? 'faded' : ''} ${ladder.shown && c === word ? 'glow' : ''}`}
            data-right={import.meta.env.DEV && c === word ? '' : undefined}
            onClick={() => ladder.pick(c, word)}
          >
            {[...c].map((ch, k) => (
              <span key={k} className={c === word && lit === letterParts(c).letterSound[k] ? 'lit' : ''}>
                {ch}
              </span>
            ))}
          </button>
        ))}
      </div>
    </div>
  );
}
