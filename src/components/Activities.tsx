import { useEffect, useRef, useState } from 'react';
import { soundOf, graphemes, blendClip, letterParts, showLetter } from '../content';
import { blendDistractors, huntChoices, huntPartner, longOf, shuffle } from '../choices';
import { classify, type Card, type Outcome } from '../engine/scheduler';
import { beep, say, stopSpeaking } from '../audio';
import { L, nextPraise, type Line, type Speech } from '../lines';
import { Bip, type Mood } from './Bip';

/** "Meet the sound": introduce a new letter-sound with its picture cue. */
export function MeetSound({
  letter,
  bonus,
  training,
  onNext,
}: {
  letter: string;
  bonus?: boolean;
  /** The first new sound before a game: "Training time!" before a battle, or the line of the game named. */
  training?: boolean | 'volcano' | 'eggs';
  onNext: () => void;
}) {
  const s = soundOf(letter);
  const [mood, setMood] = useState<Mood>('talk');
  /** A tap ends the introduction, so the sound the child asked for is not talked over. */
  const cut = useRef(false);
  /** Magic e demo: 0 hidden, 1 short word shown, 2 both shown. */
  const [demo, setDemo] = useState(0);
  const endIntro = () => {
    cut.current = true;
    if (s.pair) setDemo(2);
  };
  useEffect(() => {
    let live = true;
    (async () => {
      if (bonus) await say(L.bonus());
      else if (training) await say(training === 'volcano' ? L.volcanoTraining() : training === 'eggs' ? L.eggTraining() : L.training());
      if (!live || cut.current) return;
      await say(L.meetIntro(letter));
      if (!live || cut.current) return;
      const pair = soundOf(letter).pair;
      if (pair) {
        // Magic e: show the short word, then the long one, so the change is heard.
        setDemo(1);
        await say(L.word(pair[0]));
        if (!live || cut.current) return;
        setDemo(2);
        await say(L.magicDemo(letter));
      } else {
        await say(L.meetTap());
      }
      if (live && !cut.current) setMood('happy');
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
            endIntro();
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
                endIntro();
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
      <button
        className="go"
        onClick={() => {
          stopSpeaking();
          onNext();
        }}
        aria-label="Next"
      >
        ➜
      </button>
    </div>
  );
}

/**
 * "Do you know this one?": Bip asks a new sound once before its lesson. A right first tap skips
 * the lesson; any other tap, or the arrow, goes on to it. Nothing here is scored.
 */
export function TryFirst({
  letter,
  introduced,
  bonus,
  onKnown,
  onTeach,
}: {
  letter: string;
  /** The letters its wrong tiles come from. */
  introduced: string[];
  bonus?: boolean;
  onKnown: () => void;
  onTeach: () => void;
}) {
  const [choices] = useState(() => huntChoices(letter, introduced));
  const [picked, setPicked] = useState<string | null>(null);
  const [mood, setMood] = useState<Mood>('talk');
  const live = useRef(true);
  const tapped = useRef(false);
  useEffect(() => {
    live.current = true;
    (async () => {
      if (bonus) await say(L.bonus());
      if (!live.current || tapped.current) return;
      await say(L.tryFirst(letter));
      if (live.current && !tapped.current) setMood('think');
    })();
    return () => {
      live.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const pick = async (c: string) => {
    if (tapped.current) return;
    tapped.current = true;
    setPicked(c);
    const right = c === letter;
    if (right) beep.yes();
    else beep.tap();
    setMood(right ? 'cheer' : 'happy');
    await say(right ? L.tryKnown() : L.tryTeach());
    if (!live.current) return;
    if (right) onKnown();
    else onTeach();
  };
  return (
    <div className="activity">
      <Bip mood={mood} size={170} />
      <button className="replay" onClick={() => say(L.sound(letter))} aria-label="Hear the sound again">
        🔊
      </button>
      <div className="choices">
        {choices.map((c) => (
          <button
            key={c}
            className={`tile ${picked && c !== letter ? 'faded' : ''}`}
            data-try={import.meta.env.DEV ? (c === letter ? 'right' : 'wrong') : undefined}
            onClick={() => pick(c)}
          >
            {showLetter(c)}
          </button>
        ))}
      </div>
      <button
        className="go"
        aria-label="Next"
        title="Teach me this one"
        onClick={() => {
          if (tapped.current) return;
          tapped.current = true;
          stopSpeaking();
          onTeach();
        }}
      >
        ➜
      </button>
    </div>
  );
}

interface QuestionProps {
  card: Card;
  introduced: string[];
  /** The answer's outcome, and how many wrong taps came before the right one. */
  onDone: (outcome: Outcome, wrongTaps: number) => void;
  /** In a battle: no Bip of its own (Bip is in the arena), and each wrong tap is reported. */
  battle?: { onMood: (m: Mood) => void; onMiss: () => void; /** The opponent's reaction to the last hit, said once ahead of the next question. */ takeReaction?: () => Line | null; onRight: (shown: boolean, tile: { choice: string; index: number }, wrongTaps: number) => Speech | void; onTap?: () => void };
  /** Bip is still talking about something else (a battle's opening): the question is asked once he is done. */
  muted?: boolean;
  /**
   * Fossil dig: the choices are still under sand and a tap answers nothing. Bip asks
   * as usual; when this turns false he says the sound or word again and the clock starts.
   */
  buried?: boolean;
}

/**
 * Shared tap-the-answer logic with the help ladder:
 * 1st wrong tap: choice fades and Bip repeats slowly. 2nd wrong tap: answer glows.
 * A tap counts at any time, even while Bip talks: it cuts his line short.
 */
function useLadder(
  prompt: () => Speech,
  /** `stale()` turns true once a later tap has replaced this hint. */
  hint: (stale: () => boolean) => Promise<void>,
  onDone: QuestionProps['onDone'],
  battle?: QuestionProps['battle'],
  /** `slowIsHint: false` lets a slow right first tap count as clean (Blend it). */
  opts: { muted?: boolean; slowIsHint?: boolean; buried?: boolean; repeat?: () => Promise<void> } = {},
) {
  const { muted, slowIsHint = true, buried, repeat } = opts;
  const [wrong, setWrong] = useState<string[]>([]);
  const [shown, setShown] = useState(false);
  const [mood, setMood] = useState<Mood>('talk');
  const wrongRef = useRef<string[]>([]);
  /** The right answer was tapped: the question is over, so it takes no second answer. */
  const answered = useRef(false);
  const tapped = useRef(false);
  /** Counts taps, so a line cut short by the next tap does not go on to its next line. */
  const gen = useRef(0);
  const start = useRef(performance.now());
  const onMood = battle?.onMood;
  useEffect(() => {
    onMood?.(mood);
  }, [mood, onMood]);

  /** The question has been asked, so a dig's cleared sand is answered with a repeat. */
  const asked = useRef(false);
  const wasBuried = useRef(buried);
  useEffect(() => {
    if (!wasBuried.current || buried) return;
    wasBuried.current = false;
    // The 8 seconds count from here, even for a tap that cuts the repeat short.
    start.current = performance.now();
    if (!asked.current || tapped.current || !repeat) return;
    repeat().then(() => {
      if (tapped.current) return;
      setMood('think');
      start.current = performance.now();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buried]);

  useEffect(() => {
    if (muted || tapped.current) return;
    asked.current = true;
    let live = true;
    const reaction = battle?.takeReaction?.();
    const asking = prompt();
    say(reaction ? [reaction, ...[asking].flat()] : asking).then(() => {
      // A tap that cut the prompt short has already set the mood.
      if (!live || tapped.current) return;
      setMood('think');
      start.current = performance.now();
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [muted]);

  const pick = async (choice: string, correct: string, index: number) => {
    if (buried) return;
    if (answered.current || wrongRef.current.includes(choice)) return;
    tapped.current = true;
    const tile = { choice, index };
    battle?.onTap?.();
    const mine = ++gen.current;
    const stale = () => gen.current !== mine;
    if (choice === correct) {
      answered.current = true;
      beep.yes();
      setMood('cheer');
      const wrongTaps = wrongRef.current.length;
      // A super move says its own line in place of the praise.
      const superLine = battle?.onRight(shown, tile, wrongTaps);
      const outcome = shown ? 'shown' : classify(wrongTaps, performance.now() - start.current, slowIsHint);
      const praise = nextPraise(wrongTaps, shown);
      await say(superLine || praise);
      // In Sound hunt a slow right answer is a hint for the boxes; only a wrong tap brings the card back.
      onDone(outcome, wrongTaps);
      return;
    }
    beep.oops();
    battle?.onMiss();
    const next = [...wrongRef.current, choice];
    wrongRef.current = next;
    setWrong(next);
    setMood('talk');
    if (next.length >= 2) setShown(true);
    await hint(stale);
    if (stale()) return;
    if (next.length >= 2) {
      await say(L.showIt());
      if (stale()) return;
    }
    setMood('think');
  };

  return { wrong, shown, mood, pick };
}

/** Sound hunt: hear a sound, tap the matching letter. */
export function SoundHunt({ card, introduced, onDone, battle, muted, buried }: QuestionProps) {
  const target = card.target;
  // Short and long vowels are practised side by side: when both are known, the
  // other one is always a choice, so the child has to listen for the difference.
  const long = longOf(target);
  const partner = huntPartner(target, introduced);
  const [choices] = useState(() => huntChoices(target, introduced));
  const ladder = useLadder(
    () => L.huntPrompt(target),
    // With a short/long partner on screen, the hint plays the two sounds side by side.
    () => say(partner && long ? [L.huntHint(target), L.shortLong(long)].flat() : L.huntHint(target)),
    onDone,
    battle,
    { muted, buried, repeat: () => say(L.sound(target)) },
  );
  return (
    <div className="activity">
      {!battle && <Bip mood={ladder.mood} size={170} />}
      <button className="replay" onClick={() => say(L.sound(target))} aria-label="Hear the sound again">
        🔊
      </button>
      <div className="choices">
        {choices.map((c, i) => (
          <button
            key={c}
            className={`tile ${ladder.wrong.includes(c) ? 'faded' : ''} ${ladder.shown && c === target ? 'glow' : ''}`}
            data-right={import.meta.env.DEV && c === target ? '' : undefined}
            onClick={() => ladder.pick(c, target, i)}
          >
            {showLetter(c)}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Blend it: hear a word, tap the written word that says it. Help sounds it out. */
export function BlendIt({ card, introduced, onDone, battle, muted, buried }: QuestionProps) {
  const word = card.target;
  const [choices] = useState(() => shuffle([word, ...blendDistractors(word, introduced)]));
  const [lit, setLit] = useState(-1);
  const soundOut = async (stale: () => boolean) => {
    const parts = graphemes(word);
    for (let i = 0; i < parts.length; i++) {
      setLit(i);
      await say(L.pure(parts[i], blendClip(word, parts[i])));
      if (stale()) return setLit(-1);
    }
    setLit(-1);
    await say(L.wordSlow(word));
  };
  const ladder = useLadder(() => L.blendPrompt(word), soundOut, onDone, battle, { muted, slowIsHint: false, buried, repeat: () => say(L.word(word)) });
  return (
    <div className="activity">
      {!battle && <Bip mood={ladder.mood} size={170} />}
      <button className="replay" onClick={() => say(L.word(word))} aria-label="Hear the word again">
        🔊
      </button>
      <div className="choices words">
        {choices.map((c, i) => (
          <button
            key={c}
            className={`tile word ${ladder.wrong.includes(c) ? 'faded' : ''} ${ladder.shown && c === word ? 'glow' : ''}`}
            data-right={import.meta.env.DEV && c === word ? '' : undefined}
            onClick={() => ladder.pick(c, word, i)}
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
