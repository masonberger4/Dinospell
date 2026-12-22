// The test page for the places kit (src/three/places.ts): every place, at a
// phone's upright and sideways sizes, at each quality step, with what it costs
// to draw. Not part of the game.
//
//   npx vite -c preview/vite.config.ts     then open /places.html
//
// It reads ?place=, ?view=, ?detail= and ?stand= so a script can take pictures.
import * as T from 'three';
import { mat } from '../src/three/kit';
import { bip } from '../src/three/models';
import { PLACES, makePlace, type Detail, type Place, type PlaceId } from '../src/three/places';
import { Actor, baseScene, blob, disposeScene, shadows } from '../src/three/show';
import { mount, webglOk, type View } from '../src/three/stage';

const NAMES: Record<PlaceId, string> = { meadow: 'Meadow', beach: 'Beach', snow: 'Snowy hills', canyon: 'Canyon', cave: 'Crystal cave' };
/** Screen sizes to try, in CSS pixels. The first two are an iPhone upright and sideways. */
const VIEWS: Record<string, { label: string; size: [number, number] | null }> = {
  up: { label: 'Upright 390 × 600', size: [390, 600] },
  side: { label: 'Sideways 844 × 340', size: [844, 340] },
  tablet: { label: 'Tablet 768 × 560', size: [768, 560] },
  fill: { label: 'Fill the page', size: null },
};
const DETAILS: [string, string][] = [
  ['auto', 'Follow the device'],
  ['0', 'Everything'],
  ['1', 'No small things'],
  ['2', 'Big shapes only'],
];

const params = new URLSearchParams(location.search);
const state = {
  place: (PLACES.includes(params.get('place') as PlaceId) ? params.get('place') : 'meadow') as PlaceId,
  view: params.get('view') ?? 'up',
  detail: params.get('detail') ?? 'auto',
  stand: params.get('stand') !== '0',
};
const $ = (id: string) => document.getElementById(id)!;
const frame = $('frame');

const { scene, key, floor } = baseScene();
const camera = new T.PerspectiveCamera(30, 1, 0.1, 200);

// Stand-ins for a game's own things: Bip, something in a nest, and three answers in front.
const stand = new T.Group();
scene.add(stand);
const rig = bip();
stand.add(rig.root);
const actor = new Actor(rig, new T.Vector3(-2.15, 0, 0.5), Math.PI - 0.7, new T.Vector3(1, 0, 0));
rig.mood!('happy');
const shadow = blob(2.6);
shadow.position.set(-2.15, 0.02, 0.5);
stand.add(shadow);
{
  const nest = new T.Mesh(new T.TorusGeometry(1.42, 0.4, 10, 28), mat('#c9893a'));
  nest.rotation.x = Math.PI / 2;
  nest.position.set(1.45, 0.32, 0);
  nest.castShadow = true;
  const egg = new T.Mesh(new T.SphereGeometry(1, 20, 14), mat('#fdf1d6'));
  egg.scale.set(1, 1.28, 1);
  egg.position.set(1.45, 1.45, 0);
  egg.castShadow = true;
  stand.add(nest, egg);
  ['#ffc9cf', '#c9f4fb', '#fff0b8'].forEach((c, i) => {
    const answer = new T.Mesh(new T.SphereGeometry(0.62, 16, 12), mat(c));
    answer.scale.y = 1.2;
    answer.position.set((i - 1) * 1.95, 0.74, 4.6);
    answer.castShadow = true;
    stand.add(answer);
  });
}

let place: Place | null = null;
let now = 0;
/** What must stay in view, as the mock-ups the owner chose from framed it. */
const FRAMING = {
  up: { fit: [6.6, 9.2], at: new T.Vector3(0, 1.5, 2.2), lift: 0.3 },
  side: { fit: [7.2, 4.5], at: new T.Vector3(-0.25, 1.55, 0), lift: 0.19 },
};
const view: View = {
  scene,
  camera,
  update(_t, dt) {
    now += dt;
    actor.update(now);
    place?.update(dt, camera);
  },
  resize(w, h) {
    camera.aspect = w / h;
    const f = w < h ? FRAMING.up : FRAMING.side;
    const tan = Math.tan(T.MathUtils.degToRad(camera.fov / 2));
    const dist = Math.max(f.fit[0] / 2 / (tan * camera.aspect), f.fit[1] / 2 / tan);
    camera.position.copy(f.at).addScaledVector(new T.Vector3(0, f.lift, 1).normalize(), dist);
    camera.lookAt(f.at);
    camera.updateProjectionMatrix();
  },
  setShadows: (on) => shadows(key, floor, [shadow], on),
  dispose: () => disposeScene(scene),
};

function show() {
  place?.dispose();
  place = makePlace(scene, state.place, { detail: state.detail === 'auto' ? undefined : (Number(state.detail) as Detail) });
  stand.visible = state.stand;
  const size = VIEWS[state.view]?.size ?? null;
  frame.classList.toggle('fill', !size);
  frame.style.width = size ? `${size[0]}px` : '';
  frame.style.height = size ? `${size[1]}px` : '';
  for (const [row, value] of [
    ['places', state.place],
    ['views', state.view],
    ['details', state.detail],
  ]) {
    for (const b of $(row).querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.v === value));
  }
  $('stand').setAttribute('aria-pressed', String(state.stand));
}

function buttons(row: string, items: [string, string][], pick: (v: string) => void) {
  for (const [v, label] of items) {
    const b = document.createElement('button');
    b.textContent = label;
    b.dataset.v = v;
    b.onclick = () => {
      pick(v);
      show();
    };
    $(row).append(b);
  }
}
buttons('places', PLACES.map((p) => [p, NAMES[p]]), (v) => (state.place = v as PlaceId));
buttons('views', Object.entries(VIEWS).map(([v, o]) => [v, o.label]), (v) => (state.view = v));
buttons('details', DETAILS, (v) => (state.detail = v));
{
  const b = document.createElement('button');
  b.id = 'stand';
  b.textContent = 'Stand-ins for the game';
  b.onclick = () => {
    state.stand = !state.stand;
    show();
  };
  $('extras').append(b);
}

interface StageStats {
  level: number;
  fps: number;
  calls: number;
  triangles: number;
}
const stage = () => (window as unknown as { __dino3d: StageStats }).__dino3d;
function report() {
  if (!place) return;
  const s = stage();
  const cost = place.cost();
  $('stats').textContent =
    `${NAMES[place.id]}, scenery step ${place.detail} (0 is everything)\n` +
    `The place alone:  ${cost.calls} draw calls, ${cost.triangles} triangles\n` +
    `The whole view:   ${s.calls} draw calls, ${s.triangles} triangles${state.stand ? ' (with the stand-ins)' : ''}\n` +
    `Speed: ${s.fps || '…'} frames a second, device quality step ${s.level}`;
}

if (webglOk()) {
  show();
  mount(frame, view);
  setInterval(report, 500);
  // For scripts: the place, the numbers, and a way to draw one exact moment.
  Object.assign(window, { places: { state, show, report, cost: () => place!.cost(), stage, spots: () => place!.spots, tiers: () => place!.group.children.map((c) => (c.userData.ends as number[]).map((n) => (c instanceof T.Points ? n : n / 3))) } });
} else {
  $('nogl').style.display = 'grid';
  $('stats').textContent = 'No 3D in this browser.';
}
