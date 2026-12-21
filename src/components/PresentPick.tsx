import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { say, sfx, stopSpeaking } from '../audio';
import { L } from '../lines';

export type Wrapping = 'present' | 'chest';

/** What the prize comes wrapped in. */
export const WRAPPING: Wrapping = 'present';

const INK = '#2b2b3a';
const COLORS = ['#ff7a6b', '#2bb5b5', '#9b6bd6'];
/** The wiggle starts, and Bip says the line once more, this long after the first line ends. */
export const WIGGLE_MS = 5000;
export const REPEAT_MS = 12000;
const SLIDE_MS = 500;
const SHAKE_MS = 700;
const OPEN_MS = 500;

type Phase = 'idle' | 'slide' | 'shake' | 'open' | 'out';

const shuffled = () => {
  const a = [...COLORS];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

function Box({ color, wrapping }: { color: string; wrapping: Wrapping }) {
  const ink = { stroke: INK, strokeWidth: 4, strokeLinejoin: 'round' as const };
  const band = '#fff7d6';
  if (wrapping === 'chest') {
    return (
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <rect x="12" y="48" width="76" height="42" rx="5" fill={color} {...ink} />
        <rect x="44" y="48" width="12" height="42" fill={band} {...ink} strokeWidth={3} />
        <g className="lid lid-chest">
          <path d="M12 48 V36 Q12 14 50 14 Q88 14 88 36 V48 Z" fill={color} {...ink} />
          <rect x="44" y="16" width="12" height="32" fill={band} {...ink} strokeWidth={3} />
          <circle cx="50" cy="48" r="6" fill="#ffc83d" {...ink} strokeWidth={3} />
        </g>
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <rect x="14" y="46" width="72" height="44" rx="4" fill={color} {...ink} />
      <rect x="44" y="46" width="12" height="44" fill={band} {...ink} strokeWidth={3} />
      <g className="lid lid-present">
        <rect x="8" y="32" width="84" height="16" rx="4" fill={color} {...ink} />
        <rect x="44" y="32" width="12" height="16" fill={band} {...ink} strokeWidth={3} />
        <ellipse cx="38" cy="24" rx="12" ry="8" fill={band} {...ink} strokeWidth={3} transform="rotate(-20 38 24)" />
        <ellipse cx="62" cy="24" rx="12" ry="8" fill={band} {...ink} strokeWidth={3} transform="rotate(20 62 24)" />
        <circle cx="50" cy="28" r="5" fill={band} {...ink} strokeWidth={3} />
      </g>
    </svg>
  );
}

interface Props {
  /** The prize sticker's picture, shown at the size the prize dialog always gave it. */
  art: ReactNode;
  wrapping?: Wrapping;
  /** Bip has finished asking: the wiggle and the second ask are timed from here. */
  asked: boolean;
  /** The child tapped a box; this component has already cut Bip short. */
  onPick: () => void;
  /** The sticker popped out. */
  onOpened: () => void;
  /** Bip should say the line once more. */
  onAskAgain: () => void;
}

/**
 * Three boxes drop in where the prize sticker sat. The child taps one; the other two shrink
 * away, it slides to the middle, shakes, opens and the sticker pops out. Nothing opens by itself.
 */
export function PresentPick({ art, wrapping = WRAPPING, asked, onPick, onOpened, onAskAgain }: Props) {
  const [colors] = useState(shuffled);
  const [phase, setPhase] = useState<Phase>('idle');
  const [chosen, setChosen] = useState(-1);
  const [wiggle, setWiggle] = useState(false);
  const cb = useRef({ onPick, onOpened, onAskAgain });
  cb.current = { onPick, onOpened, onAskAgain };
  const name = wrapping === 'chest' ? 'Chest' : 'Present';

  useEffect(() => {
    if (!asked || phase !== 'idle') return;
    const a = setTimeout(() => setWiggle(true), WIGGLE_MS);
    const b = setTimeout(() => cb.current.onAskAgain(), REPEAT_MS);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [asked, phase]);

  useEffect(() => {
    if (phase === 'slide') {
      const t = setTimeout(() => setPhase('shake'), SLIDE_MS);
      return () => clearTimeout(t);
    }
    if (phase === 'shake') {
      sfx.spring();
      const t = setTimeout(() => setPhase('open'), SHAKE_MS);
      return () => clearTimeout(t);
    }
    if (phase === 'open') {
      sfx.pop();
      const t = setTimeout(() => setPhase('out'), OPEN_MS);
      return () => clearTimeout(t);
    }
    if (phase === 'out') {
      sfx.sparkle();
      cb.current.onOpened();
    }
  }, [phase]);

  const pick = (i: number) => {
    if (phase !== 'idle') return;
    stopSpeaking();
    setChosen(i);
    setPhase('slide');
    cb.current.onPick();
  };

  return (
    <div className={`present-stage phase-${phase}`}>
      {phase === 'out' && (
        <div className="present-reveal">
          <div className="prize-sticker">{art}</div>
          {Array.from({ length: 10 }, (_, k) => (
            <span key={k} className="burst" style={{ '--a': `${k * 36}deg` } as CSSProperties} aria-hidden="true">
              {k % 2 ? '✨' : '⭐'}
            </span>
          ))}
        </div>
      )}
      {colors.map((color, i) => (
        <button
          key={i}
          className={`present-box ${i === chosen ? 'chosen' : phase === 'idle' ? '' : 'gone'} ${wiggle && phase === 'idle' ? 'wiggle' : ''}`}
          style={{ '--i': i, '--dx': `calc(${1 - i} * (var(--box) + 16px))` } as CSSProperties}
          aria-label={`${name} ${i + 1}`}
          disabled={phase !== 'idle'}
          onClick={() => pick(i)}
        >
          <span className="present-bob">
            <Box color={color} wrapping={wrapping} />
          </span>
        </button>
      ))}
    </div>
  );
}

/**
 * The prize flow around the boxes: Bip asks, the child opens one. `ask` resolves once the sticker
 * has popped out, so the lines that follow it can be awaited in order.
 */
export function useGift() {
  const [asked, setAsked] = useState(false);
  const [opened, setOpened] = useState(false);
  const done = useRef<() => void>(() => {});
  return {
    asked,
    opened,
    open: () => {
      setOpened(true);
      done.current();
    },
    ask: (gone: () => boolean) => {
      // The promise is made before Bip speaks, so a tap that cuts him short cannot beat it.
      const open = new Promise<void>((r) => (done.current = r));
      void say(L.pickGift(WRAPPING)).then(() => {
        if (!gone()) setAsked(true);
      });
      return open;
    },
  };
}
