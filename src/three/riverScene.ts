import * as T from 'three';
import type { Worn } from '../outfits';
import { farBank, volcanoFoot, type RiverViewProps } from '../lava/river';
import { makeBursts } from './bursts';
import { flat, prop } from './kit';
import { stoneShape } from './letterShapes';
import { backOut } from './look';
import { makePlace } from './places';
import type { PlayKit, PlayScene } from './playHost';
import { makeRiverBip } from './riverBip';
import { RiverRocks } from './riverRocks';
import { Batch, SHAPES, mix, rng } from './scenery';
import { baseScene, disposeScene, makeShow } from './show';
import { HALF, LAVA_Y, RIVER_CLEAR, VOLCANO_AT, VOLCANO_PLACE, onLand, riverEdges, riverRows } from './volcanoPlace';

// Lava river's 3D picture: the river and its banks (volcanoPlace.ts), the moving lava, the
// rocks (riverRocks.ts), the volcano that grows, and Bip (riverBip.ts). src/lava/River3D.tsx is
// the page side, and hands its props to `set`.
//
// It has no shadow map: Bip brings his own soft shadow. That halves what he costs to draw,
// and keeps the whole picture as light as the Dino Battle arena.

export interface RiverScene extends PlayScene {
  /** Draw what the game says. Call it whenever the props change. */
  set(p: RiverViewProps): void;
  /** Where a letter flying to rock `i` lands. Its `userData.size` is how tall it is there. */
  face(i: number): T.Object3D | undefined;
  /** Keep rock `i` blank until the letter on its way has landed. */
  await(i: number, landed: Promise<unknown>): void;
  /** The page's font has arrived: draw the rocks' letters again. */
  redraw(): void;
}

export interface RiverOpts {
  worn?: Worn;
  /** The type the letters are drawn in. */
  font?: string;
  /** How a letter is written on its rock. */
  label?: (letter: string) => string;
}

/** Bip's size: he fits on a rock, and over it there is room for his hop. */
const BIP = 0.78;
/** Where Bip stands on each bank, and at the volcano's foot. */
const BANK_X = HALF + 0.65;
const FOOT = new T.Vector3(4.05, 0, -2.6);

/** The least height the scene shows, so a high hop stays in the picture on a wide screen. */
const LOW = 5.7;

/** What the scene's part of the screen shows: both banks, and room over Bip's head for the hearts. */
export function riverFrame(wide: number): { at: T.Vector3; fit: [number, number]; rise: number } {
  const across = 2 * BANK_X + 1.7;
  const tall = Math.max(LOW, across / wide);
  // The shore starts just inside the bottom edge, however tall the picture is.
  return { at: new T.Vector3(0, tall / 2 - 1.55, 0), fit: [across, LOW], rise: 0.16 };
}

const TILE = 128;
/** Lava that repeats every way: slow bright swirls on orange, in flat cartoon colors. */
function lavaTexture(): T.DataTexture {
  const data = new Uint8Array(TILE * TILE * 4);
  const [deep, mid, hot] = ['#f2601c', '#ff8a26', '#ffc23a'].map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)));
  const turn = (Math.PI * 2) / TILE;
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      const [u, v] = [x * turn, y * turn];
      const a = u + 0.7 * Math.sin(v * 2 + 0.5) + 0.3 * Math.sin(u * 3 + v);
      const b = v + 0.8 * Math.sin(u + 1.3) + 0.3 * Math.sin(v * 3 - u * 2);
      const f = Math.abs(Math.sin(a * 2) + Math.sin(b * 2 + 1) + 0.5 * Math.sin(a + b * 3)) / 2.5;
      const warm = T.MathUtils.smoothstep(f, 0.3, 0.34);
      const bright = 1 - T.MathUtils.smoothstep(f, 0.05, 0.09);
      for (let c = 0; c < 3; c++) {
        const base = mid[c] + (deep[c] - mid[c]) * warm;
        data[(y * TILE + x) * 4 + c] = base + (hot[c] - base) * bright;
      }
      data[(y * TILE + x) * 4 + 3] = 255;
    }
  }
  const tex = new T.DataTexture(data, TILE, TILE, T.RGBAFormat);
  tex.colorSpace = T.SRGBColorSpace;
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.magFilter = T.LinearFilter;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** The lava's surface, from under one bank to under the other. */
function lavaSurface(map: T.Texture): T.Mesh<T.BufferGeometry, T.MeshBasicMaterial> {
  const pos: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  riverRows().forEach((z, i) => {
    const [l, r] = riverEdges(z);
    const wide = r - l + 0.8;
    pos.push(l - 0.4, LAVA_Y, z, r + 0.4, LAVA_Y, z);
    uv.push(-wide / 10, z / 5, wide / 10, z / 5);
    if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1);
  });
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  const m = new T.Mesh(geo, flat('#ffffff', { map }));
  m.frustumCulled = false;
  return m;
}

const V_TALL = 3.5;
const V_WIDE = 3.3;
const V_RIM = 1.05;

/** A friendly volcano with a face, standing on y = 0. Two draw calls. */
function volcano(): T.Group {
  const S = SHAPES();
  const lit = new Batch();
  const plain = new Batch();
  const lean = -Math.atan((V_WIDE - V_RIM) / V_TALL);
  /** A spot on its side, `h` up and `a` round from the front, `off` out from the rock. */
  const on = (h: number, a: number, off: number) => {
    const r = V_WIDE + (V_RIM - V_WIDE) * (h / V_TALL) + off;
    return { x: Math.sin(a) * r, y: h + off * 0.5, z: Math.cos(a) * r, ry: a, rx: lean };
  };
  const cone = new T.CylinderGeometry(V_RIM, V_WIDE, V_TALL, 20, 1, true).translate(0, V_TALL / 2, 0);
  lit.add(0, cone, '#8a5a3c', { top: '#b98058' });
  const rim = new T.TorusGeometry(V_RIM, 0.2, 6, 20).rotateX(Math.PI / 2);
  lit.add(0, rim, '#a56e4a', { y: V_TALL });
  for (const [a, s] of [[-1.15, 0.6], [1.2, 0.5], [0.75, 0.32]]) lit.add(1, S.rock, '#9a6a4a', { x: Math.sin(a) * V_WIDE, y: s * 0.3, z: Math.cos(a) * V_WIDE, ry: a, s });
  const pool = new T.CircleGeometry(V_RIM, 20).rotateX(-Math.PI / 2);
  plain.add(0, pool, '#ffb02e', { y: V_TALL + 0.05 });
  // Lava over the rim in short round drips: icing on a cake.
  for (const [a, len, w] of [[-0.95, 0.75, 0.24], [-0.4, 0.5, 0.27], [0.15, 0.62, 0.25], [0.7, 0.85, 0.26], [1.3, 0.5, 0.24]]) {
    plain.add(0, S.ballA, '#ff7a2f', { ...on(V_TALL - len * 0.55, a, 0.02), s: [w, len, 0.14], top: '#ffb02e' });
  }
  const eye = new T.CircleGeometry(1, 16);
  const smile = new T.RingGeometry(0.36, 0.47, 16, 1, Math.PI * 1.12, Math.PI * 0.76);
  for (const side of [-1, 1]) {
    plain.add(0, eye, '#2b2d42', { ...on(1.85, side * 0.25, 0.07), s: [0.17, 0.24, 1] });
    const g = on(1.95, side * 0.25 - 0.03, 0.09);
    plain.add(0, eye, '#ffffff', { ...g, s: [0.06, 0.08, 1] });
    plain.add(0, eye, '#e8896a', { ...on(1.42, side * 0.42, 0.07), s: [0.22, 0.15, 1] });
  }
  plain.add(0, smile, '#2b2d42', on(1.72, 0, 0.1));
  for (const g of [cone, rim, pool, eye, smile]) g.dispose();
  const group = new T.Group();
  const m = prop('#ffffff');
  m.vertexColors = true;
  group.add(lit.mesh(m), plain.mesh(flat('#ffffff', { vertexColors: true })));
  group.position.copy(VOLCANO_AT);
  // It looks at the crossing.
  group.rotation.y = -0.32;
  return group;
}

const BUBBLES = 6;
const PUFFS = 4;

/** Bubbles that swell and pop on the lava, and puffs of steam from the crater: one draw call. */
function bubbles() {
  const mesh = new T.InstancedMesh(new T.SphereGeometry(1, 7, 4), flat('#ffffff'), BUBBLES + PUFFS);
  mesh.frustumCulled = false;
  const r = rng(11);
  const pale = ['#ffd25a', '#ffb43a'];
  const o = new T.Object3D();
  const list = Array.from({ length: BUBBLES }, (_, i) => {
    mesh.setColorAt(i, new T.Color(pale[i % 2]));
    return { from: r() * 3, every: 2.4 + r() * 2, size: 0.14 + r() * 0.14 };
  });
  for (let i = 0; i < PUFFS; i++) mesh.setColorAt(BUBBLES + i, new T.Color(mix('#ffffff', '#ffe3c8', i / PUFFS)));
  return {
    mesh,
    /** `crater` is where the steam starts, and `size` how big the volcano is. */
    update(t: number, crater: T.Vector3, size: number) {
      list.forEach((b, i) => {
        const turn = (t + b.from) / b.every;
        const p = turn % 1;
        // Another place each time, before or behind the row of rocks, never among them.
        const roll = rng(Math.floor(turn) * 7 + i * 131 + 3);
        roll();
        const z = i % 3 ? -1.4 - roll() * 4 : 1.3 + roll() * 0.7;
        const x = -2.2 + roll() * 4.4;
        const k = p < 0.8 ? Math.sqrt(p / 0.8) : Math.max(0, 1 - (p - 0.8) / 0.06);
        o.position.set(x, LAVA_Y, z);
        o.scale.setScalar(onLand(x, z) ? 0 : b.size * k);
        o.updateMatrix();
        mesh.setMatrixAt(i, o.matrix);
      });
      for (let i = 0; i < PUFFS; i++) {
        const p = (t * 0.22 + i / PUFFS) % 1;
        o.position.set(crater.x + (Math.sin(i * 2.4 + t * 0.5) * 0.3 + p * 0.5) * size, crater.y + p * 1.7 * size, crater.z);
        o.scale.setScalar(size * (0.2 + 0.4 * p) * Math.min(1, p * 6, (1 - p) * 4));
        o.updateMatrix();
        mesh.setMatrixAt(BUBBLES + i, o.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

export const riverScene =
  (opts: RiverOpts = {}) =>
  (kit: PlayKit): RiverScene => {
    const { scene, floor } = baseScene();
    // The floor only catches shadows, and there is no shadow map here.
    floor.removeFromParent();
    floor.geometry.dispose();
    (floor.material as T.Material).dispose();
    const place = makePlace(scene, VOLCANO_PLACE, { clear: RIVER_CLEAR });
    const show = makeShow(scene, kit.camera);
    const bursts = makeBursts(show, kit.camera, { calm: kit.calm });

    const map = lavaTexture();
    scene.add(lavaSurface(map));
    const hill = volcano();
    const crater = new T.Object3D();
    crater.position.y = V_TALL;
    hill.add(crater);
    scene.add(hill);
    const bits = bubbles();
    scene.add(bits.mesh);
    const rocks = new RiverRocks({ font: opts.font ?? 'sans-serif', label: opts.label ?? ((l) => l), calm: kit.calm });
    scene.add(rocks.group);

    let now: RiverViewProps | null = null;
    let offX = -9;
    const spot = (at: number): T.Vector3 => {
      const out = new T.Vector3();
      const n = now?.rocks.length ?? 3;
      if (at < 0) return out.set(offX, 0, 0);
      if (at === 0) return out.set(-BANK_X, 0, 0);
      if (at === farBank(n)) return out.set(BANK_X, 0, 0);
      if (at >= volcanoFoot(n)) return out.copy(FOOT);
      return rocks.top(at - 1, out);
    };
    const bip = makeRiverBip({ scene, show, bursts, spot, lava: LAVA_Y, size: BIP, worn: opts.worn, calm: kit.calm });

    /** The volcano swells to its new size with a bounce. */
    const sizeOf = (grown: number) => 0.66 + 0.34 * grown;
    let from = sizeOf(0);
    let to = from;
    let grow = 1;
    const mouth = new T.Vector3();
    const party = () => {
      crater.getWorldPosition(mouth);
      void bursts.confetti(mouth, { n: 40, size: 1.5 });
      void show.wait(0.5).then(() => bursts.confetti(mouth, { n: 30, size: 1.3 }));
      if (!kit.calm()) bursts.rain(new T.Vector3());
    };

    return {
      scene,
      shape: stoneShape(),
      frame(wide) {
        const f = riverFrame(wide);
        // Out of sight past the left edge, whatever the screen's shape.
        offX = -Math.max(f.fit[0], f.fit[1] * wide) / 2 - 1.6;
        return f;
      },
      set(p) {
        const first = !now;
        const won = p.won && !now?.won;
        now = p;
        rocks.set(p.river, p.rocks);
        const size = sizeOf(p.volcano);
        if (size !== to) {
          from = first ? size : to;
          to = size;
          grow = first ? 1 : 0;
        }
        bip.set(p);
        if (won) party();
      },
      face: (i) => rocks.face(i),
      await: (i, landed) => rocks.await(i, landed),
      update(_t, dt) {
        const t = show.tick(dt);
        bip.update(t);
        rocks.update(t, dt, bip.ride);
        grow = Math.min(1, grow + dt / 0.9);
        const size = from + (to - from) * (kit.calm() ? grow : backOut(grow));
        hill.scale.setScalar(size);
        // Toward the viewer, slowly, or still for a device that asks for less motion.
        if (!kit.calm()) map.offset.y = -(t * 0.07) % 1;
        crater.getWorldPosition(mouth);
        bits.mesh.visible = !kit.calm();
        if (bits.mesh.visible) bits.update(t, mouth, size);
        place.update(dt, kit.camera);
      },
      redraw: () => rocks.redraw(),
      dispose() {
        bip.dispose();
        show.end();
        rocks.dispose();
        place.dispose();
        map.dispose();
        disposeScene(scene);
      },
    };
  };
