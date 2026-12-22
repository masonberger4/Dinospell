import * as T from 'three';
import { flat } from './kit';
import { out3, span } from './look';
import { starGeo, type Show } from './show';
import { trailCap } from './stage';

// The show kit's effects: star bursts, sparkles, confetti and dust that any
// scene can fire at a spot. They run on the scene's Show (show.ts), so they
// hold still during a hit pause, clean up after themselves and end with the
// scene. Each burst is one instanced mesh: one draw call however many bits.
//
// Bits are halved at the lowest quality step (the same cut the trails take),
// and again when the device asks for reduced motion, where they also move
// slower, do not spin, and confetti becomes a few slow sparkles.

const BRIGHT = ['#ffc94d', '#ff7a59', '#7cffcb', '#ffffff', '#ffe066'];
const PAPER = ['#ffc94d', '#ff7a59', '#2bb5b5', '#7cffcb', '#9b7bea'];

export interface BurstOptions {
  /** How many bits, before the quality and reduced-motion cuts. */
  n?: number;
  /** Scale of the whole effect: 1 suits something about Bip's size. */
  size?: number;
  /** One color, or a list to share out among the bits. */
  color?: string | string[];
}

export interface Bursts {
  /** Stars fly out from a spot in a ring that faces the viewer, drawn over the scene. */
  stars(at: T.Vector3, o?: BurstOptions): Promise<void>;
  /** Twinkles wink on and off around a spot for about a second. */
  sparkles(at: T.Vector3, o?: BurstOptions): Promise<void>;
  /** A popper: paper shoots up from a spot and flutters down to the ground. */
  confetti(at: T.Vector3, o?: BurstOptions): Promise<void>;
  /** Paper falls across the whole scene (the battle's win confetti). */
  rain(center: T.Vector3): void;
  /** Puffs roll out along the ground from a spot and fade. */
  dust(at: T.Vector3, o?: BurstOptions): Promise<void>;
}

/** The most bits one burst may have, so a slip in a game cannot flood a tablet. */
export const BURST_MAX = 60;

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export function makeBursts(show: Show, cam: T.Camera, opts: { calm?: () => boolean } = {}): Bursts {
  const calm = () => !!opts.calm?.();
  /** Bits to draw for `n` asked: at least 3, so a thinned burst still reads as one. */
  const count = (n: number) => Math.max(3, Math.min(BURST_MAX, Math.round(n * (trailCap() < 48 ? 0.5 : 1) * (calm() ? 0.5 : 1))));
  const o3 = new T.Object3D();
  const right = new T.Vector3();
  const up = new T.Vector3();
  const turn = new T.Quaternion();
  const Z = new T.Vector3(0, 0, 1);

  /** One instanced mesh with a color per bit. */
  function bits(geo: T.BufferGeometry, m: T.MeshBasicMaterial, n: number, color: string | string[]): T.InstancedMesh {
    const mesh = new T.InstancedMesh(geo, m, n);
    const list = Array.isArray(color) ? color : [color];
    const c = new T.Color();
    for (let i = 0; i < n; i++) mesh.setColorAt(i, c.set(list[i % list.length]));
    // The bits fly well away from the mesh's own spot: never cull by its first bounds.
    mesh.frustumCulled = false;
    return mesh;
  }

  /** Place bit `i` facing the viewer at `at + x·right + y·up`, turned by `spin` and scaled by `s`. */
  function face(mesh: T.InstancedMesh, i: number, at: T.Vector3, x: number, y: number, spin: number, s: number) {
    o3.position.copy(at).addScaledVector(right, x).addScaledVector(up, y);
    o3.quaternion.copy(cam.quaternion).multiply(turn.setFromAxisAngle(Z, spin));
    o3.scale.setScalar(Math.max(0, s));
    o3.updateMatrix();
    mesh.setMatrixAt(i, o3.matrix);
  }

  function axes() {
    right.set(1, 0, 0).applyQuaternion(cam.quaternion);
    up.set(0, 1, 0).applyQuaternion(cam.quaternion);
  }

  const onTop = { transparent: true, depthTest: false, depthWrite: false };

  const stars: Bursts['stars'] = (at, { n = 10, size = 1, color = BRIGHT } = {}) => {
    const still = calm();
    const N = count(n);
    const mesh = bits(starGeo(5, 0.3, 0.45), flat('#ffffff', onTop), N, color);
    mesh.renderOrder = 12;
    const from = at.clone();
    const list = Array.from({ length: N }, (_, i) => ({
      a: (i / N) * Math.PI * 2 + rnd(0, 0.5),
      d: rnd(1.1, 2) * (still ? 0.6 : 1),
      s: rnd(0.7, 1.25),
      spin: still ? 0 : rnd(-6, 6),
    }));
    return show.fx(still ? 1 : 0.7, mesh, (p) => {
      axes();
      const grow = Math.min(1, p / 0.12) * (1 - span(p, 0.55, 1));
      list.forEach((b, i) => {
        const d = size * (0.3 + b.d * out3(p));
        face(mesh, i, from, Math.cos(b.a) * d, Math.sin(b.a) * d - (still ? 0 : 0.5 * size * p * p), b.a + b.spin * p, size * b.s * grow);
      });
      mesh.instanceMatrix.needsUpdate = true;
    });
  };

  const sparkles: Bursts['sparkles'] = (at, { n = 8, size = 1, color = ['#ffffff', '#ffe066', '#7cffcb'] } = {}) => {
    const still = calm();
    const N = count(n);
    const mesh = bits(starGeo(4, 0.3, 0.3), flat('#ffffff', onTop), N, color);
    mesh.renderOrder = 12;
    const from = at.clone();
    const list = Array.from({ length: N }, (_, i) => {
      const a = (i / N) * Math.PI * 2 + rnd(0, 0.9);
      const r = rnd(0.35, 1) * size;
      return { x: Math.cos(a) * r, y: Math.sin(a) * r * 0.8, s: rnd(0.6, 1.2), at: (i / N) * 0.5 + rnd(0, 0.08), turn: rnd(0, 1.5) };
    });
    return show.fx(still ? 1.5 : 1.1, mesh, (p) => {
      axes();
      list.forEach((b, i) => {
        // Each twinkle has its own turn: it swells, winks out, and drifts up a little.
        const q = span(p, b.at, b.at + 0.42);
        face(mesh, i, from, b.x, b.y + 0.25 * size * q, b.turn + (still ? 0 : q * 1.2), size * b.s * Math.sin(Math.PI * q));
      });
      mesh.instanceMatrix.needsUpdate = true;
    });
  };

  const confetti: Bursts['confetti'] = (at, { n = 36, size = 1, color = PAPER } = {}) => {
    // Reduced motion: no flying paper, only a few slow twinkles where it would have popped.
    if (calm()) return sparkles(at, { n: 12, size, color });
    const N = count(n);
    const mesh = bits(new T.PlaneGeometry(0.26, 0.16), flat('#ffffff', { side: T.DoubleSide }), N, color);
    const from = at.clone();
    const list = Array.from({ length: N }, () => {
      const a = rnd(0, Math.PI * 2);
      const out = rnd(0.4, 2.2) * size;
      return { vx: Math.cos(a) * out, vz: Math.sin(a) * out * 0.6, vy: rnd(3, 5.4) * Math.sqrt(size), sway: rnd(0, 6), spin: rnd(4, 12) };
    });
    const DUR = 1.6;
    return show.fx(DUR, mesh, (p) => {
      const t = p * DUR;
      list.forEach((b, i) => {
        // Up fast, then paper-slow on the way down.
        const y = from.y + b.vy * t - 4.2 * t * t;
        o3.position.set(from.x + b.vx * t + Math.sin(t * 5 + b.sway) * 0.12, Math.max(0.04, y), from.z + b.vz * t);
        o3.rotation.set(t * b.spin, t * b.spin * 0.7, b.sway);
        o3.scale.setScalar(size * Math.min(1, p / 0.05) * (1 - span(p, 0.85, 1)));
        o3.updateMatrix();
        mesh.setMatrixAt(i, o3.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    });
  };

  const dust: Bursts['dust'] = (at, { n = 8, size = 1, color = '#eadfc6' } = {}) => {
    const still = calm();
    const N = count(n);
    const m = flat('#ffffff', { transparent: true, depthWrite: false });
    const mesh = bits(new T.IcosahedronGeometry(0.24, 1), m, N, color);
    const from = at.clone();
    const list = Array.from({ length: N }, (_, i) => ({ a: (i / N) * Math.PI * 2 + rnd(0, 0.6), d: rnd(0.7, 1.3), s: rnd(0.7, 1.3), up: rnd(0.3, 1) }));
    return show.fx(still ? 1 : 0.75, mesh, (p) => {
      const k = out3(p);
      m.opacity = 0.9 * (1 - span(p, 0.3, 1));
      list.forEach((b, i) => {
        const d = size * (0.25 + (still ? 0.5 : 1) * b.d * k);
        o3.position.set(from.x + Math.cos(b.a) * d, from.y + size * (0.14 + 0.4 * b.up * k), from.z + Math.sin(b.a) * d);
        o3.rotation.set(0, 0, 0);
        // Round at the middle, flatter along the ground as it spreads.
        const s = size * b.s * (0.45 + 0.85 * k);
        o3.scale.set(s, s * 0.8, s);
        o3.updateMatrix();
        mesh.setMatrixAt(i, o3.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    });
  };

  return {
    stars,
    sparkles,
    confetti,
    dust,
    rain(center) {
      if (calm()) void sparkles(center.clone().setY(center.y + 2), { n: 12, size: 2 });
      else show.confetti(center);
    },
  };
}
