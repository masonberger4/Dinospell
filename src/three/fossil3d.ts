import * as T from 'three';
import { fossilPieces, pathPoints, type Prim, type Pt } from '../battle/fossilShapes';

// The museum skeletons in 3D, for the rock wall of the dig (digScene.ts). They are made from
// the same shapes as the flat drawings (src/battle/fossilShapes.ts): every bone stands out of
// the wall as a rounded half shape, the way a fossil lies in rock. Only the front is modelled,
// which keeps a whole skeleton near a thousand triangles.
//
// Everything here is in the drawing's own units: the sheet is 200 wide and 120 tall, its
// middle is (0, 0), y runs up and z comes out of the wall. The scene scales it to fit.

/** The sheet the skeletons are drawn on. */
export const SHEET: [number, number] = [200, 120];

/** A bone is this much fatter than its drawn line, in place of the drawing's dark outline. */
const FAT = 0.8;
/** The hollow in the rock is this much bigger all round than the bone that lies in it. */
const RIM = 1.7;
/** The eye socket's color as a part of the bone's. */
const SOCKET: [number, number, number] = [0.3, 0.24, 0.2];
/** Where a bone meets the rock it is a little darker, so each one reads as round. */
const FOOT = 0.84;

const flip = (p: Pt): Pt => [p[0] - SHEET[0] / 2, SHEET[1] / 2 - p[1]];

/** Corners and triangles, gathered a shape at a time. */
class Mesh3 {
  pos: number[] = [];
  col: number[] = [];
  idx: number[] = [];

  point(x: number, y: number, z: number, c: [number, number, number] | number = 1): number {
    this.pos.push(x, y, z);
    if (typeof c === 'number') this.col.push(c, c, c);
    else this.col.push(...c);
    return this.pos.length / 3 - 1;
  }

  /** A bone from a to b: half a capsule, `r` wide each side and standing `r * tall` out of the wall. */
  capsule(a: Pt, b: Pt, r: number, tall: number): void {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6;
    const u: Pt = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    const v: Pt = [-u[1], u[0]];
    const K = 3;
    // Along the bone: [how far along, how wide]. The ends close to a point.
    const rings: [number, number][] = [
      [-r, 0],
      [-r * 0.7, r * 0.72],
      [0, r],
      [len, r],
      [len + r * 0.7, r * 0.72],
      [len + r, 0],
    ];
    let last: number[] = [];
    rings.forEach(([along, wide], j) => {
      const cx = a[0] + u[0] * along;
      const cy = a[1] + u[1] * along;
      const ring: number[] = [];
      if (wide === 0) ring.push(this.point(cx, cy, 0, FOOT));
      else
        for (let i = 0; i <= K; i++) {
          const th = (i / K) * Math.PI;
          ring.push(this.point(cx + v[0] * Math.cos(th) * wide, cy + v[1] * Math.cos(th) * wide, Math.sin(th) * wide * tall, i === 0 || i === K ? FOOT : 1));
        }
      if (j > 0) this.bridge(last, ring);
      last = ring;
    });
  }

  /** Triangles between two rows of corners; a row of one corner makes a fan. */
  private bridge(a: number[], b: number[]): void {
    if (a.length === 1) for (let i = 0; i < b.length - 1; i++) this.idx.push(a[0], b[i + 1], b[i]);
    else if (b.length === 1) for (let i = 0; i < a.length - 1; i++) this.idx.push(a[i], a[i + 1], b[0]);
    else for (let i = 0; i < a.length - 1; i++) this.idx.push(a[i], a[i + 1], b[i], a[i + 1], b[i + 1], b[i]);
  }

  /**
   * A flat bone with the outline `pts`: a low mound from the outline at `z0` up to `z0 + tall`
   * at its middle. `step` is where the mound's shoulder is, from the middle (0) to the
   * outline (1); left out, the mound is a plain cone.
   */
  mound(pts: Pt[], tall: number, opts: { step?: number; z0?: number; color?: [number, number, number] } = {}): void {
    const { step, z0 = 0, color } = opts;
    const ring = ccw(pts);
    const n = ring.length;
    const mx = ring.reduce((s, p) => s + p[0], 0) / n;
    const my = ring.reduce((s, p) => s + p[1], 0) / n;
    const foot = ring.map((p) => this.point(p[0], p[1], z0, color ?? FOOT));
    const top = this.point(mx, my, z0 + tall, color);
    const fan = (row: number[]) => row.forEach((k, i) => this.idx.push(k, row[(i + 1) % n], top));
    if (step === undefined) return fan(foot);
    const shoulder = ring.map((p) => this.point(mx + (p[0] - mx) * step, my + (p[1] - my) * step, z0 + tall * 0.72, color));
    foot.forEach((k, i) => {
      const j = (i + 1) % n;
      this.idx.push(k, foot[j], shoulder[i], foot[j], shoulder[j], shoulder[i]);
    });
    fan(shoulder);
  }

  /** A flat patch with the outline `pts`, at `z`. */
  patch(pts: Pt[], z: number): void {
    const ring = ccw(pts);
    const n = ring.length;
    const mx = ring.reduce((s, p) => s + p[0], 0) / n;
    const my = ring.reduce((s, p) => s + p[1], 0) / n;
    const edge = ring.map((p) => this.point(p[0], p[1], z));
    const mid = this.point(mx, my, z);
    edge.forEach((k, i) => this.idx.push(k, edge[(i + 1) % n], mid));
  }

  geometry(center?: T.Vector3): T.BufferGeometry {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(this.col, 3));
    geo.setIndex(this.idx);
    geo.computeVertexNormals();
    if (center) geo.translate(-center.x, -center.y, -center.z);
    return geo;
  }
}

/** The outline turned so that it runs counter-clockwise seen from the front. */
function ccw(pts: Pt[]): Pt[] {
  let area = 0;
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length];
    area += p[0] * q[1] - q[0] * p[1];
  });
  return area < 0 ? [...pts].reverse() : pts;
}

function round(c: Pt, rx: number, ry: number, n: number): Pt[] {
  return Array.from({ length: n }, (_, i) => [c[0] + Math.cos((i / n) * Math.PI * 2) * rx, c[1] + Math.sin((i / n) * Math.PI * 2) * ry] as Pt);
}

/** A box with round corners, two steps to a corner. */
function roundBox(x: number, y: number, w: number, h: number, r: number): Pt[] {
  const k = Math.min(r, w / 2, h / 2);
  const pts: Pt[] = [];
  const corners: [number, number, number][] = [
    [x + w - k, y + h - k, 0],
    [x + k, y + h - k, 1],
    [x + k, y + k, 2],
    [x + w - k, y + k, 3],
  ];
  for (const [cx, cy, q] of corners)
    for (let i = 0; i <= 2; i++) {
      const a = ((q + i / 2) * Math.PI) / 2;
      pts.push([cx + Math.cos(a) * k, cy + Math.sin(a) * k]);
    }
  return pts;
}

/** The outline of a bone with round ends, for its hollow. */
function stadium(a: Pt, b: Pt, r: number): Pt[] {
  const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const pts: Pt[] = [];
  for (let i = 0; i <= 2; i++) pts.push([b[0] + Math.cos(ang - Math.PI / 2 + (i / 2) * Math.PI) * r, b[1] + Math.sin(ang - Math.PI / 2 + (i / 2) * Math.PI) * r]);
  for (let i = 0; i <= 2; i++) pts.push([a[0] + Math.cos(ang + Math.PI / 2 + (i / 2) * Math.PI) * r, a[1] + Math.sin(ang + Math.PI / 2 + (i / 2) * Math.PI) * r]);
  return pts;
}

/** An outline pushed out from its middle by about `by`. */
function grown(pts: Pt[], by: number): Pt[] {
  const mx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
  const my = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  return pts.map((p) => {
    const d = Math.hypot(p[0] - mx, p[1] - my) || 1;
    return [p[0] + ((p[0] - mx) / d) * by, p[1] + ((p[1] - my) / d) * by];
  });
}

/** A curved bone as the straight bones along it. */
function along(d: string): [Pt, Pt][] {
  const pts = pathPoints(d, 4).map(flip);
  return pts.slice(1).map((p, i) => [pts[i], p]);
}

/** One shape as a bone standing out of the wall. */
function raise(m: Mesh3, prim: Prim): void {
  switch (prim.k) {
    case 'bone':
      return m.capsule(flip(prim.a), flip(prim.b), prim.w / 2 + FAT, 0.9);
    case 'knob':
      return m.mound(round(flip(prim.c), prim.r + FAT, prim.r + FAT, 6), (prim.r + FAT) * 0.8, { step: 0.7 });
    case 'oval':
      return m.mound(round(flip(prim.c), prim.rx + FAT, prim.ry + FAT, 8), Math.min(prim.rx, prim.ry) * 0.55, { step: 0.7 });
    case 'box':
      return m.mound(roundBox(prim.x - FAT - SHEET[0] / 2, SHEET[1] / 2 - prim.y - prim.h - FAT, prim.w + 2 * FAT, prim.h + 2 * FAT, prim.r + FAT), prim.h * 0.3, { step: 0.72 });
    case 'eye':
      // On top of the skull, wherever on it the eye is.
      return m.mound(round(flip(prim.c), prim.r, prim.r, 6), 0.5, { z0: prim.r * 1.55, color: SOCKET });
    case 'shape': {
      const pts = pathPoints(prim.d).map(flip);
      // A tooth is a small point; a horn or a plate is a low mound.
      return prim.edge < 3 ? m.mound(pts, 1.2) : m.mound(grown(pts, FAT), 2.6, { step: 0.62 });
    }
    case 'curve':
      return along(prim.d).forEach(([a, b]) => m.capsule(a, b, prim.w / 2 + FAT, 0.9));
  }
}

/** One shape's hollow in the rock: its outline, a little bigger. */
function hollow(m: Mesh3, prim: Prim): void {
  switch (prim.k) {
    case 'bone':
      return m.patch(stadium(flip(prim.a), flip(prim.b), prim.w / 2 + FAT + RIM), 0);
    case 'knob':
      return m.patch(round(flip(prim.c), prim.r + FAT + RIM, prim.r + FAT + RIM, 6), 0);
    case 'oval':
      return m.patch(round(flip(prim.c), prim.rx + FAT + RIM, prim.ry + FAT + RIM, 8), 0);
    case 'box': {
      const g = FAT + RIM;
      return m.patch(roundBox(prim.x - g - SHEET[0] / 2, SHEET[1] / 2 - prim.y - prim.h - g, prim.w + 2 * g, prim.h + 2 * g, prim.r + g), 0);
    }
    case 'eye':
      return;
    case 'shape':
      return m.patch(grown(pathPoints(prim.d).map(flip), prim.edge < 3 ? RIM * 0.6 : FAT + RIM), 0);
    case 'curve':
      return along(prim.d).forEach(([a, b]) => m.patch(stadium(a, b, prim.w / 2 + FAT + RIM), 0));
  }
}

export interface FossilPiece {
  /** The piece around its own middle, so it can turn and grow about it. */
  geometry: T.BufferGeometry;
  /** Where that middle is on the sheet. A piece with nothing in it keeps the last one's. */
  at: T.Vector3;
  /** Nothing to draw: the skeleton has no such part. */
  empty: boolean;
}

export interface Fossil3D {
  id: string;
  pieces: FossilPiece[];
  /** All the pieces in one, tail first: drawing the first `ends[n - 1]` corners shows `n` pieces. */
  whole: T.BufferGeometry;
  ends: number[];
  /** The hollows the pieces lie in, flat on the wall, in the same order with `hollowEnds`. */
  hollows: T.BufferGeometry;
  hollowEnds: number[];
  dispose(): void;
}

/** Skeleton `id` in 3D. The caller disposes it. */
export function fossil3d(id: string): Fossil3D {
  const all = new Mesh3();
  const dark = new Mesh3();
  const ends: number[] = [];
  const hollowEnds: number[] = [];
  let lastAt = new T.Vector3();
  const pieces = fossilPieces(id).map((prims): FossilPiece => {
    const own = new Mesh3();
    for (const p of prims) {
      raise(own, p);
      raise(all, p);
      hollow(dark, p);
    }
    ends.push(all.idx.length);
    hollowEnds.push(dark.idx.length);
    const empty = own.idx.length === 0;
    if (!empty) {
      const box = new T.Box3();
      for (let i = 0; i < own.pos.length; i += 3) box.expandByPoint(new T.Vector3(own.pos[i], own.pos[i + 1], 0));
      lastAt = box.getCenter(new T.Vector3());
    }
    return { geometry: own.geometry(lastAt), at: lastAt.clone(), empty };
  });
  const whole = all.geometry();
  const hollows = dark.geometry();
  return {
    id,
    pieces,
    whole,
    ends,
    hollows,
    hollowEnds,
    dispose() {
      whole.dispose();
      hollows.dispose();
      pieces.forEach((p) => p.geometry.dispose());
    },
  };
}
