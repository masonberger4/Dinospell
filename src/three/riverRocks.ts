import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Rock } from '../lava/river';
import { flat, prop } from './kit';
import { backOut, clamp01 } from './look';
import type { Ride } from './riverBip';
import { HALF, LAVA_Y } from './volcanoPlace';

// The rocks across the lava river, each with its letter on its front. However many there are,
// they are three draw calls: the stones, the glow where the lava touches them, and the letters.

/** The most rocks a word can make. */
export const MOST_ROCKS = 8;
/** How high a rock's top is, where Bip stands. */
export const ROCK_TOP = 0.62;
const TALL = 1.85;
const DEEP = 1.2;
/** How far down a rock waits, out of sight. */
const DOWN = 1.7;
const RISE_S = 0.42;
const LEVEL = { drop: 0, tilt: 0 };

const INK = '#112233';
const STONE = new T.Color('#d3d9de');
const NEXT = new T.Color('#fff0b8');
const LIT = new T.Color('#ffd54a');

/** The middle and the width of rock `i` of `n`, across the river. */
export function rockSpot(i: number, n: number): { x: number; w: number } {
  const pitch = (2 * HALF) / n;
  return { x: -HALF + pitch * (i + 0.5), w: Math.min(pitch * 0.92, 1.9) };
}

/** A river stone one unit each way: flat on top and in front, uneven at its sides. Its top is y = 0. */
function stone(): T.BufferGeometry {
  const geo = new RoundedBoxGeometry(1, 1, 1, 2, 0.2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const side = T.MathUtils.smoothstep(Math.abs(x), 0.25, 0.5);
    // Wider toward its foot, and a little lumpy.
    p.setX(i, x * (1 - side * (0.08 * (y + 0.5) + 0.04 * (1 + Math.sin(y * 9 + z * 6)))));
  }
  geo.computeVertexNormals();
  return geo.translate(0, -0.5, 0);
}

const CELL = 160;
/** A cell is this much wider than it is tall, so a team such as ing has room on a wide rock. */
const WIDE = 1.5;

/** One picture holding every rock's letter, side by side. */
class LetterSheet {
  readonly tex: T.CanvasTexture;
  private canvas = document.createElement('canvas');
  private pen: CanvasRenderingContext2D | null;
  private shown = '';
  private font: string;

  constructor(font: string) {
    this.font = font;
    this.canvas.width = CELL * WIDE * MOST_ROCKS;
    this.canvas.height = CELL;
    this.pen = this.canvas.getContext('2d');
    this.tex = new T.CanvasTexture(this.canvas);
    this.tex.colorSpace = T.SRGBColorSpace;
    this.tex.anisotropy = 4;
  }

  /** `room` is how wide each rock lets its letters be, as a part of their cell's height. */
  draw(labels: string[], room: number[], again = false): void {
    const key = `${labels.join('|')} ${room.join('|')}`;
    const c = this.pen;
    if (!c || (key === this.shown && !again)) return;
    this.shown = key;
    c.clearRect(0, 0, this.canvas.width, CELL);
    c.fillStyle = INK;
    c.textAlign = 'center';
    c.textBaseline = 'alphabetic';
    labels.forEach((label, i) => {
      if (!label) return;
      c.font = `700 ${CELL}px ${this.font}`;
      const wide = c.measureText(label).width;
      const px = CELL * Math.min(1, (CELL * room[i]) / wide);
      c.font = `700 ${px}px ${this.font}`;
      // One line for one-letter rocks, so p and i sit as they do in a book. Smaller teams sit in the middle.
      c.fillText(label, CELL * WIDE * (i + 0.5), CELL * 0.5 + px * 0.27);
    });
    this.tex.needsUpdate = true;
  }
}

interface One {
  /** Where the rock is: its origin is the middle of its top. Bip and a flying letter follow it. */
  at: T.Object3D;
  /** The middle of the front, where its letter goes. */
  face: T.Object3D;
  /** 0 under the lava, 1 all the way up. */
  up: number;
  want: number;
  rock: Rock;
  /** A letter is on its way here: it shows when it lands. */
  flying: boolean;
}

export class RiverRocks {
  readonly group = new T.Group();
  private all: One[] = [];
  private stones: T.InstancedMesh;
  private rims: T.InstancedMesh;
  private ink: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>;
  private sheet: LetterSheet;
  private labels: (letter: string) => string;
  private calm: () => boolean;
  private river = -1;
  private n = 0;
  private t = 0;
  private m = new T.Matrix4();
  private s = new T.Vector3();
  private c = new T.Color();
  private v = new T.Vector3();
  private q = new T.Quaternion();

  constructor(o: { font: string; label: (letter: string) => string; calm: () => boolean }) {
    this.labels = o.label;
    this.calm = o.calm;
    this.sheet = new LetterSheet(o.font);
    this.stones = new T.InstancedMesh(stone(), prop('#ffffff'), MOST_ROCKS);
    this.rims = new T.InstancedMesh(new T.CircleGeometry(0.5, 20).rotateX(-Math.PI / 2), flat('#ffe27a'), MOST_ROCKS);
    const quads = new T.BufferGeometry();
    const uv: number[] = [];
    const index: number[] = [];
    for (let i = 0; i < MOST_ROCKS; i++) {
      const [a, b] = [i / MOST_ROCKS, (i + 1) / MOST_ROCKS];
      uv.push(a, 0, b, 0, b, 1, a, 1);
      index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    }
    quads.setAttribute('position', new T.BufferAttribute(new Float32Array(MOST_ROCKS * 12), 3).setUsage(T.DynamicDrawUsage));
    quads.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    quads.setIndex(index);
    this.ink = new T.Mesh(quads, flat('#ffffff', { map: this.sheet.tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
    for (const mesh of [this.stones, this.rims, this.ink]) {
      mesh.frustumCulled = false;
      this.group.add(mesh);
    }
    for (let i = 0; i < MOST_ROCKS; i++) this.stones.setColorAt(i, STONE);
  }

  /** The rocks as the game has them now. */
  set(river: number, rocks: Rock[]): void {
    const fresh = river !== this.river || rocks.length !== this.n;
    this.river = river;
    if (fresh) {
      for (const o of this.all) o.at.removeFromParent();
      this.n = rocks.length;
      this.stones.count = this.rims.count = this.n;
      this.all = rocks.map((rock, i) => {
        const at = new T.Object3D();
        const face = new T.Object3D();
        at.add(face);
        this.group.add(at);
        const { x, w } = rockSpot(i, this.n);
        // Never quite in line, and never the same way twice in a row.
        at.position.set(x, 0, i % 2 ? -0.12 : 0.12);
        at.userData.w = w;
        const size = Math.min(w * 0.9, ROCK_TOP - LAVA_Y - 0.08);
        face.userData.size = size;
        face.position.set(0, -0.05 - size / 2, DEEP / 2 + 0.01);
        // After a break Bip is already standing on one: those are simply there.
        const up = rock.state === 'up' ? 1 : 0;
        return { at, face, up, want: up, rock, flying: false };
      });
    }
    rocks.forEach((rock, i) => {
      const o = this.all[i];
      // It went down with Bip: it starts from the bottom again.
      if (o.rock.state === 'sinking' && rock.state !== 'sinking') o.up = 0;
      if (!rock.letter) o.flying = false;
      o.rock = rock;
      o.want = rock.state === 'hidden' ? 0 : 1;
    });
    this.write();
    if (fresh) this.place(this.t, null);
  }

  private write(again = false): void {
    this.sheet.draw(
      this.all.map((o) => (o.rock.letter && !o.flying ? this.labels(o.rock.letter) : '')),
      this.all.map((o) => Math.min(WIDE, (o.at.userData.w * 0.86) / o.face.userData.size)),
      again,
    );
  }

  /** The letters' font has arrived: draw them again with it. */
  redraw(): void {
    this.write(true);
  }

  /** The middle of a rock's front, `userData.size` tall: where a letter lands. */
  face(i: number): T.Object3D | undefined {
    return this.all[i]?.face;
  }

  /** Keep rock `i` blank until the letter flying to it lands. */
  await(i: number, landed: Promise<unknown>): void {
    const o = this.all[i];
    if (!o) return;
    o.flying = true;
    this.write();
    void landed.then(() => {
      o.flying = false;
      this.write();
    });
  }

  /** Where feet go on rock `i`, bobbing with it but never sinking with it. */
  top(i: number, out: T.Vector3): T.Vector3 {
    const o = this.all[i];
    return o ? out.set(o.at.position.x, ROCK_TOP + (o.at.userData.bob ?? 0), o.at.position.z) : out.set(0, ROCK_TOP, 0);
  }

  update(t: number, dt: number, ride: Ride | null): void {
    this.all.forEach((o) => {
      if (o.want > o.up) o.up = Math.min(1, o.up + dt / RISE_S);
      else if (o.want < o.up) o.up = Math.max(0, o.up - dt / RISE_S);
    });
    this.t = t;
    this.place(t, ride);
  }

  private place(t: number, ride: Ride | null): void {
    const calm = this.calm();
    const P = this.ink.geometry.getAttribute('position') as T.BufferAttribute;
    for (let i = 0; i < MOST_ROCKS; i++) {
      const o = this.all[i];
      if (!o || (o.up <= 0 && o.want <= 0)) {
        if (o) o.at.position.y = ROCK_TOP - DOWN;
        this.stones.setMatrixAt(i, this.m.makeScale(0, 0, 0));
        this.rims.setMatrixAt(i, this.m);
        for (let k = 0; k < 4; k++) P.setXYZ(i * 4 + k, 0, -9, 0);
        continue;
      }
      const lit = o.rock.lit;
      const bob = calm ? 0 : Math.sin(t * 1.7 + i * 1.9) * 0.025 + (lit ? 0.08 : 0);
      o.at.userData.bob = bob;
      // The wrong rock tips and goes down under Bip's feet: he says how far.
      const { drop, tilt } = ride && ride.at === i + 1 && o.rock.state === 'sinking' ? ride : LEVEL;
      const up = o.want ? (calm ? o.up : backOut(o.up)) : o.up;
      o.at.position.y = ROCK_TOP + bob - DOWN * (1 - up) - drop;
      o.at.rotation.z = tilt;
      o.at.updateMatrixWorld(true);
      const w = o.at.userData.w as number;
      this.m.copy(o.at.matrixWorld).scale(this.s.set(w, TALL, DEEP));
      this.stones.setMatrixAt(i, this.m);
      this.c.copy(lit ? LIT : o.rock.state === 'next' && !o.rock.letter ? NEXT : STONE);
      this.stones.setColorAt(i, this.c);
      // The lava is bright where it laps at the stone, for as long as any of it shows.
      const above = o.at.position.y - LAVA_Y;
      const k = clamp01(above / 0.3) * (1 + (calm ? 0 : 0.03 * Math.sin(t * 2.3 + i)));
      this.v.set(o.at.position.x, LAVA_Y + 0.012, o.at.position.z);
      this.rims.setMatrixAt(i, this.m.compose(this.v, this.q, this.s.set((w + 0.34) * k, 1, (DEEP + 0.5) * k)));
      const half = (o.face.userData.size as number) / 2;
      for (let q = 0; q < 4; q++) {
        this.v.set(q === 0 || q === 3 ? -half * WIDE : half * WIDE, q < 2 ? -half : half, 0).applyMatrix4(o.face.matrixWorld);
        P.setXYZ(i * 4 + q, this.v.x, this.v.y, this.v.z);
      }
    }
    this.stones.instanceMatrix.needsUpdate = this.rims.instanceMatrix.needsUpdate = P.needsUpdate = true;
    if (this.stones.instanceColor) this.stones.instanceColor.needsUpdate = true;
  }

  dispose(): void {
    this.sheet.tex.dispose();
    this.stones.dispose();
    this.rims.dispose();
  }
}
