// The eight museum skeletons, drawn in SVG as 10 pieces each, tail first and skull last,
// so the dig can add them to the wall a few at a time. Every skeleton faces right.
// Their shapes are in src/battle/fossilShapes.ts, which the 3D dig wall shares.
// A bone is a thick dark line with a thinner cream line on top, which gives it an
// outline with no extra paths. Sized in em, so it grows and shrinks with its font size like an emoji.
import { type ReactNode } from 'react';
import { BONES, fossilById } from '../battle/dig';
import { fossilPieces, type Prim } from '../battle/fossilShapes';

/** How a skeleton is painted: bones with an outline, a dark shadow, or gold. */
export type Form = 'bone' | 'shadow' | 'gold';
const PALETTE: Record<Form, { fill: string; ink: string }> = {
  bone: { fill: '#f7eedb', ink: '#4a3a2a' },
  shadow: { fill: '#43406b', ink: '#43406b' },
  gold: { fill: '#ffd23f', ink: '#8a5a00' },
};

/** One shape of a piece, painted. */
function draw(prim: Prim, form: Form, key: number): ReactNode {
  const { fill, ink } = PALETTE[form];
  const outline = form === 'shadow' ? 0 : 3;
  switch (prim.k) {
    case 'bone': {
      const { a, b, w } = prim;
      return (
        <g key={key}>
          {outline > 0 && <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={ink} strokeWidth={w + outline} strokeLinecap="round" />}
          <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={fill} strokeWidth={w} strokeLinecap="round" />
        </g>
      );
    }
    case 'knob':
      return <circle key={key} cx={prim.c[0]} cy={prim.c[1]} r={prim.r} fill={fill} stroke={ink} strokeWidth={outline} />;
    case 'oval':
      return <ellipse key={key} cx={prim.c[0]} cy={prim.c[1]} rx={prim.rx} ry={prim.ry} fill={fill} stroke={ink} strokeWidth={outline} />;
    case 'box':
      return <rect key={key} x={prim.x} y={prim.y} width={prim.w} height={prim.h} rx={prim.r} fill={fill} stroke={ink} strokeWidth={outline} />;
    case 'eye':
      return <circle key={key} cx={prim.c[0]} cy={prim.c[1]} r={prim.r} fill={outline ? ink : '#ffffff'} opacity={outline ? 1 : 0.35} />;
    case 'shape':
      // A thin edge (a tooth) is drawn on the shadow too, in the shadow's own color.
      return <path key={key} d={prim.d} fill={fill} stroke={ink} strokeWidth={prim.edge < 3 ? prim.edge : outline} strokeLinejoin={prim.round ? 'round' : undefined} />;
    case 'curve':
      return [
        <path key={key} d={prim.d} fill="none" stroke={ink} strokeWidth={prim.w + outline} strokeLinecap="round" />,
        <path key={`${key}b`} d={prim.d} fill="none" stroke={fill} strokeWidth={prim.w} strokeLinecap="round" />,
      ];
  }
}

interface FossilProps {
  id: string;
  /** How many of the 10 pieces to show, from the tail. Default all. */
  bones?: number;
  form?: Form;
  /** A piece that comes into view pops in: the wall's skeleton grows a few pieces at a time. */
  pop?: boolean;
  label?: string;
}

/** A skeleton as a picture sized in em. Pieces after `bones` are left out. */
export function Fossil({ id, bones = BONES, form = 'bone', pop, label }: FossilProps) {
  const name = fossilById(id)?.name ?? id;
  const parts = fossilPieces(id);
  return (
    <svg viewBox="0 0 200 120" width="1.6em" role="img" aria-label={label ?? `${name} skeleton`} style={{ display: 'block' }}>
      {form !== 'shadow' && <ellipse cx="100" cy="108" rx="84" ry="5" fill="rgba(0,0,0,0.12)" />}
      {parts.map((nodes, i) => (
        <g
          key={i}
          data-bone={i}
          className={pop ? 'bone-pop' : undefined}
          style={{ display: i < bones ? undefined : 'none' }}
        >
          {nodes.map((prim, k) => draw(prim, form, k))}
        </g>
      ))}
    </svg>
  );
}

/** The sticker of a finished skeleton: its bones with a white edge. */
export function FossilSticker({ id }: { id: string }) {
  return (
    <span style={{ filter: 'drop-shadow(0 0 2px #fff) drop-shadow(0 0 2px #fff) drop-shadow(0 3px 2px rgba(29,26,58,.28))', display: 'inline-block', lineHeight: 0 }}>
      <Fossil id={id} />
    </span>
  );
}
