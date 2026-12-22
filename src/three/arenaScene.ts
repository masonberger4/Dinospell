import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { AttackId } from '../battle/attacks';
import type { DinoPlace } from '../battle/dinoBattle';
import type { Worn } from '../outfits';
import { ARENA_PLACES, arenaClear } from './arenaPlaces';
import { makeBursts } from './bursts';
import { Director, cue, either, flourish, hold, pullBack, pushIn, skipOnTap, swing, together, type Step } from './director';
import { flat, prop } from './kit';
import type { LetterShape } from './letters';
import { ease } from './look';
import { MODELS, bip, type Mood } from './models';
import { MOVES, type Kit } from './moves';
import { makePlace } from './places';
import type { PlayKit, PlayScene } from './playHost';
import { Actor, baseScene, blob, bump, disposeScene, makeShow, merged, shieldBubble } from './show';
import { makeTrail } from './trail';

// Dino Battle's arena (src/battle/BattleShell.tsx is the page side). Bip and a robot dinosaur
// face each other on two battle pads, in one of the places. The answers are power cells that
// stand in front of the fight: the right one flies into Bip, and then he attacks. Each hit
// starts a short scene between turns: the camera comes in on one of the fighters with stars,
// sparkles or dust, and goes home again. It never holds the next question up, and the answer
// letters keep their places on the screen while the camera moves (playHost.ts sees to that).
//
// The scene only draws. The page tells it what the battle has done: `intro` when the opponent
// arrives, `charge` and `attack` for a right answer, `bump` for a wrong tap, `defeat` and
// `cheer` at the end. The attacks themselves are in moves.ts and are the same as ever.

export type Kind = keyof typeof MODELS;
/** An attack from the list, the small white team attack after a shown answer, or the gold super move. */
export type Move = AttackId | 'team' | 'super';

export interface ArenaOpts {
  kind: Kind;
  /** Whether the opponent has already stomped in. Asked when the scene is made, which can be after the battle began. */
  entered?: () => boolean;
  /** Whether the opponent has already been beaten and left. */
  beaten?: () => boolean;
  worn?: Worn;
  place?: DinoPlace;
}

export interface ArenaScene extends PlayScene {
  setMood(m: Mood): void;
  /** The opponent walks in and lands. */
  intro(): Promise<void>;
  /** Where a right answer's letter flies: Bip's middle. Its `userData.size` is the height of the letter's face when it lands. */
  readonly power: T.Object3D;
  /** The letter has landed: Bip takes its power. */
  charge(): void;
  /** Bip's attack. Settles when it has landed; the scene between turns plays on by itself. */
  attack(move: Move): Promise<void>;
  /** The opponent bumps Bip. With the shield up, the bump bounces off. */
  bump(shield: boolean): Promise<void>;
  /** The beaten opponent gets dizzy, sits, waves and hops away. */
  defeat(): Promise<void>;
  /** Bip jumps and flips under falling confetti. */
  cheer(): Promise<void>;
  setShield(on: boolean): void;
  /** Whether the opponent is in the arena, for the tests. */
  foeHere(): boolean;
}

const BIP_AT = new T.Vector3(-2.9, 0, 1.6);
const OPP_AT = new T.Vector3(2.7, 0, -1.4);
/** The width of the fight that must stay in view, and how steeply the camera looks down on it. */
const WIDE = 13.2;
const RISE = 0.25;
/** The view runs from this far under the ground the fighters stand on... */
const VIEW_FOOT = -1.7;
/** ...to at least this high, and always this far over the opponent's head, where its name plate sits. */
const VIEW_TOP = 4.7;
const HEADROOM = 1.45;
const FOV = 36;
/** The rest after an attack lands, before the next question. */
const REST_S = 0.35;
const GOLD = ['#ffd43b', '#fff3bf', '#ffb000', '#ffffff'];

/** One color for a whole piece, before the pieces are merged. */
function paint(geo: T.BufferGeometry, k: number): T.BufferGeometry {
  geo.setAttribute('color', new T.BufferAttribute(new Float32Array(geo.attributes.position.count * 3).fill(k), 3));
  return geo;
}

/**
 * A power cell: the body Dino Battle's answer letters take. A bright plate for the letters in a
 * darker rounded case, like a battery for a robot. Modelled as letterShapes.ts says: one unit
 * wide and tall, the face at z = 0, the body behind it.
 */
export function cellShape(): LetterShape {
  const EDGE = 0.085;
  const CASE_FRONT = -0.045;
  const body = paint(new RoundedBoxGeometry(1, 1, 1 + CASE_FRONT, 2, 0.19).translate(0, 0, (CASE_FRONT - 1) / 2), 0.66);
  // The plate: a flat rounded panel on the front of the case.
  const [w, r] = [0.5 - EDGE, 0.12];
  const outline = new T.Shape();
  outline.moveTo(-w + r, -w);
  outline.lineTo(w - r, -w);
  outline.quadraticCurveTo(w, -w, w, -w + r);
  outline.lineTo(w, w - r);
  outline.quadraticCurveTo(w, w, w - r, w);
  outline.lineTo(-w + r, w);
  outline.quadraticCurveTo(-w, w, -w, w - r);
  outline.lineTo(-w, -w + r);
  outline.quadraticCurveTo(-w, -w, -w + r, -w);
  const panel = new T.ShapeGeometry(outline, 4);
  const plate = paint(panel.toNonIndexed(), 1);
  panel.dispose();
  const geo = mergeGeometries([body, plate], false)!;
  body.dispose();
  plate.dispose();
  // The sides and the top turn away from the viewer: a little darker, so the cell reads as solid.
  const n = geo.attributes.normal;
  const color = geo.attributes.color as T.BufferAttribute;
  for (let i = 0; i < n.count; i++) {
    const k = 0.8 + 0.2 * T.MathUtils.smoothstep(n.getZ(i), -0.1, 0.7);
    color.setXYZ(i, color.getX(i) * k, color.getY(i) * k, color.getZ(i) * k);
  }
  const material = prop('#ffffff');
  material.vertexColors = true;
  return {
    geometry: geo,
    material,
    deep: 0.5,
    tints: ['#ffe066', '#a5f3d8', '#ffc7b5', '#d4c7ff'],
    ink: '#112233',
    stand: { color: '#8792a2', wide: 0.5 },
  };
}

/** How many different scenes between turns there are: they take turns. */
export const TURN_SHOWS = 3;

/** What a scene between turns points the camera at and sets off. */
export interface TurnParts {
  foe: T.Vector3;
  bip: T.Vector3;
  foeStars(): void;
  foeDust(): void;
  bipDust(): void;
  bipSparkles(): void;
  bipHops(): void;
  /** More stars over the middle, after a super move. */
  bigStars(): void;
}

/**
 * The steps of scene `n` between turns: in on the opponent seeing stars, in on Bip hopping, or
 * a swing round the two of them. Every camera move and burst is decoration, so with reduced
 * motion nothing moves at all.
 */
export function turnShow(n: number, p: TurnParts): Step[] {
  const which = ((n % TURN_SHOWS) + TURN_SHOWS) % TURN_SHOWS;
  if (which === 0) return [together(pushIn(0.3, 0.8, p.foe), flourish(p.foeStars), flourish(p.foeDust)), either(hold(0.4), null), pullBack(0.45)];
  if (which === 1) return [either(cue(p.bipHops), null), together(pushIn(0.3, 0.82, p.bip), flourish(p.bipSparkles)), either(hold(0.4), null), pullBack(0.45)];
  return [together(swing(0.45, 0.26, 0.05), flourish(p.bipDust), flourish(p.foeDust), flourish(p.bigStars)), either(hold(0.15), null), pullBack(0.5)];
}

export const arenaScene =
  (opts: ArenaOpts) =>
  (kit: PlayKit): ArenaScene => {
    const { kind, worn = {}, place: where = 'grass' } = opts;
    const { scene, floor } = baseScene();
    // Soft spots are the fighters' shadows: drawing both of them twice for true ones would
    // cost as much as the rest of the arena together.
    floor.visible = false;
    // Big Boss Boomer is 1.6 times Rusty's size: the camera stands back and looks higher for him.
    const BIG = kind === 'spino' ? 1.35 : 1;
    // On a phone held sideways the answers stand to the right of the fight: keep that ground empty too.
    const sideways = typeof matchMedia === 'function' && matchMedia('(orientation: landscape) and (max-height: 540px)').matches;
    const place = makePlace(scene, ARENA_PLACES[where], { clear: arenaClear(sideways, BIG > 1) });
    const show = makeShow(scene, kit.camera, kit.rig);
    const director = new Director(kit.rig, { calm: kit.calm });
    const bursts = makeBursts(show, kit.camera, { calm: kit.calm });
    const offTap = skipOnTap(kit.root, director);

    // A sandy battle pad with an orange ring under each fighter.
    const pads: T.Mesh[] = [];
    const rings: T.Mesh[] = [];
    for (const [at, r] of [
      [BIP_AT, 1.9],
      [OPP_AT, 2.7],
    ] as const) {
      const pad = new T.Mesh(new T.CylinderGeometry(r, r, 0.1, 32));
      pad.position.set(at.x, 0.04, at.z);
      const ring = new T.Mesh(new T.TorusGeometry(r, 0.13, 6, 32));
      ring.rotation.x = Math.PI / 2;
      ring.scale.z = 0.5;
      ring.position.set(at.x, 0.09, at.z);
      pads.push(pad);
      rings.push(ring);
    }
    scene.add(merged(pads, flat('#f3e3b8')), merged(rings, flat('#ffb84d')));

    const bipRig = bip(worn);
    bipRig.root.scale.setScalar(0.9);
    const oppRig = MODELS[kind]();
    for (const r of [bipRig, oppRig]) r.root.traverse((o) => (o.castShadow = false));
    scene.add(bipRig.root, oppRig.root);
    const blobs = [blob(2.6), blob(4.6)];
    scene.add(...blobs);
    const toFoe = OPP_AT.clone().sub(BIP_AT).setY(0).normalize();
    const B = new Actor(bipRig, BIP_AT, Math.PI - 0.45, toFoe);
    const O = new Actor(oppRig, OPP_AT, 0.55, toFoe.clone().negate());
    if (!opts.entered?.() || opts.beaten?.()) O.gone = true;
    // A tall opponent (Puff's crest, Glimmer's neck, Boomer) gets a taller view.
    oppRig.root.updateMatrixWorld(true);
    const viewTop = Math.max(VIEW_TOP * BIG, new T.Box3().setFromObject(oppRig.root).max.y + HEADROOM);

    const shield = shieldBubble(scene, BIP_AT, kit.camera);
    const { fx, glowMat, sparks, wait } = show;
    const trail = makeTrail(scene, kit.camera, worn.trail);
    // The trail follows Bip's moving parts while an attack plays.
    let attacking = false;
    const follow = [() => bipRig.parts!.body, () => bipRig.parts!.head, () => bipRig.parts!.arms[0], () => bipRig.parts!.jaw, () => bipRig.parts!.tail[bipRig.parts!.tail.length - 1]];
    let followAt = 0;
    const here = new T.Vector3();

    // Where a right answer lands: Bip's middle, wherever he is.
    const power = new T.Object3D();
    power.userData.size = 0.5;
    scene.add(power);

    /** A beam from a to b: a white core inside a band of color. */
    const beam = (a: T.Vector3, b: T.Vector3, color: string, width: number, dur: number) => {
      const len = a.distanceTo(b);
      const m = new T.Mesh(new T.CylinderGeometry(width, width, len, 12, 1, true), glowMat(color, 0.75));
      m.position.copy(a).add(b).multiplyScalar(0.5);
      m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize());
      m.add(new T.Mesh(new T.CylinderGeometry(width * 0.45, width * 0.45, len, 8), flat('#ffffff')));
      for (const end of [1, -1]) {
        const cap = new T.Mesh(new T.SphereGeometry(width * 1.5, 12, 8), glowMat(color, 0.75));
        cap.position.y = (end * len) / 2;
        m.add(cap);
      }
      fx(dur, m, (p) => {
        // Snaps on at full width, then thins out.
        const k = p < 0.2 ? 1.25 - p : Math.max(0.05, 1 - (p - 0.2) / 0.8);
        m.scale.set(k, 1, k);
      });
      return m;
    };

    /** A ring of energy that grows and fades, flying from a to b. */
    const ring = (a: T.Vector3, b: T.Vector3, color: string, dur: number) => {
      const m = new T.Mesh(new T.TorusGeometry(0.4, 0.11, 8, 28), glowMat(color));
      m.lookAt(b.clone().sub(a));
      fx(dur, m, (p) => {
        m.position.lerpVectors(a, b, ease(p));
        m.scale.setScalar(1 + p * 2.2);
        (m.material as T.MeshBasicMaterial).opacity = 0.9 * (1 - p * p);
      });
    };

    /** A flat ring on the ground around a point: Tail Spin's whoosh. */
    const swirl = (at: T.Vector3, color: string) => {
      const m = new T.Mesh(new T.TorusGeometry(1.1, 0.09, 6, 40), glowMat(color, 0.85));
      m.rotation.x = Math.PI / 2;
      fx(0.9, m, (p) => {
        m.position.set(at.x, 0.8 + p * 0.6, at.z);
        m.scale.setScalar(1 + p);
        (m.material as T.MeshBasicMaterial).opacity = 0.85 * (1 - p);
      });
    };

    const oppChest = () => O.point(oppRig.chest);
    const moves: Kit = {
      scene,
      B,
      O,
      bip: bipRig.parts!,
      toFoe,
      gap: OPP_AT.distanceTo(BIP_AT),
      fx,
      glowMat,
      beam,
      ring,
      sparks,
      swirl,
      mouth: () => B.point(bipRig.mouth),
      chest: oppChest,
      wait,
      hit: (color, n = 20, at) => {
        trail?.burst(at ?? oppChest(), 10);
        show.hit(O, color, n / 20, at);
      },
      tap(color, at) {
        trail?.burst(at ?? oppChest(), 3);
        sparks(at ?? oppChest(), color, 6, 2.5);
        O.tap();
      },
    };

    // ---- the scene between turns
    // Each fighter where it stands, whatever its move has it doing just now.
    const foeMid = OPP_AT.clone().setY(oppRig.chest.y * oppRig.root.scale.y);
    const foeTop = OPP_AT.clone().setY(oppRig.crown.y * oppRig.root.scale.y + 0.2);
    const foeFeet = OPP_AT.clone().setY(0.15);
    const bipMid = BIP_AT.clone().setY(1.35);
    const bipTop = BIP_AT.clone().setY(2.5);
    const bipFeet = BIP_AT.clone().setY(0.15);
    const middle = new T.Vector3(0, 1.4, 0);
    let turns = 0;

    const starsFor = (big: boolean) => (big ? { n: 30, color: GOLD, size: 1.3 * BIG } : { n: 14, size: BIG });
    const turnParts = (big: boolean): TurnParts => ({
      foe: foeMid,
      bip: bipMid,
      foeStars: () => void bursts.stars(foeTop, starsFor(big)),
      foeDust: () => void bursts.dust(foeFeet, { n: 8, size: 1.2 * BIG }),
      bipDust: () => void bursts.dust(bipFeet, { n: 6 }),
      bipSparkles: () => void bursts.sparkles(bipTop, { n: big ? 16 : 10, color: big ? GOLD : undefined, size: 1.2 }),
      bipHops: () => void B.play('hops'),
      bigStars: () => void (big && bursts.stars(middle, starsFor(true))),
    });

    const play: ArenaScene = {
      scene,
      shape: cellShape(),
      power,
      frame: () => ({ at: new T.Vector3(0, (viewTop + VIEW_FOOT) / 2, 0), fit: [WIDE * BIG, viewTop - VIEW_FOOT], rise: RISE, fov: FOV }),
      update(_t, dt) {
        const t = show.tick(dt);
        B.update(t);
        O.update(t);
        shield.update(t);
        if (trail) {
          if (attacking) {
            follow[followAt++ % follow.length]().getWorldPosition(here);
            trail.follow(here, dt * follow.length);
          }
          trail.update(dt);
        }
        blobs[0].position.set(bipRig.root.position.x, 0.12, bipRig.root.position.z);
        blobs[1].position.set(oppRig.root.position.x, 0.12, oppRig.root.position.z);
        blobs[1].visible = oppRig.root.visible;
        bipRig.root.updateWorldMatrix(true, false);
        bipRig.root.localToWorld(power.position.copy(bipRig.chest));
        director.tick(dt);
        place.update(dt, kit.camera);
      },
      setShadows() {},
      shown() {
        const things = [{ name: 'Bip', box: new T.Box3(new T.Vector3(BIP_AT.x - 0.7, 0, BIP_AT.z), new T.Vector3(BIP_AT.x + 0.7, 2.1, BIP_AT.z)) }];
        if (!O.gone) {
          // As it stands now, from its feet to the top of its head, and its middle across: a
          // tail or a long neck may run out of view.
          const all = new T.Box3().setFromObject(oppRig.root);
          const half = Math.min(1.3, (all.max.x - all.min.x) / 2);
          things.push({ name: 'the opponent', box: new T.Box3(new T.Vector3(OPP_AT.x - half, 0, OPP_AT.z), new T.Vector3(OPP_AT.x + half, all.max.y, OPP_AT.z)) });
        }
        return things;
      },

      setMood: (m) => bipRig.mood!(m),
      async intro() {
        // The camera waits close on the opponent's pad, and pulls back once it has landed.
        void director.play([
          either(
            cue(({ rig }) => {
              rig.focus.copy(foeMid);
              rig.aim = 1;
              rig.zoom = 0.8;
            }),
            null,
          ),
          either(hold(1.5), null),
          flourish(() => void bursts.dust(foeFeet, { n: BIG > 1 ? 16 : 10, size: 1.4 * BIG })),
          pullBack(0.7),
        ]);
        await O.play('enter');
        // Boomer's landing shakes the ground harder.
        show.shake(kind === 'spino' ? 1.2 : 0.5);
      },
      charge() {
        sparks(power.position, '#ffe066', 8, 2.5);
        trail?.burst(power.position, 4);
      },
      async attack(move) {
        // A scene between turns still running ends here: this is the next turn.
        director.close();
        attacking = true;
        try {
          await MOVES[move](moves);
        } finally {
          attacking = false;
        }
        void director.play(turnShow(turns++, turnParts(move === 'super')));
        await wait(REST_S);
      },
      bump: (shieldUp) => bump(show, O, B, shield, shieldUp),
      async defeat() {
        director.close();
        show.dizzy(O, 1.3);
        // In close while it is dizzy and waves, and back out as it hops away.
        void director.play([pushIn(0.5, 0.8, foeMid), hold(1.75), pullBack(0.6)]);
        await O.play('defeat');
      },
      async cheer() {
        show.confetti(new T.Vector3(0, 0, 0));
        void director.play([
          together(
            pushIn(0.5, 0.82, bipMid),
            swing(0.5, -0.24, 0.04),
            flourish(() => void bursts.confetti(bipFeet, { n: 30 })),
            flourish(() => void bursts.stars(bipTop, { n: 18 })),
          ),
          hold(0.45),
          pullBack(0.6),
        ]);
        await B.play('cheer');
      },
      setShield(on) {
        shield.mesh.visible = on;
      },
      foeHere: () => !O.gone,
      dispose() {
        offTap();
        director.close();
        show.end();
        trail?.dispose();
        B.stop();
        O.stop();
        place.dispose();
        disposeScene(scene);
      },
    };
    return play;
  };
