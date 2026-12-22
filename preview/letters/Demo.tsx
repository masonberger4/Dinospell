// The test page for letters in a 3D scene: a few words to build by tapping (or by Tab and
// Enter), with the answers drawn as 3D eggs, crates, sand blocks or stones standing in a
// place. It is the smallest game that uses everything a real one will: the frame, the 3D
// host, the flat backup and the flight to a target. See vite.config.ts beside this file.
import { useEffect, useMemo, useRef, useState } from 'react';
import '../../src/index.css';
import { BipFlat } from '../../src/components/BipFlat';
import { FrameAnswers, FrameScene, GameFrame } from '../../src/frame/GameFrame';
import { SQUARE_TILE, type TileLook } from '../../src/frame/fit';
import { useStage3D } from '../../src/frame/Stage3D';
import type { LetterShapeName } from '../../src/three/letterShapes';
import type { LettersDemo } from '../../src/three/lettersDemo';
import type { PlaceId } from '../../src/three/places';
import './demo.css';

interface Round {
  /** The answer, a piece at a time: a letter, or a letter team that is one tile. */
  word: string[];
  /** Wrong tiles. */
  more: string[];
}

const ROUNDS: Round[] = [
  { word: ['s', 'u', 'n'], more: [] },
  { word: ['sh', 'i', 'p'], more: ['ch', 'm', 'o'] },
  { word: ['k', 'ing'], more: ['ank', 'o', 'ung'] },
  { word: ['igh'], more: ['a', 'sh'] },
];

const SHAPES: LetterShapeName[] = ['egg', 'crate', 'block', 'stone'];
/** Each body's flat tile: its classes, the box the frame sizes it in, and its shape. */
const FLAT: Record<LetterShapeName, { tile: string; tray: string; look: TileLook }> = {
  egg: { tile: 'egg-tile', tray: 'egg-tray', look: { aspect: 84 / 104, letters: 0.54, words: 0.5, max: 112, widest: 1.1 } },
  crate: { tile: 'crate', tray: 'crates', look: SQUARE_TILE },
  block: { tile: '', tray: 'choices', look: SQUARE_TILE },
  stone: { tile: '', tray: 'choices', look: SQUARE_TILE },
};

interface Tile {
  id: string;
  label: string;
}

/** A round's tiles, mixed the same way every time. */
function deal(r: Round): Tile[] {
  const all = [...r.word, ...r.more].map((label, i) => ({ id: `${label}${i}`, label }));
  return all.map((t, i) => ({ t, at: (i * 7 + 3) % all.length })).sort((a, b) => a.at - b.at).map((x) => x.t);
}

/** About how wide a piece's tile is, as a part of its height. */
const wideOf = (label: string, look: TileLook) => (label.length === 1 ? look.aspect : Math.max(look.aspect, 0.34 * label.length + 0.36));

export function Demo() {
  const q = useMemo(() => new URLSearchParams(location.search), []);
  const shape = SHAPES.includes(q.get('shape') as LetterShapeName) ? (q.get('shape') as LetterShapeName) : 'egg';
  const place = (q.get('place') ?? 'meadow') as PlaceId;
  const flat = FLAT[shape];
  const s3 = useStage3D<LettersDemo>(() => import('../../src/three/lettersDemo').then((m) => m.lettersDemo({ place, shape })), { off: q.has('flat'), paint: q.has('paint') });
  const play = s3.play;

  const [r, setR] = useState((Number(q.get('round')) || 0) % ROUNDS.length);
  const round = ROUNDS[r];
  const tiles = useMemo(() => deal(round), [round]);
  const [used, setUsed] = useState<string[]>([]);
  const [faded, setFaded] = useState<string[]>([]);
  const [bounce, setBounce] = useState<string | null>(null);
  const [hint, setHint] = useState(false);
  const [next, setNext] = useState(false);
  const placed = used.length;
  const gone = useRef(false);
  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
    };
  }, []);

  // The bench shows a space for each piece of the word.
  useEffect(() => {
    if (!play) return;
    play.release();
    play.scene.setSpaces(round.word.map((p) => wideOf(p, flat.look)));
    play.scene.mood('happy');
  }, [play, round, flat]);

  const pick = async (t: Tile, el: HTMLButtonElement) => {
    if (next || used.includes(t.id)) return;
    if (t.label !== round.word[placed]) {
      // A wrong tap: the tile shakes and fades, Bip thinks, and the right one glows.
      setBounce(t.id);
      setTimeout(() => !gone.current && setBounce((b) => (b === t.id ? null : b)), 500);
      setFaded((f) => [...f, t.id]);
      setHint(true);
      play?.scene.mood('think');
      return;
    }
    const space = play?.scene.space(placed);
    const landing = play && space ? play.fly(el, { object: space, size: space.userData.size, keep: true }) : Promise.resolve();
    setUsed((u) => [...u, t.id]);
    setHint(false);
    play?.scene.mood('happy');
    if (placed + 1 < round.word.length) return;
    await landing;
    await play?.scene.cheer();
    if (!gone.current) setNext(true);
  };

  const again = () => {
    setUsed([]);
    setFaded([]);
    setHint(false);
    setNext(false);
    setR((r + 1) % ROUNDS.length);
  };

  const link = (s: LetterShapeName) => {
    const to = new URLSearchParams(q);
    to.set('shape', s);
    to.set('round', String(r));
    return `?${to}`;
  };

  const top = (
    <div className="demo-top">
      <span className="dots" aria-label={`Word ${r + 1} of ${ROUNDS.length}`}>
        {ROUNDS.map((_, i) => (
          <span key={i} className={`dot ${i <= r ? 'on' : ''}`} />
        ))}
      </span>
      {SHAPES.map((s) => (
        <a key={s} href={link(s)} aria-current={s === shape}>
          {s}
        </a>
      ))}
      <span className="mode" data-mode={s3.mode}>
        {s3.mode === 'on' ? '3D' : s3.mode === 'off' ? 'flat' : '…'}
      </span>
    </div>
  );

  return (
    <div className="app">
      <header>
        <span className="logo">3D letters</span>
        <span className="stars">⭐ {r}</span>
      </header>
      <GameFrame top={top} tile={flat.look} className="demo">
        {s3.stage}
        <FrameScene className={`demo-scene ${s3.mode === 'on' ? '' : 'flat'}`}>
          {s3.mode !== 'on' && (
            <div className="demo-flat">
              <div className="demo-bip">
                <BipFlat mood={next ? 'cheer' : 'happy'} fill />
              </div>
              <div className="demo-bench">
                {round.word.map((p, i) => (
                  <span key={i} className={`demo-space ${i < placed ? 'filled' : ''}`}>
                    {i < placed ? p : ''}
                  </span>
                ))}
              </div>
            </div>
          )}
        </FrameScene>
        <FrameAnswers className="demo-answers">
          <button className="replay" aria-label="Hear the word again">
            🔊
          </button>
          {/* A new word, a new box: the frame sizes a question's tiles for the fullest its box has been. */}
          <div key={r} className={flat.tray}>
            {tiles
              .filter((t) => !used.includes(t.id))
              .map((t) => {
                const right = t.label === round.word[placed];
                return (
                  <button
                    key={`${r}:${t.id}`}
                    className={`tile ${flat.tile} ${shape === 'egg' ? `egg-${tiles.indexOf(t) % 4}` : ''} ${faded.includes(t.id) ? 'faded' : ''} ${bounce === t.id ? 'bounce' : ''} ${hint && right ? 'glow' : ''}`}
                    data-right={right ? '' : undefined}
                    onClick={(e) => void pick(t, e.currentTarget)}
                  >
                    {t.label}
                  </button>
                );
              })}
          </div>
          {next && (
            <button className="play demo-next" aria-label="Next word" onClick={again}>
              ➜
            </button>
          )}
        </FrameAnswers>
      </GameFrame>
    </div>
  );
}
