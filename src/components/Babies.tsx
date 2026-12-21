// Egg hatch's babies: 8 kinds in 3 colors, flat SVG, each facing right on a 100 by 100 drawing.
import type { ReactNode } from 'react';
import { kindName, parseBaby, type BabyColor, type Kind } from '../egg/babies';

const INK = '#2b2d42';

interface Palette {
  main: string;
  light: string;
  dark: string;
}

const PALETTES: Record<BabyColor, Palette> = {
  teal: { main: '#2bb5b5', light: '#aeece6', dark: '#1a7f80' },
  yellow: { main: '#ffc94d', light: '#fff0b8', dark: '#d9962a' },
  purple: { main: '#9775fa', light: '#dcd0ff', dark: '#6741d9' },
};

const eye = (cx: number, cy: number, r = 5) => (
  <g>
    <circle cx={cx} cy={cy} r={r} fill="#fff" stroke={INK} strokeWidth="1.5" />
    <circle cx={cx + 1} cy={cy} r={r * 0.5} fill={INK} />
  </g>
);

const SHAPES: Record<Kind, (c: Palette) => ReactNode> = {
  trex: (c) => (
    <>
      <path d="M26 62C8 62 4 78 4 84c14-2 22-6 30-10z" fill={c.main} stroke={INK} strokeWidth="2.5" />
      <ellipse cx="44" cy="68" rx="25" ry="19" fill={c.main} stroke={INK} strokeWidth="2.5" />
      <ellipse cx="46" cy="74" rx="14" ry="10" fill={c.light} />
      <rect x="33" y="78" width="11" height="14" rx="5" fill={c.main} stroke={INK} strokeWidth="2.5" />
      <rect x="52" y="78" width="11" height="14" rx="5" fill={c.main} stroke={INK} strokeWidth="2.5" />
      <path d="M62 66l9 4" stroke={INK} strokeWidth="3" />
      <path d="M48 40c0-16 12-24 28-24 14 0 22 10 22 22 0 14-8 22-20 22H60c-8 0-12-8-12-20z" fill={c.main} stroke={INK} strokeWidth="2.5" />
      <path d="M70 48h26" stroke={INK} strokeWidth="2.5" />
      <path d="M76 48l2 6 3-6zM86 48l2 5 3-5z" fill="#fff" stroke={INK} strokeWidth="1.5" />
      {eye(68, 32, 6)}
    </>
  ),
  longneck: (c) => (
    <>
      <path d="M20 66C8 68 6 80 4 84c14-2 22-8 28-14z" fill={c.main} stroke={INK} strokeWidth="2.5" />
      <path d="M52 62C52 40 56 30 58 22h14c0 10-4 22-6 40z" fill={c.main} stroke={INK} strokeWidth="2.5" />
      <ellipse cx="42" cy="68" rx="26" ry="18" fill={c.main} stroke={INK} strokeWidth="2.5" />
      <ellipse cx="44" cy="74" rx="15" ry="9" fill={c.light} />
      <rect x="28" y="78" width="11" height="14" rx="5" fill={c.main} stroke={INK} strokeWidth="2.5" />
      <rect x="52" y="78" width="11" height="14" rx="5" fill={c.main} stroke={INK} strokeWidth="2.5" />
      <ellipse cx="72" cy="20" rx="16" ry="12" fill={c.main} stroke={INK} strokeWidth="2.5" />
      <path d="M62 38h12" stroke={c.dark} strokeWidth="2.5" />
      {eye(74, 17, 5)}
      <path d="M80 26q4 2 8 0" stroke={INK} strokeWidth="2" fill="none" strokeLinecap="round" />
    </>
  ),
  triceratops: (c) => (
    <>
      <path d="M22 66C10 66 6 78 4 82c12-1 20-5 26-10z" fill={c.main} stroke={INK} strokeWidth="2.5" />
      <ellipse cx="44" cy="68" rx="27" ry="19" fill={c.main} stroke={INK} strokeWidth="2.5" />
      <ellipse cx="46" cy="75" rx="15" ry="9" fill={c.light} />
      <rect x="30" y="78" width="11" height="14" rx="5" fill={c.main} stroke={INK} strokeWidth="2.5" />
      <rect x="54" y="78" width="11" height="14" rx="5" fill={c.main} stroke={INK} strokeWidth="2.5" />
      <circle cx="68" cy="44" r="26" fill={c.dark} stroke={INK} strokeWidth="2.5" />
      <circle cx="68" cy="44" r="17" fill={c.light} />
      <ellipse cx="72" cy="52" rx="18" ry="14" fill={c.main} stroke={INK} strokeWidth="2.5" />
      <path d="M78 36l6-22 4 24zM64 36l-4-20 10 20z" fill="#fff" stroke={INK} strokeWidth="2" />
      <path d="M86 52l8-4-2 12z" fill="#fff" stroke={INK} strokeWidth="2" />
      {eye(72, 46, 5)}
    </>
  ),
  stegosaurus: (c) => (
    <>
      <path d="M24 62C10 60 4 70 4 78l6 2c6-2 14-2 22-8z" fill={c.main} stroke={INK} strokeWidth="2.5" />
      <path d="M8 76l-4-6 8 2zM14 72l-3-8 8 4z" fill={c.dark} />
      <path d="M26 50l8-16 6 14 8-18 6 16 8-14 4 14z" fill={c.dark} stroke={INK} strokeWidth="2.5" />
      <ellipse cx="46" cy="66" rx="27" ry="18" fill={c.main} stroke={INK} strokeWidth="2.5" />
      <ellipse cx="48" cy="73" rx="15" ry="9" fill={c.light} />
      <rect x="32" y="76" width="11" height="16" rx="5" fill={c.main} stroke={INK} strokeWidth="2.5" />
      <rect x="56" y="76" width="11" height="16" rx="5" fill={c.main} stroke={INK} strokeWidth="2.5" />
      <ellipse cx="80" cy="64" rx="15" ry="11" fill={c.main} stroke={INK} strokeWidth="2.5" />
      {eye(82, 60, 4.5)}
      <path d="M86 69q4 2 8 0" stroke={INK} strokeWidth="2" fill="none" strokeLinecap="round" />
    </>
  ),
  raptor: (c) => (
    <>
      <path d="M26 60C12 52 6 44 4 34c6 10 16 14 30 20z" fill={c.main} stroke={INK} strokeWidth="2.5" />
      <ellipse cx="44" cy="64" rx="22" ry="17" fill={c.main} stroke={INK} strokeWidth="2.5" />
      <ellipse cx="46" cy="70" rx="12" ry="9" fill={c.light} />
      <rect x="34" y="74" width="9" height="18" rx="4.5" fill={c.main} stroke={INK} strokeWidth="2.5" />
      <rect x="52" y="74" width="9" height="18" rx="4.5" fill={c.main} stroke={INK} strokeWidth="2.5" />
      <path d="M62 62l8 3m-4-9l8 1" stroke={INK} strokeWidth="2.5" strokeLinecap="round" />
      <path d="M50 38c0-14 8-22 22-22 12 0 14 6 24 16 2 4-2 8-8 8H66c-8 0-16 4-16-2z" fill={c.main} stroke={INK} strokeWidth="2.5" />
      <path d="M52 22l-8-4 4 10zM60 18l-6-8 2 12z" fill={c.dark} />
      <path d="M70 40l22-1" stroke={INK} strokeWidth="2.5" />
      {eye(68, 30, 5.5)}
    </>
  ),
  ankylosaurus: (c) => (
    <>
      <path d="M20 72C12 70 10 74 9 80" stroke={INK} strokeWidth="9" fill="none" strokeLinecap="round" />
      <path d="M20 72C12 70 10 74 9 80" stroke={c.main} strokeWidth="5" fill="none" strokeLinecap="round" />
      <circle cx="10" cy="80" r="7.5" fill={c.dark} stroke={INK} strokeWidth="2.5" />
      <rect x="28" y="76" width="12" height="16" rx="5" fill={c.main} stroke={INK} strokeWidth="2.5" />
      <rect x="56" y="76" width="12" height="16" rx="5" fill={c.main} stroke={INK} strokeWidth="2.5" />
      <path d="M18 74c0-24 14-34 32-34s32 10 32 34z" fill={c.dark} stroke={INK} strokeWidth="2.5" />
      <path d="M26 62h48M32 50h36" stroke={c.light} strokeWidth="2.5" fill="none" />
      <path d="M36 44l2-8 4 8zM50 40l2-8 4 8zM64 44l2-8 4 8z" fill={c.light} stroke={INK} strokeWidth="1.5" />
      <ellipse cx="82" cy="68" rx="14" ry="11" fill={c.main} stroke={INK} strokeWidth="2.5" />
      {eye(84, 64, 4.5)}
      <path d="M88 73q4 2 7 0" stroke={INK} strokeWidth="2" fill="none" strokeLinecap="round" />
    </>
  ),
  pterodactyl: (c) => (
    <>
      <path d="M50 50L4 24c10 22 18 38 38 44z" fill={c.main} stroke={INK} strokeWidth="2.5" />
      <path d="M50 50L24 70c12 4 20 2 28-8z" fill={c.dark} stroke={INK} strokeWidth="2.5" />
      <path d="M44 56C40 80 52 92 66 86c-2-12-2-22-6-34z" fill={c.main} stroke={INK} strokeWidth="2.5" />
      <ellipse cx="56" cy="62" rx="14" ry="18" fill={c.main} stroke={INK} strokeWidth="2.5" />
      <ellipse cx="58" cy="68" rx="8" ry="11" fill={c.light} />
      <path d="M50 40c-2-14 6-24 18-24 6 0 8 4 4 10l-10 8z" fill={c.dark} stroke={INK} strokeWidth="2.5" />
      <ellipse cx="62" cy="36" rx="14" ry="12" fill={c.main} stroke={INK} strokeWidth="2.5" />
      <path d="M72 34l26 6-26 6z" fill="#ffd8a8" stroke={INK} strokeWidth="2.5" />
      {eye(64, 32, 4.5)}
    </>
  ),
  duckbill: (c) => (
    <>
      <path d="M22 62C10 62 4 72 4 80c12 0 22-4 28-10z" fill={c.main} stroke={INK} strokeWidth="2.5" />
      <ellipse cx="42" cy="66" rx="24" ry="19" fill={c.main} stroke={INK} strokeWidth="2.5" />
      <ellipse cx="44" cy="73" rx="14" ry="9" fill={c.light} />
      <rect x="30" y="76" width="10" height="16" rx="5" fill={c.main} stroke={INK} strokeWidth="2.5" />
      <rect x="50" y="76" width="10" height="16" rx="5" fill={c.main} stroke={INK} strokeWidth="2.5" />
      <path d="M52 62c0-20 0-30 12-34 8-2 12 2 12 10l4 22z" fill={c.main} stroke={INK} strokeWidth="2.5" />
      <path d="M56 30c0-12 8-16 12-14l-2 14z" fill={c.dark} stroke={INK} strokeWidth="2.5" />
      <ellipse cx="82" cy="40" rx="16" ry="9" fill={c.light} stroke={INK} strokeWidth="2.5" />
      <ellipse cx="68" cy="36" rx="12" ry="12" fill={c.main} stroke={INK} strokeWidth="2.5" />
      {eye(70, 32, 4.5)}
    </>
  ),
};

/** The eggshell a baby peeks out of: the bottom of the egg with a zigzag top edge. */
const SHELL = 'M10 74L22 62 34 76 46 62 58 76 70 62 82 76 94 64C96 92 76 99 52 99 28 99 8 92 10 74Z';

/** One baby by id ("trex-teal"). With `shell` it peeks out of its eggshell; inside the cracked egg it has none. */
export function Baby({ id, size = 100, silhouette = false, shell = false }: { id: string; size?: number; silhouette?: boolean; shell?: boolean }) {
  const { kind, color } = parseBaby(id);
  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      role="img"
      aria-label={`A baby ${kindName(id)}, ${color}`}
      style={{ display: 'block', ...(silhouette ? { filter: 'brightness(0) opacity(0.18)' } : {}) }}
      strokeLinejoin="round"
    >
      {!shell && <ellipse cx="50" cy="93" rx="30" ry="4" fill="rgba(0,0,0,0.12)" />}
      {SHAPES[kind](PALETTES[color])}
      {shell && <path d={SHELL} fill="#fff4d6" stroke={INK} strokeWidth="2.5" />}
    </svg>
  );
}
