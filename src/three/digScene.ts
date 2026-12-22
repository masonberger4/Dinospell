import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Worn } from '../outfits';
import { makeBursts } from './bursts';
import { Director, act, chain, cue, either, flourish, pullBack, pushIn, shake, skipOnTap, together, type Ending, type Step } from './director';
import { SHEET, fossil3d, type Fossil3D } from './fossil3d';
import { flat, prop } from './kit';
import { blockShape } from './letterShapes';
import { backOut, clamp01 } from './look';
import { bip, type Mood } from './models';
import { makePlace, type PlaceId } from './places';
import type { PlayKit, PlayScene } from './playHost';
import { mix, rng } from './scenery';
import { Actor, baseScene, blob, disposeScene, makeShow, shadows } from './show';

// Fossil dig in 3D (src/battle/DigShell.tsx is the page side). Bip stands in a dig pit in one
// of the places, in front of a wall of layered rock. The skeleton lies in the wall: a dark
// hollow shows where every bone will go, and the bones found so far stand out of the rock.
// A right answer's sand block flies from its button and thumps into the wall; when the game
// has counted the bones it won, they lock into the skeleton one after another, with dust, as
// the show between questions. A finished skeleton steps out of the wall and hops.
//
// The scene only draws. The page tells it what the game has done: `setFossil` for a dig,
// `thump` when a block lands, `setBones` as the wall fills, `celebrate` for the ending.

export interface DigScene extends PlayScene {
  /** The skeleton in the wall and how many of its pieces are found, with no show: a new dig, or 3D arriving late. */
  setFossil(id: string, bones: number): void;
  /** Where a right answer's block lands on the wall; its `userData.size` is the height of the block's face there. */
  target(): T.Object3D;
  /** A block has reached the wall: dust and a jolt. A super move's is bigger and golden. */
  thump(opts?: { super?: boolean }): void;
  /** The wall holds `n` pieces now: the new ones lock in as the show. Settles when it is over, however it ended. */
  setBones(n: number): Promise<Ending>;
  setMood(m: Mood): void;
  /** A super move: the wall shines until this is false again. */
  setShine(on: boolean): void;
  /** The ending's show: the finished skeleton comes out of the wall and hops, in gold when it is a golden one. */
  celebrate(gold: boolean): Promise<Ending>;
  /** The skeleton already out of the wall, with no show (3D arrived late). */
  finished(gold: boolean): void;
  /** How the wall is now, for the tests. */
  look(): { fossil: string; bones: number; locking: number; gold: boolean; out: number; hop: number; shine: boolean };
}

const BIP_AT = new T.Vector3(-2.8, 0, 0.7);
/** The wall: its middle, its width and height, and where its face is. */
const WALL_X = 0.8;
const WALL_W = 5.6;
const WALL_H = 3.55;
const FACE_Z = -0.55;
const WALL_DEEP = 1.7;
/** The skeleton's sheet on the wall: its width and the height of its middle. */
const SKEL_W = 4.95;
const UNIT = SKEL_W / SHEET[0];
const SKEL_Y = 1.86;
/** How far a finished skeleton comes out of the wall. */
const OUT = 0.38;
/** The height of a block's face as it reaches the wall. */
const BLOCK = 0.8;
const BONE = '#f7eedb';
const GOLD = '#ffd23f';
const GOLDS = ['#ffd43b', '#fff3bf', '#ffb000', '#ffffff'];
const BRIGHT = ['#ffc94d', '#ff7a59', '#7cffcb', '#ffffff', '#ffe066'];

/** The rock each place's wall is cut from, and what lies on top of it. */
const ROCK: Record<PlaceId, { rock: string; top: string }> = {
  meadow: { rock: '#a9784c', top: '#7fcf62' },
  beach: { rock: '#c79a5e', top: '#f3dc9c' },
  snow: { rock: '#8d8fa3', top: '#ffffff' },
  canyon: { rock: '#c0703f', top: '#e09a63' },
  cave: { rock: '#5d5898', top: '#7f79bd' },
};

function colored(geo: T.BufferGeometry, color: T.Color | string): T.BufferGeometry {
  const c = new T.Color(color);
  const n = geo.attributes.position.count;
  const colors = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) colors.set([c.r, c.g, c.b], i * 3);
  geo.setAttribute('color', new T.BufferAttribute(colors, 3));
  geo.deleteAttribute('uv');
  return geo.index ? geo.toNonIndexed() : geo;
}

const tinted = (color = '#ffffff') => {
  const m = prop(color);
  m.vertexColors = true;
  return m;
};

/**
 * The wall: a bank of rock in layers, each its own shade with a wavy edge, under a lip of the
 * place's own ground. Its face is flat, at z = 0, so the skeleton lies true on it; it stands
 * on the ground with its middle at x = 0.
 */
function wallGeometry(rock: string, top: string): T.BufferGeometry {
  const parts: T.BufferGeometry[] = [];
  const LAYERS = 6;
  const COLS = 10;
  const shades = [0.1, -0.06, 0.16, -0.1, 0.06, -0.02];
  const half = WALL_W / 2;
  /** The top edge of layer `k` at `x`: the layers wave, each its own way. */
  const edge = (k: number, x: number) => (k <= 0 ? 0 : k >= LAYERS ? WALL_H : (k / LAYERS) * WALL_H + 0.07 * Math.sin(x * 1.9 + k * 2.3) + 0.04 * Math.sin(x * 4.3 - k));
  /** The wall's side edges lean in a little toward the top, and wobble. */
  const side = (y: number, s: number) => s * (half - 0.16 * (y / WALL_H) + 0.06 * Math.sin(y * 3.1 + s));
  for (let k = 0; k < LAYERS; k++) {
    const shade = shades[k % shades.length];
    const c = new T.Color(shade >= 0 ? mix(rock, '#fff1d6', shade * 1.6) : mix(rock, '#2a1c2e', -shade * 1.6));
    const pos: number[] = [];
    const quad = (a: number[], b: number[], c2: number[], d: number[]) => pos.push(...a, ...b, ...c2, ...b, ...d, ...c2);
    for (let i = 0; i < COLS; i++) {
      const [u0, u1] = [i / COLS, (i + 1) / COLS];
      const at = (u: number, kk: number) => {
        const y = edge(kk, (u - 0.5) * WALL_W);
        return [side(y, -1) + (side(y, 1) - side(y, -1)) * u, y, 0];
      };
      quad(at(u0, k), at(u1, k), at(u0, k + 1), at(u1, k + 1));
    }
    // The bank's two ends, running back from the face.
    for (const s of [-1, 1]) {
      const [y0, y1] = [edge(k, s * half), edge(k + 1, s * half)];
      const [f0, f1] = [
        [side(y0, s), y0, 0],
        [side(y1, s), y1, 0],
      ];
      const [b0, b1] = [
        [side(y0, s) - s * 0.1, y0, -WALL_DEEP],
        [side(y1, s) - s * 0.1, y1, -WALL_DEEP],
      ];
      if (s > 0) quad(f0, b0, f1, b1);
      else quad(b0, f0, b1, f1);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    parts.push(colored(g, c));
  }
  // The lip of ground on top, a little proud of the face, and the ground running back from it.
  parts.push(colored(new T.BoxGeometry(WALL_W - 0.1, 0.2, WALL_DEEP + 0.22).translate(0, WALL_H + 0.1, -WALL_DEEP / 2 + 0.11), top));
  // Fallen rock at each foot of the wall, so its ends do not stand as bare corners.
  const r = rng(11);
  const lumps: [number, number, number, number][] = [
    [-half - 0.1, 0.42, 0.05, 0.62],
    [-half + 0.45, 0.2, 0.3, 0.34],
    [half + 0.12, 0.5, 0.02, 0.7],
    [half - 0.42, 0.22, 0.32, 0.36],
    [half + 0.52, 0.2, 0.36, 0.3],
  ];
  for (const [x, y, z, size] of lumps) {
    const lump = new T.IcosahedronGeometry(size, 0);
    lump.scale(1.15, 0.9 + r() * 0.3, 0.9).rotateY(r() * 6).translate(x, y, z);
    lump.computeVertexNormals();
    parts.push(colored(lump, mix(rock, '#2a1c2e', 0.1 + r() * 0.14)));
  }
  const one = mergeGeometries(parts, false)!;
  parts.forEach((g) => g.dispose());
  return one;
}

/** The pit's own things: the dug floor, heaps of sand, pegs with a rope, a bucket and a spade. */
function pitGeometry(ground: string): T.BufferGeometry {
  const parts: T.BufferGeometry[] = [];
  const dug = mix(ground, '#7a5a3c', 0.4);
  const heap = mix(ground, '#b88a52', 0.5);
  // The floor: a patch of turned earth, just over the ground.
  parts.push(colored(new T.CircleGeometry(1, 22).rotateX(-Math.PI / 2).scale(4.5, 1, 1.75).translate(0.2, 0.012, 0.75), dug));
  const mound = (x: number, z: number, size: number, tall = 0.5) => {
    const g = new T.SphereGeometry(size, 7, 3, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, tall, 0.8).translate(x, 0, z);
    parts.push(colored(g, heap));
  };
  mound(4.0, -0.2, 0.5);
  mound(3.55, 0.75, 0.55, 0.6);
  mound(-4.0, -0.4, 0.45, 0.55);
  // Pegs along the front, joined by a rope.
  const wood = '#9a6a3a';
  const pegs: [number, number][] = [
    [-3.9, 1.55],
    [-1.3, 2.25],
    [1.7, 2.25],
    [4.2, 1.55],
  ];
  for (const [x, z] of pegs) parts.push(colored(new T.BoxGeometry(0.11, 0.46, 0.11).translate(x, 0.23, z), wood));
  pegs.slice(1).forEach(([x, z], i) => {
    const [x0, z0] = pegs[i];
    const len = Math.hypot(x - x0, z - z0);
    const rope = new T.BoxGeometry(len, 0.035, 0.035).rotateY(-Math.atan2(z - z0, x - x0)).translate((x + x0) / 2, 0.36, (z + z0) / 2);
    parts.push(colored(rope, '#f3ead2'));
  });
  // A bucket and a spade stuck in a heap, on the side away from Bip.
  parts.push(colored(new T.CylinderGeometry(0.24, 0.18, 0.36, 9).translate(3.25, 0.18, 1.35), '#5d8fb3'));
  parts.push(colored(new T.TorusGeometry(0.24, 0.022, 4, 9, Math.PI).translate(3.25, 0.36, 1.35), '#3f5f78'));
  const lean = new T.Matrix4().makeRotationZ(-0.26);
  parts.push(colored(new T.CylinderGeometry(0.035, 0.035, 1.25, 5).translate(0, 0.9, 0).applyMatrix4(lean).translate(3.55, 0.2, 0.75), wood));
  parts.push(colored(new T.BoxGeometry(0.3, 0.34, 0.05).translate(0, 0.2, 0).applyMatrix4(lean).translate(3.55, 0.2, 0.75), '#9aa7ad'));
  const one = mergeGeometries(parts, false)!;
  parts.forEach((g) => g.dispose());
  return one;
}

export const digScene =
  (opts: { place?: PlaceId; worn?: Worn; fossil?: string; bones?: number } = {}) =>
  (kit: PlayKit): DigScene => {
    const { scene, key, floor } = baseScene();
    // On a phone held sideways the answers stand to the right of the scene: keep that ground empty too.
    const sideways = typeof matchMedia === 'function' && matchMedia('(orientation: landscape) and (max-height: 540px)').matches;
    const placeId = opts.place ?? 'canyon';
    const place = makePlace(scene, placeId, sideways ? { clear: { x: 12.5 } } : {});
    const show = makeShow(scene, kit.camera);
    const director = new Director(kit.rig, { calm: kit.calm });
    const bursts = makeBursts(show, kit.camera, { calm: kit.calm });
    const offTap = skipOnTap(kit.root, director);
    const { rock, top } = ROCK[placeId] ?? ROCK.canyon;
    const dustColor = mix(rock, '#fff1d6', 0.55);

    const pit = new T.Mesh(pitGeometry(place.look.ground), tinted());
    pit.receiveShadow = true;
    scene.add(pit);

    // The wall and what is in it move together when a block thumps into it.
    const wall = new T.Group();
    wall.position.set(WALL_X, 0, FACE_Z);
    scene.add(wall);
    const rockMat = tinted();
    rockMat.emissive.set('#ffc94d');
    rockMat.emissiveIntensity = 0;
    const face = new T.Mesh(wallGeometry(rock, top), rockMat);
    face.castShadow = true;
    wall.add(face);
    const wallSpot = blob(1);
    wallSpot.scale.set(WALL_W + 1.4, 2.4, 1);
    wallSpot.position.set(WALL_X, 0.03, FACE_Z + 0.25);
    scene.add(wallSpot);

    // The skeleton's sheet on the wall. The hollows lie on the face; the bones stand out of
    // it, and come farther out when the skeleton is finished.
    const sheet = new T.Group();
    sheet.position.set(0, SKEL_Y, 0);
    sheet.scale.setScalar(UNIT);
    wall.add(sheet);
    const hollowMat = flat(mix(rock, '#1d1226', 0.62));
    const boneMat = tinted(BONE);
    boneMat.emissive.set('#ffb000');
    boneMat.emissiveIntensity = 0;
    const hollows = new T.Mesh(new T.BufferGeometry(), hollowMat);
    hollows.position.z = 0.012 / UNIT;
    const bones = new T.Group();
    bones.position.z = 0.02 / UNIT;
    const found = new T.Mesh(new T.BufferGeometry(), boneMat);
    bones.add(found);
    sheet.add(hollows, bones);

    // Bip, turned a little toward the viewer. His shadow is a soft spot: drawing him twice for
    // a true one would cost as much as the rest of the scene together.
    const rig = bip(opts.worn);
    rig.root.scale.setScalar(0.82);
    rig.root.traverse((o) => (o.castShadow = false));
    scene.add(rig.root);
    const B = new Actor(rig, BIP_AT, Math.PI - 0.5, new T.Vector3(1, 0, 0));
    const bipSpot = blob(2.4);
    bipSpot.position.set(BIP_AT.x, 0.03, BIP_AT.z);
    scene.add(bipSpot);

    let fossil: Fossil3D | null = null;
    /** Pieces lying in the wall for good, and pieces on their way in. */
    let settled = 0;
    let locking: T.Mesh[] = [];
    let gold = false;
    let done = false;
    let shine = false;
    let now = 0;
    let joltAt = -9;
    let joltBy = 0;
    let twinkleAt = 0;
    /** How far out of the wall the skeleton is (0 to 1), and how high in its hop. */
    let out = 0;
    let hop = 0;

    const aim = new T.Object3D();
    aim.userData.size = BLOCK;
    wall.add(aim);
    const P = new T.Vector3();
    const skelMid = new T.Vector3(WALL_X, SKEL_Y, FACE_Z + 0.3);

    /** Where piece `i` is in the world. */
    function pieceAt(i: number, into = new T.Vector3()): T.Vector3 {
      const p = fossil?.pieces[Math.max(0, Math.min(i, (fossil?.pieces.length ?? 1) - 1))];
      return into.set(WALL_X + (p?.at.x ?? 0) * UNIT, SKEL_Y + (p?.at.y ?? 0) * UNIT, FACE_Z + 0.25);
    }

    function draw(): void {
      if (!fossil) return;
      found.geometry.setDrawRange(0, settled > 0 ? fossil.ends[settled - 1] : 0);
      // The next block is aimed at the next piece still to find.
      pieceAt(Math.min(settled + locking.length, fossil.pieces.length - 1), P);
      aim.position.set(P.x - WALL_X, P.y, 0.3);
    }

    function dropLocking(): void {
      for (const m of locking) m.removeFromParent();
      locking = [];
    }

    /** The skeleton's color: bone, or gold for a golden one. */
    function paint(): void {
      boneMat.color.set(gold && done ? GOLD : BONE);
    }

    /** Piece `m` from out in front of the wall (0) to locked in its hollow (1). */
    function lock(m: T.Mesh, home: T.Vector3, p: number, lively: boolean): void {
      m.visible = p > 0;
      const fall = lively ? p * p : p;
      m.position.set(home.x, home.y + (lively ? Math.sin(Math.PI * p) * 7 : 0), (1 - fall) * (0.75 / UNIT));
      m.rotation.z = lively ? (1 - fall) * 0.7 : 0;
      m.scale.setScalar(lively ? 0.3 + 0.7 * Math.min(1, p * 2.2) + 0.25 * Math.sin(Math.PI * clamp01(p * 1.1)) : 1);
      if (p >= 1) m.rotation.z = 0;
    }

    function setOut(k: number, lively: boolean): void {
      out = lively ? backOut(k) : k;
    }
    /** Two hops on the spot. */
    function hops(p: number): void {
      hop = p >= 1 ? 0 : Math.sin(Math.PI * ((p * 2) % 1));
    }

    const play: DigScene = {
      scene,
      shape: blockShape(),
      // Bip and the wall, with room over their heads for his cheer and the skeleton's hops. Bip
      // stands nearer than the wall, so he is a little bigger than his place on the ground says.
      frame: () => ({ at: new T.Vector3(0, 1.95, 0), fit: [7.9, 4.4], rise: 0.17 }),
      update(_t, dt) {
        const t = show.tick(dt);
        now = t;
        B.update(t);
        director.tick(dt);
        place.update(dt, kit.camera);
        const calm = kit.calm();

        // A thump knocks the wall back a little and it springs home.
        const j = (t - joltAt) / 0.32;
        wall.position.z = FACE_Z - (j >= 0 && j < 1 && !calm ? Math.sin(Math.PI * j) * (1 - j) * joltBy : 0);
        rockMat.emissiveIntensity = shine ? 0.22 + (calm ? 0 : 0.08 * Math.sin(t * 6)) : 0;

        // A finished skeleton stands out of the wall, glowing, and bobs a little while it waits.
        const bob = done && !director.playing && !calm ? Math.sin(t * 2.6) * 0.02 : 0;
        bones.position.set(0, (hop * 0.42 + bob) / UNIT, (0.02 + out * OUT) / UNIT);
        bones.scale.setScalar(1 + 0.06 * out);
        boneMat.emissiveIntensity = done ? (gold ? 0.3 : 0.14) + (calm ? 0 : 0.07 * Math.sin(t * 3)) : shine ? 0.2 : 0;

        // Now and then the next hollow twinkles: something is in there.
        if (fossil && !done && !calm && !director.playing && settled + locking.length < fossil.pieces.length && t - twinkleAt > 3.2) {
          twinkleAt = t;
          void bursts.sparkles(pieceAt(settled, P), { n: 4, size: 0.7 });
        }
      },
      setShadows: (on) => shadows(key, floor, [wallSpot], on),
      shown() {
        const [w, h] = [SKEL_W / 2, (SHEET[1] * UNIT) / 2];
        return [
          { name: 'Bip', box: new T.Box3(new T.Vector3(BIP_AT.x - 0.7, 0, BIP_AT.z), new T.Vector3(BIP_AT.x + 0.7, 2.4, BIP_AT.z)) },
          { name: 'the skeleton', box: new T.Box3(new T.Vector3(WALL_X - w, SKEL_Y - h, FACE_Z), new T.Vector3(WALL_X + w, SKEL_Y + h, FACE_Z)) },
        ];
      },

      setFossil(id, n) {
        director.close();
        B.stop();
        dropLocking();
        if (fossil?.id !== id) {
          // The skeleton owns its shapes; before the first one the meshes hold empty ones of their own.
          if (fossil) fossil.dispose();
          else for (const m of [found, hollows]) m.geometry.dispose();
          fossil = fossil3d(id);
          found.geometry = fossil.whole;
          hollows.geometry = fossil.hollows;
        }
        settled = Math.max(0, Math.min(n, fossil.pieces.length));
        done = false;
        gold = false;
        out = hop = 0;
        paint();
        draw();
      },
      target: () => aim,
      thump(o = {}) {
        joltAt = now;
        joltBy = o.super ? 0.16 : 0.09;
        aim.getWorldPosition(P);
        void bursts.dust(P, { n: o.super ? 12 : 8, size: 0.9, color: dustColor });
        if (o.super) void bursts.stars(P, { color: GOLDS, n: 16, size: 0.8 });
        kit.rig.shake(o.super ? 0.5 : 0.25);
      },
      setBones(n) {
        if (!fossil) return Promise.resolve('closed');
        const to = Math.max(0, Math.min(n, fossil.pieces.length));
        // A show still running ends here: its pieces are in the wall.
        director.close();
        if (to <= settled) {
          settled = to;
          draw();
          return Promise.resolve('closed');
        }
        const from = settled;
        const fresh = fossil.pieces.slice(from, to).map((piece, k) => ({ piece, i: from + k }));
        const real = fresh.filter((f) => !f.piece.empty);
        const meshes = real.map((f) => {
          const m = new T.Mesh(f.piece.geometry, boneMat);
          m.visible = false;
          bones.add(m);
          return m;
        });
        locking = meshes;
        draw();
        const focus = real.length ? pieceAt(real[Math.floor(real.length / 2)].i) : skelMid.clone();
        // Each piece drops into its hollow in turn; many at once come quicker, so the show stays short.
        const each = Math.min(0.42, 1.5 / Math.max(1, real.length));
        const drops: Step[] = real.flatMap((f, k) => [
          either(
            act(each, (p) => lock(meshes[k], f.piece.at, p, true)),
            act(0.12, (p) => lock(meshes[k], f.piece.at, p, false)),
          ),
          flourish(() => void bursts.dust(pieceAt(f.i), { n: 6, size: 0.6, color: dustColor })),
          shake(0.3),
        ]);
        return director.play([
          cue(() => rig.mood?.('cheer')),
          together(pushIn(0.4, 0.82, focus), chain(...drops)),
          // They are part of the wall now.
          cue(() => {
            dropLocking();
            settled = to;
            draw();
          }),
          flourish(() => void bursts.sparkles(focus, { n: 8, size: 1.1 })),
          either(
            cue(() => void B.play('hops')),
            null,
          ),
          pullBack(0.45),
          cue(() => rig.mood?.('happy')),
        ]);
      },
      setMood: (m) => rig.mood?.(m),
      setShine(on) {
        shine = on;
      },
      celebrate(golden) {
        if (!fossil) return Promise.resolve('closed');
        director.close();
        dropLocking();
        settled = fossil.pieces.length;
        gold = golden;
        done = true;
        draw();
        const paper = golden ? GOLDS : BRIGHT;
        return director.play([
          cue(() => {
            paint();
            rig.mood?.('cheer');
          }),
          together(
            pushIn(0.5, 0.84, skelMid),
            either(
              act(0.5, (p) => setOut(p, true)),
              act(0.3, (p) => setOut(p, false)),
            ),
            chain(
              shake(0.6),
              flourish(() => void bursts.dust(skelMid, { n: 12, size: 1.6, color: dustColor })),
              flourish(() => void bursts.stars(skelMid, { color: paper, n: 30, size: 1.3 })),
            ),
          ),
          either(act(0.9, hops), null),
          either(
            cue(() => void B.play('cheer')),
            null,
          ),
          together(
            pullBack(0.5),
            either(
              flourish(() => void bursts.confetti(skelMid, { color: paper, n: 40 })),
              flourish(() => void bursts.sparkles(skelMid, { color: paper })),
            ),
            flourish(() => void (golden && bursts.rain(skelMid))),
          ),
          cue(() => rig.mood?.('happy')),
        ]);
      },
      finished(golden) {
        if (!fossil) return;
        director.close();
        dropLocking();
        settled = fossil.pieces.length;
        gold = golden;
        done = true;
        out = 1;
        hop = 0;
        paint();
        draw();
      },
      look: () => ({ fossil: fossil?.id ?? '', bones: settled, locking: locking.length, gold: gold && done, out, hop, shine }),
      dispose() {
        offTap();
        director.close();
        show.end();
        B.stop();
        dropLocking();
        // The scene's meshes share the skeleton's shapes; the skeleton lets its own pieces go.
        fossil?.dispose();
        place.dispose();
        disposeScene(scene);
      },
    };
    play.setFossil(opts.fossil ?? 'trex', opts.bones ?? 0);
    return play;
  };

/** What the scene's own things cost to draw, for the tests: the wall and the pit. */
export const digParts = () => ({ wall: wallGeometry('#c0703f', '#e09a63'), pit: pitGeometry('#eab07e') });
