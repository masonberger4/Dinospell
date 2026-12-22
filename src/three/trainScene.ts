import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Worn } from '../outfits';
import { makeBursts } from './bursts';
import { Director, act, chain, cue, either, flourish, hold, pullBack, pushIn, shake, skipOnTap, together, type Ending } from './director';
import { flat, prop } from './kit';
import { crateShape } from './letterShapes';
import { clamp01, out3 } from './look';
import { bip, type Mood } from './models';
import { makePlace, type PlaceId } from './places';
import type { PlayKit, PlayScene } from './playHost';
import { mix } from './scenery';
import { Actor, baseScene, blob, disposeScene, makeShow, shadows } from './show';

// Letter train in 3D (src/train/TrainShell.tsx is the page side). A little steam engine with
// Bip in its cab stands on a track that runs through one of the places, with an empty flatcar
// behind it for each piece of the word. A right letter crate flies from its button onto the
// next car and stays there. A full word gets the show: the engine whistles a cloud of steam
// and the train pulls away to the left with its letters, and the next train rolls in from
// the right.
//
// The scene only draws. The page tells it what the game has done: `newTrain` for a question,
// `setFilled`, `landed` and `setLit` as the word is built and read out, `setGold` for a super
// train, `leave` for the ending and `station` for the end of the round.

/** One flatcar. */
export interface TrainCar {
  /** Its crate's width as a part of the crate's height: a letter team's car is longer. */
  wide: number;
  /** Letters that go together share a number, 0 to 2: their cars get a beam of one color. */
  group?: number;
}

export interface TrainScene extends PlayScene {
  /** A fresh train rolls in: the engine and an empty car for each piece of the word. */
  newTrain(cars: TrainCar[]): void;
  /**
   * Where the crate for car `i` lands. Its `userData.size` is the height of the crate's face
   * there, and `userData.room` the widest the crate may be.
   */
  slot(i: number): T.Object3D;
  /** How many cars are loaded: the next one is marked. */
  setFilled(n: number): void;
  /** The crate for car `i` has landed: the car dips under it. */
  landed(i: number): void;
  /** The car lit while its sound is read out; -1 for none. */
  setLit(i: number): void;
  setMood(m: Mood): void;
  /** A super train: the engine and the cars turn gold. */
  setGold(on: boolean): void;
  /** The show: the train whistles and pulls away. Settles when it is over, however it ended. */
  leave(): Promise<Ending>;
  /** The round is over: the engine stands alone at the last stop and Bip cheers. */
  station(): void;
  /** How the train is now, for the tests. */
  look(): { cars: number; filled: number; lit: number; gold: boolean; gone: boolean; at: number; puffs: number };
}

// ---- sizes, in world units. The train runs along x and leaves toward -x.
/** The engine is modelled 2.1 long and drawn this much bigger, so it and its driver are easy to see on a phone. */
const BIG = 1;
const MODEL = 2.1;
/** The engine, buffer to buffer. */
const ENGINE = MODEL * BIG;
/** The coupling between the engine and the first car. */
const LINK = 0.14;
/** The longest a train may be, so it fits the picture with a little room at each end. */
const TRAIN = 8;
/** The tallest a crate on a car may be: a long word's are smaller. */
const SIZE = 1.35;
/** A car is this much longer than its crate, and this far from the next, as parts of the crate's height. */
const PAD = 0.08;
const GAP = 0.08;
/** The top of the rails, the wheels that roll on them, and the deck of a car. */
const RAIL = 0.2;
const WHEEL = 0.2;
const DECK = 0.5;
const DECK_H = 0.18;
const DECK_D = 0.95;
const DECK_TOP = DECK + DECK_H;
/** The rails are this far to each side of the middle of the track. */
const GAUGE = 0.42;
/** The floor of the engine's cab as it is modelled, and how big Bip is as he stands on it. */
const CAB = 0.7;
const BIP = 0.66 * BIG;
/** Where in the model things are, from its middle: the cab, and the top of the chimney. */
const CAB_X = 0.58;
const CHIMNEY = new T.Vector3(-0.7, 2.06, 0);
/** How far off a new train starts, and how far a leaving one goes. */
const FROM = 15;
const AWAY = 24;
/** How far the plow reaches in front of the engine. */
const PLOW = 0.2;
const MAX_CARS = 8;
const MAX_PUFFS = 10;

const SLATE = '#3d4a5c';
const STEEL = '#6b7a8f';
const CORAL = '#ff6b6b';
const SUN = '#ffc94d';
const TEAL = '#2bb5b5';
const GOLD = '#ffd43b';
/** The beams of cars whose letters go together: the flat game's three colors. */
const TOGETHER = ['#ff7a59', '#5b4ba8', '#2f9e44'];
const GOLDS = ['#ffd43b', '#fff3bf', '#ffb000', '#ffffff'];

function colored(geo: T.BufferGeometry, color: T.Color | string): T.BufferGeometry {
  const one = geo.index ? geo.toNonIndexed() : geo;
  if (one !== geo) geo.dispose();
  const c = new T.Color(color);
  const n = one.attributes.position.count;
  const colors = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) colors.set([c.r, c.g, c.b], i * 3);
  one.setAttribute('color', new T.BufferAttribute(colors, 3));
  one.deleteAttribute('uv');
  return one;
}

function merge(parts: T.BufferGeometry[]): T.BufferGeometry {
  const one = mergeGeometries(parts, false)!;
  parts.forEach((g) => g.dispose());
  return one;
}

const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: string) => colored(new T.BoxGeometry(w, h, d).translate(x, y, z), color);
/** A cylinder lying along the track. */
const barrel = (r: number, len: number, x: number, y: number, color: string, sides = 14) => colored(new T.CylinderGeometry(r, r, len, sides).rotateZ(Math.PI / 2).translate(x, y, 0), color);

/** The engine without its wheels or its driver: its front is at -x. */
function engineGeometry(): T.BufferGeometry {
  const boilerY = CAB + 0.42;
  const wall = '#e85555';
  return merge([
    // The frame it is built on, the buffers and the plow at the front.
    box(MODEL - 0.1, 0.2, 0.9, 0, CAB - 0.1, 0, SLATE),
    box(0.1, 0.16, 0.7, MODEL / 2 - 0.02, CAB - 0.12, 0, STEEL),
    colored(new T.BoxGeometry(0.3, 0.34, 0.86).rotateZ(-0.6).translate(-MODEL / 2 - 0.02, 0.42, 0), SUN),
    // The boiler with its two bands, its door and its lamp.
    barrel(0.42, 1.1, -0.42, boilerY, CORAL, 16),
    barrel(0.445, 0.07, -0.72, boilerY, SUN),
    barrel(0.445, 0.07, -0.2, boilerY, SUN),
    barrel(0.34, 0.06, -0.99, boilerY, SLATE),
    colored(new T.SphereGeometry(0.11, 8, 5).translate(-1.0, boilerY + 0.36, 0), '#fff3bf'),
    // The chimney and the dome.
    colored(new T.CylinderGeometry(0.19, 0.12, 0.5, 12).translate(CHIMNEY.x, CHIMNEY.y - 0.31, 0), SLATE),
    colored(new T.CylinderGeometry(0.22, 0.22, 0.07, 12).translate(CHIMNEY.x, CHIMNEY.y - 0.04, 0), SUN),
    colored(new T.SphereGeometry(0.18, 8, 5).scale(1, 0.85, 1).translate(-0.2, boilerY + 0.4, 0), SUN),
    // The open cab: a wall toward the boiler, low sides and a low back, so Bip shows.
    box(0.08, 0.78, 0.9, 0.14, CAB + 0.39, 0, wall),
    box(0.84, 0.4, 0.07, CAB_X, CAB + 0.2, 0.415, CORAL),
    box(0.84, 0.4, 0.07, CAB_X, CAB + 0.2, -0.415, wall),
    box(0.07, 0.4, 0.9, MODEL / 2 - 0.085, CAB + 0.2, 0, wall),
    box(0.92, 0.06, 0.1, CAB_X, CAB + 0.42, 0.415, SUN),
  ]);
}

/** A wheel one unit across its radius, seen from the near side, with a bar across it that shows it turning. */
function wheelGeometry(): T.BufferGeometry {
  return merge([
    colored(new T.CylinderGeometry(1, 1, 0.5, 10).rotateX(Math.PI / 2), '#334c55'),
    colored(new T.BoxGeometry(1.5, 0.3, 0.1).translate(0, 0, 0.26), SUN),
    colored(new T.CylinderGeometry(0.34, 0.34, 0.14, 6).rotateX(Math.PI / 2).translate(0, 0, 0.28), '#fff3bf'),
  ]);
}

/** The track: a low bed of stones, the ties across it and the two rails, far past both edges of the picture. */
function trackGeometry(ground: string): T.BufferGeometry {
  const bed = mix(mix(ground, '#8d96a0', 0.55), '#ffffff', 0.08);
  const parts = [colored(new T.BoxGeometry(80, 0.08, 1.7).translate(0, 0.04, 0), bed)];
  for (let x = -13.6; x <= 13.61; x += 0.8) parts.push(box(0.26, 0.06, 1.2, x, 0.11, 0, '#8a5a34'));
  for (const z of [-GAUGE, GAUGE]) parts.push(box(80, 0.07, 0.07, 0, RAIL - 0.035, z, '#4a5568'));
  return merge(parts);
}

const tinted = (color = '#ffffff') => {
  const m = prop(color);
  m.vertexColors = true;
  return m;
};

interface Car {
  /** Where its crate goes: the middle of the crate's face. */
  at: T.Object3D;
  /** Its middle along the train, its length, and its crate's height. */
  x: number;
  len: number;
  size: number;
  y: number;
  group?: number;
  /** How far it is lifted (its sound is being read) and when its crate landed. */
  lift: number;
  dipAt: number;
}

interface Puff {
  at: T.Vector3;
  born: number;
  life: number;
  size: number;
  drift: number;
}

export const trainScene =
  (opts: { place?: PlaceId; worn?: Worn } = {}) =>
  (kit: PlayKit): TrainScene => {
    const { scene, key, floor } = baseScene();
    // The track needs a clear way across the whole place, and room in front for the letters.
    const place = makePlace(scene, opts.place ?? 'meadow', { clear: { x: 13, back: -1.5 } });
    const show = makeShow(scene, kit.camera);
    const director = new Director(kit.rig, { calm: kit.calm });
    const bursts = makeBursts(show, kit.camera, { calm: kit.calm });
    const offTap = skipOnTap(kit.root, director);
    const shape = crateShape();

    const track = new T.Mesh(trackGeometry(place.look.ground), tinted());
    track.receiveShadow = true;
    scene.add(track);

    // Everything that rolls: the engine, the cars and their wheels. `train.position.x` is how far it is from its stop.
    const train = new T.Group();
    scene.add(train);
    const body = tinted();
    body.emissive.set('#ffb000');
    body.emissiveIntensity = 0;
    const engine = new T.Mesh(engineGeometry(), body);
    engine.castShadow = true;
    engine.scale.setScalar(BIG);
    train.add(engine);
    const decks = new T.InstancedMesh(new T.BoxGeometry(1, DECK_H, DECK_D).translate(0, DECK + DECK_H / 2, 0), prop('#ffffff'), MAX_CARS);
    decks.castShadow = true;
    const beams = new T.InstancedMesh(new T.BoxGeometry(1, 0.09, 0.06).translate(0, DECK_TOP - 0.045, DECK_D / 2 + 0.02), prop('#ffffff'), MAX_CARS);
    const links = new T.InstancedMesh(new T.BoxGeometry(1, 0.08, 0.12).translate(0, DECK + 0.07, 0), prop(SLATE), MAX_CARS);
    const wheels = new T.InstancedMesh(wheelGeometry(), tinted(), 3 + MAX_CARS * 2);
    // The space for the next crate: a bright block that glows brighter and dimmer but does not move.
    const nextMat = flat(SUN);
    const NEXT_DIM = new T.Color(SUN);
    const NEXT_BRIGHT = new T.Color('#fff0b8');
    const next = new T.Mesh(new T.BoxGeometry(1, 1, 1), nextMat);
    next.visible = false;
    for (const m of [decks, beams, links, wheels]) {
      m.count = 0;
      m.frustumCulled = false;
      m.instanceMatrix.setUsage(T.DynamicDrawUsage);
    }
    train.add(decks, beams, links, wheels, next);
    // A soft shadow under the whole train, for when real shadows are off.
    const spot = blob(1);
    spot.position.y = 0.09;
    train.add(spot);

    // Bip drives, turned a little toward the viewer. He has no shadow of his own: he stands in
    // the engine, and drawing him twice for a true one would cost as much as the train.
    const rig = bip(opts.worn);
    rig.root.scale.setScalar(BIP);
    rig.root.traverse((o) => (o.castShadow = false));
    scene.add(rig.root);
    const bipAt = new T.Vector3(0, CAB * BIG, 0);
    const B = new Actor(rig, bipAt, 0.45, new T.Vector3(-1, 0, 0));

    // Steam: round white puffs that rise from the chimney and stay behind as the train goes.
    const steam = new T.InstancedMesh(new T.SphereGeometry(1, 8, 6), prop('#ffffff'), MAX_PUFFS);
    steam.count = 0;
    steam.frustumCulled = false;
    steam.instanceMatrix.setUsage(T.DynamicDrawUsage);
    scene.add(steam);
    let puffs: Puff[] = [];

    let cars: Car[] = [];
    let engineX = 0;
    let filled = 0;
    let lit = -1;
    let gold = false;
    let gone = false;
    let now = 0;
    let arriveAt = -9;
    let puffAt = 0;
    let rolled = NaN;
    /** The cars' boxes must be laid again this frame. */
    let dirty = true;

    const M = new T.Matrix4();
    const Q = new T.Quaternion();
    const P = new T.Vector3();
    const S = new T.Vector3();
    const C = new T.Color();
    const Z = new T.Vector3(0, 0, 1);
    const DECK_COLOR = new T.Color(STEEL);
    const BEAM_COLOR = new T.Color(TEAL);
    const LIT_COLOR = new T.Color(SUN);
    const GOLD_COLOR = new T.Color(GOLD);
    const focus = new T.Vector3(0, 1.5, 0);
    const over = new T.Vector3();

    /** The wheels of the engine and of each car, as [x, radius]. */
    function wheelSpots(): [number, number][] {
      const list: [number, number][] = [
        [engineX - 0.72 * BIG, 0.19 * BIG],
        [engineX - 0.06 * BIG, 0.3 * BIG],
        [engineX + 0.62 * BIG, 0.3 * BIG],
      ];
      for (const c of cars) {
        const r = Math.min(WHEEL, c.len * 0.2);
        const inset = Math.min(c.len / 2 - r - 0.02, c.len * 0.3);
        list.push([c.x - inset, r], [c.x + inset, r]);
      }
      return list;
    }

    /** Turn the wheels to match how far the train has rolled. */
    function roll(): void {
      const x = train.position.x;
      if (x === rolled && !dirty) return;
      rolled = x;
      const spots = wheelSpots();
      spots.forEach(([wx, r], i) => {
        Q.setFromAxisAngle(Z, -x / r);
        M.compose(P.set(wx, RAIL + r, GAUGE + 0.03), Q, S.set(r, r, 0.2));
        wheels.setMatrixAt(i, M);
      });
      wheels.count = spots.length;
      wheels.instanceMatrix.needsUpdate = true;
    }

    /** Lay the cars: each deck, its beam, its coupling, and where its crate stands. */
    function lay(): void {
      Q.identity();
      cars.forEach((c, i) => {
        // A car dips as its crate lands, and rises while its sound is read out.
        const p = clamp01((now - c.dipAt) / 0.32);
        const dip = p < 1 && !kit.calm() ? -0.07 * Math.sin(Math.PI * p) * (1 - p) : 0;
        const y = c.lift + dip;
        c.at.position.y = c.y + y;
        M.compose(P.set(c.x, y, 0), Q, S.set(c.len, 1, 1));
        decks.setMatrixAt(i, M);
        decks.setColorAt(i, C.copy(i === lit ? LIT_COLOR : gold ? GOLD_COLOR : DECK_COLOR));
        beams.setMatrixAt(i, M);
        beams.setColorAt(i, gold ? C.set('#fff3bf') : c.group === undefined ? C.copy(BEAM_COLOR) : C.set(TOGETHER[c.group % TOGETHER.length]));
        const link = i === 0 ? LINK : GAP * c.size;
        M.compose(P.set(c.x - c.len / 2 - link / 2, 0, 0), Q, S.set(link + 0.06, 1, 1));
        links.setMatrixAt(i, M);
      });
      decks.count = beams.count = links.count = cars.length;
      for (const m of [decks, beams, links]) m.instanceMatrix.needsUpdate = true;
      for (const m of [decks, beams]) if (m.instanceColor) m.instanceColor.needsUpdate = true;
      const n = cars[filled];
      next.visible = !!n && !gone;
      if (n) {
        next.position.set(n.x, n.at.position.y, 0);
        next.scale.set(Math.min(n.len - PAD * n.size, n.size) * 0.9, n.size * 0.9, shape.deep * n.size * 0.9);
      }
      dirty = false;
    }

    function puff(size: number, life: number): void {
      if (kit.calm() || gone) return;
      if (puffs.length >= MAX_PUFFS) puffs.shift();
      const at = new T.Vector3(train.position.x + engineX + CHIMNEY.x * BIG, CHIMNEY.y * BIG + 0.05, 0);
      puffs.push({ at, born: now, life, size, drift: 0.25 + 0.3 * Math.random() });
    }

    function steamUp(dt: number): void {
      puffs = puffs.filter((p) => now - p.born < p.life);
      Q.identity();
      puffs.forEach((p, i) => {
        const k = (now - p.born) / p.life;
        p.at.y += dt * (1.5 - k);
        p.at.x += dt * p.drift;
        // It swells as it rises, then thins away to nothing.
        const s = p.size * (0.45 + 0.9 * out3(k)) * (1 - clamp01((k - 0.6) / 0.4));
        M.compose(p.at, Q, S.setScalar(Math.max(0.0001, s)));
        steam.setMatrixAt(i, M);
      });
      steam.count = puffs.length;
      steam.instanceMatrix.needsUpdate = true;
    }

    /** The train `p` of the way through pulling out: it rocks back, then gathers speed. */
    function pullOut(p: number): void {
      const back = Math.sin(Math.PI * clamp01(p / 0.22)) * 0.16;
      const go = clamp01((p - 0.16) / 0.84);
      train.position.x = back - AWAY * go * go;
      if (p >= 1) {
        gone = true;
        train.visible = false;
        next.visible = false;
      }
    }

    const play: TrainScene = {
      scene,
      shape,
      // The whole train from plow to last car, with room over Bip's head for the steam. What is
      // nearer than the middle of the track looks a little bigger, so the fit is wider than the train.
      frame: () => ({ at: new T.Vector3(0, 1.5, 0), fit: [TRAIN + 1.2, 3.9], rise: 0.2 }),
      update(_t, dt) {
        const t = show.tick(dt);
        now = t;
        director.tick(dt);
        place.update(dt, kit.camera);
        const calm = kit.calm();

        // A new train rolls in from the right and slows to its stop.
        if (!director.playing && !gone) {
          const a = clamp01((t - arriveAt) / 0.9);
          train.position.x = calm || a >= 1 ? 0 : FROM * (1 - out3(a));
        }
        // The engine chuffs: it bobs a little, and so does its driver.
        const bob = calm || gone ? 0 : Math.sin(t * 9) * 0.012;
        engine.position.set(engineX, bob, 0);
        bipAt.set(train.position.x + engineX + CAB_X * BIG, CAB * BIG + bob, 0);
        B.gone = gone;
        B.update(t);
        if (!gone && t - puffAt > (director.playing ? 0.16 : 1.15)) {
          puffAt = t;
          puff(director.playing ? 0.42 : 0.26, director.playing ? 1.2 : 1.5);
        }
        steamUp(dt);

        // The car being read out rises; the next space glows.
        cars.forEach((c, i) => {
          const to = i === lit ? 0.22 : 0;
          if (Math.abs(to - c.lift) > 0.001) {
            c.lift += (to - c.lift) * Math.min(1, dt * 14);
            dirty = true;
          } else c.lift = to;
          if (t - c.dipAt < 0.34) dirty = true;
        });
        if (dirty) lay();
        roll();
        nextMat.color.lerpColors(NEXT_DIM, NEXT_BRIGHT, calm ? 0 : 0.5 + 0.5 * Math.sin(t * 5.2));
      },
      setShadows: (on) => shadows(key, floor, [spot], on),
      shown() {
        const things = [
          { name: 'Bip', box: new T.Box3(new T.Vector3(engineX + (CAB_X - 0.5) * BIG, (CAB + 0.35) * BIG, 0), new T.Vector3(engineX + (CAB_X + 0.5) * BIG, (CAB + 1.9) * BIG, 0)) },
          { name: 'the engine', box: new T.Box3(new T.Vector3(engineX - ENGINE / 2, RAIL, 0), new T.Vector3(engineX + ENGINE / 2, CHIMNEY.y * BIG, 0)) },
        ];
        if (cars.length) {
          const [first, last] = [cars[0], cars[cars.length - 1]];
          things.push({ name: 'the cars', box: new T.Box3(new T.Vector3(first.x - first.len / 2, RAIL, 0), new T.Vector3(last.x + last.len / 2, DECK_TOP + first.size, 0)) });
        }
        return things;
      },

      newTrain(list) {
        // A show still running ends here, and Bip's cheer with it: this is the next train.
        director.close();
        B.stop();
        for (const c of cars) c.at.removeFromParent();
        const asked = list.slice(0, MAX_CARS);
        // The crates are as tall as the train's length allows, up to SIZE: a long word's are smaller.
        const units = asked.reduce((sum, c) => sum + c.wide + PAD, 0) + GAP * Math.max(0, asked.length - 1);
        const size = Math.min(SIZE, (TRAIN - ENGINE - LINK) / Math.max(units, 0.001));
        const length = ENGINE + (asked.length ? LINK + units * size : 0);
        // The plow sticks out in front of the engine, so the train stands a little to the right.
        engineX = -length / 2 + ENGINE / 2 + PLOW / 2;
        let x = engineX + ENGINE / 2 + LINK;
        cars = asked.map((c) => {
          const len = (c.wide + PAD) * size;
          const at = new T.Object3D();
          const y = DECK_TOP + size / 2;
          // The crate's face is at the front of its body, so the body sits over the middle of the deck.
          at.position.set(x + len / 2, y, (shape.deep * size) / 2);
          at.userData.size = size;
          at.userData.room = c.wide * size;
          train.add(at);
          const car: Car = { at, x: x + len / 2, len, size, y, group: c.group, lift: 0, dipAt: -9 };
          x += len + GAP * size;
          return car;
        });
        spot.scale.set(length + 0.6, 2.6, 1);
        spot.position.x = 0;
        filled = 0;
        lit = -1;
        gold = false;
        gone = false;
        body.color.set('#ffffff');
        body.emissiveIntensity = 0;
        train.visible = true;
        arriveAt = now;
        train.position.x = kit.calm() ? 0 : FROM;
        rig.mood?.('happy');
        dirty = true;
        lay();
        roll();
      },
      slot: (i) => cars[Math.max(0, Math.min(i, cars.length - 1))]?.at ?? train,
      setFilled(n) {
        filled = n;
        dirty = true;
      },
      landed(i) {
        const c = cars[i];
        if (!c) return;
        c.dipAt = now;
        dirty = true;
        if (!kit.calm()) void bursts.sparkles(c.at.getWorldPosition(over), { n: 6, size: 0.8 });
      },
      setLit(i) {
        lit = i;
        dirty = true;
      },
      setMood: (m) => rig.mood?.(m),
      setGold(on) {
        if (gold === on) return;
        gold = on;
        // The paint under the gold still shows a little, so the engine keeps its shape.
        body.color.set(on ? '#ffe27a' : '#ffffff');
        body.emissiveIntensity = on ? 0.42 : 0;
        dirty = true;
        if (on && !gone) void bursts.sparkles(over.set(train.position.x, 1.6, 0), { color: GOLDS, n: 16, size: 2.4 });
      },
      leave() {
        const paper = gold ? GOLDS : undefined;
        const mid = () => over.set(train.position.x + engineX, 2.4, 0);
        return director.play([
          cue(() => {
            rig.mood?.('cheer');
            // Two pleased hops in the cab: his flip would take him out of the picture.
            void B.play('hops');
          }),
          // A whistle of steam, and in a little closer as it starts to move...
          flourish(() => {
            for (let i = 0; i < 3; i++) puff(0.5, 1.3);
            void bursts.stars(mid(), { color: paper, n: gold ? 26 : 14 });
          }),
          together(
            // With less motion asked for, it does not race across the picture: it waits a moment and is gone.
            either(
              act(1.75, (p) => pullOut(p)),
              act(0.7, (p) => p >= 1 && pullOut(1)),
            ),
            // ...then back out as the last car goes, ready for the next train.
            chain(pushIn(0.5, 0.9, focus), hold(0.8), pullBack(0.45)),
            shake(0.35),
            flourish(() => void bursts.confetti(mid(), { color: paper, n: gold ? 44 : 26 })),
          ),
        ]);
      },
      station() {
        play.newTrain([]);
        rig.mood?.('cheer');
        void B.play('cheer');
        if (!kit.calm()) bursts.rain(focus);
      },
      look: () => ({ cars: cars.length, filled, lit, gold, gone, at: train.position.x, puffs: puffs.length }),
      dispose() {
        offTap();
        director.close();
        show.end();
        B.stop();
        place.dispose();
        disposeScene(scene);
      },
    };
    play.newTrain([]);
    return play;
  };

/** How a train's parts are sized, for the tests. */
export const TRAIN_SIZES = { train: TRAIN, engine: ENGINE, link: LINK, size: SIZE, away: AWAY, from: FROM };
