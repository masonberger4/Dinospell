import { useEffect, useRef, useState } from 'react';
import { soundOf, ALL_WORDS, wordReady } from '../content';
import { classify, type Card, type Outcome } from '../engine/scheduler';
import { beep, say } from '../audio';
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
export function MeetSound({ letter, onNext }: { letter: string; onNext: () => void }) {
  const s = soundOf(letter);
  const [mood, setMood] = useState<Mood>('talk');
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let live = true;
    (async () => {
      await say(`Beep boop! A new sound battery! This letter says ${s.say}.`);
      if (!live) return;
      await say('Tap the letter to hear it again.');
      if (live) {
        setMood('happy');
        setReady(true);
      }
    })();
    return () => {
      live = false;
    };
  }, [letter, s.say]);
  return (
    <div className="activity">
      <Bip mood={mood} size={180} />
      <div className="meet">
        <button
          className="tile tile-big"
          onClick={() => {
            beep.tap();
            setMood('talk');
            say(s.say).then(() => setMood('happy'));
          }}
        >
          {letter}
        </button>
        <div className="cue" aria-label={s.keyword}>
          {s.emoji}
        </div>
      </div>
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
  onDone: (outcome: Outcome) => void;
}

/**
 * Shared tap-the-answer logic with the help ladder:
 * 1st wrong tap: choice fades and Bip repeats slowly. 2nd wrong tap: answer glows.
 */
function useLadder(prompt: () => Promise<void>, hint: () => Promise<void>, onDone: (o: Outcome) => void) {
  const [wrong, setWrong] = useState<string[]>([]);
  const [shown, setShown] = useState(false);
  const [mood, setMood] = useState<Mood>('talk');
  const [locked, setLocked] = useState(true);
  const start = useRef(0);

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
      const outcome = shown ? 'shown' : classify(wrong.length, performance.now() - start.current);
      const praise = shown ? 'You got it!' : wrong.length ? 'Yes! You kept trying!' : 'Beep boop, yes!';
      await say(praise);
      onDone(outcome);
      return;
    }
    beep.oops();
    const next = [...wrong, choice];
    setWrong(next);
    setLocked(true);
    setMood('talk');
    if (next.length >= 2) {
      setShown(true);
      await hint();
      await say('This one! Tap it.');
    } else {
      await hint();
    }
    setMood('think');
    setLocked(false);
  };

  return { wrong, shown, mood, locked, pick };
}

/** Sound hunt: hear a sound, tap the matching letter. */
export function SoundHunt({ card, introduced, onDone }: QuestionProps) {
  const target = card.target;
  const s = soundOf(target);
  const [choices] = useState(() =>
    shuffle([target, ...shuffle(introduced.filter((l) => l !== target)).slice(0, 2)]),
  );
  const ladder = useLadder(
    () => say(`Find the letter that says ${s.say}.`),
    () => say(`Listen. ${s.say}.`, { slow: true }),
    onDone,
  );
  return (
    <div className="activity">
      <Bip mood={ladder.mood} size={170} />
      <button className="replay" onClick={() => say(s.say)} aria-label="Hear the sound again">
        🔊
      </button>
      <div className="choices">
        {choices.map((c) => (
          <button
            key={c}
            className={`tile ${ladder.wrong.includes(c) ? 'faded' : ''} ${ladder.shown && c === target ? 'glow' : ''}`}
            onClick={() => ladder.pick(c, target)}
          >
            {c}
          </button>
        ))}
      </div>
    </div>
  );
}

function distractorWords(target: string, introduced: string[]): string[] {
  const known = new Set(introduced);
  const real = ALL_WORDS.filter((w) => w !== target && w.length === target.length && wordReady(w, known));
  const picks = shuffle(real).slice(0, 2);
  // Not enough real words yet: swap one letter for another known letter.
  let guard = 0;
  while (picks.length < 2 && guard++ < 50) {
    const i = Math.floor(Math.random() * target.length);
    const l = introduced[Math.floor(Math.random() * introduced.length)];
    const w = target.slice(0, i) + l + target.slice(i + 1);
    if (w !== target && !picks.includes(w)) picks.push(w);
  }
  return picks;
}

/** Blend it: hear a word, tap the written word that says it. Help sounds it out. */
export function BlendIt({ card, introduced, onDone }: QuestionProps) {
  const word = card.target;
  const [choices] = useState(() => shuffle([word, ...distractorWords(word, introduced)]));
  const [lit, setLit] = useState(-1);
  const soundOut = async () => {
    for (let i = 0; i < word.length; i++) {
      setLit(i);
      await say(soundOf(word[i]).say.split(',')[0], { slow: true });
    }
    setLit(-1);
    await say(word, { slow: true });
  };
  const ladder = useLadder(() => say(`Which word says... ${word}?`), soundOut, onDone);
  return (
    <div className="activity">
      <Bip mood={ladder.mood} size={170} />
      <button className="replay" onClick={() => say(word)} aria-label="Hear the word again">
        🔊
      </button>
      <div className="choices words">
        {choices.map((c) => (
          <button
            key={c}
            className={`tile word ${ladder.wrong.includes(c) ? 'faded' : ''} ${ladder.shown && c === word ? 'glow' : ''}`}
            onClick={() => ladder.pick(c, word)}
          >
            {[...c].map((ch, i) => (
              <span key={i} className={c === word && lit === i ? 'lit' : ''}>
                {ch}
              </span>
            ))}
          </button>
        ))}
      </div>
    </div>
  );
}
