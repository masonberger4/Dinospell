import { useRef, useState } from 'react';
import type { Placed, Progress } from '../engine/session';
import { beep, say } from '../audio';
import { L } from '../lines';
import { Bip } from './Bip';

export interface Sticker {
  id: string;
  art: string;
  name: string;
  price: number;
}

const s = (art: string, name: string, price: number): Sticker => ({ id: name, art, name, price });

/** The shop's stickers, cheapest first. Prices are in stars (about 1 star per question). */
export const STICKERS: Sticker[] = [
  s('🥚', 'egg', 3),
  s('🌴', 'palm tree', 3),
  s('🍄', 'mushroom', 3),
  s('🌵', 'cactus', 3),
  s('🐞', 'ladybug', 3),
  s('🐸', 'frog', 3),
  s('🐢', 'turtle', 3),
  s('🦋', 'butterfly', 3),
  s('⚙️', 'gear', 3),
  s('🔧', 'wrench', 3),
  s('🎈', 'balloon', 3),
  s('🍦', 'ice cream', 3),
  s('🍩', 'donut', 3),
  s('🍕', 'pizza', 3),
  s('🦖', 'T. rex', 5),
  s('🦕', 'long-neck dinosaur', 5),
  s('🤖', 'robot', 5),
  s('🌋', 'volcano', 5),
  s('🐙', 'octopus', 5),
  s('🐶', 'puppy', 5),
  s('🐱', 'kitty', 5),
  s('🎁', 'present', 5),
  s('⚡', 'lightning', 5),
  s('🌙', 'moon', 5),
  s('🛸', 'flying saucer', 5),
  s('🪐', 'planet', 5),
  s('🚀', 'rocket', 8),
  s('🌈', 'rainbow', 8),
  s('🦄', 'unicorn', 8),
  s('👑', 'crown', 8),
  s('💎', 'gem', 8),
  s('🏆', 'trophy', 8),
];

export const stickerById = (id: string) => STICKERS.find((x) => x.id === id);

/** The shop: tap a sticker to buy it with stars. Bought stickers wait in the tray on the scene. */
export function Shop({
  progress,
  onChange,
  onScene,
}: {
  progress: Progress;
  onChange: (p: Progress) => void;
  onScene: () => void;
}) {
  const [bought, setBought] = useState<string | null>(null);
  const [mood, setMood] = useState<'happy' | 'cheer' | 'think'>('happy');

  const buy = (st: Sticker) => {
    if (progress.stars < st.price) {
      beep.oops();
      setMood('think');
      say(L.needStars());
      return;
    }
    beep.yes();
    setMood('cheer');
    setBought(st.id);
    onChange({
      ...progress,
      stars: progress.stars - st.price,
      tray: [...(progress.tray ?? []), st.id],
    });
    say(L.bought());
  };

  return (
    <main className="shop">
      <div className="shop-head">
        <Bip mood={mood} size={130} />
        <button className="scene-btn" onClick={onScene} aria-label="My picture">
          🖼️
        </button>
      </div>
      <div className="shop-grid">
        {STICKERS.map((st) => {
          const afford = progress.stars >= st.price;
          return (
            <button
              key={st.id}
              className={`shop-item ${afford ? '' : 'pricey'} ${bought === st.id ? 'just-bought' : ''}`}
              onClick={() => buy(st)}
              aria-label={`${st.name}, ${st.price} stars`}
            >
              <span className="art">{st.art}</span>
              <span className="price">
                {st.price} ⭐
              </span>
            </button>
          );
        })}
      </div>
    </main>
  );
}

const MIN_SCALE = 0.5;
const MAX_SCALE = 3;

/** A sticker picked up from the tray, sized and flipped before it is stuck down. */
interface Held {
  index: number;
  scale: number;
  flip: boolean;
}

const stickerTransform = (scale: number, flip: boolean) =>
  `translate(-50%, -50%) scale(${flip ? -scale : scale}, ${scale})`;

/**
 * The sticker scene, which works like real stickers: pick one from the tray, make it bigger,
 * smaller or flip it, then tap the picture to stick it down. Once stuck it cannot move or change;
 * the only thing left to do is peel it off, which throws it away.
 */
export function Scene({
  progress,
  onChange,
  onShop,
}: {
  progress: Progress;
  onChange: (p: Progress) => void;
  onShop: () => void;
}) {
  const board = useRef<HTMLDivElement>(null);
  const [held, setHeld] = useState<Held | null>(null);
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const tray = progress.tray ?? [];
  const placed = progress.scene ?? [];

  const save = (scene: Placed[], newTray = tray) => onChange({ ...progress, scene, tray: newTray });

  const pos = (e: React.PointerEvent) => {
    const r = board.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 };
  };

  const stickHere = (e: React.PointerEvent) => {
    if (held === null) {
      setSelected(null);
      return;
    }
    const { x, y } = pos(e);
    const uid = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const next = [...placed, { uid, sticker: tray[held.index], x, y, scale: held.scale, flip: held.flip }];
    beep.tap();
    save(
      next,
      tray.filter((_, i) => i !== held.index),
    );
    setHeld(null);
    setHover(null);
  };

  const resize = (f: number) =>
    setHeld((h) => h && { ...h, scale: Math.min(MAX_SCALE, Math.max(MIN_SCALE, h.scale * f)) });
  const sel = placed.find((p) => p.uid === selected);
  const heldArt = held !== null ? stickerById(tray[held.index])?.art : null;

  return (
    <main className="scene-wrap">
      <div
        ref={board}
        className={`scene ${held !== null ? 'placing' : ''}`}
        onPointerDown={stickHere}
        onPointerMove={(e) => held !== null && e.pointerType === 'mouse' && setHover(pos(e))}
        onPointerLeave={() => setHover(null)}
      >
        <SceneBackground />
        {placed.map((p) => (
          <div
            key={p.uid}
            className={`placed ${p.uid === selected ? 'sel' : ''}`}
            style={{ left: `${p.x}%`, top: `${p.y}%`, transform: stickerTransform(p.scale, p.flip) }}
            onPointerDown={(e) => {
              if (held !== null) return; // let the tap stick the held sticker on top
              e.stopPropagation();
              beep.tap();
              setSelected(p.uid === selected ? null : p.uid);
            }}
          >
            {stickerById(p.sticker)?.art}
          </div>
        ))}
        {held && hover && heldArt && (
          <div
            className="placed ghost"
            style={{ left: `${hover.x}%`, top: `${hover.y}%`, transform: stickerTransform(held.scale, held.flip) }}
          >
            {heldArt}
          </div>
        )}
      </div>

      <div className="scene-tools">
        {held && heldArt ? (
          <>
            <div className="held-preview" aria-label="Sticker in my hand">
              <span style={{ fontSize: `${Math.round(20 + 24 * held.scale)}px` }}>
                <span className="flipper" style={{ transform: `scaleX(${held.flip ? -1 : 1})` }}>
                  {heldArt}
                </span>
              </span>
            </div>
            <button aria-label="Smaller" onClick={() => resize(1 / 1.25)} disabled={held.scale <= MIN_SCALE}>
              ➖
            </button>
            <button aria-label="Bigger" onClick={() => resize(1.25)} disabled={held.scale >= MAX_SCALE}>
              ➕
            </button>
            <button aria-label="Flip" onClick={() => setHeld({ ...held, flip: !held.flip })}>
              ↔️
            </button>
            <button
              aria-label="Put it back in the tray"
              onClick={() => {
                setHeld(null);
                setHover(null);
              }}
            >
              ↩️
            </button>
          </>
        ) : sel ? (
          <>
            <div className="held-preview peel" aria-hidden>
              <span>{stickerById(sel.sticker)?.art}</span>
            </div>
            <button
              className="peel-btn"
              aria-label="Peel off and throw away"
              onClick={() => {
                beep.oops();
                save(placed.filter((p) => p.uid !== sel.uid));
                setSelected(null);
              }}
            >
              🗑️
            </button>
            <button aria-label="Keep it" onClick={() => setSelected(null)}>
              ✔
            </button>
          </>
        ) : (
          <>
            <div className="tray" aria-label="My stickers">
              {tray.length === 0 && <span className="tray-empty">🛍️ ➜</span>}
              {tray.map((id, i) => (
                <button
                  key={`${id}-${i}`}
                  className="tray-item"
                  onClick={() => {
                    beep.tap();
                    setSelected(null);
                    setHeld({ index: i, scale: 1, flip: false });
                  }}
                  aria-label={stickerById(id)?.name}
                >
                  {stickerById(id)?.art}
                </button>
              ))}
            </div>
            <button className="shop-btn" onClick={onShop} aria-label="Sticker shop">
              🛍️
            </button>
            <button className="print-btn" onClick={() => window.print()} aria-label="Print my picture">
              🖨️
            </button>
          </>
        )}
      </div>
    </main>
  );
}

/** Bip's valley: an original backdrop for the stickers. */
function SceneBackground() {
  return (
    <svg className="scene-bg" viewBox="0 0 1000 600" preserveAspectRatio="none" aria-hidden>
      <defs>
        <linearGradient id="sky" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#8fdcf2" />
          <stop offset="1" stopColor="#e6f9ff" />
        </linearGradient>
      </defs>
      <rect width="1000" height="600" fill="url(#sky)" />
      <circle cx="860" cy="90" r="50" fill="#ffe27a" />
      <path d="M560 400 L700 170 L760 170 L900 400 Z" fill="#8a6a5a" />
      <path d="M700 170 L730 120 L760 170 Z" fill="#ff7a59" />
      <path d="M720 175 L700 230 L735 205 L760 250 L760 175 Z" fill="#ff9b59" opacity="0.8" />
      <ellipse cx="200" cy="420" rx="320" ry="120" fill="#7fcf8f" />
      <ellipse cx="760" cy="440" rx="380" ry="110" fill="#6cc27e" />
      <rect y="430" width="1000" height="170" fill="#8bd48f" />
      <path d="M0 520 Q250 490 500 520 T1000 520 V600 H0 Z" fill="#79c97f" />
    </svg>
  );
}
