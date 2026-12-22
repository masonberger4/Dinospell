import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Worn } from '../outfits';
import { parseBaby } from '../egg/babies';
import { BABY_EYES, babyMesh } from './babies3d';
import { makeBursts } from './bursts';
import { Director, act, chain, cue, either, flourish, pullBack, pushIn, shake, skipOnTap, together, type Ending } from './director';
import { flat, prop } from './kit';
import { eggShape } from './letterShapes';
import { backOut, clamp01, out3 } from './look';
import { bip, type Mood } from './models';
import { makePlace, type PlaceId } from './places';
import type { PlayKit, PlayScene } from './playHost';
import { mix } from './scenery';
import { Actor, baseScene, blob, disposeScene, makeShow, shadows } from './show';

// Egg hatch in 3D (src/egg/EggShell.tsx is the page side). Bip stands beside a nest on a low
// knoll, with one big egg in it, in one of the places. In front of the knoll is a row of
// spaces, one for each piece of the word: a right letter egg flies from its button into the
// next space and stays there, and the big egg rocks and cracks a little more. A full word gets
// the show: the top of the shell pops off, the baby looks out and hops, and Bip cheers.
//
// The scene only draws. The page tells it what the game has done: `newEgg` for a question,
// `setFilled`, `landed` and `setLit` as the word is built and read out, `rock` and `hatch`
// for the ending. The round's last egg is the same egg in gold (`newEgg([], true)`,
// `landed(taps, 3)`).

/** One space in the word row. */
export interface EggSpace {
  /** Its letter egg's width as a part of its height. */
  wide: number;
  /** Letters that go together share a number, 0 to 2: a colored band lies in front of them. */
  group?: number;
}

export interface EggScene extends PlayScene {
  /** A fresh egg and the spaces for its word. `golden` is the round's last egg, which has no word. */
  newEgg(spaces: EggSpace[], golden?: boolean): void;
  /** Where the letter for space `i` lands; its `userData.size` is the height of the letter's face there. */
  space(i: number): T.Object3D;
  /** How many spaces are taken: the next one is marked. */
  setFilled(n: number): void;
  /** Piece `n` of `of` has landed (or a tap on the golden egg): the egg rocks and its crack grows. */
  landed(n: number, of: number): void;
  /** The space lit while its sound is read out; -1 for none. */
  setLit(i: number): void;
  setMood(m: Mood): void;
  /** The egg rocks hard for `s` seconds: it is about to hatch. */
  rock(s: number): void;
  /** The show: the shell pops and the baby comes out. Settles when it is over, however it ended. */
  hatch(baby: string, opts?: { superHatch?: boolean }): Promise<Ending>;
  /** The egg already open with its baby out, with no show (3D arrived late). */
  hatched(baby: string): void;
  /** How the egg is now, for the tests: how much of its crack shows (0 to 1), whether its cap is on, and its baby. */
  look(): { crack: number; cap: boolean; golden: boolean; baby: { out: boolean; up: number; turn: number } | null };
}

/** The height of the knoll Bip and the nest stand on, so the word row in front hides neither. */
const KNOLL = 0.95;
const BIP_AT = new T.Vector3(-2.35, KNOLL, -0.55);
const NEST_AT = new T.Vector3(1.25, KNOLL, -0.5);
const EGG_W = 1.8;
const EGG_H = 2.3;
/** The egg's foot above the knoll: it sits down in the nest. */
const EGG_UP = 0.14;
/** Where the shell cracks, bottom to top, and how deep the zigzag is. */
const SEAM = 0.56;
const ZIG = 0.05;
const COLUMNS = 24;
const SHELL = '#fff4d6';
const GOLD = '#ffd43b';
const INK = '#2b2d42';
const SUN = '#ffc94d';
/** The word row: how far in front it is, how wide it may be, and the tallest a letter in it may be. */
const ROW_Z = 1.9;
const ROW_W = 5.6;
const SIZE = 1.6;
const GAP = 0.1;
/** How steeply the camera looks down: enough to see the knoll's top over the letters in the row. */
const RISE = 0.26;
const MAX_SPACES = 12;
/** The bands under letters that go together: the flat game's three colors. */
const TOGETHER = ['#ff7a59', '#5b4ba8', '#2f9e44'];
const RAINBOW = ['#ff6b6b', '#ffc94d', '#2bb5b5', '#5b4ba8', '#7cffcb'];
const GOLDS = ['#ffd43b', '#fff3bf', '#ffb000', '#ffffff'];

/** The egg's outline at `t` from its foot (0) to its top (1): how far out, how high, and which way the shell faces there. */
function outline(t: number): { r: number; y: number; nr: number; ny: number } {
  const a = t * Math.PI;
  const k = (0.5 / 1.014) * EGG_W;
  const r = Math.sin(a) * (1 + 0.17 * Math.cos(a)) * k;
  const y = (0.5 - 0.5 * Math.cos(a)) * EGG_H;
  const dr = (Math.cos(a) * (1 + 0.17 * Math.cos(a)) - 0.17 * Math.sin(a) ** 2) * k;
  const dy = 0.5 * Math.sin(a) * EGG_H;
  const len = Math.hypot(dr, dy) || 1;
  return { r, y, nr: dy / len, ny: -dr / len };
}

/** Where column `j` cracks: a zigzag around the egg. */
const seamAt = (j: number) => SEAM + ZIG * [-1, 0, 1, 0][((j % 4) + 4) % 4];

interface Spot {
  /** Around the egg in turns (0.25 is the front), and up it. */
  turn: number;
  t: number;
  r: number;
  color: string;
}

function colored(geo: T.BufferGeometry, color: T.Color | string): T.BufferGeometry {
  const c = new T.Color(color);
  const n = geo.attributes.position.count;
  const colors = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) colors.set([c.r, c.g, c.b], i * 3);
  geo.setAttribute('color', new T.BufferAttribute(colors, 3));
  geo.deleteAttribute('uv');
  return geo;
}

/**
 * A part of the eggshell: from `from` to `to` up each column, with an inside a little way in,
 * a rim where it is broken, and its colored spots. `rim` says which end is the broken one.
 */
function shellPart(from: (j: number) => number, to: (j: number) => number, rim: 'top' | 'bottom', spots: Spot[]): T.BufferGeometry {
  const RINGS = 5;
  const THICK = 0.05;
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const inside = new T.Color('#e9cf9c');
  const edge = new T.Color('#f6e6bd');
  const at = (j: number, i: number, inner: boolean) => (inner ? (COLUMNS + 1) * (RINGS + 1) : 0) + j * (RINGS + 1) + i;
  for (const inner of [false, true]) {
    for (let j = 0; j <= COLUMNS; j++) {
      const th = (j / COLUMNS) * Math.PI * 2;
      for (let i = 0; i <= RINGS; i++) {
        const o = outline(from(j) + ((to(j) - from(j)) * i) / RINGS);
        const r = inner ? Math.max(0, o.r - o.nr * THICK) : o.r;
        const y = inner ? o.y - o.ny * THICK : o.y;
        const s = inner ? -1 : 1;
        pos.push(r * Math.cos(th), y, r * Math.sin(th));
        nor.push(s * o.nr * Math.cos(th), s * o.ny, s * o.nr * Math.sin(th));
        if (inner) col.push(inside.r, inside.g, inside.b);
        else col.push(1, 1, 1);
      }
    }
  }
  for (let j = 0; j < COLUMNS; j++) {
    for (let i = 0; i < RINGS; i++) {
      const [a, b, c, d] = [at(j, i, false), at(j + 1, i, false), at(j, i + 1, false), at(j + 1, i + 1, false)];
      idx.push(a, c, b, b, c, d);
      const [e, f, g, h] = [at(j, i, true), at(j + 1, i, true), at(j, i + 1, true), at(j + 1, i + 1, true)];
      idx.push(e, f, g, f, h, g);
    }
  }
  // The broken edge: a strip from the outside to the inside, facing along the egg.
  const ring = rim === 'top' ? RINGS : 0;
  const base = pos.length / 3;
  for (let j = 0; j <= COLUMNS; j++) {
    for (const inner of [false, true]) {
      const k = at(j, ring, inner) * 3;
      pos.push(pos[k], pos[k + 1], pos[k + 2]);
      nor.push(0, rim === 'top' ? 1 : -1, 0);
      col.push(edge.r, edge.g, edge.b);
    }
  }
  for (let j = 0; j < COLUMNS; j++) {
    const [a, b, c, d] = [base + j * 2, base + j * 2 + 1, base + j * 2 + 2, base + j * 2 + 3];
    if (rim === 'top') idx.push(a, b, c, c, b, d);
    else idx.push(a, c, b, b, c, d);
  }
  const shell = new T.BufferGeometry();
  shell.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  shell.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  shell.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  shell.setIndex(idx);
  // The spots: flat round bumps lying on the shell.
  const dots = spots.map((s) => {
    const o = outline(s.t);
    const th = s.turn * Math.PI * 2;
    const n = new T.Vector3(o.nr * Math.cos(th), o.ny, o.nr * Math.sin(th));
    const p = new T.Vector3(o.r * Math.cos(th), o.y, o.r * Math.sin(th));
    const m = new T.Matrix4().compose(p.addScaledVector(n, -0.01), new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), n), new T.Vector3(s.r, s.r, s.r * 0.22));
    return colored(new T.SphereGeometry(1, 8, 4).applyMatrix4(m), s.color);
  });
  const one = mergeGeometries([shell, ...dots], false)!;
  [shell, ...dots].forEach((g) => g.dispose());
  return one;
}

/** The crack: a dark line along the zigzag, drawn from the left of the egg to the right as it grows. */
function crackLine(): T.BufferGeometry {
  const W = 0.02;
  const pos: number[] = [];
  const segs: { x: number; idx: number[] }[] = [];
  for (let j = 0; j <= COLUMNS; j++) {
    const th = (j / COLUMNS) * Math.PI * 2;
    const o = outline(seamAt(j));
    // Along the shell, up it: the outline's own direction there.
    const [tr, ty] = [-o.ny, o.nr];
    for (const s of [-1, 1]) {
      const r = o.r + o.nr * 0.012 + s * W * tr;
      pos.push(r * Math.cos(th), o.y + o.ny * 0.012 + s * W * ty, r * Math.sin(th));
    }
    if (j < COLUMNS) segs.push({ x: Math.cos(((j + 0.5) / COLUMNS) * Math.PI * 2), idx: [j * 2, j * 2 + 1, j * 2 + 2, j * 2 + 2, j * 2 + 1, j * 2 + 3] });
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setIndex(segs.sort((a, b) => a.x - b.x).flatMap((s) => s.idx));
  return geo;
}

/** The nest: rings of twigs around a bed of straw, with a few twigs sticking out. */
function nestGeometry(): T.BufferGeometry {
  const parts: T.BufferGeometry[] = [];
  const ring = (R: number, tube: number, y: number, color: string) =>
    parts.push(colored(new T.TorusGeometry(R, tube, 5, 16).rotateX(Math.PI / 2).translate(0, y, 0), color));
  ring(1.22, 0.28, 0.2, '#a96f2a');
  ring(1.32, 0.22, 0.44, '#c98a3c');
  ring(1.17, 0.18, 0.6, '#b57a30');
  parts.push(colored(new T.CylinderGeometry(1.17, 1.17, 0.2, 16).translate(0, 0.14, 0), '#e2c27a'));
  const twigs: [number, number, number][] = [
    [0.5, 0.42, 0.5],
    [1.9, 0.5, -0.4],
    [2.6, 0.38, 0.3],
    [3.9, 0.5, 0.6],
    [5.2, 0.4, -0.5],
  ];
  for (const [around, y, lean] of twigs) {
    const m = new T.Matrix4().compose(
      new T.Vector3(Math.cos(around) * 1.5, y, Math.sin(around) * 1.5),
      new T.Quaternion().setFromEuler(new T.Euler(lean, -around, 0.5)),
      new T.Vector3(1, 1, 1),
    );
    parts.push(colored(new T.BoxGeometry(0.5, 0.07, 0.07).applyMatrix4(m), '#8a5a22'));
  }
  const one = mergeGeometries(parts, false)!;
  parts.forEach((g) => g.dispose());
  return one;
}

/** The knoll: a low mound with a flat top, the ground's color on top and earth at the sides. */
function knollGeometry(ground: string): T.BufferGeometry {
  const geo = new T.CylinderGeometry(0.955, 1.05, KNOLL + 0.3, 36, 1).translate(0, (KNOLL - 0.3) / 2, 0).scale(3.75, 1, 1.55);
  const top = new T.Color(mix(ground, '#ffffff', 0.14));
  const side = new T.Color(mix(ground, '#5a4632', 0.34));
  const n = geo.attributes.normal;
  const colors = new Float32Array(n.count * 3);
  for (let i = 0; i < n.count; i++) {
    const c = n.getY(i) > 0.9 ? top : side;
    colors.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new T.BufferAttribute(colors, 3));
  return geo;
}

/** A blank egg for the spaces still to fill: a letter egg's shape (letterShapes.ts) with fewer sides, as it has no shading to carry. */
function blankEgg(): T.BufferGeometry {
  const pts: T.Vector2[] = [];
  const N = 7;
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI;
    pts.push(new T.Vector2((Math.sin(a) * (1 + 0.17 * Math.cos(a)) * 0.5) / 1.014, -Math.cos(a) * 0.5));
  }
  return new T.LatheGeometry(pts, 12).translate(0, 0, -0.5);
}

const tinted = (color = '#ffffff') => {
  const m = prop(color);
  m.vertexColors = true;
  return m;
};

export const eggScene =
  (opts: { place?: PlaceId; worn?: Worn } = {}) =>
  (kit: PlayKit): EggScene => {
    const { scene, key, floor } = baseScene();
    // On a phone held sideways the answers stand to the right of the scene: keep that ground empty too.
    const sideways = typeof matchMedia === 'function' && matchMedia('(orientation: landscape) and (max-height: 540px)').matches;
    const place = makePlace(scene, opts.place ?? 'meadow', sideways ? { clear: { x: 12.5 } } : {});
    const show = makeShow(scene, kit.camera);
    const director = new Director(kit.rig, { calm: kit.calm });
    const bursts = makeBursts(show, kit.camera, { calm: kit.calm });
    const offTap = skipOnTap(kit.root, director);

    const knoll = new T.Mesh(knollGeometry(place.look.ground), tinted());
    knoll.position.set(0, 0, -0.5);
    knoll.receiveShadow = true;
    scene.add(knoll);

    // Bip, turned a little toward the viewer. His shadow is a soft spot: drawing him twice
    // for a true one would cost as much as the rest of the scene together.
    const rig = bip(opts.worn);
    rig.root.scale.setScalar(0.82);
    rig.root.traverse((o) => (o.castShadow = false));
    scene.add(rig.root);
    const B = new Actor(rig, BIP_AT, Math.PI - 0.5, new T.Vector3(1, 0, 0));
    const bipSpot = blob(2.4);
    bipSpot.position.set(BIP_AT.x, KNOLL + 0.02, BIP_AT.z);
    scene.add(bipSpot);

    const nest = new T.Mesh(nestGeometry(), tinted());
    nest.position.copy(NEST_AT);
    nest.castShadow = nest.receiveShadow = true;
    scene.add(nest);
    const nestSpot = blob(4.8);
    nestSpot.position.set(NEST_AT.x, KNOLL + 0.02, NEST_AT.z + 0.1);
    scene.add(nestSpot);

    // The egg: its lower shell, its cap, the crack between them and the baby inside. It rocks about its foot.
    const egg = new T.Group();
    egg.position.set(NEST_AT.x, NEST_AT.y + EGG_UP, NEST_AT.z);
    scene.add(egg);
    const shellMat = tinted(SHELL);
    shellMat.emissive.set('#ffb000');
    shellMat.emissiveIntensity = 0;
    const lower = new T.Mesh(
      shellPart(() => 0, seamAt, 'top', [
        { turn: 0.33, t: 0.3, r: 0.13, color: '#ff6b6b' },
        { turn: 0.16, t: 0.36, r: 0.11, color: '#5b4ba8' },
        { turn: 0.02, t: 0.26, r: 0.12, color: '#2bb5b5' },
        { turn: 0.52, t: 0.3, r: 0.12, color: '#ffc94d' },
        { turn: 0.75, t: 0.3, r: 0.13, color: '#ff6b6b' },
      ]),
      shellMat,
    );
    const cap = new T.Mesh(
      shellPart(seamAt, () => 1, 'bottom', [
        { turn: 0.3, t: 0.8, r: 0.12, color: '#2bb5b5' },
        { turn: 0.17, t: 0.7, r: 0.13, color: '#ffc94d' },
        { turn: 0.45, t: 0.72, r: 0.1, color: '#5b4ba8' },
        { turn: 0.0, t: 0.74, r: 0.12, color: '#ff6b6b' },
        { turn: 0.7, t: 0.76, r: 0.12, color: '#2bb5b5' },
      ]),
      shellMat,
    );
    lower.castShadow = cap.castShadow = true;
    const crackGeo = crackLine();
    const crack = new T.Mesh(crackGeo, flat(INK, { side: T.DoubleSide }));
    const crackAll = crackGeo.index!.count;
    const babyAt = new T.Group();
    egg.add(lower, cap, crack, babyAt);
    let baby: T.Mesh<T.BufferGeometry, T.MeshToonMaterial> | null = null;
    const BABY_SIZE = 1.3;
    /** How high the baby stands in the shell: its eyes clear the broken edge, whatever its kind. */
    const EDGE = outline(SEAM + ZIG).y;
    let babyY = 0.4;

    // The word row: a twig cup for each space, a blank egg where a letter is still to come, a
    // bright one for the next, and bands for letters that go together.
    const shape = eggShape();
    const ghostGeo = { geometry: blankEgg(), deep: shape.deep };
    const ghostMat = flat('#f7f3ea');
    const ghosts = new T.InstancedMesh(ghostGeo.geometry, ghostMat, MAX_SPACES);
    // A dark edge round each, so an empty space shows on snow as well as on grass: the same
    // egg a little bigger, drawn inside out behind it.
    const edges = new T.InstancedMesh(ghostGeo.geometry, flat('#5d6470', { side: T.BackSide }), MAX_SPACES);
    const nextMat = flat(SUN);
    const NEXT_DIM = new T.Color(SUN);
    const NEXT_BRIGHT = new T.Color('#ffe9a8');
    const next = new T.Mesh(ghostGeo.geometry, nextMat);
    const cups = new T.InstancedMesh(colored(new T.CylinderGeometry(0.5, 0.56, 0.1, 12).translate(0, 0.05, 0), '#ffffff'), tinted(), MAX_SPACES);
    const bands = new T.InstancedMesh(new T.BoxGeometry(1, 0.08, 0.2).translate(0, 0.04, 0), prop('#ffffff'), MAX_SPACES);
    for (const m of [ghosts, edges, cups, bands]) {
      m.count = 0;
      m.frustumCulled = false;
      m.instanceMatrix.setUsage(T.DynamicDrawUsage);
    }
    next.visible = false;
    scene.add(cups, bands, edges, ghosts, next);
    const row = new T.Group();
    scene.add(row);
    interface Slot {
      at: T.Object3D;
      x: number;
      y: number;
      w: number;
      h: number;
      lift: number;
    }
    let slots: Slot[] = [];
    let filled = 0;
    let lit = -1;

    // What the egg is doing.
    let now = 0;
    let golden = false;
    let open = false;
    let bornAt = -9;
    let rockAt = -9;
    let rockFor = 0.5;
    let rockBy = 0;
    let crackNow = 0;
    let crackTo = 0;
    let twinkleAt = 0;

    const M = new T.Matrix4();
    const Q = new T.Quaternion();
    const P = new T.Vector3();
    const S = new T.Vector3();
    const BACK = new T.Vector3();
    const C = new T.Color();
    const CUP = new T.Color('#b57a30');
    const CUP_LIT = new T.Color(SUN);

    const eggTop = new T.Vector3(NEST_AT.x, NEST_AT.y + EGG_UP + EGG_H, NEST_AT.z);
    const eggMid = new T.Vector3(NEST_AT.x, NEST_AT.y + EGG_UP + EGG_H * 0.62, NEST_AT.z);
    const rowMid = new T.Vector3(0, SIZE * 0.5, ROW_Z);
    const focus = new T.Vector3(NEST_AT.x * 0.55, KNOLL + 1.3, 0);

    function putBaby(id: string): void {
      dropBaby();
      baby = babyMesh(id);
      baby.visible = false;
      babyAt.add(baby);
      babyY = Math.max(0.3, EDGE + 0.24 - (BABY_EYES[parseBaby(id).kind] ?? 0.95) * BABY_SIZE);
    }
    function dropBaby(): void {
      if (!baby) return;
      baby.removeFromParent();
      baby.geometry.dispose();
      baby.material.dispose();
      baby = null;
    }

    /** The cap from on the egg (0) to gone (1): it flies up and off to the side, turning. */
    function popCap(p: number, lively: boolean): void {
      const fly = out3(p);
      cap.visible = p < 1;
      crack.visible = p <= 0;
      cap.position.set(1.5 * fly, Math.sin(Math.PI * Math.min(1, p * 1.1)) * (lively ? 1.3 : 0.5) + 0.5 * fly, -0.6 * fly);
      cap.rotation.z = -1.7 * fly;
      cap.scale.setScalar(1 - clamp01((p - 0.7) / 0.3));
    }
    /** The baby from down in the shell (0) to looking out over its edge (1). */
    function rise(p: number, lively: boolean): void {
      if (!baby) return;
      baby.visible = p > 0;
      const k = lively ? backOut(p) : p;
      babyAt.position.y = babyY - 0.6 * (1 - k);
      babyAt.scale.setScalar(BABY_SIZE * (0.45 + 0.55 * Math.min(1, p * 1.5)));
    }
    /** It looks one way, then the other. */
    const peek = (p: number) => (babyAt.rotation.y = Math.sin(p * Math.PI * 2) * 0.55 * Math.sin(Math.PI * p));
    /** Two hops in the shell. */
    function hops(p: number): void {
      const hop = (p * 2) % 1;
      const up = p >= 1 ? 0 : Math.sin(Math.PI * hop);
      babyAt.position.y = babyY + up * 0.55;
      const squash = p < 1 && (hop < 0.12 || hop > 0.88) ? 0.14 : 0;
      babyAt.scale.set(BABY_SIZE * (1 + squash), BABY_SIZE * (1 - squash), BABY_SIZE * (1 + squash));
    }

    function layGhosts(): void {
      let n = 0;
      let e = 0;
      slots.forEach((s, i) => {
        s.at.updateWorldMatrix(true, false);
        s.at.matrixWorld.decompose(P, Q, S);
        if (i < filled) return;
        // A blank egg with its dark edge is as big as the letter egg that will stand here. The
        // edge is the same egg a little bigger about its middle, which is half its depth behind its face.
        const grow = 0.05 * s.h;
        const deep = s.h * ghostGeo.deep;
        if (i > filled) {
          M.compose(P, Q, S.set(s.w - grow, s.h - grow, deep - grow));
          ghosts.setMatrixAt(n, M);
        }
        P.add(BACK.set(0, 0, grow / 2).applyQuaternion(Q));
        M.compose(P, Q, S.set(s.w, s.h, deep));
        edges.setMatrixAt(e++, M);
        if (i > filled) n++;
      });
      ghosts.count = n;
      edges.count = e;
      ghosts.instanceMatrix.needsUpdate = edges.instanceMatrix.needsUpdate = true;
      slots.forEach((_, i) => cups.setColorAt(i, C.copy(i === lit ? CUP_LIT : CUP)));
      if (cups.instanceColor) cups.instanceColor.needsUpdate = true;
    }

    /** The word is done: its spaces go, with the letters the page takes away. */
    function clearRow(): void {
      for (const s of slots) s.at.removeFromParent();
      slots = [];
      ghosts.count = edges.count = cups.count = bands.count = 0;
    }

    const play: EggScene = {
      scene,
      shape,
      // Bip, the nest and the word row in front, with room over their heads for the baby's hops.
      frame: () => ({ at: new T.Vector3(0, 1.68, 0.5), fit: [7.1, 5.15], rise: RISE }),
      update(_t, dt) {
        const t = show.tick(dt);
        now = t;
        B.update(t);
        director.tick(dt);
        place.update(dt, kit.camera);
        const calm = kit.calm();

        // The egg arrives with a bounce, and rocks about its foot.
        const born = clamp01((t - bornAt) / 0.4);
        egg.scale.setScalar(calm || born >= 1 ? 1 : Math.max(0.001, backOut(born)));
        const r = (t - rockAt) / rockFor;
        egg.rotation.z = r >= 0 && r < 1 && !calm ? Math.sin(r * Math.PI * 2 * Math.max(1, Math.round(rockFor * 5))) * rockBy * (1 - r * 0.6) : 0;
        crackNow += (crackTo - crackNow) * Math.min(1, dt * 9);
        crackGeo.setDrawRange(0, Math.round((crackAll / 6) * crackNow) * 6);
        shellMat.emissiveIntensity = golden ? 0.16 + (calm ? 0 : 0.08 * Math.sin(t * 3)) : 0;
        // The golden egg twinkles until it is tapped open.
        if (golden && !open && !calm && t - twinkleAt > 1.3) {
          twinkleAt = t;
          void bursts.sparkles(eggMid, { color: GOLDS, n: 8, size: 1.1 });
        }
        // A hatched baby bobs a little while it waits.
        if (open && baby && !director.playing && !calm) babyAt.position.y = babyY + Math.sin(t * 3) * 0.03;

        // The lit space rises; the next one's bright egg glows.
        let moved = false;
        slots.forEach((s, i) => {
          const to = i === lit ? 0.24 : 0;
          if (Math.abs(to - s.lift) > 0.001) {
            s.lift += (to - s.lift) * Math.min(1, dt * 14);
            s.at.position.y = s.y + s.lift;
            moved = true;
          }
        });
        if (moved) layGhosts();
        const n = slots[filled];
        next.visible = !!n && !open;
        if (n) {
          n.at.updateWorldMatrix(true, false);
          n.at.matrixWorld.decompose(P, Q, S);
          next.position.copy(P);
          next.quaternion.copy(Q);
          next.scale.set(n.w - 0.05 * n.h, n.h * 0.95, n.h * (ghostGeo.deep - 0.05));
          // It glows brighter and dimmer; it does not move, so the space stays easy to aim at.
          nextMat.color.lerpColors(NEXT_DIM, NEXT_BRIGHT, calm ? 0 : 0.5 + 0.5 * Math.sin(t * 5.2));
        }
      },
      setShadows: (on) => shadows(key, floor, [nestSpot], on),
      shown() {
        const things = [
          { name: 'Bip', box: new T.Box3(new T.Vector3(BIP_AT.x - 0.7, KNOLL, BIP_AT.z), new T.Vector3(BIP_AT.x + 0.7, KNOLL + 2.4, BIP_AT.z)) },
          { name: 'the egg', box: new T.Box3(new T.Vector3(NEST_AT.x - EGG_W / 2, KNOLL + 0.5, NEST_AT.z), new T.Vector3(NEST_AT.x + EGG_W / 2, eggTop.y, NEST_AT.z)) },
        ];
        if (slots.length) {
          const [first, last] = [slots[0], slots[slots.length - 1]];
          things.push({ name: 'the word row', box: new T.Box3(new T.Vector3(first.x - first.w / 2, 0, ROW_Z), new T.Vector3(last.x + last.w / 2, first.y + first.h / 2, ROW_Z)) });
        }
        return things;
      },

      newEgg(spaces, gold = false) {
        // A show still running ends here, and Bip's cheer with it: this is the next egg.
        director.close();
        B.stop();
        golden = gold;
        open = false;
        dropBaby();
        babyAt.rotation.y = 0;
        popCap(0, false);
        shellMat.color.set(gold ? GOLD : SHELL);
        crackNow = crackTo = 0;
        bornAt = now;
        rockAt = -9;
        rig.mood?.('happy');

        for (const s of slots) s.at.removeFromParent();
        const list = spaces.slice(0, MAX_SPACES);
        // The letters are as tall as the row's width allows, up to SIZE: a long word's are smaller.
        const wide = list.reduce((sum, s) => sum + s.wide, 0) + GAP * Math.max(0, list.length - 1);
        const h = Math.min(SIZE, ROW_W / Math.max(wide, 0.001));
        const k = h;
        let x = (-wide * h) / 2;
        slots = list.map((sp, i) => {
          const w = sp.wide * h;
          const at = new T.Object3D();
          const y = 0.1 + h / 2;
          at.position.set(x + w / 2, y, ROW_Z);
          // Leaning back a little, to face the viewer who looks down on the row.
          at.rotation.x = -RISE * 0.8;
          at.userData.size = h;
          row.add(at);
          M.compose(P.set(x + w / 2, 0, ROW_Z - h * 0.24), Q.identity(), S.set(w * 0.92, 1, h * 0.5));
          cups.setMatrixAt(i, M);
          const band = sp.group === undefined ? 0 : 1;
          M.compose(P.set(x + w / 2, 0, ROW_Z + h * 0.34), Q.identity(), S.set((w + GAP * k * 1.02) * band, band, band));
          bands.setMatrixAt(i, M);
          bands.setColorAt(i, C.set(TOGETHER[(sp.group ?? 0) % TOGETHER.length]));
          x += w + GAP * k;
          return { at, x: at.position.x, y, w, h, lift: 0 };
        });
        cups.count = bands.count = slots.length;
        cups.instanceMatrix.needsUpdate = bands.instanceMatrix.needsUpdate = true;
        if (bands.instanceColor) bands.instanceColor.needsUpdate = true;
        filled = 0;
        lit = -1;
        layGhosts();
      },
      space: (i) => slots[Math.max(0, Math.min(i, slots.length - 1))]?.at ?? row,
      setFilled(n) {
        filled = n;
        layGhosts();
      },
      landed(n, of) {
        crackTo = Math.max(crackTo, clamp01(n / Math.max(1, of)));
        rockAt = now;
        rockFor = 0.5;
        rockBy = 0.07 + 0.03 * crackTo;
      },
      setLit(i) {
        lit = i;
        layGhosts();
      },
      setMood: (m) => rig.mood?.(m),
      rock(s) {
        crackTo = 1;
        rockAt = now;
        rockFor = s;
        rockBy = 0.15;
      },
      hatch(id, o = {}) {
        putBaby(id);
        open = true;
        crackTo = 1;
        clearRow();
        const paper = golden ? GOLDS : o.superHatch ? RAINBOW : undefined;
        return director.play([
          cue(() => rig.mood?.('cheer')),
          // In close on the egg while it opens...
          together(
            pushIn(0.45, 0.84, focus),
            either(
              act(0.5, (p) => popCap(p, true)),
              act(0.3, (p) => popCap(p, false)),
            ),
            chain(
              shake(0.6),
              flourish(() => void bursts.stars(eggTop, { color: paper, n: golden || o.superHatch ? 30 : 18 })),
              flourish(() => void (slots.length && bursts.sparkles(rowMid, { size: 1.5 }))),
            ),
          ),
          either(
            act(0.5, (p) => rise(p, true)),
            act(0.3, (p) => rise(p, false)),
          ),
          either(act(0.55, peek), null),
          // ...then back out, so Bip's cheer is in the picture with the baby's hops.
          either(
            cue(() => void B.play('cheer')),
            null,
          ),
          together(
            pullBack(0.5),
            either(act(0.9, hops), null),
            either(
              flourish(() => void bursts.confetti(eggTop, { color: paper, n: golden || o.superHatch ? 50 : 30 })),
              flourish(() => void bursts.sparkles(eggMid, { color: paper })),
            ),
            flourish(() => void (golden && bursts.rain(eggMid))),
          ),
          cue(() => rig.mood?.('happy')),
        ]);
      },
      hatched(id) {
        director.close();
        putBaby(id);
        open = true;
        crackTo = crackNow = 1;
        clearRow();
        popCap(1, false);
        rise(1, false);
        babyAt.rotation.y = 0;
      },
      look: () => ({
        crack: crackGeo.drawRange.count / crackAll,
        cap: cap.visible,
        golden,
        baby: baby ? { out: baby.visible, up: babyAt.position.y - babyY, turn: babyAt.rotation.y } : null,
      }),
      dispose() {
        offTap();
        director.close();
        show.end();
        B.stop();
        dropBaby();
        place.dispose();
        disposeScene(scene);
      },
    };
    play.newEgg([]);
    bornAt = -9;
    return play;
  };
