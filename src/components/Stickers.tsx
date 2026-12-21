import { useRef, useState, type ReactNode } from 'react';
import { MAX_SCALE, MIN_SCALE, clampScale, previewSize, resizePlaced } from '../stickerSize';
import type { Placed, Progress } from '../engine/session';
import { beep, say } from '../audio';
import { L } from '../lines';
import { Bip } from './Bip';
import { BipShelf } from './BipShop';
import { FireGemSticker, FlameBootsSticker, GoldenFootprintSticker, LavaRockBuddySticker, SmileyVolcanoSticker } from './VolcanoStickers';
import { FOSSILS } from '../battle/dig';
import { BOOMER_STICKER } from '../battle/dinoBattle';
import { FossilSticker } from './Fossils';
import { BonkSticker, BoomerSticker, ChompSticker, StegoSticker, SwoopSticker } from './BossStickers';

export interface Sticker {
  id: string;
  /** An emoji, or a drawing sized in em that grows and shrinks with the font size like one. */
  art: ReactNode;
  name: string;
  price: number;
}

const s = (art: ReactNode, name: string, price: number): Sticker => ({ id: name, art, name, price });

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

/** The sticker Big Boss Boomer gives, every time he falls. */
export { BOOMER_STICKER };

/** Boss stickers: never in the shop, only won by beating that boss. */
export const BOSS_STICKERS: Sticker[] = [
  s('🎖️', 'Captain Grumble medal', 0),
  s(<StegoSticker />, 'Sneaky Stego sticker', 0),
  s(<SwoopSticker />, 'Swoop sticker', 0),
  s(<ChompSticker />, 'Master Chomp sticker', 0),
  s(<BonkSticker />, 'Bonk sticker', 0),
  s(<BoomerSticker />, BOOMER_STICKER, 0),
];

/** Volcano run's treasures: never in the shop, only found by finishing a run. */
export const TREASURE_STICKERS: Sticker[] = [
  s(<SmileyVolcanoSticker />, 'smiley volcano', 0),
  s(<FireGemSticker />, 'fire gem', 0),
  s(<LavaRockBuddySticker />, 'lava rock buddy', 0),
  s(<FlameBootsSticker />, 'flame boots', 0),
  s(<GoldenFootprintSticker />, 'golden footprint', 0),
];

/** Fossil dig's skeletons, one sticker each: never in the shop, only given by a finished dig. */
export const fossilStickerId = (fossilId: string) => `fossil-${fossilId}`;
export const FOSSIL_STICKERS: Sticker[] = FOSSILS.map((f) => ({
  id: fossilStickerId(f.id),
  art: <FossilSticker id={f.id} />,
  name: `${f.name} skeleton`,
  price: 0,
}));

export const stickerById = (id: string) =>
  STICKERS.find((x) => x.id === id) ??
  BOSS_STICKERS.find((x) => x.id === id) ??
  TREASURE_STICKERS.find((x) => x.id === id) ??
  FOSSIL_STICKERS.find((x) => x.id === id);

/** A small picture on each tab, for a child who cannot read the word yet. */
function TabPicture({ tab }: { tab: Tab }) {
  return tab === 'stickers' ? (
    <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden>
      <rect x="3" y="3" width="24" height="24" rx="6" fill="#ffc94d" stroke="#e8a317" strokeWidth="2" />
      <path d="M15 8 L17 13 L22 13 L18 16.5 L19.5 21.5 L15 18.5 L10.5 21.5 L12 16.5 L8 13 L13 13 Z" fill="#fff" />
    </svg>
  ) : (
    <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden>
      <rect x="4" y="7" width="22" height="18" rx="7" fill="#2bb5b5" />
      <rect x="8" y="11" width="14" height="9" rx="4" fill="#123" />
      <circle cx="12" cy="15.5" r="1.8" fill="#7cffcb" />
      <circle cx="18" cy="15.5" r="1.8" fill="#7cffcb" />
      <line x1="15" y1="7" x2="15" y2="2.5" stroke="#355" strokeWidth="2" />
      <circle cx="15" cy="2.5" r="2" fill="#ff7a59" />
    </svg>
  );
}

const TAB_KEY = 'dinospell-shop-tab';
type Tab = 'stickers' | 'bip';

/** The shop: tap a sticker to buy it with stars, or an outfit for Bip. Bought stickers wait in the tray on the scene. */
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
  // The shop opens on the tab used last, and on stickers the first time.
  const [tab, setTabState] = useState<Tab>(() => (localStorage.getItem(TAB_KEY) === 'bip' ? 'bip' : 'stickers'));
  // The headband shows only while a headband tile was the last one tapped.
  const [showBand, setShowBand] = useState(false);
  // Bip cheers for a moment, then rests, so the next outfit's cheer shows its trail again.
  const calm = useRef<number | undefined>(undefined);
  const outfitMood = (m: 'happy' | 'cheer' | 'think') => {
    window.clearTimeout(calm.current);
    setMood(m);
    if (m === 'cheer') calm.current = window.setTimeout(() => setMood('happy'), 1500);
  };
  const setTab = (t: Tab) => {
    localStorage.setItem(TAB_KEY, t);
    setTabState(t);
  };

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
        <Bip mood={mood} size={130} band={showBand} />
        <button className="scene-btn" onClick={onScene} aria-label="My picture">
          🖼️
        </button>
      </div>
      <div className="shop-tabs" role="tablist">
        {(['stickers', 'bip'] as const).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>
            <TabPicture tab={t} />
            {t === 'stickers' ? 'Stickers' : 'Bip'}
          </button>
        ))}
      </div>
      {tab === 'bip' && <BipShelf progress={progress} onChange={onChange} onMood={outfitMood} onBand={setShowBand} />}
      {tab === 'stickers' && (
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
      )}
    </main>
  );
}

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
 * smaller or flip it, then tap the picture to stick it down. Once stuck it cannot move or flip, but it can
 * still be made bigger or smaller, or peeled off, which throws it away.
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
  const bgId = BACKGROUNDS.some((b) => b.id === progress.bg) ? progress.bg! : BACKGROUNDS[0].id;
  const allScenes: Record<string, Placed[]> = { valley: progress.scene ?? [], ...progress.scenes };
  const placed = allScenes[bgId] ?? [];
  const Background = BACKGROUNDS.find((b) => b.id === bgId)!.Art;

  const save = (scene: Placed[], newTray = tray) =>
    onChange({ ...progress, scene: undefined, scenes: { ...allScenes, [bgId]: scene }, tray: newTray });

  const pickBg = (id: string) => {
    if (id === bgId) return;
    beep.tap();
    setSelected(null);
    onChange({ ...progress, bg: id });
  };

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

  const resize = (f: number) => setHeld((h) => h && { ...h, scale: clampScale(h.scale, f) });
  const sel = placed.find((p) => p.uid === selected);
  const heldArt = held !== null ? stickerById(tray[held.index])?.art : null;

  return (
    <main className="scene-wrap">
      <div className="bg-picker" aria-label="Pick a background">
        {BACKGROUNDS.map(({ id, name, Art }) => (
          <button
            key={id}
            className={`bg-thumb ${id === bgId ? 'on' : ''}`}
            onClick={() => pickBg(id)}
            aria-label={name}
            aria-pressed={id === bgId}
          >
            <Art />
          </button>
        ))}
      </div>
      <div className="scene-fit">
        <div
          ref={board}
          className={`scene ${held !== null ? 'placing' : ''}`}
          onPointerDown={stickHere}
          onPointerMove={(e) => held !== null && e.pointerType === 'mouse' && setHover(pos(e))}
          onPointerLeave={() => setHover(null)}
        >
          <Background />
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
      </div>

      <div className="scene-tools">
        {held && heldArt ? (
          <>
            <div className="held-preview" aria-label="Sticker in my hand">
              <span style={{ fontSize: `${previewSize(held.scale)}px` }}>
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
              <span style={{ fontSize: `${previewSize(sel.scale)}px` }}>{stickerById(sel.sticker)?.art}</span>
            </div>
            <button
              aria-label="Smaller"
              onClick={() => save(resizePlaced(placed, sel.uid, 1 / 1.25))}
              disabled={sel.scale <= MIN_SCALE}
            >
              ➖
            </button>
            <button
              aria-label="Bigger"
              onClick={() => save(resizePlaced(placed, sel.uid, 1.25))}
              disabled={sel.scale >= MAX_SCALE}
            >
              ➕
            </button>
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

/** The backgrounds the child can stick stickers on. Each keeps its own stickers. */
const BACKGROUNDS: { id: string; name: string; Art: () => React.ReactElement }[] = [
  { id: 'valley', name: "Bip's valley", Art: Valley },
  { id: 'beach', name: 'Beach', Art: Beach },
  { id: 'jungle', name: 'Jungle', Art: Jungle },
  { id: 'sea', name: 'Under the sea', Art: Sea },
  { id: 'snow', name: 'Snowy hill', Art: Snow },
  { id: 'space', name: 'Outer space', Art: Space },
];

const Bg = ({ children }: { children: React.ReactNode }) => (
  <svg className="scene-bg" viewBox="0 0 1000 600" preserveAspectRatio="none" aria-hidden>
    {children}
  </svg>
);

/** A vertical gradient fill; ids are per background so thumbnails don't clash. */
const Grad = ({ id, top, bottom }: { id: string; top: string; bottom: string }) => (
  <defs>
    <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
      <stop offset="0" stopColor={top} />
      <stop offset="1" stopColor={bottom} />
    </linearGradient>
  </defs>
);

/** Bip's valley: grassy hills and a friendly volcano. */
function Valley() {
  return (
    <Bg>
      <Grad id="sky-valley" top="#8fdcf2" bottom="#e6f9ff" />
      <rect width="1000" height="600" fill="url(#sky-valley)" />
      <circle cx="860" cy="90" r="50" fill="#ffe27a" />
      <path d="M560 400 L700 170 L760 170 L900 400 Z" fill="#8a6a5a" />
      <path d="M700 170 L730 120 L760 170 Z" fill="#ff7a59" />
      <path d="M720 175 L700 230 L735 205 L760 250 L760 175 Z" fill="#ff9b59" opacity="0.8" />
      <ellipse cx="200" cy="420" rx="320" ry="120" fill="#7fcf8f" />
      <ellipse cx="760" cy="440" rx="380" ry="110" fill="#6cc27e" />
      <rect y="430" width="1000" height="170" fill="#8bd48f" />
      <path d="M0 520 Q250 490 500 520 T1000 520 V600 H0 Z" fill="#79c97f" />
    </Bg>
  );
}

/** Sunny beach: sea, sand and a palm-free shore to stick things on. */
function Beach() {
  return (
    <Bg>
      <Grad id="sky-beach" top="#7fd3f7" bottom="#fdf3d8" />
      <rect width="1000" height="600" fill="url(#sky-beach)" />
      <circle cx="150" cy="110" r="60" fill="#ffd54d" />
      <ellipse cx="620" cy="110" rx="90" ry="26" fill="#fff" opacity="0.9" />
      <ellipse cx="690" cy="95" rx="60" ry="24" fill="#fff" opacity="0.9" />
      <rect y="280" width="1000" height="140" fill="#3fb6d9" />
      <path d="M0 300 Q60 285 120 300 T240 300 T360 300 T480 300 T600 300 T720 300 T840 300 T960 300 T1080 300" stroke="#bfefff" strokeWidth="6" fill="none" />
      <path d="M0 410 Q250 370 500 400 T1000 395 V600 H0 Z" fill="#f6dd9c" />
      <path d="M0 470 Q300 440 600 470 T1000 460 V600 H0 Z" fill="#f1d088" />
      <circle cx="180" cy="520" r="8" fill="#ffb3a7" />
      <circle cx="820" cy="540" r="7" fill="#fff" />
      <circle cx="520" cy="560" r="6" fill="#ffb3a7" />
    </Bg>
  );
}

/** Jungle: big leaves and a vine-hung canopy. */
function Jungle() {
  const leaf = (x: number, y: number, r: number, c: string) => (
    <ellipse key={`${x}-${y}`} cx={x} cy={y} rx={r * 1.6} ry={r} fill={c} transform={`rotate(-25 ${x} ${y})`} />
  );
  return (
    <Bg>
      <Grad id="sky-jungle" top="#a9e6b0" bottom="#e9f8d9" />
      <rect width="1000" height="600" fill="url(#sky-jungle)" />
      <rect x="120" y="80" width="40" height="400" fill="#8a6a4a" />
      <rect x="780" y="60" width="46" height="420" fill="#7a5c40" />
      <path d="M300 0 Q310 120 290 220" stroke="#3f9c4f" strokeWidth="8" fill="none" />
      <path d="M600 0 Q585 90 605 170" stroke="#3f9c4f" strokeWidth="8" fill="none" />
      {[
        leaf(100, 60, 70, '#3f9c4f'),
        leaf(240, 30, 60, '#4fb35d'),
        leaf(420, 20, 70, '#3f9c4f'),
        leaf(560, 50, 55, '#5cc46a'),
        leaf(720, 20, 70, '#4fb35d'),
        leaf(900, 60, 80, '#3f9c4f'),
      ]}
      <rect y="460" width="1000" height="140" fill="#6cbf5a" />
      <path d="M0 470 Q250 440 500 470 T1000 470 V600 H0 Z" fill="#5aab4c" />
      {[leaf(60, 470, 50, '#2f8a3f'), leaf(330, 480, 40, '#3f9c4f'), leaf(640, 470, 45, '#2f8a3f'), leaf(940, 480, 50, '#3f9c4f')]}
    </Bg>
  );
}

/** Under the sea: water, bubbles, sand and seaweed. */
function Sea() {
  return (
    <Bg>
      <Grad id="sky-sea" top="#5ec8e8" bottom="#1f6fa8" />
      <rect width="1000" height="600" fill="url(#sky-sea)" />
      {[
        [120, 120, 14],
        [150, 70, 9],
        [700, 160, 16],
        [730, 100, 10],
        [860, 60, 8],
        [420, 90, 11],
      ].map(([x, y, r]) => (
        <circle key={`${x}`} cx={x} cy={y} r={r} fill="none" stroke="#d6f6ff" strokeWidth="4" opacity="0.8" />
      ))}
      <path d="M80 520 Q60 460 90 410 Q120 360 95 300" stroke="#3fae6a" strokeWidth="16" fill="none" strokeLinecap="round" />
      <path d="M880 520 Q900 450 870 400 Q845 350 875 290" stroke="#3fae6a" strokeWidth="16" fill="none" strokeLinecap="round" />
      <path d="M560 520 Q545 470 570 430" stroke="#ff8a8a" strokeWidth="14" fill="none" strokeLinecap="round" />
      <path d="M0 500 Q250 470 500 500 T1000 495 V600 H0 Z" fill="#f2d79b" />
      <path d="M0 550 Q300 525 600 550 T1000 545 V600 H0 Z" fill="#e8c983" />
    </Bg>
  );
}

/** Snowy hill: pale sky, snowflakes and white hills. */
function Snow() {
  return (
    <Bg>
      <Grad id="sky-snow" top="#b7d9f5" bottom="#f2f8ff" />
      <rect width="1000" height="600" fill="url(#sky-snow)" />
      {[
        [80, 80],
        [240, 160],
        [400, 60],
        [560, 140],
        [720, 70],
        [880, 150],
        [320, 250],
        [640, 240],
      ].map(([x, y]) => (
        <circle key={`${x}`} cx={x} cy={y} r="7" fill="#fff" />
      ))}
      <path d="M520 380 L700 160 L880 380 Z" fill="#9fb4c8" />
      <path d="M650 220 L700 160 L750 220 L725 210 L700 230 L675 210 Z" fill="#fff" />
      <ellipse cx="220" cy="440" rx="340" ry="120" fill="#ffffff" />
      <ellipse cx="780" cy="460" rx="360" ry="110" fill="#eef5fc" />
      <rect y="450" width="1000" height="150" fill="#f7fbff" />
    </Bg>
  );
}

/** Outer space: dark sky, stars, a ringed planet and the moon's surface. */
function Space() {
  return (
    <Bg>
      <Grad id="sky-space" top="#1b1446" bottom="#3a2a7a" />
      <rect width="1000" height="600" fill="url(#sky-space)" />
      {[
        [60, 50],
        [180, 140],
        [300, 40],
        [430, 190],
        [520, 70],
        [640, 150],
        [760, 40],
        [930, 120],
        [880, 260],
        [110, 300],
        [380, 330],
      ].map(([x, y]) => (
        <circle key={`${x}`} cx={x} cy={y} r="4" fill="#fff8c8" />
      ))}
      <circle cx="780" cy="170" r="70" fill="#ffb86b" />
      <ellipse cx="780" cy="170" rx="120" ry="22" fill="none" stroke="#ffd9a8" strokeWidth="10" />
      <path d="M0 470 Q250 420 500 460 T1000 450 V600 H0 Z" fill="#9a97b8" />
      <ellipse cx="200" cy="520" rx="60" ry="16" fill="#7f7ca0" />
      <ellipse cx="700" cy="540" rx="80" ry="18" fill="#7f7ca0" />
      <ellipse cx="460" cy="500" rx="40" ry="10" fill="#7f7ca0" />
    </Bg>
  );
}
