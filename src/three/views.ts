import * as T from 'three';
import { bip, MODELS, type Mood } from './models';
import { mount, snapshot, type View } from './stage';
import { Actor, baseScene, blob, disposeScene, type Action } from './show';
import { BANDS, keyOf, type Worn } from '../outfits';
import { HAT_TOP, headband } from './wear';
import { makeTrail } from './trail';
export { webglOk } from './stage';
export type { Action } from './show';

// The 3D scenes with one model in them: Bip on his own (home, lessons, shop) and an opponent's
// portrait. Dino Battle's arena is arenaScene.ts.

// ------------------------------------------------------------------ Bip alone
export interface BipHandle {
  setMood(m: Mood): void;
  play(a: Action): Promise<void>;
  unmount(): void;
}

/** `band` shows Ninja Bip's headband too, for the shop to show a headband just tapped. */
export function showBip(el: HTMLElement, mood: Mood, worn: Worn = {}, band = false): BipHandle {
  const { scene, floor } = baseScene();
  floor.visible = false;
  const rig = bip(worn);
  scene.add(rig.root);
  const tails = band ? headband(rig.head!, BANDS[keyOf(worn.band, 'red')] ?? BANDS.red) : [];
  // A drawn shadow, kept small enough to sit whole inside the view; a cast
  // one falls to the side and gets cut off at the view's edge.
  const b = blob(2.7);
  scene.add(b);
  const actor = new Actor(rig, new T.Vector3(0, 0, 0), Math.PI - 0.95, new T.Vector3(1, 0, 0));
  rig.mood!(mood);
  const camera = new T.PerspectiveCamera(30, 1, 0.1, 100);
  const trail = makeTrail(scene, camera, worn.trail);
  const burstChest = () => trail?.burst(rig.root.localToWorld(rig.chest.clone()), 8);
  // Buying changes what Bip wears and his mood together, so the screen builds a new Bip already
  // cheering; its burst waits for the first frame, when his body has been placed.
  let burstNext = mood === 'cheer';
  // A hat and the bulb on it reach higher than his head: step back and look up.
  const lift = Math.max(0, (HAT_TOP[keyOf(worn.hat, '')] ?? 0) - 0.8);
  camera.position.set(0.15, 2.35 + lift * 0.4, 7.2 + lift * 2.3);
  camera.lookAt(0.05, 1.64 + lift * 0.5, 0);
  let now = 0;
  const view: View = {
    scene,
    camera,
    update(_t, dt) {
      now += dt;
      actor.update(now);
      tails.forEach((g, i) => (g.rotation.y = Math.sin(now * 7 + i * 1.3) * 0.35));
      if (burstNext) {
        burstNext = false;
        burstChest();
      }
      trail?.update(dt);
    },
    resize(w, h) {
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    },
    setShadows() {},
    dispose() {
      trail?.dispose();
      actor.stop();
      disposeScene(scene);
    },
  };
  const off = mount(el, view);
  return {
    setMood(m) {
      rig.mood!(m);
      // Cheering after a purchase shows off the bought trail.
      if (m === 'cheer') burstChest();
    },
    play: (a) => actor.play(a),
    unmount: off,
  };
}

/** A picture of one opponent drawn from its real model with the arena's lights, or null without 3D. */
export function portrait(kind: Kind, size = 320): string | null {
  const key = `${kind}:${size}`;
  const kept = portraits.get(key);
  if (kept) return kept;
  const url = drawPortrait(kind, size);
  if (url) portraits.set(key, url);
  return url;
}

/** Each portrait is drawn once per visit to the page: the Trophy room shows them again and again. */
const portraits = new Map<string, string>();

function drawPortrait(kind: Kind, size: number): string | null {
  const { scene } = baseScene();
  const rig = MODELS[kind]();
  rig.idle(0.4, { jaw: 0, walk: 0, arms: 0, head: 0, glow: 0, sit: 0, wave: 0, aim: 0 });
  // Models face -x; turn it toward the viewer, then frame its whole body.
  rig.root.rotation.y = 0.5;
  scene.add(rig.root);
  const camera = new T.PerspectiveCamera(30, 1, 0.1, 100);
  const box = new T.Box3().setFromObject(rig.root);
  const mid = box.getCenter(new T.Vector3());
  const span = Math.max(box.max.x - box.min.x, box.max.y - box.min.y);
  camera.position.set(mid.x - span * 0.2, mid.y + span * 0.12, mid.z + span * 2.1);
  camera.lookAt(mid);
  const view: View = {
    scene,
    camera,
    update() {},
    resize(w, h) {
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    },
    setShadows() {},
    dispose: () => disposeScene(scene),
  };
  return snapshot(view, size, size);
}

export type Kind = keyof typeof MODELS;
