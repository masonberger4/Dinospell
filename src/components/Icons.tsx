import type { SVGProps } from 'react';

const INK = '#2b2d42';

function Svg({ children, ...p }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 64 64"
      width="1em"
      height="1em"
      aria-hidden="true"
      focusable="false"
      strokeLinejoin="round"
      strokeLinecap="round"
      style={{ display: 'block' }}
      {...p}
    >
      {children}
    </svg>
  );
}

const HEART = 'M32 56C10 41 6 28 6 20 6 12 12 7 19 7c6 0 10 3 13 8 3-5 7-8 13-8 7 0 13 5 13 13 0 8-4 21-26 36z';

export function HeartIcon({ full = true, ...p }: { full?: boolean } & SVGProps<SVGSVGElement>) {
  return (
    <Svg {...p}>
      <path d={HEART} fill={full ? '#ff4d6d' : '#f1e9ee'} stroke={INK} strokeWidth="4.5" />
      {full ? (
        <path d="M15 22c0-4 3-7 7-7" fill="none" stroke="#fff" strokeWidth="4.5" opacity="0.85" />
      ) : (
        <path d="M15 22c0-4 3-7 7-7" fill="none" stroke="#fff" strokeWidth="4.5" />
      )}
    </Svg>
  );
}

export function ShieldIcon(p: SVGProps<SVGSVGElement>) {
  return (
    <Svg {...p}>
      <path d="M32 6 54 13v17c0 14-9 22-22 28C19 52 10 44 10 30V13z" fill="#4dabf7" stroke={INK} strokeWidth="4.5" />
      <path d="M32 6v52C19 52 10 44 10 30V13z" fill="#339af0" />
      <path d="M32 6 54 13v17c0 14-9 22-22 28C19 52 10 44 10 30V13z" fill="none" stroke={INK} strokeWidth="4.5" />
      <path d="M32 19l4 8 9 1-7 6 2 9-8-5-8 5 2-9-7-6 9-1z" fill="#ffd43b" stroke={INK} strokeWidth="2.5" />
    </Svg>
  );
}

export function HomeIcon(p: SVGProps<SVGSVGElement>) {
  return (
    <Svg {...p}>
      <path d="M14 30v24h36V30" fill="#ffe8a3" stroke={INK} strokeWidth="4.5" />
      <path d="M6 32 32 9l26 23z" fill="#ff6b6b" stroke={INK} strokeWidth="4.5" />
      <rect x="27" y="38" width="10" height="16" rx="2" fill="#a47148" stroke={INK} strokeWidth="3.5" />
    </Svg>
  );
}

const CORNERS = 'M8 24V8h16M40 8h16v16M56 40v16H40M24 56H8V40';

export function FullscreenIcon(p: SVGProps<SVGSVGElement>) {
  return (
    <Svg {...p}>
      <path d={CORNERS} fill="none" stroke={INK} strokeWidth="13" />
      <path d={CORNERS} fill="none" stroke="#2bb5b5" strokeWidth="5.5" />
    </Svg>
  );
}

export function ShopIcon(p: SVGProps<SVGSVGElement>) {
  return (
    <Svg {...p}>
      <path d="M22 24v-5a10 10 0 0 1 20 0v5" fill="none" stroke={INK} strokeWidth="4.5" />
      <path d="M11 24h42l3 32H8z" fill="#ff8fab" stroke={INK} strokeWidth="4.5" />
      <path d="M32 33l3 6 6 1-4.5 4 1 6-5.5-3-5.5 3 1-6-4.5-4 6-1z" fill="#ffd43b" stroke={INK} strokeWidth="2.5" />
    </Svg>
  );
}

export function DinoIcon(p: SVGProps<SVGSVGElement>) {
  return (
    <Svg {...p}>
      <path d="M8 40c-2-5 0-10 5-12l6 5-3 8z" fill="#51cf66" stroke={INK} strokeWidth="4" />
      <path d="M12 52V34c0-9 7-15 16-15h6c4-8 14-8 19-2 3 4 2 9-1 12l-3 3v6c0 6-4 10-9 10l-2 4H34l-2-6h-8l-2 6z" fill="#69db7c" stroke={INK} strokeWidth="4.5" />
      <path d="M26 19l3-7 4 7M38 18l4-6 3 8" fill="#2f9e44" stroke={INK} strokeWidth="3.5" />
      <circle cx="46" cy="21" r="4" fill="#fff" stroke={INK} strokeWidth="3" />
      <circle cx="47" cy="21.5" r="1.8" fill={INK} />
      <path d="M44 33c3 1 6 0 8-2" fill="none" stroke={INK} strokeWidth="3" />
    </Svg>
  );
}

export function NinjaIcon(p: SVGProps<SVGSVGElement>) {
  return (
    <Svg {...p}>
      <circle cx="32" cy="34" r="22" fill="#343a63" stroke={INK} strokeWidth="4.5" />
      <path d="M11 29h42v14H11z" fill="#ffe0bd" stroke={INK} strokeWidth="4" />
      <circle cx="23" cy="36" r="4" fill="#fff" stroke={INK} strokeWidth="2.5" />
      <circle cx="41" cy="36" r="4" fill="#fff" stroke={INK} strokeWidth="2.5" />
      <circle cx="24" cy="36.5" r="2" fill={INK} />
      <circle cx="42" cy="36.5" r="2" fill={INK} />
      <path d="M12 21 4 12M52 21l8-9" stroke="#ff6b6b" strokeWidth="6" fill="none" />
      <path d="M12 21 4 12M52 21l8-9" stroke={INK} strokeWidth="1.5" fill="none" />
    </Svg>
  );
}

export function VolcanoIcon(p: SVGProps<SVGSVGElement>) {
  return (
    <Svg {...p}>
      <path d="M26 20 18 8M38 20l8-12M32 18V5" stroke="#ffd43b" strokeWidth="5" fill="none" />
      <path d="M4 56 22 22h20l18 34z" fill="#a0613a" stroke={INK} strokeWidth="4.5" />
      <path d="M22 22h20l-2 7H24z" fill="#ff6b3d" stroke={INK} strokeWidth="3.5" />
      <path d="M32 33v23M26 44l-5 12M38 42l6 14" stroke="#ff6b3d" strokeWidth="3.5" fill="none" />
    </Svg>
  );
}

export function PictureIcon(p: SVGProps<SVGSVGElement>) {
  return (
    <Svg {...p}>
      <rect x="7" y="10" width="50" height="44" rx="6" fill="#a5d8ff" stroke={INK} strokeWidth="4.5" />
      <circle cx="21" cy="25" r="6" fill="#ffd43b" stroke={INK} strokeWidth="3" />
      <path d="M9 50 26 32l10 11 7-7 12 14z" fill="#69db7c" stroke={INK} strokeWidth="4" />
    </Svg>
  );
}

export function TrainIcon(p: SVGProps<SVGSVGElement>) {
  return (
    <Svg {...p}>
      <path d="M8 24h30v22H8z" fill="#2bb5b5" stroke={INK} strokeWidth="4" />
      <path d="M38 30h12l8 8v8H38z" fill="#ffc94d" stroke={INK} strokeWidth="4" />
      <path d="M14 10h12v14H14z" fill="#ff6b6b" stroke={INK} strokeWidth="4" />
      <circle cx="19" cy="48" r="7" fill="#fff" stroke={INK} strokeWidth="4" />
      <circle cx="46" cy="48" r="7" fill="#fff" stroke={INK} strokeWidth="4" />
    </Svg>
  );
}

/** Sticker Station: the last stop on the Letter train map. */
export function StationIcon(p: SVGProps<SVGSVGElement>) {
  return (
    <Svg {...p}>
      <path d="M6 28 32 8l26 20z" fill="#ff6b6b" stroke={INK} strokeWidth="4" />
      <path d="M12 28h40v26H12z" fill="#ffe0bd" stroke={INK} strokeWidth="4" />
      <path d="M26 54V38h12v16z" fill="#5b4ba8" stroke={INK} strokeWidth="3" />
    </Svg>
  );
}

/** Fossil dig: a bone and a brush. */
export function DigIcon(p: SVGProps<SVGSVGElement>) {
  return (
    <Svg {...p}>
      <path d="M12 44 40 16" stroke={INK} strokeWidth="13" strokeLinecap="round" fill="none" />
      <path d="M12 44 40 16" stroke="#f7eedb" strokeWidth="7" strokeLinecap="round" fill="none" />
      <circle cx="42" cy="12" r="6" fill="#f7eedb" stroke={INK} strokeWidth="3.5" />
      <circle cx="48" cy="19" r="6" fill="#f7eedb" stroke={INK} strokeWidth="3.5" />
      <circle cx="10" cy="48" r="5" fill="#f7eedb" stroke={INK} strokeWidth="3.5" />
      <path d="M24 56 52 28" stroke={INK} strokeWidth="8" strokeLinecap="round" />
      <path d="M24 56 52 28" stroke="#c98a4b" strokeWidth="3" strokeLinecap="round" />
      <path d="M18 62l-6-6 8-6 6 6z" fill="#ffd43b" stroke={INK} strokeWidth="3" strokeLinejoin="round" />
    </Svg>
  );
}

const EGG = 'M32 6C20 6 11 26 11 40c0 11 9 18 21 18s21-7 21-18C53 26 44 6 32 6z';

export function EggIcon(p: SVGProps<SVGSVGElement>) {
  return (
    <Svg {...p}>
      <path d={EGG} fill="#fff4d6" stroke={INK} strokeWidth="4" />
      <circle cx="24" cy="30" r="4.5" fill="#ff6b6b" />
      <circle cx="40" cy="38" r="4.5" fill="#5b4ba8" />
      <circle cx="29" cy="46" r="3.5" fill="#2bb5b5" />
      <path d="M30 6l4 8-6 6 6 6" stroke={INK} strokeWidth="3" fill="none" />
    </Svg>
  );
}


/** The museum: a roof on columns. */
export function MuseumIcon(p: SVGProps<SVGSVGElement>) {
  return (
    <Svg {...p}>
      <path d="M6 24 32 8l26 16z" fill="#fff4e0" stroke={INK} strokeWidth="4" strokeLinejoin="round" />
      <path d="M16 28v22M28 28v22M40 28v22M52 28v22" stroke={INK} strokeWidth="8" strokeLinecap="round" />
      <path d="M16 28v22M28 28v22M40 28v22M52 28v22" stroke="#fff4e0" strokeWidth="3" strokeLinecap="round" />
      <path d="M6 56h52" stroke={INK} strokeWidth="5" strokeLinecap="round" />
    </Svg>
  );
}

export function NestIcon(p: SVGProps<SVGSVGElement>) {
  return (
    <Svg {...p}>
      <path d="M32 12c-8 0-13 11-13 20 0 4 5 7 13 7s13-3 13-7c0-9-5-20-13-20z" fill="#fff4d6" stroke={INK} strokeWidth="3.5" />
      <path d="M6 38c2 14 12 20 26 20s24-6 26-20c-8 6-16 8-26 8S14 44 6 38z" fill="#c98a3c" stroke={INK} strokeWidth="4" />
      <path d="M14 48l12 4M50 48l-12 4M24 54l16-2" stroke={INK} strokeWidth="3" fill="none" />
    </Svg>
  );
}

/** The trophy room: a golden cup on its base. */
export function CupIcon(p: SVGProps<SVGSVGElement>) {
  return (
    <Svg {...p}>
      <path d="M18 8h28v18q0 14-14 16-14-2-14-16z" fill="#ffc83d" stroke={INK} strokeWidth="4" strokeLinejoin="round" />
      <path d="M18 14H8q0 14 12 17M46 14h10q0 14-12 17" fill="none" stroke={INK} strokeWidth="4" strokeLinecap="round" />
      <path d="M28 42h8v8h-8z" fill="#e0a21a" stroke={INK} strokeWidth="3.5" />
      <rect x="18" y="50" width="28" height="9" rx="3" fill="#ffc83d" stroke={INK} strokeWidth="4" />
      <path d="M32 15l3 6 6 1-4.500 4 1.500 6-6-3.500-6 3.500 1.500-6-4.500-4 6-1z" fill="#fff7d6" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
    </Svg>
  );
}
