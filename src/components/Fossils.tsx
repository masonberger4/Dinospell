// The eight museum skeletons, drawn in SVG as 10 pieces each, tail first and skull last,
// so the dig can add them to the wall a few at a time. Every skeleton faces right.
// A bone is a thick dark line with a thinner cream line on top, which gives it an
// outline with no extra paths. Sized in em, so it grows and shrinks with its font size like an emoji.
import { type ReactNode } from 'react';
import { BONES, fossilById } from '../battle/dig';

type Pt = [number, number];

/** How a skeleton is painted: bones with an outline, a dark shadow, or gold. */
export type Form = 'bone' | 'shadow' | 'gold';
const PALETTE: Record<Form, { fill: string; ink: string }> = {
  bone: { fill: '#f7eedb', ink: '#4a3a2a' },
  shadow: { fill: '#43406b', ink: '#43406b' },
  gold: { fill: '#ffd23f', ink: '#8a5a00' },
};

interface Shape {
  /** Where the tail ends, the hips, the shoulders and the top of the neck, where the skull sits. */
  tail: Pt;
  hip: Pt;
  shoulder: Pt;
  neck: Pt;
  /** Length and thickness of the skull. */
  skull: [number, number];
  /** Leg length, the ground being y = 104. */
  quad: boolean;
  /** A skeleton's own parts, drawn on the piece they belong to. */
  extra?: (p: Paint, s: Shape) => Partial<Record<number, ReactNode>>;
}

interface Paint {
  bone: (a: Pt, b: Pt, w?: number) => ReactNode;
  knob: (c: Pt, r: number) => ReactNode;
  fill: string;
  ink: string;
}

const lerp = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

function paint(form: Form): Paint {
  const { fill, ink } = PALETTE[form];
  const outline = form === 'shadow' ? 0 : 3;
  return {
    fill,
    ink,
    bone: (a, b, w = 4) => (
      <g key={`${a}-${b}`}>
        {outline > 0 && <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={ink} strokeWidth={w + outline} strokeLinecap="round" />}
        <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={fill} strokeWidth={w} strokeLinecap="round" />
      </g>
    ),
    knob: (c, r) => <circle key={`k${c}`} cx={c[0]} cy={c[1]} r={r} fill={fill} stroke={ink} strokeWidth={outline || 0} />,
  };
}

/** A chain of vertebrae from a to b, bigger at the b end. */
function spine(p: Paint, a: Pt, b: Pt, r0: number, r1: number, n: number): ReactNode[] {
  const out: ReactNode[] = [p.bone(a, b, 2.5)];
  for (let i = 0; i <= n; i++) out.push(p.knob(lerp(a, b, i / n), r0 + ((r1 - r0) * i) / n));
  return out;
}

/** A leg from a joint at `top` to the ground. */
function leg(p: Paint, top: Pt, knee: Pt, foot: Pt, w = 5): ReactNode[] {
  return [p.bone(top, knee, w), p.bone(knee, foot, w - 1), p.bone(foot, [foot[0] + 9, foot[1]], 4), p.knob(knee, 3.2)];
}

/** Ribs curving down from the spine between two points. */
function ribs(p: Paint, a: Pt, b: Pt, n: number, drop: number): ReactNode[] {
  const out: ReactNode[] = [];
  for (let i = 0; i < n; i++) {
    const s = lerp(a, b, (i + 0.5) / n);
    out.push(p.bone(s, [s[0] + 3, s[1] + drop - Math.abs(i - n / 2) * 2], 2.6));
  }
  return out;
}

/** The skull: a long box with an eye socket and, when asked, teeth. */
function skull(p: Paint, at: Pt, len: number, h: number, teeth = false): ReactNode[] {
  const [x, y] = at;
  const out: ReactNode[] = [
    <rect key="sk" x={x - 4} y={y - h / 2} width={len} height={h} rx={h / 2.4} fill={p.fill} stroke={p.ink} strokeWidth={p.ink === p.fill ? 0 : 3} />,
    <circle key="eye" cx={x + len * 0.28} cy={y - h * 0.12} r={Math.max(2, h * 0.17)} fill={p.ink === p.fill ? '#ffffff' : p.ink} opacity={p.ink === p.fill ? 0.35 : 1} />,
  ];
  if (teeth)
    for (let i = 0; i < 5; i++)
      out.push(<path key={`t${i}`} d={`M${x + len * 0.45 + i * (len * 0.1)} ${y + h / 2 - 1}l2.2 5l2.2 -5z`} fill={p.fill} stroke={p.ink} strokeWidth={1.2} />);
  return out;
}

const SHAPES: Record<string, Shape> = {
  trex: {
    tail: [10, 66], hip: [78, 52], shoulder: [118, 50], neck: [140, 36], skull: [44, 24], quad: false,
    extra: (p, s) => ({ 7: [p.bone([s.shoulder[0] + 2, 58], [s.shoulder[0] + 12, 70], 3), p.bone([s.shoulder[0] + 12, 70], [s.shoulder[0] + 16, 66], 2.5)] }),
  },
  triceratops: {
    tail: [8, 70], hip: [64, 62], shoulder: [128, 64], neck: [150, 60], skull: [40, 30], quad: true,
    extra: (p) => ({
      9: [
        <path key="frill" d="M140 40q-14 20 0 44l10 -4l-2 -36z" fill={p.fill} stroke={p.ink} strokeWidth={p.ink === p.fill ? 0 : 3} />,
        <path key="h1" d="M170 55l16 -22l-3 24z" fill={p.fill} stroke={p.ink} strokeWidth={p.ink === p.fill ? 0 : 3} />,
        <path key="h2" d="M180 66l18 -4l-14 12z" fill={p.fill} stroke={p.ink} strokeWidth={p.ink === p.fill ? 0 : 3} />,
        <path key="h3" d="M148 46l-6 -20l12 16z" fill={p.fill} stroke={p.ink} strokeWidth={p.ink === p.fill ? 0 : 3} />,
      ],
    }),
  },
  stegosaurus: {
    tail: [8, 76], hip: [66, 56], shoulder: [128, 70], neck: [158, 78], skull: [28, 16], quad: true,
    extra: (p) => {
      const plate = (x: number, y: number, k: number) => (
        <path key={`pl${k}`} d={`M${x} ${y}l6 -22l8 22z`} fill={p.fill} stroke={p.ink} strokeWidth={p.ink === p.fill ? 0 : 3} strokeLinejoin="round" />
      );
      return {
        0: [p.bone([10, 76], [0, 64], 3), p.bone([14, 76], [4, 90], 3)],
        4: [plate(58, 48, 1), plate(72, 46, 2)],
        5: [plate(86, 50, 3), plate(100, 52, 4)],
        6: [plate(112, 56, 5)],
      };
    },
  },
  brachiosaurus: {
    tail: [8, 74], hip: [60, 60], shoulder: [118, 56], neck: [150, 14], skull: [24, 14], quad: true,
  },
  ankylosaurus: {
    tail: [10, 82], hip: [66, 70], shoulder: [128, 72], neck: [152, 78], skull: [34, 22], quad: true,
    extra: (p) => ({
      0: [<ellipse key="club" cx="8" cy="84" rx="12" ry="10" fill={p.fill} stroke={p.ink} strokeWidth={p.ink === p.fill ? 0 : 3} />],
      5: [p.knob([84, 58], 5), p.knob([98, 58], 5)],
      6: [p.knob([112, 59], 5), p.knob([124, 60], 5)],
    }),
  },
  spinosaurus: {
    tail: [10, 68], hip: [74, 56], shoulder: [118, 56], neck: [142, 44], skull: [48, 14], quad: false,
    extra: (p, s) => {
      const spike = (x: number, h: number, k: number) => <g key={`sp${k}`}>{p.bone([x, 54], [x + 2, 54 - h], 2.6)}</g>;
      return {
        5: [spike(82, 34, 1), spike(92, 44, 2), spike(102, 44, 3)],
        6: [spike(112, 36, 4), p.bone([s.shoulder[0] + 2, 60], [s.shoulder[0] + 12, 72], 3)],
      };
    },
  },
  parasaurolophus: {
    tail: [8, 70], hip: [64, 58], shoulder: [118, 58], neck: [146, 40], skull: [34, 18], quad: false,
    extra: (p, s) => ({
      7: [p.bone([s.shoulder[0], 62], [s.shoulder[0] + 10, 76], 3.5)],
      9: [<path key="crest" d="M142 36q-30 -24 -48 -4" fill="none" stroke={p.ink} strokeWidth={p.ink === p.fill ? 6 : 9} strokeLinecap="round" />, <path key="crest2" d="M142 36q-30 -24 -48 -4" fill="none" stroke={p.fill} strokeWidth={6} strokeLinecap="round" />],
    }),
  },
  pteranodon: {
    tail: [60, 70], hip: [84, 62], shoulder: [110, 58], neck: [136, 46], skull: [56, 10], quad: false,
    extra: (p) => ({
      6: [p.bone([100, 58], [60, 14], 4), p.bone([60, 14], [20, 30], 3.5)],
      7: [p.bone([112, 58], [150, 14], 4), p.bone([150, 14], [188, 28], 3.5), p.bone([112, 58], [186, 52], 2.5)],
      9: [<path key="cr" d="M144 40l-26 -10l26 2z" fill={p.fill} stroke={p.ink} strokeWidth={p.ink === p.fill ? 0 : 3} />],
    }),
  },
};

/** The 10 pieces of skeleton `id`, tail first and skull last. */
function pieces(id: string, form: Form): ReactNode[] {
  const s = SHAPES[id];
  const p = paint(form);
  const GROUND = 104;
  const { tail, hip, shoulder, neck } = s;
  const extras = s.extra?.(p, s) ?? {};
  const flier = id === 'pteranodon';
  const out: ReactNode[][] = [];
  for (let i = 0; i < 3; i++) {
    out.push(spine(p, lerp(tail, hip, i / 3), lerp(tail, hip, (i + 1) / 3), 2 + i * 1.3, 3 + (i + 1) * 1.4, 3));
  }
  const hipLeg: ReactNode[] = flier
    ? [p.bone(hip, [hip[0] - 4, GROUND - 10], 3), p.bone([hip[0] - 4, GROUND - 10], [hip[0] + 6, GROUND - 4], 2.5)]
    : leg(p, [hip[0], hip[1] + 4], [hip[0] + (s.quad ? 3 : 12), (hip[1] + GROUND) / 2 + 4], [hip[0] + (s.quad ? 0 : 4), GROUND - 3], s.quad ? 6 : 7);
  out.push(hipLeg);
  out.push([<ellipse key="pel" cx={hip[0]} cy={hip[1] + 2} rx={flier ? 7 : 10} ry={flier ? 6 : 9} fill={p.fill} stroke={p.ink} strokeWidth={p.ink === p.fill ? 0 : 3} />, p.knob(hip, 4)]);
  const mid = lerp(hip, shoulder, 0.5);
  const dropBack = flier ? 8 : s.quad ? 22 : 24;
  out.push([...spine(p, hip, mid, 4, 4, 2), ...ribs(p, hip, mid, 3, dropBack)]);
  out.push([...spine(p, mid, shoulder, 4, 4.5, 2), ...ribs(p, mid, shoulder, 3, dropBack + 2)]);
  const front: ReactNode[] = flier
    ? []
    : s.quad
      ? leg(p, [shoulder[0], shoulder[1] + 4], [shoulder[0] - 2, (shoulder[1] + GROUND) / 2 + 4], [shoulder[0] - 4, GROUND - 3], 6)
      : [];
  out.push(front);
  out.push(spine(p, shoulder, neck, 3.6, 3, 5));
  out.push(skull(p, [neck[0], neck[1]], s.skull[0], s.skull[1], id === 'trex' || id === 'spinosaurus'));
  return out.map((nodes, i) => [...nodes, ...(extras[i] ? [extras[i]] : [])]);
}

interface FossilProps {
  id: string;
  /** How many of the 10 pieces to show, from the tail. Default all. */
  bones?: number;
  form?: Form;
  /** Pieces shown from this one on pop in. */
  popFrom?: number;
  label?: string;
}

/** A skeleton as a picture sized in em. Pieces after `bones` are left out. */
export function Fossil({ id, bones = BONES, form = 'bone', popFrom, label }: FossilProps) {
  const name = fossilById(id)?.name ?? id;
  const parts = pieces(id, form);
  return (
    <svg viewBox="0 0 200 120" width="1.6em" role="img" aria-label={label ?? `${name} skeleton`} style={{ display: 'block' }}>
      {form !== 'shadow' && <ellipse cx="100" cy="108" rx="84" ry="5" fill="rgba(0,0,0,0.12)" />}
      {parts.map((nodes, i) => (
        <g
          key={i}
          data-bone={i}
          className={popFrom !== undefined && i >= popFrom && i < bones ? 'bone-pop' : undefined}
          style={{ display: i < bones ? undefined : 'none' }}
        >
          {nodes}
        </g>
      ))}
    </svg>
  );
}

/** The sticker of a finished skeleton: bones with a white edge, gold when found twice. */
export function FossilSticker({ id }: { id: string }) {
  return (
    <span style={{ filter: 'drop-shadow(0 0 2px #fff) drop-shadow(0 0 2px #fff) drop-shadow(0 3px 2px rgba(29,26,58,.28))', display: 'inline-block', lineHeight: 0 }}>
      <Fossil id={id} />
    </span>
  );
}
