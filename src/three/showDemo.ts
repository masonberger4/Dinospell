import * as T from 'three';
import { makeBursts, type Bursts } from './bursts';
import { CamRig, Director, act, chain, cue, either, flourish, hold, prefersCalm, pullBack, pushIn, shake, showLength, skipOnTap, swing, together, type Ending, type Step } from './director';
import { flat, prop, rbox } from './kit';
import { backOut, out3 } from './look';
import { bip } from './models';
import { Actor, baseScene, blob, disposeScene, gradient, makeShow, shadows, starGeo } from './show';
import { mount, type View } from './stage';

// The show kit's test scene, and the pattern a game copies: Bip beside a
// surprise crate, and a sample show between questions. The crate rocks, the
// lid pops, a star rises out, Bip cheers. The game itself does not load this;
// the test page under preview/show does.
//
// How a game wires the kit, in the order used below:
//   const show = makeShow(scene, camera)           effects and the scene clock
//   const rig = new CamRig()                       setHome() in resize
//   const director = new Director(rig)             plays one show at a time
//   const bursts = makeBursts(show, camera, …)     stars, sparkles, confetti, dust
//   update: show.tick(dt); director.tick(dt); rig.apply(camera)
//   after a right answer: await director.play(steps), then show the next question
//   skipOnTap(el, director)                        a tap or a key skips

export type BurstName = 'stars' | 'sparkles' | 'confetti' | 'dust' | 'rain';

export interface ShowDemo {
  /** Play the sample show. Settles when it is over, however it ended. */
  play(): Promise<Ending>;
  skip(): boolean;
  /** Fire one effect on its own. */
  fire(name: BurstName): void;
  /** Force the calmer version on or off; `null` goes back to the device's setting. */
  setCalm(on: boolean | null): void;
  /** How long the sample show runs, full or calm, in seconds. */
  length(calm: boolean): number;
  readonly playing: boolean;
  unmount(): void;
}

const BIP_AT = new T.Vector3(-1.7, 0, 0.3);
const CRATE_AT = new T.Vector3(1.3, 0, 0);
const CRATE_TOP = 1.2;

export function showDemo(el: HTMLElement): ShowDemo {
  const { scene, key, floor } = baseScene();
  scene.background = gradient([
    [0, '#7ecbf5'],
    [0.6, '#d8f3ff'],
    [1, '#f4fbe9'],
  ]);
  const ground = new T.Mesh(new T.CircleGeometry(40, 48), flat('#8ed081'));
  ground.rotation.x = -Math.PI / 2;
  const pad = new T.Mesh(new T.CircleGeometry(4.6, 48), flat('#f3e3b8'));
  pad.rotation.x = -Math.PI / 2;
  pad.position.y = 0.02;
  scene.add(ground, pad);
  floor.position.y = 0.04;

  // Bip, turned a little toward the viewer.
  const bipRig = bip();
  bipRig.root.scale.setScalar(0.9);
  scene.add(bipRig.root);
  const B = new Actor(bipRig, BIP_AT, Math.PI - 0.45, new T.Vector3(1, 0, 0));

  // The crate: a body, a lid that flies off, and the star inside.
  const crate = new T.Group();
  crate.position.copy(CRATE_AT);
  scene.add(crate);
  const wood = prop('#f08a4b');
  const trim = prop('#ffd23f');
  rbox(crate, 1.5, CRATE_TOP, 1.5, 0.12, wood, 0, CRATE_TOP / 2, 0).castShadow = true;
  rbox(crate, 1.56, 0.22, 0.3, 0.06, trim, 0, CRATE_TOP / 2, 0.64);
  const lid = new T.Group();
  crate.add(lid);
  rbox(lid, 1.7, 0.26, 1.7, 0.1, trim, 0, 0.13, 0).castShadow = true;
  const star = new T.Mesh(starGeo(5, 0.62, 0.5), flat('#ffd23f', { side: T.DoubleSide }));
  const starCore = new T.Mesh(starGeo(5, 0.36, 0.5), flat('#fff6c9', { side: T.DoubleSide }));
  starCore.position.z = 0.01;
  star.add(starCore);
  crate.add(star);

  const blobs = [blob(2.6), blob(2.6)];
  blobs[0].position.set(BIP_AT.x, 0.05, BIP_AT.z);
  blobs[1].position.set(CRATE_AT.x, 0.05, CRATE_AT.z);
  scene.add(...blobs);

  const camera = new T.PerspectiveCamera(36, 1, 0.1, 140);
  const show = makeShow(scene, camera);
  const rig = new CamRig();
  let calmSet: boolean | null = null;
  const calm = () => calmSet ?? prefersCalm();
  const director = new Director(rig, { calm });
  const bursts: Bursts = makeBursts(show, camera, { calm });

  const STAR_UP = CRATE_TOP + 1.25;
  const starAt = new T.Vector3(CRATE_AT.x, STAR_UP, CRATE_AT.z);
  const lidAt = new T.Vector3(CRATE_AT.x, CRATE_TOP, CRATE_AT.z);
  const foot = new T.Vector3(CRATE_AT.x, 0, CRATE_AT.z + 0.8);
  /** Where the camera turns for the show: nearer the crate, with Bip still in view. */
  const between = new T.Vector3(0.5, 1.7, 0);

  /** The crate from shut (0) to open (1): the lid flies off to the side and the star rises out. */
  function open(p: number, lively: boolean) {
    const fly = out3(p);
    lid.position.set(1.55 * fly, CRATE_TOP + Math.sin(Math.PI * Math.min(1, p * 1.15)) * (lively ? 1.5 : 0.5) - (CRATE_TOP - 0.1) * fly, -0.5 * fly);
    lid.rotation.z = -1.25 * fly;
    star.visible = p > 0;
    star.position.y = 0.7 + (STAR_UP - 0.7) * (lively ? backOut(p) : p);
    star.scale.setScalar(0.35 + 0.65 * Math.min(1, p * 1.6));
    star.rotation.y = lively ? (1 - out3(p)) * Math.PI * 3 : 0;
  }
  /** The crate rocks before it opens. */
  const rock = (p: number) => (crate.rotation.z = Math.sin(p * Math.PI * 5) * 0.09 * Math.sin(Math.PI * p));
  open(0, false);

  /** The sample show: about two seconds, half a second when motion is reduced. */
  const sample = (): Step[] => [
    cue(() => {
      open(0, false);
      bipRig.mood?.('happy');
    }),
    together(
      pushIn(0.5, 0.8, between),
      either(act(0.5, rock), null),
    ),
    shake(0.7),
    flourish(() => {
      void bursts.dust(foot);
      void bursts.stars(lidAt);
    }),
    either(
      cue(() => void B.play('cheer')),
      cue(() => bipRig.mood?.('cheer')),
    ),
    together(
      swing(1, 0.3, 0.08),
      either(
        act(0.9, (p) => open(p, true)),
        act(0.5, (p) => open(p, false)),
      ),
      chain(
        hold(0.35),
        either(
          flourish(() => void bursts.confetti(starAt)),
          flourish(() => void bursts.sparkles(starAt)),
        ),
      ),
    ),
    flourish(() => void bursts.sparkles(starAt, { size: 1.3 })),
    pullBack(0.6),
  ];

  const home = new T.Vector3();
  const look = new T.Vector3(0, 1.25, 0);
  const view: View = {
    scene,
    camera,
    update(_t, dt) {
      const t = show.tick(dt);
      B.update(t);
      director.tick(dt);
      rig.apply(camera);
    },
    resize(w, h) {
      camera.aspect = w / h;
      // Keep Bip and the crate in view on a narrow screen.
      const tanH = Math.tan(T.MathUtils.degToRad(camera.fov / 2)) * camera.aspect;
      const dist = Math.max(8.5, 3.7 / tanH);
      home.set(0, 1.5 + dist * 0.16, dist);
      rig.setHome(home, look);
      rig.apply(camera);
      camera.updateProjectionMatrix();
    },
    setShadows: (on) => shadows(key, floor, blobs, on),
    dispose() {
      director.close();
      show.end();
      B.stop();
      disposeScene(scene);
      (scene.background as T.Texture).dispose();
    },
  };
  const off = mount(el, view);
  const offTap = skipOnTap(el, director);

  return {
    play: () => director.play(sample()),
    skip: () => director.skip(),
    fire(name) {
      if (name === 'rain') bursts.rain(new T.Vector3(0, 0, 0));
      else if (name === 'dust') void bursts.dust(foot);
      else void bursts[name](starAt);
    },
    setCalm: (on) => (calmSet = on),
    length: (c) => showLength(sample(), c),
    get playing() {
      return director.playing;
    },
    unmount() {
      offTap();
      off();
    },
  };
}
