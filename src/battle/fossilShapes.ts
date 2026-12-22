// The eight museum skeletons as plain shapes: 10 pieces each, tail first and skull last, on a
// sheet 200 wide and 120 tall with y running down. Every skeleton faces right. The flat
// drawing (src/components/Fossils.tsx) and the 3D one in the dig's rock wall
// (src/three/fossil3d.ts) are both made from these, so a skeleton is the same in both.

export type Pt = [number, number];

/** One shape of a piece. */
export type Prim =
  /** A straight bone `w` thick with round ends. */
  | { k: 'bone'; a: Pt; b: Pt; w: number }
  /** A round joint or vertebra. */
  | { k: 'knob'; c: Pt; r: number }
  /** A flat round bone: hips, a tail club. */
  | { k: 'oval'; c: Pt; rx: number; ry: number }
  /** The skull: a box with round corners. */
  | { k: 'box'; x: number; y: number; w: number; h: number; r: number }
  /** The eye socket on the skull. */
  | { k: 'eye'; c: Pt; r: number }
  /** A filled outline, as an SVG path: a horn, a plate, a tooth. `edge` is its outline's width. */
  | { k: 'shape'; d: string; edge: number; round?: boolean }
  /** A curved bone `w` thick, as an SVG path. */
  | { k: 'curve'; d: string; w: number };

interface Shape {
  /** Where the tail ends, the hips, the shoulders and the top of the neck, where the skull sits. */
  tail: Pt;
  hip: Pt;
  shoulder: Pt;
  neck: Pt;
  /** Length and thickness of the skull. */
  skull: [number, number];
  /** Walks on four legs. */
  quad: boolean;
  /** A skeleton's own parts, drawn on the piece they belong to. */
  extra?: (s: Shape) => Partial<Record<number, Prim[]>>;
}

const lerp = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const bone = (a: Pt, b: Pt, w = 4): Prim => ({ k: 'bone', a, b, w });
const knob = (c: Pt, r: number): Prim => ({ k: 'knob', c, r });
const shape = (d: string, round = false): Prim => (round ? { k: 'shape', d, edge: 3, round } : { k: 'shape', d, edge: 3 });

/** A chain of vertebrae from a to b, bigger at the b end. */
function spine(a: Pt, b: Pt, r0: number, r1: number, n: number): Prim[] {
  const out: Prim[] = [bone(a, b, 2.5)];
  for (let i = 0; i <= n; i++) out.push(knob(lerp(a, b, i / n), r0 + ((r1 - r0) * i) / n));
  return out;
}

/** A leg from a joint at `top` to the ground. */
function leg(top: Pt, knee: Pt, foot: Pt, w = 5): Prim[] {
  return [bone(top, knee, w), bone(knee, foot, w - 1), bone(foot, [foot[0] + 9, foot[1]], 4), knob(knee, 3.2)];
}

/** Ribs curving down from the spine between two points. */
function ribs(a: Pt, b: Pt, n: number, drop: number): Prim[] {
  const out: Prim[] = [];
  for (let i = 0; i < n; i++) {
    const s = lerp(a, b, (i + 0.5) / n);
    out.push(bone(s, [s[0] + 3, s[1] + drop - Math.abs(i - n / 2) * 2], 2.6));
  }
  return out;
}

/** The skull: a long box with an eye socket and, when asked, teeth. */
function skull(at: Pt, len: number, h: number, teeth = false): Prim[] {
  const [x, y] = at;
  const out: Prim[] = [
    { k: 'box', x: x - 4, y: y - h / 2, w: len, h, r: h / 2.4 },
    { k: 'eye', c: [x + len * 0.28, y - h * 0.12], r: Math.max(2, h * 0.17) },
  ];
  if (teeth) for (let i = 0; i < 5; i++) out.push({ k: 'shape', d: `M${x + len * 0.45 + i * (len * 0.1)} ${y + h / 2 - 1}l2.2 5l2.2 -5z`, edge: 1.2 });
  return out;
}

const SHAPES: Record<string, Shape> = {
  trex: {
    tail: [10, 66], hip: [78, 52], shoulder: [118, 50], neck: [140, 36], skull: [44, 24], quad: false,
    extra: (s) => ({ 7: [bone([s.shoulder[0] + 2, 58], [s.shoulder[0] + 12, 70], 3), bone([s.shoulder[0] + 12, 70], [s.shoulder[0] + 16, 66], 2.5)] }),
  },
  triceratops: {
    tail: [8, 70], hip: [64, 62], shoulder: [128, 64], neck: [150, 60], skull: [40, 30], quad: true,
    extra: () => ({
      9: [shape('M140 40q-14 20 0 44l10 -4l-2 -36z'), shape('M170 55l16 -22l-3 24z'), shape('M180 66l18 -4l-14 12z'), shape('M148 46l-6 -20l12 16z')],
    }),
  },
  stegosaurus: {
    tail: [8, 76], hip: [66, 56], shoulder: [128, 70], neck: [158, 78], skull: [28, 16], quad: true,
    extra: () => {
      const plate = (x: number, y: number) => shape(`M${x} ${y}l6 -22l8 22z`, true);
      return {
        0: [bone([10, 76], [0, 64], 3), bone([14, 76], [4, 90], 3)],
        4: [plate(58, 48), plate(72, 46)],
        5: [plate(86, 50), plate(100, 52)],
        6: [plate(112, 56)],
      };
    },
  },
  brachiosaurus: {
    tail: [8, 74], hip: [60, 60], shoulder: [118, 56], neck: [150, 14], skull: [24, 14], quad: true,
  },
  ankylosaurus: {
    tail: [10, 82], hip: [66, 70], shoulder: [128, 72], neck: [152, 78], skull: [34, 22], quad: true,
    extra: () => ({
      0: [{ k: 'oval', c: [8, 84], rx: 12, ry: 10 }],
      5: [knob([84, 58], 5), knob([98, 58], 5)],
      6: [knob([112, 59], 5), knob([124, 60], 5)],
    }),
  },
  spinosaurus: {
    tail: [10, 68], hip: [74, 56], shoulder: [118, 56], neck: [142, 44], skull: [48, 14], quad: false,
    extra: (s) => {
      const spike = (x: number, h: number) => bone([x, 54], [x + 2, 54 - h], 2.6);
      return {
        5: [spike(82, 34), spike(92, 44), spike(102, 44)],
        6: [spike(112, 36)],
        7: [bone([s.shoulder[0] + 2, 60], [s.shoulder[0] + 12, 72], 3)],
      };
    },
  },
  parasaurolophus: {
    tail: [8, 70], hip: [64, 58], shoulder: [118, 58], neck: [146, 40], skull: [34, 18], quad: false,
    extra: (s) => ({
      7: [bone([s.shoulder[0], 62], [s.shoulder[0] + 10, 76], 3.5)],
      9: [{ k: 'curve', d: 'M142 36q-30 -24 -48 -4', w: 6 }],
    }),
  },
  pteranodon: {
    tail: [60, 70], hip: [84, 62], shoulder: [110, 58], neck: [136, 46], skull: [56, 10], quad: false,
    extra: () => ({
      6: [bone([100, 58], [60, 14], 4), bone([60, 14], [20, 30], 3.5)],
      7: [bone([112, 58], [150, 14], 4), bone([150, 14], [188, 28], 3.5), bone([112, 58], [186, 52], 2.5)],
      9: [shape('M144 40l-26 -10l26 2z')],
    }),
  },
};

/** The ids that have a skeleton here. */
export const FOSSIL_SHAPES: readonly string[] = Object.keys(SHAPES);

/** The line the feet stand on. */
export const FOSSIL_GROUND = 104;

/** The 10 pieces of skeleton `id`, tail first and skull last. */
export function fossilPieces(id: string): Prim[][] {
  const s = SHAPES[id];
  const { tail, hip, shoulder, neck } = s;
  const extras = s.extra?.(s) ?? {};
  const flier = id === 'pteranodon';
  const out: Prim[][] = [];
  for (let i = 0; i < 3; i++) {
    out.push(spine(lerp(tail, hip, i / 3), lerp(tail, hip, (i + 1) / 3), 2 + i * 1.3, 3 + (i + 1) * 1.4, 3));
  }
  const hipLeg: Prim[] = flier
    ? [bone(hip, [hip[0] - 4, FOSSIL_GROUND - 10], 3), bone([hip[0] - 4, FOSSIL_GROUND - 10], [hip[0] + 6, FOSSIL_GROUND - 4], 2.5)]
    : leg([hip[0], hip[1] + 4], [hip[0] + (s.quad ? 3 : 12), (hip[1] + FOSSIL_GROUND) / 2 + 4], [hip[0] + (s.quad ? 0 : 4), FOSSIL_GROUND - 3], s.quad ? 6 : 7);
  out.push(hipLeg);
  out.push([{ k: 'oval', c: [hip[0], hip[1] + 2], rx: flier ? 7 : 10, ry: flier ? 6 : 9 }, knob(hip, 4)]);
  const mid = lerp(hip, shoulder, 0.5);
  const dropBack = flier ? 8 : s.quad ? 22 : 24;
  out.push([...spine(hip, mid, 4, 4, 2), ...ribs(hip, mid, 3, dropBack)]);
  out.push([...spine(mid, shoulder, 4, 4.5, 2), ...ribs(mid, shoulder, 3, dropBack + 2)]);
  const front: Prim[] = flier
    ? []
    : s.quad
      ? leg([shoulder[0], shoulder[1] + 4], [shoulder[0] - 2, (shoulder[1] + FOSSIL_GROUND) / 2 + 4], [shoulder[0] - 4, FOSSIL_GROUND - 3], 6)
      : [];
  out.push(front);
  out.push(spine(shoulder, neck, 3.6, 3, 5));
  out.push(skull([neck[0], neck[1]], s.skull[0], s.skull[1], id === 'trex' || id === 'spinosaurus'));
  return out.map((prims, i) => [...prims, ...(extras[i] ?? [])]);
}

/**
 * The corners of a path, for the paths these skeletons use: a start (M), straight lines (l)
 * and curves (q) each given from where the last one ended, and a close (z). A curve becomes
 * `steps` straight lines.
 */
export function pathPoints(d: string, steps = 4): Pt[] {
  const tokens = d.match(/[A-Za-z]|-?\d*\.?\d+/g) ?? [];
  const pts: Pt[] = [];
  let at: Pt = [0, 0];
  let i = 0;
  const num = () => Number(tokens[i++]);
  while (i < tokens.length) {
    const cmd = tokens[i++];
    if (cmd === 'M') pts.push((at = [num(), num()]));
    else if (cmd === 'l') pts.push((at = [at[0] + num(), at[1] + num()]));
    else if (cmd === 'q') {
      const c: Pt = [at[0] + num(), at[1] + num()];
      const to: Pt = [at[0] + num(), at[1] + num()];
      for (let k = 1; k <= steps; k++) {
        const t = k / steps;
        pts.push([(1 - t) ** 2 * at[0] + 2 * t * (1 - t) * c[0] + t * t * to[0], (1 - t) ** 2 * at[1] + 2 * t * (1 - t) * c[1] + t * t * to[1]]);
      }
      at = to;
    } else if (cmd !== 'z') throw new Error(`A skeleton's path uses "${cmd}", which is not read here.`);
  }
  return pts;
}
