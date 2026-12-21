import * as T from 'three';
import { bake, ball, box, grp, mat, put, rbox, type Mat } from './kit';

// What Bip wears in 3D: hats, galaxy specks and Ninja Bip's headband (shown in
// Ninja Bip and on the shop's Bip). Paint is chosen where Bip is built.

/** The y of each hat's highest point in head space. The head's own top is at 0.46. */
export const HAT_TOP: Record<string, number> = {
  party: 1.25,
  cap: 0.8,
  cowboy: 0.92,
  propeller: 0.98,
  wizard: 1.41,
  crown: 0.9,
};

const cylY = (p: T.Object3D, rTop: number, rBot: number, h: number, m: Mat, x: number, y: number, z = 0) =>
  put(p, new T.CylinderGeometry(rTop, rBot, h, 16), m, x, y, z);

const dome = (p: T.Object3D, r: number, m: Mat, y: number) => {
  const d = put(p, new T.SphereGeometry(r, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), m, 0, y, 0);
  d.scale.y = 0.7;
  return d;
};

/** Build a hat's pieces on `g`, in head space. Each hat uses at most three materials. */
function buildHat(g: T.Group, id: string): void {
  switch (id) {
    case 'party': {
      const cone = mat('#ff5fa2');
      put(g, new T.ConeGeometry(0.34, 0.7, 14), cone, 0, 0.81, 0);
      ball(g, 0.09, mat('#ffe14d'), 0, 1.16, 0);
      break;
    }
    case 'cap': {
      dome(g, 0.5, mat('#e84545'), 0.44);
      box(g, 0.4, 0.05, 0.7, mat('#b02e2e'), -0.55, 0.47, 0);
      break;
    }
    case 'cowboy': {
      const brown = mat('#a8683a');
      cylY(g, 0.72, 0.72, 0.06, brown, 0, 0.49);
      cylY(g, 0.34, 0.38, 0.42, brown, 0, 0.71);
      cylY(g, 0.39, 0.39, 0.08, mat('#5a3519'), 0, 0.57);
      break;
    }
    case 'propeller': {
      const yellow = mat('#ffd23f');
      dome(g, 0.5, yellow, 0.44);
      cylY(g, 0.03, 0.03, 0.15, yellow, 0, 0.86);
      const spin = grp(g, 0, 0.95, 0);
      spin.name = 'spin';
      box(spin, 0.6, 0.03, 0.12, mat('#e84545'), 0, 0, 0);
      box(spin, 0.12, 0.03, 0.6, mat('#3f8ff0'), 0, 0, 0);
      break;
    }
    case 'wizard': {
      const purple = mat('#5b3fc9');
      put(g, new T.ConeGeometry(0.42, 0.95, 14), purple, 0, 0.935, 0);
      cylY(g, 0.6, 0.6, 0.05, mat('#4a31a8'), 0, 0.48);
      const gold = mat('#ffd23f');
      for (const [x, y, z] of [
        [-0.3, 0.68, 0.08],
        [-0.14, 0.98, -0.12],
        [-0.05, 1.22, 0.04],
      ])
        ball(g, 0.055, gold, x, y, z);
      break;
    }
    case 'crown': {
      const gold = mat('#ffc23a');
      cylY(g, 0.36, 0.36, 0.22, gold, 0, 0.57);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        put(g, new T.ConeGeometry(0.09, 0.22, 6), gold, Math.cos(a) * 0.3, 0.79, Math.sin(a) * 0.3);
      }
      const gem = mat('#ff4d6d');
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + 0.3;
        ball(g, 0.05, gem, Math.cos(a) * 0.37, 0.57, Math.sin(a) * 0.37);
      }
      break;
    }
  }
}

/**
 * Put a hat on Bip. The antenna moves to the middle of the hat and up, so its
 * bulb sits on top of the hat: Antenna Lightning still starts at the bulb, and
 * Rocket Head carries the hat because it is part of the head.
 */
export function wearHat(head: T.Group, antenna: T.Group, id: string): T.Group | null {
  const top = HAT_TOP[id];
  if (top === undefined) return null;
  const g = grp(head, 0, 0, 0);
  g.name = `hat:${id}`;
  buildHat(g, id);
  bake(g);
  // The stalk is 0.4 long and the bulb 0.5 up the antenna: its centre ends 0.1 above the hat.
  antenna.position.set(0, top - 0.4, 0);
  return g;
}

/** Ninja Bip's headband, in the worn color (red unless another is worn): a band around his screen head, with a knot and two tails behind. */
export function headband(head: T.Group, color: string): T.Group[] {
  const cloth = mat(color);
  const loop = (w: number, d: number, r: number, into: T.Shape | T.Path) => {
    into.moveTo(-w / 2 + r, -d / 2);
    into.lineTo(w / 2 - r, -d / 2);
    into.absarc(w / 2 - r, -d / 2 + r, r, -Math.PI / 2, 0, false);
    into.lineTo(w / 2, d / 2 - r);
    into.absarc(w / 2 - r, d / 2 - r, r, 0, Math.PI / 2, false);
    into.lineTo(-w / 2 + r, d / 2);
    into.absarc(-w / 2 + r, d / 2 - r, r, Math.PI / 2, Math.PI, false);
    into.lineTo(-w / 2, -d / 2 + r);
    into.absarc(-w / 2 + r, -d / 2 + r, r, Math.PI, Math.PI * 1.5, false);
  };
  const ring = new T.Shape();
  loop(1.05, 1.46, 0.3, ring);
  const hole = new T.Path();
  loop(0.9, 1.3, 0.24, hole);
  ring.holes.push(hole);
  const band = put(head, new T.ExtrudeGeometry(ring, { depth: 0.15, bevelEnabled: false, curveSegments: 5 }), cloth, 0, 0.31, 0);
  band.rotation.x = -Math.PI / 2;
  ball(head, 0.12, cloth, 0.56, 0.38, 0);
  return [1, -1].map((s) => {
    const g = grp(head, 0.58, 0.38, s * 0.06);
    rbox(g, 0.6, 0.14, 0.04, 0.018, cloth, 0.3, 0, 0);
    g.rotation.z = -0.5 - s * 0.15;
    return g;
  });
}

/** Galaxy paint's white and yellow specks, on both sides of the body. */
export function galaxySpecks(body: T.Group): void {
  const white = mat('#ffffff', '#ffffff', 0.4);
  const yellow = mat('#ffe14d', '#ffe14d', 0.4);
  const at: [number, number][] = [
    [-0.45, 0.25],
    [-0.2, 0.05],
    [0.15, 0.3],
    [0.4, -0.1],
    [-0.1, -0.35],
    [0.3, 0.45],
    [-0.5, -0.15],
  ];
  at.forEach(([x, y], i) => {
    for (const z of [0.628, -0.628]) ball(body, 0.04 + (i % 3) * 0.012, i % 2 ? yellow : white, x, y, z);
  });
}

export const HATS = Object.keys(HAT_TOP);
