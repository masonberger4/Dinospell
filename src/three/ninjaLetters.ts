import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { prop } from './kit';
import type { LetterShape } from './letters';

// The body Ninja Bip's answer letters take: a paper scroll, hung open between two wooden
// rollers. It is modelled like the ready-made bodies in letterShapes.ts: in a box one unit
// wide and one tall around the middle of its face, the face at z = 0 and the body behind it.

/** One color for a whole piece, before the pieces are merged. */
function paint(geo: T.BufferGeometry, color: string): T.BufferGeometry {
  const c = new T.Color(color);
  const n = geo.attributes.position.count;
  const rgb = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(rgb, i * 3);
  geo.setAttribute('color', new T.BufferAttribute(rgb, 3));
  return geo;
}

/** A roller lying along x: `r` is its radius up and down; front to back it fills `deep`. */
function roller(x0: number, x1: number, y: number, r: number, deep: number, color: string): T.BufferGeometry {
  const g = new T.CylinderGeometry(1, 1, x1 - x0, 8, 1, false).rotateZ(Math.PI / 2).toNonIndexed();
  g.scale(1, r, deep / 2).translate((x0 + x1) / 2, y, -deep / 2);
  g.deleteAttribute('uv');
  return paint(g, color);
}

/** A scroll: pale paper for the letters, a roller above and below, and a dark knob on each end. */
export function scrollShape(): LetterShape {
  // The knobs are a little thicker than the rollers, and reach the top and the bottom of the box.
  const R = 0.075;
  const AT = 0.5 - R;
  const paper = new T.BoxGeometry(0.95, 0.86, 0.14).translate(0, 0, -0.33).toNonIndexed();
  paper.deleteAttribute('uv');
  paint(paper, '#ffffff');
  // Shade the paper's own sides a little, so it reads as a sheet with an edge.
  const n = paper.attributes.normal;
  const c = paper.attributes.color;
  for (let i = 0; i < n.count; i++) if (n.getZ(i) < 0.5) c.setXYZ(i, 0.8, 0.78, 0.74);
  const parts = [paper];
  for (const y of [AT, -AT]) {
    parts.push(roller(-0.47, 0.47, y, 0.06, 0.5, '#c98a5a'));
    for (const x of [-0.5, 0.465]) parts.push(roller(x, x + 0.035, y, R, 0.625, '#7a4b3a'));
  }
  const geometry = mergeGeometries(parts, false)!;
  parts.forEach((g) => g.dispose());
  const material = prop('#ffffff');
  material.vertexColors = true;
  return {
    geometry,
    material,
    deep: 0.24,
    tints: ['#fff6dc', '#fdf0d0', '#fff9e8'],
    ink: '#2a2233',
    stand: { color: '#8a5a3c', wide: 0.42 },
  };
}
