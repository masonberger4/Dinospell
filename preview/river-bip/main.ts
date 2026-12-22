// Plays Bip's Lava river moves with the same acts, in the same order and for the same
// time as the real screen (src/lava/LavaShell.tsx). See vite.config.ts for how to run it.
import * as T from 'three';
import { ACT_MS, farBank, OFF, volcanoFoot, type Act } from '../../src/lava/river';
import { makeBursts } from '../../src/three/bursts';
import { prefersCalm } from '../../src/three/director';
import { flat, prop } from '../../src/three/kit';
import { makeRiverBip, type RiverPose } from '../../src/three/riverBip';
import { baseScene, disposeScene, gradient, makeShow, shadows } from '../../src/three/show';
import { mount, webglOk, type View } from '../../src/three/stage';

const $ = (id: string) => document.getElementById(id)!;
const N = 3;
/** The real scene's measures (src/three/riverScene.ts): the land's top is y = 0. */
const WIDE = 6.4;
const LAVA = -0.55;
const ROCK_TOP = 0.35;
const SIZE = 0.78;

const { scene, key, floor } = baseScene();
scene.background = gradient([[0, '#ffb27a'], [0.6, '#ffe0b0'], [1, '#fff1d6']]);
floor.position.y = 0.01;
const river = new T.Group();
scene.add(river);
const spots: T.Vector3[] = [];
const lava = new T.Mesh(new T.PlaneGeometry(1, 1), flat('#ff7a2e'));
lava.rotation.x = -Math.PI / 2;
lava.position.y = LAVA;
const banks = [0, 1].map(() => new T.Mesh(new T.BoxGeometry(1, 1, 1), prop('#8a6a5a')));
const rocks = Array.from({ length: N }, () => {
  const g = new T.Group();
  const m = new T.Mesh(new T.CylinderGeometry(0.8, 0.95, 1.6, 9), prop('#6d7680'));
  // The group sits at the spot, so a tip turns the rock around Bip's feet.
  m.position.y = -0.8;
  m.receiveShadow = true;
  g.add(m);
  river.add(g);
  return g;
});
river.add(lava, ...banks);
let away = false;
function lay() {
  // Across the screen, or going away from the viewer: Bip's moves must work both ways.
  const along = away ? new T.Vector3(0.35, 0, -1).normalize() : new T.Vector3(1, 0, 0);
  for (let i = OFF; i <= volcanoFoot(N); i++) {
    const rock = i >= 1 && i <= N;
    const x = rock ? ((i - 0.5) / N - 0.5) * WIDE : i <= 0 ? -3.85 + i * 3 : 3.85 + (i - farBank(N)) * 2.2;
    spots[i + 1] = along.clone().multiplyScalar(x).setY(rock ? ROCK_TOP : 0);
  }
  lava.scale.set(away ? 40 : WIDE + 2, away ? WIDE + 2 : 40, 1);
  banks.forEach((b, i) => {
    b.scale.set(away ? 40 : 12, 2, away ? 12 : 40);
    const edge = (i ? 1 : -1) * (WIDE / 2 + 6);
    b.position.set(away ? 0 : edge, -1, away ? -edge : 0);
  });
}
lay();

const camera = new T.PerspectiveCamera(36, 1, 0.1, 140);
const show = makeShow(scene, camera);
let calm = prefersCalm();
const bursts = makeBursts(show, camera, { calm: () => calm });
const hero = makeRiverBip({ scene, show, bursts, spot: (at) => spots[at + 1], lava: LAVA, size: SIZE, calm: () => calm });
let props: RiverPose = { river: 0, at: 0, act: 'stand', mood: 'happy', won: false, rocks: { length: N } };
const set = (more: Partial<RiverPose>) => hero.set((props = { ...props, ...more }));
set({});

let frozen = false;
/** The rock that went down stays down until Bip is back. */
let sunk = 0;
function step(dt: number) {
  hero.update(show.tick(dt));
  if (hero.ride) sunk = hero.ride.at;
  else if (props.act !== 'back') sunk = 0;
  rocks.forEach((g, i) => {
    g.visible = !(sunk === i + 1 && props.act === 'back');
    g.position.copy(spots[i + 2]);
    const r = hero.ride?.at === i + 1 ? hero.ride : null;
    g.rotation.z = r?.tilt ?? 0;
    g.position.y -= r?.drop ?? 0;
  });
}
const view: View = {
  scene,
  camera,
  update: (_t, dt) => step(frozen ? 0 : dt),
  resize(w, h) {
    camera.aspect = w / h;
    const tanV = Math.tan(T.MathUtils.degToRad(camera.fov / 2));
    const dist = Math.max(11, (away ? 4 : 6.5) / (tanV * camera.aspect));
    camera.position.set(0, dist * 0.42, dist);
    camera.lookAt(0, 1.2, 0);
    camera.updateProjectionMatrix();
  },
  setShadows(on) {
    shadows(key, floor, [], on);
    hero.setShadows(on);
  },
  dispose() {
    hero.dispose();
    disposeScene(scene);
  },
};

// ---- the moves, as the screen plays them
let turnNo = 0;
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
async function acts(list: [Exclude<Act, 'stand'>, number][], begin: Partial<RiverPose>) {
  const mine = ++turnNo;
  set({ act: 'stand', won: false, mood: 'happy', river: props.river + 1, ...begin });
  await wait(300);
  for (const [act, at] of list) {
    if (mine !== turnNo) return;
    set({ act, at });
    await wait(ACT_MS[act]);
  }
  if (mine !== turnNo) return;
  set({ act: 'stand' });
  if (props.at === volcanoFoot(N)) set({ won: true, mood: 'cheer' });
}
const MOVES: Record<string, () => void> = {
  'Run in': () => void acts([['run', 0]], { at: OFF }),
  Hop: () => void acts([['hop', 1]], { at: 0 }),
  'Super jump': () => void acts([['super', 3]], { at: 2 }),
  'Fall and pop back': () => void acts([['hop', 2], ['sink', 2], ['under', 2], ['back', 1]], { at: 1 }),
  'Fall, back to the bank': () => void acts([['hop', 3], ['sink', 3], ['under', 3], ['back', 0]], { at: 2 }),
  'Run to the volcano': () => void acts([['hop', farBank(N)], ['run', volcanoFoot(N)]], { at: N }),
};
for (const [name, go] of Object.entries(MOVES)) button(name, go);
const direction = button('River goes away', () => {
  away = !away;
  direction.setAttribute('aria-pressed', String(away));
  lay();
  view.resize($('stage').clientWidth, $('stage').clientHeight);
  set({ river: props.river + 1, act: 'stand', at: 1, won: false });
});
const calmer = button('Calmer', () => calmer.setAttribute('aria-pressed', String((calm = !calm))));
calmer.setAttribute('aria-pressed', String(calm));

function button(name: string, go: () => void) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = name;
  b.onclick = go;
  $('moves').append(b);
  return b;
}

if (webglOk()) {
  mount($('stage'), view);
  $('status').textContent = "Tap a move. The river is a stand-in; the real one is the scene's.";
} else $('status').textContent = '3D is not available in this browser.';

// For checks that drive this page from a script: freeze it, then step it by hand.
Object.assign(window, { __river: { set, step, freeze: () => (frozen = true), hero } });
