import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { prop } from './kit';
import type { LetterShape } from './letters';

// Ready-made bodies for the answer letters: an egg, a crate, a sand block and a stone. A game
// can make its own the same way (see LetterShape in letters.ts): model it in a box one unit
// wide and one tall around the middle of its face, with the face at z = 0 and the body behind
// it, back to z = -1. Keep it under about 300 triangles: there are up to eight on screen.
//
// Each body is white, shaded by its own vertex colors, and takes its color from a tint. The
// parts that turn away from the viewer are a little darker, so the body reads as solid under
// any place's light: seen from the front, its top and its face would otherwise be one color.

/** Shade each corner by which way it faces: the face full, the sides and the top darker. */
function shadeSides(geo: T.BufferGeometry, dark = 0.8): T.BufferGeometry {
  const n = geo.attributes.normal;
  const had = geo.attributes.color as T.BufferAttribute | undefined;
  const color = new Float32Array(n.count * 3);
  for (let i = 0; i < n.count; i++) {
    const front = T.MathUtils.smoothstep(n.getZ(i), -0.1, 0.7);
    const k = dark + (1 - dark) * front;
    for (let c = 0; c < 3; c++) color[i * 3 + c] = k * (had ? had.getComponent(i, c) : 1);
  }
  geo.setAttribute('color', new T.BufferAttribute(color, 3));
  return geo;
}

/** One color for a whole piece, before the pieces are merged. */
function paint(geo: T.BufferGeometry, k: number): T.BufferGeometry {
  const color = new Float32Array(geo.attributes.position.count * 3).fill(k);
  geo.setAttribute('color', new T.BufferAttribute(color, 3));
  return geo;
}

function body(): T.MeshToonMaterial {
  const m = prop('#ffffff');
  m.vertexColors = true;
  return m;
}

/** A rounded box filling the unit box, from the face back. */
function slab(radius: number, segments = 1, inset = 0): T.BufferGeometry {
  return new RoundedBoxGeometry(1, 1, 1 - inset, segments, radius).translate(0, 0, -0.5 - inset / 2);
}

/** An egg: round, wider at the bottom, and flatter front to back than it is wide. */
export function eggShape(): LetterShape {
  const pts: T.Vector2[] = [];
  const N = 9;
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI;
    pts.push(new T.Vector2((Math.sin(a) * (1 + 0.17 * Math.cos(a)) * 0.5) / 1.014, -Math.cos(a) * 0.5));
  }
  // Twelve sides put a corner at the very front and at each side, so the egg fills its box.
  const geo = new T.LatheGeometry(pts, 12).translate(0, 0, -0.5);
  return {
    geometry: shadeSides(geo, 0.74),
    material: body(),
    deep: 0.5,
    tints: ['#ffc9c9', '#c5f6fa', '#fff3bf', '#d8f5a2'],
    ink: '#112233',
    stand: { color: '#b08d62', wide: 0.5 },
  };
}

/** A wooden crate: a panel for the letters inside a frame of four boards. */
export function crateShape(): LetterShape {
  const RIM = 0.075;
  const panel = paint(slab(0.05, 1, 0.07), 1);
  const boards = [
    [0, 0.5 - RIM / 2, 1, RIM],
    [0, -0.5 + RIM / 2, 1, RIM],
    [-0.5 + RIM / 2, 0, RIM, 1 - 2 * RIM],
    [0.5 - RIM / 2, 0, RIM, 1 - 2 * RIM],
  ].map(([x, y, w, h]) => paint(new T.BoxGeometry(w, h, 0.12).translate(x, y, -0.06).toNonIndexed(), 0.78));
  const geo = mergeGeometries([panel, ...boards], false)!;
  [panel, ...boards].forEach((g) => g.dispose());
  return {
    geometry: shadeSides(geo, 0.82),
    material: body(),
    deep: 0.6,
    tints: ['#ffe4b5'],
    ink: '#112233',
    stand: { color: '#d9a45a', wide: 0.92, round: false },
  };
}

/** A block of packed sand, soft at the corners. */
export function blockShape(): LetterShape {
  return {
    geometry: shadeSides(slab(0.15, 2), 0.8),
    material: body(),
    deep: 0.55,
    tints: ['#f6dfa6', '#f1d391'],
    ink: '#112233',
    stand: { color: '#e3c98f', wide: 0.9, round: false },
  };
}

/** A river stone: a rounded slab, a little uneven, never quite the same twice across the tints. */
export function stoneShape(): LetterShape {
  const geo = slab(0.24, 2);
  const p = geo.attributes.position;
  // Push each corner in or out by a little that depends only on where it is, so corners that
  // share a place move together and the stone stays closed. The face stays where it is.
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const k = 1 + 0.05 * Math.sin(x * 9.1 + y * 5.3 + z * 7.7) + 0.04 * Math.sin(y * 11.3 - x * 4.1);
    const edge = T.MathUtils.smoothstep(Math.max(Math.abs(x), Math.abs(y)), 0.2, 0.5);
    p.setXYZ(i, x * (1 + (k - 1) * edge), y * (1 + (k - 1) * edge), z);
  }
  geo.computeVertexNormals();
  // Back inside the unit box, so the stone is never wider than its button.
  geo.computeBoundingBox();
  const b = geo.boundingBox!;
  geo.translate(-(b.min.x + b.max.x) / 2, -(b.min.y + b.max.y) / 2, 0).scale(1 / (b.max.x - b.min.x), 1 / (b.max.y - b.min.y), 1);
  return {
    geometry: shadeSides(geo, 0.78),
    material: body(),
    deep: 0.42,
    tints: ['#dfe5ea', '#e6dfd0', '#d5e2dc'],
    ink: '#112233',
    stand: { color: '#aab2b6', wide: 0.6 },
  };
}

export const LETTER_SHAPES = { egg: eggShape, crate: crateShape, block: blockShape, stone: stoneShape };
export type LetterShapeName = keyof typeof LETTER_SHAPES;
