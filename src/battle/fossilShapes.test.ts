// Source: piece 7 of the approved 3D makeover plan (Fossil dig in 3D): the skeleton in the 3D
// rock wall is the same skeleton as the flat drawing, so both are made from one set of shapes.
import { describe, expect, it } from 'vitest';
import { BONES, FOSSILS } from './dig';
import { FOSSIL_SHAPES, fossilPieces, pathPoints } from './fossilShapes';

describe("the skeletons' shapes", () => {
  it('has every museum skeleton, in 10 pieces from the tail to the skull', () => {
    expect([...FOSSIL_SHAPES].sort()).toEqual(FOSSILS.map((f) => f.id).sort());
    for (const f of FOSSILS) {
      const pieces = fossilPieces(f.id);
      expect(pieces, f.id).toHaveLength(BONES);
      // The skull is last, with its eye.
      expect(pieces[BONES - 1].map((p) => p.k), f.id).toEqual(expect.arrayContaining(['box', 'eye']));
      // The tail is first, and starts left of where the skull sits.
      const tail = pieces[0].find((p) => p.k === 'bone');
      const skull = pieces[BONES - 1].find((p) => p.k === 'box');
      expect(tail?.k === 'bone' && skull?.k === 'box' && tail.a[0] < skull.x, f.id).toBe(true);
    }
  });

  it('keeps every shape on the sheet', () => {
    for (const f of FOSSILS)
      for (const piece of fossilPieces(f.id))
        for (const p of piece) {
          const pts = p.k === 'bone' ? [p.a, p.b] : p.k === 'knob' || p.k === 'oval' || p.k === 'eye' ? [p.c] : p.k === 'box' ? [[p.x, p.y], [p.x + p.w, p.y + p.h]] : pathPoints(p.d);
          for (const [x, y] of pts) {
            expect(x, `${f.id} ${p.k}`).toBeGreaterThanOrEqual(-6);
            expect(x, `${f.id} ${p.k}`).toBeLessThanOrEqual(206);
            expect(y, `${f.id} ${p.k}`).toBeGreaterThanOrEqual(0);
            expect(y, `${f.id} ${p.k}`).toBeLessThanOrEqual(120);
          }
        }
  });

  it('reads a path into its corners: lines as they are, a curve as short lines', () => {
    expect(pathPoints('M144 40l-26 -10l26 2z')).toEqual([
      [144, 40],
      [118, 30],
      [144, 32],
    ]);
    const curve = pathPoints('M142 36q-30 -24 -48 -4', 4);
    expect(curve).toHaveLength(5);
    expect(curve[0]).toEqual([142, 36]);
    expect(curve[4]).toEqual([94, 32]);
    // The curve bows up between its ends.
    expect(curve[2][1]).toBeLessThan(30);
    expect(() => pathPoints('M0 0C1 1 2 2 3 3')).toThrow();
  });
});
